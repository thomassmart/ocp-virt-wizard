import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createEmptyPlan,
  DEFAULT_PLAN_NAME,
  mergeImportedAnswers,
  normalizePlanProgress,
  parsePlan,
  type Plan,
  type PlanAnswers,
} from '@shared/planSchema';
import { applyNetworkDerivations } from '@shared/answerDerivations';
import { applyPlanTemplate } from '@shared/planTemplates';
import {
  applyPresetBundleToAnswers,
  pickPresetBundleFields,
} from '@shared/presetBundle';
import { analyzePlan, type PlanIssue } from '@shared/planAnalysis';
import { filterDismissedPlanningIssues } from '@shared/planAnalysisFilter';
import { areAllPrerequisitesComplete } from '@shared/prerequisites';
import { withSavedStep, withStepComplete, withVisitedStep } from '@shared/stepStatus';
import { topologyPreset } from '@shared/topology';
import { api } from '../lib/api';
import { ZodError } from 'zod';

export type SaveStatus = 'idle' | 'saving' | 'error';

function formatImportError(e: unknown): string {
  if (e instanceof ZodError) {
    const n = e.issues.length;
    const first = e.issues[0];
    const where = first?.path?.length ? ` (${first.path.join('.')})` : '';
    return `Plan JSON does not match the expected schema (${n} issue${n === 1 ? '' : 's'})${where}. Export a fresh plan or fix required fields.`;
  }
  if (e instanceof SyntaxError) {
    return 'Import failed: invalid JSON.';
  }
  return e instanceof Error ? e.message : String(e);
}

function finalizeAnswers(answers: PlanAnswers): PlanAnswers {
  return applyNetworkDerivations(answers);
}

interface PlanContextValue {
  plan: Plan;
  setPlanName: (name: string) => void;
  setShowAdvanced: (value: boolean) => void;
  setShowGuide: (value: boolean) => void;
  setPrerequisiteCompleted: (itemId: string, completed: boolean) => void;
  setAnswer: <K extends keyof PlanAnswers>(key: K, value: PlanAnswers[K]) => void;
  /** Apply multiple answer fields in one state update (avoids partial intermediate state). */
  setAnswers: (patch: Partial<PlanAnswers>) => void;
  replacePlan: (plan: Plan) => void;
  newPlan: () => Promise<void>;
  /** Persist the current plan. Returns true on success, false on failure. */
  savePlan: (opts?: { quiet?: boolean; markSavedStepId?: string }) => Promise<boolean>;
  /** Record that the user opened a wizard step (persists on next save). */
  markStepVisited: (stepId: string) => void;
  /** Track the active wizard step so toolbar Save marks the right step. */
  setActiveWizardStepId: (stepId: string) => void;
  /** Current wizard step id (for breadcrumbs / chrome). */
  activeWizardStepId: string;
  loadPlan: (id: string) => Promise<void>;
  importPlanJson: (json: unknown) => void;
  exportPlanJson: () => string;
  saving: boolean;
  dirty: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  clearSaveError: () => void;
  /** Issues found by the save-time plan analyzer (shown after save; non-blocking). */
  analysisIssues: PlanIssue[];
  /** Dismiss visible planning warnings (persisted on the plan; errors stay until fixed). */
  dismissAnalysisIssues: () => void;
  /** Jump wizard to a step (and optionally focus a field). */
  jumpToWizardStep: (sectionId: string, fieldId?: keyof PlanAnswers) => void;
  /** Field id to focus after a wizard jump (cleared after focus). */
  focusFieldId: keyof PlanAnswers | null;
  clearFocusField: () => void;
  /** Bumped when jumpToWizardStep runs — remounts Wizard at target step. */
  wizardJumpNonce: number;
  presentMode: boolean;
  setPresentMode: (value: boolean) => void;
  readOnly: boolean;
  newPlanFromTemplate: (templateId: string) => Promise<void>;
  statusMessage: string | null;
  setStatusMessage: (msg: string | null) => void;
}

const PlanContext = createContext<PlanContextValue | null>(null);

function localId() {
  return crypto.randomUUID();
}

export function PlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlan] = useState<Plan>(() => createEmptyPlan(localId()));
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [analysisIssues, setAnalysisIssues] = useState<PlanIssue[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeWizardStepId, setActiveWizardStepIdState] = useState('');
  const [focusFieldId, setFocusFieldId] = useState<keyof PlanAnswers | null>(null);
  const [wizardJumpNonce, setWizardJumpNonce] = useState(0);
  const [presentMode, setPresentMode] = useState(false);
  const [readOnly, setReadOnly] = useState(false);

  const planRef = useRef(plan);
  const persistedRef = useRef(persisted);
  const dirtyRef = useRef(dirty);
  const revisionRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const activeStepIdRef = useRef<string>('');

  // Keep refs in sync without clobbering mid-save optimistic planRef updates.
  // planRef is updated explicitly whenever we setPlan (see applyPlan).
  persistedRef.current = persisted;
  dirtyRef.current = dirty;

  const bumpRevision = useCallback(() => {
    revisionRef.current += 1;
  }, []);

  const applyPlan = useCallback((next: Plan | ((prev: Plan) => Plan)) => {
    setPlan((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      planRef.current = resolved;
      return resolved;
    });
  }, []);

  const markDirty = useCallback(() => {
    bumpRevision();
    setDirty(true);
    setSaveError(null);
    setAnalysisIssues([]);
    setSaveStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, [bumpRevision]);

  const setActiveWizardStepId = useCallback((stepId: string) => {
    activeStepIdRef.current = stepId;
    setActiveWizardStepIdState(stepId);
  }, []);

  const markStepVisited = useCallback((stepId: string) => {
    if (!stepId) return;
    applyPlan((current) => {
      if (current.visitedSteps.includes(stepId)) return current;
      return withVisitedStep(current, stepId);
    });
  }, [applyPlan]);

  const setPlanName = useCallback(
    (name: string) => {
      applyPlan((p) => ({ ...p, name }));
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const setShowAdvanced = useCallback(
    (value: boolean) => {
      applyPlan((p) => {
        if (value) {
          const restored = { ...p.advancedAnswerOverrides } as Partial<PlanAnswers>;
          const answers = finalizeAnswers({ ...p.answers, ...restored });
          const next: Plan = { ...p, showAdvanced: true, answers };
          return withStepComplete(
            next,
            'prerequisites',
            areAllPrerequisitesComplete(next),
          );
        }
        const overrides = pickPresetBundleFields(p.answers);
        const answers = finalizeAnswers(
          applyPresetBundleToAnswers(p.answers, p.answers.topologyMode),
        );
        const next: Plan = {
          ...p,
          showAdvanced: false,
          advancedAnswerOverrides: overrides as Record<string, unknown>,
          answers,
        };
        return withStepComplete(
          next,
          'prerequisites',
          areAllPrerequisitesComplete(next),
        );
      });
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const setShowGuide = useCallback(
    (value: boolean) => {
      applyPlan((p) => ({ ...p, showGuide: value }));
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const setPrerequisiteCompleted = useCallback(
    (itemId: string, completed: boolean) => {
      applyPlan((p) => {
        const set = new Set(p.prerequisiteCompletedIds ?? []);
        if (completed) set.add(itemId);
        else set.delete(itemId);
        const nextIds = Array.from(set);
        let next: Plan = { ...p, prerequisiteCompletedIds: nextIds };
        const allDone = areAllPrerequisitesComplete(next);
        next = withStepComplete(next, 'prerequisites', allDone);
        if (!allDone && nextIds.length > 0) {
          next = withVisitedStep(next, 'prerequisites');
        }
        return normalizePlanProgress(next);
      });
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const setAnswer = useCallback(
    <K extends keyof PlanAnswers>(key: K, value: PlanAnswers[K]) => {
      applyPlan((p) => {
        let answers = { ...p.answers, [key]: value };
        if (key === 'topologyMode') {
          answers = { ...answers, ...topologyPreset(value as PlanAnswers['topologyMode']) };
          if (!p.showAdvanced) {
            answers = applyPresetBundleToAnswers(
              answers,
              value as PlanAnswers['topologyMode'],
            );
          }
        }
        if (key === 'ramPerNodeGiB') {
          const ram = value as number;
          answers = {
            ...answers,
            ramPerControlPlaneGiB: ram,
            ramPerWorkerGiB: ram,
          };
        }
        if (key === 'controlPlaneCount' && answers.topologyMode === 'compact') {
          answers = {
            ...answers,
            controlPlaneCount: Math.max(3, Number(value) || 3),
          };
        }
        const next: Plan = { ...p, answers: finalizeAnswers(answers) };
        return withStepComplete(
          next,
          'prerequisites',
          areAllPrerequisitesComplete(next),
        );
      });
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const setAnswers = useCallback(
    (patch: Partial<PlanAnswers>) => {
      applyPlan((p) => {
        let answers = { ...p.answers, ...patch };
        if (patch.topologyMode !== undefined) {
          answers = { ...answers, ...topologyPreset(patch.topologyMode) };
          if (!p.showAdvanced) {
            answers = applyPresetBundleToAnswers(answers, patch.topologyMode);
          }
        }
        if (patch.ramPerNodeGiB !== undefined) {
          const ram = patch.ramPerNodeGiB;
          answers = {
            ...answers,
            ramPerControlPlaneGiB: ram,
            ramPerWorkerGiB: ram,
          };
        }
        if (patch.controlPlaneCount !== undefined && answers.topologyMode === 'compact') {
          answers = {
            ...answers,
            controlPlaneCount: Math.max(3, Number(patch.controlPlaneCount) || 3),
          };
        }
        const next: Plan = { ...p, answers: finalizeAnswers(answers) };
        return withStepComplete(
          next,
          'prerequisites',
          areAllPrerequisitesComplete(next),
        );
      });
      markDirty();
    },
    [applyPlan, markDirty],
  );

  const persistPlan = useCallback(
    async (opts?: { quiet?: boolean; markSavedStepId?: string }): Promise<boolean> => {
      if (readOnly) {
        if (!opts?.quiet) {
          setStatusMessage('Read-only plan — cannot save changes');
        }
        return false;
      }
      if (saveInFlightRef.current) {
        return false;
      }

      saveInFlightRef.current = true;
      setSaving(true);
      setSaveStatus('saving');
      setSaveError(null);

      const revAtStart = revisionRef.current;
      const stepToSave = opts?.markSavedStepId || activeStepIdRef.current;
      let snapshot = planRef.current;
      if (stepToSave) {
        snapshot = withSavedStep(snapshot, stepToSave);
        // Prerequisites step green-tick follows the checklist, not Save alone.
        if (stepToSave === 'prerequisites') {
          snapshot = withStepComplete(
            snapshot,
            'prerequisites',
            areAllPrerequisitesComplete(snapshot),
          );
          snapshot = withVisitedStep(snapshot, 'prerequisites');
        }
        // Optimistic UI: mark step saved before the network round-trip so nav status
        // updates even if a later markStepVisited races with this save.
        planRef.current = snapshot;
        setPlan(snapshot);
      }
      const wasPersisted = persistedRef.current;

      try {
        let saved: Plan;
        if (!wasPersisted) {
          saved = await api.createPlan(snapshot);
          persistedRef.current = true;
          setPersisted(true);
        } else {
          saved = await api.savePlan(snapshot);
        }

        // Merge plan-level fields the server might omit or that we marked optimistically.
        saved = parsePlan({
          ...saved,
          showAdvanced: snapshot.showAdvanced,
          showGuide: snapshot.showGuide,
          sectionProgress: snapshot.sectionProgress ?? {},
          prerequisiteCompletedIds: snapshot.prerequisiteCompletedIds ?? [],
          visitedSteps: snapshot.visitedSteps,
          savedSteps: snapshot.savedSteps,
          answers: {
            ...snapshot.answers,
            ...(saved.answers ?? {}),
          },
        });

        if (revisionRef.current === revAtStart) {
          planRef.current = saved;
          setPlan(saved);
          setDirty(false);
          dirtyRef.current = false;
          setSaveStatus('idle');
        } else {
          // Newer edits landed while save was in flight — keep them, adopt server id/metadata.
          applyPlan((p) =>
            normalizePlanProgress({
              ...p,
              id: saved.id,
              createdAt: saved.createdAt,
              updatedAt: saved.updatedAt,
              schemaVersion: saved.schemaVersion,
              showAdvanced: p.showAdvanced,
              showGuide: p.showGuide,
              sectionProgress: { ...saved.sectionProgress, ...p.sectionProgress },
              prerequisiteCompletedIds:
                p.prerequisiteCompletedIds ?? saved.prerequisiteCompletedIds ?? [],
              visitedSteps: Array.from(new Set([...saved.visitedSteps, ...p.visitedSteps])),
              savedSteps: Array.from(new Set([...saved.savedSteps, ...p.savedSteps])),
            }),
          );
          setDirty(true);
          dirtyRef.current = true;
          setSaveStatus('idle');
        }

        const issues = analyzePlan(planRef.current);
        setAnalysisIssues(
          filterDismissedPlanningIssues(
            issues,
            planRef.current.dismissedPlanningIssueIds ?? [],
          ),
        );

        if (!opts?.quiet) {
          const visible = filterDismissedPlanningIssues(
            issues,
            planRef.current.dismissedPlanningIssueIds ?? [],
          );
          const errs = visible.filter((i) => i.severity === 'error').length;
          const warns = visible.length - errs;
          let savedMsg = 'Plan saved';
          if (errs > 0 && warns > 0) {
            savedMsg = `Plan saved with ${errs} conflict${errs === 1 ? '' : 's'} and ${warns} warning${warns === 1 ? '' : 's'}`;
          } else if (errs > 0) {
            savedMsg = `Plan saved with ${errs} planning conflict${errs === 1 ? '' : 's'}`;
          } else if (warns > 0) {
            savedMsg = `Plan saved with ${warns} planning warning${warns === 1 ? '' : 's'}`;
          }
          setStatusMessage(savedMsg);
        }
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setSaveStatus('error');
        setSaveError(msg);
        setDirty(true);
        dirtyRef.current = true;
        setStatusMessage(`Save failed: ${msg}`);
        return false;
      } finally {
        saveInFlightRef.current = false;
        setSaving(false);
      }
    },
    [applyPlan, readOnly],
  );

  const replacePlan = useCallback((next: Plan) => {
    bumpRevision();
    const parsed = parsePlan(next);
    const normalized = {
      ...parsed,
      answers: finalizeAnswers(parsed.answers),
      schemaVersion: parsed.schemaVersion,
    };
    planRef.current = normalized;
    setPlan(normalized);
    setDirty(false);
    setPersisted(true);
    persistedRef.current = true;
    setSaveStatus('idle');
    setSaveError(null);
  }, [bumpRevision]);

  const newPlan = useCallback(async () => {
    try {
      const created = parsePlan(await api.createPlan({ name: DEFAULT_PLAN_NAME }));
      bumpRevision();
      planRef.current = created;
      setPlan(created);
      setDirty(false);
      setPersisted(true);
      persistedRef.current = true;
      setReadOnly(false);
      setPresentMode(false);
      setSaveStatus('idle');
      setSaveError(null);
      setStatusMessage('New plan created');
    } catch (e) {
      setStatusMessage(`Could not create plan: ${String(e)}`);
      throw e;
    }
  }, [bumpRevision]);

  const newPlanFromTemplate = useCallback(
    async (templateId: string) => {
      try {
        const answers = finalizeAnswers(applyPlanTemplate(templateId));
        const created = parsePlan(
          await api.createPlan({ name: DEFAULT_PLAN_NAME, answers }),
        );
        bumpRevision();
        planRef.current = created;
        setPlan(created);
        setDirty(false);
        setPersisted(true);
        persistedRef.current = true;
        setReadOnly(false);
        setPresentMode(false);
        setSaveStatus('idle');
        setSaveError(null);
        setStatusMessage(`New plan from template “${templateId}”`);
      } catch (e) {
        setStatusMessage(`Could not create plan from template: ${String(e)}`);
        throw e;
      }
    },
    [bumpRevision],
  );

  useEffect(() => {
    const match = window.location.pathname.match(/^\/share\/([^/]+)$/);
    if (!match?.[1]) return;
    void api
      .getReadonlyPlan(match[1])
      .then(({ plan: loaded }) => {
        const normalized = {
          ...loaded,
          answers: finalizeAnswers(mergeImportedAnswers(loaded.answers)),
        };
        bumpRevision();
        planRef.current = normalized;
        setPlan(normalized);
        setDirty(false);
        setPersisted(true);
        persistedRef.current = true;
        setReadOnly(true);
        setPresentMode(true);
        setStatusMessage(`Read-only view: “${normalized.name}”`);
      })
      .catch((e) => {
        setStatusMessage(`Share link invalid: ${String(e)}`);
      });
  }, [bumpRevision]);

  const savePlan = useCallback(
    async (opts?: { quiet?: boolean; markSavedStepId?: string }) => persistPlan(opts),
    [persistPlan],
  );

  const loadPlan = useCallback(async (id: string) => {
    const loaded = parsePlan(await api.getPlan(id));
    const normalized = {
      ...loaded,
      answers: finalizeAnswers(mergeImportedAnswers(loaded.answers)),
    };
    bumpRevision();
    planRef.current = normalized;
    setPlan(normalized);
    setDirty(false);
    setPersisted(true);
    persistedRef.current = true;
    setSaveStatus('idle');
    setSaveError(null);
    setStatusMessage(`Loaded “${normalized.name}”`);
  }, [bumpRevision]);

  const importPlanJson = useCallback((json: unknown) => {
    try {
      const parsed = parsePlan(json);
      const imported = {
        ...parsed,
        id: localId(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        answers: finalizeAnswers(mergeImportedAnswers(parsed.answers)),
      };
      bumpRevision();
      planRef.current = imported;
      setPlan(imported);
      setDirty(true);
      setPersisted(false);
      persistedRef.current = false;
      setSaveStatus('idle');
      setSaveError(null);
      setStatusMessage('Plan imported — click Save to create a server copy');
    } catch (e) {
      throw new Error(formatImportError(e));
    }
  }, [bumpRevision]);

  const exportPlanJson = useCallback(() => JSON.stringify(plan, null, 2), [plan]);

  const clearSaveError = useCallback(() => {
    setSaveError(null);
    setSaveStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const dismissAnalysisIssues = useCallback(() => {
    setAnalysisIssues((current) => {
      const warningIds = current.filter((i) => i.severity === 'warning').map((i) => i.id);
      if (!warningIds.length) return current;
      bumpRevision();
      applyPlan((p) => ({
        ...p,
        dismissedPlanningIssueIds: Array.from(
          new Set([...(p.dismissedPlanningIssueIds ?? []), ...warningIds]),
        ),
      }));
      setDirty(true);
      dirtyRef.current = true;
      return current.filter((i) => i.severity === 'error');
    });
  }, [applyPlan, bumpRevision]);

  const jumpToWizardStep = useCallback(
    (sectionId: string, fieldId?: keyof PlanAnswers) => {
      setFocusFieldId(fieldId ?? null);
      setActiveWizardStepIdState(sectionId);
      setWizardJumpNonce((n) => n + 1);
    },
    [],
  );

  const clearFocusField = useCallback(() => {
    setFocusFieldId(null);
  }, []);

  const value = useMemo(
    () => ({
      plan,
      setPlanName,
      setShowAdvanced,
      setShowGuide,
      setPrerequisiteCompleted,
      setAnswer,
      setAnswers,
      replacePlan,
      newPlan,
      savePlan,
      markStepVisited,
      setActiveWizardStepId,
      activeWizardStepId,
      loadPlan,
      importPlanJson,
      exportPlanJson,
      saving,
      dirty,
      saveStatus,
      saveError,
      clearSaveError,
      analysisIssues,
      dismissAnalysisIssues,
      jumpToWizardStep,
      focusFieldId,
      clearFocusField,
      wizardJumpNonce,
      presentMode,
      setPresentMode,
      readOnly,
      newPlanFromTemplate,
      statusMessage,
      setStatusMessage,
    }),
    [
      plan,
      setPlanName,
      setShowAdvanced,
      setShowGuide,
      setPrerequisiteCompleted,
      setAnswer,
      setAnswers,
      replacePlan,
      newPlan,
      newPlanFromTemplate,
      savePlan,
      markStepVisited,
      setActiveWizardStepId,
      activeWizardStepId,
      loadPlan,
      importPlanJson,
      exportPlanJson,
      saving,
      dirty,
      saveStatus,
      saveError,
      clearSaveError,
      analysisIssues,
      dismissAnalysisIssues,
      jumpToWizardStep,
      focusFieldId,
      clearFocusField,
      wizardJumpNonce,
      presentMode,
      readOnly,
      statusMessage,
    ],
  );

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan() {
  const ctx = useContext(PlanContext);
  if (!ctx) {
    throw new Error('usePlan must be used within PlanProvider');
  }
  return ctx;
}

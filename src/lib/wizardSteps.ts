import { ALL_SECTIONS } from '@shared/content';
import type { SectionDef } from '@shared/content/types';
import type { PlanAnswers } from '@shared/planSchema';
import { filterVisibleSections } from '@shared/wizardVisibility';

export const WIZARD_NAV_PHASES = [
  { id: 'plan', title: 'Plan' },
  { id: 'validate', title: 'Validate' },
  { id: 'execute', title: 'Execute' },
] as const;

export type WizardNavPhaseId = (typeof WIZARD_NAV_PHASES)[number]['id'];

const PHASE_BY_STEP_ID: Partial<Record<string, WizardNavPhaseId>> = {
  capacity: 'validate',
  review: 'validate',
  prerequisites: 'validate',
  'quick-start': 'execute',
  'config-export': 'execute',
  diagrams: 'execute',
  lld: 'execute',
  'ai-prompts': 'execute',
};

export function getWizardNavPhaseId(stepId: string): WizardNavPhaseId {
  return PHASE_BY_STEP_ID[stepId] ?? 'plan';
}

export function getWizardNavPhaseTitle(stepId: string): string {
  const phaseId = getWizardNavPhaseId(stepId);
  return WIZARD_NAV_PHASES.find((phase) => phase.id === phaseId)!.title;
}

export interface WizardLeafStep {
  id: string;
  title: string;
  description: string;
  /** Present when this leaf is under an expandable parent (e.g. Node Hardware). */
  parentTitle?: string;
  parentId?: string;
  /** Sidebar group: Plan, Validate, or Execute. */
  phaseTitle: string;
}

function withPhase(step: Omit<WizardLeafStep, 'phaseTitle'>): WizardLeafStep {
  return { ...step, phaseTitle: getWizardNavPhaseTitle(step.id) };
}

export const TERMINAL_STEPS: WizardLeafStep[] = [
  withPhase({
    id: 'review',
    title: 'Review',
    description:
      'Check conflicts and warnings first, then confirm sound decisions. Next, work through site pre-requisites, then follow the Execute runbook (Quick Start → YAML → Diagrams → LLD → AI prompts).',
  }),
  withPhase({
    id: 'prerequisites',
    title: 'Pre-requisites',
    description:
      'Site readiness before day-0: IP addresses, switch ports, DNS, NTP/BMC, firewall, storage, and credentials — filled from the current plan.',
  }),
  withPhase({
    id: 'quick-start',
    title: 'Quick Start',
    description:
      'Day-0 through day-2 runbook from your plan answers — numbered phases with jump links to YAML, diagrams, LLD, and site pre-requisites.',
  }),
  withPhase({
    id: 'config-export',
    title: 'Configuration export',
    description:
      'YAML manifests derived from the plan — copy or download and apply with oc apply -f. Replace secrets and site-specific values before use.',
  }),
  withPhase({
    id: 'diagrams',
    title: 'Diagrams',
    description:
      'Mermaid gallery from the current plan (architecture, networking, storage, and conditional micro-seg, lifecycle, MTV, backup). Copy or download .mmd for decks.',
  }),
  withPhase({
    id: 'lld',
    title: 'LLD',
    description:
      'Light low-level design Markdown and print-to-PDF export generated from the current plan.',
  }),
  withPhase({
    id: 'ai-prompts',
    title: 'AI prompts',
    description:
      'Optional SA tools: LLM technical review prompt, POC presentation deck prompt, and Google Doc high-level design prompt derived from the plan.',
  }),
];

function flattenSections(sections: SectionDef[]): WizardLeafStep[] {
  const leaves: WizardLeafStep[] = [];
  for (const section of sections) {
    if (section.subsections?.length) {
      for (const sub of section.subsections) {
        leaves.push(
          withPhase({
            id: sub.id,
            title: sub.title,
            description: sub.description,
            parentTitle: section.title,
            parentId: section.id,
          }),
        );
      }
    } else {
      leaves.push(
        withPhase({
          id: section.id,
          title: section.title,
          description: section.description,
        }),
      );
    }
  }
  return leaves;
}

export function listWizardLeafSteps(
  answers?: PlanAnswers,
  showAdvanced?: boolean,
): WizardLeafStep[] {
  const contentSections =
    answers !== undefined && showAdvanced !== undefined
      ? filterVisibleSections(ALL_SECTIONS, answers, showAdvanced)
      : ALL_SECTIONS;
  return [...flattenSections(contentSections), ...TERMINAL_STEPS];
}

export interface WizardStepMeta extends WizardLeafStep {
  /** 1-based index among leaf wizard steps. */
  index: number;
  /** Total leaf steps. */
  total: number;
}

/** Resolve expandable parent ids (e.g. hardware) to the first child leaf. */
export function resolveLeafStepId(stepId: string, answers?: PlanAnswers, showAdvanced?: boolean): string {
  const sections =
    answers !== undefined && showAdvanced !== undefined
      ? filterVisibleSections(ALL_SECTIONS, answers, showAdvanced)
      : ALL_SECTIONS;
  const parent = sections.find((s) => s.id === stepId && s.subsections?.length);
  if (parent?.subsections?.[0]) {
    return parent.subsections[0].id;
  }
  return stepId;
}

export function getWizardStepMeta(
  stepId: string,
  answers?: PlanAnswers,
  showAdvanced?: boolean,
): WizardStepMeta | null {
  const leaves = listWizardLeafSteps(answers, showAdvanced);
  const resolved = resolveLeafStepId(stepId, answers, showAdvanced);
  const index = leaves.findIndex((s) => s.id === resolved);
  if (index < 0) return null;
  const leaf = leaves[index]!;
  return {
    ...leaf,
    index: index + 1,
    total: leaves.length,
  };
}

/** 1-based PatternFly Wizard startIndex for a leaf step id. */
export function wizardLeafStartIndex(
  stepId: string,
  answers: PlanAnswers,
  showAdvanced: boolean,
): number {
  const leaves = listWizardLeafSteps(answers, showAdvanced);
  const resolved = resolveLeafStepId(stepId, answers, showAdvanced);
  const index = leaves.findIndex((s) => s.id === resolved);
  if (index >= 0) return index + 1;

  // Step hidden (e.g. Advanced off) — land on the nearest prior still-visible leaf.
  const allLeaves = listWizardLeafSteps();
  const fullIdx = allLeaves.findIndex(
    (s) => s.id === resolved || s.id === stepId || s.id === resolveLeafStepId(stepId),
  );
  if (fullIdx < 0) return 1;
  for (let i = fullIdx - 1; i >= 0; i--) {
    const id = allLeaves[i]!.id;
    const visibleIdx = leaves.findIndex((s) => s.id === id);
    if (visibleIdx >= 0) return visibleIdx + 1;
  }
  return 1;
}

export function findSectionByStepId(stepId: string): SectionDef | undefined {
  const resolved = resolveLeafStepId(stepId);
  for (const section of ALL_SECTIONS) {
    if (section.id === resolved) return section;
    const sub = section.subsections?.find((s) => s.id === resolved);
    if (sub) return sub;
  }
  return undefined;
}

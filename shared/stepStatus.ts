import type { Plan } from './planSchema.ts';
import { normalizePlanProgress } from './planSchema.ts';
import { ALL_SECTIONS } from './content/index.ts';
import type { FieldDef, SectionDef } from './content/types.ts';
import { isFieldVisible, isSectionAvailable } from './lld.ts';

/** PatternFly `WizardStep` status values. */
export type StepStatus = 'default' | 'error' | 'success' | 'warning';

/** Same empty-required rules as PlanField. Numbers use min/max range checks when set. */
export function isEmptyRequired(field: FieldDef, value: unknown): boolean {
  if (!field.required) return false;
  if (
    field.type === 'boolean' ||
    field.type === 'disk-list' ||
    field.type === 'nic-list' ||
    field.type === 'agent-host-list' ||
    field.type === 'htpasswd-groups' ||
    field.type === 'htpasswd-users' ||
    field.type === 'operator-checklist'
  ) {
    return false;
  }
  if (field.type === 'number') {
    return isInvalidNumber(field, value);
  }
  if (field.type === 'string-list') {
    const items = Array.isArray(value)
      ? value.filter((item) => {
          if (item && typeof item === 'object' && 'factor' in item) {
            return String((item as { factor?: unknown }).factor ?? '').trim();
          }
          return String(item).trim();
        })
      : [];
    return items.length === 0;
  }
  return value === undefined || value === null || String(value).trim() === '';
}

/** True when a number field value is missing, non-finite, or outside min/max. */
export function isInvalidNumber(field: FieldDef, value: unknown): boolean {
  if (field.type !== 'number') return false;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return true;
  if (field.min !== undefined && n < field.min) return true;
  if (field.max !== undefined && n > field.max) return true;
  return false;
}

/** Leaf content sections (expands parents with subsections). */
export function leafSections(sections: SectionDef[] = ALL_SECTIONS): SectionDef[] {
  return sections.flatMap((section) =>
    section.subsections?.length ? section.subsections : [section],
  );
}

export function isStepVisited(plan: Plan, stepId: string): boolean {
  return plan.sectionProgress?.[stepId]?.visited === true;
}

export function isStepComplete(plan: Plan, stepId: string): boolean {
  return plan.sectionProgress?.[stepId]?.complete === true;
}

/** @deprecated Prefer isStepComplete — complete implies visited+saved. */
export function isStepConfirmed(plan: Plan, stepId: string): boolean {
  return isStepComplete(plan, stepId);
}

function visibleRequiredFields(section: SectionDef, plan: Plan): FieldDef[] {
  if (!isSectionAvailable(section, plan.answers)) {
    return [];
  }
  return section.fields.filter(
    (field) =>
      field.required && isFieldVisible(field, plan.answers, plan.showAdvanced),
  );
}

function hasEmptyRequired(section: SectionDef, plan: Plan): boolean {
  return visibleRequiredFields(section, plan).some((field) =>
    isEmptyRequired(field, plan.answers[field.id]),
  );
}

function hasInvalidNumbers(section: SectionDef, plan: Plan): boolean {
  if (!isSectionAvailable(section, plan.answers)) {
    return false;
  }
  return section.fields.some(
    (field) =>
      field.type === 'number' &&
      isFieldVisible(field, plan.answers, plan.showAdvanced) &&
      isInvalidNumber(field, plan.answers[field.id]),
  );
}

/**
 * Aggregate parent nav status from child step statuses.
 * error > warning > success > default
 */
export function aggregateChildStatuses(statuses: StepStatus[]): StepStatus {
  if (statuses.length === 0) return 'default';
  if (statuses.some((s) => s === 'error')) return 'error';
  if (statuses.some((s) => s === 'warning')) return 'warning';
  if (statuses.every((s) => s === 'success')) return 'success';
  return 'default';
}

/**
 * Status for a content section step (or parent with subsections).
 * Priority: error (empty/invalid requireds) > warning (not complete) > success.
 */
export function getSectionStatus(section: SectionDef, plan: Plan): StepStatus {
  if (section.subsections?.length) {
    return aggregateChildStatuses(
      section.subsections.map((sub) => getSectionStatus(sub, plan)),
    );
  }

  if (!isSectionAvailable(section, plan.answers)) {
    return isStepComplete(plan, section.id) ? 'success' : 'default';
  }

  if (hasEmptyRequired(section, plan) || hasInvalidNumbers(section, plan)) {
    return 'error';
  }

  if (!isStepComplete(plan, section.id)) {
    return isStepVisited(plan, section.id) ? 'warning' : 'default';
  }

  return 'success';
}

/** Mark a wizard step as visited (opened). */
export function withVisitedStep(plan: Plan, stepId: string): Plan {
  if (!stepId) return plan;
  const cur = plan.sectionProgress?.[stepId] ?? { visited: false, complete: false };
  if (cur.visited) return plan;
  return normalizePlanProgress({
    ...plan,
    sectionProgress: {
      ...plan.sectionProgress,
      [stepId]: { ...cur, visited: true },
    },
  });
}

/** Mark a wizard step complete (Save / Save & Next). Implies visited. */
export function withSavedStep(plan: Plan, stepId: string): Plan {
  if (!stepId) return plan;
  return normalizePlanProgress({
    ...plan,
    sectionProgress: {
      ...plan.sectionProgress,
      [stepId]: { visited: true, complete: true },
    },
  });
}

/** Set complete flag for a step (e.g. prerequisites when all checkboxes done). */
export function withStepComplete(plan: Plan, stepId: string, complete: boolean): Plan {
  if (!stepId) return plan;
  const cur = plan.sectionProgress?.[stepId] ?? { visited: false, complete: false };
  return normalizePlanProgress({
    ...plan,
    sectionProgress: {
      ...plan.sectionProgress,
      [stepId]: {
        visited: complete ? true : cur.visited,
        complete,
      },
    },
  });
}

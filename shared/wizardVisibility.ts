import { ALL_SECTIONS } from './content/index.ts';
import type { SectionDef } from './content/types.ts';
import type { PlanAnswers } from './planSchema.ts';
import { isFieldVisible, isSectionAvailable } from './lld.ts';

/** CIDR fields rendered by NetworkCalculator on the networking step. */
export const NETWORK_CALC_FIELD_IDS = new Set([
  'machineNetworkCidr',
  'clusterNetworkCidr',
  'serviceNetworkCidr',
]);

/** Steps that show meaningful content even when all fields are Advanced-only. */
const ALWAYS_VISIBLE_STEP_IDS = new Set(['capacity', 'topology']);

function visibleSectionFields(
  section: SectionDef,
  answers: PlanAnswers,
  showAdvanced: boolean,
): number {
  if (!isSectionAvailable(section, answers)) return 0;
  return section.fields.filter((field) => {
    if (!isFieldVisible(field, answers, showAdvanced)) return false;
    if (section.id === 'networking' && NETWORK_CALC_FIELD_IDS.has(field.id)) return false;
    return true;
  }).length;
}

/**
 * Whether a wizard sidebar step should appear.
 * Hides sections whose only inputs are behind Advanced (Observability, Security & lifecycle, …).
 */
export function isSectionVisibleInWizard(
  section: SectionDef,
  answers: PlanAnswers,
  showAdvanced: boolean,
): boolean {
  if (section.subsections?.length) {
    return section.subsections.some((sub) =>
      isSectionVisibleInWizard(sub, answers, showAdvanced),
    );
  }

  if (!isSectionAvailable(section, answers)) {
    return section.fields.length > 0;
  }

  if (visibleSectionFields(section, answers, showAdvanced) > 0) {
    return true;
  }

  return ALWAYS_VISIBLE_STEP_IDS.has(section.id);
}

export function filterVisibleSections(
  sections: SectionDef[],
  answers: PlanAnswers,
  showAdvanced: boolean,
): SectionDef[] {
  return sections
    .filter((section) => isSectionVisibleInWizard(section, answers, showAdvanced))
    .map((section) => {
      if (!section.subsections?.length) return section;
      const subsections = section.subsections.filter((sub) =>
        isSectionVisibleInWizard(sub, answers, showAdvanced),
      );
      return { ...section, subsections };
    });
}

export function listVisibleContentSectionIds(
  answers: PlanAnswers,
  showAdvanced: boolean,
): string[] {
  const ids: string[] = [];
  for (const section of filterVisibleSections(ALL_SECTIONS, answers, showAdvanced)) {
    if (section.subsections?.length) {
      for (const sub of section.subsections) ids.push(sub.id);
    } else {
      ids.push(section.id);
    }
  }
  return ids;
}

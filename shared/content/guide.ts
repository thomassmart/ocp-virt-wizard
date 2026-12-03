import type { IncumbentPlatform, PlanAnswers } from '../planSchema.ts';
import { docsUrl } from './docs.ts';
import { resolveFieldCopy } from './fieldCopy.ts';
import { FIELD_GUIDES, OPTION_GUIDES, SECTION_GUIDES } from './guideContent.ts';
import type {
  FieldDef,
  FieldGuide,
  IncumbentGuideKey,
  SectionDef,
  SectionGuide,
} from './types.ts';
import { isFieldVisible, isSectionAvailable } from '../lld.ts';
import { ALL_SECTIONS } from './sections.ts';

const TERMINAL_TITLES: Record<string, string> = {
  review: 'Review',
  prerequisites: 'Pre-requisites',
  'quick-start': 'Quick Start',
  'config-export': 'Configuration export',
  diagrams: 'Diagrams',
  lld: 'LLD',
  'ai-prompts': 'AI prompts',
};

export const INCUMBENT_TIP_TITLES: Record<IncumbentGuideKey, string> = {
  vmware: 'Coming from VMware / ESXi',
  hyperv: 'Coming from Hyper-V',
  nutanix: 'Coming from Nutanix',
  rhv: 'Coming from RHV / oVirt',
  openstack: 'Coming from OpenStack',
  other: 'Coming from another platform',
};

export type GuideHypervisorBias = 'vmware' | 'hyperv' | 'both' | 'none';

/** Colored Guide drawer pills (PatternFly Label colors). */
export type GuidePillId =
  | 'coming-from'
  | 'good-to-know'
  | 'critical'
  | 'unlocked'
  | 'advanced'
  | 'compare';

export interface GuidePillDef {
  id: GuidePillId;
  label: string;
  color: 'blue' | 'teal' | 'orange' | 'green' | 'grey' | 'purple';
}

export const GUIDE_PILLS: Record<GuidePillId, Omit<GuidePillDef, 'id' | 'label'> & { defaultLabel: string }> = {
  'coming-from': { defaultLabel: 'Coming from', color: 'teal' },
  'good-to-know': { defaultLabel: 'Good to know', color: 'blue' },
  critical: { defaultLabel: 'Critical decision', color: 'orange' },
  unlocked: { defaultLabel: 'Unlocked', color: 'green' },
  advanced: { defaultLabel: 'Advanced', color: 'grey' },
  compare: { defaultLabel: 'Compare options', color: 'purple' },
};

export function guidePill(id: GuidePillId, label?: string): GuidePillDef {
  return { id, label: label ?? GUIDE_PILLS[id].defaultLabel, color: GUIDE_PILLS[id].color };
}

export interface StepGuideOptionEntry {
  value: string;
  label: string;
  detail: string;
  fromVMware?: string;
  fromHyperV?: string;
  disabled?: boolean;
  badge?: string;
}

export interface StepGuideFieldEntry {
  id: keyof PlanAnswers;
  label: string;
  detail: string;
  fromVMware?: string;
  fromHyperV?: string;
  docsHref?: string;
  advanced?: boolean;
  /** True when this field appeared because dependsOn was satisfied. */
  unlockedBySelection?: boolean;
  /** Select/radio alternatives — always listed so users can choose. */
  options?: StepGuideOptionEntry[];
  /** Colored pills for scannability in the Guide drawer. */
  pills: GuidePillDef[];
}

export interface StepGuideIncumbentTip {
  title: string;
  body: string;
}

export interface StepGuide {
  stepId: string;
  title: string;
  overview: string;
  primaryDocsHref?: string;
  /** Which hypervisor translation to emphasize on field/option lines. */
  bias: GuideHypervisorBias;
  /** Page-level “Coming from…” tip for the selected incumbent (if any). */
  incumbentTip: StepGuideIncumbentTip | null;
  fields: StepGuideFieldEntry[];
}

function findSection(stepId: string): SectionDef | undefined {
  for (const section of ALL_SECTIONS) {
    if (section.id === stepId) return section;
    const sub = section.subsections?.find((s) => s.id === stepId);
    if (sub) return sub;
  }
  return undefined;
}

function resolveSectionGuide(stepId: string, section?: SectionDef): SectionGuide {
  const fromMap = SECTION_GUIDES[stepId];
  const fromSection = section?.guide;
  return {
    overview:
      fromSection?.overview ??
      fromMap?.overview ??
      section?.description ??
      'This step captures planning inputs for the OpenShift Virtualization POC.',
    fromIncumbent: {
      ...fromMap?.fromIncumbent,
      ...fromSection?.fromIncumbent,
    },
    primaryDocsPath: fromSection?.primaryDocsPath ?? fromMap?.primaryDocsPath,
  };
}

/** Build the step-level Coming-from tip for the selected incumbent platform. */
export function resolveIncumbentTip(
  fromIncumbent: SectionGuide['fromIncumbent'],
  incumbent: IncumbentPlatform,
): StepGuideIncumbentTip | null {
  if (!fromIncumbent || Object.keys(fromIncumbent).length === 0) return null;

  if (incumbent === 'none') {
    return {
      title: 'Coming from another hypervisor',
      body: 'Set Incumbent virtualization platform on Engagement to tailor this tip for VMware, Hyper-V, Nutanix, RHV / oVirt, OpenStack, or Other.',
    };
  }

  const body = fromIncumbent[incumbent];
  if (!body) return null;
  return { title: INCUMBENT_TIP_TITLES[incumbent], body };
}

function resolveFieldGuide(field: FieldDef): FieldGuide {
  const fromMap = FIELD_GUIDES[field.id];
  return {
    detail: field.guide?.detail ?? fromMap?.detail ?? field.tooltip,
    fromVMware: field.guide?.fromVMware ?? fromMap?.fromVMware,
    fromHyperV: field.guide?.fromHyperV ?? fromMap?.fromHyperV,
    tags: field.guide?.tags ?? fromMap?.tags,
  };
}

function buildFieldPills(
  field: FieldDef,
  g: FieldGuide,
  options: StepGuideOptionEntry[] | undefined,
  unlockedBySelection: boolean,
): GuidePillDef[] {
  const pills: GuidePillDef[] = [];
  if (g.tags?.includes('critical')) pills.push(guidePill('critical'));
  if (options && options.length > 1) pills.push(guidePill('compare'));
  if (unlockedBySelection) pills.push(guidePill('unlocked'));
  if (field.advanced) pills.push(guidePill('advanced'));
  return pills;
}

function resolveOptionGuide(field: FieldDef, value: string, label: string): FieldGuide {
  const fromOption = field.options?.find((o) => o.value === value)?.guide;
  const fromMap = OPTION_GUIDES[field.id]?.[value];
  return {
    detail: fromOption?.detail ?? fromMap?.detail ?? label,
    fromVMware: fromOption?.fromVMware ?? fromMap?.fromVMware,
    fromHyperV: fromOption?.fromHyperV ?? fromMap?.fromHyperV,
  };
}

export function guideBiasFromIncumbent(incumbent: IncumbentPlatform): GuideHypervisorBias {
  if (incumbent === 'vmware') return 'vmware';
  if (incumbent === 'hyperv') return 'hyperv';
  if (incumbent === 'none') return 'none';
  // nutanix / rhv / openstack / other — show both common translations when available
  return 'both';
}

function collectFields(section: SectionDef): FieldDef[] {
  if (section.subsections?.length) {
    return section.subsections.flatMap((sub) => sub.fields);
  }
  return section.fields;
}

function passesAdvancedAndPlatform(
  field: FieldDef,
  answers: PlanAnswers,
  showAdvanced: boolean,
): boolean {
  if (field.advanced && !showAdvanced) return false;
  if (field.platforms && !field.platforms.includes(answers.platform)) return false;
  return true;
}

/**
 * Guide field inclusion:
 * - Always include fields with no dependsOn (so choices stay documented).
 * - Include dependsOn fields only when unlocked by the current selection.
 * - Still respect Advanced + platform filters.
 */
export function isGuideFieldIncluded(
  field: FieldDef,
  answers: PlanAnswers,
  showAdvanced: boolean,
): boolean {
  if (!passesAdvancedAndPlatform(field, answers, showAdvanced)) return false;
  if (!field.dependsOn?.length) return true;
  return isFieldVisible(field, answers, showAdvanced, true);
}

function buildOptions(field: FieldDef): StepGuideOptionEntry[] | undefined {
  if ((field.type !== 'select' && field.type !== 'radio') || !field.options?.length) {
    return undefined;
  }
  return field.options.map((opt) => {
    const g = resolveOptionGuide(field, opt.value, opt.label);
    return {
      value: opt.value,
      label: opt.label,
      detail: g.detail,
      fromVMware: g.fromVMware,
      fromHyperV: g.fromHyperV,
      disabled: opt.disabled,
      badge: opt.badge,
    };
  });
}

/**
 * Build Guide drawer content for the active wizard step.
 * Choice fields document all options; dependsOn fields appear only when unlocked.
 */
export function getStepGuide(
  stepId: string,
  answers: PlanAnswers,
  showAdvanced: boolean,
): StepGuide {
  const bias = guideBiasFromIncumbent(answers.incumbentPlatform);
  const section = findSection(stepId);
  const guide = resolveSectionGuide(stepId, section);
  const ocpVersion = answers.ocpVersion || '5.0';
  const title =
    section?.title ??
    TERMINAL_TITLES[stepId] ??
    stepId;

  const primaryDocsHref = guide.primaryDocsPath
    ? docsUrl(ocpVersion, guide.primaryDocsPath)
    : undefined;

  const incumbentTip = resolveIncumbentTip(guide.fromIncumbent, answers.incumbentPlatform);

  if (!section) {
    return {
      stepId,
      title,
      overview: guide.overview,
      primaryDocsHref,
      bias,
      incumbentTip,
      fields: [],
    };
  }

  if (!isSectionAvailable(section, answers)) {
    return {
      stepId,
      title,
      overview: `This section requires OpenShift ${section.minOcpVersion} or later (plan targets ${answers.ocpVersion}).`,
      primaryDocsHref,
      bias,
      incumbentTip: null,
      fields: [],
    };
  }

  const fieldsSource = section.subsections?.length ? collectFields(section) : section.fields;

  const fields: StepGuideFieldEntry[] = fieldsSource
    .filter((f) => isGuideFieldIncluded(f, answers, showAdvanced))
    .map((f) => {
      const g = resolveFieldGuide(f);
      const copy = resolveFieldCopy(f, answers);
      const docsHref =
        f.docsUrl || (f.docsPath ? docsUrl(ocpVersion, f.docsPath) : undefined);
      const options = buildOptions(f);
      const unlockedBySelection = Boolean(f.dependsOn?.length);
      return {
        id: f.id,
        label: copy.label,
        detail: copy.tooltip !== f.tooltip ? copy.tooltip : g.detail,
        fromVMware: g.fromVMware,
        fromHyperV: g.fromHyperV,
        docsHref,
        advanced: f.advanced,
        unlockedBySelection,
        options,
        pills: buildFieldPills(f, g, options, unlockedBySelection),
      };
    });

  return {
    stepId,
    title,
    overview: guide.overview,
    primaryDocsHref,
    bias,
    incumbentTip,
    fields,
  };
}

import type { IncumbentPlatform, NicRole, PlanAnswers } from '../planSchema.ts';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'select'
  | 'radio'
  | 'bond-select'
  | 'cpu-search'
  | 'disk-list'
  | 'nic-list'
  | 'agent-host-list'
  | 'string-list'
  | 'htpasswd-groups'
  | 'htpasswd-users'
  | 'operator-checklist';

/** Incumbent platforms that get “coming from…” Guide tips (excludes greenfield). */
export type IncumbentGuideKey = Exclude<IncumbentPlatform, 'none'>;

export interface FieldOption {
  value: string;
  label: string;
  disabled?: boolean;
  badge?: string;
  /** Per-option Guide education (helps choose among alternatives). */
  guide?: FieldGuide;
}

/** Richer education copy for the Guide drawer (optional per field). */
export interface FieldGuide {
  detail: string;
  fromVMware?: string;
  fromHyperV?: string;
  /**
   * Manual Guide pills. Auto pills (Advanced, Unlocked, Compare options,
   * Coming from) are derived in getStepGuide / the drawer.
   */
  tags?: GuideFieldTag[];
}

/** Author-controlled Guide field pills (shown as colored Labels). */
export type GuideFieldTag = 'critical';

/** Step-level education for the Guide drawer. */
export interface SectionGuide {
  overview: string;
  /**
   * Page-level “Coming from…” tip keyed by incumbent platform.
   * Shown in the Guide drawer when that platform is selected on Engagement.
   */
  fromIncumbent?: Partial<Record<IncumbentGuideKey, string>>;
  primaryDocsPath?: string;
}

export interface FieldDef {
  id: keyof PlanAnswers;
  label: string;
  /** Short plain-language subtitle shown under the label (jargon translation). */
  plainLabel?: string;
  type: FieldType;
  advanced?: boolean;
  /** Shown in Expert collapsible when Advanced is on (also requires advanced: true). */
  expert?: boolean;
  tooltip: string;
  docsPath?: string;
  docsUrl?: string;
  options?: FieldOption[];
  /**
   * For `bond-select`: only list bond groups from NIC inventory rows that include
   * this role (e.g. storage bonds on the Storage step).
   */
  bondRole?: NicRole;
  placeholder?: string;
  min?: number;
  /** Number range, or max items for `string-list`. */
  max?: number;
  dependsOn?: Array<{
    field: keyof PlanAnswers;
    equals?: unknown;
    notEquals?: unknown;
    in?: unknown[];
  }>;
  platforms?: Array<'baremetal' | 'aws' | 'azure' | 'gcp' | 'vsphere'>;
  exportHint?: string;
  required?: boolean;
  /** Static affirmative label for boolean checkboxes (never Yes/No). */
  checkboxLabel?: string;
  /**
   * When set, SectionForm renders this as a subsection heading the first time
   * a visible field in the group appears (progressive disclosure groups).
   */
  groupId?: string;
  groupTitle?: string;
  /** Optional Guide drawer education (falls back to tooltip when omitted). */
  guide?: FieldGuide;
}

export interface SectionDef {
  id: string;
  title: string;
  description: string;
  fields: FieldDef[];
  /**
   * When set, this section is only available when `answers.ocpVersion` is at least
   * this OpenShift minor (e.g. `"4.20"`).
   */
  minOcpVersion?: string;
  /** When set, the wizard renders nested sub-steps; LLD keeps one chapter with subheadings. */
  subsections?: SectionDef[];
  /** Optional Guide drawer overview for this step. */
  guide?: SectionGuide;
}

import type { Plan, PlanAnswers, TopologyMode } from './planSchema.ts';
import { topologyPreset } from './topology.ts';

/** Fields owned by virtualization, observability, and security-lifecycle steps. */
export const PRESET_BUNDLE_FIELD_KEYS = [
  'vmiCpuAllocationRatio',
  'memoryOvercommitPercentage',
  'platformReservedPercent',
  'defaultVmNetworkModel',
  'nodeFencingPlanned',
  'migrationPolicyNotes',
  'vmSnapshotsInScope',
  'vmBackupStrategy',
  'backupObjectStore',
  'vmBackupTargetNotes',
  'vmDrStrategy',
  'vmDrRpoRtoNotes',
  'mtvMigrationInScope',
  'mtvSourcePlatform',
  'mtvSourceConnectivity',
  'mtvMigrationNotes',
  'goldenImageStrategy',
  'goldenImageNotes',
  'featureGatesAdvanced',
  'virtNotes',
  'deschedulerInScope',
  'cpuManagerTopologyManager',
  'hugepagesStrategy',
  'softEvictionConfigured',
  'swapConfigured',
  'instanceTypesInScope',
  'nodeDisruptionPoliciesInScope',
  'userWorkloadMonitoring',
  'loggingStrategy',
  'alertRouting',
  'observabilityNotes',
  'upgradeValidationInScope',
  'errataManagementInScope',
  'liveVmWorkloadDuringPatching',
  'patchCadenceNotes',
  'securityLifecycleNotes',
  'virtRbacModel',
  'etcdBackupStrategy',
] as const satisfies readonly (keyof PlanAnswers)[];

export type PresetBundleFieldKey = (typeof PRESET_BUNDLE_FIELD_KEYS)[number];

const PRESET_BUNDLE_KEY_SET = new Set<string>(PRESET_BUNDLE_FIELD_KEYS);

/** Default values for preset-bundle fields not set by topologyPreset(). */
const PRESET_BUNDLE_DEFAULTS: Partial<PlanAnswers> = {
  vmiCpuAllocationRatio: 10,
  memoryOvercommitPercentage: 100,
  platformReservedPercent: 20,
  vmSnapshotsInScope: false,
  backupObjectStore: '',
  vmBackupTargetNotes: '',
  vmDrRpoRtoNotes: '',
  mtvSourcePlatform: 'vmware',
  mtvSourceConnectivity: '',
  mtvMigrationNotes: '',
  goldenImageNotes: '',
  featureGatesAdvanced: '',
  virtNotes: '',
  migrationPolicyNotes: '',
  loggingStrategy: 'not-planned',
  alertRouting: '',
  observabilityNotes: '',
  upgradeValidationInScope: false,
  errataManagementInScope: false,
  liveVmWorkloadDuringPatching: 'tbd',
  patchCadenceNotes: '',
  securityLifecycleNotes: '',
  deschedulerInScope: false,
  cpuManagerTopologyManager: false,
  hugepagesStrategy: 'transparent',
  softEvictionConfigured: false,
  swapConfigured: false,
  instanceTypesInScope: 'general',
  nodeDisruptionPoliciesInScope: false,
  virtRbacModel: 'virt-admin',
  etcdBackupStrategy: 'oadp',
};

export function topologyPresetLabel(mode: TopologyMode): string {
  switch (mode) {
    case 'sno':
      return 'Single-node (SNO)';
    case 'compact':
      return 'Compact HA';
    case 'hcp':
      return 'Hosted control plane';
    case 'two-node':
      return 'Two-node';
    case 'standard':
    default:
      return 'Standard HA';
  }
}

/** Full preset-bundle answers for a topology (topology preset + bundle defaults). */
export function presetBundleForTopology(mode: TopologyMode): Partial<PlanAnswers> {
  return {
    ...PRESET_BUNDLE_DEFAULTS,
    ...topologyPreset(mode),
  };
}

export function pickPresetBundleFields(answers: PlanAnswers): Partial<PlanAnswers> {
  const picked: Partial<PlanAnswers> = {};
  for (const key of PRESET_BUNDLE_FIELD_KEYS) {
    if (key in answers) {
      (picked as Record<string, unknown>)[key] = answers[key];
    }
  }
  return picked;
}

export function applyPresetBundleToAnswers(
  answers: PlanAnswers,
  mode: TopologyMode,
): PlanAnswers {
  return {
    ...answers,
    ...presetBundleForTopology(mode),
  };
}

export function isPresetBundleField(key: keyof PlanAnswers): boolean {
  return PRESET_BUNDLE_KEY_SET.has(key as string);
}

export interface AssumedDefaultRow {
  label: string;
  value: string;
}

function formatBool(v: boolean): string {
  return v ? 'Yes' : 'No';
}

function formatBackupStrategy(v: PlanAnswers['vmBackupStrategy']): string {
  const labels: Record<PlanAnswers['vmBackupStrategy'], string> = {
    'not-in-scope': 'Not in POC scope',
    'csi-snapshots': 'CSI VolumeSnapshots only',
    oadp: 'OADP (Velero + kubevirt plugin)',
    vendor: 'Vendor / partner backup',
    other: 'Other / custom',
  };
  return labels[v] ?? String(v);
}

function formatLogging(v: PlanAnswers['loggingStrategy']): string {
  const labels: Record<PlanAnswers['loggingStrategy'], string> = {
    'not-planned': 'Not planned',
    'cluster-logging': 'OpenShift Logging (Loki)',
    external: 'External / SIEM forward',
    tbd: 'TBD',
  };
  return labels[v] ?? String(v);
}

/** Read-only summary rows for hidden advanced sections in basic mode. */
export function assumedDefaultsSummary(answers: PlanAnswers): AssumedDefaultRow[] {
  return [
    {
      label: 'CPU allocation ratio',
      value: String(answers.vmiCpuAllocationRatio),
    },
    {
      label: 'Memory overcommit',
      value: `${answers.memoryOvercommitPercentage}%`,
    },
    {
      label: 'Platform reserve',
      value: `${answers.platformReservedPercent}%`,
    },
    {
      label: 'User Workload Monitoring',
      value: formatBool(answers.userWorkloadMonitoring),
    },
    {
      label: 'Logging',
      value: formatLogging(answers.loggingStrategy),
    },
    {
      label: 'MTV migration in scope',
      value: formatBool(answers.mtvMigrationInScope),
    },
    {
      label: 'VM backup strategy',
      value: formatBackupStrategy(answers.vmBackupStrategy),
    },
    {
      label: 'DR strategy',
      value: answers.vmDrStrategy.replace(/-/g, ' '),
    },
    {
      label: 'Node fencing planned',
      value: formatBool(answers.nodeFencingPlanned),
    },
    {
      label: 'Upgrade validation in scope',
      value: formatBool(answers.upgradeValidationInScope),
    },
    {
      label: 'Errata management in scope',
      value: formatBool(answers.errataManagementInScope),
    },
  ];
}

export function planWithPresetBundleApplied(plan: Plan): Plan {
  if (plan.showAdvanced) return plan;
  return {
    ...plan,
    answers: applyPresetBundleToAnswers(plan.answers, plan.answers.topologyMode),
  };
}

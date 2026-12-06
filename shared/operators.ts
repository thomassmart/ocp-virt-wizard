import { z } from 'zod';
import { mtvDocVersionForOcp, type DocPathKey } from './content/docs.ts';
import { DEFAULT_OCP_VERSION } from './ocpVersion.ts';
import type { PlanAnswers } from './planSchema.ts';

export const PocOperatorIdEnum = z.enum([
  'nmstate',
  'openshift-virtualization',
  'openshift-data-foundation',
  'metallb',
  'oadp',
  'lvms',
  'mtv',
  'local-storage',
  'node-maintenance',
  'network-observability',
  'cluster-logging',
  'compliance',
  'descheduler',
  'sriov',
]);
export type PocOperatorId = z.infer<typeof PocOperatorIdEnum>;

export type OperatorTier = 'required' | 'recommended' | 'optional';

export interface PocOperator {
  id: PocOperatorId;
  label: string;
  description: string;
  packageName: string;
  /** Subscription metadata.name when it differs from the package (e.g. lvms-operator → lvms). */
  subscriptionName?: string;
  channel: string;
  namespace: string;
  /** OperatorGroup metadata.name when it differs from the generated default (e.g. MTV uses migration). */
  operatorGroupName?: string;
  /** single = OperatorGroup targets operator namespace; all-namespaces = cluster-scoped install. */
  operatorGroup: 'single' | 'all-namespaces';
  defaultSelected: boolean;
  tier: OperatorTier;
  /** When true, shown in Expert collapsible on Operators step. */
  expert?: boolean;
  /** Subscription YAML is emitted under another config-export area instead. */
  exportElsewhere?: 'virtualization';
  docsPath?: DocPathKey;
}

/** Curated day-2 operators for virt POC planning. */
export const POC_OPERATORS: PocOperator[] = [
  {
    id: 'nmstate',
    label: 'NMState',
    description:
      'Declarative host networking — bonds, LACP, VLANs, and DNS on bare-metal nodes.',
    packageName: 'kubernetes-nmstate-operator',
    channel: 'stable',
    namespace: 'openshift-nmstate',
    operatorGroup: 'single',
    defaultSelected: true,
    tier: 'required',
    docsPath: 'nmstate',
  },
  {
    id: 'openshift-virtualization',
    label: 'OpenShift Virtualization',
    description:
      'KubeVirt-based VM platform (HyperConverged operator). Required for this POC wizard.',
    packageName: 'kubevirt-hyperconverged',
    channel: 'stable',
    namespace: 'openshift-cnv',
    operatorGroup: 'single',
    defaultSelected: true,
    tier: 'required',
    exportElsewhere: 'virtualization',
    docsPath: 'virtInstall',
  },
  {
    id: 'mtv',
    label: 'Migration Toolkit for Virtualization (MTV)',
    description:
      'Migrate VMs from VMware, RHV, OpenStack, OVA, or a remote OpenShift Virtualization cluster. The subscription channel is release-v5.0 on OpenShift 5 and release-v2.9 on OpenShift 4.20–4.22.',
    packageName: 'mtv-operator',
    channel: 'release-v2.9',
    namespace: 'openshift-mtv',
    operatorGroup: 'single',
    operatorGroupName: 'migration',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'mtv',
  },
  {
    id: 'openshift-data-foundation',
    label: 'OpenShift Data Foundation',
    description: 'Software-defined storage for block, file, and object workloads on bare metal.',
    packageName: 'odf-operator',
    channel: 'stable',
    namespace: 'openshift-storage',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'odf',
  },
  {
    id: 'metallb',
    label: 'MetalLB',
    description: 'Load-balancer services for bare-metal clusters without an external LB appliance.',
    packageName: 'metallb-operator',
    channel: 'stable',
    namespace: 'metallb-system',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'metallb',
  },
  {
    id: 'oadp',
    label: 'OADP (Backup/Restore)',
    description: 'Application backup and restore — common for VM and namespace protection POCs.',
    packageName: 'oadp-operator',
    channel: 'stable',
    namespace: 'openshift-adp',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'oadp',
  },
  {
    id: 'lvms',
    label: 'LVM Storage (LVMS)',
    description:
      'Node-local logical volumes for RWO PVCs — selected automatically when storage is LVMS.',
    packageName: 'lvms-operator',
    subscriptionName: 'lvms',
    channel: 'stable',
    namespace: 'openshift-lvm-storage',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'lvms',
  },
  {
    id: 'local-storage',
    label: 'Local Storage Operator',
    description: 'Discover and expose local disks as persistent volumes (distinct from LVMS/ODF).',
    packageName: 'local-storage-operator',
    channel: 'stable',
    namespace: 'openshift-local-storage',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'optional',
    docsPath: 'localStorage',
  },
  {
    id: 'node-maintenance',
    label: 'Node Maintenance Operator',
    description:
      'Simplifies cordon and drain for node maintenance — recommended with OpenShift Virtualization.',
    packageName: 'node-maintenance-operator',
    channel: 'stable',
    namespace: 'openshift-workload-availability',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'nodeMaintenance',
  },
  {
    id: 'network-observability',
    label: 'Network Observability',
    description:
      'Additional insight into node and VM network utilization — consider for Multus or dedicated LM networks.',
    packageName: 'network-observability-operator',
    channel: 'stable',
    namespace: 'netobserv',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'networkObservability',
  },
  {
    id: 'cluster-logging',
    label: 'Cluster Logging (Loki)',
    description:
      'Centralized log collection and forwarding — selected when OpenShift Logging is planned.',
    packageName: 'cluster-logging',
    subscriptionName: 'instance',
    channel: 'stable',
    namespace: 'openshift-logging',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'recommended',
    docsPath: 'logging',
  },
  {
    id: 'compliance',
    label: 'Compliance Operator',
    description: 'Automated compliance scanning (CIS, NIST, PCI, etc.) — optional for regulated POCs.',
    packageName: 'compliance-operator',
    channel: 'stable',
    namespace: 'openshift-compliance',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'optional',
    expert: true,
    docsPath: 'compliance',
  },
  {
    id: 'descheduler',
    label: 'Descheduler',
    description:
      'Rebalances VM placement via live migration when nodes are over/under-utilized — recommended for virt.',
    packageName: 'cluster-kube-descheduler',
    channel: 'stable',
    namespace: 'openshift-kube-descheduler-operator',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'optional',
    expert: true,
    docsPath: 'descheduler',
  },
  {
    id: 'sriov',
    label: 'SR-IOV Network Operator',
    description:
      'Exposes SR-IOV virtual functions to pods and VMs — selected when SR-IOV secondary networks are planned.',
    packageName: 'sriov-network-operator',
    channel: 'stable',
    namespace: 'openshift-sriov-network-operator',
    operatorGroup: 'single',
    defaultSelected: false,
    tier: 'optional',
    expert: true,
    docsPath: 'sriov',
  },
];

export const OPERATOR_HUB_NOTE =
  'Additional operators are available in OpenShift OperatorHub. This wizard curates a POC-focused subset; install others manually or extend the plan in Operator notes.';

export function defaultSelectedOperators(): PocOperatorId[] {
  const manual = POC_OPERATORS.filter((op) => op.defaultSelected).map((op) => op.id);
  return syncDerivedOperatorSelections(manual, {
    storageProvider: 'verified-csi',
    mtvMigrationInScope: true,
  });
}

/** Keep operator selections aligned with storage, MTV, VIP mechanism, and SR-IOV. */
export function syncDerivedOperatorSelections(
  selected: PocOperatorId[],
  answers: Pick<PlanAnswers, 'storageProvider' | 'mtvMigrationInScope'> &
    Partial<Pick<PlanAnswers, 'vipMechanism' | 'sriovRequired'>>,
): PocOperatorId[] {
  const set = new Set(selected);
  if (answers.storageProvider === 'lvm') {
    set.add('lvms');
  } else {
    set.delete('lvms');
  }
  if (answers.storageProvider === 'odf') {
    set.add('openshift-data-foundation');
    // Bare-metal ODF needs LocalVolumeSet PVs from the Local Storage Operator.
    set.add('local-storage');
  } else {
    set.delete('openshift-data-foundation');
  }
  if (answers.vipMechanism === 'metallb') {
    set.add('metallb');
  } else {
    set.delete('metallb');
  }
  if (answers.mtvMigrationInScope) {
    set.add('mtv');
  } else {
    set.delete('mtv');
  }
  if (answers.sriovRequired) {
    set.add('sriov');
  } else {
    set.delete('sriov');
  }
  return POC_OPERATORS.filter((op) => set.has(op.id)).map((op) => op.id);
}

/** @deprecated Use syncDerivedOperatorSelections */
export function syncSelectedOperatorsForStorage(
  selected: PocOperatorId[],
  storageProvider: PlanAnswers['storageProvider'],
): PocOperatorId[] {
  return syncDerivedOperatorSelections(selected, {
    storageProvider,
    mtvMigrationInScope: false,
  });
}

export function pocOperatorById(id: PocOperatorId): PocOperator | undefined {
  return POC_OPERATORS.find((op) => op.id === id);
}

export function operatorsByTier(tier: OperatorTier): PocOperator[] {
  return POC_OPERATORS.filter((op) => op.tier === tier);
}

/** Operators selected in the plan that should appear in the Operators config-export area. */
export function operatorsForConfigExport(selected: PocOperatorId[]): PocOperator[] {
  const set = new Set(selected);
  return POC_OPERATORS.filter((op) => set.has(op.id) && !op.exportElsewhere);
}

export function formatSelectedOperatorsSummary(selected: PocOperatorId[]): string {
  if (!selected.length) return '_None_';
  return POC_OPERATORS.filter((op) => selected.includes(op.id))
    .map((op) => op.label)
    .join(', ');
}

/** Why an operator checkbox cannot be toggled (undefined = enabled). */
export function operatorToggleDisabledReason(
  id: PocOperatorId,
  answers: PlanAnswers,
): string | undefined {
  if (id === 'nmstate' || id === 'openshift-virtualization') {
    return 'Required for this POC wizard.';
  }
  if (id === 'lvms' && answers.storageProvider === 'lvm') {
    return 'Synced with LVMS storage — change the Storage approach to deselect.';
  }
  if (id === 'openshift-data-foundation' && answers.storageProvider === 'odf') {
    return 'Synced with ODF storage — change the Storage approach to deselect.';
  }
  if (id === 'metallb' && answers.vipMechanism === 'metallb') {
    return 'Synced with MetalLB VIP mechanism — change API/apps load balancing to deselect.';
  }
  if (id === 'sriov' && answers.sriovRequired) {
    return 'Synced with SR-IOV secondary networks — change the network type to deselect.';
  }
  if (id === 'local-storage' && answers.storageProvider === 'odf') {
    return 'Synced with ODF on bare metal — LocalVolumeSet PVs back the StorageCluster.';
  }
  if (id === 'oadp' && answers.vmBackupStrategy === 'oadp') {
    return 'Synced with OADP VM backup — change the backup strategy to deselect.';
  }
  if (
    id === 'network-observability' &&
    (answers.multusSecondaryNetworks || answers.dedicatedLiveMigrationNetwork)
  ) {
    return 'Synced with Multus or dedicated live-migration networking.';
  }
  return undefined;
}

/**
 * Answer fields to update when the user toggles an operator checkbox.
 * Keeps auto-derived operators in sync with their source fields (e.g. MTV ↔ migration scope).
 */
export function operatorToggleAnswerPatch(
  id: PocOperatorId,
  checked: boolean,
  answers: PlanAnswers,
): Partial<PlanAnswers> {
  const selected = new Set(answers.selectedOperators ?? []);
  if (checked) {
    selected.add(id);
  } else {
    selected.delete(id);
  }

  const patch: Partial<PlanAnswers> = {
    selectedOperators: POC_OPERATORS.filter((op) => selected.has(op.id)).map((op) => op.id),
  };

  switch (id) {
    case 'mtv':
      patch.mtvMigrationInScope = checked;
      break;
    case 'cluster-logging':
      patch.loggingStrategy = checked ? 'cluster-logging' : 'not-planned';
      break;
    case 'descheduler':
      patch.deschedulerInScope = checked;
      break;
    case 'node-maintenance':
      if (checked) {
        patch.upgradeValidationInScope = true;
      } else {
        patch.upgradeValidationInScope = false;
        patch.errataManagementInScope = false;
      }
      break;
    case 'lvms':
      if (checked && answers.storageProvider !== 'lvm') {
        patch.storageProvider = 'lvm';
      }
      break;
    case 'openshift-data-foundation':
      if (checked && answers.storageProvider !== 'odf') {
        patch.storageProvider = 'odf';
      } else if (!checked && answers.storageProvider === 'odf') {
        patch.storageProvider = 'verified-csi';
      }
      break;
    case 'metallb':
      if (checked) {
        patch.vipMechanism = 'metallb';
      } else if (answers.vipMechanism === 'metallb') {
        patch.vipMechanism = 'tbd';
      }
      break;
    case 'sriov':
      patch.sriovRequired = checked;
      if (checked) {
        patch.multusSecondaryNetworks = true;
        patch.secondaryNetworkType = 'sriov';
      }
      break;
    case 'oadp':
      patch.vmBackupStrategy = checked ? 'oadp' : 'not-in-scope';
      break;
    default:
      break;
  }

  return patch;
}

function operatorGroupYaml(op: PocOperator): string {
  const name = op.operatorGroupName ?? `${op.id.replace(/[^a-z0-9]+/g, '-')}-group`;
  if (op.operatorGroup === 'all-namespaces') {
    return `apiVersion: operators.coreos.com/v1
kind: OperatorGroup
metadata:
  name: ${name}
  namespace: ${op.namespace}
spec: {}`;
  }
  return `apiVersion: operators.coreos.com/v1
kind: OperatorGroup
metadata:
  name: ${name}
  namespace: ${op.namespace}
spec:
  targetNamespaces:
    - ${op.namespace}`;
}

/** Namespace, OperatorGroup, and Subscription manifests for one operator. */
export function operatorSubscriptionManifests(
  op: PocOperator,
  ocpVersion: string = DEFAULT_OCP_VERSION,
): string[] {
  const subscriptionMetadataName = op.subscriptionName ?? op.packageName;
  const channel =
    op.id === 'mtv' ? `release-v${mtvDocVersionForOcp(ocpVersion)}` : op.channel;
  return [
    `apiVersion: v1
kind: Namespace
metadata:
  name: ${op.namespace}`,
    operatorGroupYaml(op),
    `apiVersion: operators.coreos.com/v1alpha1
kind: Subscription
metadata:
  name: ${subscriptionMetadataName}
  namespace: ${op.namespace}
spec:
  channel: ${channel}
  name: ${op.packageName}
  source: redhat-operators
  sourceNamespace: openshift-marketplace
  installPlanApproval: Automatic`,
  ];
}

/**
 * Operand CRs that must exist after the operator CSV is Succeeded.
 * Apply these in a second pass — CRDs are not present until the operator installs.
 */
export function operatorOperandManifests(op: PocOperator): string[] {
  switch (op.id) {
    case 'nmstate':
      return [`apiVersion: nmstate.io/v1
kind: NMState
metadata:
  name: nmstate
spec: {}`];
    case 'metallb':
      return [`apiVersion: metallb.io/v1beta1
kind: MetalLB
metadata:
  name: metallb
  namespace: ${op.namespace}
spec: {}`];
    case 'mtv':
      return [`apiVersion: forklift.konveyor.io/v1beta1
kind: ForkliftController
metadata:
  name: forklift-controller
  namespace: ${op.namespace}
spec:
  feature_ui_plugin: true
  feature_validation: true
  feature_volume_populator: true`];
    case 'sriov':
      return [`apiVersion: sriovnetwork.openshift.io/v1
kind: SriovOperatorConfig
metadata:
  name: default
  namespace: ${op.namespace}
spec:
  enableInjector: true
  enableOperatorWebhook: true
  logLevel: 2`];
    default:
      return [];
  }
}

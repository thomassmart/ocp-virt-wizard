import type {
  NadCniBackend,
  NodeNic,
  PlanAnswers,
  SecondaryNetworkType,
  TopologyMode,
} from './planSchema.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';
import { isBondValidForRole } from './nicBonds.ts';
import {
  POC_OPERATORS,
  syncDerivedOperatorSelections,
  type PocOperatorId,
} from './operators.ts';

/** Sum of NIC ports and max link speed from inventory rows. */
export function deriveNicSummaries(nodeNics: NodeNic[]): {
  nicsPerNode: number;
  nicSpeedGbps: number;
} | null {
  if (!nodeNics.length) return null;
  const nicsPerNode = Math.min(
    16,
    Math.max(
      1,
      nodeNics.reduce((sum, n) => sum + Math.max(1, n.count || 0), 0),
    ),
  );
  const nicSpeedGbps = Math.min(
    400,
    Math.max(1, ...nodeNics.map((n) => Math.max(1, n.speedGbps || 1))),
  );
  return { nicsPerNode, nicSpeedGbps };
}

/** Human-readable NIC inventory for prereqs / LLD (e.g. 2×10G Intel baseboard + 4×25G Mellanox). */
export function formatNodeNicsSummary(nodeNics: NodeNic[]): string {
  if (!nodeNics.length) return '';
  return nodeNics
    .map((n) => {
      const vendor = n.vendor.trim() || 'NIC';
      const place = n.placement === 'baseboard' ? ' baseboard' : '';
      return `${n.count}×${n.speedGbps}G ${vendor}${place}`;
    })
    .join(' + ');
}

const CNI_FROM_SECONDARY: Record<SecondaryNetworkType, NadCniBackend> = {
  bridge: 'bridge',
  'ovn-secondary': 'ovn-k8s-cni-overlay',
  macvlan: 'macvlan',
  sriov: 'sriov',
};

/** Derive haControlPlane from topology + counts (do not trust imported JSON blindly). */
export function deriveHaControlPlane(answers: PlanAnswers): boolean {
  const mode: TopologyMode = answers.topologyMode;
  if (mode === 'sno' || mode === 'two-node') return false;
  if (mode === 'hcp') return true;
  return answers.controlPlaneCount >= 3;
}

/** Sync SR-IOV flag and NAD CNI backend from secondary network type. */
export function applyNetworkDerivations(answers: PlanAnswers): PlanAnswers {
  const sriovRequired =
    answers.multusSecondaryNetworks && answers.secondaryNetworkType === 'sriov';
  const nadCniBackend = answers.multusSecondaryNetworks
    ? CNI_FROM_SECONDARY[answers.secondaryNetworkType]
    : answers.nadCniBackend;
  let selectedOperators = syncDerivedOperatorSelections(
    answers.selectedOperators ?? [],
    { ...answers, sriovRequired },
  );
  selectedOperators = syncDerivedOperatorsFromAnswers(selectedOperators, {
    ...answers,
    sriovRequired,
  });
  // Built-in keepalived and external LB use one address for API :6443 and apps/console :443.
  const ingressVip = apiIngressShareFrontdoorIp(answers.vipMechanism)
    ? answers.apiVip
    : answers.ingressVip;
  const nicSummary = deriveNicSummaries(answers.nodeNics ?? []);
  const nics = answers.nodeNics ?? [];
  const storageNetworkBond = isBondValidForRole(nics, 'storage', answers.storageNetworkBond)
    ? answers.storageNetworkBond
    : '';
  const liveMigrationNetworkBond = isBondValidForRole(
    nics,
    'live-migration',
    answers.liveMigrationNetworkBond,
  )
    ? answers.liveMigrationNetworkBond
    : '';
  return {
    ...answers,
    sriovRequired,
    nadCniBackend,
    haControlPlane: deriveHaControlPlane(answers),
    // LVMS is node-local — shared RWX does not apply.
    rwxAvailable: answers.storageProvider === 'lvm' ? false : answers.rwxAvailable,
    selectedOperators,
    ingressVip,
    storageNetworkBond,
    liveMigrationNetworkBond,
    ...(nicSummary ?? {}),
  };
}

/** Auto-add operators based on logging, lifecycle, networking, and virt scope. */
export function syncDerivedOperatorsFromAnswers(
  selected: PocOperatorId[],
  answers: PlanAnswers,
): PocOperatorId[] {
  const set = new Set(selected);
  if (answers.loggingStrategy === 'cluster-logging') {
    set.add('cluster-logging');
  } else {
    set.delete('cluster-logging');
  }
  if (answers.upgradeValidationInScope || answers.errataManagementInScope) {
    set.add('node-maintenance');
  } else {
    set.delete('node-maintenance');
  }
  if (answers.multusSecondaryNetworks || answers.dedicatedLiveMigrationNetwork) {
    set.add('network-observability');
  } else {
    set.delete('network-observability');
  }
  if (answers.deschedulerInScope) {
    set.add('descheduler');
  } else {
    set.delete('descheduler');
  }
  if (answers.vmBackupStrategy === 'oadp') {
    set.add('oadp');
  } else {
    set.delete('oadp');
  }
  return POC_OPERATORS.filter((op) => set.has(op.id)).map((op) => op.id);
}

export function defaultDiskPurpose(
  storageProvider: PlanAnswers['storageProvider'],
): PlanAnswers['additionalDisks'][number]['purpose'] {
  if (storageProvider === 'odf') return 'odf';
  if (storageProvider === 'lvm') return 'lvms';
  return 'other';
}

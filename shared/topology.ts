import type { PlanAnswers, TopologyMode } from './planSchema.ts';

/** Shared “easy path” answers applied with every topology preset. */
const EASY_PATH: Partial<PlanAnswers> = {
  installMethod: 'assisted',
  vipMechanism: 'keepalived',
  bootMethod: 'redfish-vmedia',
  uefiBoot: true,
  raidMode: 'jbod',
  userWorkloadMonitoring: true,
  vmBackupStrategy: 'not-in-scope',
  vmDrStrategy: 'not-in-scope',
  nodeFencingPlanned: false,
  mtvMigrationInScope: true,
  goldenImageStrategy: 'not-planned',
  multusSecondaryNetworks: false,
  sriovRequired: false,
  nmstateDesired: false,
  defaultVmNetworkModel: 'pod',
  volumeModePreference: 'block',
};

const MULTI_NODE_STORAGE_NET: Partial<PlanAnswers> = {
  storageProvider: 'verified-csi',
  rwxAvailable: true,
  storageNetworkPlanned: false,
  storageNetworkCidr: '192.168.100.0/24',
  dedicatedLiveMigrationNetwork: false,
  liveMigrationNetworkCidr: '192.168.200.0/24',
  liveMigrationRequired: true,
};

/**
 * Derive the easiest full architecture for the selected topology
 * (counts, storage, networks, and shared easy-path defaults).
 */
export function topologyPreset(mode: TopologyMode): Partial<PlanAnswers> {
  switch (mode) {
    case 'sno':
      return {
        ...EASY_PATH,
        topologyMode: 'sno',
        controlPlaneCount: 1,
        workerCount: 0,
        haControlPlane: false,
        liveMigrationRequired: false,
        dedicatedLiveMigrationNetwork: false,
        liveMigrationNetworkCidr: '',
        liveMigrationNetworkVlan: '',
        storageProvider: 'lvm',
        rwxAvailable: false,
        storageNetworkPlanned: false,
        storageNetworkCidr: '',
        storageNetworkVlan: '',
        ramPerNodeGiB: 64,
        ramPerControlPlaneGiB: 64,
        ramPerWorkerGiB: 64,
      };
    case 'compact':
      return {
        ...EASY_PATH,
        ...MULTI_NODE_STORAGE_NET,
        topologyMode: 'compact',
        controlPlaneCount: 3,
        workerCount: 0,
        haControlPlane: true,
        ramPerNodeGiB: 64,
        ramPerControlPlaneGiB: 64,
        ramPerWorkerGiB: 64,
      };
    case 'two-node':
      // Not selectable in UI yet — keep schema-safe defaults if imported
      return {
        ...EASY_PATH,
        topologyMode: 'two-node',
        controlPlaneCount: 2,
        workerCount: 0,
        haControlPlane: false,
        liveMigrationRequired: false,
        dedicatedLiveMigrationNetwork: false,
        storageProvider: 'lvm',
        rwxAvailable: false,
        storageNetworkPlanned: false,
      };
    case 'hcp':
      // Control plane runs on a management cluster; workers are the virt footprint.
      return {
        ...EASY_PATH,
        ...MULTI_NODE_STORAGE_NET,
        topologyMode: 'hcp',
        controlPlaneCount: 0,
        workerCount: 3,
        haControlPlane: true,
        ramPerControlPlaneGiB: 32,
        ramPerWorkerGiB: 64,
        ramPerNodeGiB: 64,
      };
    case 'standard':
    default:
      return {
        ...EASY_PATH,
        ...MULTI_NODE_STORAGE_NET,
        topologyMode: 'standard',
        controlPlaneCount: 3,
        workerCount: 3,
        haControlPlane: true,
        ramPerControlPlaneGiB: 32,
        ramPerWorkerGiB: 64,
        ramPerNodeGiB: 64,
      };
  }
}

export function topologySummary(answers: PlanAnswers): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];

  if (answers.topologyMode === 'sno') {
    rows.push({ label: 'Total nodes', value: '1 (combined control plane / worker)' });
    rows.push({ label: 'HA control plane', value: 'No' });
    return rows;
  }

  if (answers.topologyMode === 'compact') {
    rows.push({
      label: 'Compact nodes',
      value: String(Math.max(3, answers.controlPlaneCount)),
    });
    rows.push({
      label: 'Schedulable control plane',
      value: 'Yes (masters run workloads)',
    });
    rows.push({ label: 'HA control plane', value: answers.controlPlaneCount >= 3 ? 'Yes' : 'No' });
    return rows;
  }

  if (answers.topologyMode === 'hcp') {
    rows.push({
      label: 'Control plane',
      value: 'Hosted (external management cluster)',
    });
    rows.push({
      label: 'Worker nodes',
      value: String(answers.workerCount),
    });
    rows.push({ label: 'HA control plane', value: 'Yes (hosted)' });
    return rows;
  }

  rows.push({
    label: 'Control plane nodes',
    value: String(answers.controlPlaneCount),
  });
  rows.push({
    label: 'Dedicated worker nodes',
    value: String(answers.workerCount),
  });
  rows.push({
    label: 'HA control plane',
    value: answers.haControlPlane ? 'Yes' : 'No',
  });
  return rows;
}

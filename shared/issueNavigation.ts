import type { PlanAnswers } from './planSchema.ts';
import type { PlanIssue } from './planAnalysis.ts';

const CIDR_FIELD_BY_NETWORK: Record<string, keyof PlanAnswers> = {
  'machine network': 'machineNetworkCidr',
  'cluster (pod) network': 'clusterNetworkCidr',
  'service network': 'serviceNetworkCidr',
  'storage network': 'storageNetworkCidr',
  'live migration network': 'liveMigrationNetworkCidr',
};

/** Static analyzer issue ids → wizard jump targets (keep in sync with planAnalysis). */
const ISSUE_NAV: Partial<
  Record<string, { sectionId: string; fieldId?: keyof PlanAnswers }>
> = {
  'cidr-calc-error': { sectionId: 'networking', fieldId: 'clusterNetworkCidr' },
  'vip-api-outside-machine': { sectionId: 'networking', fieldId: 'apiVip' },
  'vip-ingress-outside-machine': { sectionId: 'networking', fieldId: 'ingressVip' },
  'vip-api-equals-ingress': { sectionId: 'networking', fieldId: 'ingressVip' },
  'disk-os-too-small': { sectionId: 'hardware-disks', fieldId: 'localDiskPerNodeGiB' },
  'sno-cpu-low': { sectionId: 'hardware-cpu', fieldId: 'socketsPerNode' },
  'sno-ram-low': { sectionId: 'hardware-memory', fieldId: 'ramPerNodeGiB' },
  'sno-virt-ram-low': { sectionId: 'hardware-memory', fieldId: 'ramPerNodeGiB' },
  'sno-odf': { sectionId: 'storage', fieldId: 'storageProvider' },
  'compact-cpu-low': { sectionId: 'hardware-cpu', fieldId: 'socketsPerNode' },
  'compact-ram-low': { sectionId: 'hardware-memory', fieldId: 'ramPerNodeGiB' },
  'worker-cpu-low': { sectionId: 'hardware-cpu', fieldId: 'socketsPerNode' },
  'worker-ram-low': { sectionId: 'hardware-memory', fieldId: 'ramPerWorkerGiB' },
  'cp-cpu-low': { sectionId: 'hardware-cpu', fieldId: 'socketsPerNode' },
  'cp-ram-low': { sectionId: 'hardware-memory', fieldId: 'ramPerControlPlaneGiB' },
  'odf-node-count': { sectionId: 'topology', fieldId: 'workerCount' },
  'odf-no-extra-disks': { sectionId: 'storage', fieldId: 'additionalDisks' },
  'customer-empty': { sectionId: 'engagement', fieldId: 'customerName' },
  'platform-not-bm': { sectionId: 'platform', fieldId: 'platform' },
  'ha-cp-count': { sectionId: 'topology', fieldId: 'controlPlaneCount' },
  'sno-live-migration': { sectionId: 'topology', fieldId: 'liveMigrationRequired' },
  'arm64-live-migration': { sectionId: 'hardware-cpu', fieldId: 'cpuArch' },
  's390x-sriov': { sectionId: 'networking', fieldId: 'secondaryNetworkType' },
  'lm-no-rwx': { sectionId: 'storage', fieldId: 'rwxAvailable' },
  'lm-worker-count': { sectionId: 'topology', fieldId: 'workerCount' },
  'lm-net-recommended': { sectionId: 'networking', fieldId: 'dedicatedLiveMigrationNetwork' },
  'lvm-lm': { sectionId: 'storage', fieldId: 'storageProvider' },
  'lvm-rwx': { sectionId: 'storage', fieldId: 'rwxAvailable' },
  'csi-rwx': { sectionId: 'storage', fieldId: 'rwxAvailable' },
  'csi-snap': { sectionId: 'storage', fieldId: 'csiSnapshotClassPlanned' },
  'storage-net-missing': { sectionId: 'storage', fieldId: 'storageNetworkPlanned' },
  'storage-cidr-empty': { sectionId: 'storage', fieldId: 'storageNetworkCidr' },
  'storage-bond-empty': { sectionId: 'storage', fieldId: 'storageNetworkBond' },
  'lm-bond-empty': { sectionId: 'networking', fieldId: 'liveMigrationNetworkBond' },
  'dr-multi-cluster': { sectionId: 'security-lifecycle', fieldId: 'vmDrStrategy' },
  'backup-snapshots-scope': { sectionId: 'security-lifecycle', fieldId: 'vmSnapshotsInScope' },
  'dr-lvm': { sectionId: 'storage', fieldId: 'storageProvider' },
  'raid-odf': { sectionId: 'hardware-firmware', fieldId: 'raidMode' },
  uefi: { sectionId: 'hardware-firmware', fieldId: 'uefiBoot' },
  'cpu-hetero': { sectionId: 'hardware-cpu', fieldId: 'cpuHomogeneous' },
  'olm-mirror': { sectionId: 'install', fieldId: 'olmCatalogMirrored' },
  'mirror-registry-missing': { sectionId: 'install', fieldId: 'mirrorRegistry' },
  'ipi-bmc': { sectionId: 'hardware-firmware', fieldId: 'bmcReachable' },
  'ipi-vips': { sectionId: 'networking', fieldId: 'apiVip' },
  'agent-host-count': { sectionId: 'install', fieldId: 'agentHosts' },
  'agent-host-roles': { sectionId: 'install', fieldId: 'agentHosts' },
  'agent-host-incomplete': { sectionId: 'install', fieldId: 'agentHosts' },
  'agent-rendezvous': { sectionId: 'install', fieldId: 'rendezvousIp' },
  'agent-vips': { sectionId: 'networking', fieldId: 'apiVip' },
  'idp-none-yet': { sectionId: 'identity', fieldId: 'identityProvider' },
  'idp-endpoint-empty': { sectionId: 'identity', fieldId: 'idpEndpointOrIssuer' },
  'idp-ldap-sync-attr': { sectionId: 'identity', fieldId: 'idpGroupClaimOrAttribute' },
  'microseg-multus': { sectionId: 'networking', fieldId: 'networkMicroSegmentationInScope' },
  'microseg-nsx-parity': { sectionId: 'networking', fieldId: 'networkMicroSegmentationInScope' },
  'lifecycle-live-vm': { sectionId: 'security-lifecycle', fieldId: 'liveVmWorkloadDuringPatching' },
  'single-nic-risk': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-inventory-empty': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-storage-role': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-lm-role': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-sriov-kind': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-passthrough-kind': { sectionId: 'networking', fieldId: 'nodeNics' },
  'nic-isolation-ports': { sectionId: 'networking', fieldId: 'nodeNics' },
  'pod-network-production': { sectionId: 'virtualization', fieldId: 'defaultVmNetworkModel' },
  'bridge-microseg': { sectionId: 'networking', fieldId: 'secondaryNetworkType' },
  'third-party-unsupported': { sectionId: 'storage', fieldId: 'thirdPartyStorageVendor' },
  'rhcos-disk-floor': { sectionId: 'hardware-disks', fieldId: 'localDiskPerNodeGiB' },
  'etcd-boot-disk-read-intensive': { sectionId: 'hardware-disks', fieldId: 'rhcosDiskIoProfile' },
  'snapshot-class-missing': { sectionId: 'storage', fieldId: 'csiSnapshotClassPlanned' },
};

/** Exported for completeness tests against analyzePlan ids. */
export function listStaticIssueNavIds(): readonly string[] {
  return Object.keys(ISSUE_NAV);
}

function navForIssueId(id: string): { sectionId: string; fieldId?: keyof PlanAnswers } | null {
  const exact = ISSUE_NAV[id];
  if (exact) return exact;

  if (id.startsWith('cidr-invalid-')) {
    const name = id.slice('cidr-invalid-'.length);
    return {
      sectionId: 'networking',
      fieldId: CIDR_FIELD_BY_NETWORK[name] ?? 'machineNetworkCidr',
    };
  }
  if (id.startsWith('cidr-overlap-') || id.startsWith('cidr-ovn-')) {
    return { sectionId: 'networking', fieldId: 'machineNetworkCidr' };
  }

  return null;
}

/** Attach wizard navigation hints to plan issues (errors always when mappable). */
export function enrichIssueNavigation(issue: PlanIssue): PlanIssue {
  if (issue.sectionId) return issue;
  const nav = navForIssueId(issue.id);
  if (!nav) return issue;
  return { ...issue, sectionId: nav.sectionId, fieldId: nav.fieldId };
}

export function sectionTitleForId(sectionId: string): string {
  const titles: Record<string, string> = {
    engagement: 'Engagement',
    platform: 'Platform',
    topology: 'Topology',
    networking: 'Networking',
    storage: 'Cluster storage',
    identity: 'Identity & access',
    install: 'Install',
    operators: 'Operators',
    virtualization: 'Virtualization',
    observability: 'Observability',
    'security-lifecycle': 'Security & lifecycle',
    capacity: 'Cluster capacity',
    'hardware-cpu': 'CPU',
    'hardware-memory': 'Memory',
    'hardware-disks': 'Node storage',
    'hardware-firmware': 'Firmware',
  };
  return titles[sectionId] ?? sectionId;
}

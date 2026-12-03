import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan } from './planSchema.ts';
import { analyzePlan } from './planAnalysis.ts';
import { enrichIssueNavigation, listStaticIssueNavIds } from './issueNavigation.ts';

/** Static analyzer ids that should always have ISSUE_NAV entries (excl. dynamic cidr-*). */
const KNOWN_STATIC_ISSUE_IDS = [
  'cidr-calc-error',
  'vip-api-outside-machine',
  'vip-ingress-outside-machine',
  'vip-api-equals-ingress',
  'disk-os-too-small',
  'sno-cpu-low',
  'sno-ram-low',
  'sno-virt-ram-low',
  'sno-odf',
  'compact-cpu-low',
  'compact-ram-low',
  'worker-cpu-low',
  'worker-ram-low',
  'cp-cpu-low',
  'cp-ram-low',
  'odf-node-count',
  'odf-no-extra-disks',
  'customer-empty',
  'platform-not-bm',
  'ha-cp-count',
  'sno-live-migration',
  'arm64-live-migration',
  's390x-sriov',
  'lm-no-rwx',
  'lm-worker-count',
  'lm-net-recommended',
  'lvm-lm',
  'lvm-rwx',
  'csi-rwx',
  'csi-snap',
  'storage-net-missing',
  'storage-cidr-empty',
  'storage-bond-empty',
  'lm-bond-empty',
  'dr-multi-cluster',
  'backup-snapshots-scope',
  'dr-lvm',
  'raid-odf',
  'uefi',
  'cpu-hetero',
  'olm-mirror',
  'mirror-registry-missing',
  'ipi-bmc',
  'ipi-vips',
  'agent-host-count',
  'agent-host-roles',
  'agent-host-incomplete',
  'agent-rendezvous',
  'agent-vips',
  'idp-none-yet',
  'idp-endpoint-empty',
  'idp-ldap-sync-attr',
  'microseg-multus',
  'microseg-nsx-parity',
  'lifecycle-live-vm',
  'single-nic-risk',
  'nic-inventory-empty',
  'nic-storage-role',
  'nic-lm-role',
  'nic-sriov-kind',
  'nic-passthrough-kind',
  'nic-isolation-ports',
  'pod-network-production',
  'bridge-microseg',
  'third-party-unsupported',
  'rhcos-disk-floor',
  'etcd-boot-disk-read-intensive',
  'snapshot-class-missing',
] as const;

describe('issueNavigation', () => {
  it('maps CIDR errors to networking fields', () => {
    const issue = enrichIssueNavigation({
      id: 'cidr-invalid-machine network',
      severity: 'error',
      message: 'bad',
    });
    assert.equal(issue.sectionId, 'networking');
    assert.equal(issue.fieldId, 'machineNetworkCidr');
  });

  it('maps VIP errors to apiVip', () => {
    const issue = enrichIssueNavigation({
      id: 'vip-api-outside-machine',
      severity: 'error',
      message: 'bad',
    });
    assert.equal(issue.sectionId, 'networking');
    assert.equal(issue.fieldId, 'apiVip');
  });

  it('covers every known static analyzer id', () => {
    const navIds = new Set(listStaticIssueNavIds());
    const missing = KNOWN_STATIC_ISSUE_IDS.filter((id) => !navIds.has(id));
    assert.deepEqual(missing, [], `ISSUE_NAV missing: ${missing.join(', ')}`);
  });

  it('attaches navigation for every issue analyzePlan emits on a dense plan', () => {
    const plan = createEmptyPlan('nav');
    plan.answers.customerName = '';
    plan.answers.platform = 'vsphere';
    plan.answers.topologyMode = 'standard';
    plan.answers.controlPlaneCount = 1;
    plan.answers.workerCount = 1;
    plan.answers.liveMigrationRequired = true;
    plan.answers.rwxAvailable = false;
    plan.answers.storageProvider = 'external-csi';
    plan.answers.externalCsiRwx = false;
    plan.answers.thirdPartyStorageVendor = 'netapp';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkCidr = '';
    plan.answers.storageNetworkBond = '';
    plan.answers.dedicatedLiveMigrationNetwork = true;
    plan.answers.liveMigrationNetworkBond = '';
    plan.answers.uefiBoot = false;
    plan.answers.cpuHomogeneous = false;
    plan.answers.raidMode = 'raid';
    plan.answers.vmDrStrategy = 'metro-dr';
    plan.answers.vmBackupStrategy = 'csi-snapshots';
    plan.answers.vmSnapshotsInScope = false;
    plan.answers.disconnectedInstall = true;
    plan.answers.olmCatalogMirrored = false;
    plan.answers.mirrorRegistry = '';
    plan.answers.installMethod = 'ipi';
    plan.answers.bmcReachable = false;
    plan.answers.apiVip = '';
    plan.answers.ingressVip = '';
    plan.answers.identityProvider = 'ldap';
    plan.answers.groupBindingMethod = 'ldap-group-sync';
    plan.answers.idpEndpointOrIssuer = '';
    plan.answers.idpGroupClaimOrAttribute = '';
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.multusSecondaryNetworks = true;
    plan.answers.secondaryNetworkType = 'bridge';
    plan.answers.liveVmWorkloadDuringPatching = 'required';
    plan.answers.nicBondingPlanned = true;
    plan.answers.nodeNics = [];
    plan.answers.nicsPerNode = 1;
    plan.answers.defaultVmNetworkModel = 'pod';
    plan.answers.expectedVmCount = 20;
    plan.answers.localDiskPerNodeGiB = 50;
    plan.answers.rhcosDiskMinGiB = 120;
    plan.answers.csiSnapshotClassPlanned = false;

    const issues = analyzePlan(plan);
    assert.ok(issues.length > 10);
    const withoutNav = issues.filter(
      (i) =>
        !i.sectionId &&
        !i.id.startsWith('cidr-invalid-') &&
        !i.id.startsWith('cidr-overlap-') &&
        !i.id.startsWith('cidr-ovn-'),
    );
    assert.deepEqual(
      withoutNav.map((i) => i.id),
      [],
      `analyzePlan ids without ISSUE_NAV: ${withoutNav.map((i) => i.id).join(', ')}`,
    );
  });
});

import { z } from 'zod';
import { looksLikePullSecretPayload } from './pullSecret.ts';
import { applyPresetBundleToAnswers } from './presetBundle.ts';
import {
  defaultHtpasswdGroups,
  defaultHtpasswdUsers,
  HtpasswdGroupSchema,
  HtpasswdUserSchema,
} from './htpasswdAccess.ts';
import { defaultSelectedOperators, PocOperatorIdEnum } from './operators.ts';

export {
  HtpasswdGroupPermissionEnum,
  HtpasswdGroupSchema,
  HtpasswdUserSchema,
  type HtpasswdGroup,
  type HtpasswdGroupPermission,
  type HtpasswdUser,
} from './htpasswdAccess.ts';

export const PLAN_SCHEMA_VERSION = 3;

export const TrafficIsolationProfileEnum = z.enum(['minimal', 'recommended', 'custom', 'tbd']);
export type TrafficIsolationProfile = z.infer<typeof TrafficIsolationProfileEnum>;

export const VmExternalNetworkModelEnum = z.enum(['ovs', 'linux-bridge', 'pod', 'multus', 'udn']);
export type VmExternalNetworkModel = z.infer<typeof VmExternalNetworkModelEnum>;

export const HugepagesStrategyEnum = z.enum([
  'transparent',
  'preallocated-2mi',
  'preallocated-1gi',
]);
export type HugepagesStrategy = z.infer<typeof HugepagesStrategyEnum>;

export const InstanceTypesInScopeEnum = z.enum([
  'general',
  'network',
  'compute-exclusive',
  'memory-intensive',
  'mixed',
]);
export type InstanceTypesInScope = z.infer<typeof InstanceTypesInScopeEnum>;

export const VirtRbacModelEnum = z.enum(['cluster-admin', 'virt-admin', 'vm-user']);
export type VirtRbacModel = z.infer<typeof VirtRbacModelEnum>;

export const EtcdBackupStrategyEnum = z.enum(['oadp', 'acm-gitops', 'external', 'tbd']);
export type EtcdBackupStrategy = z.infer<typeof EtcdBackupStrategyEnum>;

export const StoragePerformanceTierEnum = z.enum(['standard', 'latency-sensitive', 'tbd']);
export type StoragePerformanceTier = z.infer<typeof StoragePerformanceTierEnum>;

export const PlatformEnum = z.enum(['baremetal', 'aws', 'azure', 'gcp', 'vsphere']);
export type Platform = z.infer<typeof PlatformEnum>;

export const TopologyModeEnum = z.enum(['standard', 'compact', 'sno', 'two-node', 'hcp']);
export type TopologyMode = z.infer<typeof TopologyModeEnum>;

export const InstallMethodEnum = z.enum(['assisted', 'agent', 'upi', 'ipi']);
export type InstallMethod = z.infer<typeof InstallMethodEnum>;

/** oc-mirror v2 workflow for disconnected / air-gapped installs. */
export const MirrorWorkflowEnum = z.enum(['mirror-to-disk', 'mirror-to-mirror']);
export type MirrorWorkflow = z.infer<typeof MirrorWorkflowEnum>;

/** Bare-metal IPI provisioning network mode. */
export const IpiProvisioningModeEnum = z.enum(['network', 'disabled']);
export type IpiProvisioningMode = z.infer<typeof IpiProvisioningModeEnum>;

export const StorageProviderEnum = z.enum([
  'odf',
  'external-csi',
  'verified-csi',
  'lvm',
  'other',
]);
export type StorageProvider = z.infer<typeof StorageProviderEnum>;

/** Vendor for third-party SDS / external CSI (planning stubs). */
export const ThirdPartyStorageVendorEnum = z.enum([
  'tbd',
  'pure',
  'netapp',
  'dell',
  'portworx',
  'ibm-fusion-hci',
  'ibm-fusion-sds',
  'ibm',
  'hitachi',
  'other',
]);
export type ThirdPartyStorageVendor = z.infer<typeof ThirdPartyStorageVendorEnum>;

export const VmBackupStrategyEnum = z.enum([
  'not-in-scope',
  'csi-snapshots',
  'oadp',
  'vendor',
  'other',
]);
export type VmBackupStrategy = z.infer<typeof VmBackupStrategyEnum>;

export const VmDrStrategyEnum = z.enum([
  'not-in-scope',
  'runbook-cold',
  'metro-dr',
  'regional-dr',
  'vendor',
  'tbd',
]);
export type VmDrStrategy = z.infer<typeof VmDrStrategyEnum>;

export const GoldenImageStrategyEnum = z.enum([
  'not-planned',
  'boot-sources',
  'templates',
  'external-registry',
  'other',
]);
export type GoldenImageStrategy = z.infer<typeof GoldenImageStrategyEnum>;

export const IdentityProviderEnum = z.enum([
  'htpasswd',
  'ldap',
  'oidc',
  'github',
  'gitlab',
  'google',
  'none-yet',
]);
export type IdentityProvider = z.infer<typeof IdentityProviderEnum>;

export const KubeadminPlanEnum = z.enum(['keep-for-poc', 'remove-after-idp', 'tbd']);
export type KubeadminPlan = z.infer<typeof KubeadminPlanEnum>;

export const VirtAdminRoleEnum = z.enum([
  'kubevirt-admin',
  'namespace-admin',
  'cluster-admin',
]);
export type VirtAdminRole = z.infer<typeof VirtAdminRoleEnum>;

export const VirtUserRoleEnum = z.enum(['kubevirt-edit', 'edit', 'view']);
export type VirtUserRole = z.infer<typeof VirtUserRoleEnum>;

export const VmNamespaceStrategyEnum = z.enum(['shared', 'per-team', 'per-owner', 'tbd']);
export type VmNamespaceStrategy = z.infer<typeof VmNamespaceStrategyEnum>;

export const GroupBindingMethodEnum = z.enum(['manual', 'idp-groups', 'ldap-group-sync']);
export type GroupBindingMethod = z.infer<typeof GroupBindingMethodEnum>;

export const SecondaryNetworkTypeEnum = z.enum([
  'bridge',
  'ovn-secondary',
  'macvlan',
  'sriov',
]);
export type SecondaryNetworkType = z.infer<typeof SecondaryNetworkTypeEnum>;

export const IpamApproachEnum = z.enum(['dhcp', 'whereabouts', 'static', 'none']);
export type IpamApproach = z.infer<typeof IpamApproachEnum>;

export const DiskMediaTypeEnum = z.enum(['hdd', 'ssd', 'nvme', 'sas', 'sata-ssd', 'other']);
export type DiskMediaType = z.infer<typeof DiskMediaTypeEnum>;

export const DiskPurposeEnum = z.enum(['os', 'odf', 'lvms', 'scratch', 'other']);
export type DiskPurpose = z.infer<typeof DiskPurposeEnum>;

export const VipMechanismEnum = z.enum(['keepalived', 'metallb', 'external-lb', 'tbd']);
export type VipMechanism = z.infer<typeof VipMechanismEnum>;

export const RaidModeEnum = z.enum(['jbod', 'raid', 'hba-passthrough', 'tbd']);
export type RaidMode = z.infer<typeof RaidModeEnum>;

/** How the RHCOS / OS boot volume is presented (often a BOSS or RAID1 mirror). */
export const RhcosDiskRaidStyleEnum = z.enum([
  'single',
  'mirror-raid1',
  'raid10',
  'software-raid',
  'jbod',
  'tbd',
]);
export type RhcosDiskRaidStyle = z.infer<typeof RhcosDiskRaidStyleEnum>;

/** Expected IO mix for the RHCOS boot device (planning hint, not a QoS CR). */
export const RhcosDiskIoProfileEnum = z.enum([
  'read-intensive',
  'mixed',
  'write-intensive',
  'tbd',
]);
export type RhcosDiskIoProfile = z.infer<typeof RhcosDiskIoProfileEnum>;

export const BootMethodEnum = z.enum(['redfish-vmedia', 'pxe', 'usb', 'tbd']);
export type BootMethod = z.infer<typeof BootMethodEnum>;

export const LoggingStrategyEnum = z.enum(['not-planned', 'cluster-logging', 'external', 'tbd']);
export type LoggingStrategy = z.infer<typeof LoggingStrategyEnum>;

export const VolumeModePreferenceEnum = z.enum(['block', 'filesystem', 'tbd']);
export type VolumeModePreference = z.infer<typeof VolumeModePreferenceEnum>;

export const NadCniBackendEnum = z.enum(['bridge', 'ovn-k8s-cni-overlay', 'macvlan', 'sriov']);
export type NadCniBackend = z.infer<typeof NadCniBackendEnum>;

export const MicroSegmentationApproachEnum = z.enum([
  'network-policy',
  'admin-network-policy',
  'multi-network-isolation',
  'tbd',
]);
export type MicroSegmentationApproach = z.infer<typeof MicroSegmentationApproachEnum>;

export const MicroSegmentationIncumbentParityEnum = z.enum(['none', 'nsx-t', 'other']);
export type MicroSegmentationIncumbentParity = z.infer<
  typeof MicroSegmentationIncumbentParityEnum
>;

export const LiveVmWorkloadDuringPatchingEnum = z.enum([
  'required',
  'preferred',
  'not-required',
  'tbd',
]);
export type LiveVmWorkloadDuringPatching = z.infer<typeof LiveVmWorkloadDuringPatchingEnum>;

export const IncumbentPlatformEnum = z.enum([
  'none',
  'vmware',
  'hyperv',
  'nutanix',
  'rhv',
  'openstack',
  'other',
]);
export type IncumbentPlatform = z.infer<typeof IncumbentPlatformEnum>;

export const MtvSourcePlatformEnum = z.enum([
  'vmware',
  'rhv',
  'openstack',
  'ova',
  'openshift',
  'other',
]);
export type MtvSourcePlatform = z.infer<typeof MtvSourcePlatformEnum>;

export const POC_GOALS_MAX = 5;

export const PocGoalSchema = z.object({
  factor: z.string().default(''),
  metric: z.string().default(''),
});
export type PocGoal = z.infer<typeof PocGoalSchema>;

function emptyPocGoal(): PocGoal {
  return { factor: '', metric: '' };
}

export const DEFAULT_POC_GOALS: PocGoal[] = [emptyPocGoal(), emptyPocGoal(), emptyPocGoal()];

function toPocGoal(item: unknown): PocGoal {
  if (typeof item === 'string') {
    return { factor: item, metric: '' };
  }
  if (item && typeof item === 'object') {
    const rec = item as { factor?: unknown; metric?: unknown };
    return {
      factor: typeof rec.factor === 'string' ? rec.factor : String(rec.factor ?? ''),
      metric: typeof rec.metric === 'string' ? rec.metric : String(rec.metric ?? ''),
    };
  }
  return emptyPocGoal();
}

/** Normalize legacy free-text or string-list POC goals into factor + metric rows. */
export function coercePocGoals(value: unknown): PocGoal[] {
  if (value == null || value === '') {
    return DEFAULT_POC_GOALS.map(() => emptyPocGoal());
  }
  let items: PocGoal[];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return DEFAULT_POC_GOALS.map(() => emptyPocGoal());
    const byLine = trimmed
      .split(/\n+/)
      .map((s) => s.replace(/^[-*]\s+/, '').trim())
      .filter(Boolean);
    const factors =
      byLine.length > 1 ? byLine : trimmed.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
    items = factors.map((factor) => ({ factor, metric: '' }));
  } else if (Array.isArray(value)) {
    items = value.map(toPocGoal);
  } else {
    return DEFAULT_POC_GOALS.map(() => emptyPocGoal());
  }
  return items.slice(0, POC_GOALS_MAX);
}

/** Non-empty Critical Success Factors for LLD, prompts, and templates. */
export function filledPocGoals(value: PocGoal[] | undefined): PocGoal[] {
  return (value ?? []).filter((goal) => goal.factor.trim());
}

/** Single-line CSF for prompts and lists. */
export function formatPocGoal(goal: PocGoal): string {
  const factor = goal.factor.trim();
  const metric = goal.metric.trim();
  return metric ? `${factor} — ${metric}` : factor;
}

export const AdditionalDiskSchema = z.object({
  id: z.string(),
  mediaType: DiskMediaTypeEnum.default('nvme'),
  sizeGiB: z.coerce.number().positive().default(1000),
  /** Empty string from selects is treated as unset. */
  purpose: z
    .union([DiskPurposeEnum, z.literal('')])
    .optional()
    .transform((v) => (v === '' || v === undefined ? undefined : v)),
  notes: z.string().optional(),
});
export type AdditionalDisk = z.infer<typeof AdditionalDiskSchema>;

/** Onboard LOM vs add-in PCIe NIC. */
export const NicPlacementEnum = z.enum(['baseboard', 'add-in']);
export type NicPlacement = z.infer<typeof NicPlacementEnum>;

export const NicKindEnum = z.enum(['ethernet', 'sriov-pf', 'passthrough']);
export type NicKind = z.infer<typeof NicKindEnum>;

/** Network constructs that consume a NIC class. */
export const NicRoleEnum = z.enum([
  'machine',
  'storage',
  'live-migration',
  'ovs-vm',
  'multus',
  'sriov',
  'passthrough',
  'unused',
]);
export type NicRole = z.infer<typeof NicRoleEnum>;

/** Per-node identical NIC class (count × speed × vendor). */
export const NodeNicSchema = z.object({
  id: z.string(),
  count: z.number().int().min(1).max(16).default(2),
  speedGbps: z.number().int().min(1).max(400).default(25),
  vendor: z.string().default(''),
  placement: NicPlacementEnum.default('add-in'),
  kind: NicKindEnum.default('ethernet'),
  roles: z.array(NicRoleEnum).default(['machine']),
  bondGroup: z.string().default(''),
  notes: z.string().optional(),
});
export type NodeNic = z.infer<typeof NodeNicSchema>;

/** Role for Agent-based Installer host inventory (`agent-config.yaml`). */
export const AgentHostRoleEnum = z.enum(['master', 'worker']);
export type AgentHostRole = z.infer<typeof AgentHostRoleEnum>;

/** Per-host row for Agent-based Installer (`agent-config.yaml` hosts). */
export const AgentHostSchema = z.object({
  id: z.string(),
  hostname: z.string().default(''),
  role: AgentHostRoleEnum.default('master'),
  macAddress: z.string().default(''),
  interfaceName: z.string().default(''),
  ipv4Address: z.string().default(''),
  /** Optional rootDeviceHints.deviceName (e.g. /dev/nvme0n1). */
  rootDeviceHint: z.string().default(''),
});
export type AgentHost = z.infer<typeof AgentHostSchema>;

export const PlanAnswersSchema = z.object({
  // Engagement
  customerName: z.string().default(''),
  pocGoals: z.preprocess(coercePocGoals, z.array(PocGoalSchema).max(POC_GOALS_MAX)),
  pocTimeline: z.string().default(''),
  technicalDecisionMaker: z.string().default(''),
  incumbentPlatform: IncumbentPlatformEnum.default('none'),
  ocpVersion: z.string().default('5.0'),
  redHatterContact: z.string().default(''),
  engagementNotes: z.string().default(''),

  // Platform
  platform: PlatformEnum.default('baremetal'),

  // Topology
  topologyMode: TopologyModeEnum.default('standard'),
  /** Compact UI enforces ≥3; SNO/two-node presets use 1–2; HCP uses 0 (hosted). */
  controlPlaneCount: z.number().int().min(1).max(10).default(3),
  /** Standard topology UI shows workers; compact/SNO use 0 via presets. */
  workerCount: z.number().int().min(0).max(100).default(3),
  liveMigrationRequired: z.boolean().default(true),
  haControlPlane: z.boolean().default(true),
  expectedVmCount: z.number().int().min(0).max(10000).default(0),

  // Hardware (node)
  cpuArch: z.enum(['x86_64', 'arm64', 's390x']).default('x86_64'),
  /** Catalog id; empty string means not selected (UI placeholder). */
  cpuModelId: z.string().default(''),
  socketsPerNode: z.number().int().min(1).max(16).default(2),
  coresPerSocket: z.number().int().min(1).max(256).default(32),
  cpuHomogeneous: z.boolean().default(true),
  ramPerWorkerGiB: z.number().default(64),
  ramPerControlPlaneGiB: z.number().default(32),
  ramPerNodeGiB: z.number().default(64),
  /** Primary OS / boot disk per node (GiB). */
  localDiskPerNodeGiB: z.number().default(500),
  /** Extra disks beyond the OS/boot disk (ODF, scratch, etc.). */
  additionalDisks: z.array(AdditionalDiskSchema).default([]),
  bmcReachable: z.boolean().default(false),
  uefiBoot: z.boolean().default(true),
  raidMode: RaidModeEnum.default('jbod'),
  secureBoot: z.enum(['disabled', 'enabled', 'tbd']).default('tbd'),
  /** True when system + NIC firmware have been verified for the target OCP/virt stack. */
  firmwareVerified: z.boolean().default(false),
  /**
   * Derived when nodeNics is non-empty (sum of counts). Kept for import compat and consumers.
   */
  nicsPerNode: z.number().int().min(1).max(16).default(2),
  /** Derived when nodeNics is non-empty (max speed among rows). */
  nicSpeedGbps: z.number().int().min(1).max(400).default(25),

  // Networking
  /** Server baseboard / motherboard model (e.g. Dell PowerEdge R760). */
  baseboardModel: z.string().default(''),
  /** Per-node NIC inventory (identical SKU across nodes). */
  nodeNics: z.array(NodeNicSchema).default([]),
  machineNetworkCidr: z.string().default('192.168.1.0/24'),
  clusterNetworkCidr: z.string().default('10.128.0.0/14'),
  serviceNetworkCidr: z.string().default('172.30.0.0/16'),
  apiVip: z.string().default(''),
  ingressVip: z.string().default(''),
  clusterDnsDomain: z.string().default(''),
  vipMechanism: VipMechanismEnum.default('keepalived'),
  ntpSource: z.string().default(''),
  mtu: z.number().int().default(1500),
  dedicatedLiveMigrationNetwork: z.boolean().default(false),
  liveMigrationNetworkCidr: z.string().default('192.168.200.0/24'),
  /** Bond group from Networking NIC inventory rows with the live-migration role. */
  liveMigrationNetworkBond: z.string().default(''),
  liveMigrationNetworkVlan: z.string().default(''),
  multusSecondaryNetworks: z.boolean().default(false),
  secondaryNetworkCount: z.number().int().min(1).max(50).default(1),
  secondaryNetworkType: SecondaryNetworkTypeEnum.default('bridge'),
  secondaryNetworkVlans: z.string().default(''),
  secondaryNetworkIpam: IpamApproachEnum.default('dhcp'),
  secondaryNetworkNotes: z.string().default(''),
  nadNamesPlanned: z.string().default(''),
  nadTargetNamespaces: z.string().default(''),
  nadCniBackend: NadCniBackendEnum.default('bridge'),
  sriovRequired: z.boolean().default(false),
  sriovNicModel: z.string().default(''),
  sriovVfCountNotes: z.string().default(''),
  nmstateDesired: z.boolean().default(false),
  nmstatePolicyNotes: z.string().default(''),
  networkMicroSegmentationInScope: z.boolean().default(false),
  microSegmentationApproach: MicroSegmentationApproachEnum.default('tbd'),
  microSegmentationIncumbentParity: MicroSegmentationIncumbentParityEnum.default('none'),
  microSegmentationGoals: z.string().default(''),
  networkNotes: z.string().default(''),
  nicBondingPlanned: z.boolean().default(true),
  trafficIsolationProfile: TrafficIsolationProfileEnum.default('tbd'),
  mtvImportNetworkPlanned: z.boolean().default(false),
  hostPrefix: z.number().int().min(16).max(26).default(23),
  maxPodsPerNode: z.number().int().min(100).max(1024).default(250),
  multiNetworkPolicyInScope: z.boolean().default(false),

  // Storage
  storageProvider: StorageProviderEnum.default('verified-csi'),
  thirdPartyStorageVendor: ThirdPartyStorageVendorEnum.default('tbd'),
  rwxAvailable: z.boolean().default(true),
  volumeModePreference: VolumeModePreferenceEnum.default('block'),
  defaultStorageClassName: z.string().default(''),
  volumeSnapshotClassName: z.string().default(''),
  externalCsiRwx: z.boolean().default(false),
  externalCsiClone: z.boolean().default(false),
  externalCsiSnapshot: z.boolean().default(false),
  storageCapacityTiB: z.number().default(10),
  storageNetworkPlanned: z.boolean().default(false),
  storageNetworkCidr: z.string().default('192.168.100.0/24'),
  /** Bond group from Networking NIC inventory rows with the storage role. */
  storageNetworkBond: z.string().default(''),
  /** VLAN ID for the storage network (bond comes from storageNetworkBond). */
  storageNetworkVlan: z.string().default(''),
  storageNotes: z.string().default(''),
  csiSnapshotClassPlanned: z.boolean().default(false),
  rhcosDiskMinGiB: z.number().int().min(100).max(10000).default(250),
  /** Vendor / SKU for the RHCOS OS boot device (e.g. Dell BOSS-N1, Samsung PM9A3). */
  rhcosDiskModel: z.string().default(''),
  rhcosDiskMediaType: DiskMediaTypeEnum.default('nvme'),
  rhcosDiskRaidStyle: RhcosDiskRaidStyleEnum.default('mirror-raid1'),
  rhcosDiskIoProfile: RhcosDiskIoProfileEnum.default('mixed'),
  /** Sustained sequential read (MB/s); 0 = not captured. */
  rhcosDiskReadMBps: z.number().int().min(0).max(100000).default(0),
  /** Sustained sequential write (MB/s); 0 = not captured. */
  rhcosDiskWriteMBps: z.number().int().min(0).max(100000).default(0),
  storagePerformanceTier: StoragePerformanceTierEnum.default('standard'),

  // Identity
  identityProvider: IdentityProviderEnum.default('htpasswd'),
  kubeadminPlan: KubeadminPlanEnum.default('keep-for-poc'),
  /** Used when IdP is not HTPasswd. */
  clusterAdminPrincipals: z.string().default(''),
  virtAdminGroup: z.string().default('virt-admins'),
  virtUserGroup: z.string().default('virt-users'),
  virtAdminRole: VirtAdminRoleEnum.default('kubevirt-admin'),
  virtUserRole: VirtUserRoleEnum.default('kubevirt-edit'),
  /** HTPasswd lab groups (name + permission) and users (password + group). */
  htpasswdGroups: z
    .array(HtpasswdGroupSchema)
    .optional()
    .transform((v) => (v === undefined ? defaultHtpasswdGroups() : v)),
  htpasswdUsers: z
    .array(HtpasswdUserSchema)
    .optional()
    .transform((v) => (v === undefined ? defaultHtpasswdUsers() : v)),
  vmNamespaceStrategy: VmNamespaceStrategyEnum.default('shared'),
  vmNamespaceNames: z.string().default('vms'),
  groupBindingMethod: GroupBindingMethodEnum.default('manual'),
  idpEndpointOrIssuer: z.string().default(''),
  idpClientOrBindNotes: z.string().default(''),
  idpGroupClaimOrAttribute: z.string().default(''),
  breakGlassAccounts: z.string().default(''),
  identityNotes: z.string().default(''),

  // Install
  installMethod: InstallMethodEnum.default('assisted'),
  pullSecretSource: z.string().default(''),
  bootMethod: BootMethodEnum.default('redfish-vmedia'),
  /** Rendezvous IP for Agent-based Installer (bootstrap / assisted-service node). */
  rendezvousIp: z.string().default(''),
  /** Per-host inventory for agent-config.yaml (Agent-based Installer only). */
  agentHosts: z.array(AgentHostSchema).default([]),
  disconnectedInstall: z.boolean().default(false),
  olmCatalogMirrored: z.boolean().default(false),
  mirrorWorkflow: MirrorWorkflowEnum.default('mirror-to-disk'),
  mirrorRegistryPrivateCA: z.boolean().default(false),
  httpProxy: z.string().default(''),
  httpsProxy: z.string().default(''),
  noProxy: z.string().default(''),
  mirrorRegistry: z.string().default(''),
  ipiProvisioningMode: IpiProvisioningModeEnum.default('disabled'),
  provisioningNetworkCidr: z.string().default('172.22.0.0/24'),
  installNotes: z.string().default(''),

  // Operators
  selectedOperators: z.array(PocOperatorIdEnum).default(defaultSelectedOperators()),
  operatorsNotes: z.string().default(''),

  // Virtualization
  defaultVmNetworkModel: z.enum(['pod', 'multus', 'bridge']).default('pod'),
  vmExternalNetworkModel: VmExternalNetworkModelEnum.default('ovs'),
  /**
   * HCO `resourceRequirements.vmiCPUAllocationRatio` — physical CPU fraction requested
   * per VM vCPU. Default 10 matches OpenShift Virtualization (1/10 CPU per vCPU).
   * Effective VM vCPU capacity ≈ hardware threads × this ratio (after platform reserve).
   */
  vmiCpuAllocationRatio: z.number().int().min(1).max(100).default(10),
  /**
   * HCO `higherWorkloadDensity.memoryOvercommitPercentage`. 100 = no overcommit.
   * Guest memory capacity ≈ node RAM × (percentage / 100) after platform reserve.
   */
  memoryOvercommitPercentage: z.number().int().min(1).max(300).default(100),
  /**
   * Planning-only: percent of schedulable CPU/RAM reserved for platform, ODF, and
   * system pods before applying virt density ratios. Not an HCO field.
   */
  platformReservedPercent: z.number().int().min(0).max(50).default(20),
  vmSnapshotsInScope: z.boolean().default(false),
  vmBackupStrategy: VmBackupStrategyEnum.default('not-in-scope'),
  vmBackupTargetNotes: z.string().default(''),
  backupObjectStore: z.string().default(''),
  vmDrStrategy: VmDrStrategyEnum.default('not-in-scope'),
  vmDrRpoRtoNotes: z.string().default(''),
  nodeFencingPlanned: z.boolean().default(false),
  migrationPolicyNotes: z.string().default(''),
  mtvMigrationInScope: z.boolean().default(true),
  mtvSourcePlatform: MtvSourcePlatformEnum.default('vmware'),
  mtvSourceConnectivity: z.string().default(''),
  mtvMigrationNotes: z.string().default(''),
  goldenImageStrategy: GoldenImageStrategyEnum.default('not-planned'),
  goldenImageNotes: z.string().default(''),
  featureGatesAdvanced: z.string().default(''),
  virtNotes: z.string().default(''),
  deschedulerInScope: z.boolean().default(false),
  cpuManagerTopologyManager: z.boolean().default(false),
  hugepagesStrategy: HugepagesStrategyEnum.default('transparent'),
  softEvictionConfigured: z.boolean().default(false),
  swapConfigured: z.boolean().default(false),
  instanceTypesInScope: InstanceTypesInScopeEnum.default('general'),
  nodeDisruptionPoliciesInScope: z.boolean().default(false),
  virtRbacModel: VirtRbacModelEnum.default('virt-admin'),
  etcdBackupStrategy: EtcdBackupStrategyEnum.default('oadp'),

  // Observability
  userWorkloadMonitoring: z.boolean().default(true),
  loggingStrategy: LoggingStrategyEnum.default('not-planned'),
  alertRouting: z.string().default(''),
  observabilityNotes: z.string().default(''),

  // Security & lifecycle
  upgradeValidationInScope: z.boolean().default(false),
  errataManagementInScope: z.boolean().default(false),
  liveVmWorkloadDuringPatching: LiveVmWorkloadDuringPatchingEnum.default('tbd'),
  patchCadenceNotes: z.string().default(''),
  securityLifecycleNotes: z.string().default(''),

  // Capacity
  capacityNotes: z.string().default(''),
});

export type PlanAnswers = z.infer<typeof PlanAnswersSchema>;

export const DEFAULT_PLAN_NAME = 'OpenShift Virt POC Plan';

/** Per-wizard-step progress — mirrors form sections and terminal steps (review through ai-prompts). */
export const SectionProgressEntrySchema = z.object({
  /** User has opened this step. */
  visited: z.boolean().default(false),
  /** User confirmed this step via Save / Save & Next (green tick when requireds pass). */
  complete: z.boolean().default(false),
});
export type SectionProgressEntry = z.infer<typeof SectionProgressEntrySchema>;

export const SectionProgressSchema = z
  .record(z.string(), SectionProgressEntrySchema)
  .default({});
export type SectionProgress = z.infer<typeof SectionProgressSchema>;

export const PlanSchema = z.object({
  schemaVersion: z.number().default(PLAN_SCHEMA_VERSION),
  id: z.string(),
  name: z.string().default(DEFAULT_PLAN_NAME),
  createdAt: z.string(),
  updatedAt: z.string(),
  showAdvanced: z.boolean().default(false),
  /** Guide drawer open — educational side panel for the active step. */
  showGuide: z.boolean().default(true),
  /**
   * Wizard progress keyed by step id (engagement, topology, hardwareCpu, prerequisites, …).
   * Source of truth for persistent page status.
   */
  sectionProgress: SectionProgressSchema,
  /** Checked pre-requisite item ids (from buildPrerequisites). */
  prerequisiteCompletedIds: z.array(z.string()).default([]),
  /**
   * @deprecated Prefer sectionProgress[id].visited — kept for older plan JSON.
   */
  visitedSteps: z.array(z.string()).default([]),
  /**
   * @deprecated Prefer sectionProgress[id].complete — kept for older plan JSON.
   */
  savedSteps: z.array(z.string()).default([]),
  /** Saved virt/obs/security answers restored when Advanced is re-enabled. */
  advancedAnswerOverrides: z.record(z.string(), z.unknown()).default({}),
  /** Planning analyzer warning ids the user dismissed (persisted; errors are never dismissed). */
  dismissedPlanningIssueIds: z.array(z.string()).default([]),
  answers: PlanAnswersSchema,
});

export type Plan = z.infer<typeof PlanSchema>;

/**
 * Migrate legacy visitedSteps/savedSteps into sectionProgress and keep arrays in sync.
 * Call after every PlanSchema.parse / before write.
 */
export function normalizePlanProgress(plan: Plan): Plan {
  const progress: SectionProgress = { ...(plan.sectionProgress ?? {}) };

  for (const id of plan.visitedSteps ?? []) {
    const cur = progress[id] ?? { visited: false, complete: false };
    progress[id] = { visited: true, complete: cur.complete };
  }
  for (const id of plan.savedSteps ?? []) {
    progress[id] = { visited: true, complete: true };
  }

  const visitedSteps = Object.entries(progress)
    .filter(([, v]) => v.visited)
    .map(([k]) => k)
    .sort();
  const savedSteps = Object.entries(progress)
    .filter(([, v]) => v.complete)
    .map(([k]) => k)
    .sort();

  return {
    ...plan,
    sectionProgress: progress,
    visitedSteps,
    savedSteps,
    answers: {
      ...plan.answers,
      // Never persist pasted pull-secret JSON in the plan document.
      pullSecretSource: looksLikePullSecretPayload(plan.answers.pullSecretSource)
        ? ''
        : plan.answers.pullSecretSource,
    },
  };
}

/** Parse unknown JSON into a Plan with progress normalized. */
export function parsePlan(data: unknown): Plan {
  return normalizePlanProgress(PlanSchema.parse(data));
}

export function createDefaultAnswers(): PlanAnswers {
  return PlanAnswersSchema.parse({});
}

/**
 * Merge imported answers onto the current schema defaults so new fields and
 * default values are preserved when older plan JSON is imported or loaded.
 */
export function mergeImportedAnswers(imported: PlanAnswers): PlanAnswers {
  const defaults = createDefaultAnswers();
  return PlanAnswersSchema.parse({
    ...defaults,
    ...imported,
  });
}

export function createEmptyPlan(id: string, name = DEFAULT_PLAN_NAME): Plan {
  const now = new Date().toISOString();
  const answers = createDefaultAnswers();
  return parsePlan({
    schemaVersion: PLAN_SCHEMA_VERSION,
    id,
    name,
    createdAt: now,
    updatedAt: now,
    showAdvanced: false,
    showGuide: true,
    sectionProgress: {},
    prerequisiteCompletedIds: [],
    visitedSteps: [],
    savedSteps: [],
    advancedAnswerOverrides: {},
    answers: applyPresetBundleToAnswers(answers, answers.topologyMode),
  });
}

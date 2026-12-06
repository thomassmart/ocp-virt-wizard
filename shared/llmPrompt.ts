import type { Plan } from './planSchema.ts';
import { filledPocGoals, formatPocGoal } from './planSchema.ts';
import { formatNodeNicsSummary } from './answerDerivations.ts';
import { computeCapacity } from './capacity.ts';
import { findCpu } from './cpuCatalog.ts';
import { nodeCounts } from './capacity.ts';
import { safePullSecretSourceNote } from './pullSecret.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';

function yn(v: boolean): string {
  return v ? 'yes' : 'no';
}

function nonEmpty(label: string, value: string | number | undefined | null): string | null {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return `${label}: ${s}`;
}

/** Build a succinct chatbot prompt from the current POC plan. */
export function renderLlmPrompt(plan: Plan): string {
  const a = plan.answers;
  const counts = nodeCounts(a);
  const capacity = computeCapacity(a);
  const cpu = findCpu(a.cpuModelId);

  const lines: string[] = [];

  lines.push(
    'You are an OpenShift architectural and engineering expert with deep experience in OpenShift Container Platform, OpenShift Virtualization (KubeVirt), bare-metal installation, networking (OVN-Kubernetes, Multus, NADs), and storage (including ODF and CSI) for customer POCs.',
  );
  lines.push('');
  lines.push(
    'I need your help reviewing and refining a single-cluster bare-metal OpenShift Virtualization POC plan. Challenge gaps, call out install-time vs day-2 decisions, and recommend concrete next steps. Prefer official Red Hat / OpenShift guidance.',
  );
  lines.push('');
  lines.push('## Engagement');
  lines.push(`- Plan name: ${plan.name}`);
  lines.push(`- Customer: ${a.customerName || '(not set)'}`);
  lines.push(`- Red Hatter: ${a.redHatterContact || '(not set)'}`);
  lines.push(`- Target OCP version: ${a.ocpVersion}`);
  const goals = filledPocGoals(a.pocGoals);
  if (goals.length) {
    lines.push('- Critical Success Factors:');
    for (const goal of goals) {
      lines.push(`  - ${formatPocGoal(goal)}`);
    }
  }
  if (a.pocTimeline.trim()) {
    lines.push(`- Timeline: ${a.pocTimeline.trim()}`);
  }
  if (a.technicalDecisionMaker.trim()) {
    lines.push(`- Decision-maker: ${a.technicalDecisionMaker.trim()}`);
  }
  lines.push(`- Incumbent platform: ${a.incumbentPlatform}`);

  lines.push('');
  lines.push('## Platform & topology');
  lines.push(`- Platform: ${a.platform}`);
  lines.push(`- Topology: ${a.topologyMode}`);
  lines.push(
    `- Nodes: ${counts.totalNodes} total (${counts.controlPlaneNodes} control plane, ${counts.workerNodes} workers)`,
  );
  lines.push(`- HA control plane: ${yn(a.haControlPlane)}`);
  lines.push(`- Live migration required: ${yn(a.liveMigrationRequired)}`);
  if (a.expectedVmCount > 0) {
    lines.push(`- Expected VM count: ${a.expectedVmCount}`);
  }

  lines.push('');
  lines.push('## Hardware');
  lines.push(`- CPU architecture: ${a.cpuArch}`);
  lines.push(
    `- CPU model: ${cpu ? `${cpu.vendor} ${cpu.name}` : a.cpuModelId || '(not set)'} (${a.socketsPerNode} socket(s)/node, ${a.coresPerSocket} cores/socket)`,
  );
  lines.push(`- CPU homogeneous: ${yn(a.cpuHomogeneous)}`);
  if (a.topologyMode === 'standard' || a.topologyMode === 'hcp') {
    if (a.topologyMode === 'standard') {
      lines.push(`- RAM per control plane: ${a.ramPerControlPlaneGiB} GiB`);
    } else {
      lines.push('- Control plane: hosted externally (HCP)');
    }
    lines.push(`- RAM per worker: ${a.ramPerWorkerGiB} GiB`);
  } else {
    lines.push(`- RAM per node: ${a.ramPerNodeGiB} GiB`);
  }
  lines.push(`- Local disk per node: ${a.localDiskPerNodeGiB} GiB`);
  if (a.additionalDisks?.length) {
    lines.push(
      `- Additional disks: ${a.additionalDisks
        .map((d) => {
          const purpose = d.purpose ? ` (${d.purpose})` : '';
          return `${d.mediaType} ${d.sizeGiB} GiB${purpose}`;
        })
        .join('; ')}`,
    );
  }
  lines.push(`- BMC reachable: ${yn(a.bmcReachable)}; UEFI: ${yn(a.uefiBoot)}; RAID mode: ${a.raidMode}`);
  lines.push(`- Firmware verified: ${yn(a.firmwareVerified)}; Secure Boot: ${a.secureBoot}`);

  lines.push('');
  lines.push('## Networking');
  if (a.baseboardModel.trim()) {
    lines.push(`- Baseboard: ${a.baseboardModel.trim()}`);
  }
  if ((a.nodeNics ?? []).length) {
    lines.push(`- NIC inventory: ${formatNodeNicsSummary(a.nodeNics)}`);
  } else {
    lines.push(`- NICs: ${a.nicsPerNode} × ~${a.nicSpeedGbps} Gbps`);
  }
  lines.push(`- Machine CIDR: ${a.machineNetworkCidr}`);
  lines.push(`- Cluster CIDR: ${a.clusterNetworkCidr}`);
  lines.push(`- Service CIDR: ${a.serviceNetworkCidr}`);
  if (a.topologyMode !== 'sno') {
    if (apiIngressShareFrontdoorIp(a.vipMechanism)) {
      const label =
        a.vipMechanism === 'external-lb'
          ? 'Load balancer IP'
          : 'API and apps address';
      lines.push(
        `- ${label} (API :6443 and apps/console :443): ${a.apiVip || '(not set)'}`,
      );
    } else {
      lines.push(`- API address: ${a.apiVip || '(not set)'}`);
      lines.push(`- Ingress / apps address: ${a.ingressVip || '(not set)'}`);
    }
    lines.push(`- Load balancing: ${a.vipMechanism}`);
  }
  lines.push(`- DNS domain: ${a.clusterDnsDomain}`);
  if (a.ntpSource.trim()) {
    lines.push(`- NTP: ${a.ntpSource.trim()}`);
  }
  lines.push(`- Dedicated live migration network: ${yn(a.dedicatedLiveMigrationNetwork)}`);
  if (a.dedicatedLiveMigrationNetwork) {
    const mig = [
      nonEmpty('CIDR', a.liveMigrationNetworkCidr),
      nonEmpty('VLAN/IF', a.liveMigrationNetworkVlan),
    ].filter(Boolean);
    if (mig.length) lines.push(`  - ${mig.join('; ')}`);
  }
  lines.push(`- Multus secondary networks: ${yn(a.multusSecondaryNetworks)}`);
  if (a.multusSecondaryNetworks) {
    lines.push(
      `  - ~${a.secondaryNetworkCount} NAD(s); type=${a.secondaryNetworkType}; IPAM=${a.secondaryNetworkIpam}; CNI=${a.nadCniBackend}`,
    );
    if (a.secondaryNetworkVlans.trim()) {
      lines.push(`  - VLANs/segments: ${a.secondaryNetworkVlans.trim()}`);
    }
    const nadBits = [
      nonEmpty('names', a.nadNamesPlanned),
      nonEmpty('namespaces', a.nadTargetNamespaces),
    ].filter(Boolean);
    if (nadBits.length) lines.push(`  - ${nadBits.join('; ')}`);
  }
  lines.push(`- SR-IOV required: ${yn(a.sriovRequired)}`);
  lines.push(`- NMState desired: ${yn(a.nmstateDesired)}`);

  lines.push('');
  lines.push('## Storage');
  lines.push(`- Provider: ${a.storageProvider}`);
  lines.push(`- RWX: ${yn(a.rwxAvailable)}; volumeMode preference: ${a.volumeModePreference}`);
  lines.push(`- Usable capacity: ${a.storageCapacityTiB} TiB`);
  if (a.defaultStorageClassName.trim()) {
    lines.push(`- Default StorageClass: ${a.defaultStorageClassName.trim()}`);
  }
  if (a.volumeSnapshotClassName.trim()) {
    lines.push(`- VolumeSnapshotClass: ${a.volumeSnapshotClassName.trim()}`);
  }
  if (a.storageProvider === 'verified-csi') {
    lines.push('- Approach: external storage with a CSI driver verified for OpenShift Virtualization');
    lines.push(
      `- External CSI capabilities: RWX=${yn(a.externalCsiRwx)}, clone=${yn(a.externalCsiClone)}, snapshot=${yn(a.externalCsiSnapshot)}`,
    );
  } else if (a.storageProvider === 'external-csi') {
    lines.push(`- Third-party SDS vendor: ${a.thirdPartyStorageVendor}`);
    lines.push(
      `- External CSI capabilities: RWX=${yn(a.externalCsiRwx)}, clone=${yn(a.externalCsiClone)}, snapshot=${yn(a.externalCsiSnapshot)}`,
    );
  }
  if (a.storageProvider !== 'lvm') {
    lines.push(`- Dedicated storage network: ${yn(a.storageNetworkPlanned)}`);
    if (a.storageNetworkPlanned) {
      const sn = [
        nonEmpty('CIDR', a.storageNetworkCidr),
        nonEmpty('VLAN/IF', a.storageNetworkVlan),
      ].filter(Boolean);
      if (sn.length) lines.push(`  - ${sn.join('; ')}`);
    }
  }

  lines.push('');
  lines.push('## Identity, install, virt');
  lines.push(`- IdP: ${a.identityProvider}; kubeadmin plan: ${a.kubeadminPlan}`);
  if (a.idpEndpointOrIssuer.trim()) {
    lines.push(`- IdP endpoint/issuer: ${a.idpEndpointOrIssuer.trim()}`);
  }
  if (a.idpClientOrBindNotes.trim()) {
    lines.push(`- Client ID / bind notes: ${a.idpClientOrBindNotes.trim()}`);
  }
  if (a.idpGroupClaimOrAttribute.trim()) {
    lines.push(`- Groups claim/attribute: ${a.idpGroupClaimOrAttribute.trim()}`);
  }
  if (a.identityProvider === 'htpasswd') {
    const groups = (a.htpasswdGroups ?? [])
      .map((g) => `${g.name.trim() || '(unnamed)'}→${g.permission}`)
      .join(', ');
    const users = (a.htpasswdUsers ?? [])
      .map((u) => u.username.trim())
      .filter(Boolean)
      .join(', ');
    lines.push(`- HTPasswd groups: ${groups || '(none)'}`);
    lines.push(`- HTPasswd users: ${users || '(none)'}`);
  } else {
    lines.push(
      `- Cluster-admins: ${a.clusterAdminPrincipals.trim() || '(not set)'}; binding method: ${a.groupBindingMethod}`,
    );
    lines.push(
      `- Virt admin group: ${a.virtAdminGroup || '(not set)'} → ${a.virtAdminRole}; virt user group: ${a.virtUserGroup || '(not set)'} → ${a.virtUserRole}`,
    );
  }
  lines.push(
    `- VM namespaces: ${a.vmNamespaceStrategy}${a.vmNamespaceNames.trim() ? ` (${a.vmNamespaceNames.trim()})` : ''}`,
  );
  if (a.breakGlassAccounts.trim()) {
    lines.push(`- Break-glass: ${a.breakGlassAccounts.trim()}`);
  }
  if (a.identityNotes.trim()) {
    lines.push(`- Identity notes: ${a.identityNotes.trim()}`);
  }
  lines.push(
    `- Install method: ${a.installMethod}; boot: ${a.bootMethod}; disconnected: ${yn(a.disconnectedInstall)}`,
  );
  if (a.pullSecretSource.trim()) {
    const note = safePullSecretSourceNote(a);
    if (note) {
      lines.push(`- Pull secret source: ${note}`);
    } else {
      lines.push('- Pull secret: obtain at install time (do not store the secret in this plan)');
    }
  }
  if (a.installMethod === 'ipi') {
    lines.push(
      `- IPI provisioning: ${a.ipiProvisioningMode === 'disabled' ? 'Disabled (Redfish/vmedia)' : `network ${a.provisioningNetworkCidr.trim() || 'TBD'}`}`,
    );
  }
  if (a.disconnectedInstall) {
    lines.push(`- oc-mirror workflow: ${a.mirrorWorkflow}`);
    lines.push(`- OLM catalogs mirrored: ${yn(a.olmCatalogMirrored)}`);
    if (a.mirrorRegistry.trim()) {
      lines.push(`- Mirror registry: ${a.mirrorRegistry.trim()}`);
    }
    if (a.mirrorRegistryPrivateCA) {
      lines.push('- Mirror registry private CA: yes (additionalTrustBundle placeholder)');
    }
  }
  lines.push(`- Default VM network model: ${a.defaultVmNetworkModel}`);
  lines.push(
    `- Workload density: vmiCPUAllocationRatio=${a.vmiCpuAllocationRatio}, memoryOvercommitPercentage=${a.memoryOvercommitPercentage}, platform reserve=${a.platformReservedPercent}%`,
  );
  lines.push(`- Node fencing planned: ${yn(a.nodeFencingPlanned)}`);
  lines.push(`- VM snapshots in scope: ${yn(a.vmSnapshotsInScope)}`);
  lines.push(`- VM backup strategy: ${a.vmBackupStrategy}`);
  if (a.backupObjectStore.trim()) {
    lines.push(`  - Object store: ${a.backupObjectStore.trim()}`);
  }
  if (a.vmBackupStrategy !== 'not-in-scope' && a.vmBackupTargetNotes.trim()) {
    lines.push(`  - Backup notes: ${a.vmBackupTargetNotes.trim()}`);
  }
  lines.push(`- VM DR strategy: ${a.vmDrStrategy}`);
  if (a.vmDrStrategy !== 'not-in-scope' && a.vmDrRpoRtoNotes.trim()) {
    lines.push(`  - DR RPO/RTO notes: ${a.vmDrRpoRtoNotes.trim()}`);
  }
  lines.push(`- MTV migration in scope: ${yn(a.mtvMigrationInScope)}`);
  if (a.mtvMigrationInScope) {
    lines.push(`  - Source: ${a.mtvSourcePlatform}`);
    if (a.mtvSourceConnectivity.trim()) {
      lines.push(`  - Connectivity: ${a.mtvSourceConnectivity.trim()}`);
    }
    if (a.mtvMigrationNotes.trim()) {
      lines.push(`  - MTV notes: ${a.mtvMigrationNotes.trim()}`);
    }
  }
  lines.push(`- Golden images: ${a.goldenImageStrategy}`);
  if (a.goldenImageStrategy !== 'not-planned' && a.goldenImageNotes.trim()) {
    lines.push(`  - Image notes: ${a.goldenImageNotes.trim()}`);
  }
  if (a.featureGatesAdvanced.trim()) {
    lines.push(`- HCO / feature gate notes: ${a.featureGatesAdvanced.trim()}`);
  }
  lines.push(`- User Workload Monitoring: ${yn(a.userWorkloadMonitoring)}`);
  lines.push(`- Logging strategy: ${a.loggingStrategy}`);
  if (a.alertRouting.trim()) {
    lines.push(`- Alert routing: ${a.alertRouting.trim()}`);
  }
  if (a.observabilityNotes.trim()) {
    lines.push(`- Observability notes: ${a.observabilityNotes.trim()}`);
  }

  lines.push('');
  lines.push('## Capacity (computed)');
  lines.push(
    `- Inventory: ${capacity.schedulableNodes} schedulable nodes / ${capacity.totalPhysicalCores} cores / ${capacity.totalVCpus} hardware vCPU / ${capacity.totalRamGiB} GiB RAM / ${capacity.storageTiB} TiB storage`,
  );
  lines.push(
    `- Effective VM capacity (after ${capacity.platformReservedPercent}% reserve, CPU ratio ${capacity.vmiCpuAllocationRatio}:1, memory ${capacity.memoryOvercommitPercentage}%): ${capacity.effectiveVmVCpus} VM vCPU / ${capacity.effectiveGuestRamGiB} GiB guest RAM`,
  );
  if (capacity.haSupported) {
    lines.push(
      `- HA inventory (N−1): ${capacity.haSchedulableNodes} nodes / ${capacity.haPhysicalCores} cores / ${capacity.haVCpus} hardware vCPU / ${capacity.haRamGiB} GiB RAM / ${capacity.haStorageTiB} TiB storage`,
    );
    lines.push(
      `- HA effective VM capacity: ${capacity.haEffectiveVmVCpus} VM vCPU / ${capacity.haEffectiveGuestRamGiB} GiB guest RAM`,
    );
  } else {
    lines.push('- HA capacity: 0 (N/A on single-node)');
  }

  lines.push('');
  lines.push('## Please');
  lines.push('1. Validate this plan for an OpenShift Virtualization POC on bare metal.');
  lines.push('2. List risks, missing prerequisites, and decisions that must be made at install time.');
  lines.push('3. Suggest a concise day-0 / day-1 / day-2 checklist.');
  lines.push('4. Call out any conflicts (e.g. live migration without RWX, SNO HA expectations, network CIDR overlaps).');
  lines.push('');

  return lines.join('\n');
}

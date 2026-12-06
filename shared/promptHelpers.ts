import type { IncumbentPlatform, Plan, PlanAnswers } from './planSchema.ts';
import { filledPocGoals, formatPocGoal } from './planSchema.ts';
import { formatNodeNicsSummary } from './answerDerivations.ts';
import { computeCapacity, nodeCounts } from './capacity.ts';
import { DOC_PATHS, docsUrl } from './content/docs.ts';
import { findCpu } from './cpuCatalog.ts';
import { safePullSecretSourceNote } from './pullSecret.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';

export function yn(v: boolean): string {
  return v ? 'yes' : 'no';
}

export function nonEmpty(label: string, value: string | number | undefined | null): string | null {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return `${label}: ${s}`;
}

export function hasText(value: string | undefined | null): boolean {
  return Boolean(value && value.trim());
}

/** Light incumbent → OpenShift Virtualization terminology for comfort, not a full glossary. */
export function incumbentTerminology(incumbent: IncumbentPlatform): string[] {
  switch (incumbent) {
    case 'vmware':
      return [
        'ESXi host ≈ OpenShift worker (or compact) node running virtual machines',
        'vCenter / vSphere Client ≈ OpenShift web console + API',
        'vMotion ≈ OpenShift Virtualization live migration',
        'Datastore / VMFS / vSAN ≈ PersistentVolume + StorageClass (ODF or external CSI)',
        'Port group / vSwitch ≈ OVN-Kubernetes primary network; Multus NADs for secondary networks',
        'DRS placement ≈ Kubernetes scheduler + virt workload placement',
      ];
    case 'hyperv':
      return [
        'Hyper-V host ≈ OpenShift worker node',
        'Failover Cluster ≈ multi-node OpenShift + live migration (needs shared RWX storage)',
        'Hyper-V Manager / SCVMM ≈ OpenShift web console + API',
        'Cluster Shared Volume / shared storage ≈ RWX PersistentVolume / StorageClass',
        'Live Migration ≈ OpenShift Virtualization live migration',
        'Virtual switch ≈ OVN-Kubernetes; Multus NADs for additional segments',
      ];
    case 'nutanix':
      return [
        'AHV host ≈ OpenShift worker node',
        'Prism ≈ OpenShift web console + API',
        'Nutanix storage / containers ≈ ODF or external CSI StorageClass',
        'AHV live migration ≈ OpenShift Virtualization live migration',
        'Managed networks ≈ OVN-Kubernetes + optional Multus secondary networks',
      ];
    case 'rhv':
      return [
        'RHV / oVirt host ≈ OpenShift worker node',
        'RHV Manager ≈ OpenShift web console + API',
        'Storage domain ≈ PersistentVolume + StorageClass (often ODF or CSI)',
        'Live migration ≈ OpenShift Virtualization live migration',
        'Logical networks ≈ OVN-Kubernetes + Multus NADs where needed',
      ];
    case 'openstack':
      return [
        'Nova compute ≈ OpenShift worker running KubeVirt VMs',
        'Horizon / Nova API ≈ OpenShift web console + API',
        'Cinder / Manila ≈ PersistentVolume + StorageClass (ODF or external CSI)',
        'Neutron networks ≈ OVN-Kubernetes + Multus secondary networks',
        'Live migration ≈ OpenShift Virtualization live migration',
      ];
    case 'other':
      return [
        'Hypervisor host ≈ OpenShift worker node running OpenShift Virtualization (KubeVirt)',
        'Existing management UI ≈ OpenShift web console + API',
        'Shared datastore / SAN / HCI storage ≈ PersistentVolume + StorageClass',
        'Vendor live migration ≈ OpenShift Virtualization live migration (needs RWX)',
      ];
    case 'none':
    default:
      return [];
  }
}

export interface AppendixDoc {
  title: string;
  url: string;
}

/** Decision-driven Red Hat documentation for AI prompt appendices. */
export function pitchAppendixDocs(answers: PlanAnswers): AppendixDoc[] {
  const v = answers.ocpVersion;
  const docs: AppendixDoc[] = [
    { title: 'OpenShift Virtualization — About', url: docsUrl(v, DOC_PATHS.virtAbout) },
    { title: 'OpenShift Virtualization — Installing', url: docsUrl(v, DOC_PATHS.virtInstall) },
    {
      title: 'Bare metal — preparing to install (incl. virt requirements)',
      url: docsUrl(v, DOC_PATHS.virtRequirements),
    },
  ];

  if (answers.installMethod === 'assisted') {
    docs.push({
      title: 'Assisted Installer (on-premise)',
      url: docsUrl(v, DOC_PATHS.assistedInstaller),
    });
  } else if (answers.installMethod === 'agent') {
    docs.push({
      title: 'Agent-based installer',
      url: docsUrl(v, DOC_PATHS.assisted),
    });
  }

  if (answers.disconnectedInstall) {
    docs.push({
      title: 'Disconnected environments',
      url: docsUrl(v, DOC_PATHS.disconnected),
    });
  }

  docs.push({
    title: 'OpenShift Virtualization — Networking',
    url: docsUrl(v, DOC_PATHS.virtNetworking),
  });
  docs.push({
    title: 'OpenShift Virtualization — Live migration',
    url: docsUrl(v, DOC_PATHS.liveMigration),
  });

  if (answers.multusSecondaryNetworks || answers.sriovRequired || answers.nmstateDesired) {
    docs.push({ title: 'Multiple networks (Multus)', url: docsUrl(v, DOC_PATHS.multus) });
    docs.push({ title: 'Secondary networks (NADs)', url: docsUrl(v, DOC_PATHS.nad) });
  }
  if (answers.networkMicroSegmentationInScope) {
    docs.push({ title: 'Network policy', url: docsUrl(v, DOC_PATHS.networkPolicy) });
    docs.push({
      title: 'Admin network policy',
      url: docsUrl(v, DOC_PATHS.adminNetworkPolicy),
    });
  }
  if (answers.sriovRequired) {
    docs.push({ title: 'SR-IOV hardware networks', url: docsUrl(v, DOC_PATHS.sriov) });
  }
  if (answers.nmstateDesired) {
    docs.push({ title: 'Kubernetes NMState', url: docsUrl(v, DOC_PATHS.nmstate) });
  }

  docs.push({
    title: 'OpenShift Virtualization — Storage',
    url: docsUrl(v, DOC_PATHS.virtStorage),
  });
  docs.push({
    title: 'Persistent storage concepts',
    url: docsUrl(v, DOC_PATHS.storageClasses),
  });

  if (answers.storageProvider === 'odf') {
    docs.push({ title: 'OpenShift Data Foundation — bare metal', url: docsUrl(v, DOC_PATHS.odf) });
    if (answers.storageNetworkPlanned) {
      docs.push({
        title: 'ODF — local storage devices / network guidance',
        url: docsUrl(v, DOC_PATHS.odfNetwork),
      });
    }
  }

  if (answers.identityProvider !== 'none-yet') {
    docs.push({
      title: 'Identity providers',
      url: docsUrl(v, DOC_PATHS.identity),
    });
    docs.push({ title: 'Using RBAC', url: docsUrl(v, DOC_PATHS.rbac) });
  }

  if (answers.mtvMigrationInScope) {
    docs.push({
      title: 'Migration Toolkit for Virtualization',
      url: docsUrl(v, DOC_PATHS.mtv),
    });
  }

  if (answers.vmBackupStrategy === 'oadp' || answers.vmSnapshotsInScope) {
    docs.push({
      title: 'Virtualization — backup and restore',
      url: docsUrl(v, DOC_PATHS.virtBackupRestore),
    });
  }
  if (answers.vmBackupStrategy === 'oadp') {
    docs.push({ title: 'OADP application backup and restore', url: docsUrl(v, DOC_PATHS.oadp) });
  }

  if (answers.userWorkloadMonitoring || answers.loggingStrategy === 'cluster-logging') {
    docs.push({
      title: 'User Workload Monitoring',
      url: docsUrl(v, DOC_PATHS.monitoring),
    });
  }
  if (answers.loggingStrategy === 'cluster-logging') {
    docs.push({ title: 'Logging', url: docsUrl(v, DOC_PATHS.logging) });
  }

  if (answers.upgradeValidationInScope || answers.errataManagementInScope) {
    docs.push({
      title: 'Understanding OpenShift updates',
      url: docsUrl(v, DOC_PATHS.clusterUpgrades),
    });
    docs.push({
      title: 'OpenShift Virtualization — Live migration',
      url: docsUrl(v, DOC_PATHS.liveMigration),
    });
  }

  docs.push({
    title: 'Virtualization — post-installation configuration',
    url: docsUrl(v, DOC_PATHS.virtPostInstall),
  });

  return docs;
}

/** HLD appendix docs — pitch docs plus security / lifecycle references when in scope. */
export function hldAppendixDocs(answers: PlanAnswers): AppendixDoc[] {
  const docs = pitchAppendixDocs(answers);
  const v = answers.ocpVersion;

  if (answers.selectedOperators.includes('compliance')) {
    docs.push({
      title: 'Compliance Operator',
      url: docsUrl(v, DOC_PATHS.compliance),
    });
  }
  if (answers.nodeFencingPlanned) {
    docs.push({
      title: 'Node Maintenance Operator',
      url: docsUrl(v, DOC_PATHS.nodeMaintenance),
    });
  }

  return docs;
}

export function pushSection(
  lines: string[],
  title: string,
  bullets: Array<string | null | undefined>,
): void {
  const kept = bullets.filter((b): b is string => Boolean(b && String(b).trim()));
  if (kept.length === 0) return;
  lines.push('');
  lines.push(`### ${title}`);
  for (const b of kept) {
    lines.push(b.startsWith('-') ? b : `- ${b}`);
  }
}

export interface PushPlanFactsOptions {
  /** Where pull-secret guidance is surfaced (slides vs document). */
  secretContext?: 'slides' | 'document';
  /** Include security & lifecycle section even when upgrade/errata are out of scope. */
  alwaysIncludeSecurityLifecycle?: boolean;
}

/** Embed structured plan facts for AI prompts (source of truth). */
export function pushPlanFacts(
  lines: string[],
  plan: Plan,
  options: PushPlanFactsOptions = {},
): void {
  const a = plan.answers;
  const counts = nodeCounts(a);
  const capacity = computeCapacity(a);
  const cpu = findCpu(a.cpuModelId);
  const secretFallback =
    options.secretContext === 'document'
      ? 'Pull secret: obtain at install time (do not store the secret in the document)'
      : 'Pull secret: obtain at install time (do not store the secret in slides)';

  pushSection(lines, 'Engagement', [
    `Plan name: ${plan.name}`,
    `Customer: ${a.customerName || '(not set)'}`,
    hasText(a.redHatterContact) ? `Red Hatter: ${a.redHatterContact.trim()}` : null,
    `Target OCP version: ${a.ocpVersion}`,
    ...filledPocGoals(a.pocGoals).map((goal, i) => `CSF ${i + 1}: ${formatPocGoal(goal)}`),
    hasText(a.pocTimeline) ? `Timeline: ${a.pocTimeline.trim()}` : null,
    hasText(a.technicalDecisionMaker)
      ? `Technical decision-maker: ${a.technicalDecisionMaker.trim()}`
      : null,
    a.incumbentPlatform !== 'none' ? `Incumbent platform: ${a.incumbentPlatform}` : null,
    hasText(a.engagementNotes) ? `Engagement notes: ${a.engagementNotes.trim()}` : null,
  ]);

  pushSection(lines, 'Platform & topology', [
    `Platform: ${a.platform}`,
    `Topology: ${a.topologyMode}`,
    `Nodes: ${counts.totalNodes} total (${counts.controlPlaneNodes} control plane, ${counts.workerNodes} workers)`,
    `HA control plane: ${yn(a.haControlPlane)}`,
    `Live migration required: ${yn(a.liveMigrationRequired)}`,
    a.expectedVmCount > 0 ? `Expected VM count: ${a.expectedVmCount}` : null,
  ]);

  const hardwareBullets: Array<string | null> = [
    `CPU architecture: ${a.cpuArch}`,
    cpu || a.cpuModelId
      ? `CPU model: ${cpu ? `${cpu.vendor} ${cpu.name}` : a.cpuModelId} (${a.socketsPerNode} socket(s)/node, ${a.coresPerSocket} cores/socket)`
      : null,
    `CPU homogeneous: ${yn(a.cpuHomogeneous)}`,
  ];
  if (a.topologyMode === 'standard' || a.topologyMode === 'hcp') {
    if (a.topologyMode === 'standard') {
      hardwareBullets.push(`RAM per control plane: ${a.ramPerControlPlaneGiB} GiB`);
    } else {
      hardwareBullets.push('Control plane: hosted externally (HCP)');
    }
    hardwareBullets.push(`RAM per worker: ${a.ramPerWorkerGiB} GiB`);
  } else {
    hardwareBullets.push(`RAM per node: ${a.ramPerNodeGiB} GiB`);
  }
  hardwareBullets.push(`Local disk per node: ${a.localDiskPerNodeGiB} GiB`);
  if (a.additionalDisks?.length) {
    hardwareBullets.push(
      `Additional disks: ${a.additionalDisks
        .map((d) => {
          const purpose = d.purpose ? ` (${d.purpose})` : '';
          return `${d.mediaType} ${d.sizeGiB} GiB${purpose}`;
        })
        .join('; ')}`,
    );
  }
  hardwareBullets.push(
    `BMC reachable: ${yn(a.bmcReachable)}; UEFI: ${yn(a.uefiBoot)}; RAID: ${a.raidMode}; firmware verified: ${yn(a.firmwareVerified)}`,
  );
  hardwareBullets.push(`Secure Boot: ${a.secureBoot}`);
  pushSection(lines, 'Hardware', hardwareBullets);

  const networkBullets: Array<string | null> = [
    hasText(a.baseboardModel) ? `Baseboard: ${a.baseboardModel.trim()}` : null,
    (a.nodeNics ?? []).length
      ? `NIC inventory: ${formatNodeNicsSummary(a.nodeNics)}`
      : `NICs: ${a.nicsPerNode} × ~${a.nicSpeedGbps} Gbps`,
    `Machine CIDR: ${a.machineNetworkCidr}`,
    `Cluster CIDR: ${a.clusterNetworkCidr}`,
    `Service CIDR: ${a.serviceNetworkCidr}`,
  ];
  if (a.topologyMode !== 'sno') {
    if (apiIngressShareFrontdoorIp(a.vipMechanism)) {
      const label =
        a.vipMechanism === 'external-lb'
          ? 'Load balancer IP'
          : 'API and apps address';
      networkBullets.push(
        `${label} (API :6443 and apps/console :443): ${a.apiVip || '(not set)'}`,
      );
    } else {
      networkBullets.push(`API address: ${a.apiVip || '(not set)'}`);
      networkBullets.push(`Ingress / apps address: ${a.ingressVip || '(not set)'}`);
    }
    networkBullets.push(`Load balancing: ${a.vipMechanism}`);
  }
  networkBullets.push(`DNS domain: ${a.clusterDnsDomain}`);
  if (hasText(a.ntpSource)) networkBullets.push(`NTP: ${a.ntpSource.trim()}`);
  networkBullets.push(`Dedicated live migration network: ${yn(a.dedicatedLiveMigrationNetwork)}`);
  if (a.dedicatedLiveMigrationNetwork) {
    const mig = [
      nonEmpty('CIDR', a.liveMigrationNetworkCidr),
      nonEmpty('VLAN/IF', a.liveMigrationNetworkVlan),
    ].filter(Boolean);
    if (mig.length) networkBullets.push(`  LM network: ${mig.join('; ')}`);
  }
  if (a.multusSecondaryNetworks) {
    networkBullets.push(
      `Multus secondary networks: yes (~${a.secondaryNetworkCount} NAD(s); type=${a.secondaryNetworkType}; IPAM=${a.secondaryNetworkIpam}; CNI=${a.nadCniBackend})`,
    );
    if (hasText(a.secondaryNetworkVlans)) {
      networkBullets.push(`  VLANs/segments: ${a.secondaryNetworkVlans.trim()}`);
    }
  }
  if (a.sriovRequired) networkBullets.push('SR-IOV required: yes');
  if (a.nmstateDesired) networkBullets.push('NMState desired: yes');
  if (a.networkMicroSegmentationInScope) {
    networkBullets.push(
      `Micro-segmentation in scope: yes (approach=${a.microSegmentationApproach}; incumbent parity=${a.microSegmentationIncumbentParity})`,
    );
    if (hasText(a.microSegmentationGoals)) {
      networkBullets.push(`  Goals: ${a.microSegmentationGoals.trim()}`);
    }
  }
  pushSection(lines, 'Networking', networkBullets);

  const storageBullets: Array<string | null> = [
    `Provider: ${a.storageProvider}`,
    `RWX available: ${yn(a.rwxAvailable)}; volumeMode preference: ${a.volumeModePreference}`,
    `Usable capacity: ${a.storageCapacityTiB} TiB`,
    hasText(a.defaultStorageClassName)
      ? `Default StorageClass: ${a.defaultStorageClassName.trim()}`
      : null,
  ];
  if (a.storageProvider === 'verified-csi') {
    storageBullets.push(
      'Approach: external storage with a CSI driver verified for OpenShift Virtualization',
    );
    storageBullets.push(
      `External CSI: RWX=${yn(a.externalCsiRwx)}, clone=${yn(a.externalCsiClone)}, snapshot=${yn(a.externalCsiSnapshot)}`,
    );
  } else if (a.storageProvider === 'external-csi') {
    storageBullets.push(`Third-party SDS vendor: ${a.thirdPartyStorageVendor}`);
    storageBullets.push(
      `External CSI: RWX=${yn(a.externalCsiRwx)}, clone=${yn(a.externalCsiClone)}, snapshot=${yn(a.externalCsiSnapshot)}`,
    );
  }
  if (a.storageProvider !== 'lvm') {
    storageBullets.push(`Dedicated storage network: ${yn(a.storageNetworkPlanned)}`);
    if (a.storageNetworkPlanned) {
      const sn = [
        nonEmpty('CIDR', a.storageNetworkCidr),
        nonEmpty('VLAN/IF', a.storageNetworkVlan),
      ].filter(Boolean);
      if (sn.length) storageBullets.push(`  Storage network: ${sn.join('; ')}`);
    }
  }
  pushSection(lines, 'Storage', storageBullets);

  const identityBullets: Array<string | null> = [
    `IdP: ${a.identityProvider}`,
    `kubeadmin plan: ${a.kubeadminPlan}`,
  ];
  if (hasText(a.idpEndpointOrIssuer)) {
    identityBullets.push(`IdP endpoint/issuer: ${a.idpEndpointOrIssuer.trim()}`);
  }
  if (a.identityProvider === 'htpasswd') {
    const groups = (a.htpasswdGroups ?? [])
      .map((g) => `${g.name.trim() || '(unnamed)'}→${g.permission}`)
      .join(', ');
    identityBullets.push(`HTPasswd groups: ${groups || '(none)'}`);
  } else if (a.identityProvider !== 'none-yet') {
    identityBullets.push(
      `Cluster-admins: ${a.clusterAdminPrincipals.trim() || '(not set)'}; binding: ${a.groupBindingMethod}`,
    );
    identityBullets.push(
      `Virt admin: ${a.virtAdminGroup || '(not set)'} → ${a.virtAdminRole}; virt user: ${a.virtUserGroup || '(not set)'} → ${a.virtUserRole}`,
    );
  }
  identityBullets.push(
    `VM namespaces: ${a.vmNamespaceStrategy}${hasText(a.vmNamespaceNames) ? ` (${a.vmNamespaceNames.trim()})` : ''}`,
  );
  pushSection(lines, 'Identity & access', identityBullets);

  const installBullets: Array<string | null> = [
    `Install method: ${a.installMethod}`,
    `Boot method: ${a.bootMethod}`,
    `Disconnected: ${yn(a.disconnectedInstall)}`,
  ];
  if (hasText(a.pullSecretSource)) {
    const note = safePullSecretSourceNote(a);
    installBullets.push(note ? `Pull secret source: ${note}` : secretFallback);
  }
  if (a.installMethod === 'ipi') {
    installBullets.push(
      `IPI provisioning: ${a.ipiProvisioningMode === 'disabled' ? 'Disabled (Redfish/vmedia)' : `network ${a.provisioningNetworkCidr.trim() || 'TBD'}`}`,
    );
  }
  if (a.disconnectedInstall) {
    installBullets.push(`oc-mirror workflow: ${a.mirrorWorkflow}`);
    installBullets.push(`OLM catalogs mirrored: ${yn(a.olmCatalogMirrored)}`);
    if (hasText(a.mirrorRegistry)) installBullets.push(`Mirror registry: ${a.mirrorRegistry.trim()}`);
    if (a.mirrorRegistryPrivateCA) installBullets.push('Mirror registry private CA: yes');
  }
  pushSection(lines, 'Install', installBullets);

  const virtBullets: Array<string | null> = [
    `Default VM network model: ${a.defaultVmNetworkModel}`,
    `Workload density: vmiCPUAllocationRatio=${a.vmiCpuAllocationRatio}, memoryOvercommitPercentage=${a.memoryOvercommitPercentage}, platform reserve=${a.platformReservedPercent}%`,
    a.nodeFencingPlanned ? 'Node fencing planned: yes' : null,
    a.vmSnapshotsInScope ? 'VM snapshots in scope: yes' : null,
    a.vmBackupStrategy !== 'not-in-scope' ? `VM backup strategy: ${a.vmBackupStrategy}` : null,
    a.vmDrStrategy !== 'not-in-scope' ? `VM DR strategy: ${a.vmDrStrategy}` : null,
    a.mtvMigrationInScope
      ? `MTV migration in scope: yes (source: ${a.mtvSourcePlatform})`
      : null,
    a.mtvMigrationInScope && hasText(a.mtvSourceConnectivity)
      ? `  MTV connectivity: ${a.mtvSourceConnectivity.trim()}`
      : null,
    a.goldenImageStrategy !== 'not-planned'
      ? `Golden images: ${a.goldenImageStrategy}`
      : null,
    a.userWorkloadMonitoring ? 'User Workload Monitoring: yes' : null,
    a.loggingStrategy !== 'not-planned' && a.loggingStrategy !== 'tbd'
      ? `Logging strategy: ${a.loggingStrategy}`
      : null,
  ];
  pushSection(lines, 'Virtualization & day-2', virtBullets);

  const securityBullets: Array<string | null> = [
    `Secure Boot: ${a.secureBoot}`,
    a.disconnectedInstall ? 'Disconnected / mirrored install: yes' : 'Disconnected install: no',
    a.nodeFencingPlanned ? 'Node fencing planned: yes' : 'Node fencing planned: no',
    a.networkMicroSegmentationInScope
      ? `Micro-segmentation: in scope (${a.microSegmentationApproach})`
      : 'Micro-segmentation: not in scope',
    a.selectedOperators.includes('compliance')
      ? 'Compliance Operator selected: yes'
      : 'Compliance Operator selected: no',
    a.upgradeValidationInScope ? 'Upgrade validation in scope: yes' : 'Upgrade validation in scope: no',
    a.errataManagementInScope ? 'Errata / patch management in scope: yes' : 'Errata / patch management in scope: no',
    `Live VM workload during patching: ${a.liveVmWorkloadDuringPatching}`,
    hasText(a.patchCadenceNotes) ? `Patch cadence: ${a.patchCadenceNotes.trim()}` : null,
    hasText(a.securityLifecycleNotes)
      ? `Lifecycle notes: ${a.securityLifecycleNotes.trim()}`
      : null,
  ];

  if (
    options.alwaysIncludeSecurityLifecycle ||
    a.upgradeValidationInScope ||
    a.errataManagementInScope
  ) {
    pushSection(lines, 'Security & lifecycle', securityBullets);
  }

  pushSection(lines, 'Capacity (computed)', [
    `Inventory: ${capacity.schedulableNodes} schedulable nodes / ${capacity.totalPhysicalCores} cores / ${capacity.totalVCpus} hardware vCPU / ${capacity.totalRamGiB} GiB RAM / ${capacity.storageTiB} TiB storage`,
    `Effective VM capacity (after reserve/overcommit): ${capacity.effectiveVmVCpus} VM vCPU / ${capacity.effectiveGuestRamGiB} GiB guest RAM`,
    capacity.haSupported
      ? `HA (N−1) effective: ${capacity.haEffectiveVmVCpus} VM vCPU / ${capacity.haEffectiveGuestRamGiB} GiB guest RAM`
      : 'HA capacity: N/A on single-node',
  ]);
}

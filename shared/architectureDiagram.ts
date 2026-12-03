import type { Plan, PlanAnswers } from './planSchema.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';
import { nodeCounts } from './capacity.ts';

const STORAGE_LABEL: Record<PlanAnswers['storageProvider'], string> = {
  'verified-csi': 'Verified_CSI',
  odf: 'ODF',
  'external-csi': 'Third-party_SDS',
  lvm: 'LVMS',
  other: 'Storage_TBD',
};

/** Sanitize text for Mermaid node labels (keep readable; escape quotes). */
function label(text: string): string {
  return text.replace(/"/g, "'").replace(/\n/g, ' ').trim();
}

function cidrOrTbd(value: string): string {
  const t = value.trim();
  return t || 'TBD';
}

/** API / apps northbound labels. Shared front door collapses to one address. */
function vipAccessLabels(a: PlanAnswers): { api: string; apps: string | null } {
  if (apiIngressShareFrontdoorIp(a.vipMechanism)) {
    const ip = a.apiVip.trim();
    const prefix = a.vipMechanism === 'external-lb' ? 'LB' : 'VIP';
    return {
      api: ip ? `${prefix} ${ip} :6443 / :443` : `${prefix} :6443 / :443 TBD`,
      apps: null,
    };
  }
  return {
    api: a.apiVip.trim() ? `API VIP ${a.apiVip.trim()}` : 'API VIP TBD',
    apps: a.ingressVip.trim() ? `Ingress VIP ${a.ingressVip.trim()}` : 'Ingress VIP TBD',
  };
}


function topologyNodeLabels(a: PlanAnswers): { nodesTitle: string; cpLabel: string; wLabel: string | null } {
  const counts = nodeCounts(a);
  if (a.topologyMode === 'sno') {
    return {
      nodesTitle: 'Nodes_SNO',
      cpLabel: 'SNO_1_node',
      wLabel: null,
    };
  }
  if (a.topologyMode === 'compact') {
    return {
      nodesTitle: 'Nodes_compact',
      cpLabel: `${counts.totalNodes}x_compact_CP`,
      wLabel: null,
    };
  }
  if (a.topologyMode === 'hcp') {
    return {
      nodesTitle: 'Nodes_HCP',
      cpLabel: 'Hosted_control_plane',
      wLabel: `${counts.workerNodes}x_workers`,
    };
  }
  return {
    nodesTitle: 'Nodes',
    cpLabel: `${counts.controlPlaneNodes}x_control_plane`,
    wLabel: `${counts.workerNodes}x_workers`,
  };
}

/**
 * Pure Mermaid flowchart source for a single-cluster Virt POC architecture.
 * Optional nets (LM, storage, Multus) appear only when planned.
 */
export function renderArchitectureMermaid(plan: Plan): string {
  const a = plan.answers;
  const isSno = a.topologyMode === 'sno';
  const { nodesTitle, cpLabel, wLabel } = topologyNodeLabels(a);
  const showLm =
    a.liveMigrationRequired && a.dedicatedLiveMigrationNetwork && !isSno;
  const showStorNet =
    a.storageNetworkPlanned && a.storageProvider !== 'lvm';
  const showMultus = a.multusSecondaryNetworks;
  const showBackup = a.vmBackupStrategy !== 'not-in-scope';
  const showDr = a.vmDrStrategy !== 'not-in-scope';
  const multiClusterDr =
    a.vmDrStrategy === 'metro-dr' || a.vmDrStrategy === 'regional-dr';

  const rwx = a.rwxAvailable ? 'RWX' : 'no_RWX';
  const storLabel = `${STORAGE_LABEL[a.storageProvider]}_${a.storageCapacityTiB}TiB_${rwx}`;
  const lmAnno = a.liveMigrationRequired && !isSno ? ' (LM)' : '';

  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph cluster ["OpenShift cluster — ${label(plan.name)}"]`);
  lines.push(`    subgraph nodes ["${nodesTitle}"]`);
  lines.push(`      CP["${label(cpLabel)}"]`);
  if (wLabel) {
    lines.push(`      W["${label(wLabel + lmAnno)}"]`);
  }
  lines.push('    end');
  lines.push('    subgraph nets ["Networks"]');
  lines.push(`      Mach["Machine ${label(cidrOrTbd(a.machineNetworkCidr))}"]`);
  lines.push(`      Pod["Cluster/pod ${label(cidrOrTbd(a.clusterNetworkCidr))}"]`);
  lines.push(`      Svc["Service ${label(cidrOrTbd(a.serviceNetworkCidr))}"]`);
  if (showLm) {
    const lmBits = [
      `LM ${cidrOrTbd(a.liveMigrationNetworkCidr)}`,
      a.liveMigrationNetworkVlan.trim() ? a.liveMigrationNetworkVlan.trim() : null,
    ]
      .filter(Boolean)
      .join(' / ');
    lines.push(`      LM["${label(lmBits)}"]`);
  }
  if (showStorNet) {
    const snBits = [
      `Storage ${cidrOrTbd(a.storageNetworkCidr)}`,
      a.storageNetworkVlan.trim() ? a.storageNetworkVlan.trim() : null,
    ]
      .filter(Boolean)
      .join(' / ');
    lines.push(`      StorNet["${label(snBits)}"]`);
  }
  if (showMultus) {
    const multusLabel =
      a.secondaryNetworkCount <= 3 && a.nadNamesPlanned.trim()
        ? `Multus ${a.secondaryNetworkType}: ${a.nadNamesPlanned.trim()}`
        : `Multus ~${a.secondaryNetworkCount}x ${a.secondaryNetworkType}`;
    lines.push(`      Multus["${label(multusLabel)}"]`);
  }
  lines.push('    end');
  lines.push(`    Stor["${label(storLabel)}"]`);
  lines.push('  end');

  if (!isSno) {
    const { api: apiLabel, apps: ingressLabel } = vipAccessLabels(a);
    const vipBits = [
      apiLabel,
      ingressLabel,
      a.clusterDnsDomain.trim() ? a.clusterDnsDomain.trim() : null,
      a.vipMechanism !== 'tbd' ? a.vipMechanism : null,
    ]
      .filter(Boolean)
      .join(' | ');
    lines.push(`  Ext["${label(vipBits)}"]`);
    lines.push('  Ext --> CP');
  } else if (a.clusterDnsDomain.trim()) {
    lines.push(`  Ext["DNS ${label(a.clusterDnsDomain.trim())}"]`);
    lines.push('  Ext --> CP');
  }

  lines.push('  Mach --- CP');
  if (wLabel) {
    lines.push('  Mach --- W');
    lines.push('  Pod --- W');
  } else {
    lines.push('  Pod --- CP');
  }
  lines.push('  Svc --- CP');
  if (showLm) {
    lines.push(wLabel ? '  LM --- W' : '  LM --- CP');
  }
  if (showStorNet) {
    lines.push('  StorNet --- Stor');
  }
  if (showMultus) {
    lines.push(wLabel ? '  Multus --- W' : '  Multus --- CP');
  }
  lines.push(wLabel ? '  Stor --- W' : '  Stor --- CP');

  if (showBackup || showDr) {
    const ops: string[] = [];
    if (showBackup) {
      ops.push(`Backup: ${a.vmBackupStrategy}`);
    }
    if (showDr) {
      ops.push(
        multiClusterDr
          ? `DR: ${a.vmDrStrategy} (multi-cluster — not shown)`
          : `DR: ${a.vmDrStrategy}`,
      );
    }
    lines.push(`  Ops["${label(ops.join('; '))}"]`);
    lines.push('  Ops -.-> cluster');
  }

  return lines.join('\n');
}

/**
 * Pure Mermaid flowchart focused on POC networking design
 * (CIDRs, VIP/LB, DNS, optional LM / storage / Multus nets).
 */
export function renderNetworkingMermaid(plan: Plan): string {
  const a = plan.answers;
  const isSno = a.topologyMode === 'sno';
  const counts = nodeCounts(a);
  const showLm =
    a.liveMigrationRequired && a.dedicatedLiveMigrationNetwork && !isSno;
  const showStorNet =
    a.storageNetworkPlanned && a.storageProvider !== 'lvm';
  const showMultus = a.multusSecondaryNetworks;

  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph design ["Networking design — ${label(plan.name)}"]`);

  lines.push('    subgraph primary ["Primary OVN networks"]');
  lines.push(`      Mach["Machine ${label(cidrOrTbd(a.machineNetworkCidr))}"]`);
  lines.push(`      Pod["Cluster/pod ${label(cidrOrTbd(a.clusterNetworkCidr))}"]`);
  lines.push(`      Svc["Service ${label(cidrOrTbd(a.serviceNetworkCidr))}"]`);
  lines.push('    end');

  if (!isSno) {
    const { api: apiLabel, apps: ingressLabel } = vipAccessLabels(a);
    const mech =
      a.vipMechanism === 'tbd'
        ? 'LB mechanism TBD'
        : a.vipMechanism === 'external-lb'
          ? 'external LB'
          : a.vipMechanism === 'metallb'
            ? 'MetalLB'
            : 'keepalived';
    lines.push('    subgraph north ["Northbound access"]');
    lines.push(`      API["${label(apiLabel)}"]`);
    if (ingressLabel) {
      lines.push(`      Apps["${label(ingressLabel)}"]`);
    }
    lines.push(`      Mech["${label(mech)}"]`);
    if (a.clusterDnsDomain.trim()) {
      lines.push(`      DNS["DNS ${label(a.clusterDnsDomain.trim())}"]`);
    }
    lines.push('    end');
  } else if (a.clusterDnsDomain.trim()) {
    lines.push('    subgraph north ["Northbound access"]');
    lines.push(`      DNS["DNS ${label(a.clusterDnsDomain.trim())} (SNO shared IP)"]`);
    lines.push('    end');
  }

  if (showLm || showStorNet || showMultus) {
    lines.push('    subgraph secondary ["Additional networks"]');
    if (showLm) {
      const lmBits = [
        `Live migration ${cidrOrTbd(a.liveMigrationNetworkCidr)}`,
        a.liveMigrationNetworkVlan.trim() ? a.liveMigrationNetworkVlan.trim() : null,
      ]
        .filter(Boolean)
        .join(' / ');
      lines.push(`      LM["${label(lmBits)}"]`);
    }
    if (showStorNet) {
      const snBits = [
        `Storage ${cidrOrTbd(a.storageNetworkCidr)}`,
        a.storageNetworkVlan.trim() ? a.storageNetworkVlan.trim() : null,
      ]
        .filter(Boolean)
        .join(' / ');
      lines.push(`      StorNet["${label(snBits)}"]`);
    }
    if (showMultus) {
      const multusLabel =
        a.secondaryNetworkCount <= 3 && a.nadNamesPlanned.trim()
          ? `Multus ${a.secondaryNetworkType}: ${a.nadNamesPlanned.trim()}`
          : `Multus ~${a.secondaryNetworkCount}x ${a.secondaryNetworkType} (${a.secondaryNetworkIpam})`;
      lines.push(`      Multus["${label(multusLabel)}"]`);
      if (a.secondaryNetworkVlans.trim()) {
        lines.push(`      Vlans["Segments ${label(a.secondaryNetworkVlans.trim())}"]`);
        lines.push('      Multus --- Vlans');
      }
    }
    lines.push('    end');
  }

  const nodeSummary =
    a.topologyMode === 'sno'
      ? 'SNO 1 node'
      : a.topologyMode === 'compact'
        ? `${counts.totalNodes}x compact`
        : a.topologyMode === 'hcp'
          ? `${counts.workerNodes}x workers (HCP)`
          : `${counts.controlPlaneNodes} CP + ${counts.workerNodes} workers`;
  lines.push(`    Nodes["${label(nodeSummary)}"]`);
  lines.push('  end');

  lines.push('  Mach --- Nodes');
  lines.push('  Pod --- Nodes');
  lines.push('  Svc --- Nodes');
  if (!isSno) {
    lines.push('  API --> Nodes');
    lines.push('  Mech --- API');
    if (!apiIngressShareFrontdoorIp(a.vipMechanism)) {
      lines.push('  Apps --> Nodes');
      lines.push('  Mech --- Apps');
    }
    if (a.clusterDnsDomain.trim()) {
      lines.push('  DNS --- API');
      if (!apiIngressShareFrontdoorIp(a.vipMechanism)) {
        lines.push('  DNS --- Apps');
      }
    }
  } else if (a.clusterDnsDomain.trim()) {
    lines.push('  DNS --> Nodes');
  }
  if (showLm) lines.push('  LM --- Nodes');
  if (showStorNet) lines.push('  StorNet --- Nodes');
  if (showMultus) lines.push('  Multus --- Nodes');

  return lines.join('\n');
}

const APPROACH_LABEL: Record<PlanAnswers['microSegmentationApproach'], string> = {
  'network-policy': 'NetworkPolicy',
  'admin-network-policy': 'AdminNetworkPolicy',
  'multi-network-isolation': 'Multus_isolation',
  tbd: 'Approach_TBD',
};

const PARITY_LABEL: Record<PlanAnswers['microSegmentationIncumbentParity'], string> = {
  none: 'greenfield',
  'nsx-t': 'NSX-T_DFW_framing',
  other: 'other_incumbent_framing',
};

/**
 * Mermaid flowchart for micro-segmentation layers when in scope.
 */
export function renderMicroSegmentationMermaid(plan: Plan): string {
  const a = plan.answers;
  const approach = APPROACH_LABEL[a.microSegmentationApproach];
  const parity = PARITY_LABEL[a.microSegmentationIncumbentParity];
  const nsHint =
    a.vmNamespaceStrategy === 'shared'
      ? a.vmNamespaceNames.trim() || 'shared_VM_ns'
      : `${a.vmNamespaceStrategy}_namespaces`;

  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph micro ["Micro-segmentation — ${label(plan.name)}"]`);
  lines.push(`    Tenants["Tenants / ${label(nsHint)}"]`);
  lines.push(`    Policy["${label(approach)}"]`);
  lines.push('    OVN["OVN-Kubernetes"]');
  if (a.multusSecondaryNetworks || a.microSegmentationApproach === 'multi-network-isolation') {
    lines.push(
      `    Multus["Multus ${label(String(a.secondaryNetworkType))} isolation"]`,
    );
  }
  lines.push(`    Note["Incumbent: ${label(parity)} — OVN-centric POC"]`);
  lines.push('  end');
  lines.push('  Tenants --> Policy');
  lines.push('  Policy --> OVN');
  if (a.multusSecondaryNetworks || a.microSegmentationApproach === 'multi-network-isolation') {
    lines.push('  Policy -.-> Multus');
    lines.push('  Multus --> OVN');
  }
  lines.push('  Note -.-> Policy');
  if (a.microSegmentationGoals.trim()) {
    lines.push(`  Goals["${label(a.microSegmentationGoals.trim())}"]`);
    lines.push('  Goals -.-> Tenants');
  }
  return lines.join('\n');
}

/**
 * Mermaid flowchart for storage topology (provider, RWX, optional storage net, backup hooks).
 */
export function renderStorageMermaid(plan: Plan): string {
  const a = plan.answers;
  const rwx = a.rwxAvailable ? 'RWX' : 'no_RWX';
  const storLabel = `${STORAGE_LABEL[a.storageProvider]}_${a.storageCapacityTiB}TiB_${rwx}`;
  const showStorNet =
    a.storageNetworkPlanned && a.storageProvider !== 'lvm';
  const showBackup = a.vmBackupStrategy !== 'not-in-scope';
  const showSnap = a.vmSnapshotsInScope;

  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph storage ["Storage topology — ${label(plan.name)}"]`);
  lines.push(`    Prov["${label(storLabel)}"]`);
  lines.push(`    Mode["volumeMode ${label(a.volumeModePreference)}"]`);
  if (a.defaultStorageClassName.trim()) {
    lines.push(`    SC["SC ${label(a.defaultStorageClassName.trim())}"]`);
  }
  if (showStorNet) {
    const snBits = [
      `Storage net ${cidrOrTbd(a.storageNetworkCidr)}`,
      a.storageNetworkVlan.trim() ? a.storageNetworkVlan.trim() : null,
    ]
      .filter(Boolean)
      .join(' / ');
    lines.push(`    StorNet["${label(snBits)}"]`);
  }
  if (showSnap) {
    lines.push(
      `    Snap["VolumeSnapshots${a.volumeSnapshotClassName.trim() ? ` / ${a.volumeSnapshotClassName.trim()}` : ''}"]`,
    );
  }
  if (showBackup) {
    lines.push(`    Bak["Backup ${label(a.vmBackupStrategy)}"]`);
  }
  lines.push('    VMs["VM disks"]');
  lines.push('  end');
  lines.push('  Prov --> Mode');
  lines.push('  Mode --> VMs');
  if (a.defaultStorageClassName.trim()) lines.push('  SC --- Prov');
  if (showStorNet) lines.push('  StorNet --- Prov');
  if (showSnap) lines.push('  Snap -.-> VMs');
  if (showBackup) lines.push('  Bak -.-> VMs');
  return lines.join('\n');
}

/**
 * Mermaid flowchart for identity & access (IdP → groups/roles → VM namespaces).
 */
export function renderIdentityMermaid(plan: Plan): string {
  const a = plan.answers;
  const lines: string[] = [];
  lines.push('flowchart LR');
  lines.push(`  subgraph idp ["Identity & access — ${label(plan.name)}"]`);
  lines.push(`    IdP["IdP ${label(a.identityProvider)}"]`);
  lines.push(`    Kube["kubeadmin: ${label(a.kubeadminPlan)}"]`);
  const groupNode =
    a.identityProvider === 'htpasswd'
      ? (() => {
          const groups = (a.htpasswdGroups ?? [])
            .filter((g) => g.name.trim())
            .map((g) => g.name.trim())
            .slice(0, 4)
            .join(', ');
          return `Groups["Groups ${label(groups || 'htpasswd groups')}"]`;
        })()
      : `Groups["${label(a.virtAdminGroup || 'virt-admins')} / ${label(a.virtUserGroup || 'virt-users')}"]`;
  lines.push(`    ${groupNode}`);
  const ns =
    a.vmNamespaceStrategy === 'tbd'
      ? 'VM namespaces TBD'
      : `${a.vmNamespaceStrategy}${a.vmNamespaceNames.trim() ? `: ${a.vmNamespaceNames.trim()}` : ''}`;
  lines.push(`    NS["${label(ns)}"]`);
  if (a.breakGlassAccounts.trim()) {
    lines.push(`    Break["Break-glass ${label(a.breakGlassAccounts.trim())}"]`);
  }
  lines.push('  end');
  lines.push('  IdP --> Groups');
  lines.push('  Groups --> NS');
  lines.push('  Kube -.-> IdP');
  if (a.breakGlassAccounts.trim()) lines.push('  Break -.-> IdP');
  return lines.join('\n');
}

/**
 * Mermaid flowchart for install / day-0 flow.
 */
export function renderInstallFlowMermaid(plan: Plan): string {
  const a = plan.answers;
  const lines: string[] = [];
  lines.push('flowchart LR');
  lines.push(`  subgraph day0 ["Install / day-0 — ${label(plan.name)}"]`);
  lines.push(`    Boot["Boot ${label(a.bootMethod)}"]`);
  lines.push(`    Install["Install ${label(a.installMethod)}"]`);
  if (a.disconnectedInstall) {
    const wf = a.mirrorWorkflow === 'mirror-to-mirror' ? 'm2m' : 'm2d';
    lines.push(
      `    Mirror["Mirror ${label(a.mirrorRegistry.trim() || 'registry TBD')} (${wf})"]`,
    );
  }
  lines.push('    Ops["Day-0 operators"]');
  lines.push('    Virt["OpenShift Virtualization ready"]');
  lines.push('  end');
  lines.push('  Boot --> Install');
  if (a.disconnectedInstall) {
    lines.push('  Mirror --> Install');
  }
  lines.push('  Install --> Ops');
  lines.push('  Ops --> Virt');
  return lines.join('\n');
}

/**
 * Mermaid flowchart for upgrade & errata path when in scope.
 */
export function renderLifecycleMermaid(plan: Plan): string {
  const a = plan.answers;
  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph life ["Upgrade & errata — ${label(plan.name)}"]`);
  const scopeBits = [
    a.upgradeValidationInScope ? 'upgrade' : null,
    a.errataManagementInScope ? 'errata/RHSA' : null,
  ]
    .filter(Boolean)
    .join(' + ');
  lines.push(`    Channel["Channel / patch (${label(scopeBits || 'lifecycle')})"]`);
  lines.push('    Drain["Node drain"]');
  if (a.liveMigrationRequired && a.topologyMode !== 'sno') {
    lines.push('    LM["Live migration"]');
  }
  lines.push('    Verify["Verify VMs"]');
  lines.push('    Close["RHSA / update close-loop"]');
  if (a.liveVmWorkloadDuringPatching !== 'tbd') {
    lines.push(
      `    Constraint["VM uptime: ${label(a.liveVmWorkloadDuringPatching)}"]`,
    );
  }
  lines.push('  end');
  lines.push('  Channel --> Drain');
  if (a.liveMigrationRequired && a.topologyMode !== 'sno') {
    lines.push('  Drain --> LM');
    lines.push('  LM --> Verify');
  } else {
    lines.push('  Drain --> Verify');
  }
  lines.push('  Verify --> Close');
  if (a.liveVmWorkloadDuringPatching !== 'tbd') {
    lines.push('  Constraint -.-> Drain');
  }
  if (a.patchCadenceNotes.trim()) {
    lines.push(`  Cadence["${label(a.patchCadenceNotes.trim())}"]`);
    lines.push('  Cadence -.-> Channel');
  }
  return lines.join('\n');
}

/**
 * Mermaid flowchart for MTV migration path when in scope.
 */
export function renderMtvMermaid(plan: Plan): string {
  const a = plan.answers;
  const lines: string[] = [];
  lines.push('flowchart LR');
  lines.push(`  subgraph mtv ["MTV migration — ${label(plan.name)}"]`);
  lines.push(`    Src["Source ${label(a.mtvSourcePlatform)}"]`);
  lines.push('    MTV["Migration Toolkit for Virtualization"]');
  lines.push('    Tgt["OpenShift Virtualization"]');
  lines.push('  end');
  lines.push('  Src --> MTV');
  lines.push('  MTV --> Tgt');
  if (a.mtvSourceConnectivity.trim()) {
    lines.push(`  Conn["${label(a.mtvSourceConnectivity.trim())}"]`);
    lines.push('  Conn -.-> Src');
  }
  return lines.join('\n');
}

/**
 * Mermaid flowchart for backup & restore when backup is in scope.
 */
export function renderBackupMermaid(plan: Plan): string {
  const a = plan.answers;
  const lines: string[] = [];
  lines.push('flowchart TB');
  lines.push(`  subgraph bak ["Backup & restore — ${label(plan.name)}"]`);
  lines.push(`    Strat["Strategy ${label(a.vmBackupStrategy)}"]`);
  if (a.backupObjectStore.trim()) {
    lines.push(`    Obj["Object store ${label(a.backupObjectStore.trim())}"]`);
  } else {
    lines.push('    Obj["Object store / target TBD"]');
  }
  lines.push('    Restore["Restore test"]');
  lines.push('    VMs["VM workloads"]');
  lines.push('  end');
  lines.push('  VMs --> Strat');
  lines.push('  Strat --> Obj');
  lines.push('  Obj --> Restore');
  if (a.vmBackupTargetNotes.trim()) {
    lines.push(`  Notes["${label(a.vmBackupTargetNotes.trim())}"]`);
    lines.push('  Notes -.-> Strat');
  }
  return lines.join('\n');
}

const NIC_ROLE_NODE: Record<string, { id: string; title: string }> = {
  machine: { id: 'RoleMachine', title: 'Machine / OVN' },
  storage: { id: 'RoleStorage', title: 'Storage' },
  'live-migration': { id: 'RoleLM', title: 'Live migration' },
  'ovs-vm': { id: 'RoleOvs', title: 'OVS / VM' },
  multus: { id: 'RoleMultus', title: 'Multus' },
  sriov: { id: 'RoleSriov', title: 'SR-IOV VFs' },
  passthrough: { id: 'RolePassthrough', title: 'NIC passthrough' },
  unused: { id: 'RoleUnused', title: 'Unused / spare' },
};

/** CIDR / VLAN / VIP annotation for a NIC construct role. */
function nicRoleAddressing(role: string, a: PlanAnswers): string[] {
  const bits: string[] = [];
  switch (role) {
    case 'machine': {
      bits.push(cidrOrTbd(a.machineNetworkCidr));
      const vips = vipAccessLabels(a);
      bits.push(vips.api);
      if (vips.apps) bits.push(vips.apps);
      break;
    }
    case 'storage': {
      if (a.storageNetworkPlanned) {
        bits.push(cidrOrTbd(a.storageNetworkCidr));
        if (a.storageNetworkBond.trim()) {
          bits.push(a.storageNetworkBond.trim());
        }
        if (a.storageNetworkVlan.trim()) {
          bits.push(`VLAN ${a.storageNetworkVlan.trim()}`);
        }
      } else {
        bits.push('CIDR not planned');
      }
      break;
    }
    case 'live-migration': {
      if (a.dedicatedLiveMigrationNetwork) {
        bits.push(cidrOrTbd(a.liveMigrationNetworkCidr));
        if (a.liveMigrationNetworkBond.trim()) {
          bits.push(a.liveMigrationNetworkBond.trim());
        }
        if (a.liveMigrationNetworkVlan.trim()) {
          bits.push(`VLAN ${a.liveMigrationNetworkVlan.trim()}`);
        }
      } else {
        bits.push('shared with machine net');
      }
      break;
    }
    case 'multus': {
      if (a.multusSecondaryNetworks) {
        if (a.secondaryNetworkVlans.trim()) {
          bits.push(`VLANs ${a.secondaryNetworkVlans.trim()}`);
        }
        bits.push(`IPAM ${a.secondaryNetworkIpam}`);
      } else {
        bits.push('secondary nets TBD');
      }
      break;
    }
    case 'ovs-vm': {
      bits.push(`guest ${a.vmExternalNetworkModel}`);
      if (a.multusSecondaryNetworks && a.secondaryNetworkVlans.trim()) {
        bits.push(`VLANs ${a.secondaryNetworkVlans.trim()}`);
      }
      break;
    }
    case 'sriov':
      bits.push('VF L2 / guest IPAM');
      break;
    case 'passthrough':
      bits.push('hostdev — no host IP');
      break;
    case 'unused':
      bits.push('no address');
      break;
    default:
      break;
  }
  return bits;
}

/**
 * Per-node NIC inventory → bond / construct mapping for stakeholder agreement.
 * Construct nodes include CIDR / VLAN / VIP addressing from the plan.
 */
export function renderNicMappingMermaid(plan: Plan): string {
  const a = plan.answers;
  const nics = a.nodeNics ?? [];
  const lines: string[] = [];
  lines.push('flowchart LR');
  lines.push(`  subgraph sku ["Per-node NIC map — ${label(plan.name)}"]`);

  if (a.baseboardModel.trim()) {
    lines.push(`    Board["Baseboard ${label(a.baseboardModel.trim())}"]`);
  } else {
    lines.push('    Board["Baseboard TBD"]');
  }

  if (!nics.length) {
    lines.push('    Empty["Add NIC classes on Networking"]');
    lines.push('    Board -.-> Empty');
    lines.push('  end');
    return lines.join('\n');
  }

  lines.push('    subgraph nics ["NIC classes"]');
  nics.forEach((n, i) => {
    const vendor = n.vendor.trim() || 'NIC';
    const place = n.placement === 'baseboard' ? 'LOM' : 'PCIe';
    const kind = n.kind === 'ethernet' ? '' : ` ${n.kind}`;
    lines.push(
      `      Nic${i}["${label(`${n.count}x${n.speedGbps}G ${vendor} (${place}${kind})`)}"]`,
    );
  });
  lines.push('    end');
  lines.push('    Board --- nics');

  const bondNames = [
    ...new Set(
      nics
        .filter((n) => !(n.roles.length === 1 && n.roles[0] === 'unused'))
        .map((n) => n.bondGroup.trim())
        .filter(Boolean),
    ),
  ];
  if (bondNames.length) {
    lines.push('    subgraph bonds ["Bond groups"]');
    bondNames.forEach((b, i) => {
      lines.push(`      Bond${i}["${label(b)}"]`);
    });
    lines.push('    end');
  }

  const usedRoles = new Set(nics.flatMap((n) => n.roles));
  lines.push('    subgraph constructs ["Network constructs + addressing"]');
  for (const role of usedRoles) {
    const meta = NIC_ROLE_NODE[role];
    if (!meta) continue;
    const addr = nicRoleAddressing(role, a);
    const title = addr.length
      ? `${meta.title} · ${addr.join(' · ')}`
      : meta.title;
    lines.push(`      ${meta.id}["${label(title)}"]`);
  }
  lines.push('    end');

  nics.forEach((n, i) => {
    const bond = n.bondGroup.trim();
    const spare = n.roles.length === 1 && n.roles[0] === 'unused';
    if (bond && !spare) {
      const bi = bondNames.indexOf(bond);
      if (bi >= 0) lines.push(`    Nic${i} --> Bond${bi}`);
    }
    for (const role of n.roles) {
      const meta = NIC_ROLE_NODE[role];
      if (!meta) continue;
      if (bond && !spare && bondNames.includes(bond)) {
        const bi = bondNames.indexOf(bond);
        lines.push(`    Bond${bi} --> ${meta.id}`);
      } else {
        lines.push(`    Nic${i} --> ${meta.id}`);
      }
    }
  });

  lines.push('  end');
  return lines.join('\n');
}

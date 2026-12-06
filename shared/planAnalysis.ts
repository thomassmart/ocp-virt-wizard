import type { Plan, PlanAnswers } from './planSchema.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';
import { isExternalCsiStyleStorage } from './storageProvider.ts';
import { enrichIssueNavigation } from './issueNavigation.ts';
import { nodeCounts } from './capacity.ts';
import { safePullSecretSourceNote } from './pullSecret.ts';
import {
  calculateNetworkPlan,
  cidrsOverlap,
  OVN_RESERVED_NETWORKS,
  parseCidr,
  type ParsedCidr,
} from './networkCalculator.ts';

export type PlanIssueSeverity = 'warning' | 'error';

export interface PlanIssue {
  /** Stable id for tests / dedupe */
  id: string;
  severity: PlanIssueSeverity;
  message: string;
  /** Wizard step to open when fixing this issue. */
  sectionId?: string;
  /** Optional answer field to focus within the step. */
  fieldId?: keyof PlanAnswers;
}

/** Analyzer sizing thresholds (GiB / physical cores). OpenShift product minima vs planner recommendations are spelled out in issue messages. */
export const PLANNING_MINIMUMS = {
  sno: { cores: 8, ramGiB: 16, virtRamGiB: 32 },
  controlPlane: { cores: 4, ramGiB: 16 },
  virtWorker: { cores: 4, ramGiB: 32 },
  odfNode: { cores: 16, ramGiB: 64 },
  osDiskGiB: 120,
  odfMinNodes: 3,
} as const;

function physicalCoresPerNode(a: PlanAnswers): number {
  const sockets = Math.max(1, a.socketsPerNode || 1);
  const cores = Math.max(1, a.coresPerSocket || 1);
  return sockets * cores;
}

function schedulableRamGiB(a: PlanAnswers): number {
  if (a.topologyMode === 'standard' || a.topologyMode === 'hcp') return a.ramPerWorkerGiB;
  return a.ramPerNodeGiB || a.ramPerControlPlaneGiB || 0;
}

function controlPlaneRamGiB(a: PlanAnswers): number {
  if (a.topologyMode === 'standard') return a.ramPerControlPlaneGiB;
  return a.ramPerNodeGiB || a.ramPerControlPlaneGiB || 0;
}

function ipInCidr(ip: string, cidr: ParsedCidr): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return false;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return false;
  const n =
    ((octets[0]! << 24) >>> 0) + (octets[1]! << 16) + (octets[2]! << 8) + octets[3]!;
  return n >= cidr.network && n <= cidr.broadcast;
}

type NamedCidr = { name: string; cidr: string };

function collectNamedCidrs(a: PlanAnswers): NamedCidr[] {
  const list: NamedCidr[] = [
    { name: 'machine network', cidr: a.machineNetworkCidr },
    { name: 'cluster (pod) network', cidr: a.clusterNetworkCidr },
    { name: 'service network', cidr: a.serviceNetworkCidr },
  ];
  if (
    a.storageNetworkPlanned &&
    a.storageProvider !== 'lvm' &&
    a.storageNetworkCidr.trim()
  ) {
    list.push({ name: 'storage network', cidr: a.storageNetworkCidr });
  }
  if (
    a.liveMigrationRequired &&
    a.dedicatedLiveMigrationNetwork &&
    a.topologyMode !== 'sno' &&
    a.liveMigrationNetworkCidr.trim()
  ) {
    list.push({ name: 'live migration network', cidr: a.liveMigrationNetworkCidr });
  }
  return list;
}

function analyzeNetworkConflicts(a: PlanAnswers, issues: PlanIssue[]): void {
  const named = collectNamedCidrs(a);

  for (const entry of named) {
    if (!entry.cidr.trim()) continue;
    if (!parseCidr(entry.cidr)) {
      issues.push({
        id: `cidr-invalid-${entry.name}`,
        severity: 'error',
        message: `Invalid ${entry.name} CIDR “${entry.cidr.trim()}”.`,
      });
    }
  }

  const parsed = named
    .map((n) => ({ ...n, parsed: parseCidr(n.cidr) }))
    .filter((n): n is NamedCidr & { parsed: ParsedCidr } => n.parsed !== null);

  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      const aNet = parsed[i]!;
      const bNet = parsed[j]!;
      if (cidrsOverlap(aNet.cidr, bNet.cidr)) {
        issues.push({
          id: `cidr-overlap-${aNet.name}-${bNet.name}`,
          severity: 'error',
          message: `${aNet.name} (${aNet.cidr.trim()}) overlaps ${bNet.name} (${bNet.cidr.trim()}).`,
        });
      }
    }
  }

  for (const reserved of OVN_RESERVED_NETWORKS) {
    for (const entry of parsed) {
      if (cidrsOverlap(entry.cidr, reserved.cidr)) {
        issues.push({
          id: `cidr-ovn-${entry.name}-${reserved.name}`,
          severity: 'error',
          message: `${entry.name} (${entry.cidr.trim()}) overlaps OVN-Kubernetes reserved ${reserved.name} (${reserved.cidr}).`,
        });
      }
    }
  }

  const calc = calculateNetworkPlan({
    clusterNetworkCidr: a.clusterNetworkCidr,
    serviceNetworkCidr: a.serviceNetworkCidr,
    machineNetworkCidr: a.machineNetworkCidr,
  });
  if (!calc.ok) {
    issues.push({
      id: 'cidr-calc-error',
      severity: 'error',
      message: calc.error,
    });
  }

  if (a.topologyMode !== 'sno') {
    const machine = parseCidr(a.machineNetworkCidr);
    // keepalived / MetalLB VIPs must live on the machine network. An external LB
    // frontend may sit elsewhere (DMZ) and uses one IP for API and apps.
    const vipsMustBeInMachine =
      a.vipMechanism === 'keepalived' || a.vipMechanism === 'metallb';
    if (machine && vipsMustBeInMachine) {
      if (a.apiVip.trim() && !ipInCidr(a.apiVip, machine)) {
        issues.push({
          id: 'vip-api-outside-machine',
          severity: 'error',
          message: `API address ${a.apiVip.trim()} is outside the machine network ${machine.cidr}.`,
        });
      }
      if (a.ingressVip.trim() && !ipInCidr(a.ingressVip, machine)) {
        issues.push({
          id: 'vip-ingress-outside-machine',
          severity: 'error',
          message: `Ingress / apps address ${a.ingressVip.trim()} is outside the machine network ${machine.cidr}.`,
        });
      }
    }
    // MetalLB uses two distinct VIP IPs; keepalived (default) and external LB share one
    // address with API :6443 and apps/console :443.
    const needsDistinctVips = a.vipMechanism === 'metallb';
    if (
      needsDistinctVips &&
      a.apiVip.trim() &&
      a.ingressVip.trim() &&
      a.apiVip.trim() === a.ingressVip.trim()
    ) {
      issues.push({
        id: 'vip-api-equals-ingress',
        severity: 'error',
        message: 'API address and Ingress / apps address must be different.',
      });
    }
  }
}

function analyzeHardwareMinimums(a: PlanAnswers, issues: PlanIssue[]): void {
  const cores = physicalCoresPerNode(a);
  const counts = nodeCounts(a);
  const odf = a.storageProvider === 'odf';
  const mins = PLANNING_MINIMUMS;

  if (a.localDiskPerNodeGiB < mins.osDiskGiB) {
    issues.push({
      id: 'disk-os-too-small',
      severity: 'warning',
      message: `OS/boot disk is ${a.localDiskPerNodeGiB} GiB; OpenShift installer minimum is ≥ ${mins.osDiskGiB} GiB.`,
    });
  }

  if (a.topologyMode === 'sno') {
    const ram = schedulableRamGiB(a);
    if (cores < mins.sno.cores) {
      issues.push({
        id: 'sno-cpu-low',
        severity: 'warning',
        message: `SNO has ${cores} physical cores/node; minimum is ${mins.sno.cores} cores.`,
      });
    }
    if (ram < mins.sno.ramGiB) {
      issues.push({
        id: 'sno-ram-low',
        severity: 'warning',
        message: `SNO has ${ram} GiB RAM; OpenShift minimum is ${mins.sno.ramGiB} GiB.`,
      });
    } else if (ram < mins.sno.virtRamGiB) {
      issues.push({
        id: 'sno-virt-ram-low',
        severity: 'warning',
        message: `SNO has ${ram} GiB RAM; OpenShift Virtualization POCs typically need ≥ ${mins.sno.virtRamGiB} GiB.`,
      });
    }
    if (odf) {
      issues.push({
        id: 'sno-odf',
        severity: 'warning',
        message:
          'ODF on SNO is not a supported HA storage design for virt POCs — prefer LVMS on SNO or ODF on ≥3 nodes.',
      });
    }
  } else if (a.topologyMode === 'compact') {
    const ram = schedulableRamGiB(a);
    const needCores = odf ? mins.odfNode.cores : mins.virtWorker.cores;
    const needRam = odf ? mins.odfNode.ramGiB : mins.virtWorker.ramGiB;
    if (cores < needCores) {
      issues.push({
        id: 'compact-cpu-low',
        severity: 'warning',
        message: `Compact nodes have ${cores} physical cores; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${needCores} cores/node.`,
      });
    }
    if (ram < needRam) {
      issues.push({
        id: 'compact-ram-low',
        severity: 'warning',
        message: `Compact nodes have ${ram} GiB RAM; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${needRam} GiB/node.`,
      });
    }
  } else if (a.topologyMode === 'hcp') {
    const wRam = schedulableRamGiB(a);
    const workerNeedCores = odf ? mins.odfNode.cores : mins.virtWorker.cores;
    const workerNeedRam = odf ? mins.odfNode.ramGiB : mins.virtWorker.ramGiB;
    if (cores < workerNeedCores) {
      issues.push({
        id: 'worker-cpu-low',
        severity: 'warning',
        message: `Workers have ${cores} physical cores/node; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${workerNeedCores} cores.`,
      });
    }
    if (wRam < workerNeedRam) {
      issues.push({
        id: 'worker-ram-low',
        severity: 'warning',
        message: `Worker RAM is ${wRam} GiB; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${workerNeedRam} GiB/worker.`,
      });
    }
  } else {
    // standard
    const cpRam = controlPlaneRamGiB(a);
    const wRam = schedulableRamGiB(a);
    if (cores < mins.controlPlane.cores) {
      issues.push({
        id: 'cp-cpu-low',
        severity: 'warning',
        message: `Nodes have ${cores} physical cores; control plane minimum is ${mins.controlPlane.cores} cores.`,
      });
    }
    if (cpRam < mins.controlPlane.ramGiB) {
      issues.push({
        id: 'cp-ram-low',
        severity: 'warning',
        message: `Control plane RAM is ${cpRam} GiB; minimum is ${mins.controlPlane.ramGiB} GiB.`,
      });
    }
    const workerNeedCores = odf ? mins.odfNode.cores : mins.virtWorker.cores;
    const workerNeedRam = odf ? mins.odfNode.ramGiB : mins.virtWorker.ramGiB;
    if (cores < workerNeedCores) {
      issues.push({
        id: 'worker-cpu-low',
        severity: 'warning',
        message: `Workers have ${cores} physical cores/node; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${workerNeedCores} cores.`,
      });
    }
    if (wRam < workerNeedRam) {
      issues.push({
        id: 'worker-ram-low',
        severity: 'warning',
        message: `Worker RAM is ${wRam} GiB; ${odf ? 'ODF recommended node size is' : 'this planner recommends'} ≥ ${workerNeedRam} GiB/worker.`,
      });
    }
  }

  if (odf && counts.totalNodes < mins.odfMinNodes) {
    issues.push({
      id: 'odf-node-count',
      severity: 'warning',
      message: `ODF is selected with ${counts.totalNodes} node(s); internal-mode ODF typically needs ≥ ${mins.odfMinNodes} nodes.`,
    });
  }

  if (odf && (!a.additionalDisks || a.additionalDisks.length === 0)) {
    issues.push({
      id: 'odf-no-extra-disks',
      severity: 'warning',
      message:
        'ODF is selected but no additional disks are listed — OSDs need dedicated raw disks beyond the OS/boot disk.',
    });
  }
}

function analyzeDesignPatterns(a: PlanAnswers, issues: PlanIssue[]): void {
  if (!a.customerName.trim()) {
    issues.push({
      id: 'customer-empty',
      severity: 'warning',
      message: 'Customer name is empty.',
    });
  }
  if (a.platform !== 'baremetal') {
    issues.push({
      id: 'platform-not-bm',
      severity: 'warning',
      message: 'Only bare metal is supported in this release; change platform to bare metal.',
    });
  }
  if (a.topologyMode === 'sno' && a.liveMigrationRequired) {
    issues.push({
      id: 'sno-live-migration',
      severity: 'warning',
      message: 'Live migration is not available on a single-node cluster.',
    });
  }
  if (a.cpuArch === 'arm64' && a.liveMigrationRequired) {
    issues.push({
      id: 'arm64-live-migration',
      severity: 'warning',
      message:
        'Live migration is not supported on ARM64 OpenShift Virtualization clusters (hotplug is also unsupported). Use x86_64 or s390x, or turn live migration off.',
    });
  }
  if (a.cpuArch === 's390x' && a.secondaryNetworkType === 'sriov') {
    issues.push({
      id: 's390x-sriov',
      severity: 'warning',
      message:
        'SR-IOV is not available on s390x OpenShift Virtualization — pick a different secondary network type or x86_64/ARM64 hosts.',
    });
  }
  if (
    a.liveMigrationRequired &&
    (a.topologyMode === 'standard' || a.topologyMode === 'hcp') &&
    a.workerCount < 2
  ) {
    issues.push({
      id: 'lm-worker-count',
      severity: 'warning',
      message: 'Live migration typically needs multiple worker nodes (3 recommended).',
    });
  }
  if (a.liveMigrationRequired && !a.rwxAvailable) {
    issues.push({
      id: 'lm-no-rwx',
      severity: 'warning',
      message: 'Live migration requires RWX shared storage.',
    });
  }
  if (
    (a.storageProvider === 'odf' || isExternalCsiStyleStorage(a.storageProvider)) &&
    !a.storageNetworkPlanned
  ) {
    issues.push({
      id: 'storage-net-missing',
      severity: 'warning',
      message:
        'Plan a dedicated storage network for ODF / external CSI so storage traffic is isolated from cluster and VM networks.',
    });
  }
  if (
    a.storageNetworkPlanned &&
    (a.storageProvider === 'odf' ||
      isExternalCsiStyleStorage(a.storageProvider) ||
      a.storageProvider === 'other') &&
    !a.storageNetworkCidr.trim()
  ) {
    issues.push({
      id: 'storage-cidr-empty',
      severity: 'warning',
      message: 'Storage network is planned but CIDR is not set.',
    });
  }
  if (a.storageNetworkPlanned && !a.storageNetworkBond.trim()) {
    issues.push({
      id: 'storage-bond-empty',
      severity: 'warning',
      message:
        'Storage network is planned but no bond is selected — pick a bond from the NIC inventory (or clear storage-network planning).',
    });
  }
  if ((a.topologyMode === 'standard' || a.topologyMode === 'compact') && a.controlPlaneCount < 3) {
    issues.push({
      id: 'ha-cp-count',
      severity: 'warning',
      message: 'HA topologies should use 3 control plane nodes.',
    });
  }
  if (a.liveMigrationRequired && !a.dedicatedLiveMigrationNetwork) {
    issues.push({
      id: 'lm-net-recommended',
      severity: 'warning',
      message: 'Consider a dedicated live migration network for production-like POCs.',
    });
  }
  if (
    a.dedicatedLiveMigrationNetwork &&
    a.topologyMode !== 'sno' &&
    !a.liveMigrationNetworkBond.trim()
  ) {
    issues.push({
      id: 'lm-bond-empty',
      severity: 'warning',
      message:
        'Dedicated live-migration network is planned but no bond is selected — pick a bond from the NIC inventory.',
    });
  }
  if (a.storageProvider === 'lvm' && a.liveMigrationRequired) {
    issues.push({
      id: 'lvm-lm',
      severity: 'warning',
      message:
        'LVMS is node-local (RWO) and cannot back live migration of shared VM disks across nodes — choose ODF or external CSI with RWX, or drop live migration.',
    });
  }
  if (a.storageProvider === 'lvm' && a.rwxAvailable) {
    issues.push({
      id: 'lvm-rwx',
      severity: 'warning',
      message:
        'RWX is marked available but LVMS does not provide ReadWriteMany — correct the storage provider or RWX answer.',
    });
  }
  if (a.vmDrStrategy === 'metro-dr' || a.vmDrStrategy === 'regional-dr') {
    issues.push({
      id: 'dr-multi-cluster',
      severity: 'warning',
      message:
        'Metro-DR / Regional-DR require a multi-cluster design (typically RHACM hub + two managed clusters) and are not demonstrable in a single-cluster POC unless a second site is available.',
    });
  }
  if (a.vmBackupStrategy === 'csi-snapshots' && !a.vmSnapshotsInScope) {
    issues.push({
      id: 'backup-snapshots-scope',
      severity: 'warning',
      message: 'CSI snapshot backup strategy is selected but VM snapshots are not marked in scope.',
    });
  }
  if (
    (a.vmDrStrategy === 'metro-dr' || a.vmDrStrategy === 'regional-dr') &&
    a.storageProvider === 'lvm'
  ) {
    issues.push({
      id: 'dr-lvm',
      severity: 'warning',
      message:
        'Metro/Regional DR typically needs shared/replicated storage beyond LVMS — confirm the storage design.',
    });
  }
  if (a.raidMode === 'raid' && (a.storageProvider === 'odf' || a.storageProvider === 'lvm')) {
    issues.push({
      id: 'raid-odf',
      severity: 'warning',
      message:
        'Hardware RAID is selected while ODF/LVMS need raw disks (JBOD / HBA passthrough).',
    });
  }
  if (!a.uefiBoot) {
    issues.push({
      id: 'uefi',
      severity: 'warning',
      message:
        'Hosts are not marked as UEFI boot — legacy BIOS often fails OpenShift bare-metal validations.',
    });
  }
  if (a.liveMigrationRequired && !a.cpuHomogeneous) {
    issues.push({
      id: 'cpu-hetero',
      severity: 'warning',
      message:
        'CPU models are not homogeneous — set a MigrationPolicy CPU baseline or normalize SKUs for live migration.',
    });
  }
  if (isExternalCsiStyleStorage(a.storageProvider) && a.liveMigrationRequired && !a.externalCsiRwx) {
    issues.push({
      id: 'csi-rwx',
      severity: 'warning',
      message: 'Live migration is required but external CSI RWX is not confirmed.',
    });
  }
  if (isExternalCsiStyleStorage(a.storageProvider) && a.vmSnapshotsInScope && !a.externalCsiSnapshot) {
    issues.push({
      id: 'csi-snap',
      severity: 'warning',
      message: 'VM snapshots are in scope but external CSI snapshot support is not confirmed.',
    });
  }
  if (a.disconnectedInstall && !a.olmCatalogMirrored) {
    issues.push({
      id: 'olm-mirror',
      severity: 'warning',
      message:
        'Disconnected install is planned but OLM catalogs are not marked as mirrored — operators will not install from the release payload alone.',
    });
  }
  if (a.disconnectedInstall && !a.mirrorRegistry.trim()) {
    issues.push({
      id: 'mirror-registry-missing',
      severity: 'warning',
      message:
        'Disconnected install is planned but no mirror registry URL is set — record the Artifactory/Harbor/Quay hostname before mirroring.',
    });
  }
  if (a.installMethod === 'ipi' && a.platform === 'baremetal' && !a.bmcReachable) {
    issues.push({
      id: 'ipi-bmc',
      severity: 'warning',
      message:
        'Bare-metal IPI is selected but BMC / Redfish is not marked reachable — the installer cannot provision hosts without out-of-band management.',
    });
  }
  if (
    a.installMethod === 'ipi' &&
    a.platform === 'baremetal' &&
    a.topologyMode !== 'sno' &&
    (!a.apiVip.trim() || !a.ingressVip.trim())
  ) {
    issues.push({
      id: 'ipi-vips',
      severity: 'warning',
      message:
        'Bare-metal IPI needs API and Ingress VIP addresses in Networking (install-config platform.baremetal apiVIPs / ingressVIPs).',
    });
  }
  if (a.installMethod === 'agent' && a.platform === 'baremetal') {
    const hosts = a.agentHosts ?? [];
    const counts = nodeCounts(a);
    if (hosts.length > 0 && hosts.length !== counts.totalNodes) {
      issues.push({
        id: 'agent-host-count',
        severity: 'warning',
        message: `Agent host inventory has ${hosts.length} host(s) but topology expects ${counts.totalNodes} — Prefill from topology or adjust roles.`,
      });
    }
    if (hosts.length > 0) {
      const masters = hosts.filter((h) => h.role === 'master').length;
      const workers = hosts.filter((h) => h.role === 'worker').length;
      if (masters !== counts.controlPlaneNodes || workers !== counts.workerNodes) {
        issues.push({
          id: 'agent-host-roles',
          severity: 'warning',
          message: `Agent host roles are ${masters} master / ${workers} worker but topology expects ${counts.controlPlaneNodes} control plane / ${counts.workerNodes} worker.`,
        });
      }
      const incomplete = hosts.some((h) => !h.hostname.trim() || !h.macAddress.trim());
      if (incomplete) {
        issues.push({
          id: 'agent-host-incomplete',
          severity: 'warning',
          message:
            'Agent host inventory has rows missing hostname or MAC — agent-config.yaml will use REPLACE_WITH placeholders.',
        });
      }
    }
    const hasHostIp = hosts.some((h) => h.ipv4Address.trim());
    if (!a.rendezvousIp.trim() && !hasHostIp) {
      issues.push({
        id: 'agent-rendezvous',
        severity: 'warning',
        message:
          'Agent-based install needs a rendezvous IP (or at least one host IPv4) before generating the agent ISO.',
      });
    }
    if (
      a.topologyMode !== 'sno' &&
      a.vipMechanism !== 'external-lb' &&
      (!a.apiVip.trim() || !a.ingressVip.trim())
    ) {
      issues.push({
        id: 'agent-vips',
        severity: 'warning',
        message:
          'Agent-based install with keepalived-style VIPs needs API and Ingress addresses in Networking for install-config.',
      });
    }
  }
  if (a.identityProvider === 'none-yet' && a.platform === 'baremetal') {
    issues.push({
      id: 'idp-none-yet',
      severity: 'warning',
      message:
        'No identity provider decided — the cluster will rely on kubeadmin until an IdP is configured.',
    });
  }
  if (
    (a.identityProvider === 'ldap' || a.identityProvider === 'oidc') &&
    !a.idpEndpointOrIssuer.trim()
  ) {
    issues.push({
      id: 'idp-endpoint-empty',
      severity: 'warning',
      message: `LDAP/OIDC selected but IdP endpoint / issuer URL is empty.`,
    });
  }
  if (
    a.identityProvider === 'ldap' &&
    a.groupBindingMethod === 'ldap-group-sync' &&
    !a.idpGroupClaimOrAttribute.trim()
  ) {
    issues.push({
      id: 'idp-ldap-sync-attr',
      severity: 'warning',
      message:
        'LDAP group sync is selected but the groups attribute is empty — set it under Advanced (often memberOf) so the LDAPSyncConfig stub matches the directory.',
    });
  }
  if (
    a.networkMicroSegmentationInScope &&
    a.microSegmentationApproach === 'multi-network-isolation' &&
    !a.multusSecondaryNetworks
  ) {
    issues.push({
      id: 'microseg-multus',
      severity: 'warning',
      message:
        'Micro-segmentation via Multus multi-network isolation is selected, but Multus secondary networks are not planned — enable Multus or choose NetworkPolicy/ANP.',
    });
  }
  if (
    a.networkMicroSegmentationInScope &&
    a.microSegmentationIncumbentParity === 'nsx-t'
  ) {
    issues.push({
      id: 'microseg-nsx-parity',
      severity: 'warning',
      message:
        'NSX-T parity framing is selected — this POC remains OVN-centric (NetworkPolicy/ANP); do not treat full NSX-T DFW feature parity as the success bar.',
    });
  }
  if (
    (a.upgradeValidationInScope || a.errataManagementInScope) &&
    a.liveVmWorkloadDuringPatching === 'required' &&
    (!a.liveMigrationRequired || a.topologyMode === 'sno')
  ) {
    issues.push({
      id: 'lifecycle-live-vm',
      severity: 'warning',
      message:
        'Live VM workload during patching is required, but live migration is not available (SNO or live migration off) — nodes cannot drain without VM downtime.',
    });
  }
  // BMC / NTP / fencing / UWM-off are Advanced-assumed defaults — do not flood save/Review.
  if (!a.nicBondingPlanned && a.nicsPerNode < 2) {
    issues.push({
      id: 'single-nic-risk',
      severity: 'warning',
      message:
        'Architecture guide recommends bonded NICs — a single NIC per node lacks resiliency for virt workloads.',
    });
  }
  const nodeNics = a.nodeNics ?? [];
  const nicRoles = new Set(nodeNics.flatMap((n) => n.roles));
  if (a.platform === 'baremetal' && a.nicBondingPlanned && nodeNics.length === 0) {
    issues.push({
      id: 'nic-inventory-empty',
      severity: 'warning',
      message:
        'NIC bonding is planned but the Networking NIC inventory is empty — add NIC classes (count × speed × vendor) and map them to constructs.',
    });
  }
  if (
    a.storageNetworkPlanned &&
    a.storageProvider !== 'lvm' &&
    nodeNics.length > 0 &&
    !nicRoles.has('storage')
  ) {
    issues.push({
      id: 'nic-storage-role',
      severity: 'warning',
      message:
        'A dedicated storage network is planned but no NIC class has the storage role — assign storage NICs in the inventory.',
    });
  }
  if (
    a.dedicatedLiveMigrationNetwork &&
    a.topologyMode !== 'sno' &&
    nodeNics.length > 0 &&
    !nicRoles.has('live-migration')
  ) {
    issues.push({
      id: 'nic-lm-role',
      severity: 'warning',
      message:
        'A dedicated live-migration network is planned but no NIC class has the live-migration role.',
    });
  }
  if (nicRoles.has('sriov') && !nodeNics.some((n) => n.kind === 'sriov-pf')) {
    issues.push({
      id: 'nic-sriov-kind',
      severity: 'warning',
      message:
        'SR-IOV role is assigned but no NIC class is kind SR-IOV PF — mark the physical function row as sriov-pf.',
    });
  }
  if (nicRoles.has('passthrough') && !nodeNics.some((n) => n.kind === 'passthrough')) {
    issues.push({
      id: 'nic-passthrough-kind',
      severity: 'warning',
      message:
        'Passthrough role is assigned but no NIC class is kind passthrough — mark hostdev NICs accordingly.',
    });
  }
  if (
    a.trafficIsolationProfile === 'recommended' &&
    nodeNics.length > 0 &&
    a.nicsPerNode < 2
  ) {
    issues.push({
      id: 'nic-isolation-ports',
      severity: 'warning',
      message:
        'Recommended traffic isolation usually needs multiple NICs/bonds — inventory shows fewer than 2 ports per node.',
    });
  }
  if (
    a.defaultVmNetworkModel === 'pod' &&
    a.expectedVmCount > 5 &&
    a.topologyMode !== 'sno'
  ) {
    issues.push({
      id: 'pod-network-production',
      severity: 'warning',
      message:
        'Default VM network is pod/SDN only — architecture guide recommends OVS/Multus for production-like external VM traffic.',
    });
  }
  if (
    a.multusSecondaryNetworks &&
    a.secondaryNetworkType === 'bridge' &&
    a.networkMicroSegmentationInScope
  ) {
    issues.push({
      id: 'bridge-microseg',
      severity: 'warning',
      message:
        'Linux bridge secondary networks do not support MultiNetworkPolicy — use OVS for micro-segmentation on external VM NICs.',
    });
  }
  if (
    a.storageProvider === 'external-csi' &&
    a.thirdPartyStorageVendor !== 'tbd'
  ) {
    issues.push({
      id: 'third-party-unsupported',
      severity: 'warning',
      message:
        'Third-party SDS vendor selected — this tool exports generic external-CSI stubs only; capture vendor requirements in Storage notes.',
    });
  }
  if (a.localDiskPerNodeGiB < a.rhcosDiskMinGiB) {
    issues.push({
      id: 'rhcos-disk-floor',
      severity: 'warning',
      message: `RHCOS boot disk (${a.localDiskPerNodeGiB} GiB) is below the planned minimum (${a.rhcosDiskMinGiB} GiB).`,
    });
  }
  if (a.topologyMode !== 'hcp' && a.rhcosDiskIoProfile === 'read-intensive') {
    issues.push({
      id: 'etcd-boot-disk-read-intensive',
      severity: 'warning',
      message:
        'Control-plane nodes run etcd on the RHCOS boot disk — read-intensive media often has weaker write/fsync latency. Prefer mixed or write-intensive enterprise NVMe/SSD (or a dedicated etcd disk) for masters.',
    });
  }
  if (a.vmSnapshotsInScope && !a.csiSnapshotClassPlanned) {
    issues.push({
      id: 'snapshot-class-missing',
      severity: 'warning',
      message: 'VM snapshots are in scope but VolumeSnapshotClass is not marked as planned.',
    });
  }
}

/**
 * Analyze a plan for CIDR conflicts, hardware floors, and design anti-patterns.
 * Pure — safe to call on every save and on Review/LLD.
 */
export function analyzePlan(plan: Plan): PlanIssue[] {
  const a = plan.answers;
  const issues: PlanIssue[] = [];
  analyzeNetworkConflicts(a, issues);
  analyzeHardwareMinimums(a, issues);
  analyzeDesignPatterns(a, issues);

  // Deduplicate by id (network summary can overlap pairwise messages)
  const seen = new Set<string>();
  return issues
    .filter((issue) => {
      if (seen.has(issue.id)) return false;
      seen.add(issue.id);
      return true;
    })
    .map(enrichIssueNavigation);
}

export function analyzePlanMessages(plan: Plan): string[] {
  return analyzePlan(plan).map((i) => i.message);
}

/**
 * Affirmative planning choices (inverse of common anti-patterns).
 * Only includes items that currently look sound for this plan.
 */
export function collectGoodDecisions(plan: Plan): string[] {
  const a = plan.answers;
  const issues = analyzePlan(plan);
  const issueIds = new Set(issues.map((i) => i.id));
  const good: string[] = [];
  const counts = nodeCounts(a);
  const cores = physicalCoresPerNode(a);
  const mins = PLANNING_MINIMUMS;

  if (a.platform === 'baremetal') {
    good.push('Target platform is bare metal (supported scope for this planner).');
  }
  if (a.customerName.trim()) {
    good.push(`Customer named: ${a.customerName.trim()}.`);
  }
  if (a.topologyMode === 'standard' && a.controlPlaneCount >= 3 && a.workerCount >= 2) {
    good.push(
      `HA topology with ${a.controlPlaneCount} control plane + ${a.workerCount} workers.`,
    );
  }
  if (a.topologyMode === 'hcp' && a.workerCount >= 2) {
    good.push(
      `Hosted Control Plane with ${a.workerCount} worker nodes (control plane hosted externally).`,
    );
  }
  if (a.topologyMode === 'compact' && counts.totalNodes >= 3) {
    good.push(`Compact cluster with ${counts.totalNodes} schedulable nodes (HA-capable).`);
  }
  if (a.topologyMode === 'sno') {
    good.push('Single-node (SNO) topology selected for a focused edge/lab POC.');
  }

  if (a.liveMigrationRequired && a.topologyMode !== 'sno' && a.rwxAvailable) {
    good.push('Live migration is in scope with RWX storage confirmed.');
  }
  if (
    a.liveMigrationRequired &&
    a.dedicatedLiveMigrationNetwork &&
    a.topologyMode !== 'sno' &&
    a.liveMigrationNetworkCidr.trim()
  ) {
    good.push(
      `Dedicated live migration network planned (${a.liveMigrationNetworkCidr.trim()}).`,
    );
  }
  if (
    (a.storageProvider === 'odf' || isExternalCsiStyleStorage(a.storageProvider)) &&
    a.storageNetworkPlanned &&
    a.storageNetworkCidr.trim() &&
    !issueIds.has('cidr-overlap-storage network-machine network') &&
    ![...issueIds].some((id) => id.startsWith('cidr-overlap-storage'))
  ) {
    good.push(
      `Dedicated storage network planned (${a.storageNetworkCidr.trim()}) for ${a.storageProvider}.`,
    );
  }
  if (a.storageProvider === 'odf' && counts.totalNodes >= mins.odfMinNodes) {
    good.push(`ODF selected on ${counts.totalNodes} nodes (≥ ${mins.odfMinNodes} recommended).`);
  }
  if (a.storageProvider === 'odf' && a.additionalDisks.length > 0) {
    good.push(
      `Additional disks listed for ODF (${a.additionalDisks.length} disk(s) beyond OS/boot).`,
    );
  }
  if (a.storageProvider === 'lvm' && a.topologyMode === 'sno' && !a.liveMigrationRequired) {
    good.push('LVMS on SNO without live migration — a common fit for single-node labs.');
  }
  if (a.volumeModePreference === 'block') {
    good.push('Block volumeMode preferred for VM disks.');
  }

  if (a.uefiBoot) {
    good.push('UEFI boot is planned for hosts.');
  }
  if (a.bmcReachable && a.platform === 'baremetal') {
    good.push('BMC / Redfish reachability confirmed for hosts.');
  }
  if (a.raidMode === 'jbod' || a.raidMode === 'hba-passthrough') {
    good.push(`Disk controllers in ${a.raidMode} mode (suitable for ODF/local discovery).`);
  }
  if (a.cpuHomogeneous && a.liveMigrationRequired) {
    good.push('CPU model homogeneity confirmed for live migration.');
  }

  if (a.topologyMode === 'sno') {
    const ram = schedulableRamGiB(a);
    if (cores >= mins.sno.cores && ram >= mins.sno.virtRamGiB) {
      good.push(
        `SNO sizing meets virt recommended size (≥ ${mins.sno.cores} cores, ≥ ${mins.sno.virtRamGiB} GiB).`,
      );
    }
  } else if (a.storageProvider === 'odf') {
    const ram = schedulableRamGiB(a);
    if (cores >= mins.odfNode.cores && ram >= mins.odfNode.ramGiB) {
      good.push(
        `Node sizing meets ODF recommended node size (≥ ${mins.odfNode.cores} cores, ≥ ${mins.odfNode.ramGiB} GiB).`,
      );
    }
  } else {
    const ram = schedulableRamGiB(a);
    if (cores >= mins.virtWorker.cores && ram >= mins.virtWorker.ramGiB) {
      good.push(
        `Worker sizing meets this planner’s virt recommendation (≥ ${mins.virtWorker.cores} cores, ≥ ${mins.virtWorker.ramGiB} GiB).`,
      );
    }
  }

  if (a.installMethod === 'assisted') {
    good.push('Install method is Assisted Installer (recommended connected on-prem path).');
  }
  if (a.installMethod === 'agent') {
    good.push(
      a.disconnectedInstall
        ? 'Install method is Agent-based (preferred air-gapped / disconnected on-prem path).'
        : 'Install method is Agent-based Installer (recommended on-prem path).',
    );
  }
  if (safePullSecretSourceNote(a)) {
    good.push('Pull secret source / ownership is documented.');
  }
  if (a.ntpSource.trim()) {
    good.push(`NTP source set (${a.ntpSource.trim()}).`);
  }
  if (a.userWorkloadMonitoring) {
    good.push('User Workload Monitoring is enabled for virt metrics.');
  }
  if (a.nodeFencingPlanned && a.topologyMode !== 'sno') {
    good.push('Node fencing / remediation is in scope for VM HA on bare metal.');
  }
  if (a.multusSecondaryNetworks) {
    good.push(
      `Multus secondary networks planned (~${a.secondaryNetworkCount}× ${a.secondaryNetworkType}).`,
    );
  }
  if (a.vmBackupStrategy !== 'not-in-scope') {
    good.push(`VM backup strategy selected: ${a.vmBackupStrategy}.`);
  }
  if (a.vmDrStrategy === 'not-in-scope' || a.vmDrStrategy === 'runbook-cold') {
    good.push(
      a.vmDrStrategy === 'runbook-cold'
        ? 'DR scoped as cold standby / restore runbook (fits single-cluster POC).'
        : 'Full Metro/Regional DR deferred — appropriate for a single-cluster POC.',
    );
  }
  if (
    !issueIds.has('cidr-calc-error') &&
    ![...issueIds].some((id) => id.startsWith('cidr-overlap') || id.startsWith('cidr-ovn'))
  ) {
    good.push('Core and optional networks have no detected CIDR overlaps.');
  }
  if (a.topologyMode !== 'sno' && a.apiVip.trim() && a.ingressVip.trim()) {
    if (apiIngressShareFrontdoorIp(a.vipMechanism)) {
      good.push(
        'API and apps share one front-door address — valid when API uses :6443 and apps/console use :443.',
      );
    } else if (
      !issueIds.has('vip-api-outside-machine') &&
      !issueIds.has('vip-ingress-outside-machine') &&
      !issueIds.has('vip-api-equals-ingress')
    ) {
      good.push('API and Ingress / apps addresses are distinct and inside the machine network.');
    }
  }
  if (a.vipMechanism === 'external-lb' && a.topologyMode !== 'sno') {
    good.push('API access planned via external load balancer on one frontend IP (TCP 6443 and 80/443).');
  } else if (a.vipMechanism === 'keepalived' && a.topologyMode !== 'sno') {
    good.push(
      'Built-in keepalived front door planned — one VIP on the machine network for API :6443 and apps/console :443.',
    );
  }

  if (a.identityProvider === 'htpasswd') {
    good.push('HTPasswd IdP selected — suitable for short lab POCs.');
  } else if (
    a.identityProvider !== 'none-yet' &&
    !issueIds.has('idp-endpoint-empty')
  ) {
    good.push(`Customer-facing IdP planned (${a.identityProvider}).`);
  }
  if (a.identityProvider === 'htpasswd' && (a.htpasswdGroups ?? []).some((g) => g.name.trim())) {
    good.push(
      `HTPasswd groups planned (${(a.htpasswdGroups ?? [])
        .filter((g) => g.name.trim())
        .map((g) => g.name.trim())
        .join(', ')}).`,
    );
  } else if (a.virtAdminGroup.trim() && a.virtUserGroup.trim()) {
    good.push(
      `Virt RBAC groups set (admins: ${a.virtAdminGroup.trim()}, users: ${a.virtUserGroup.trim()}).`,
    );
  }
  if (
    a.kubeadminPlan === 'remove-after-idp' &&
    a.identityProvider !== 'none-yet' &&
    a.identityProvider !== 'htpasswd'
  ) {
    good.push('kubeadmin will be removed after IdP and cluster-admins are verified.');
  }
  if (
    a.vmNamespaceStrategy === 'shared' &&
    a.vmNamespaceNames.trim() &&
    !issueIds.has('idp-none-yet')
  ) {
    good.push(`Shared VM project strategy (${a.vmNamespaceNames.trim()}).`);
  }

  return good;
}

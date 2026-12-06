import type { PlanAnswers } from './planSchema.ts';
import { findCpu } from './cpuCatalog.ts';

export interface CapacityBreakdown {
  totalNodes: number;
  controlPlaneNodes: number;
  workerNodes: number;
  /** Nodes that can run VM / app workloads */
  schedulableNodes: number;
  socketsPerNode: number;
  coresPerSocket: number;
  threadsPerCore: number;
  physicalCoresPerNode: number;
  vCpusPerNode: number;
  totalPhysicalCores: number;
  totalVCpus: number;
  ramPerNodeGiB: number;
  totalRamGiB: number;
  storageTiB: number;
  haSchedulableNodes: number;
  haPhysicalCores: number;
  haVCpus: number;
  haRamGiB: number;
  haStorageTiB: number | null;
  haSupported: boolean;
  haNote: string;
  cpuLabel: string;
  topologyLabel: string;
  /** HCO / planning density knobs used for effective capacity. */
  vmiCpuAllocationRatio: number;
  memoryOvercommitPercentage: number;
  platformReservedPercent: number;
  /** Fraction of inventory left after platform reserve (0–1). */
  usableFraction: number;
  /** VM vCPU that fit under allocation ratio after platform reserve. */
  effectiveVmVCpus: number;
  haEffectiveVmVCpus: number;
  /** Guest RAM GiB at configured memory overcommit after platform reserve. */
  effectiveGuestRamGiB: number;
  haEffectiveGuestRamGiB: number;
}

export interface CapacityTableRow {
  metric: string;
  full: string;
  ha: string;
}

export function nodeCounts(answers: PlanAnswers): {
  controlPlaneNodes: number;
  workerNodes: number;
  totalNodes: number;
} {
  const mode = answers.topologyMode;
  if (mode === 'sno') {
    return { controlPlaneNodes: 1, workerNodes: 0, totalNodes: 1 };
  }
  if (mode === 'compact') {
    const n = Math.max(3, answers.controlPlaneCount || 3);
    return { controlPlaneNodes: n, workerNodes: 0, totalNodes: n };
  }
  if (mode === 'hcp') {
    const workers = Math.max(1, answers.workerCount || 3);
    return { controlPlaneNodes: 0, workerNodes: workers, totalNodes: workers };
  }
  const cp = answers.controlPlaneCount || 3;
  const workers = answers.workerCount || 0;
  return { controlPlaneNodes: cp, workerNodes: workers, totalNodes: cp + workers };
}

function ramPerSchedulableNode(answers: PlanAnswers): number {
  if (answers.topologyMode === 'standard' || answers.topologyMode === 'hcp') {
    return answers.ramPerWorkerGiB;
  }
  return answers.ramPerNodeGiB || answers.ramPerControlPlaneGiB || 64;
}

function clampInt(n: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Round effective capacity to whole units (planning estimate). */
function effectiveUnits(raw: number, usableFraction: number, multiplier: number): number {
  return Math.max(0, Math.floor(raw * usableFraction * multiplier));
}

const CPU_NOT_SELECTED = 'Not selected — choose a CPU under Node Hardware';

export function computeCapacity(answers: PlanAnswers): CapacityBreakdown {
  const counts = nodeCounts(answers);
  const cpu = answers.cpuModelId ? findCpu(answers.cpuModelId) : undefined;
  const sockets = Math.max(1, answers.socketsPerNode || 2);
  // Prefer plan coresPerSocket (set on CPU select / override); fall back to catalog.
  const coresPerSocket = cpu
    ? (answers.coresPerSocket || cpu.coresPerSocket)
    : Math.max(1, answers.coresPerSocket || 16);
  const threadsPerCore = cpu?.threadsPerCore ?? 2;
  const physicalCoresPerNode = sockets * coresPerSocket;
  const vCpusPerNode = physicalCoresPerNode * threadsPerCore;
  const ramNode = ramPerSchedulableNode(answers);
  const storageTiB = answers.storageCapacityTiB || 0;

  const schedulableNodes =
    answers.topologyMode === 'standard' || answers.topologyMode === 'hcp'
      ? counts.workerNodes
      : counts.totalNodes;

  const totalPhysicalCores = schedulableNodes * physicalCoresPerNode;
  const totalVCpus = schedulableNodes * vCpusPerNode;
  const totalRamGiB =
    answers.topologyMode === 'standard' || answers.topologyMode === 'hcp'
      ? counts.workerNodes * answers.ramPerWorkerGiB
      : counts.totalNodes * ramNode;

  const sno = answers.topologyMode === 'sno';
  const haSupported = !sno && schedulableNodes > 1;
  const haSchedulableNodes = haSupported ? schedulableNodes - 1 : 0;
  const lvm = answers.storageProvider === 'lvm';
  // ODF / external CSI: usable shared capacity typically survives one node loss.
  // LVMS: capacity is node-local — approximate HA usable as proportional to remaining schedulable nodes.
  const haStorageTiB = sno
    ? 0
    : !haSupported
      ? 0
      : lvm
        ? Math.round((storageTiB * haSchedulableNodes) / Math.max(1, schedulableNodes) * 10) / 10
        : storageTiB;

  const vmiCpuAllocationRatio = clampInt(answers.vmiCpuAllocationRatio, 1, 100, 10);
  const memoryOvercommitPercentage = clampInt(answers.memoryOvercommitPercentage, 1, 300, 100);
  const platformReservedPercent = clampInt(answers.platformReservedPercent, 0, 50, 20);
  const usableFraction = (100 - platformReservedPercent) / 100;
  const ramMultiplier = memoryOvercommitPercentage / 100;

  const haPhysicalCores = haSchedulableNodes * physicalCoresPerNode;
  const haVCpus = haSchedulableNodes * vCpusPerNode;
  const haRamGiB = haSchedulableNodes * ramNode;

  const topologyLabels: Record<string, string> = {
    sno: 'Single node (SNO)',
    standard: 'Dedicated masters + workers',
    compact: 'Compact cluster',
    hcp: 'Hosted Control Plane (HCP)',
    'two-node': 'Two-node (coming soon to this tool)',
  };

  return {
    totalNodes: counts.totalNodes,
    controlPlaneNodes: counts.controlPlaneNodes,
    workerNodes: counts.workerNodes,
    schedulableNodes,
    socketsPerNode: sockets,
    coresPerSocket,
    threadsPerCore,
    physicalCoresPerNode,
    vCpusPerNode,
    totalPhysicalCores,
    totalVCpus,
    ramPerNodeGiB: ramNode,
    totalRamGiB,
    storageTiB,
    haSchedulableNodes,
    haPhysicalCores,
    haVCpus,
    haRamGiB,
    haStorageTiB,
    haSupported,
    haNote: sno
      ? 'HA capacity is N/A (0) on single-node — no remaining failure domain.'
      : lvm
        ? 'HA capacity assumes loss of one schedulable node (N−1). LVMS usable capacity scales with remaining local disks (approximate).'
        : 'HA capacity assumes loss of one schedulable node (N−1). Shared/replicated or external CSI usable capacity is unchanged.',
    cpuLabel: cpu ? `${cpu.vendor} ${cpu.name}` : CPU_NOT_SELECTED,
    topologyLabel: topologyLabels[answers.topologyMode] ?? answers.topologyMode,
    vmiCpuAllocationRatio,
    memoryOvercommitPercentage,
    platformReservedPercent,
    usableFraction,
    effectiveVmVCpus: effectiveUnits(totalVCpus, usableFraction, vmiCpuAllocationRatio),
    haEffectiveVmVCpus: effectiveUnits(haVCpus, usableFraction, vmiCpuAllocationRatio),
    effectiveGuestRamGiB: effectiveUnits(totalRamGiB, usableFraction, ramMultiplier),
    haEffectiveGuestRamGiB: effectiveUnits(haRamGiB, usableFraction, ramMultiplier),
  };
}

/** Rows for Full | HA comparison table (UI + LLD). */
export function capacityComparisonRows(answers: PlanAnswers): CapacityTableRow[] {
  const c = computeCapacity(answers);
  const haOrZero = (n: number) => (c.haSupported ? String(n) : '0 (N/A)');

  return [
    {
      metric: 'Topology',
      full: c.topologyLabel,
      ha: c.haSupported ? 'N−1 schedulable node' : 'Not applicable (SNO)',
    },
    {
      metric: 'Schedulable nodes',
      full: String(c.schedulableNodes),
      ha: haOrZero(c.haSchedulableNodes),
    },
    {
      metric: 'Cluster nodes (total)',
      full: String(c.totalNodes),
      ha: c.haSupported ? String(Math.max(0, c.totalNodes - 1)) : '0 (N/A)',
    },
    {
      metric: 'CPU model',
      full:
        c.cpuLabel === CPU_NOT_SELECTED
          ? c.cpuLabel
          : `${c.cpuLabel} (${c.socketsPerNode} sock × ${c.coresPerSocket} cores)`,
      ha: !c.haSupported
        ? 'N/A'
        : c.cpuLabel === CPU_NOT_SELECTED
          ? c.cpuLabel
          : `${c.cpuLabel} (${c.socketsPerNode} sock × ${c.coresPerSocket} cores; N−1 nodes)`,
    },
    {
      metric: 'Physical cores',
      full: String(c.totalPhysicalCores),
      ha: haOrZero(c.haPhysicalCores),
    },
    {
      metric: 'Hardware vCPU (threads)',
      full: String(c.totalVCpus),
      ha: haOrZero(c.haVCpus),
    },
    {
      metric: 'Memory inventory (GiB)',
      full: String(c.totalRamGiB),
      ha: haOrZero(c.haRamGiB),
    },
    {
      metric: `Platform reserve (${c.platformReservedPercent}%)`,
      full: `${c.platformReservedPercent}% of CPU/RAM held for platform / storage`,
      ha: c.haSupported
        ? `${c.platformReservedPercent}% of remaining N−1 inventory`
        : '0 (N/A)',
    },
    {
      metric: `Effective VM vCPU (ratio ${c.vmiCpuAllocationRatio}:1)`,
      full: String(c.effectiveVmVCpus),
      ha: haOrZero(c.haEffectiveVmVCpus),
    },
    {
      metric: `Effective guest memory (${c.memoryOvercommitPercentage}%)`,
      full: `${c.effectiveGuestRamGiB} GiB`,
      ha: c.haSupported ? `${c.haEffectiveGuestRamGiB} GiB` : '0 (N/A)',
    },
    {
      metric: 'Storage usable (TiB)',
      full: String(c.storageTiB),
      ha:
        c.haStorageTiB === null
          ? 'N/A'
          : c.haSupported
            ? String(c.haStorageTiB)
            : '0 (N/A)',
    },
  ];
}

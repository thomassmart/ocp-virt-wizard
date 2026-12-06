/**
 * OVN-Kubernetes-oriented network planning helpers.
 *
 * Assumptions (OpenShift defaults):
 * - IPv4 only
 * - Host prefix `/23` (each node gets a /23 from the cluster/pod network)
 * - Usable hosts per CIDR: 2^(32-prefix) − 2 (exclude network + broadcast)
 * - Pods per node: 2^(32-hostPrefix) − 4 (= 508 for /23; accounts for infra reservations)
 * - Nodes (want): 2^(hostPrefix − clusterPrefix) when clusterPrefix < hostPrefix
 */

export const OVN_RESERVED_NETWORKS = [
  { name: 'Join Switch', cidr: '100.64.0.0/16' },
  { name: 'Transit Switch', cidr: '100.88.0.0/16' },
] as const;

/** OpenShift OVN-Kubernetes default host prefix. */
export const DEFAULT_HOST_PREFIX = 23;

export interface ParsedCidr {
  cidr: string;
  network: number;
  broadcast: number;
  prefix: number;
}

export interface NetworkCalcResult {
  'pod-network': string;
  'service-network': string;
  'machine-network': string;
  cni: 'ovn-kubernetes';
  'number-of-pods': number;
  'number-of-services': number;
  'number-of-nodes': { want: number; have: number };
  'pods-per-node': number;
  'network-conflict': boolean;
}

export type NetworkCalcOutcome =
  | { ok: true; result: NetworkCalcResult }
  | { ok: false; error: string };

function ipv4ToInt(parts: number[]): number {
  return ((parts[0]! << 24) >>> 0) + (parts[1]! << 16) + (parts[2]! << 8) + parts[3]!;
}

function intToIpv4(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

/** Parse an IPv4 CIDR; returns null if invalid. */
export function parseCidr(input: string): ParsedCidr | null {
  const trimmed = input.trim();
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(trimmed);
  if (!m) return null;

  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const prefix = Number(m[5]);
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return null;
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;

  const ip = ipv4ToInt(octets);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;

  return {
    cidr: `${intToIpv4(network)}/${prefix}`,
    network,
    broadcast,
    prefix,
  };
}

/** Usable host count for an IPv4 prefix (0 when prefix ≥ 31). */
export function usableHostCount(prefix: number): number {
  if (prefix < 0 || prefix > 32) return 0;
  if (prefix >= 31) return 0;
  return 2 ** (32 - prefix) - 2;
}

export function rangesOverlap(a: ParsedCidr, b: ParsedCidr): boolean {
  return a.network <= b.broadcast && b.network <= a.broadcast;
}

export function cidrsOverlap(a: string, b: string): boolean {
  const pa = parseCidr(a);
  const pb = parseCidr(b);
  if (!pa || !pb) return false;
  return rangesOverlap(pa, pb);
}

export function podsPerNode(hostPrefix = DEFAULT_HOST_PREFIX): number {
  if (hostPrefix < 0 || hostPrefix > 32) return 0;
  if (hostPrefix >= 31) return 0;
  // 2^(32-hostPrefix) − 4 mirrors common OVN calculator style (508 for /23).
  return Math.max(0, 2 ** (32 - hostPrefix) - 4);
}

export function nodesWant(clusterPrefix: number, hostPrefix = DEFAULT_HOST_PREFIX): number {
  if (clusterPrefix < 0 || clusterPrefix > 32) return 0;
  if (hostPrefix <= clusterPrefix) return 0;
  return 2 ** (hostPrefix - clusterPrefix);
}

/**
 * Compute OVN-style planning metrics from cluster/service/machine CIDRs.
 */
export function calculateNetworkPlan(input: {
  clusterNetworkCidr: string;
  serviceNetworkCidr: string;
  machineNetworkCidr: string;
  hostPrefix?: number;
}): NetworkCalcOutcome {
  const hostPrefix = input.hostPrefix ?? DEFAULT_HOST_PREFIX;

  const cluster = parseCidr(input.clusterNetworkCidr);
  if (!cluster) {
    return { ok: false, error: 'Invalid cluster (pod) network CIDR' };
  }
  const service = parseCidr(input.serviceNetworkCidr);
  if (!service) {
    return { ok: false, error: 'Invalid service network CIDR' };
  }
  const machine = parseCidr(input.machineNetworkCidr);
  if (!machine) {
    return { ok: false, error: 'Invalid machine network CIDR' };
  }

  if (hostPrefix <= cluster.prefix) {
    return {
      ok: false,
      error: `Host prefix /${hostPrefix} must be larger than cluster network prefix /${cluster.prefix}`,
    };
  }

  const planCidrs = [cluster, service, machine];
  let conflict = false;

  for (let i = 0; i < planCidrs.length; i++) {
    for (let j = i + 1; j < planCidrs.length; j++) {
      if (rangesOverlap(planCidrs[i]!, planCidrs[j]!)) {
        conflict = true;
      }
    }
  }

  for (const reserved of OVN_RESERVED_NETWORKS) {
    const r = parseCidr(reserved.cidr);
    if (!r) continue;
    if (planCidrs.some((c) => rangesOverlap(c, r))) {
      conflict = true;
    }
  }

  return {
    ok: true,
    result: {
      'pod-network': cluster.cidr,
      'service-network': service.cidr,
      'machine-network': machine.cidr,
      cni: 'ovn-kubernetes',
      'number-of-pods': usableHostCount(cluster.prefix),
      'number-of-services': usableHostCount(service.prefix),
      'number-of-nodes': {
        want: nodesWant(cluster.prefix, hostPrefix),
        have: usableHostCount(machine.prefix),
      },
      'pods-per-node': podsPerNode(hostPrefix),
      'network-conflict': conflict,
    },
  };
}

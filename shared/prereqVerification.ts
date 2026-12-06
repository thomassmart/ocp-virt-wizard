import type { Plan, PlanAnswers } from './planSchema.ts';
import { apiIngressShareFrontdoorIp } from './vipFrontdoor.ts';
import { analyzePlan, type PlanIssue } from './planAnalysis.ts';
import { parseCidr } from './networkCalculator.ts';

export type PrereqVerification = 'pass' | 'fail' | 'manual';

/** Prereq item ids the planner can prove from plan answers. */
export const AUTO_VERIFIED_PREREQ_IDS = [
  'ip-machine-cidr',
  'ip-pod-svc',
  'ip-api-vip',
  'ip-ingress-vip',
  'ip-sno-node',
  'ip-vip-mech',
  'fw-verified',
] as const;

export type AutoVerifiedPrereqId = (typeof AUTO_VERIFIED_PREREQ_IDS)[number];

export function listAutoVerifiedPrereqIds(): readonly string[] {
  return AUTO_VERIFIED_PREREQ_IDS;
}

export function isAutoVerifiedPrereqId(itemId: string): itemId is AutoVerifiedPrereqId {
  return (AUTO_VERIFIED_PREREQ_IDS as readonly string[]).includes(itemId);
}

function isValidIpv4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return false;
  return [m[1], m[2], m[3], m[4]].every((o) => {
    const n = Number(o);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

function hasIssuePrefix(issues: PlanIssue[], prefix: string): boolean {
  return issues.some((i) => i.id.startsWith(prefix));
}

function hasIssueId(issues: PlanIssue[], id: string): boolean {
  return issues.some((i) => i.id === id);
}

function verifyMachineCidr(a: PlanAnswers): PrereqVerification {
  return parseCidr(a.machineNetworkCidr) ? 'pass' : 'fail';
}

function verifyPodSvc(a: PlanAnswers, issues: PlanIssue[]): PrereqVerification {
  if (!parseCidr(a.machineNetworkCidr) || !parseCidr(a.clusterNetworkCidr) || !parseCidr(a.serviceNetworkCidr)) {
    return 'fail';
  }
  if (hasIssueId(issues, 'cidr-calc-error')) return 'fail';
  if (hasIssuePrefix(issues, 'cidr-overlap-')) return 'fail';
  if (hasIssuePrefix(issues, 'cidr-ovn-')) return 'fail';
  if (hasIssuePrefix(issues, 'cidr-invalid-')) return 'fail';
  return 'pass';
}

function verifyVipAddress(
  a: PlanAnswers,
  which: 'api' | 'ingress',
  issues: PlanIssue[],
): PrereqVerification {
  if (a.topologyMode === 'sno') return 'manual';

  if (which === 'ingress' && apiIngressShareFrontdoorIp(a.vipMechanism)) {
    return 'manual';
  }

  const value = which === 'api' ? a.apiVip.trim() : a.ingressVip.trim();
  if (!value || value === 'TBD' || !isValidIpv4(value)) return 'fail';

  // External LB frontends may share one IP (API :6443 vs apps :80/:443) and may sit
  // outside the machine CIDR (e.g. DMZ).
  if (a.vipMechanism === 'external-lb') {
    return 'pass';
  }

  const needsDistinctVips = a.vipMechanism === 'metallb';
  if (
    needsDistinctVips &&
    a.apiVip.trim() &&
    a.ingressVip.trim() &&
    a.apiVip.trim() === a.ingressVip.trim()
  ) {
    return 'fail';
  }

  const outsideId =
    which === 'api' ? 'vip-api-outside-machine' : 'vip-ingress-outside-machine';
  if (hasIssueId(issues, outsideId) || hasIssueId(issues, 'vip-api-equals-ingress')) {
    return 'fail';
  }

  const machine = parseCidr(a.machineNetworkCidr);
  if (!machine) return 'fail';
  return 'pass';
}

function verifySnoNode(a: PlanAnswers): PrereqVerification {
  if (a.topologyMode !== 'sno') return 'manual';
  return parseCidr(a.machineNetworkCidr) ? 'pass' : 'fail';
}

function verifyVipMech(a: PlanAnswers): PrereqVerification {
  if (a.topologyMode === 'sno') return 'manual';
  return a.vipMechanism !== 'tbd' ? 'pass' : 'fail';
}

function verifyOne(
  plan: Plan,
  itemId: string,
  issues: PlanIssue[],
): PrereqVerification {
  const a = plan.answers;
  switch (itemId) {
    case 'ip-machine-cidr':
      return verifyMachineCidr(a);
    case 'ip-pod-svc':
      return verifyPodSvc(a, issues);
    case 'ip-api-vip':
      return verifyVipAddress(a, 'api', issues);
    case 'ip-ingress-vip':
      return verifyVipAddress(a, 'ingress', issues);
    case 'ip-sno-node':
      return verifySnoNode(a);
    case 'ip-vip-mech':
      return verifyVipMech(a);
    case 'fw-verified':
      return a.firmwareVerified ? 'pass' : 'manual';
    default:
      return 'manual';
  }
}

/** Related analyzer messages for failing auto prereqs (batch; one analyzePlan call). */
export function prereqFailureMessagesForPlan(
  plan: Plan,
  itemIds: string[],
): Record<string, string[]> {
  const issues = analyzePlan(plan);
  const map: Record<string, string[]> = {};
  for (const itemId of itemIds) {
    if (!isAutoVerifiedPrereqId(itemId)) continue;
    if (verifyOne(plan, itemId, issues) !== 'fail') continue;
    map[itemId] = failureMessagesFor(plan, itemId, issues);
  }
  return map;
}

/** Related analyzer messages for a failing auto prereq (for UI helper text). */
export function prereqFailureMessages(plan: Plan, itemId: string): string[] {
  return prereqFailureMessagesForPlan(plan, [itemId])[itemId] ?? [];
}

function failureMessagesFor(plan: Plan, itemId: string, issues: PlanIssue[]): string[] {
  const related: string[] = [];
  switch (itemId) {
    case 'ip-machine-cidr':
      if (!parseCidr(plan.answers.machineNetworkCidr)) {
        related.push(
          `Invalid machine network CIDR “${plan.answers.machineNetworkCidr.trim() || '(empty)'}”.`,
        );
      }
      break;
    case 'ip-pod-svc':
      related.push(
        ...issues
          .filter(
            (i) =>
              i.id.startsWith('cidr-overlap-') ||
              i.id.startsWith('cidr-ovn-') ||
              i.id.startsWith('cidr-invalid-') ||
              i.id === 'cidr-calc-error',
          )
          .map((i) => i.message),
      );
      break;
    case 'ip-api-vip':
      related.push(
        ...issues
          .filter((i) => i.id === 'vip-api-outside-machine' || i.id === 'vip-api-equals-ingress')
          .map((i) => i.message),
      );
      if (!plan.answers.apiVip.trim()) {
        related.push(
          plan.answers.vipMechanism === 'external-lb'
            ? 'Load balancer IP is not set in the plan.'
            : 'API address is not set in the plan.',
        );
      } else if (!isValidIpv4(plan.answers.apiVip)) {
        related.push(
          plan.answers.vipMechanism === 'external-lb'
            ? `Load balancer IP “${plan.answers.apiVip.trim()}” is not a valid IPv4 address.`
            : `API address “${plan.answers.apiVip.trim()}” is not a valid IPv4 address.`,
        );
      }
      break;
    case 'ip-ingress-vip':
      related.push(
        ...issues
          .filter(
            (i) => i.id === 'vip-ingress-outside-machine' || i.id === 'vip-api-equals-ingress',
          )
          .map((i) => i.message),
      );
      if (!plan.answers.ingressVip.trim()) {
        related.push('Ingress / apps address is not set in the plan.');
      } else if (!isValidIpv4(plan.answers.ingressVip)) {
        related.push(
          `Ingress / apps address “${plan.answers.ingressVip.trim()}” is not a valid IPv4 address.`,
        );
      }
      break;
    case 'ip-sno-node':
      if (!parseCidr(plan.answers.machineNetworkCidr)) {
        related.push('Machine network CIDR must be valid before assigning the SNO node IP.');
      }
      break;
    case 'ip-vip-mech':
      related.push('Select an API/apps load balancing mechanism (not TBD) on the Networking step.');
      break;
    case 'fw-verified':
      related.push(
        'Check “Firmware verified” on Hardware → Firmware after validating BIOS/BMC/NIC firmware for the target OCP minor.',
      );
      break;
    default:
      break;
  }
  return related;
}

export function verifyPrereqItems(
  plan: Plan,
  itemIds: string[],
): Record<string, PrereqVerification> {
  const issues = analyzePlan(plan);
  const out: Record<string, PrereqVerification> = {};
  for (const id of itemIds) {
    out[id] = verifyOne(plan, id, issues);
  }
  return out;
}

export function verifyPrereqItem(plan: Plan, itemId: string): PrereqVerification {
  return verifyPrereqItems(plan, [itemId])[itemId] ?? 'manual';
}

/** Manual checklist tick OR auto-pass from planner verification. */
export function isPrereqEffectivelyComplete(plan: Plan, itemId: string): boolean {
  const status = verifyPrereqItem(plan, itemId);
  if (status === 'pass') return true;
  if (status === 'fail') return false;
  return (plan.prerequisiteCompletedIds ?? []).includes(itemId);
}

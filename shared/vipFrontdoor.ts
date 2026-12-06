import type { VipMechanism } from './planSchema.ts';

/** One machine-network address (or external frontend) for API :6443 and apps/console :443. */
export function apiIngressShareFrontdoorIp(mechanism: VipMechanism): boolean {
  return mechanism === 'keepalived' || mechanism === 'external-lb';
}

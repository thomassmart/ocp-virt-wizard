import type { PlanAnswers } from '../planSchema.ts';
import type { FieldDef } from './types.ts';

/** Mechanism-specific label/help for fields whose copy changes with other answers. */
export function resolveFieldCopy(
  field: FieldDef,
  answers: PlanAnswers,
): Pick<FieldDef, 'label' | 'tooltip' | 'plainLabel'> {
  if (field.id === 'apiVip' && answers.vipMechanism === 'external-lb') {
    return {
      label: 'Load balancer IP',
      tooltip:
        'Single frontend IP on the external load balancer. DNS for api.<cluster>.<domain> and *.apps.<cluster>.<domain> both point here. The balancer listens on TCP 6443 (API) and TCP 80/443 (apps). It may sit outside the machine network (for example in a DMZ).',
      plainLabel: 'One IP for API (:6443) and apps (:80/:443).',
    };
  }
  if (field.id === 'apiVip' && answers.vipMechanism === 'keepalived') {
    return {
      label: 'API and apps address',
      tooltip:
        'Single VIP on the machine network (keepalived / VRRP-style). DNS for api.<cluster>.<domain> and *.apps.<cluster>.<domain> both point here. OpenShift listens on TCP 6443 (API) and TCP 443 (console and apps). Must be a free IP inside the machine CIDR.',
      plainLabel: 'One address on the machine network for API (:6443) and apps/console (:443).',
    };
  }
  return {
    label: field.label,
    tooltip: field.tooltip,
    plainLabel: field.plainLabel,
  };
}

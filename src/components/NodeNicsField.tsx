import {
  Button,
  Checkbox,
  Flex,
  FlexItem,
  FormSelect,
  FormSelectOption,
  InputGroup,
  InputGroupItem,
  InputGroupText,
  TextInput,
} from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import type {
  NicKind,
  NicPlacement,
  NicRole,
  NodeNic,
} from '@shared/planSchema';
import { usePlan } from '../hooks/usePlan';

const PLACEMENT_OPTIONS: Array<{ value: NicPlacement; label: string }> = [
  { value: 'baseboard', label: 'Baseboard (LOM)' },
  { value: 'add-in', label: 'Add-in (PCIe)' },
];

const KIND_OPTIONS: Array<{ value: NicKind; label: string }> = [
  { value: 'ethernet', label: 'Ethernet' },
  { value: 'sriov-pf', label: 'SR-IOV PF' },
  { value: 'passthrough', label: 'NIC passthrough' },
];

const ROLE_OPTIONS: Array<{ value: NicRole; label: string }> = [
  { value: 'machine', label: 'Machine / OVN' },
  { value: 'storage', label: 'Storage' },
  { value: 'live-migration', label: 'Live migration' },
  { value: 'ovs-vm', label: 'OVS / VM' },
  { value: 'multus', label: 'Multus' },
  { value: 'sriov', label: 'SR-IOV VFs' },
  { value: 'passthrough', label: 'Passthrough' },
  { value: 'unused', label: 'Unused / spare' },
];

function newNic(): NodeNic {
  return {
    id: crypto.randomUUID(),
    count: 2,
    speedGbps: 25,
    vendor: '',
    placement: 'add-in',
    kind: 'ethernet',
    roles: ['machine'],
    bondGroup: 'bond0',
  };
}

function toggleRole(roles: NicRole[], role: NicRole, on: boolean): NicRole[] {
  const set = new Set(roles);
  if (on) {
    if (role === 'unused') {
      return ['unused'];
    }
    set.delete('unused');
    set.add(role);
  } else {
    set.delete(role);
  }
  if (set.size === 0) set.add('unused');
  return ROLE_OPTIONS.map((o) => o.value).filter((r) => set.has(r));
}

/** Spare / unused NICs are not bonded — leave bondGroup empty. */
function isSpareNic(roles: NicRole[]): boolean {
  return roles.length === 1 && roles[0] === 'unused';
}

export function NodeNicsField() {
  const { plan, setAnswer } = usePlan();
  const nics = plan.answers.nodeNics ?? [];

  const update = (next: NodeNic[]) => {
    setAnswer('nodeNics', next);
  };

  const patchNic = (id: string, patch: Partial<NodeNic>) => {
    update(nics.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  return (
    <div className="planner-nic-list">
      {nics.length === 0 && (
        <p className="pf-v6-u-color-200 pf-v6-u-mb-sm">
          No NIC classes yet. Add rows such as 2×10GbE Intel (baseboard) and 4×25GbE Mellanox
          (add-in), then assign roles and bond groups.
        </p>
      )}
      {nics.map((nic, index) => (
        <div key={nic.id} className="planner-nic-row pf-v6-u-mb-md pf-v6-u-p-sm">
          <Flex
            alignItems={{ default: 'alignItemsCenter' }}
            spaceItems={{ default: 'spaceItemsMd' }}
            flexWrap={{ default: 'wrap' }}
          >
            <FlexItem style={{ minWidth: '4.5rem', maxWidth: '5.5rem' }}>
              <TextInput
                id={`nic-count-${nic.id}`}
                type="number"
                min={1}
                max={16}
                aria-label={`NIC class ${index + 1} count`}
                value={nic.count}
                onChange={(_e, v) =>
                  patchNic(nic.id, { count: Math.min(16, Math.max(1, Number(v) || 1)) })
                }
              />
            </FlexItem>
            <FlexItem style={{ minWidth: '7rem', maxWidth: '9rem' }}>
              <InputGroup>
                <InputGroupItem isFill>
                  <TextInput
                    id={`nic-speed-${nic.id}`}
                    type="number"
                    min={1}
                    max={400}
                    aria-label={`NIC class ${index + 1} speed Gbps`}
                    value={nic.speedGbps}
                    onChange={(_e, v) =>
                      patchNic(nic.id, {
                        speedGbps: Math.min(400, Math.max(1, Number(v) || 1)),
                      })
                    }
                  />
                </InputGroupItem>
                <InputGroupText>GbE</InputGroupText>
              </InputGroup>
            </FlexItem>
            <FlexItem flex={{ default: 'flex_1' }} style={{ minWidth: '10rem' }}>
              <TextInput
                id={`nic-vendor-${nic.id}`}
                aria-label={`NIC class ${index + 1} vendor`}
                placeholder="Intel X710 / Mellanox ConnectX-6"
                value={nic.vendor}
                onChange={(_e, v) => patchNic(nic.id, { vendor: v })}
              />
            </FlexItem>
            <FlexItem style={{ minWidth: '9rem' }}>
              <FormSelect
                id={`nic-placement-${nic.id}`}
                aria-label={`NIC class ${index + 1} placement`}
                value={nic.placement}
                onChange={(_e, v) => patchNic(nic.id, { placement: v as NicPlacement })}
              >
                {PLACEMENT_OPTIONS.map((o) => (
                  <FormSelectOption key={o.value} value={o.value} label={o.label} />
                ))}
              </FormSelect>
            </FlexItem>
            <FlexItem style={{ minWidth: '9rem' }}>
              <FormSelect
                id={`nic-kind-${nic.id}`}
                aria-label={`NIC class ${index + 1} kind`}
                value={nic.kind}
                onChange={(_e, v) => patchNic(nic.id, { kind: v as NicKind })}
              >
                {KIND_OPTIONS.map((o) => (
                  <FormSelectOption key={o.value} value={o.value} label={o.label} />
                ))}
              </FormSelect>
            </FlexItem>
            <FlexItem style={{ minWidth: '7rem', maxWidth: '9rem' }}>
              <TextInput
                id={`nic-bond-${nic.id}`}
                aria-label={`NIC class ${index + 1} bond group`}
                placeholder={isSpareNic(nic.roles) ? 'No bond (spare)' : 'bond0'}
                value={isSpareNic(nic.roles) ? '' : nic.bondGroup}
                isDisabled={isSpareNic(nic.roles)}
                onChange={(_e, v) => patchNic(nic.id, { bondGroup: v })}
              />
            </FlexItem>
            <FlexItem>
              <Button
                variant="plain"
                icon={<MinusCircleIcon />}
                aria-label={`Remove NIC class ${index + 1}`}
                onClick={() => update(nics.filter((n) => n.id !== nic.id))}
              />
            </FlexItem>
          </Flex>
          <Flex
            className="pf-v6-u-mt-sm"
            spaceItems={{ default: 'spaceItemsMd' }}
            flexWrap={{ default: 'wrap' }}
          >
            {ROLE_OPTIONS.map((role) => (
              <FlexItem key={role.value}>
                <Checkbox
                  id={`nic-role-${nic.id}-${role.value}`}
                  label={role.label}
                  isChecked={nic.roles.includes(role.value)}
                  onChange={(_e, checked) => {
                    const roles = toggleRole(nic.roles, role.value, checked);
                    patchNic(nic.id, {
                      roles,
                      ...(isSpareNic(roles) ? { bondGroup: '' } : {}),
                    });
                  }}
                />
              </FlexItem>
            ))}
          </Flex>
        </div>
      ))}
      <Button
        variant="link"
        icon={<PlusCircleIcon />}
        onClick={() => update([...nics, newNic()])}
        className="pf-v6-u-mt-sm"
      >
        Add NIC class
      </Button>
    </div>
  );
}

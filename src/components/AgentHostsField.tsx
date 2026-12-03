import {
  Button,
  Flex,
  FlexItem,
  FormSelect,
  FormSelectOption,
  TextInput,
} from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';
import type { AgentHost, AgentHostRole } from '@shared/planSchema';
import { nodeCounts } from '@shared/capacity';
import { usePlan } from '../hooks/usePlan';

const ROLE_OPTIONS: Array<{ value: AgentHostRole; label: string }> = [
  { value: 'master', label: 'Control plane' },
  { value: 'worker', label: 'Worker' },
];

function newHost(role: AgentHostRole, index: number): AgentHost {
  const prefix = role === 'master' ? 'master' : 'worker';
  return {
    id: crypto.randomUUID(),
    hostname: `openshift-${prefix}-${index}`,
    role,
    macAddress: '',
    interfaceName: '',
    ipv4Address: '',
    rootDeviceHint: '',
  };
}

function hostsFromTopology(controlPlaneNodes: number, workerNodes: number): AgentHost[] {
  const hosts: AgentHost[] = [];
  for (let i = 0; i < controlPlaneNodes; i++) {
    hosts.push(newHost('master', i));
  }
  for (let i = 0; i < workerNodes; i++) {
    hosts.push(newHost('worker', i));
  }
  return hosts;
}

function inventoryIsBlank(hosts: AgentHost[]): boolean {
  if (hosts.length === 0) return true;
  return hosts.every(
    (h) =>
      !h.hostname.trim() &&
      !h.macAddress.trim() &&
      !h.interfaceName.trim() &&
      !h.ipv4Address.trim() &&
      !h.rootDeviceHint.trim(),
  );
}

export function AgentHostsField() {
  const { plan, setAnswer } = usePlan();
  const hosts = plan.answers.agentHosts ?? [];
  const counts = nodeCounts(plan.answers);

  const update = (next: AgentHost[]) => {
    setAnswer('agentHosts', next);
  };

  const patchHost = (id: string, patch: Partial<AgentHost>) => {
    update(hosts.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  };

  const prefillFromTopology = () => {
    if (!inventoryIsBlank(hosts) && hosts.length > 0) {
      return;
    }
    update(hostsFromTopology(counts.controlPlaneNodes, counts.workerNodes));
  };

  const nextRole: AgentHostRole =
    counts.workerNodes > 0 &&
    hosts.filter((h) => h.role === 'master').length >= counts.controlPlaneNodes
      ? 'worker'
      : 'master';

  return (
    <div className="planner-agent-host-table planner-htpasswd-table">
      {hosts.length === 0 && (
        <p className="pf-v6-u-color-200 pf-v6-u-mb-sm">
          No hosts yet. Prefill from topology ({counts.controlPlaneNodes} control plane
          {counts.workerNodes > 0 ? ` + ${counts.workerNodes} workers` : ''}), then fill MAC
          addresses.
        </p>
      )}
      <Table variant="compact" aria-label="Agent host inventory">
        <Thead>
          <Tr>
            <Th width={20}>Hostname</Th>
            <Th width={15}>Role</Th>
            <Th width={20}>MAC</Th>
            <Th width={10}>Interface</Th>
            <Th width={15}>IPv4</Th>
            <Th width={15}>Root device</Th>
            <Th width={10}>
              <span className="pf-v6-u-screen-reader">Actions</span>
            </Th>
          </Tr>
        </Thead>
        <Tbody>
          {hosts.length === 0 ? (
            <Tr>
              <Td colSpan={7}>
                <span className="pf-v6-u-color-200">
                  Empty inventory — use Prefill from topology or Add host.
                </span>
              </Td>
            </Tr>
          ) : (
            hosts.map((host, index) => (
              <Tr key={host.id}>
                <Td dataLabel="Hostname">
                  <TextInput
                    id={`agent-host-name-${host.id}`}
                    aria-label={`Host ${index + 1} hostname`}
                    placeholder="openshift-master-0"
                    value={host.hostname}
                    onChange={(_e, v) => patchHost(host.id, { hostname: v })}
                  />
                </Td>
                <Td dataLabel="Role">
                  <FormSelect
                    id={`agent-host-role-${host.id}`}
                    aria-label={`Host ${index + 1} role`}
                    value={host.role}
                    onChange={(_e, v) => patchHost(host.id, { role: v as AgentHostRole })}
                  >
                    {ROLE_OPTIONS.map((o) => (
                      <FormSelectOption key={o.value} value={o.value} label={o.label} />
                    ))}
                  </FormSelect>
                </Td>
                <Td dataLabel="MAC">
                  <TextInput
                    id={`agent-host-mac-${host.id}`}
                    aria-label={`Host ${index + 1} MAC`}
                    placeholder="aa:bb:cc:dd:ee:ff"
                    value={host.macAddress}
                    onChange={(_e, v) => patchHost(host.id, { macAddress: v })}
                  />
                </Td>
                <Td dataLabel="Interface">
                  <TextInput
                    id={`agent-host-iface-${host.id}`}
                    aria-label={`Host ${index + 1} interface`}
                    placeholder="eno1"
                    value={host.interfaceName}
                    onChange={(_e, v) => patchHost(host.id, { interfaceName: v })}
                  />
                </Td>
                <Td dataLabel="IPv4">
                  <TextInput
                    id={`agent-host-ip-${host.id}`}
                    aria-label={`Host ${index + 1} IPv4`}
                    placeholder="optional"
                    value={host.ipv4Address}
                    onChange={(_e, v) => patchHost(host.id, { ipv4Address: v })}
                  />
                </Td>
                <Td dataLabel="Root device">
                  <TextInput
                    id={`agent-host-root-${host.id}`}
                    aria-label={`Host ${index + 1} root device`}
                    placeholder="/dev/nvme0n1"
                    value={host.rootDeviceHint}
                    onChange={(_e, v) => patchHost(host.id, { rootDeviceHint: v })}
                  />
                </Td>
                <Td dataLabel="Actions" className="pf-v6-u-text-align-right">
                  <Button
                    variant="plain"
                    icon={<MinusCircleIcon />}
                    aria-label={`Remove host ${host.hostname || index + 1}`}
                    onClick={() => update(hosts.filter((h) => h.id !== host.id))}
                  />
                </Td>
              </Tr>
            ))
          )}
        </Tbody>
      </Table>
      <Flex
        spaceItems={{ default: 'spaceItemsMd' }}
        alignItems={{ default: 'alignItemsCenter' }}
        className="pf-v6-u-mt-sm"
      >
        <FlexItem>
          <Button
            variant="link"
            icon={<PlusCircleIcon />}
            onClick={() => update([...hosts, newHost(nextRole, hosts.length)])}
          >
            Add host
          </Button>
        </FlexItem>
        <FlexItem>
          <Button
            variant="secondary"
            size="sm"
            onClick={prefillFromTopology}
            isDisabled={!inventoryIsBlank(hosts) && hosts.length > 0}
          >
            Prefill from topology
          </Button>
        </FlexItem>
      </Flex>
    </div>
  );
}

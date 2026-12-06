import {
  Button,
  FormSelect,
  FormSelectOption,
  TextInput,
} from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';
import {
  HTPASSWD_PERMISSION_OPTIONS,
  type HtpasswdGroup,
  type HtpasswdGroupPermission,
} from '@shared/htpasswdAccess';
import { usePlan } from '../hooks/usePlan';

function newGroup(): HtpasswdGroup {
  return {
    id: crypto.randomUUID(),
    name: '',
    permission: 'virt-operator',
  };
}

export function HtpasswdGroupsField() {
  const { plan, setAnswer } = usePlan();
  const groups = plan.answers.htpasswdGroups ?? [];
  const users = plan.answers.htpasswdUsers ?? [];

  const updateGroups = (next: HtpasswdGroup[]) => {
    setAnswer('htpasswdGroups', next);
  };

  const removeGroup = (id: string) => {
    const nextGroups = groups.filter((g) => g.id !== id);
    const fallback = nextGroups[0]?.id ?? '';
    updateGroups(nextGroups);
    if (users.some((u) => u.groupId === id)) {
      setAnswer(
        'htpasswdUsers',
        users.map((u) => (u.groupId === id ? { ...u, groupId: fallback } : u)),
      );
    }
  };

  return (
    <div className="planner-htpasswd-table">
      <Table variant="compact" aria-label="HTPasswd groups">
        <Thead>
          <Tr>
            <Th width={40}>Group name</Th>
            <Th width={45}>Permission</Th>
            <Th width={15}>
              <span className="pf-v6-u-screen-reader">Actions</span>
            </Th>
          </Tr>
        </Thead>
        <Tbody>
          {groups.length === 0 ? (
            <Tr>
              <Td colSpan={3}>
                <span className="pf-v6-u-color-200">
                  No groups yet. Add cluster-admins, virt-admins, or virt-operators.
                </span>
              </Td>
            </Tr>
          ) : (
            groups.map((group, index) => (
              <Tr key={group.id}>
                <Td dataLabel="Group name">
                  <TextInput
                    id={`htpasswd-group-name-${group.id}`}
                    aria-label={`Group ${index + 1} name`}
                    value={group.name}
                    placeholder="virt-operators"
                    onChange={(_e, v) =>
                      updateGroups(
                        groups.map((g) => (g.id === group.id ? { ...g, name: v } : g)),
                      )
                    }
                  />
                </Td>
                <Td dataLabel="Permission">
                  <FormSelect
                    id={`htpasswd-group-perm-${group.id}`}
                    aria-label={`Group ${index + 1} permission`}
                    value={group.permission}
                    onChange={(_e, v) =>
                      updateGroups(
                        groups.map((g) =>
                          g.id === group.id
                            ? { ...g, permission: v as HtpasswdGroupPermission }
                            : g,
                        ),
                      )
                    }
                  >
                    {HTPASSWD_PERMISSION_OPTIONS.map((o) => (
                      <FormSelectOption key={o.value} value={o.value} label={o.label} />
                    ))}
                  </FormSelect>
                </Td>
                <Td dataLabel="Actions" className="pf-v6-u-text-align-right">
                  <Button
                    variant="plain"
                    icon={<MinusCircleIcon />}
                    aria-label={`Remove group ${group.name || index + 1}`}
                    onClick={() => removeGroup(group.id)}
                  />
                </Td>
              </Tr>
            ))
          )}
        </Tbody>
      </Table>
      <Button
        variant="link"
        icon={<PlusCircleIcon />}
        onClick={() => updateGroups([...groups, newGroup()])}
        className="pf-v6-u-mt-sm"
      >
        Add group
      </Button>
    </div>
  );
}

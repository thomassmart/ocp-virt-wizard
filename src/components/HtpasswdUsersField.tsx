import {
  Button,
  FormSelect,
  FormSelectOption,
  TextInput,
} from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';
import type { HtpasswdUser } from '@shared/htpasswdAccess';
import { usePlan } from '../hooks/usePlan';

function newUser(defaultGroupId: string): HtpasswdUser {
  return {
    id: crypto.randomUUID(),
    username: '',
    password: 'ChangeMe!',
    groupId: defaultGroupId,
  };
}

export function HtpasswdUsersField() {
  const { plan, setAnswer } = usePlan();
  const users = plan.answers.htpasswdUsers ?? [];
  const groups = plan.answers.htpasswdGroups ?? [];
  const defaultGroupId = groups[0]?.id ?? '';

  const updateUsers = (next: HtpasswdUser[]) => {
    setAnswer('htpasswdUsers', next);
  };

  return (
    <div className="planner-htpasswd-table">
      {groups.length === 0 && (
        <p className="pf-v6-u-color-200 pf-v6-u-mb-sm">
          Add at least one group above before assigning users.
        </p>
      )}
      <Table variant="compact" aria-label="HTPasswd users">
        <Thead>
          <Tr>
            <Th width={30}>Username</Th>
            <Th width={30}>Initial password</Th>
            <Th width={30}>Group</Th>
            <Th width={10}>
              <span className="pf-v6-u-screen-reader">Actions</span>
            </Th>
          </Tr>
        </Thead>
        <Tbody>
          {users.length === 0 ? (
            <Tr>
              <Td colSpan={4}>
                <span className="pf-v6-u-color-200">No users yet. Add lab accounts below.</span>
              </Td>
            </Tr>
          ) : (
            users.map((user, index) => (
              <Tr key={user.id}>
                <Td dataLabel="Username">
                  <TextInput
                    id={`htpasswd-user-name-${user.id}`}
                    aria-label={`User ${index + 1} username`}
                    value={user.username}
                    placeholder="demo"
                    onChange={(_e, v) =>
                      updateUsers(
                        users.map((u) => (u.id === user.id ? { ...u, username: v } : u)),
                      )
                    }
                  />
                </Td>
                <Td dataLabel="Initial password">
                  <TextInput
                    id={`htpasswd-user-pass-${user.id}`}
                    type="password"
                    aria-label={`User ${index + 1} initial password`}
                    value={user.password}
                    onChange={(_e, v) =>
                      updateUsers(
                        users.map((u) => (u.id === user.id ? { ...u, password: v } : u)),
                      )
                    }
                  />
                </Td>
                <Td dataLabel="Group">
                  <FormSelect
                    id={`htpasswd-user-group-${user.id}`}
                    aria-label={`User ${index + 1} group`}
                    value={user.groupId}
                    isDisabled={groups.length === 0}
                    onChange={(_e, v) =>
                      updateUsers(
                        users.map((u) => (u.id === user.id ? { ...u, groupId: v } : u)),
                      )
                    }
                  >
                    {groups.length === 0 ? (
                      <FormSelectOption value="" label="No groups" />
                    ) : (
                      groups.map((g) => (
                        <FormSelectOption
                          key={g.id}
                          value={g.id}
                          label={g.name.trim() || '(unnamed group)'}
                        />
                      ))
                    )}
                  </FormSelect>
                </Td>
                <Td dataLabel="Actions" className="pf-v6-u-text-align-right">
                  <Button
                    variant="plain"
                    icon={<MinusCircleIcon />}
                    aria-label={`Remove user ${user.username || index + 1}`}
                    onClick={() => updateUsers(users.filter((u) => u.id !== user.id))}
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
        isDisabled={groups.length === 0}
        onClick={() => updateUsers([...users, newUser(defaultGroupId)])}
        className="pf-v6-u-mt-sm"
      >
        Add user
      </Button>
    </div>
  );
}

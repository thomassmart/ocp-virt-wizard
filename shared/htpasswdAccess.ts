import { z } from 'zod';

/** Permission preset applied to an HTPasswd OpenShift Group. */
export const HtpasswdGroupPermissionEnum = z.enum([
  'cluster-admin',
  'virt-admin',
  'virt-operator',
  'virt-viewer',
]);
export type HtpasswdGroupPermission = z.infer<typeof HtpasswdGroupPermissionEnum>;

export const HtpasswdGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  permission: HtpasswdGroupPermissionEnum,
});
export type HtpasswdGroup = z.infer<typeof HtpasswdGroupSchema>;

export const HtpasswdUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  /** Initial lab password — hash with htpasswd before applying the Secret. */
  password: z.string(),
  groupId: z.string(),
});
export type HtpasswdUser = z.infer<typeof HtpasswdUserSchema>;

export const HTPASSWD_PERMISSION_OPTIONS: Array<{
  value: HtpasswdGroupPermission;
  label: string;
  role: string;
  clusterScoped: boolean;
}> = [
  {
    value: 'cluster-admin',
    label: 'Cluster admin',
    role: 'cluster-admin',
    clusterScoped: true,
  },
  {
    value: 'virt-admin',
    label: 'Virt admin',
    role: 'kubevirt.io:admin',
    clusterScoped: true,
  },
  {
    value: 'virt-operator',
    label: 'Virt operator',
    role: 'kubevirt.io:edit',
    clusterScoped: false,
  },
  {
    value: 'virt-viewer',
    label: 'Virt viewer',
    role: 'kubevirt.io:view',
    clusterScoped: false,
  },
];

export const DEFAULT_HTPASSWD_GROUP_IDS = {
  clusterAdmins: 'htpasswd-group-cluster-admins',
  virtAdmins: 'htpasswd-group-virt-admins',
  virtOperators: 'htpasswd-group-virt-operators',
} as const;

export function defaultHtpasswdGroups(): HtpasswdGroup[] {
  return [
    {
      id: DEFAULT_HTPASSWD_GROUP_IDS.clusterAdmins,
      name: 'cluster-admins',
      permission: 'cluster-admin',
    },
    {
      id: DEFAULT_HTPASSWD_GROUP_IDS.virtAdmins,
      name: 'virt-admins',
      permission: 'virt-admin',
    },
    {
      id: DEFAULT_HTPASSWD_GROUP_IDS.virtOperators,
      name: 'virt-operators',
      permission: 'virt-operator',
    },
  ];
}

export function defaultHtpasswdUsers(): HtpasswdUser[] {
  return [
    {
      id: 'htpasswd-user-admin',
      username: 'admin',
      password: 'ChangeMe!',
      groupId: DEFAULT_HTPASSWD_GROUP_IDS.clusterAdmins,
    },
    {
      id: 'htpasswd-user-virt-admin',
      username: 'virt-admin',
      password: 'ChangeMe!',
      groupId: DEFAULT_HTPASSWD_GROUP_IDS.virtAdmins,
    },
    {
      id: 'htpasswd-user-demo',
      username: 'demo',
      password: 'ChangeMe!',
      groupId: DEFAULT_HTPASSWD_GROUP_IDS.virtOperators,
    },
  ];
}

export function htpasswdPermissionMeta(permission: HtpasswdGroupPermission) {
  return (
    HTPASSWD_PERMISSION_OPTIONS.find((o) => o.value === permission) ??
    HTPASSWD_PERMISSION_OPTIONS[2]!
  );
}

export function usersInGroup(users: HtpasswdUser[], groupId: string): string[] {
  return users
    .filter((u) => u.groupId === groupId && u.username.trim())
    .map((u) => u.username.trim());
}

export function formatHtpasswdGroupsSummary(groups: HtpasswdGroup[]): string {
  if (!groups.length) return '_None_';
  return groups
    .map((g) => {
      const label =
        HTPASSWD_PERMISSION_OPTIONS.find((o) => o.value === g.permission)?.label ??
        g.permission;
      return `${g.name || '(unnamed)'} → ${label}`;
    })
    .join('; ');
}

export function formatHtpasswdUsersSummary(users: HtpasswdUser[]): string {
  if (!users.length) return '_None_';
  return users
    .map((u) => u.username.trim() || '(unnamed)')
    .filter(Boolean)
    .join(', ');
}

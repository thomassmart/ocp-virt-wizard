import type { FieldOption } from './content/types.ts';
import type { NicRole, NodeNic } from './planSchema.ts';

/** Bond group names from NIC rows that include the given role (excludes unused-only). */
export function bondsForRole(nics: NodeNic[] | undefined, role: NicRole): string[] {
  const list = nics ?? [];
  const names = new Set<string>();
  for (const n of list) {
    if (n.roles.length === 1 && n.roles[0] === 'unused') continue;
    if (!n.roles.includes(role)) continue;
    const bond = n.bondGroup.trim();
    if (bond) names.add(bond);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** Select options for a role-filtered bond picker. */
export function bondSelectOptions(
  nics: NodeNic[] | undefined,
  role: NicRole,
): FieldOption[] {
  const bonds = bondsForRole(nics, role);
  const options: FieldOption[] = [{ value: '', label: 'Select bond…' }];
  for (const bond of bonds) {
    options.push({ value: bond, label: bond });
  }
  return options;
}

/** True when the chosen bond is still present for that role in the inventory. */
export function isBondValidForRole(
  nics: NodeNic[] | undefined,
  role: NicRole,
  bond: string,
): boolean {
  const trimmed = bond.trim();
  if (!trimmed) return true;
  return bondsForRole(nics, role).includes(trimmed);
}

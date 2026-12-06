import type { PlanAnswers } from './planSchema.ts';

/** True when pullSecretSource looks like pasted pull-secret JSON, not an ownership note. */
export function looksLikePullSecretPayload(value: string): boolean {
  const t = value.trim();
  if (!t) return false;
  if (t.includes('"auths"')) return true;
  if (t.includes('cloud.openshift.com') && t.includes('auth')) return true;
  if (t.includes('registry.redhat.io') && t.includes('auth')) return true;
  // Base64-ish OpenShift release-dev tokens often start this way when pasted raw
  if (t.startsWith('{') && t.includes('auths')) return true;
  return false;
}

/**
 * Ownership / source note safe to show in checklists and exports.
 * Returns empty string when the field is empty or contains secret material.
 */
export function safePullSecretSourceNote(answers: PlanAnswers): string {
  const t = answers.pullSecretSource.trim();
  if (!t || looksLikePullSecretPayload(t)) return '';
  return t;
}

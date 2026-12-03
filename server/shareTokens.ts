import { randomUUID } from 'node:crypto';

interface ShareEntry {
  planId: string;
  expiresAt: number;
}

const SHARE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const tokens = new Map<string, ShareEntry>();

export function createShareToken(planId: string): string {
  const token = randomUUID();
  tokens.set(token, { planId, expiresAt: Date.now() + SHARE_TTL_MS });
  return token;
}

export function resolveShareToken(token: string): string | null {
  const entry = tokens.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    tokens.delete(token);
    return null;
  }
  return entry.planId;
}

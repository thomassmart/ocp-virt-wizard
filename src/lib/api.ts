import type { Plan } from '@shared/planSchema';

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || res.statusText);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export type PlanSummary = Pick<Plan, 'id' | 'name' | 'createdAt' | 'updatedAt'>;

export const api = {
  listPlans: () => fetch('/api/plans').then((r) => handle<PlanSummary[]>(r)),
  getPlan: (id: string) => fetch(`/api/plans/${id}`).then((r) => handle<Plan>(r)),
  createPlan: (body?: Partial<Plan>) =>
    fetch('/api/plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    }).then((r) => handle<Plan>(r)),
  savePlan: (plan: Plan) =>
    fetch(`/api/plans/${plan.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    }).then((r) => handle<Plan>(r)),
  deletePlan: (id: string) =>
    fetch(`/api/plans/${id}`, { method: 'DELETE' }).then((r) => handle<void>(r)),
  renderLld: (plan: Plan) =>
    fetch('/api/lld', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan),
    }).then((r) => handle<{ markdown: string }>(r)),
  createShareToken: (planId: string) =>
    fetch(`/api/plans/${planId}/share`, { method: 'POST' }).then(
      (r) => handle<{ token: string; url: string }>(r),
    ),
  getReadonlyPlan: (token: string) =>
    fetch(`/api/readonly/${token}`).then(
      (r) => handle<{ readonly: boolean; plan: Plan }>(r),
    ),
};

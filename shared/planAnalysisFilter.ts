import type { Plan } from './planSchema.ts';
import { analyzePlan, type PlanIssue } from './planAnalysis.ts';
import type { StepStatus } from './stepStatus.ts';
import { isStepComplete, isStepVisited } from './stepStatus.ts';

/** Hide dismissed planning warnings; errors always remain visible. */
export function filterDismissedPlanningIssues(
  issues: PlanIssue[],
  dismissedIds: readonly string[],
): PlanIssue[] {
  if (!dismissedIds.length) return issues;
  const dismissed = new Set(dismissedIds);
  return issues.filter((i) => i.severity === 'error' || !dismissed.has(i.id));
}

/** Analyzer issues after applying the plan's dismissed-warning list. */
export function visiblePlanningIssues(plan: Plan): PlanIssue[] {
  return filterDismissedPlanningIssues(
    analyzePlan(plan),
    plan.dismissedPlanningIssueIds ?? [],
  );
}

/**
 * Wizard nav status for Review: reflects filtered analyzer health
 * (errors → error, warnings → warning, clean when visited/complete → success).
 */
export function getReviewStepStatus(plan: Plan): StepStatus {
  const issues = visiblePlanningIssues(plan);
  if (issues.some((i) => i.severity === 'error')) return 'error';
  if (issues.some((i) => i.severity === 'warning')) return 'warning';
  if (isStepComplete(plan, 'review') || isStepVisited(plan, 'review')) return 'success';
  return 'default';
}

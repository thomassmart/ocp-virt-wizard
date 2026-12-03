import { Breadcrumb, BreadcrumbItem } from '@patternfly/react-core';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';

export function PlannerBreadcrumbs() {
  const { plan, activeWizardStepId } = usePlan();
  const meta = getWizardStepMeta(
    activeWizardStepId || 'engagement',
    plan.answers,
    plan.showAdvanced,
  );
  const planLabel = plan.name.trim() || 'Untitled plan';

  return (
    <Breadcrumb ouiaId="planner-breadcrumbs" className="planner-breadcrumbs">
      <BreadcrumbItem>{planLabel}</BreadcrumbItem>
      {meta?.phaseTitle && <BreadcrumbItem>{meta.phaseTitle}</BreadcrumbItem>}
      {meta?.parentTitle && <BreadcrumbItem>{meta.parentTitle}</BreadcrumbItem>}
      <BreadcrumbItem isActive>{meta?.title ?? '…'}</BreadcrumbItem>
    </Breadcrumb>
  );
}

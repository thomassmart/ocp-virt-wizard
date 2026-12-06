import { Alert, Title } from '@patternfly/react-core';
import {
  areAllPrerequisitesComplete,
  countMandatoryPrerequisitesComplete,
} from '@shared/prerequisites';
import { visiblePlanningIssues } from '@shared/planAnalysisFilter';
import { usePlan } from '../hooks/usePlan';
import { ArchitectureDiagramPanel } from './ArchitectureDiagramPanel';
import { PresetTransparencyCard } from './PresetTransparencyCard';
import { TopologySummary } from './TopologySummary';

/** Simplified layout for screen-sharing with customers. */
export function PresentView() {
  const { plan } = usePlan();
  const issues = visiblePlanningIssues(plan);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const prereqsComplete = areAllPrerequisitesComplete(plan);
  const { done: mandatoryDone, total: mandatoryTotal } =
    countMandatoryPrerequisitesComplete(plan);

  return (
    <div className="planner-present-view">
      <Title headingLevel="h1" size="2xl" className="pf-v6-u-mb-md">
        {plan.name}
      </Title>
      <p className="pf-v6-u-mb-lg pf-v6-u-color-200">
        {plan.answers.customerName || 'Customer TBD'} — OpenShift Virtualization POC overview
      </p>

      {errorCount > 0 && (
        <Alert variant="warning" isInline title={`${errorCount} planning conflict${errorCount === 1 ? '' : 's'}`} className="pf-v6-u-mb-md">
          Resolve conflicts in the full planner before install day.
        </Alert>
      )}

      <PresetTransparencyCard className="pf-v6-u-mb-md" />
      <TopologySummary />
      <ArchitectureDiagramPanel compact />

      <Alert
        variant={prereqsComplete ? 'success' : 'info'}
        isInline
        title={
          prereqsComplete
            ? 'Mandatory pre-requisites complete'
            : 'Pre-requisites in progress'
        }
      >
        {mandatoryTotal > 0
          ? `${mandatoryDone} of ${mandatoryTotal} mandatory items complete.`
          : 'Open Pre-requisites in the full planner for the site checklist.'}
      </Alert>
    </div>
  );
}

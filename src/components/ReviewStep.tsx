import {
  Alert,
  AlertVariant,
  Button,
  Card,
  CardBody,
  CardTitle,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Flex,
  FlexItem,
  Grid,
  GridItem,
  Label,
  List,
  ListItem,
  Title,
} from '@patternfly/react-core';
import {
  CheckCircleIcon,
  ExclamationCircleIcon,
  ExclamationTriangleIcon,
  ShareAltIcon,
} from '@patternfly/react-icons';
import type { ReactNode } from 'react';
import { collectGoodDecisions } from '@shared/planAnalysis';
import { visiblePlanningIssues } from '@shared/planAnalysisFilter';
import { computeCapacity } from '@shared/capacity';
import { sectionTitleForId } from '@shared/issueNavigation';
import {
  areAllPrerequisitesComplete,
  countMandatoryPrerequisitesComplete,
} from '@shared/prerequisites';
import { topologyPresetLabel } from '@shared/presetBundle';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';
import { HandoffDownloadButton } from './HandoffDownloadButton';
import { ReadOnlyShareButton } from './ReadOnlyShareButton';
import { PresetTransparencyCard } from './PresetTransparencyCard';

const INSTALL_LABEL: Record<string, string> = {
  assisted: 'Assisted Installer',
  agent: 'Agent-based Installer',
  upi: 'UPI',
  ipi: 'IPI',
};

const STORAGE_LABEL: Record<string, string> = {
  'verified-csi': 'External storage with verified CSI driver',
  odf: 'ODF',
  lvm: 'LVMS',
  'external-csi': 'Third-party software-defined storage',
  other: 'Other / TBD',
};

function formatCount(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

interface ReviewStatCardProps {
  tone: 'success' | 'warning' | 'danger' | 'info';
  value: string;
  label: string;
  icon: ReactNode;
}

function ReviewStatCard({ tone, value, label, icon }: ReviewStatCardProps) {
  return (
    <Card className={`planner-review-stat planner-review-stat--${tone}`} isCompact>
      <CardBody>
        <div className="planner-review-stat__icon" aria-hidden="true">
          {icon}
        </div>
        <div className="planner-review-stat__value">{value}</div>
        <div className="planner-review-stat__label">{label}</div>
      </CardBody>
    </Card>
  );
}

export function ReviewStep() {
  const { plan, jumpToWizardStep } = usePlan();
  const issues = visiblePlanningIssues(plan);
  const goodDecisions = collectGoodDecisions(plan);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const errorCount = errors.length;
  const warningCount = warnings.length;
  const meta = getWizardStepMeta('review', plan.answers, plan.showAdvanced);
  const a = plan.answers;
  const capacity = computeCapacity(a);
  const prereqsComplete = areAllPrerequisitesComplete(plan);
  const { done: mandatoryDone, total: mandatoryTotal } =
    countMandatoryPrerequisitesComplete(plan);

  const healthTone: ReviewStatCardProps['tone'] =
    errorCount > 0 ? 'danger' : warningCount > 0 ? 'warning' : 'success';
  const healthValue =
    errorCount > 0 ? 'Blocked' : warningCount > 0 ? 'Needs attention' : 'Ready';
  const healthIcon =
    errorCount > 0 ? (
      <ExclamationCircleIcon />
    ) : warningCount > 0 ? (
      <ExclamationTriangleIcon />
    ) : (
      <CheckCircleIcon />
    );

  return (
    <div className="planner-review-dashboard">
      <StepHeader
        index={meta?.index ?? 1}
        title="Review"
        labels={
          <>
            {errorCount > 0 && (
              <Label color="red" isCompact>
                {formatCount(errorCount, 'conflict', 'conflicts')}
              </Label>
            )}
            {warningCount > 0 && (
              <Label color="orange" isCompact>
                {formatCount(warningCount, 'warning', 'warnings')}
              </Label>
            )}
            {errorCount === 0 && warningCount === 0 && (
              <Label color="green" isCompact>
                No blockers
              </Label>
            )}
            {goodDecisions.length > 0 && (
              <Label color="teal" isCompact>
                {formatCount(goodDecisions.length, 'sound choice', 'sound choices')}
              </Label>
            )}
          </>
        }
      />

      <p className="planner-review-dashboard__lede pf-v6-u-mb-lg pf-v6-u-color-200">
        Plan health at a glance — resolve conflicts, confirm sound decisions, then continue to site
        pre-requisites and the Execute runbook.
      </p>

      <Grid hasGutter md={4} className="planner-review-dashboard__stats pf-v6-u-mb-lg">
        <GridItem>
          <ReviewStatCard
            tone={healthTone}
            value={healthValue}
            label="Plan health"
            icon={healthIcon}
          />
        </GridItem>
        <GridItem>
          <ReviewStatCard
            tone={errorCount > 0 ? 'danger' : 'success'}
            value={String(errorCount)}
            label="Conflicts"
            icon={<ExclamationCircleIcon />}
          />
        </GridItem>
        <GridItem>
          <ReviewStatCard
            tone={warningCount > 0 ? 'warning' : 'success'}
            value={String(warningCount)}
            label="Warnings"
            icon={<ExclamationTriangleIcon />}
          />
        </GridItem>
        <GridItem>
          <ReviewStatCard
            tone={goodDecisions.length > 0 ? 'success' : 'info'}
            value={String(goodDecisions.length)}
            label="Sound choices"
            icon={<CheckCircleIcon />}
          />
        </GridItem>
      </Grid>

      <Grid hasGutter md={6} className="pf-v6-u-mb-lg">
        <GridItem>
          <Card className="planner-review-panel" isCompact>
            <CardTitle>
              <Title headingLevel="h3" size="md">
                Plan snapshot
              </Title>
            </CardTitle>
            <CardBody>
              <DescriptionList isHorizontal isCompact>
                <DescriptionListGroup>
                  <DescriptionListTerm>Customer</DescriptionListTerm>
                  <DescriptionListDescription>
                    {a.customerName.trim() || 'Not set'}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Topology</DescriptionListTerm>
                  <DescriptionListDescription>
                    {topologyPresetLabel(a.topologyMode)}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>OCP version</DescriptionListTerm>
                  <DescriptionListDescription>{a.ocpVersion}</DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Install method</DescriptionListTerm>
                  <DescriptionListDescription>
                    {INSTALL_LABEL[a.installMethod] ?? a.installMethod}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Storage</DescriptionListTerm>
                  <DescriptionListDescription>
                    {STORAGE_LABEL[a.storageProvider] ?? a.storageProvider}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Live migration</DescriptionListTerm>
                  <DescriptionListDescription>
                    {a.liveMigrationRequired && a.topologyMode !== 'sno'
                      ? 'In scope'
                      : 'Off or limited'}
                  </DescriptionListDescription>
                </DescriptionListGroup>
              </DescriptionList>
            </CardBody>
          </Card>
        </GridItem>
        <GridItem>
          <Card className="planner-review-panel" isCompact>
            <CardTitle>
              <Title headingLevel="h3" size="md">
                Capacity highlights
              </Title>
            </CardTitle>
            <CardBody>
              <DescriptionList isHorizontal isCompact>
                <DescriptionListGroup>
                  <DescriptionListTerm>Schedulable nodes</DescriptionListTerm>
                  <DescriptionListDescription>
                    {capacity.schedulableNodes}
                    {capacity.haSupported
                      ? ` (${capacity.haSchedulableNodes} after N−1 loss)`
                      : ''}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Effective VM vCPU</DescriptionListTerm>
                  <DescriptionListDescription>
                    {capacity.effectiveVmVCpus} full / {capacity.haEffectiveVmVCpus} HA
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Effective guest RAM</DescriptionListTerm>
                  <DescriptionListDescription>
                    {capacity.effectiveGuestRamGiB} GiB full / {capacity.haEffectiveGuestRamGiB} GiB
                    HA
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Storage capacity</DescriptionListTerm>
                  <DescriptionListDescription>{capacity.storageTiB} TiB</DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>Site pre-requisites</DescriptionListTerm>
                  <DescriptionListDescription>
                    {mandatoryTotal > 0
                      ? `${mandatoryDone} of ${mandatoryTotal} mandatory items complete`
                      : 'Open Pre-requisites to start the checklist'}
                  </DescriptionListDescription>
                </DescriptionListGroup>
              </DescriptionList>
              {mandatoryTotal > 0 && (
                <Button
                  variant="link"
                  isInline
                  className="pf-v6-u-mt-sm"
                  onClick={() => jumpToWizardStep('prerequisites')}
                >
                  {prereqsComplete ? 'Review pre-requisites' : 'Continue to Pre-requisites'}
                </Button>
              )}
            </CardBody>
          </Card>
        </GridItem>
      </Grid>

      {!plan.showAdvanced && (
        <div className="pf-v6-u-mb-lg">
          <PresetTransparencyCard />
        </div>
      )}

      {issues.length > 0 ? (
        <div className="planner-review-dashboard__issues pf-v6-u-mb-lg">
          {errors.length > 0 && (
            <Card className="planner-review-panel planner-review-panel--danger" isCompact>
              <CardTitle>
                <Title headingLevel="h3" size="md">
                  <ExclamationCircleIcon className="planner-review-panel__title-icon" />
                  {formatCount(errorCount, 'conflict', 'conflicts')}
                </Title>
              </CardTitle>
              <CardBody>
                <List className="planner-review-issue-list">
                  {errors.map((issue) => (
                    <ListItem key={issue.id}>
                      {issue.message}
                      {issue.sectionId && (
                        <>
                          {' '}
                          <Button
                            variant="link"
                            isInline
                            onClick={() =>
                              jumpToWizardStep(issue.sectionId!, issue.fieldId)
                            }
                          >
                            Fix in {sectionTitleForId(issue.sectionId)}
                          </Button>
                        </>
                      )}
                    </ListItem>
                  ))}
                </List>
              </CardBody>
            </Card>
          )}
          {warnings.length > 0 && (
            <Card className="planner-review-panel planner-review-panel--warning" isCompact>
              <CardTitle>
                <Title headingLevel="h3" size="md">
                  <ExclamationTriangleIcon className="planner-review-panel__title-icon" />
                  {formatCount(warningCount, 'warning', 'warnings')}
                </Title>
              </CardTitle>
              <CardBody>
                <List className="planner-review-issue-list">
                  {warnings.map((issue) => (
                    <ListItem key={issue.id}>
                      {issue.message}
                      {issue.sectionId && (
                        <>
                          {' '}
                          <Button
                            variant="link"
                            isInline
                            onClick={() =>
                              jumpToWizardStep(issue.sectionId!, issue.fieldId)
                            }
                          >
                            Fix in {sectionTitleForId(issue.sectionId)}
                          </Button>
                        </>
                      )}
                    </ListItem>
                  ))}
                </List>
              </CardBody>
            </Card>
          )}
        </div>
      ) : (
        <Alert
          variant={AlertVariant.success}
          title="No planning conflicts or warnings"
          className="pf-v6-u-mb-lg"
          isInline
        >
          The analyzer found no blockers. Continue to site pre-requisites, then the Execute runbook.
        </Alert>
      )}

      <Card className="planner-review-panel planner-review-panel--success" isCompact>
        <CardTitle>
          <Title headingLevel="h3" size="md">
            <CheckCircleIcon className="planner-review-panel__title-icon" />
            Good decisions
          </Title>
        </CardTitle>
        <CardBody>
          {goodDecisions.length > 0 ? (
            <div className="planner-review-decisions">
              {goodDecisions.map((item) => (
                <div key={item} className="planner-review-decision">
                  <CheckCircleIcon className="planner-review-decision__icon" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="pf-v6-u-m-0 pf-v6-u-color-200">
              Fill in more of the plan (topology, networking, storage, and hardware) to see positive
              checklist items here.
            </p>
          )}
        </CardBody>
      </Card>

      <Card className="planner-review-panel planner-review-panel--actions pf-v6-u-mt-lg" isCompact>
        <CardTitle>
          <Title headingLevel="h3" size="md">
            <ShareAltIcon className="planner-review-panel__title-icon" />
            Share &amp; handoff
          </Title>
        </CardTitle>
        <CardBody>
          <p className="pf-v6-u-mb-md pf-v6-u-color-200">
            Export a read-only link or download the customer handoff bundle when the plan is ready
            to share.
          </p>
          <Flex gap={{ default: 'gapSm' }} wrap="wrap">
            <FlexItem>
              <HandoffDownloadButton />
            </FlexItem>
            <FlexItem>
              <ReadOnlyShareButton />
            </FlexItem>
          </Flex>
        </CardBody>
      </Card>
    </div>
  );
}

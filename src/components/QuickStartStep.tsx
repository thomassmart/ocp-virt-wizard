import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionToggle,
  Alert,
  AlertActionLink,
  AlertVariant,
  Button,
  Flex,
  FlexItem,
  Label,
  LabelGroup,
  Title,
} from '@patternfly/react-core';
import { CopyIcon, DownloadIcon, ExternalLinkAltIcon } from '@patternfly/react-icons';
import { useCallback, useMemo, useState } from 'react';
import { docsUrl } from '@shared/content/docs';
import {
  buildImplementationPhases,
  countRunbookSteps,
  IMPLEMENTATION_RELATED_STEP_LABEL,
  phaseDocsCatalogPath,
  renderImplementationPlanMarkdown,
} from '@shared/implementationPlan';
import { areAllPrerequisitesComplete } from '@shared/prerequisites';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';
import { downloadText } from '../lib/downloadText';

const INSTALL_LABEL: Record<string, string> = {
  assisted: 'Assisted Installer',
  agent: 'Agent-based Installer',
  upi: 'UPI',
  ipi: 'IPI',
};

const STORAGE_LABEL: Record<string, string> = {
  'verified-csi': 'Verified CSI',
  odf: 'ODF',
  lvm: 'LVMS',
  'external-csi': 'Third-party SDS',
  other: 'Other / TBD',
};

export function QuickStartStep() {
  const { plan, jumpToWizardStep, setStatusMessage } = usePlan();
  const phases = useMemo(() => buildImplementationPhases(plan), [plan]);
  const markdown = useMemo(() => renderImplementationPlanMarkdown(plan), [plan]);
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  const prereqsComplete = areAllPrerequisitesComplete(plan);
  const meta = getWizardStepMeta('quick-start', plan.answers, plan.showAdvanced);
  const a = plan.answers;
  const [expanded, setExpanded] = useState<string[]>([]);

  const toggle = useCallback((id: string) => {
    setExpanded((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const expandAll = useCallback(() => {
    setExpanded(phases.map((p) => p.id));
  }, [phases]);

  const collapseAll = useCallback(() => {
    setExpanded([]);
  }, []);

  const copyMarkdown = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatusMessage('Quick Start runbook copied to clipboard');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [markdown, setStatusMessage]);

  const downloadMarkdown = useCallback(() => {
    downloadText(`${safeName}-quick-start.md`, markdown, 'text/markdown;charset=utf-8');
    setStatusMessage('Quick Start runbook downloaded');
  }, [safeName, markdown, setStatusMessage]);

  const totalSteps = countRunbookSteps(phases);
  const allExpanded = expanded.length === phases.length && phases.length > 0;

  return (
    <div className="planner-quick-start">
      <StepHeader index={meta?.index ?? 1} title="Quick Start" />

      <p className="planner-quick-start__intro">
        Ordered day-0 → day-2 phases generated from this plan’s answers (install method, connected
        vs disconnected, storage, networking). Expand a phase to work the steps, or jump to
        Pre-requisites, YAML, Diagrams, or LLD when you reach that work.
      </p>

      {!prereqsComplete && (
        <Alert
          variant={AlertVariant.warning}
          title="Site pre-requisites are not complete"
          className="planner-quick-start__alert"
          isInline
          actionLinks={
            <AlertActionLink onClick={() => jumpToWizardStep('prerequisites')}>
              Open Pre-requisites
            </AlertActionLink>
          }
        >
          Finish mandatory site readiness items on the Validate step before install day.
        </Alert>
      )}

      <LabelGroup
        className="planner-quick-start__snapshot"
        numLabels={8}
        aria-label="Plan summary"
      >
        <Label isCompact color="blue">
          {a.topologyMode}
        </Label>
        <Label isCompact>OCP {a.ocpVersion}</Label>
        <Label isCompact color="blue">
          {INSTALL_LABEL[a.installMethod] ?? a.installMethod}
        </Label>
        <Label isCompact>{STORAGE_LABEL[a.storageProvider] ?? a.storageProvider}</Label>
        {a.disconnectedInstall ? (
          <Label isCompact color="orange">
            Disconnected · oc-mirror
          </Label>
        ) : (
          <Label isCompact>Connected</Label>
        )}
        {(a.httpProxy.trim() || a.httpsProxy.trim()) && (
          <Label isCompact color="orange">
            Proxy
          </Label>
        )}
        <Label isCompact>
          Live migration:{' '}
          {a.liveMigrationRequired && a.topologyMode !== 'sno' ? 'required' : 'off / limited'}
        </Label>
      </LabelGroup>

      <Flex
        className="planner-quick-start__toolbar"
        justifyContent={{ default: 'justifyContentSpaceBetween' }}
        alignItems={{ default: 'alignItemsCenter' }}
        gap={{ default: 'gapMd' }}
      >
        <Flex gap={{ default: 'gapSm' }}>
          <FlexItem>
            <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyMarkdown()}>
              Copy runbook
            </Button>
          </FlexItem>
          <FlexItem>
            <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadMarkdown}>
              Download Markdown
            </Button>
          </FlexItem>
        </Flex>
        <Flex gap={{ default: 'gapSm' }} alignItems={{ default: 'alignItemsCenter' }}>
          <FlexItem className="planner-quick-start__meta">
            {phases.length} phases · {totalSteps} steps
          </FlexItem>
          <FlexItem>
            <Button
              variant="link"
              isInline
              onClick={allExpanded ? collapseAll : expandAll}
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </Button>
          </FlexItem>
        </Flex>
      </Flex>

      <Accordion
        isBordered
        asDefinitionList={false}
        headingLevel="h3"
        aria-label="Quick Start runbook phases"
        className="planner-quick-start__accordion"
      >
        {phases.map((phase, phaseIndex) => {
          const isOpen = expanded.includes(phase.id);
          const toggleId = `quick-start-toggle-${phase.id}`;
          const contentId = `quick-start-content-${phase.id}`;
          const docPath = phaseDocsCatalogPath(phase);
          const docHref = docPath ? docsUrl(a.ocpVersion, docPath) : undefined;
          let stepOffset = 0;
          for (let i = 0; i < phaseIndex; i++) {
            stepOffset += phases[i]!.steps.length;
          }

          return (
            <AccordionItem key={phase.id} isExpanded={isOpen}>
              <AccordionToggle id={toggleId} onClick={() => toggle(phase.id)}>
                <span className="planner-quick-start__toggle">
                  <span className="planner-quick-start__phase-num" aria-hidden="true">
                    {phaseIndex + 1}
                  </span>
                  <span className="planner-quick-start__toggle-text">
                    <span className="planner-quick-start__toggle-title">{phase.title}</span>
                    <span className="planner-quick-start__toggle-meta">
                      {phase.steps.length} step{phase.steps.length === 1 ? '' : 's'}
                    </span>
                  </span>
                </span>
              </AccordionToggle>
              <AccordionContent id={contentId} aria-labelledby={toggleId}>
                {(phase.relatedStepId || docHref) && (
                  <div className="planner-quick-start__phase-links">
                    {phase.relatedStepId && (
                      <Button
                        variant="link"
                        isInline
                        onClick={() => jumpToWizardStep(phase.relatedStepId!)}
                      >
                        Open {IMPLEMENTATION_RELATED_STEP_LABEL[phase.relatedStepId]}
                      </Button>
                    )}
                    {docHref && (
                      <Button
                        variant="link"
                        isInline
                        icon={<ExternalLinkAltIcon />}
                        iconPosition="right"
                        component="a"
                        href={docHref}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Related docs
                      </Button>
                    )}
                  </div>
                )}
                <ol
                  className="planner-quick-start__steps"
                  style={{ counterReset: `qs-step ${stepOffset}` }}
                >
                  {phase.steps.map((runbookStep) => (
                    <li key={runbookStep.title} className="planner-quick-start__step">
                      <Title headingLevel="h4" size="md" className="planner-quick-start__step-title">
                        {runbookStep.title}
                      </Title>
                      <ol className="planner-quick-start__substeps" type="a">
                        {runbookStep.substeps.map((sub) => (
                          <li key={sub.text}>
                            {sub.href ? (
                              <>
                                {sub.text}{' '}
                                <Button
                                  variant="link"
                                  isInline
                                  component="a"
                                  href={sub.href}
                                  target="_blank"
                                  rel="noreferrer"
                                  icon={<ExternalLinkAltIcon />}
                                  iconPosition="right"
                                >
                                  Open link
                                </Button>
                              </>
                            ) : (
                              sub.text
                            )}
                          </li>
                        ))}
                      </ol>
                    </li>
                  ))}
                </ol>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}

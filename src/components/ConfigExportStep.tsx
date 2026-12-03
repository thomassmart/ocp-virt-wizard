import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionToggle,
  Alert,
  AlertActionLink,
  Button,
  CodeBlock,
  CodeBlockCode,
  Flex,
  FlexItem,
  Label,
  LabelGroup,
} from '@patternfly/react-core';
import { CopyIcon, DownloadIcon } from '@patternfly/react-icons';
import JSZip from 'jszip';
import { useCallback, useMemo, useState } from 'react';
import { analyzePlan } from '@shared/planAnalysis';
import {
  buildConfigExportAreas,
  isClientConfigArea,
  isMergeConfigArea,
  renderAllConfigExport,
  type ConfigExportArea,
  type ConfigExportReadiness,
} from '@shared/configExport';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';

const READINESS_LABEL: Record<
  ConfigExportReadiness,
  { text: string; color: 'green' | 'orange' | 'grey' }
> = {
  ready: { text: 'Ready', color: 'green' },
  stub: { text: 'Stub', color: 'orange' },
  'not-exported': { text: 'Not exported', color: 'grey' },
};

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, content: string) {
  const type = filename.endsWith('.sh')
    ? 'text/x-shellscript;charset=utf-8'
    : filename.endsWith('.cli')
      ? 'text/plain;charset=utf-8'
      : 'text/yaml;charset=utf-8';
  downloadBlob(filename, new Blob([content], { type }));
}

async function buildConfigExportZip(areas: ConfigExportArea[]): Promise<Blob> {
  const zip = new JSZip();
  for (const area of areas) {
    zip.file(area.filename, area.content);
  }
  return zip.generateAsync({ type: 'blob' });
}

export function ConfigExportStep() {
  const { plan, setStatusMessage, jumpToWizardStep } = usePlan();
  const areas = useMemo(() => buildConfigExportAreas(plan), [plan]);
  const issues = useMemo(() => analyzePlan(plan), [plan]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const [zipOverride, setZipOverride] = useState(false);
  const upiScript = useMemo(
    () => areas.find((a) => a.id === 'upi-bootstrap'),
    [areas],
  );
  const [expanded, setExpanded] = useState<string[]>([]);
  const [zipping, setZipping] = useState(false);
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';

  const readyCount = useMemo(
    () => areas.filter((a) => a.readiness === 'ready').length,
    [areas],
  );
  const stubCount = useMemo(
    () => areas.filter((a) => a.readiness === 'stub').length,
    [areas],
  );

  const toggle = useCallback((id: string) => {
    setExpanded((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const expandAll = useCallback(() => {
    setExpanded(areas.map((a) => a.id));
  }, [areas]);

  const collapseAll = useCallback(() => {
    setExpanded([]);
  }, []);

  const copyArea = useCallback(
    async (area: ConfigExportArea) => {
      try {
        await navigator.clipboard.writeText(area.content);
        setStatusMessage(`${area.title} copied`);
      } catch {
        setStatusMessage('Could not copy — select the text and copy manually');
      }
    },
    [setStatusMessage],
  );

  const downloadArea = useCallback(
    (area: ConfigExportArea) => {
      downloadText(area.filename, area.content);
      setStatusMessage(`${area.filename} downloaded`);
    },
    [setStatusMessage],
  );

  const downloadAll = useCallback(async () => {
    if (areas.length === 0) return;
    if (errorCount > 0 && !zipOverride) return;
    setZipping(true);
    try {
      const blob = await buildConfigExportZip(areas);
      downloadBlob(`${safeName}-config-export.zip`, blob);
      setStatusMessage(
        upiScript
          ? `Downloaded ZIP with ${areas.length} files (YAML + UPI script)`
          : `Downloaded ZIP with ${areas.length} YAML file${areas.length === 1 ? '' : 's'}`,
      );
    } catch (e) {
      setStatusMessage(
        `ZIP download failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setZipping(false);
    }
  }, [areas, safeName, setStatusMessage, upiScript, errorCount, zipOverride]);

  const copyAll = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(renderAllConfigExport(plan));
      setStatusMessage('All YAML copied');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [plan, setStatusMessage]);

  const meta = getWizardStepMeta('config-export', plan.answers, plan.showAdvanced);
  const allExpanded = expanded.length === areas.length && areas.length > 0;

  return (
    <div className="planner-config-export">
      <StepHeader index={meta?.index ?? 1} title="Configuration export" />

      <p className="planner-config-export__intro">
        Generated manifests and helper scripts for this plan. Expand an area to review, copy, or
        download. Use <code>oc apply -f</code> for Ready YAML; merge-patch areas use{' '}
        <code>oc patch --type merge</code> instead.
      </p>

      <LabelGroup
        className="planner-config-export__legend"
        numLabels={4}
        aria-label="Export readiness legend"
      >
        <Label isCompact color="green">
          Ready — review before apply
        </Label>
        <Label isCompact color="orange">
          Stub — REPLACE_WITH placeholders
        </Label>
        <Label isCompact color="grey">
          Not exported — no artifact
        </Label>
      </LabelGroup>

      {errorCount > 0 && (
        <Alert
          variant="danger"
          isInline
          title="Planning conflicts block ZIP download"
          className="planner-config-export__alert"
          actionLinks={
            <AlertActionLink onClick={() => jumpToWizardStep('review')}>
              Go to Review
            </AlertActionLink>
          }
        >
          Resolve {errorCount} conflict{errorCount === 1 ? '' : 's'} on the Review step before
          downloading the ZIP bundle.
        </Alert>
      )}

      {upiScript && (
        <Alert
          className="planner-config-export__alert"
          variant="info"
          isInline
          title="UPI bootstrap script included"
          actionLinks={
            <>
              <AlertActionLink onClick={() => void copyArea(upiScript)}>
                Copy script
              </AlertActionLink>
              <AlertActionLink onClick={() => downloadArea(upiScript)}>
                Download script
              </AlertActionLink>
            </>
          }
        >
          Place <code>install-config.yaml</code>, <code>upi-bootstrap.sh</code>, and{' '}
          <code>pull-secret.json</code> in the same directory, then run{' '}
          <code>chmod +x upi-bootstrap.sh && ./upi-bootstrap.sh</code>.
        </Alert>
      )}

      {areas.length === 0 ? (
        <Alert variant="info" isInline title="No applyable YAML for the current plan" />
      ) : (
        <>
          <Flex
            className="planner-config-export__toolbar"
            justifyContent={{ default: 'justifyContentSpaceBetween' }}
            alignItems={{ default: 'alignItemsCenter' }}
            gap={{ default: 'gapMd' }}
          >
            <Flex gap={{ default: 'gapSm' }} flexWrap={{ default: 'wrap' }}>
              <FlexItem>
                <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyAll()}>
                  Copy all YAML
                </Button>
              </FlexItem>
              <FlexItem>
                <Button
                  variant="secondary"
                  icon={<DownloadIcon />}
                  onClick={() => void downloadAll()}
                  isLoading={zipping}
                  isDisabled={zipping || (errorCount > 0 && !zipOverride)}
                >
                  Download ZIP
                </Button>
              </FlexItem>
              {errorCount > 0 && (
                <FlexItem>
                  <Button variant="link" isInline onClick={() => setZipOverride(true)}>
                    Download anyway
                  </Button>
                </FlexItem>
              )}
              {upiScript && (
                <FlexItem>
                  <Button
                    variant="link"
                    isInline
                    icon={<DownloadIcon />}
                    onClick={() => downloadArea(upiScript)}
                  >
                    UPI script only
                  </Button>
                </FlexItem>
              )}
            </Flex>
            <Flex gap={{ default: 'gapSm' }} alignItems={{ default: 'alignItemsCenter' }}>
              <FlexItem className="planner-config-export__meta">
                {areas.length} areas · {readyCount} ready
                {stubCount > 0 ? ` · ${stubCount} stub` : ''}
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
            aria-label="Configuration export by area"
            className="planner-config-export__accordion"
          >
            {areas.map((area, areaIndex) => {
              const isOpen = expanded.includes(area.id);
              const toggleId = `config-export-toggle-${area.id}`;
              const contentId = `config-export-content-${area.id}`;
              const mergePatch = isMergeConfigArea(area);
              const readiness = READINESS_LABEL[area.readiness];

              return (
                <AccordionItem key={area.id} isExpanded={isOpen}>
                  <AccordionToggle id={toggleId} onClick={() => toggle(area.id)}>
                    <span className="planner-config-export__toggle">
                      <span className="planner-config-export__area-num" aria-hidden="true">
                        {areaIndex + 1}
                      </span>
                      <span className="planner-config-export__toggle-text">
                        <span className="planner-config-export__toggle-title">
                          {area.title}
                        </span>
                        <span className="planner-config-export__toggle-meta">
                          <Label color={readiness.color} isCompact>
                            {readiness.text}
                          </Label>
                          {mergePatch && (
                            <Label color="orange" isCompact>
                              Merge patch
                            </Label>
                          )}
                          <span className="planner-config-export__filename">{area.filename}</span>
                        </span>
                      </span>
                    </span>
                  </AccordionToggle>
                  <AccordionContent id={contentId} aria-labelledby={toggleId}>
                    {mergePatch && (
                      <Alert
                        className="planner-config-export__area-alert"
                        variant="warning"
                        isInline
                        title="Merge into existing resources"
                      >
                        Run these <code>oc patch --type merge</code> commands by hand. They update
                        only the fields shown — review the live resource spec first. Do not use{' '}
                        <code>oc apply -f</code> for these changes.
                      </Alert>
                    )}
                    {area.id === 'upi-bootstrap' && (
                      <Alert
                        className="planner-config-export__area-alert"
                        variant="info"
                        isInline
                        title="Run from the directory that contains install-config.yaml"
                      >
                        The script pauses if <code>install-config.yaml</code> is missing. It injects
                        the SSH key, injects the pull secret from <code>pull-secret.json</code> when
                        the YAML still has the placeholder, then creates ignition configs.
                      </Alert>
                    )}
                    {isClientConfigArea(area) && area.id === 'imageset-config' && (
                      <Alert
                        className="planner-config-export__area-alert"
                        variant="info"
                        isInline
                        title="oc-mirror input — do not oc apply"
                      >
                        Use this file with <code>oc mirror … --v2</code>. After mirroring, apply the
                        generated <code>working-dir/cluster-resources</code> to the cluster (not this
                        ImageSetConfiguration).
                      </Alert>
                    )}
                    {isClientConfigArea(area) &&
                      (area.id === 'install-config' || area.id === 'agent-config') && (
                        <Alert
                          className="planner-config-export__area-alert"
                          variant="info"
                          isInline
                          title="Agent-based Installer input — do not oc apply"
                        >
                          Place <code>install-config.yaml</code> and <code>agent-config.yaml</code> in
                          the same directory, replace pull-secret / SSH placeholders, then run{' '}
                          <code>openshift-install agent create image</code>. For disconnected
                          installs, set <code>imageDigestSources</code> from oc-mirror first.
                        </Alert>
                      )}
                    <div className="planner-config-export__area-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<CopyIcon />}
                        onClick={() => void copyArea(area)}
                      >
                        Copy
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<DownloadIcon />}
                        onClick={() => downloadArea(area)}
                      >
                        Download
                      </Button>
                    </div>
                    <CodeBlock className="planner-config-export__code">
                      <CodeBlockCode id={`config-export-code-${area.id}`}>
                        {area.content}
                      </CodeBlockCode>
                    </CodeBlock>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </>
      )}
    </div>
  );
}

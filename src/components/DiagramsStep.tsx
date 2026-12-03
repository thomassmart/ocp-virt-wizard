import {
  Alert,
  AlertVariant,
  Button,
  Card,
  CardBody,
  CodeBlock,
  CodeBlockCode,
  ExpandableSection,
  Flex,
  FlexItem,
  Spinner,
} from '@patternfly/react-core';
import { CopyIcon, DownloadIcon } from '@patternfly/react-icons';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { relevantDiagrams, type DiagramDef } from '@shared/diagrams';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function DiagramGalleryItem({
  diagram,
  mermaidSource,
  safeName,
  defaultExpanded,
}: {
  diagram: DiagramDef;
  mermaidSource: string;
  safeName: string;
  defaultExpanded: boolean;
}) {
  const { setStatusMessage } = usePlan();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, '');
  const renderId = `diagram-${diagram.id}-${reactId}`;

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;

    const run = async () => {
      setRendering(true);
      setError(null);
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'neutral',
          flowchart: { htmlLabels: false, curve: 'basis' },
        });
        const { svg } = await mermaid.render(renderId, mermaidSource);
        if (cancelled) return;
        if (hostRef.current) {
          hostRef.current.innerHTML = svg;
        }
        setRendering(false);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        if (hostRef.current) {
          hostRef.current.innerHTML = '';
        }
        setRendering(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [expanded, mermaidSource, renderId]);

  const copySource = async () => {
    try {
      await navigator.clipboard.writeText(mermaidSource);
      setStatusMessage(`${diagram.title}: Mermaid source copied`);
    } catch {
      setStatusMessage('Could not copy — expand source and copy manually');
    }
  };

  const downloadMmd = () => {
    downloadText(`${safeName}-${diagram.fileStem}.mmd`, mermaidSource);
    setStatusMessage(`${diagram.title}: Mermaid source downloaded`);
  };

  return (
    <ExpandableSection
      toggleText={diagram.title}
      isExpanded={expanded}
      onToggle={(_e, open) => setExpanded(open)}
      className="pf-v6-u-mb-md"
    >
      <p className="pf-v6-u-mb-md pf-v6-u-color-200">{diagram.description}</p>
      <Flex className="pf-v6-u-mb-md" gap={{ default: 'gapSm' }}>
        <FlexItem>
          <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copySource()}>
            Copy Mermaid
          </Button>
        </FlexItem>
        <FlexItem>
          <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadMmd}>
            Download .mmd
          </Button>
        </FlexItem>
      </Flex>

      {error && (
        <Alert variant={AlertVariant.danger} title="Could not render diagram" isInline className="pf-v6-u-mb-md">
          {error}
        </Alert>
      )}

      <Card isCompact>
        <CardBody className="architecture-diagram__canvas">
          {rendering && (
            <div className="pf-v6-u-text-align-center pf-v6-u-p-md">
              <Spinner size="lg" aria-label={`Rendering ${diagram.title}`} />
            </div>
          )}
          <div
            ref={hostRef}
            className="architecture-diagram__svg"
            hidden={rendering || Boolean(error)}
          />
        </CardBody>
      </Card>

      <ExpandableSection
        toggleText="Mermaid source"
        isExpanded={sourceOpen}
        onToggle={(_e, open) => setSourceOpen(open)}
        className="pf-v6-u-mt-md"
      >
        <CodeBlock>
          <CodeBlockCode id={`mermaid-source-${diagram.id}-${reactId}`}>{mermaidSource}</CodeBlockCode>
        </CodeBlock>
      </ExpandableSection>
    </ExpandableSection>
  );
}

export function DiagramsStep() {
  const { plan } = usePlan();
  const diagrams = useMemo(() => relevantDiagrams(plan), [plan]);
  const sources = useMemo(
    () => diagrams.map((d) => ({ diagram: d, source: d.render(plan) })),
    [diagrams, plan],
  );
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  const meta = getWizardStepMeta('diagrams', plan.answers, plan.showAdvanced);

  return (
    <div>
      <StepHeader index={meta?.index ?? 1} title="Diagrams" />

      {sources.length === 0 ? (
        <Alert variant={AlertVariant.info} title="No diagrams to show" isInline>
          Complete plan answers so relevant diagrams can be generated.
        </Alert>
      ) : (
        sources.map(({ diagram, source }, index) => (
          <DiagramGalleryItem
            key={diagram.id}
            diagram={diagram}
            mermaidSource={source}
            safeName={safeName}
            defaultExpanded={index === 0}
          />
        ))
      )}
    </div>
  );
}

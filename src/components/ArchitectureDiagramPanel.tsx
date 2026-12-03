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
  Title,
} from '@patternfly/react-core';
import { CopyIcon, DownloadIcon } from '@patternfly/react-icons';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { renderArchitectureMermaid } from '@shared/architectureDiagram';
import { usePlan } from '../hooks/usePlan';

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface Props {
  /** When true, omit the section title (caller supplies one). */
  compact?: boolean;
  /** Expose rendered SVG HTML for print/PDF callers. */
  onSvgChange?: (svgHtml: string | null) => void;
}

export function ArchitectureDiagramPanel({ compact, onSvgChange }: Props) {
  const { plan, setStatusMessage } = usePlan();
  const mermaidSource = useMemo(() => renderArchitectureMermaid(plan), [plan]);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, '');
  const renderId = `arch-mermaid-${reactId}`;

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      setRendering(true);
      setError(null);
      onSvgChange?.(null);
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
        onSvgChange?.(svg);
        setRendering(false);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        if (hostRef.current) {
          hostRef.current.innerHTML = '';
        }
        onSvgChange?.(null);
        setRendering(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [mermaidSource, renderId, onSvgChange]);

  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';

  const copySource = async () => {
    try {
      await navigator.clipboard.writeText(mermaidSource);
      setStatusMessage('Mermaid diagram source copied');
    } catch {
      setStatusMessage('Could not copy — expand source and copy manually');
    }
  };

  const downloadMmd = () => {
    downloadText(`${safeName}-architecture.mmd`, mermaidSource);
    setStatusMessage('Mermaid source downloaded');
  };

  return (
    <section className="architecture-diagram pf-v6-u-mb-lg" aria-label="Architecture diagram">
      {!compact && (
        <Title headingLevel="h3" size="lg" className="pf-v6-u-mb-sm">
          Architecture diagram
        </Title>
      )}
      <p className="pf-v6-u-mb-md pf-v6-u-color-200">
        High-level single-cluster view from current plan answers. Optional networks appear only when
        planned. Metro/Regional-DR sites are not drawn (multi-cluster).
      </p>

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
              <Spinner size="lg" aria-label="Rendering architecture diagram" />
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
        onToggle={(_e, expanded) => setSourceOpen(expanded)}
        className="pf-v6-u-mt-md"
      >
        <CodeBlock>
          <CodeBlockCode id={`mermaid-source-${reactId}`}>{mermaidSource}</CodeBlockCode>
        </CodeBlock>
      </ExpandableSection>
    </section>
  );
}

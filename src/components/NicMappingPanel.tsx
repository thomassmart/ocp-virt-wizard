import {
  Alert,
  Card,
  CardBody,
  CardTitle,
  ExpandableSection,
  Spinner,
  Title,
} from '@patternfly/react-core';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { renderNicMappingMermaid } from '@shared/architectureDiagram';
import { usePlan } from '../hooks/usePlan';

/** Live Mermaid NIC → construct map for the Networking step. */
export function NicMappingPanel() {
  const { plan } = usePlan();
  const mermaidSource = useMemo(() => renderNicMappingMermaid(plan), [plan]);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [sourceOpen, setSourceOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, '');
  const renderId = `nic-map-mermaid-${reactId}`;
  const hasNics = (plan.answers.nodeNics ?? []).length > 0;

  useEffect(() => {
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
        setError(e instanceof Error ? e.message : String(e));
        if (hostRef.current) hostRef.current.innerHTML = '';
        setRendering(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [mermaidSource, renderId]);

  return (
    <Card className="pf-v6-u-mb-lg" isCompact>
      <CardTitle>
        <Title headingLevel="h3" size="md">
          NIC → network construct map
        </Title>
      </CardTitle>
      <CardBody>
        <p className="pf-v6-u-mb-md pf-v6-u-color-200">
          Graphical view of baseboard, NIC classes, bonds, and constructs with CIDR / VLAN / VIP
          addressing from this plan (machine, storage, live migration, OVS, Multus, passthrough).
          Use this to align with network and platform teams.
        </p>
        {!hasNics && (
          <Alert
            variant="info"
            isInline
            title="Add NIC classes above to populate the map"
            className="pf-v6-u-mb-md"
          />
        )}
        {rendering && (
          <div className="pf-v6-u-mb-md">
            <Spinner size="md" aria-label="Rendering NIC map" />
          </div>
        )}
        {error && (
          <Alert variant="danger" isInline title="Could not render NIC map" className="pf-v6-u-mb-md">
            {error}
          </Alert>
        )}
        <div
          ref={hostRef}
          className="planner-nic-map-svg"
          aria-label="NIC to construct Mermaid diagram"
        />
        <ExpandableSection
          toggleText={sourceOpen ? 'Hide Mermaid source' : 'Show Mermaid source'}
          isExpanded={sourceOpen}
          onToggle={(_e, open) => setSourceOpen(open)}
          className="pf-v6-u-mt-md"
        >
          <pre className="pf-v6-u-font-size-sm" style={{ whiteSpace: 'pre-wrap' }}>
            {mermaidSource}
          </pre>
        </ExpandableSection>
      </CardBody>
    </Card>
  );
}

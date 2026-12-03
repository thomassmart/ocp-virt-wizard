import {
  Button,
  Checkbox,
  CodeBlock,
  CodeBlockCode,
  Flex,
  FlexItem,
} from '@patternfly/react-core';
import { DownloadIcon, PrintIcon } from '@patternfly/react-icons';
import { useCallback, useEffect, useState } from 'react';
import { renderLldMarkdown } from '@shared/lld';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { ArchitectureDiagramPanel } from './ArchitectureDiagramPanel';
import { StepHeader } from './StepHeader';
import { downloadText } from '../lib/downloadText';

export function LldStep() {
  const { plan, setStatusMessage } = usePlan();
  const [markdown, setMarkdown] = useState(() => renderLldMarkdown(plan));
  const [includeDiagramInPdf, setIncludeDiagramInPdf] = useState(true);
  const [diagramSvg, setDiagramSvg] = useState<string | null>(null);
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  const meta = getWizardStepMeta('lld', plan.answers, plan.showAdvanced);

  useEffect(() => {
    setMarkdown(renderLldMarkdown(plan));
  }, [plan]);

  const onSvgChange = useCallback((svg: string | null) => {
    setDiagramSvg(svg);
  }, []);

  const downloadLldMd = useCallback(() => {
    downloadText(`${safeName}-lld.md`, markdown, 'text/markdown;charset=utf-8');
    setStatusMessage('LLD Markdown downloaded');
  }, [safeName, markdown, setStatusMessage]);

  const downloadLldPdf = useCallback(() => {
    const w = window.open('', '_blank');
    if (!w) return;
    const escaped = markdown
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const diagramBlock =
      includeDiagramInPdf && diagramSvg
        ? `<section class="diagram"><h2>Architecture</h2>${diagramSvg}</section>`
        : '';
    w.document.write(`<!DOCTYPE html><html><head><title>${plan.name} — LLD</title>
      <style>
        body { font-family: "Red Hat Text", Helvetica, Arial, sans-serif; margin: 2rem; color: #151515; line-height: 1.45; }
        pre { white-space: pre-wrap; font-family: "Red Hat Mono", ui-monospace, monospace; font-size: 12px; }
        h1 { font-size: 1.5rem; }
        h2 { font-size: 1.2rem; margin-top: 1.5rem; }
        .diagram svg { max-width: 100%; height: auto; }
        @media print { body { margin: 0.5in; } }
      </style></head><body>
      <h1>OpenShift Virtualization POC — Light LLD</h1>
      ${diagramBlock}
      <h2>Document</h2>
      <pre>${escaped}</pre>
      <script>window.onload = () => { window.print(); }</script>
      </body></html>`);
    w.document.close();
  }, [diagramSvg, includeDiagramInPdf, markdown, plan.name]);

  return (
    <div>
      <StepHeader index={meta?.index ?? 1} title="LLD" />

      <p className="pf-v6-u-mb-md pf-v6-u-color-200">
        Light low-level design generated from plan answers. Advanced-gated fields use their current
        values even if Advanced was off while editing. For Mermaid galleries and deck visuals, open
        the <strong>Diagrams</strong> step.
      </p>

      <Flex className="pf-v6-u-mb-md" gap={{ default: 'gapSm' }} alignItems={{ default: 'alignItemsCenter' }}>
        <FlexItem>
          <Button icon={<DownloadIcon />} onClick={downloadLldMd}>
            Download Markdown
          </Button>
        </FlexItem>
        <FlexItem>
          <Button variant="secondary" icon={<PrintIcon />} onClick={downloadLldPdf}>
            Download PDF
          </Button>
        </FlexItem>
        <FlexItem>
          <Checkbox
            id="lld-include-diagram"
            label="Include architecture diagram in PDF"
            isChecked={includeDiagramInPdf}
            onChange={(_e, checked) => setIncludeDiagramInPdf(checked)}
          />
        </FlexItem>
      </Flex>

      <div className="planner-lld-diagram-capture" aria-hidden="true">
        <ArchitectureDiagramPanel compact onSvgChange={onSvgChange} />
      </div>

      <CodeBlock>
        <CodeBlockCode id="lld-preview">{markdown}</CodeBlockCode>
      </CodeBlock>
    </div>
  );
}

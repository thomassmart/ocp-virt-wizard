import {
  Button,
  CodeBlock,
  CodeBlockCode,
  Flex,
  FlexItem,
  Tab,
  Tabs,
  TabTitleText,
} from '@patternfly/react-core';
import { CopyIcon, DownloadIcon, SyncAltIcon } from '@patternfly/react-icons';
import { useCallback, useEffect, useState } from 'react';
import { renderHldPrompt } from '@shared/hldPrompt';
import { renderLlmPrompt } from '@shared/llmPrompt';
import { renderPitchPrompt } from '@shared/pitchPrompt';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';
import { downloadText } from '../lib/downloadText';

export function AiPromptsStep() {
  const { plan, setStatusMessage } = usePlan();
  const [activeTab, setActiveTab] = useState<string | number>(0);
  const [prompt, setPrompt] = useState(() => renderLlmPrompt(plan));
  const [pitchPrompt, setPitchPrompt] = useState(() => renderPitchPrompt(plan));
  const [hldPrompt, setHldPrompt] = useState(() => renderHldPrompt(plan));
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  const meta = getWizardStepMeta('ai-prompts', plan.answers, plan.showAdvanced);

  useEffect(() => {
    setPrompt(renderLlmPrompt(plan));
    setPitchPrompt(renderPitchPrompt(plan));
    setHldPrompt(renderHldPrompt(plan));
  }, [plan]);

  const regenerateLlm = useCallback(() => {
    setPrompt(renderLlmPrompt(plan));
    setStatusMessage('LLM prompt regenerated from current plan');
  }, [plan, setStatusMessage]);

  const copyLlm = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatusMessage('Prompt copied to clipboard');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [prompt, setStatusMessage]);

  const downloadLlm = useCallback(() => {
    downloadText(`${safeName}-llm-prompt.txt`, prompt);
    setStatusMessage('Prompt downloaded');
  }, [safeName, prompt, setStatusMessage]);

  const regeneratePitch = useCallback(() => {
    setPitchPrompt(renderPitchPrompt(plan));
    setStatusMessage('POC presentation prompt regenerated from current plan');
  }, [plan, setStatusMessage]);

  const copyPitch = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(pitchPrompt);
      setStatusMessage('POC presentation prompt copied to clipboard');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [pitchPrompt, setStatusMessage]);

  const downloadPitch = useCallback(() => {
    downloadText(`${safeName}-poc-presentation-prompt.txt`, pitchPrompt);
    setStatusMessage('POC presentation prompt downloaded');
  }, [safeName, pitchPrompt, setStatusMessage]);

  const regenerateHld = useCallback(() => {
    setHldPrompt(renderHldPrompt(plan));
    setStatusMessage('High-level design prompt regenerated from current plan');
  }, [plan, setStatusMessage]);

  const copyHld = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(hldPrompt);
      setStatusMessage('High-level design prompt copied to clipboard');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [hldPrompt, setStatusMessage]);

  const downloadHld = useCallback(() => {
    downloadText(`${safeName}-hld-prompt.txt`, hldPrompt);
    setStatusMessage('High-level design prompt downloaded');
  }, [safeName, hldPrompt, setStatusMessage]);

  return (
    <div>
      <StepHeader index={meta?.index ?? 1} title="AI prompts" />

      <p className="pf-v6-u-mb-md pf-v6-u-color-200">
        Optional Red Hat SA tools — paste into an LLM for architecture review, a sponsorship deck,
        or a customer-facing high-level design Google Doc. Not required for cluster bring-up;
        customer-facing deliverables live on{' '}
        <strong>LLD</strong> and <strong>Diagrams</strong>.
      </p>

      <Tabs
        activeKey={activeTab}
        onSelect={(_e, tabIndex) => setActiveTab(tabIndex)}
        aria-label="AI prompt types"
        className="pf-v6-u-mb-md"
      >
        <Tab eventKey={0} title={<TabTitleText>Technical review</TabTitleText>}>
          <p className="pf-v6-u-mb-md pf-v6-u-mt-md pf-v6-u-color-200">
            Establishes an OpenShift Virtualization / bare-metal expert persona and summarizes key
            plan decisions (not a full field dump).
          </p>
          <Flex className="pf-v6-u-mb-md" gap={{ default: 'gapSm' }}>
            <FlexItem>
              <Button icon={<SyncAltIcon />} onClick={regenerateLlm}>
                Generate / regenerate
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyLlm()}>
                Copy to clipboard
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadLlm}>
                Download .txt
              </Button>
            </FlexItem>
          </Flex>
          <CodeBlock>
            <CodeBlockCode id="llm-prompt-preview">{prompt}</CodeBlockCode>
          </CodeBlock>
        </Tab>
        <Tab eventKey={1} title={<TabTitleText>POC presentation</TabTitleText>}>
          <p className="pf-v6-u-mb-md pf-v6-u-mt-md pf-v6-u-color-200">
            Builds a sponsorship-oriented slide-deck prompt: journey and pre-requisites first, then
            architecture and networking (with Mermaid from this planner). Attach branding guides when
            you paste into an LLM.
          </p>
          <Flex className="pf-v6-u-mb-md" gap={{ default: 'gapSm' }}>
            <FlexItem>
              <Button icon={<SyncAltIcon />} onClick={regeneratePitch}>
                Generate / regenerate
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyPitch()}>
                Copy to clipboard
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadPitch}>
                Download .txt
              </Button>
            </FlexItem>
          </Flex>
          <CodeBlock>
            <CodeBlockCode id="pitch-prompt-preview">{pitchPrompt}</CodeBlockCode>
          </CodeBlock>
        </Tab>
        <Tab eventKey={2} title={<TabTitleText>High-level design</TabTitleText>}>
          <p className="pf-v6-u-mb-md pf-v6-u-mt-md pf-v6-u-color-200">
            Builds a customer-facing Google Doc HLD prompt: architecture, networking, storage,
            security, and day-2 (with Mermaid from this planner). Paste into an LLM that can create
            Google Docs and attach a branded Google Doc as the style guide.
          </p>
          <Flex className="pf-v6-u-mb-md" gap={{ default: 'gapSm' }}>
            <FlexItem>
              <Button icon={<SyncAltIcon />} onClick={regenerateHld}>
                Generate / regenerate
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyHld()}>
                Copy to clipboard
              </Button>
            </FlexItem>
            <FlexItem>
              <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadHld}>
                Download .txt
              </Button>
            </FlexItem>
          </Flex>
          <CodeBlock>
            <CodeBlockCode id="hld-prompt-preview">{hldPrompt}</CodeBlockCode>
          </CodeBlock>
        </Tab>
      </Tabs>
    </div>
  );
}

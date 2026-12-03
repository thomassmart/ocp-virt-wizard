import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionToggle,
  Button,
  Checkbox,
  Flex,
  FlexItem,
  HelperText,
  HelperTextItem,
  Label,
  Title,
} from '@patternfly/react-core';
import { CheckCircleIcon, CopyIcon, DownloadIcon } from '@patternfly/react-icons';
import { useCallback, useMemo, useState } from 'react';
import {
  areAllPrerequisitesComplete,
  buildPrerequisites,
  groupPrereqItemsByTopic,
  isPrereqCategoryComplete,
  isPrereqItemComplete,
  renderPrerequisitesMarkdown,
  renderPrerequisitesCsv,
  type PrereqItem,
  type PrereqSection,
} from '@shared/prerequisites';
import {
  prereqFailureMessagesForPlan,
  verifyPrereqItems,
  type PrereqVerification,
} from '@shared/prereqVerification';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';
import { StepHeader } from './StepHeader';

function downloadText(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PrerequisitesStep() {
  const { plan, setPrerequisiteCompleted, setStatusMessage } = usePlan();
  const sections = useMemo(() => buildPrerequisites(plan), [plan]);
  const markdown = useMemo(() => renderPrerequisitesMarkdown(plan), [plan]);
  const mandatoryDone = useMemo(() => areAllPrerequisitesComplete(plan), [plan]);
  const allItemIds = useMemo(
    () => sections.flatMap((s) => s.items.map((i) => i.id)),
    [sections],
  );
  const verification = useMemo(
    () => verifyPrereqItems(plan, allItemIds),
    [plan, allItemIds],
  );
  const failureMessages = useMemo(
    () => prereqFailureMessagesForPlan(plan, allItemIds),
    [plan, allItemIds],
  );
  const [expanded, setExpanded] = useState<string[]>(() =>
    sections.map((s) => s.id),
  );
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';

  const toggle = useCallback((id: string) => {
    setExpanded((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const copyAll = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatusMessage('Pre-requisites checklist copied');
    } catch {
      setStatusMessage('Could not copy — select the text and copy manually');
    }
  }, [markdown, setStatusMessage]);

  const downloadAll = useCallback(() => {
    downloadText(`${safeName}-prerequisites.md`, markdown);
    setStatusMessage('Pre-requisites checklist downloaded');
  }, [markdown, safeName, setStatusMessage]);

  const downloadCsv = useCallback(() => {
    const csv = renderPrerequisitesCsv(plan);
    downloadText(`${safeName}-prerequisites.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage('Pre-requisites CSV downloaded');
  }, [plan, safeName, setStatusMessage]);

  const meta = getWizardStepMeta('prerequisites', plan.answers, plan.showAdvanced);

  return (
    <div className="planner-prereqs">
      <StepHeader
        index={meta?.index ?? 1}
        title="Pre-requisites"
        titleAddon={
          mandatoryDone ? (
            <CheckCircleIcon
              className="pf-v6-u-ml-sm pf-v6-u-success-color-100"
              aria-label="Mandatory pre-requisites complete"
            />
          ) : undefined
        }
      />

      <Flex className="planner-prereqs__actions" gap={{ default: 'gapSm' }}>
        <FlexItem>
          <Button variant="secondary" icon={<CopyIcon />} onClick={() => void copyAll()}>
            Copy checklist
          </Button>
        </FlexItem>
        <FlexItem>
          <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadAll}>
            Download Markdown
          </Button>
        </FlexItem>
        <FlexItem>
          <Button variant="secondary" icon={<DownloadIcon />} onClick={downloadCsv}>
            Download CSV
          </Button>
        </FlexItem>
      </Flex>

      <Accordion
        isBordered
        asDefinitionList={false}
        headingLevel="h3"
        aria-label="Pre-requisites by priority"
        className="planner-prereqs__accordion"
      >
        {sections.map((section) => (
          <PrereqSectionPanel
            key={section.id}
            section={section}
            isOpen={expanded.includes(section.id)}
            onToggle={() => toggle(section.id)}
            planDone={isPrereqCategoryComplete(plan, section)}
            isItemComplete={(id) => isPrereqItemComplete(plan, id)}
            verification={verification}
            failureMessages={failureMessages}
            onItemChange={(id, checked) => {
              if (verification[id] && verification[id] !== 'manual') return;
              setPrerequisiteCompleted(id, checked);
            }}
          />
        ))}
      </Accordion>
    </div>
  );
}

function PrereqSectionPanel({
  section,
  isOpen,
  onToggle,
  planDone,
  isItemComplete,
  verification,
  failureMessages,
  onItemChange,
}: {
  section: PrereqSection;
  isOpen: boolean;
  onToggle: () => void;
  planDone: boolean;
  isItemComplete: (id: string) => boolean;
  verification: Record<string, PrereqVerification>;
  failureMessages: Record<string, string[]>;
  onItemChange: (id: string, checked: boolean) => void;
}) {
  const doneCount = section.items.filter((i) => isItemComplete(i.id)).length;
  const toggleId = `prereq-toggle-${section.id}`;
  const contentId = `prereq-content-${section.id}`;
  const groups = groupPrereqItemsByTopic(section.items);

  return (
    <AccordionItem isExpanded={isOpen}>
      <AccordionToggle id={toggleId} onClick={onToggle}>
        <span className="pf-v6-u-display-inline-flex pf-v6-u-align-items-center">
          {planDone && (
            <CheckCircleIcon
              className="pf-v6-u-mr-sm pf-v6-u-success-color-100"
              aria-label={`${section.title} complete`}
            />
          )}
          {section.title} ({doneCount}/{section.items.length})
        </span>
      </AccordionToggle>
      <AccordionContent id={contentId} aria-labelledby={toggleId}>
        <p className="planner-prereqs__section-desc">{section.description}</p>
        {groups.map((group) => (
          <div key={group.topic} className="planner-prereqs__topic">
            <Title headingLevel="h4" size="md" className="planner-prereqs__topic-title">
              {group.topic}
            </Title>
            <ul className="planner-prereqs__list">
              {group.items.map((prereq) => (
                <PrereqCheckRow
                  key={prereq.id}
                  prereq={prereq}
                  status={verification[prereq.id] ?? 'manual'}
                  isChecked={isItemComplete(prereq.id)}
                  failures={failureMessages[prereq.id] ?? []}
                  onChange={(checked) => onItemChange(prereq.id, checked)}
                />
              ))}
            </ul>
          </div>
        ))}
      </AccordionContent>
    </AccordionItem>
  );
}

function PrereqCheckRow({
  prereq,
  status,
  isChecked,
  failures,
  onChange,
}: {
  prereq: PrereqItem;
  status: PrereqVerification;
  isChecked: boolean;
  failures: string[];
  onChange: (checked: boolean) => void;
}) {
  const auto = status !== 'manual';

  return (
    <li className="planner-prereqs__item">
      <div className="planner-prereqs__item-row">
        <Checkbox
          id={`prereq-check-${prereq.id}`}
          label={prereq.text}
          isChecked={isChecked}
          isDisabled={auto}
          onChange={(_e, checked) => onChange(checked)}
        />
        {status === 'pass' && (
          <Label color="green" isCompact>
            Verified by planner
          </Label>
        )}
        {status === 'fail' && (
          <Label color="orange" isCompact>
            Needs attention
          </Label>
        )}
        <Label color="grey" isCompact>
          {prereq.owner}
        </Label>
      </div>
      {failures.length > 0 && (
        <HelperText className="planner-prereqs__item-help">
          {failures.slice(0, 2).map((msg) => (
            <HelperTextItem key={msg} variant="warning">
              {msg}
            </HelperTextItem>
          ))}
        </HelperText>
      )}
    </li>
  );
}

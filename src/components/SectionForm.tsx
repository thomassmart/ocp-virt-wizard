import { Fragment, useState } from 'react';
import { Alert, ExpandableSection, Form, FormSection, HelperText, HelperTextItem } from '@patternfly/react-core';
import type { FieldDef, SectionDef } from '@shared/content/types';
import { isFieldVisible, isSectionAvailable } from '@shared/lld';
import { NETWORK_CALC_FIELD_IDS } from '@shared/wizardVisibility';
import { topologyPresetLabel } from '@shared/presetBundle';
import { getWizardStepMeta } from '../lib/wizardSteps';
import { PlanField } from './PlanField';
import { TopologySummary } from './TopologySummary';
import { CapacitySummary } from './CapacitySummary';
import { NetworkCalculator } from './NetworkCalculator';
import { NicMappingPanel } from './NicMappingPanel';
import { AdvancedHiddenLabel, StepHeader } from './StepHeader';
import { AssumedDefaultsSummary } from './AssumedDefaultsSummary';
import { ThirdPartyStorageAlert } from './ThirdPartyStorageAlert';
import { PresetTransparencyCard } from './PresetTransparencyCard';
import { usePlan } from '../hooks/usePlan';

const HIDDEN_ADVANCED_SECTION_IDS = new Set([
  'virtualization',
  'observability',
  'security-lifecycle',
]);

interface Props {
  section: SectionDef;
}

interface FieldBlock {
  groupTitle?: string;
  fields: FieldDef[];
}

function buildBlocks(visible: FieldDef[]): FieldBlock[] {
  const blocks: FieldBlock[] = [];
  let current: FieldBlock = { fields: [] };

  const pushCurrent = () => {
    if (current.fields.length) blocks.push(current);
  };

  for (const field of visible) {
    if (field.groupId && field.groupTitle) {
      if (current.groupTitle !== field.groupTitle) {
        pushCurrent();
        current = { groupTitle: field.groupTitle, fields: [field] };
      } else {
        current.fields.push(field);
      }
    } else {
      if (current.groupTitle) {
        pushCurrent();
        current = { fields: [field] };
      } else {
        current.fields.push(field);
      }
    }
  }
  pushCurrent();
  return blocks;
}

function fieldPassesVisibility(
  field: FieldDef,
  section: SectionDef,
  answers: Plan['answers'],
  showAdvanced: boolean,
  expertExpanded: boolean,
): boolean {
  if (!isFieldVisible(field, answers, showAdvanced, expertExpanded)) return false;
  if (section.id === 'networking' && NETWORK_CALC_FIELD_IDS.has(field.id)) return false;
  return true;
}

type Plan = import('@shared/planSchema').Plan;

export function SectionForm({ section }: Props) {
  const { plan } = usePlan();
  const [expertExpanded, setExpertExpanded] = useState(false);
  const available = isSectionAvailable(section, plan.answers);

  const standardVisible = available
    ? section.fields.filter((f) =>
        fieldPassesVisibility(f, section, plan.answers, plan.showAdvanced, true) && !f.expert,
      )
    : [];

  const expertVisible = available
    ? section.fields.filter(
        (f) =>
          f.expert &&
          fieldPassesVisibility(f, section, plan.answers, plan.showAdvanced, expertExpanded),
      )
    : [];

  const hasExpertFields =
    plan.showAdvanced &&
    available &&
    section.fields.some(
      (f) =>
        f.expert &&
        isFieldVisible(f, plan.answers, plan.showAdvanced, true),
    );

  const visible = standardVisible;
  const hasRequired = visible.some((f) => f.required);
  const blocks = buildBlocks(visible);
  const expertBlocks = buildBlocks(expertVisible);
  const meta = getWizardStepMeta(section.id, plan.answers, plan.showAdvanced);
  const advancedHidden =
    !plan.showAdvanced &&
    available &&
    HIDDEN_ADVANCED_SECTION_IDS.has(section.id);

  const renderField = (field: FieldDef) => (
    <Fragment key={field.id}>
      <PlanField field={field} />
      {field.id === 'storageProvider' && plan.answers.storageProvider === 'lvm' && (
        <Alert
          variant="warning"
          isInline
          title="Live migration is not available with LVMS"
          className="pf-v6-u-mb-md"
        >
          LVMS is node-local storage and does not provide ReadWriteMany (RWX). Live migration of
          VMs across nodes is not available with this storage approach.
        </Alert>
      )}
      {field.id === 'thirdPartyStorageVendor' && (
        <ThirdPartyStorageAlert vendor={plan.answers.thirdPartyStorageVendor} />
      )}
    </Fragment>
  );

  const renderBlocks = (blockList: FieldBlock[], keyPrefix: string) =>
    blockList.map((block, idx) => {
      const fields = block.fields.map(renderField);
      if (block.groupTitle) {
        return (
          <FormSection key={`${keyPrefix}-${idx}-${block.groupTitle}`} title={block.groupTitle}>
            {fields}
          </FormSection>
        );
      }
      return <Fragment key={`${keyPrefix}-${idx}`}>{fields}</Fragment>;
    });

  return (
    <Form>
      <StepHeader
        index={meta?.index ?? 1}
        title={section.title}
        labels={advancedHidden ? <AdvancedHiddenLabel /> : undefined}
      />
      {!available && section.minOcpVersion && (
        <Alert
          variant="info"
          isInline
          title={`Requires OpenShift ${section.minOcpVersion} or later`}
          className="pf-v6-u-mb-md"
        >
          This section is officially supported starting with OpenShift {section.minOcpVersion}.
          This plan targets {plan.answers.ocpVersion}. Change{' '}
          <strong>Target OpenShift version</strong> on the Engagement step to{' '}
          {section.minOcpVersion}+ to configure these fields.
        </Alert>
      )}
      {section.id === 'networking' && <NetworkCalculator />}
      {hasRequired && (
        <HelperText className="pf-v6-u-mb-md">
          <HelperTextItem>Fields marked with * are required.</HelperTextItem>
        </HelperText>
      )}
      {section.id === 'capacity' && <CapacitySummary />}
      {advancedHidden && (
        <Alert
          variant="info"
          isInline
          title="Assumed defaults from topology preset"
          className="pf-v6-u-mb-md"
        >
          Values below come from the <strong>{topologyPresetLabel(plan.answers.topologyMode)}</strong>{' '}
          topology preset.
          Turn on <strong>Advanced</strong> in the toolbar to customize virtualization,
          observability, and lifecycle settings.
          <AssumedDefaultsSummary answers={plan.answers} />
        </Alert>
      )}
      {available && visible.length === 0 && section.fields.length > 0 && !advancedHidden && (
        <Alert
          variant="info"
          isInline
          title="Assumed defaults — enable Advanced to review"
          className="pf-v6-u-mb-md"
        >
          This section uses the easiest architecture defaults for your topology. Turn on{' '}
          <strong>Advanced</strong> in the toolbar to change these settings.
        </Alert>
      )}
      {renderBlocks(blocks, 'std')}
      {(section.id === 'networking' ||
        (section.id === 'storage' && plan.answers.storageNetworkPlanned)) && (
        <NicMappingPanel />
      )}
      {hasExpertFields && (
        <ExpandableSection
          toggleText="Expert"
          onToggle={(_event, expanded) => setExpertExpanded(expanded)}
          isExpanded={expertExpanded}
          className="pf-v6-u-mt-md"
        >
          {renderBlocks(expertBlocks, 'exp')}
        </ExpandableSection>
      )}
      {section.id === 'topology' && !plan.showAdvanced && <PresetTransparencyCard className="pf-v6-u-mb-md" />}
      {section.id === 'topology' && <TopologySummary />}
    </Form>
  );
}

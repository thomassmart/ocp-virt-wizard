import { Checkbox, Flex, FlexItem, HelperText, HelperTextItem, Title } from '@patternfly/react-core';
import { DOC_PATHS, docsUrl } from '@shared/content/docs';
import {
  OPERATOR_HUB_NOTE,
  operatorToggleAnswerPatch,
  operatorToggleDisabledReason,
  operatorsByTier,
  type OperatorTier,
  type PocOperatorId,
} from '@shared/operators';
import { usePlan } from '../hooks/usePlan';

const TIER_LABELS: Record<OperatorTier, string> = {
  required: 'Required',
  recommended: 'Recommended',
  optional: 'Optional',
};

export function OperatorsChecklistField() {
  const { plan, setAnswers } = usePlan();
  const selected = new Set(plan.answers.selectedOperators ?? []);
  const ocpVersion = plan.answers.ocpVersion;
  const showExpert = plan.showAdvanced;

  const toggle = (id: PocOperatorId, checked: boolean) => {
    if (operatorToggleDisabledReason(id, plan.answers)) return;
    setAnswers(operatorToggleAnswerPatch(id, checked, plan.answers));
  };

  const tiers: OperatorTier[] = ['required', 'recommended', 'optional'];

  return (
    <Flex direction={{ default: 'column' }} gap={{ default: 'gapMd' }}>
      {tiers.map((tier) => {
        const ops = operatorsByTier(tier).filter((op) => !op.expert || showExpert);
        if (!ops.length) return null;
        return (
          <FlexItem key={tier}>
            <Title headingLevel="h4" size="md" className="pf-v6-u-mb-sm">
              {TIER_LABELS[tier]}
            </Title>
            <Flex direction={{ default: 'column' }} gap={{ default: 'gapSm' }}>
              {ops.map((op) => {
                const disabledReason = operatorToggleDisabledReason(op.id, plan.answers);
                const description = disabledReason
                  ? `${op.description} (${disabledReason})`
                  : op.id === 'mtv'
                    ? `${op.description} Toggling also sets MTV migration in scope for the plan.`
                    : op.description;
                return (
                  <FlexItem key={op.id}>
                    <Checkbox
                      id={`operator-${op.id}`}
                      label={
                        op.docsPath ? (
                          <span>
                            {op.label}
                            {op.expert ? ' (Expert)' : ''}
                            {' — '}
                            <a
                              href={docsUrl(ocpVersion, DOC_PATHS[op.docsPath])}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                            >
                              Docs
                            </a>
                          </span>
                        ) : (
                          op.label
                        )
                      }
                      description={description}
                      isChecked={selected.has(op.id)}
                      isDisabled={Boolean(disabledReason)}
                      onChange={(_e, checked) => toggle(op.id, checked)}
                    />
                  </FlexItem>
                );
              })}
            </Flex>
          </FlexItem>
        );
      })}
      <FlexItem>
        <HelperText>
          <HelperTextItem>{OPERATOR_HUB_NOTE}</HelperTextItem>
        </HelperText>
      </FlexItem>
    </Flex>
  );
}

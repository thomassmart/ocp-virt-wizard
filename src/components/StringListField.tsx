import { Button, FormHelperText, HelperText, HelperTextItem, TextInput } from '@patternfly/react-core';
import { MinusCircleIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';
import type { FieldDef } from '@shared/content/types';
import {
  POC_GOALS_MAX,
  type PlanAnswers,
  type PocGoal,
} from '@shared/planSchema';
import { usePlan } from '../hooks/usePlan';

interface Props {
  field: FieldDef;
}

function emptyGoal(): PocGoal {
  return { factor: '', metric: '' };
}

function asPocGoals(value: unknown): PocGoal[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (item && typeof item === 'object' && 'factor' in item) {
      const rec = item as PocGoal;
      return { factor: rec.factor ?? '', metric: rec.metric ?? '' };
    }
    return { factor: typeof item === 'string' ? item : '', metric: '' };
  });
}

export function StringListField({ field }: Props) {
  const { plan, setAnswer } = usePlan();
  const max = field.max ?? POC_GOALS_MAX;
  const items = asPocGoals(plan.answers[field.id]);

  const update = (next: PocGoal[]) => {
    setAnswer(field.id, next as PlanAnswers[typeof field.id]);
  };

  const atMax = items.length >= max;

  return (
    <div className="planner-htpasswd-table">
      {atMax && (
        <FormHelperText className="pf-v6-u-mb-sm">
          <HelperText>
            <HelperTextItem>Maximum of {max} factors. Remove one to add another.</HelperTextItem>
          </HelperText>
        </FormHelperText>
      )}
      <Table variant="compact" aria-label={field.label}>
        <Thead>
          <Tr>
            <Th width={50}>Factor</Th>
            <Th width={40}>Metric</Th>
            <Th width={10}>
              <span className="pf-v6-u-screen-reader">Actions</span>
            </Th>
          </Tr>
        </Thead>
        <Tbody>
          {items.length === 0 ? (
            <Tr>
              <Td colSpan={3}>
                <span className="pf-v6-u-color-200">
                  No factors yet. Add 3–5 Critical Success Factors with a measurable metric.
                </span>
              </Td>
            </Tr>
          ) : (
            items.map((item, index) => (
              <Tr key={index}>
                <Td dataLabel="Factor">
                  <TextInput
                    id={`${field.id}-factor-${index}`}
                    value={item.factor}
                    onChange={(_e, v) => {
                      const next = [...items];
                      next[index] = { ...item, factor: v };
                      update(next);
                    }}
                    placeholder={
                      index === 0
                        ? field.placeholder ?? 'Live-migrate production-like VMs without downtime'
                        : undefined
                    }
                    aria-label={`${field.label} ${index + 1} factor`}
                  />
                </Td>
                <Td dataLabel="Metric">
                  <TextInput
                    id={`${field.id}-metric-${index}`}
                    value={item.metric}
                    onChange={(_e, v) => {
                      const next = [...items];
                      next[index] = { ...item, metric: v };
                      update(next);
                    }}
                    placeholder={index === 0 ? '5 VMs, 0 unplanned downtime' : undefined}
                    aria-label={`${field.label} ${index + 1} metric`}
                  />
                </Td>
                <Td dataLabel="Actions" className="pf-v6-u-text-align-right">
                  <Button
                    variant="plain"
                    icon={<MinusCircleIcon />}
                    aria-label={`Remove ${field.label} ${index + 1}`}
                    onClick={() => update(items.filter((_, i) => i !== index))}
                  />
                </Td>
              </Tr>
            ))
          )}
        </Tbody>
      </Table>
      <Button
        variant="link"
        icon={<PlusCircleIcon />}
        isDisabled={atMax}
        onClick={() => update([...items, emptyGoal()])}
        className="pf-v6-u-mt-sm"
      >
        Add factor
      </Button>
    </div>
  );
}

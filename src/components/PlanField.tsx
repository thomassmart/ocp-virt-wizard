import { useEffect, useRef, type ReactNode } from 'react';
import {
  Checkbox,
  Flex,
  FlexItem,
  FormHelperText,
  FormSelect,
  FormSelectOption,
  HelperText,
  HelperTextItem,
  Label,
  Radio,
  TextArea,
  TextInput,
} from '@patternfly/react-core';
import { resolveFieldCopy } from '@shared/content/fieldCopy';
import type { FieldDef } from '@shared/content/types';
import { bondSelectOptions } from '@shared/nicBonds';
import type { PlanAnswers } from '@shared/planSchema';
import { isEmptyRequired, isInvalidNumber } from '@shared/stepStatus';
import { FieldWithTooltip } from './FieldWithTooltip';
import { CpuSearchField } from './CpuSearchField';
import { HtpasswdGroupsField } from './HtpasswdGroupsField';
import { HtpasswdUsersField } from './HtpasswdUsersField';
import { AgentHostsField } from './AgentHostsField';
import { NodeDisksField } from './NodeDisksField';
import { NodeNicsField } from './NodeNicsField';
import { OperatorsChecklistField } from './OperatorsChecklistField';
import { StringListField } from './StringListField';
import { usePlan } from '../hooks/usePlan';

interface Props {
  field: FieldDef;
}

export function PlanField({ field }: Props) {
  const { plan, setAnswer, focusFieldId, clearFocusField } = usePlan();
  const fieldRef = useRef<HTMLDivElement>(null);
  const displayField: FieldDef = { ...field, ...resolveFieldCopy(field, plan.answers) };
  const value = plan.answers[field.id];
  const ocpVersion = plan.answers.ocpVersion;
  const missing = isEmptyRequired(field, value);
  const numberInvalid = field.type === 'number' && isInvalidNumber(field, value);
  const showError = missing || numberInvalid;

  useEffect(() => {
    if (focusFieldId === field.id && fieldRef.current) {
      fieldRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const input = fieldRef.current.querySelector<HTMLElement>(
        'input, textarea, select, button',
      );
      input?.focus();
      clearFocusField();
    }
  }, [focusFieldId, field.id, clearFocusField]);

  const onChange = (next: unknown) => {
    setAnswer(field.id, next as PlanAnswers[typeof field.id]);
  };

  let control: ReactNode;

  switch (field.type) {
    case 'boolean':
      control = (
        <Checkbox
          id={field.id}
          label={field.checkboxLabel ?? displayField.label}
          isChecked={Boolean(value)}
          onChange={(_e, checked) => onChange(checked)}
        />
      );
      break;
    case 'textarea':
      control = (
        <TextArea
          id={field.id}
          value={String(value ?? '')}
          onChange={(_e, v) => onChange(v)}
          placeholder={field.placeholder}
          rows={4}
          aria-label={displayField.label}
          isRequired={field.required}
          validated={showError ? 'error' : 'default'}
        />
      );
      break;
    case 'number':
      control = (
        <TextInput
          id={field.id}
          type="number"
          value={Number(value)}
          min={field.min}
          max={field.max}
          onChange={(_e, v) => onChange(Number(v))}
          aria-label={displayField.label}
          isRequired={field.required}
          validated={showError ? 'error' : 'default'}
        />
      );
      break;
    case 'select':
    case 'bond-select': {
      const options =
        field.type === 'bond-select' && field.bondRole
          ? bondSelectOptions(plan.answers.nodeNics, field.bondRole)
          : (field.options ?? []);
      const noBonds =
        field.type === 'bond-select' &&
        field.bondRole &&
        options.filter((o) => o.value).length === 0;
      control = (
        <Flex direction={{ default: 'column' }} spaceItems={{ default: 'spaceItemsXs' }}>
          <FlexItem>
            <FormSelect
              id={field.id}
              value={String(value ?? '')}
              onChange={(_e, v) => onChange(v)}
              aria-label={displayField.label}
              isRequired={field.required}
              validated={showError ? 'error' : 'default'}
              isDisabled={Boolean(noBonds)}
            >
              {options.map((opt) => (
                <FormSelectOption
                  key={opt.value || '__empty__'}
                  value={opt.value}
                  label={opt.badge ? `${opt.label} (${opt.badge})` : opt.label}
                  isDisabled={opt.disabled}
                />
              ))}
            </FormSelect>
          </FlexItem>
          {noBonds && (
            <FlexItem>
              <HelperText>
                <HelperTextItem variant="indeterminate">
                  No bonds with the {field.bondRole} role yet. On Networking, add a NIC class,
                  check that role, and set a bond group name.
                </HelperTextItem>
              </HelperText>
            </FlexItem>
          )}
        </Flex>
      );
      break;
    }
    case 'radio':
      control = (
        <Flex direction={{ default: 'column' }} spaceItems={{ default: 'spaceItemsSm' }} role="radiogroup">
          {(field.options ?? []).map((opt) => (
            <Flex
              key={opt.value}
              alignItems={{ default: 'alignItemsCenter' }}
              spaceItems={{ default: 'spaceItemsSm' }}
              flexWrap={{ default: 'nowrap' }}
            >
              <FlexItem>
                <Radio
                  id={`${field.id}-${opt.value}`}
                  name={field.id}
                  label={opt.label}
                  isChecked={value === opt.value}
                  isDisabled={opt.disabled}
                  onChange={() => {
                    if (!opt.disabled) onChange(opt.value);
                  }}
                />
              </FlexItem>
              {opt.badge && (
                <FlexItem>
                  <Label color="grey">{opt.badge}</Label>
                </FlexItem>
              )}
            </Flex>
          ))}
        </Flex>
      );
      break;
    case 'cpu-search':
      control = (
        <CpuSearchField
          id={field.id}
          label={displayField.label}
          isRequired={field.required}
          validated={showError ? 'error' : 'default'}
        />
      );
      break;
    case 'disk-list':
      control = <NodeDisksField />;
      break;
    case 'nic-list':
      control = <NodeNicsField />;
      break;
    case 'agent-host-list':
      control = <AgentHostsField />;
      break;
    case 'string-list':
      control = <StringListField field={displayField} />;
      break;
    case 'htpasswd-groups':
      control = <HtpasswdGroupsField />;
      break;
    case 'htpasswd-users':
      control = <HtpasswdUsersField />;
      break;
    case 'operator-checklist':
      control = <OperatorsChecklistField />;
      break;
    default:
      control = (
        <TextInput
          id={field.id}
          value={String(value ?? '')}
          onChange={(_e, v) => onChange(v)}
          placeholder={field.placeholder}
          aria-label={displayField.label}
          isRequired={field.required}
          validated={showError ? 'error' : 'default'}
        />
      );
  }

  return (
    <div ref={fieldRef} className="planner-field">
      <FieldWithTooltip field={displayField} ocpVersion={ocpVersion}>
        {control}
        {showError && (
          <FormHelperText>
            <HelperText>
              <HelperTextItem variant="error">
                {numberInvalid
                  ? `Enter a number${field.min !== undefined ? ` ≥ ${field.min}` : ''}${field.max !== undefined ? ` and ≤ ${field.max}` : ''}`
                  : 'Required'}
              </HelperTextItem>
            </HelperText>
          </FormHelperText>
        )}
      </FieldWithTooltip>
    </div>
  );
}

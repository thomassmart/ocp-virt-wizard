import { useRef, type ReactNode } from 'react';
import {
  FormGroup,
  FormGroupLabelHelp,
  FormHelperText,
  HelperText,
  HelperTextItem,
  Popover,
} from '@patternfly/react-core';
import { docsUrl } from '@shared/content/docs';
import type { FieldDef } from '@shared/content/types';

interface Props {
  field: FieldDef;
  ocpVersion: string;
  children: ReactNode;
}

export function FieldWithTooltip({ field, ocpVersion, children }: Props) {
  const helpRef = useRef<HTMLButtonElement>(null);
  const link =
    field.docsUrl || (field.docsPath ? docsUrl(ocpVersion, field.docsPath) : undefined);

  const body = (
    <div>
      <p>{field.tooltip}</p>
      {link && (
        <p style={{ marginTop: '0.75rem' }}>
          <a href={link} target="_blank" rel="noopener noreferrer">
            Read documentation
          </a>
        </p>
      )}
      {field.exportHint && (
        <FormHelperText>
          <HelperText>
            <HelperTextItem variant="indeterminate">
              Future export: {field.exportHint.replace('future:', '')}
            </HelperTextItem>
          </HelperText>
        </FormHelperText>
      )}
    </div>
  );

  return (
    <FormGroup
      label={field.label}
      fieldId={field.id}
      isRequired={field.required}
      labelHelp={
        <Popover headerContent={field.label} bodyContent={body} position="right">
          <FormGroupLabelHelp aria-label={`More info about ${field.label}`} ref={helpRef} />
        </Popover>
      }
    >
      {field.plainLabel && (
        <FormHelperText className="pf-v6-u-mb-sm">
          <HelperText>
            <HelperTextItem>{field.plainLabel}</HelperTextItem>
          </HelperText>
        </FormHelperText>
      )}
      {children}
    </FormGroup>
  );
}

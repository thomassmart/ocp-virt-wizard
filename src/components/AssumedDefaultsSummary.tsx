import { DescriptionList, DescriptionListDescription, DescriptionListGroup, DescriptionListTerm } from '@patternfly/react-core';
import { assumedDefaultsSummary } from '@shared/presetBundle';
import type { PlanAnswers } from '@shared/planSchema';

interface Props {
  answers: PlanAnswers;
}

export function AssumedDefaultsSummary({ answers }: Props) {
  const rows = assumedDefaultsSummary(answers);
  return (
    <DescriptionList isCompact className="pf-v6-u-mb-md">
      {rows.map((row) => (
        <DescriptionListGroup key={row.label}>
          <DescriptionListTerm>{row.label}</DescriptionListTerm>
          <DescriptionListDescription>{row.value}</DescriptionListDescription>
        </DescriptionListGroup>
      ))}
    </DescriptionList>
  );
}

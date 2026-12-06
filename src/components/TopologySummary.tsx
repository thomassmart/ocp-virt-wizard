import { DescriptionList, DescriptionListDescription, DescriptionListGroup, DescriptionListTerm } from '@patternfly/react-core';
import { topologySummary } from '@shared/topology';
import { usePlan } from '../hooks/usePlan';

export function TopologySummary() {
  const { plan } = usePlan();
  const rows = topologySummary(plan.answers);

  return (
    <DescriptionList isHorizontal isCompact className="pf-v6-u-mt-md pf-v6-u-mb-lg">
      {rows.map((row) => (
        <DescriptionListGroup key={row.label}>
          <DescriptionListTerm>{row.label}</DescriptionListTerm>
          <DescriptionListDescription>{row.value}</DescriptionListDescription>
        </DescriptionListGroup>
      ))}
    </DescriptionList>
  );
}

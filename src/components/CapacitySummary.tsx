import { Alert, Card, CardBody, CardTitle, Title } from '@patternfly/react-core';
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table';
import { capacityComparisonRows, computeCapacity } from '@shared/capacity';
import { usePlan } from '../hooks/usePlan';

export function CapacitySummary() {
  const { plan } = usePlan();
  const c = computeCapacity(plan.answers);
  const rows = capacityComparisonRows(plan.answers);

  return (
    <Card className="capacity-summary">
      <CardTitle>
        <Title headingLevel="h3" size="md">
          Capacity comparison
        </Title>
      </CardTitle>
      <CardBody>
        <p className="pf-v6-u-mb-md pf-v6-u-color-200">
          <strong>Full capacity</strong> is the aggregate of schedulable resources that can run
          workloads. <strong>HA capacity</strong> is what remains after losing one schedulable node
          (N−1). Effective VM vCPU and guest memory apply the platform reserve and density ratios
          from OpenShift Virtualization (allocation ratio {c.vmiCpuAllocationRatio}:1, memory{' '}
          {c.memoryOvercommitPercentage}%, reserve {c.platformReservedPercent}%).
        </p>

        <Table aria-label="Full vs HA cluster capacity" variant="compact">
          <Thead>
            <Tr>
              <Th width={40}>Metric</Th>
              <Th width={30}>Full capacity</Th>
              <Th width={30}>HA capacity</Th>
            </Tr>
          </Thead>
          <Tbody>
            {rows.map((row) => (
              <Tr key={row.metric}>
                <Td dataLabel="Metric">
                  <strong>{row.metric}</strong>
                </Td>
                <Td dataLabel="Full capacity">{row.full}</Td>
                <Td dataLabel="HA capacity">{row.ha}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>

        <Alert
          variant={c.haSupported ? 'info' : 'warning'}
          isInline
          title={c.haNote}
          className="pf-v6-u-mt-md"
        />
      </CardBody>
    </Card>
  );
}

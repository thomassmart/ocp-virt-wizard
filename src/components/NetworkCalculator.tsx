import {
  Alert,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  FormGroup,
  FormGroupLabelHelp,
  Gallery,
  GalleryItem,
  Grid,
  GridItem,
  Label,
  Popover,
  TextInput,
  Title,
} from '@patternfly/react-core';
import { CheckCircleIcon, ExclamationCircleIcon } from '@patternfly/react-icons';
import { useMemo, useRef, type ReactNode } from 'react';
import {
  calculateNetworkPlan,
  DEFAULT_HOST_PREFIX,
  OVN_RESERVED_NETWORKS,
} from '@shared/networkCalculator';
import { usePlan } from '../hooks/usePlan';

function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

function HelpPopover({
  header,
  body,
  ariaLabel,
}: {
  header: string;
  body: ReactNode;
  ariaLabel: string;
}) {
  const helpRef = useRef<HTMLButtonElement>(null);
  return (
    <Popover headerContent={header} bodyContent={body} position="right">
      <FormGroupLabelHelp aria-label={ariaLabel} ref={helpRef} />
    </Popover>
  );
}

const calculatorHelp = (
  <div className="network-calc-help">
    <p>
      Estimates OVN-Kubernetes capacity using host prefix /{DEFAULT_HOST_PREFIX} (OpenShift
      default). Usable addresses exclude network and broadcast; pods-per-node uses 2
      <sup>(32−hostPrefix)</sup> − 4.
    </p>
    <p className="pf-v6-u-mt-md pf-v6-u-font-weight-bold">OVN-Kubernetes reserved networks</p>
    <p>These ranges must not overlap your cluster, service, or machine networks:</p>
    <ul>
      {OVN_RESERVED_NETWORKS.map((n) => (
        <li key={n.cidr}>
          {n.name}: <code>{n.cidr}</code>
        </li>
      ))}
    </ul>
  </div>
);

function Stat({
  label,
  value,
  hint,
  emphasize,
}: {
  label: string;
  value: string;
  hint?: string;
  emphasize?: 'success' | 'danger';
}) {
  return (
    <Card isCompact isPlain className="network-calc-stat-card">
      <CardBody>
        <div className="network-calc-stat__label">{label}</div>
        <div
          className={[
            'network-calc-stat__value',
            emphasize === 'success' && 'network-calc-stat__value--success',
            emphasize === 'danger' && 'network-calc-stat__value--danger',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {value}
        </div>
        {hint && <div className="network-calc-stat__hint">{hint}</div>}
      </CardBody>
    </Card>
  );
}

export function NetworkCalculator() {
  const { plan, setAnswer } = usePlan();
  const { serviceNetworkCidr, machineNetworkCidr, clusterNetworkCidr } = plan.answers;

  const outcome = useMemo(
    () =>
      calculateNetworkPlan({
        clusterNetworkCidr,
        serviceNetworkCidr,
        machineNetworkCidr,
        hostPrefix: DEFAULT_HOST_PREFIX,
      }),
    [clusterNetworkCidr, serviceNetworkCidr, machineNetworkCidr],
  );

  const result = outcome.ok ? outcome.result : null;
  const error = outcome.ok ? null : outcome.error;
  const nodesShort =
    result !== null && result['number-of-nodes'].have < result['number-of-nodes'].want;

  return (
    <section className="network-calc" aria-label="Network planning calculator">
      <Card>
        <CardHeader>
          <CardTitle>
            <div className="network-calc-header">
              <Title headingLevel="h3" size="lg" className="network-calc-title">
                Network planning calculator
              </Title>
              <HelpPopover
                header="About this calculator"
                ariaLabel="More info about the network planning calculator"
                body={calculatorHelp}
              />
              <Label color="blue" isCompact>
                Updates live
              </Label>
            </div>
          </CardTitle>
        </CardHeader>
        <CardBody>
          <p className="network-calc-lede">
            Edit CIDRs below — capacity and overlap checks refresh as you type.
          </p>

          <Grid hasGutter md={4} className="network-calc-inputs">
            <GridItem>
              <FormGroup
                label="Service network"
                fieldId="calc-service-network"
                isRequired
                labelHelp={
                  <HelpPopover
                    header="Service network"
                    ariaLabel="More info about service network CIDR"
                    body={
                      <p>
                        ClusterIP service range. Must not overlap machine or pod networks, or OVN
                        Join / Transit switches (see calculator help).
                      </p>
                    }
                  />
                }
              >
                <TextInput
                  id="calc-service-network"
                  value={serviceNetworkCidr}
                  onChange={(_e, v) => setAnswer('serviceNetworkCidr', v)}
                  placeholder="172.30.0.0/16"
                  isRequired
                  validated={!serviceNetworkCidr.trim() || error ? 'error' : 'default'}
                />
              </FormGroup>
            </GridItem>
            <GridItem>
              <FormGroup
                label="Machine network"
                fieldId="calc-machine-network"
                isRequired
                labelHelp={
                  <HelpPopover
                    header="Machine network"
                    ariaLabel="More info about machine network CIDR"
                    body={
                      <p>
                        CIDR covering bare-metal node IPs. Must not overlap cluster or service
                        networks.
                      </p>
                    }
                  />
                }
              >
                <TextInput
                  id="calc-machine-network"
                  value={machineNetworkCidr}
                  onChange={(_e, v) => setAnswer('machineNetworkCidr', v)}
                  placeholder="192.168.1.0/24"
                  isRequired
                  validated={!machineNetworkCidr.trim() || error ? 'error' : 'default'}
                />
              </FormGroup>
            </GridItem>
            <GridItem>
              <FormGroup
                label="Cluster / pod network"
                fieldId="calc-cluster-network"
                isRequired
                labelHelp={
                  <HelpPopover
                    header="Cluster / pod network"
                    ariaLabel="More info about cluster pod network CIDR"
                    body={
                      <p>
                        OVN-Kubernetes pod network. Chosen at install and difficult to change later.
                        Host prefix /{DEFAULT_HOST_PREFIX} is assumed for pods-per-node.
                      </p>
                    }
                  />
                }
              >
                <TextInput
                  id="calc-cluster-network"
                  value={clusterNetworkCidr}
                  onChange={(_e, v) => setAnswer('clusterNetworkCidr', v)}
                  placeholder="10.128.0.0/14"
                  isRequired
                  validated={!clusterNetworkCidr.trim() || error ? 'error' : 'default'}
                />
              </FormGroup>
            </GridItem>
          </Grid>

          {error && (
            <Alert variant="danger" isInline title="Invalid network plan" className="pf-v6-u-mt-md">
              {error}
            </Alert>
          )}

          {result && (
            <div className="network-calc-output">
              <div className="network-calc-status-row">
                {result['network-conflict'] ? (
                  <Label color="red" icon={<ExclamationCircleIcon />}>
                    Network conflict detected
                  </Label>
                ) : (
                  <Label color="green" icon={<CheckCircleIcon />}>
                    No network conflict
                  </Label>
                )}
                {nodesShort && (
                  <Label color="orange">
                    Node budget short — want {formatCount(result['number-of-nodes'].want)}, have{' '}
                    {formatCount(result['number-of-nodes'].have)}
                  </Label>
                )}
                <span className="network-calc-host-prefix">
                  Host prefix /{DEFAULT_HOST_PREFIX}
                </span>
              </div>

              <Gallery
                hasGutter
                minWidths={{ default: '8.5rem' }}
                aria-label="Capacity estimates"
              >
                <GalleryItem>
                  <Stat label="Pods" value={formatCount(result['number-of-pods'])} />
                </GalleryItem>
                <GalleryItem>
                  <Stat label="Services" value={formatCount(result['number-of-services'])} />
                </GalleryItem>
                <GalleryItem>
                  <Stat
                    label="Pods per node"
                    value={formatCount(result['pods-per-node'])}
                    hint={`/${DEFAULT_HOST_PREFIX} host subnet`}
                  />
                </GalleryItem>
                <GalleryItem>
                  <Stat
                    label="Nodes"
                    value={`${formatCount(result['number-of-nodes'].have)} / ${formatCount(result['number-of-nodes'].want)}`}
                    hint="Machine CIDR usable · pod-network budget"
                    emphasize={nodesShort ? 'danger' : undefined}
                  />
                </GalleryItem>
              </Gallery>
            </div>
          )}
        </CardBody>
      </Card>
    </section>
  );
}

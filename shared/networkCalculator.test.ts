import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateNetworkPlan } from './networkCalculator.ts';

describe('networkCalculator', () => {
  it('computes capacity for default OpenShift CIDRs', () => {
    const outcome = calculateNetworkPlan({
      clusterNetworkCidr: '10.128.0.0/14',
      serviceNetworkCidr: '172.30.0.0/16',
      machineNetworkCidr: '192.168.1.0/24',
      hostPrefix: 23,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.result['network-conflict'], false);
    assert.ok(outcome.result['number-of-pods'] > 0);
    assert.ok(outcome.result['pods-per-node'] > 0);
  });

  it('detects overlap between cluster and machine networks', () => {
    const outcome = calculateNetworkPlan({
      clusterNetworkCidr: '192.168.0.0/16',
      serviceNetworkCidr: '172.30.0.0/16',
      machineNetworkCidr: '192.168.1.0/24',
      hostPrefix: 23,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.equal(outcome.result['network-conflict'], true);
  });

  it('rejects invalid CIDR input', () => {
    const outcome = calculateNetworkPlan({
      clusterNetworkCidr: 'not-a-cidr',
      serviceNetworkCidr: '172.30.0.0/16',
      machineNetworkCidr: '192.168.1.0/24',
      hostPrefix: 23,
    });
    assert.equal(outcome.ok, false);
  });
});

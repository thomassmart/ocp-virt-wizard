import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bondSelectOptions,
  bondsForRole,
  isBondValidForRole,
} from './nicBonds.ts';
import type { NodeNic } from './planSchema.ts';

const inventory: NodeNic[] = [
  {
    id: 'a',
    count: 2,
    speedGbps: 10,
    vendor: 'Intel',
    placement: 'baseboard',
    kind: 'ethernet',
    roles: ['machine'],
    bondGroup: 'bond0',
  },
  {
    id: 'b',
    count: 2,
    speedGbps: 25,
    vendor: 'Mellanox',
    placement: 'add-in',
    kind: 'ethernet',
    roles: ['storage', 'ovs-vm'],
    bondGroup: 'bond-stor',
  },
  {
    id: 'c',
    count: 2,
    speedGbps: 25,
    vendor: 'Spare',
    placement: 'add-in',
    kind: 'ethernet',
    roles: ['unused'],
    bondGroup: 'bond-spare',
  },
];

describe('nicBonds', () => {
  it('lists storage bonds and ignores unused rows', () => {
    assert.deepEqual(bondsForRole(inventory, 'storage'), ['bond-stor']);
    assert.deepEqual(bondsForRole(inventory, 'machine'), ['bond0']);
    assert.ok(!bondsForRole(inventory, 'storage').includes('bond-spare'));
  });

  it('builds select options with an empty placeholder', () => {
    const opts = bondSelectOptions(inventory, 'storage');
    assert.equal(opts[0]?.value, '');
    assert.ok(opts.some((o) => o.value === 'bond-stor'));
  });

  it('validates bond membership for a role', () => {
    assert.equal(isBondValidForRole(inventory, 'storage', 'bond-stor'), true);
    assert.equal(isBondValidForRole(inventory, 'storage', 'bond0'), false);
    assert.equal(isBondValidForRole(inventory, 'storage', ''), true);
  });
});

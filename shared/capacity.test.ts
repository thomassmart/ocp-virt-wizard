import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCapacity } from './capacity.ts';
import { createDefaultAnswers } from './planSchema.ts';

describe('capacity', () => {
  it('reports HA N−1 for standard topology with shared storage unchanged', () => {
    const a = {
      ...createDefaultAnswers(),
      topologyMode: 'standard' as const,
      workerCount: 3,
      controlPlaneCount: 3,
      storageProvider: 'odf' as const,
      storageCapacityTiB: 10,
    };
    const c = computeCapacity(a);
    assert.equal(c.haSupported, true);
    assert.equal(c.haSchedulableNodes, 2);
    assert.equal(c.haStorageTiB, 10);
  });

  it('scales HA storage for LVMS', () => {
    const a = {
      ...createDefaultAnswers(),
      topologyMode: 'standard' as const,
      workerCount: 3,
      storageProvider: 'lvm' as const,
      storageCapacityTiB: 9,
    };
    const c = computeCapacity(a);
    assert.equal(c.haStorageTiB, 6);
  });

  it('disables HA capacity on SNO', () => {
    const a = {
      ...createDefaultAnswers(),
      topologyMode: 'sno' as const,
      controlPlaneCount: 1,
      workerCount: 0,
    };
    const c = computeCapacity(a);
    assert.equal(c.haSupported, false);
    assert.equal(c.haSchedulableNodes, 0);
  });

  it('applies product density defaults (ratio 10, memory 100%, reserve 20%)', () => {
    const a = {
      ...createDefaultAnswers(),
      topologyMode: 'standard' as const,
      workerCount: 2,
      ramPerWorkerGiB: 64,
      socketsPerNode: 1,
      coresPerSocket: 8,
      cpuModelId: '',
      vmiCpuAllocationRatio: 10,
      memoryOvercommitPercentage: 100,
      platformReservedPercent: 20,
    };
    const c = computeCapacity(a);
    // No CPU selected → coresPerSocket 8, threadsPerCore fallback 2 → 16 vCPU/node × 2 = 32
    assert.equal(c.totalVCpus, 32);
    assert.equal(c.totalRamGiB, 128);
    // usable 80%: VM vCPU = floor(32 * 0.8 * 10) = 256; guest RAM = floor(128 * 0.8 * 1) = 102
    assert.equal(c.effectiveVmVCpus, 256);
    assert.equal(c.effectiveGuestRamGiB, 102);
    assert.equal(c.haEffectiveVmVCpus, 128);
    assert.equal(c.haEffectiveGuestRamGiB, 51);
  });

  it('scales effective capacity with higher memory overcommit', () => {
    const a = {
      ...createDefaultAnswers(),
      topologyMode: 'standard' as const,
      workerCount: 1,
      ramPerWorkerGiB: 100,
      socketsPerNode: 1,
      coresPerSocket: 10,
      cpuModelId: '',
      vmiCpuAllocationRatio: 1,
      memoryOvercommitPercentage: 150,
      platformReservedPercent: 0,
    };
    const c = computeCapacity(a);
    assert.equal(c.totalVCpus, 20);
    assert.equal(c.effectiveVmVCpus, 20);
    assert.equal(c.effectiveGuestRamGiB, 150);
  });
});

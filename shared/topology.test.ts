import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ocpVersionAtLeast } from './ocpVersion.ts';
import { topologyPreset } from './topology.ts';
import {
  applyNetworkDerivations,
  deriveHaControlPlane,
  deriveNicSummaries,
  formatNodeNicsSummary,
} from './answerDerivations.ts';
import { createDefaultAnswers } from './planSchema.ts';

describe('ocpVersionAtLeast', () => {
  it('compares minors correctly', () => {
    assert.equal(ocpVersionAtLeast('4.20', '4.19'), true);
    assert.equal(ocpVersionAtLeast('4.18', '4.19'), false);
    assert.equal(ocpVersionAtLeast('4.20', '4.20'), true);
    assert.equal(ocpVersionAtLeast('5.0', '4.22'), true);
    assert.equal(ocpVersionAtLeast('4.22', '5.0'), false);
    assert.equal(ocpVersionAtLeast('5.0', '5.0'), true);
  });
});

describe('topologyPreset', () => {
  it('sets SNO easiest architecture (LVMS, no LM)', () => {
    const p = topologyPreset('sno');
    assert.equal(p.controlPlaneCount, 1);
    assert.equal(p.haControlPlane, false);
    assert.equal(p.liveMigrationRequired, false);
    assert.equal(p.storageProvider, 'lvm');
    assert.equal(p.rwxAvailable, false);
    assert.equal(p.storageNetworkPlanned, false);
    assert.equal(p.dedicatedLiveMigrationNetwork, false);
    assert.equal(p.multusSecondaryNetworks, false);
    assert.equal(p.installMethod, 'assisted');
    assert.equal(p.vipMechanism, 'keepalived');
  });

  it('sets standard easiest architecture (verified CSI + live migration)', () => {
    const p = topologyPreset('standard');
    assert.equal(p.controlPlaneCount, 3);
    assert.equal(p.workerCount, 3);
    assert.equal(p.haControlPlane, true);
    assert.equal(p.storageProvider, 'verified-csi');
    assert.equal(p.rwxAvailable, true);
    assert.equal(p.liveMigrationRequired, true);
    assert.equal(p.dedicatedLiveMigrationNetwork, false);
    assert.equal(p.storageNetworkPlanned, false);
    assert.equal(p.liveMigrationNetworkCidr, '192.168.200.0/24');
    assert.equal(p.storageNetworkCidr, '192.168.100.0/24');
    assert.equal(p.multusSecondaryNetworks, false);
    assert.equal(p.vipMechanism, 'keepalived');
  });

  it('sets compact easiest architecture like multi-node verified CSI', () => {
    const p = topologyPreset('compact');
    assert.equal(p.controlPlaneCount, 3);
    assert.equal(p.workerCount, 0);
    assert.equal(p.storageProvider, 'verified-csi');
    assert.equal(p.liveMigrationRequired, true);
    assert.equal(p.storageNetworkPlanned, false);
    assert.equal(p.dedicatedLiveMigrationNetwork, false);
    assert.equal(p.vipMechanism, 'keepalived');
  });

  it('sets HCP easiest architecture (workers only, hosted CP)', () => {
    const p = topologyPreset('hcp');
    assert.equal(p.controlPlaneCount, 0);
    assert.equal(p.workerCount, 3);
    assert.equal(p.haControlPlane, true);
    assert.equal(p.storageProvider, 'verified-csi');
    assert.equal(p.liveMigrationRequired, true);
    assert.equal(p.dedicatedLiveMigrationNetwork, false);
    assert.equal(p.vipMechanism, 'keepalived');
  });
});

describe('answerDerivations', () => {
  it('derives SR-IOV and CNI from secondary network type', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      multusSecondaryNetworks: true,
      secondaryNetworkType: 'sriov',
    });
    assert.equal(a.sriovRequired, true);
    assert.equal(a.nadCniBackend, 'sriov');
  });

  it('forces rwxAvailable false when storage is LVMS', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      storageProvider: 'lvm',
      rwxAvailable: true,
    });
    assert.equal(a.rwxAvailable, false);
  });

  it('selects LVMS operator when storage provider is lvm', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      storageProvider: 'lvm',
      selectedOperators: ['nmstate', 'openshift-virtualization', 'mtv'],
    });
    assert.ok(a.selectedOperators.includes('lvms'));
  });

  it('selects MTV operator when migration is in scope', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      mtvMigrationInScope: true,
      selectedOperators: ['nmstate', 'openshift-virtualization'],
    });
    assert.ok(a.selectedOperators.includes('mtv'));
  });

  it('copies API address onto ingress when using an external load balancer', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      vipMechanism: 'external-lb',
      apiVip: '192.168.1.10',
      ingressVip: '192.168.1.11',
    });
    assert.equal(a.ingressVip, '192.168.1.10');
  });

  it('copies API address onto ingress for built-in keepalived (shared front door)', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      vipMechanism: 'keepalived',
      apiVip: '192.168.1.10',
      ingressVip: '192.168.1.11',
    });
    assert.equal(a.ingressVip, '192.168.1.10');
  });

  it('leaves distinct Ingress VIP unchanged for MetalLB', () => {
    const a = applyNetworkDerivations({
      ...createDefaultAnswers(),
      vipMechanism: 'metallb',
      apiVip: '192.168.1.10',
      ingressVip: '192.168.1.11',
    });
    assert.equal(a.ingressVip, '192.168.1.11');
  });

  it('derives nicsPerNode and nicSpeedGbps from nodeNics inventory', () => {
    const summary = deriveNicSummaries([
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
        count: 4,
        speedGbps: 25,
        vendor: 'Mellanox',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['storage'],
        bondGroup: 'bond-stor',
      },
    ]);
    assert.deepEqual(summary, { nicsPerNode: 6, nicSpeedGbps: 25 });
    const derived = applyNetworkDerivations({
      ...createDefaultAnswers(),
      nodeNics: [
        {
          id: 'a',
          count: 2,
          speedGbps: 10,
          vendor: 'Intel X710',
          placement: 'baseboard',
          kind: 'ethernet',
          roles: ['machine'],
          bondGroup: 'bond0',
        },
      ],
    });
    assert.equal(derived.nicsPerNode, 2);
    assert.equal(derived.nicSpeedGbps, 10);
    assert.match(formatNodeNicsSummary(derived.nodeNics), /2×10G Intel X710 baseboard/);
  });

  it('derives haControlPlane from topology counts', () => {
    assert.equal(
      deriveHaControlPlane({
        ...createDefaultAnswers(),
        topologyMode: 'sno',
        controlPlaneCount: 1,
      }),
      false,
    );
    assert.equal(
      deriveHaControlPlane({
        ...createDefaultAnswers(),
        topologyMode: 'standard',
        controlPlaneCount: 3,
      }),
      true,
    );
    assert.equal(
      deriveHaControlPlane({
        ...createDefaultAnswers(),
        topologyMode: 'hcp',
        controlPlaneCount: 0,
        workerCount: 3,
      }),
      true,
    );
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  renderArchitectureMermaid,
  renderBackupMermaid,
  renderIdentityMermaid,
  renderInstallFlowMermaid,
  renderLifecycleMermaid,
  renderMicroSegmentationMermaid,
  renderMtvMermaid,
  renderNetworkingMermaid,
  renderNicMappingMermaid,
  renderStorageMermaid,
} from './architectureDiagram.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('renderArchitectureMermaid', () => {
  it('omits API/Ingress VIPs on SNO', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'sno';
    plan.answers.controlPlaneCount = 1;
    plan.answers.workerCount = 0;
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.liveMigrationRequired = false;
    const mmd = renderArchitectureMermaid(plan);
    assert.match(mmd, /SNO/);
    assert.doesNotMatch(mmd, /API VIP|API 192/);
    assert.doesNotMatch(mmd, /Ingress /);
  });

  it('omits Multus subgraph when Multus is off', () => {
    const plan = createEmptyPlan('t');
    plan.answers.multusSecondaryNetworks = false;
    const mmd = renderArchitectureMermaid(plan);
    assert.doesNotMatch(mmd, /Multus\[/);
  });

  it('includes Multus when planned', () => {
    const plan = createEmptyPlan('t');
    plan.answers.multusSecondaryNetworks = true;
    plan.answers.secondaryNetworkType = 'bridge';
    plan.answers.secondaryNetworkCount = 2;
    const mmd = renderArchitectureMermaid(plan);
    assert.match(mmd, /Multus\[/);
  });

  it('includes LM and storage nets only when planned', () => {
    const off = createEmptyPlan('off');
    off.answers.liveMigrationRequired = true;
    off.answers.dedicatedLiveMigrationNetwork = false;
    off.answers.storageNetworkPlanned = false;
    off.answers.storageProvider = 'odf';
    const offMmd = renderArchitectureMermaid(off);
    assert.doesNotMatch(offMmd, /\bLM\[/);
    assert.doesNotMatch(offMmd, /StorNet\[/);

    const on = createEmptyPlan('on');
    on.answers.liveMigrationRequired = true;
    on.answers.dedicatedLiveMigrationNetwork = true;
    on.answers.liveMigrationNetworkCidr = '192.168.200.0/24';
    on.answers.storageNetworkPlanned = true;
    on.answers.storageNetworkCidr = '192.168.100.0/24';
    on.answers.storageProvider = 'odf';
    const onMmd = renderArchitectureMermaid(on);
    assert.match(onMmd, /\bLM\[/);
    assert.match(onMmd, /StorNet\[/);
    assert.match(onMmd, /192\.168\.200\.0\/24/);
    assert.match(onMmd, /192\.168\.100\.0\/24/);
  });

  it('notes multi-cluster DR without drawing peer sites', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vmDrStrategy = 'metro-dr';
    const mmd = renderArchitectureMermaid(plan);
    assert.match(mmd, /multi-cluster/);
    assert.doesNotMatch(mmd, /RHACM|secondary site/i);
  });
});

describe('renderNetworkingMermaid', () => {
  it('shows primary CIDRs and VIP northbound on standard topology', () => {
    const plan = createEmptyPlan('net');
    plan.name = 'Net POC';
    plan.answers.topologyMode = 'standard';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.vipMechanism = 'keepalived';
    plan.answers.clusterDnsDomain = 'poc.example.com';
    const mmd = renderNetworkingMermaid(plan);
    assert.match(mmd, /Networking design — Net POC/);
    assert.match(mmd, /Machine /);
    assert.match(mmd, /Cluster\/pod /);
    assert.match(mmd, /Service /);
    assert.match(mmd, /VIP 192\.168\.1\.10 :6443 \/ :443/);
    assert.doesNotMatch(mmd, /Apps\[/);
    assert.match(mmd, /keepalived/);
    assert.match(mmd, /poc\.example\.com/);
  });

  it('collapses API and apps to one LB IP on external load balancer', () => {
    const plan = createEmptyPlan('net-lb');
    plan.answers.topologyMode = 'standard';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.10';
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.clusterDnsDomain = 'poc.example.com';
    const mmd = renderNetworkingMermaid(plan);
    assert.match(mmd, /LB 192\.168\.1\.10 :6443 \/ :443/);
    assert.doesNotMatch(mmd, /Apps\[/);
    assert.match(mmd, /external LB/);
  });

  it('omits VIP northbound on SNO and optional nets when off', () => {
    const plan = createEmptyPlan('sno-net');
    plan.answers.topologyMode = 'sno';
    plan.answers.controlPlaneCount = 1;
    plan.answers.workerCount = 0;
    plan.answers.clusterDnsDomain = 'sno.example.com';
    plan.answers.dedicatedLiveMigrationNetwork = false;
    plan.answers.storageNetworkPlanned = false;
    plan.answers.multusSecondaryNetworks = false;
    const mmd = renderNetworkingMermaid(plan);
    assert.match(mmd, /SNO shared IP/);
    assert.doesNotMatch(mmd, /API VIP|API LB/);
    assert.doesNotMatch(mmd, /Additional networks/);
  });

  it('includes Multus and LM when planned', () => {
    const plan = createEmptyPlan('extra-net');
    plan.answers.liveMigrationRequired = true;
    plan.answers.dedicatedLiveMigrationNetwork = true;
    plan.answers.liveMigrationNetworkCidr = '10.10.10.0/24';
    plan.answers.multusSecondaryNetworks = true;
    plan.answers.secondaryNetworkType = 'bridge';
    plan.answers.secondaryNetworkCount = 2;
    const mmd = renderNetworkingMermaid(plan);
    assert.match(mmd, /Live migration 10\.10\.10\.0\/24/);
    assert.match(mmd, /Multus/);
  });
});

describe('new diagram renderers', () => {
  it('renderMicroSegmentationMermaid includes approach and parity', () => {
    const plan = createEmptyPlan('micro');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.microSegmentationApproach = 'admin-network-policy';
    plan.answers.microSegmentationIncumbentParity = 'nsx-t';
    plan.answers.microSegmentationGoals = 'Isolate tenants A/B';
    const mmd = renderMicroSegmentationMermaid(plan);
    assert.match(mmd, /AdminNetworkPolicy/);
    assert.match(mmd, /NSX-T/);
    assert.match(mmd, /Isolate tenants/);
  });

  it('renderLifecycleMermaid shows drain and LM when migration required', () => {
    const plan = createEmptyPlan('life');
    plan.answers.upgradeValidationInScope = true;
    plan.answers.errataManagementInScope = true;
    plan.answers.liveMigrationRequired = true;
    plan.answers.liveVmWorkloadDuringPatching = 'required';
    const mmd = renderLifecycleMermaid(plan);
    assert.match(mmd, /Node drain/);
    assert.match(mmd, /Live migration/);
    assert.match(mmd, /required/);
  });

  it('renderStorageMermaid and install/identity produce flowcharts', () => {
    const plan = createEmptyPlan('misc');
    plan.name = 'Misc POC';
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.vmSnapshotsInScope = true;
    assert.match(renderStorageMermaid(plan), /Storage topology — Misc POC/);
    assert.match(renderInstallFlowMermaid(plan), /Install assisted/);
    assert.match(renderIdentityMermaid(plan), /IdP htpasswd/);
  });

  it('renderMtvMermaid and renderBackupMermaid when scoped', () => {
    const plan = createEmptyPlan('ops');
    plan.answers.mtvMigrationInScope = true;
    plan.answers.mtvSourcePlatform = 'vmware';
    plan.answers.vmBackupStrategy = 'oadp';
    plan.answers.backupObjectStore = 's3://bucket';
    assert.match(renderMtvMermaid(plan), /Source vmware/);
    assert.match(renderBackupMermaid(plan), /Strategy oadp/);
    assert.match(renderBackupMermaid(plan), /s3:\/\/bucket/);
  });

  it('renderNicMappingMermaid shows empty state and inventory mapping', () => {
    const empty = createEmptyPlan('nic-empty');
    assert.match(renderNicMappingMermaid(empty), /Add NIC classes/);
    const plan = createEmptyPlan('nic-map');
    plan.answers.baseboardModel = 'Dell PowerEdge R760';
    plan.answers.nodeNics = [
      {
        id: 'n1',
        count: 2,
        speedGbps: 10,
        vendor: 'Intel X710',
        placement: 'baseboard',
        kind: 'ethernet',
        roles: ['machine'],
        bondGroup: 'bond0',
      },
      {
        id: 'n2',
        count: 4,
        speedGbps: 25,
        vendor: 'Mellanox ConnectX-6',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['storage', 'ovs-vm'],
        bondGroup: 'bond-stor',
      },
    ];
    plan.answers.machineNetworkCidr = '192.168.1.0/24';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkCidr = '192.168.100.0/24';
    plan.answers.storageNetworkBond = 'bond-stor';
    plan.answers.storageNetworkVlan = '100';
    const mmd = renderNicMappingMermaid(plan);
    assert.match(mmd, /Dell PowerEdge R760/);
    assert.match(mmd, /2x10G Intel X710/);
    assert.match(mmd, /4x25G Mellanox ConnectX-6/);
    assert.match(mmd, /bond0/);
    assert.match(mmd, /bond-stor/);
    assert.match(mmd, /Machine \/ OVN/);
    assert.match(mmd, /192\.168\.1\.0\/24/);
    assert.match(mmd, /192\.168\.1\.10/);
    assert.match(mmd, /Storage/);
    assert.match(mmd, /192\.168\.100\.0\/24/);
    assert.match(mmd, /VLAN 100/);
    // Selected storage bond appears in the construct addressing label.
    assert.match(mmd, /RoleStorage\["Storage · 192\.168\.100\.0\/24 · bond-stor · VLAN 100"\]/);
  });

  it('renderNicMappingMermaid leaves unused NICs out of bond groups', () => {
    const plan = createEmptyPlan('nic-spare');
    plan.answers.nodeNics = [
      {
        id: 'n1',
        count: 2,
        speedGbps: 10,
        vendor: 'Intel',
        placement: 'baseboard',
        kind: 'ethernet',
        roles: ['machine'],
        bondGroup: 'bond0',
      },
      {
        id: 'n2',
        count: 2,
        speedGbps: 25,
        vendor: 'Spare',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['unused'],
        bondGroup: '',
      },
    ];
    const mmd = renderNicMappingMermaid(plan);
    assert.match(mmd, /bond0/);
    assert.match(mmd, /Unused \/ spare/);
    assert.match(mmd, /no address/);
    assert.ok(!mmd.includes('bond-spare'));
    assert.match(mmd, /Nic1 --> RoleUnused/);
  });
});

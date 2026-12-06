import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analyzePlan, collectGoodDecisions, PLANNING_MINIMUMS } from './planAnalysis.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('analyzePlan', () => {
  it('flags storage network overlapping machine network', () => {
    const plan = createEmptyPlan('t');
    plan.answers.machineNetworkCidr = '192.168.1.0/24';
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkCidr = '192.168.1.0/24';
    const issues = analyzePlan(plan);
    assert.ok(
      issues.some((i) => i.id.includes('cidr-overlap') && i.message.includes('storage network')),
    );
  });

  it('flags SNO RAM below virt floor', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'sno';
    plan.answers.controlPlaneCount = 1;
    plan.answers.workerCount = 0;
    plan.answers.ramPerNodeGiB = 16;
    plan.answers.socketsPerNode = 2;
    plan.answers.coresPerSocket = 8;
    plan.answers.liveMigrationRequired = false;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'sno-virt-ram-low'));
  });

  it('flags ODF worker RAM below recommended node size', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'standard';
    plan.answers.storageProvider = 'odf';
    plan.answers.ramPerWorkerGiB = 32;
    plan.answers.socketsPerNode = 2;
    plan.answers.coresPerSocket = 8; // 16 cores — meets ODF CPU
    const issues = analyzePlan(plan);
    assert.ok(
      issues.some(
        (i) =>
          i.id === 'worker-ram-low' &&
          i.message.includes(String(PLANNING_MINIMUMS.odfNode.ramGiB)),
      ),
    );
  });

  it('flags live migration on ARM64 as unsupported', () => {
    const plan = createEmptyPlan('t');
    plan.answers.cpuArch = 'arm64';
    plan.answers.liveMigrationRequired = true;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'arm64-live-migration'));
  });

  it('flags SR-IOV on s390x as unavailable', () => {
    const plan = createEmptyPlan('t');
    plan.answers.cpuArch = 's390x';
    plan.answers.multusSecondaryNetworks = true;
    plan.answers.secondaryNetworkType = 'sriov';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 's390x-sriov'));
  });

  it('does not flag external LB frontend outside the machine CIDR', () => {
    const plan = createEmptyPlan('t');
    plan.answers.machineNetworkCidr = '192.168.1.0/24';
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.apiVip = '10.0.0.10';
    plan.answers.ingressVip = '10.0.0.10';
    const issues = analyzePlan(plan);
    assert.ok(!issues.some((i) => i.id === 'vip-api-outside-machine'));
    assert.ok(!issues.some((i) => i.id === 'vip-ingress-outside-machine'));
  });

  it('flags API VIP outside machine CIDR', () => {
    const plan = createEmptyPlan('t');
    plan.answers.machineNetworkCidr = '192.168.1.0/24';
    plan.answers.vipMechanism = 'keepalived';
    plan.answers.apiVip = '10.0.0.10';
    plan.answers.ingressVip = '192.168.1.11';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'vip-api-outside-machine'));
  });

  it('allows shared API and Ingress IP on external load balancer', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.10';
    const issues = analyzePlan(plan);
    assert.ok(!issues.some((i) => i.id === 'vip-api-equals-ingress'));
  });

  it('allows identical API and Ingress VIP for built-in keepalived', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'keepalived';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.10';
    const issues = analyzePlan(plan);
    assert.ok(!issues.some((i) => i.id === 'vip-api-equals-ingress'));
  });

  it('flags identical API and Ingress VIP for MetalLB', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'metallb';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.10';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'vip-api-equals-ingress'));
  });

  it('does not flag identical addresses when VIP mechanism is still TBD', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'tbd';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.10';
    const issues = analyzePlan(plan);
    assert.ok(!issues.some((i) => i.id === 'vip-api-equals-ingress'));
  });

  it('does not warn on empty Advanced-assumed optionals for a blank easy plan', () => {
    const plan = createEmptyPlan('t');
    const issues = analyzePlan(plan);
    const quietIds = new Set(['ntp', 'bmc', 'fencing', 'uwm']);
    assert.ok(!issues.some((i) => quietIds.has(i.id)));
  });

  it('warns when IdP is not decided on bare metal', () => {
    const plan = createEmptyPlan('t');
    plan.answers.identityProvider = 'none-yet';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'idp-none-yet'));
  });

  it('warns when LDAP/OIDC lacks endpoint or issuer', () => {
    const plan = createEmptyPlan('t');
    plan.answers.identityProvider = 'oidc';
    plan.answers.idpEndpointOrIssuer = '';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'idp-endpoint-empty'));
  });

  it('flags Multus micro-seg without Multus planned', () => {
    const plan = createEmptyPlan('t');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.microSegmentationApproach = 'multi-network-isolation';
    plan.answers.multusSecondaryNetworks = false;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'microseg-multus'));
  });

  it('flags NSX-T parity framing reminder', () => {
    const plan = createEmptyPlan('t');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.microSegmentationIncumbentParity = 'nsx-t';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'microseg-nsx-parity'));
  });

  it('flags required live VMs during patching without live migration', () => {
    const plan = createEmptyPlan('t');
    plan.answers.upgradeValidationInScope = true;
    plan.answers.liveVmWorkloadDuringPatching = 'required';
    plan.answers.liveMigrationRequired = false;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'lifecycle-live-vm'));
  });

  it('flags live migration without confirmed RWX on verified CSI', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageProvider = 'verified-csi';
    plan.answers.liveMigrationRequired = true;
    plan.answers.externalCsiRwx = false;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'csi-rwx'));
  });

  it('warns when disconnected without mirror registry URL', () => {
    const plan = createEmptyPlan('t');
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = '';
    plan.answers.olmCatalogMirrored = true;
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'mirror-registry-missing'));
  });

  it('warns when bare-metal IPI lacks BMC reachability', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'ipi';
    plan.answers.platform = 'baremetal';
    plan.answers.bmcReachable = false;
    plan.answers.apiVip = '10.0.0.10';
    plan.answers.ingressVip = '10.0.0.11';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'ipi-bmc'));
  });

  it('warns when storage network has no storage NIC role', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkBond = 'bond0';
    plan.answers.nodeNics = [
      {
        id: 'n1',
        count: 2,
        speedGbps: 25,
        vendor: 'Intel',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['machine'],
        bondGroup: 'bond0',
      },
    ];
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'nic-storage-role'));
  });

  it('warns when storage or LM network has no bond selected', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkCidr = '192.168.100.0/24';
    plan.answers.storageNetworkBond = '';
    plan.answers.dedicatedLiveMigrationNetwork = true;
    plan.answers.liveMigrationRequired = true;
    plan.answers.topologyMode = 'standard';
    plan.answers.liveMigrationNetworkBond = '';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'storage-bond-empty'));
    assert.ok(issues.some((i) => i.id === 'lm-bond-empty'));
  });

  it('warns when control-plane boot disk is read-intensive for etcd', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'standard';
    plan.answers.rhcosDiskIoProfile = 'read-intensive';
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'etcd-boot-disk-read-intensive'));
  });

  it('does not warn about etcd boot disk IO on HCP (no local control plane)', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'hcp';
    plan.answers.workerCount = 3;
    plan.answers.rhcosDiskIoProfile = 'read-intensive';
    const issues = analyzePlan(plan);
    assert.ok(!issues.some((i) => i.id === 'etcd-boot-disk-read-intensive'));
  });

  it('flags agent host inventory gaps and missing rendezvous IP', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'agent';
    plan.answers.platform = 'baremetal';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 2;
    plan.answers.rendezvousIp = '';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.agentHosts = [
      {
        id: 'h1',
        hostname: 'cp-0',
        role: 'master',
        macAddress: '',
        interfaceName: '',
        ipv4Address: '',
        rootDeviceHint: '',
      },
    ];
    const issues = analyzePlan(plan);
    assert.ok(issues.some((i) => i.id === 'agent-host-count'));
    assert.ok(issues.some((i) => i.id === 'agent-host-incomplete'));
    assert.ok(issues.some((i) => i.id === 'agent-rendezvous'));
  });
});

describe('collectGoodDecisions', () => {
  it('lists affirmative choices for a sound standard plan', () => {
    const plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.platform = 'baremetal';
    plan.answers.topologyMode = 'standard';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 3;
    plan.answers.liveMigrationRequired = true;
    plan.answers.rwxAvailable = true;
    plan.answers.dedicatedLiveMigrationNetwork = true;
    plan.answers.liveMigrationNetworkCidr = '192.168.200.0/24';
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkCidr = '192.168.100.0/24';
    plan.answers.storageNetworkBond = 'bond1';
    plan.answers.liveMigrationNetworkBond = 'bond2';
    plan.answers.uefiBoot = true;
    plan.answers.bmcReachable = true;
    plan.answers.userWorkloadMonitoring = true;
    plan.answers.nodeFencingPlanned = true;
    plan.answers.ntpSource = 'ntp.example.com';
    plan.answers.ramPerWorkerGiB = 64;
    plan.answers.socketsPerNode = 2;
    plan.answers.coresPerSocket = 16;
    plan.answers.additionalDisks = [
      { id: 'd1', mediaType: 'nvme', sizeGiB: 2000, purpose: 'odf' },
    ];
    const good = collectGoodDecisions(plan);
    assert.ok(good.length >= 5);
    assert.ok(good.some((g) => g.includes('bare metal')));
    assert.ok(good.some((g) => g.toLowerCase().includes('live migration')));
  });

  it('notes Agent-based as the air-gapped path when disconnected', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'agent';
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'mirror.example.com:5000';
    plan.answers.olmCatalogMirrored = true;
    const good = collectGoodDecisions(plan);
    assert.ok(good.some((g) => /air-gapped|disconnected/i.test(g)));
  });
});

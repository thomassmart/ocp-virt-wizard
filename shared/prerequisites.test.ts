import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  areAllPrerequisitesComplete,
  buildPrerequisites,
  countMandatoryPrerequisitesComplete,
  getPrerequisitesStepStatus,
  isPrereqCategoryComplete,
  isPrereqItemComplete,
  renderPrerequisitesMarkdown,
} from './prerequisites.ts';
import { verifyPrereqItem } from './prereqVerification.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('buildPrerequisites', () => {
  it('splits into Mandatory and Recommended sections', () => {
    const plan = createEmptyPlan('t');
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.clusterDnsDomain = 'virt.poc.example.com';
    const sections = buildPrerequisites(plan);
    assert.deepEqual(
      sections.map((s) => s.id),
      ['mandatory', 'recommended'],
    );
    const mandatory = sections.find((s) => s.id === 'mandatory')!;
    const recommended = sections.find((s) => s.id === 'recommended')!;
    assert.ok(mandatory.items.some((i) => i.id === 'ip-machine-cidr'));
    assert.ok(mandatory.items.some((i) => i.text.includes('virt.poc.example.com')));
    assert.ok(
      mandatory.items.some(
        (i) => i.text.includes('API and apps address') && i.text.includes('192.168.1.10'),
      ),
    );
    assert.ok(mandatory.items.every((i) => i.priority === 'mandatory'));
    assert.ok(recommended.items.every((i) => i.priority === 'recommended'));
    assert.ok(recommended.items.some((i) => i.id === 'bmc-net' || i.id.startsWith('idp-')));
  });

  it('uses SNO DNS wording without VIPs', () => {
    const plan = createEmptyPlan('t');
    plan.answers.topologyMode = 'sno';
    plan.answers.controlPlaneCount = 1;
    plan.answers.workerCount = 0;
    plan.answers.clusterDnsDomain = 'sno.example.com';
    const mandatory = buildPrerequisites(plan).find((s) => s.id === 'mandatory')!;
    assert.ok(mandatory.items.some((i) => i.text.includes('SNO node IP') || i.id === 'dns-api-sno'));
    assert.ok(!mandatory.items.some((i) => i.id === 'ip-api-vip'));
  });

  it('describes external LB when selected', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    const mandatory = buildPrerequisites(plan).find((s) => s.id === 'mandatory')!;
    assert.ok(mandatory.items.some((i) => i.text.includes('external load balancer')));
    assert.ok(mandatory.items.some((i) => i.id === 'ip-api-vip' && i.text.includes('192.168.1.10')));
    assert.ok(mandatory.items.some((i) => i.text.includes('single frontend IP')));
    assert.ok(!mandatory.items.some((i) => i.id === 'ip-ingress-vip'));
  });

  it('adds recommended lifecycle items when upgrade/errata in scope', () => {
    const plan = createEmptyPlan('t');
    plan.answers.upgradeValidationInScope = true;
    plan.answers.errataManagementInScope = true;
    plan.answers.liveVmWorkloadDuringPatching = 'required';
    const recommended = buildPrerequisites(plan).find((s) => s.id === 'recommended')!;
    assert.ok(recommended.items.some((i) => i.id === 'lifecycle-upgrade-window'));
    assert.ok(recommended.items.some((i) => i.id === 'lifecycle-errata-cadence'));
    assert.ok(recommended.items.some((i) => i.id === 'lifecycle-live-vm-capacity'));
  });

  it('renderPrerequisitesMarkdown is a checkbox checklist', () => {
    const plan = createEmptyPlan('t');
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    const md = renderPrerequisitesMarkdown(plan);
    assert.ok(md.includes('## Mandatory'));
    assert.ok(md.includes('## Recommended'));
    assert.ok(md.includes('- ['));
    assert.ok(md.includes('### DNS'));
    assert.ok(md.includes('verified by planner'));
  });

  it('step completion requires Mandatory items (manual + auto-pass)', () => {
    const plan = createEmptyPlan('t');
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    const sections = buildPrerequisites(plan);
    const mandatory = sections.find((s) => s.id === 'mandatory')!;
    const recommended = sections.find((s) => s.id === 'recommended')!;
    assert.equal(areAllPrerequisitesComplete(plan), false);

    // Tick only human-owned mandatory items; auto ones should already pass.
    plan.prerequisiteCompletedIds = mandatory.items
      .filter((i) => verifyPrereqItem(plan, i.id) === 'manual')
      .map((i) => i.id);
    assert.ok(areAllPrerequisitesComplete(plan));
    assert.equal(getPrerequisitesStepStatus(plan), 'success');
    assert.ok(isPrereqCategoryComplete(plan, mandatory));
    assert.equal(isPrereqCategoryComplete(plan, recommended), false);

    const md = renderPrerequisitesMarkdown(plan);
    assert.ok(md.includes('- [x]'));
    assert.ok(md.includes('## Mandatory ✓'));

    const { done, total } = countMandatoryPrerequisitesComplete(plan);
    assert.equal(total, mandatory.items.length);
    assert.equal(done, total);
    assert.ok(done > (plan.prerequisiteCompletedIds?.length ?? 0));
  });
});

describe('prereqVerification', () => {
  it('passes ip-pod-svc on default non-overlapping CIDRs', () => {
    const plan = createEmptyPlan('t');
    assert.equal(verifyPrereqItem(plan, 'ip-pod-svc'), 'pass');
    assert.equal(verifyPrereqItem(plan, 'ip-machine-cidr'), 'pass');
  });

  it('fails ip-pod-svc when cluster overlaps machine', () => {
    const plan = createEmptyPlan('t');
    plan.answers.clusterNetworkCidr = '192.168.1.0/24';
    assert.equal(verifyPrereqItem(plan, 'ip-pod-svc'), 'fail');
    assert.equal(isPrereqItemComplete(plan, 'ip-pod-svc'), false);
  });

  it('fails VIP outside machine CIDR and passes when inside', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'keepalived';
    plan.answers.apiVip = '10.0.0.10';
    plan.answers.ingressVip = '10.0.0.11';
    assert.equal(verifyPrereqItem(plan, 'ip-api-vip'), 'fail');

    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    assert.equal(verifyPrereqItem(plan, 'ip-api-vip'), 'pass');
    assert.equal(verifyPrereqItem(plan, 'ip-ingress-vip'), 'manual');

    plan.answers.vipMechanism = 'metallb';
    assert.equal(verifyPrereqItem(plan, 'ip-api-vip'), 'pass');
    assert.equal(verifyPrereqItem(plan, 'ip-ingress-vip'), 'pass');
    assert.equal(verifyPrereqItem(plan, 'ip-vip-mech'), 'pass');
  });

  it('allows shared front-door IP for keepalived and external LB', () => {
    const keepalived = createEmptyPlan('k');
    keepalived.answers.vipMechanism = 'keepalived';
    keepalived.answers.apiVip = '192.168.1.10';
    keepalived.answers.ingressVip = '192.168.1.10';
    assert.equal(verifyPrereqItem(keepalived, 'ip-api-vip'), 'pass');
    assert.equal(verifyPrereqItem(keepalived, 'ip-ingress-vip'), 'manual');

    const external = createEmptyPlan('e');
    external.answers.vipMechanism = 'external-lb';
    external.answers.apiVip = '192.168.1.10';
    external.answers.ingressVip = '192.168.1.10';
    assert.equal(verifyPrereqItem(external, 'ip-api-vip'), 'pass');
  });

  it('fails vip mechanism when TBD', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'tbd';
    assert.equal(verifyPrereqItem(plan, 'ip-vip-mech'), 'fail');
  });

  it('auto-passes fw-verified when firmwareVerified is set', () => {
    const plan = createEmptyPlan('t');
    assert.equal(verifyPrereqItem(plan, 'fw-verified'), 'manual');
    plan.answers.firmwareVerified = true;
    assert.equal(verifyPrereqItem(plan, 'fw-verified'), 'pass');
    assert.ok(isPrereqItemComplete(plan, 'fw-verified'));
  });
});

describe('NIC inventory prereqs', () => {
  it('includes fw-verified and expands switch ports from inventory', () => {
    const plan = createEmptyPlan('t');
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
        count: 4,
        speedGbps: 25,
        vendor: 'Mellanox',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['storage'],
        bondGroup: 'bond-stor',
      },
    ];
    const items = buildPrerequisites(plan).flatMap((s) => s.items);
    assert.ok(items.some((i) => i.id === 'fw-verified'));
    const ports = items.find((i) => i.id === 'sw-ports');
    assert.ok(ports);
    assert.match(ports!.text, /2×10G Intel baseboard/);
    assert.match(ports!.text, /4×25G Mellanox/);
  });
});

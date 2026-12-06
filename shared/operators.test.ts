import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  defaultSelectedOperators,
  operatorOperandManifests,
  operatorSubscriptionManifests,
  operatorToggleAnswerPatch,
  operatorsForConfigExport,
  syncDerivedOperatorSelections,
  POC_OPERATORS,
} from './operators.ts';
import { createDefaultAnswers } from './planSchema.ts';

describe('operators catalog', () => {
  it('defaults NMState, OpenShift Virtualization, and MTV as pre-selected operators', () => {
    assert.deepEqual(defaultSelectedOperators(), [
      'nmstate',
      'openshift-virtualization',
      'mtv',
    ]);
  });

  it('exports fourteen curated operators', () => {
    assert.equal(POC_OPERATORS.length, 14);
  });

  it('adds LVMS, ODF, MTV, and MetalLB when storage or VIP choices require them', () => {
    assert.deepEqual(
      syncDerivedOperatorSelections(['nmstate', 'openshift-virtualization'], {
        storageProvider: 'lvm',
        mtvMigrationInScope: true,
        vipMechanism: 'keepalived',
      }),
      ['nmstate', 'openshift-virtualization', 'mtv', 'lvms'],
    );
    assert.deepEqual(
      syncDerivedOperatorSelections(['nmstate', 'openshift-virtualization'], {
        storageProvider: 'odf',
        mtvMigrationInScope: true,
        vipMechanism: 'metallb',
      }),
      ['nmstate', 'openshift-virtualization', 'mtv', 'openshift-data-foundation', 'metallb', 'local-storage'],
    );
  });

  it('syncs MTV operator toggle with migration scope', () => {
    const answers = createDefaultAnswers();
    answers.mtvMigrationInScope = false;
    answers.selectedOperators = ['nmstate', 'openshift-virtualization'];
    const on = operatorToggleAnswerPatch('mtv', true, answers);
    assert.equal(on.mtvMigrationInScope, true);
    assert.ok(on.selectedOperators?.includes('mtv'));
    const off = operatorToggleAnswerPatch('mtv', false, {
      ...answers,
      ...on,
      mtvMigrationInScope: true,
      selectedOperators: ['nmstate', 'openshift-virtualization', 'mtv'],
    });
    assert.equal(off.mtvMigrationInScope, false);
    assert.ok(!off.selectedOperators?.includes('mtv'));
  });

  it('emits MTV subscription with migration OperatorGroup', () => {
    const mtv = POC_OPERATORS.find((op) => op.id === 'mtv');
    assert.ok(mtv);
    const ocp5 = operatorSubscriptionManifests(mtv!, '5.0').join('\n');
    assert.ok(ocp5.includes('namespace: openshift-mtv'));
    assert.ok(ocp5.includes('name: migration'));
    assert.ok(ocp5.includes('name: mtv-operator'));
    assert.ok(ocp5.includes('channel: release-v5.0'));
    const ocp4 = operatorSubscriptionManifests(mtv!, '4.22').join('\n');
    assert.ok(ocp4.includes('channel: release-v2.9'));
  });

  it('emits LVMS subscription with lvms metadata name', () => {
    const lvms = POC_OPERATORS.find((op) => op.id === 'lvms');
    assert.ok(lvms);
    const yaml = operatorSubscriptionManifests(lvms!).join('\n');
    assert.ok(yaml.includes('namespace: openshift-lvm-storage'));
    assert.match(yaml, /metadata:\n  name: lvms\n  namespace: openshift-lvm-storage/);
    assert.ok(yaml.includes('name: lvms-operator'));
  });

  it('emits a cluster-scoped NMState operand CR', () => {
    const nmstate = POC_OPERATORS.find((op) => op.id === 'nmstate');
    const operands = operatorOperandManifests(nmstate!);
    assert.ok(operands.some((m) => m.includes('kind: NMState')));
  });

  it('skips virtualization subscription in operators export area', () => {
    const ops = operatorsForConfigExport(['nmstate', 'openshift-virtualization', 'metallb']);
    assert.ok(ops.some((op) => op.id === 'nmstate'));
    assert.ok(ops.some((op) => op.id === 'metallb'));
    assert.ok(!ops.some((op) => op.id === 'openshift-virtualization'));
  });

  it('emits descheduler subscription in the documented operator namespace', () => {
    const descheduler = POC_OPERATORS.find((op) => op.id === 'descheduler');
    assert.ok(descheduler);
    assert.equal(descheduler!.namespace, 'openshift-kube-descheduler-operator');
    const yaml = operatorSubscriptionManifests(descheduler!).join('\n');
    assert.ok(yaml.includes('namespace: openshift-kube-descheduler-operator'));
  });

  it('emits OLM manifests for NMState', () => {
    const nmstate = POC_OPERATORS.find((op) => op.id === 'nmstate');
    assert.ok(nmstate);
    const yaml = operatorSubscriptionManifests(nmstate!).join('\n');
    assert.ok(yaml.includes('kind: Namespace'));
    assert.ok(yaml.includes('name: openshift-nmstate'));
    assert.ok(yaml.includes('kind: Subscription'));
    assert.ok(yaml.includes('name: kubernetes-nmstate-operator'));
  });

  it('installs MetalLB into metallb-system and emits a MetalLB operand CR', () => {
    const metallb = POC_OPERATORS.find((op) => op.id === 'metallb');
    assert.ok(metallb);
    assert.equal(metallb!.namespace, 'metallb-system');
    assert.equal(metallb!.operatorGroup, 'single');
    const yaml = operatorSubscriptionManifests(metallb!).join('\n');
    assert.ok(yaml.includes('namespace: metallb-system'));
    const operands = operatorOperandManifests(metallb!);
    assert.ok(operands.some((m) => m.includes('kind: MetalLB')));
  });
});

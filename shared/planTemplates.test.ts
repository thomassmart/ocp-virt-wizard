import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyPlanTemplate, PLAN_TEMPLATES } from './planTemplates.ts';

describe('planTemplates', () => {
  it('defines four templates', () => {
    assert.equal(PLAN_TEMPLATES.length, 4);
  });

  it('vmware template sets incumbent and MTV', () => {
    const answers = applyPlanTemplate('vmware-migration-poc');
    assert.equal(answers.incumbentPlatform, 'vmware');
    assert.equal(answers.mtvMigrationInScope, true);
    assert.equal(answers.topologyMode, 'standard');
    assert.equal(answers.vipMechanism, 'keepalived');
  });

  it('disconnected template sets agent install and OLM mirror', () => {
    const answers = applyPlanTemplate('disconnected-eval');
    assert.equal(answers.disconnectedInstall, true);
    assert.equal(answers.installMethod, 'agent');
    assert.equal(answers.olmCatalogMirrored, true);
    assert.equal(answers.mirrorWorkflow, 'mirror-to-disk');
    assert.ok(answers.mirrorRegistry.includes('artifactory'));
  });

  it('ipi baremetal lab template sets IPI and BMC', () => {
    const answers = applyPlanTemplate('ipi-baremetal-lab');
    assert.equal(answers.installMethod, 'ipi');
    assert.equal(answers.bmcReachable, true);
    assert.equal(answers.ipiProvisioningMode, 'disabled');
    assert.equal(answers.topologyMode, 'compact');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DIAGRAM_REGISTRY, relevantDiagrams } from './diagrams.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('DIAGRAM_REGISTRY', () => {
  it('always includes architecture, networking, nic-mapping, storage, install-flow', () => {
    const plan = createEmptyPlan('base');
    const ids = relevantDiagrams(plan).map((d) => d.id);
    assert.deepEqual(
      ids.filter((id) =>
        ['architecture', 'networking', 'nic-mapping', 'storage', 'install-flow'].includes(id),
      ),
      ['architecture', 'networking', 'nic-mapping', 'storage', 'install-flow'],
    );
    // Default IdP is htpasswd — identity is relevant
    assert.ok(ids.includes('identity'));
    assert.ok(!ids.includes('micro-segmentation'));
    assert.ok(!ids.includes('lifecycle'));
    assert.ok(ids.includes('mtv'));
    assert.ok(!ids.includes('backup'));
  });

  it('includes conditional diagrams when scoped', () => {
    const plan = createEmptyPlan('scoped');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.upgradeValidationInScope = true;
    plan.answers.mtvMigrationInScope = true;
    plan.answers.vmBackupStrategy = 'oadp';
    const ids = new Set(relevantDiagrams(plan).map((d) => d.id));
    assert.ok(ids.has('micro-segmentation'));
    assert.ok(ids.has('lifecycle'));
    assert.ok(ids.has('mtv'));
    assert.ok(ids.has('backup'));
  });

  it('omits identity when IdP is none-yet', () => {
    const plan = createEmptyPlan('noidp');
    plan.answers.identityProvider = 'none-yet';
    const ids = relevantDiagrams(plan).map((d) => d.id);
    assert.ok(!ids.includes('identity'));
  });

  it('every registry entry renders non-empty Mermaid', () => {
    const plan = createEmptyPlan('all');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.upgradeValidationInScope = true;
    plan.answers.errataManagementInScope = true;
    plan.answers.mtvMigrationInScope = true;
    plan.answers.vmBackupStrategy = 'csi-snapshots';
    for (const d of DIAGRAM_REGISTRY) {
      const mmd = d.render(plan);
      assert.ok(mmd.includes('flowchart'), d.id);
      assert.ok(mmd.length > 40, d.id);
    }
  });
});

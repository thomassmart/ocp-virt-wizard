import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan } from './planSchema.ts';
import { pitchAppendixDocs, renderPitchPrompt } from './pitchPrompt.ts';

describe('renderPitchPrompt', () => {
  it('includes journey-first outline, template variety, and no hard CTA', () => {
    const plan = createEmptyPlan('test-id', 'Acme POC');
    plan.answers.customerName = 'Acme';
    plan.answers.pocGoals = [
      { factor: 'Validate OpenShift Virtualization for critical VMs', metric: '' },
    ];
    plan.answers.incumbentPlatform = 'vmware';
    plan.answers.storageProvider = 'odf';
    plan.answers.mtvMigrationInScope = true;
    plan.answers.mtvSourcePlatform = 'vmware';

    const prompt = renderPitchPrompt(plan);

    assert.match(prompt, /POC Presentation|slide deck|PowerPoint/i);
    assert.match(prompt, /CSF 1: Validate OpenShift Virtualization for critical VMs/);
    assert.match(prompt, /Journey overview — timeline|Timeline \/ process-flow/i);
    assert.match(prompt, /Immediate next steps/);
    assert.match(prompt, /Site pre-requisites/);
    assert.match(prompt, /Mandatory/);
    assert.match(prompt, /Red Hat template slide categories/);
    assert.match(prompt, /Vary layouts|do not all look the same/i);
    assert.match(prompt, /Attached any PowerPoint|brand guide/i);
    assert.match(prompt, /hard sales CTA|no hard sales CTA/i);
    assert.match(prompt, /Customer: Acme/);
    assert.match(prompt, /Incumbent platform: vmware/);
    assert.match(prompt, /vMotion ≈ OpenShift Virtualization live migration/);
    assert.match(prompt, /Provider: odf/);
    assert.match(prompt, /MTV migration in scope/);
    assert.match(prompt, /docs\.redhat\.com/);
    assert.match(prompt, /OpenShift Data Foundation/);
    assert.match(prompt, /High-level architecture overview/);
    assert.match(prompt, /Networking design/);
    assert.match(prompt, /## Mermaid diagrams/);
    assert.match(prompt, /flowchart TB/);
    assert.match(prompt, /Networking design —/);
    assert.match(prompt, /render the Mermaid sources/i);
  });

  it('omits incumbent terminology bridge when platform is none', () => {
    const plan = createEmptyPlan('test-id', 'Lab');
    plan.answers.incumbentPlatform = 'none';
    const prompt = renderPitchPrompt(plan);
    assert.doesNotMatch(prompt, /## Light terminology bridge/);
  });

  it('includes Multus docs only when secondary networks are planned', () => {
    const without = pitchAppendixDocs(createEmptyPlan('a', 'a').answers);
    assert.ok(!without.some((d) => /Multus/i.test(d.title)));

    const plan = createEmptyPlan('b', 'b');
    plan.answers.multusSecondaryNetworks = true;
    const withMultus = pitchAppendixDocs(plan.answers);
    assert.ok(withMultus.some((d) => /Multus/i.test(d.title)));
  });

  it('embeds micro-seg and lifecycle Mermaid when scoped', () => {
    const plan = createEmptyPlan('scoped', 'Scoped POC');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.microSegmentationApproach = 'network-policy';
    plan.answers.upgradeValidationInScope = true;
    plan.answers.errataManagementInScope = true;
    const prompt = renderPitchPrompt(plan);
    assert.match(prompt, /### Micro-segmentation \(Mermaid\)/);
    assert.match(prompt, /### Upgrade & errata path \(Mermaid\)/);
    assert.match(prompt, /Micro-segmentation in scope/);
    assert.match(prompt, /Upgrade validation in scope/);
    assert.match(prompt, /upgrade\/errata validation when enabled/);
  });
});

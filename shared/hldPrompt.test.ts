import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan } from './planSchema.ts';
import { renderHldPrompt } from './hldPrompt.ts';

describe('renderHldPrompt', () => {
  it('includes Google Doc instructions, HLD outline, and style guide guidance', () => {
    const plan = createEmptyPlan('test-id', 'Acme POC');
    plan.answers.customerName = 'Acme';
    plan.answers.pocGoals = [
      { factor: 'Validate OpenShift Virtualization for critical VMs', metric: '' },
    ];
    plan.answers.incumbentPlatform = 'vmware';
    plan.answers.storageProvider = 'odf';
    plan.answers.mtvMigrationInScope = true;
    plan.answers.mtvSourcePlatform = 'vmware';
    plan.answers.vmBackupStrategy = 'oadp';
    plan.answers.selectedOperators = ['compliance', 'openshift-data-foundation'];

    const prompt = renderHldPrompt(plan);

    assert.match(prompt, /Google Doc/i);
    assert.match(prompt, /attached a Google Doc|attached Google Doc/i);
    assert.match(prompt, /style and brand guide/i);
    assert.match(prompt, /CSF 1: Validate OpenShift Virtualization for critical VMs/);
    assert.match(prompt, /Customer: Acme/);
    assert.match(prompt, /Incumbent platform: vmware/);
    assert.match(prompt, /vMotion ≈ OpenShift Virtualization live migration/);
    assert.match(prompt, /Document control/);
    assert.match(prompt, /Purpose, scope, and Critical Success Factors/);
    assert.match(prompt, /Proposed architecture/);
    assert.match(prompt, /Networking/);
    assert.match(prompt, /Storage/);
    assert.match(prompt, /Identity, access, and tenancy/);
    assert.match(prompt, /Security/);
    assert.match(prompt, /Virtualization and day-2/);
    assert.match(prompt, /Lifecycle: upgrades and errata/);
    assert.match(prompt, /not a Light LLD|not an LLD or runbook/i);
    assert.match(prompt, /not a slide deck|not an install runbook/i);
    assert.match(prompt, /no hard sales CTA|hard sales CTA/i);
    assert.match(prompt, /Not in scope for this POC/);
    assert.match(prompt, /Provider: odf/);
    assert.match(prompt, /MTV migration in scope/);
    assert.match(prompt, /docs\.redhat\.com/);
    assert.match(prompt, /## Mermaid diagrams/);
    assert.match(prompt, /### Cluster architecture \(Mermaid\)/);
    assert.match(prompt, /### Networking design \(Mermaid\)/);
    assert.match(prompt, /### Storage topology \(Mermaid\)/);
    assert.match(prompt, /### Install \/ day-0 flow \(Mermaid\)/);
    assert.match(prompt, /### MTV migration path \(Mermaid\)/);
    assert.match(prompt, /### Backup & restore \(Mermaid\)/);
    assert.match(prompt, /Compliance Operator/);
    assert.match(prompt, /flowchart TB/);
  });

  it('omits incumbent terminology bridge when platform is none', () => {
    const plan = createEmptyPlan('test-id', 'Lab');
    plan.answers.incumbentPlatform = 'none';
    const prompt = renderHldPrompt(plan);
    assert.doesNotMatch(prompt, /## Light terminology bridge/);
  });

  it('embeds micro-seg and lifecycle Mermaid when scoped', () => {
    const plan = createEmptyPlan('scoped', 'Scoped POC');
    plan.answers.networkMicroSegmentationInScope = true;
    plan.answers.microSegmentationApproach = 'network-policy';
    plan.answers.upgradeValidationInScope = true;
    plan.answers.errataManagementInScope = true;
    const prompt = renderHldPrompt(plan);
    assert.match(prompt, /### Micro-segmentation \(Mermaid\)/);
    assert.match(prompt, /### Upgrade & errata path \(Mermaid\)/);
    assert.match(prompt, /Micro-segmentation in scope/);
    assert.match(prompt, /Upgrade validation in scope/);
  });

  it('requires day-2 and lifecycle chapters even when out of scope', () => {
    const plan = createEmptyPlan('minimal', 'Minimal POC');
    plan.answers.mtvMigrationInScope = false;
    plan.answers.vmBackupStrategy = 'not-in-scope';
    plan.answers.upgradeValidationInScope = false;
    plan.answers.errataManagementInScope = false;
    const prompt = renderHldPrompt(plan);
    assert.match(prompt, /11\. \*\*Virtualization and day-2\*\*/);
    assert.match(prompt, /12\. \*\*Lifecycle: upgrades and errata\*\*/);
    assert.match(prompt, /Every chapter below must appear/);
    assert.doesNotMatch(prompt, /### MTV migration path \(Mermaid\)/);
    assert.doesNotMatch(prompt, /### Backup & restore \(Mermaid\)/);
    assert.doesNotMatch(prompt, /### Upgrade & errata path \(Mermaid\)/);
  });

  it('summarizes mandatory pre-requisites without full runbook copy', () => {
    const plan = createEmptyPlan('prereq', 'Prereq POC');
    const prompt = renderHldPrompt(plan);
    assert.match(prompt, /Mandatory site pre-requisites \(summary/);
    assert.match(prompt, /do not copy as a runbook/i);
    assert.match(prompt, /Mandatory/);
  });
});

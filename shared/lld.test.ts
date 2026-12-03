import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { collectWarnings, renderLldMarkdown } from './lld.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('collectWarnings', () => {
  it('warns on LVMS + live migration', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageProvider = 'lvm';
    plan.answers.liveMigrationRequired = true;
    plan.answers.topologyMode = 'standard';
    const warnings = collectWarnings(plan);
    assert.ok(warnings.some((w) => w.includes('LVMS')));
  });

  it('warns on Metro-DR multi-cluster requirement', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vmDrStrategy = 'metro-dr';
    const warnings = collectWarnings(plan);
    assert.ok(warnings.some((w) => w.includes('multi-cluster')));
  });

  it('warns when disconnected without OLM catalogs', () => {
    const plan = createEmptyPlan('t');
    plan.answers.disconnectedInstall = true;
    plan.answers.olmCatalogMirrored = false;
    const warnings = collectWarnings(plan);
    assert.ok(warnings.some((w) => w.includes('OLM')));
  });

  it('includes network overlap via analyzePlan', () => {
    const plan = createEmptyPlan('t');
    plan.answers.machineNetworkCidr = '10.0.0.0/16';
    plan.answers.clusterNetworkCidr = '10.0.0.0/16';
    const warnings = collectWarnings(plan);
    assert.ok(warnings.some((w) => w.toLowerCase().includes('overlap')));
  });
});

describe('renderLldMarkdown', () => {
  it('renders a non-empty LLD for a default plan', () => {
    const plan = createEmptyPlan('t', 'Acme');
    const md = renderLldMarkdown(plan);
    assert.ok(md.includes('Acme'));
    assert.ok(md.length > 200);
  });
});

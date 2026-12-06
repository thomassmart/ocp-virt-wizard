import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildImplementationPhases, renderImplementationPlanMarkdown } from './implementationPlan.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('buildImplementationPhases', () => {
  it('returns structured phases with stable ids', () => {
    const plan = createEmptyPlan('test');
    const phases = buildImplementationPhases(plan);
    const ids = phases.map((p) => p.id);
    assert.ok(ids.includes('hardware'));
    assert.ok(ids.includes('networking'));
    assert.ok(ids.includes('storage'));
    assert.ok(ids.includes('install'));
    assert.ok(ids.includes('virtualization'));
    assert.ok(ids.includes('validation'));
    assert.equal(new Set(ids).size, ids.length);
  });

  it('includes disconnected phase when disconnected install is planned', () => {
    const plan = createEmptyPlan('test');
    plan.answers.disconnectedInstall = true;
    const phases = buildImplementationPhases(plan);
    assert.ok(phases.some((p) => p.id === 'disconnected'));
    const disc = phases.find((p) => p.id === 'disconnected')!;
    assert.match(disc.title, /oc-mirror/i);
    assert.equal(disc.docsPath, 'ocMirror');
    const text = disc.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    assert.ok(text.includes('oc mirror'));
    assert.ok(text.includes('--v2'));
    assert.ok(text.includes('imageset-config.yaml'));
    assert.ok(!text.includes('ImageContentSourcePolicy'));
  });

  it('omits oc-mirror phase when the install is connected', () => {
    const plan = createEmptyPlan('test');
    plan.answers.disconnectedInstall = false;
    const phases = buildImplementationPhases(plan);
    assert.ok(!phases.some((p) => p.id === 'disconnected'));
  });

  it('IPI install phase downloads openshift-install and stays bare-metal focused', () => {
    const plan = createEmptyPlan('test');
    plan.answers.installMethod = 'ipi';
    plan.answers.bmcReachable = true;
    plan.answers.ipiProvisioningMode = 'disabled';
    plan.answers.ocpVersion = '5.0';
    const install = buildImplementationPhases(plan).find((p) => p.id === 'install');
    assert.ok(install);
    assert.equal(install!.title, 'IPI install');
    const text = install!.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    assert.ok(text.includes('openshift-install'));
    assert.ok(text.includes('platform.baremetal') || text.includes('BMC'));
    assert.ok(!text.includes('cloud/virt provider quotas'));
    assert.equal(install!.docsPath, 'bareMetalIpi');
    const hrefs = install!.steps.flatMap((s) => s.substeps.map((sub) => sub.href).filter(Boolean));
    assert.ok(
      hrefs.some((h) => h?.includes('mirror.openshift.com') && h.includes('stable-5.0')),
      'IPI should link to the OCP client mirror',
    );
  });

  it('IPI + disconnected keeps openshift-install download and oc-mirror wiring', () => {
    const plan = createEmptyPlan('test');
    plan.answers.installMethod = 'ipi';
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'mirror.example.com:5000';
    const phases = buildImplementationPhases(plan);
    const disc = phases.find((p) => p.id === 'disconnected')!;
    const install = phases.find((p) => p.id === 'install')!;
    const discText = disc.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    const installText = install.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    assert.ok(discText.includes('oc mirror'));
    assert.ok(installText.includes('Download the latest openshift-install'));
    assert.ok(installText.includes('imageDigestSources'));
  });

  it('Agent + disconnected sequences mirror before agent create image', () => {
    const plan = createEmptyPlan('test');
    plan.answers.installMethod = 'agent';
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'artifactory.example.com:5000';
    plan.answers.olmCatalogMirrored = true;
    const phases = buildImplementationPhases(plan);
    const disc = phases.find((p) => p.id === 'disconnected')!;
    const install = phases.find((p) => p.id === 'install')!;
    const discText = disc.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    const installText = install.steps.flatMap((s) => s.substeps.map((sub) => sub.text)).join('\n');
    assert.ok(discText.includes('install-config.yaml'));
    assert.ok(discText.includes('agent create image') || installText.includes('agent create image'));
    assert.ok(installText.includes('Disconnected / mirror') || installText.includes('air-gapped'));
    assert.ok(installText.includes('agent-config.yaml'));
    assert.ok(!installText.includes('Install checklist'));
  });

  it('uses procedural runbook steps with substeps', () => {
    const plan = createEmptyPlan('test');
    const install = buildImplementationPhases(plan).find((p) => p.id === 'install');
    assert.ok(install);
    assert.ok(install!.steps.length >= 2);
    assert.ok(install!.steps.some((s) => s.substeps.length >= 3));
    const assisted = install!.steps.some((s) =>
      s.substeps.some((sub) => sub.href?.includes('console.redhat.com')),
    );
    assert.ok(assisted, 'assisted install should link to Hybrid Cloud Console');
  });

  it('renders markdown with phase headings and lettered substeps', () => {
    const plan = createEmptyPlan('demo-id', 'demo');
    const md = renderImplementationPlanMarkdown(plan);
    assert.match(md, /^# Implementation plan — demo\n/m);
    assert.match(md, /^## 1\. Hardware readiness/m);
    assert.match(md, /^### Step 1:/m);
    assert.match(md, /^a\) /m);
  });
});

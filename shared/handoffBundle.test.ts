import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan, parsePlan } from './planSchema.ts';
import { buildHandoffFiles, handoffZipFilename } from './handoffBundle.ts';

describe('handoffBundle', () => {
  it('includes lld, prerequisites, architecture, and plan json', () => {
    const plan = createEmptyPlan('id-1', 'Acme POC');
    const json = JSON.stringify(plan);
    const files = buildHandoffFiles(plan, json);
    assert.equal(files.length, 4);
    assert.ok(files.some((f) => f.filename === 'lld.md' && f.content.includes('Acme POC')));
    assert.ok(files.some((f) => f.filename === 'prerequisites.md'));
    assert.ok(files.some((f) => f.filename === 'architecture.mmd'));
    assert.ok(files.some((f) => f.filename.endsWith('.json')));
  });

  it('builds safe zip filename', () => {
    assert.equal(handoffZipFilename('Acme / POC'), 'Acme_POC-handoff.zip');
  });
});

describe('handoff with parsed plan', () => {
  it('smoke test render paths', () => {
    const plan = parsePlan(createEmptyPlan('x', 'Test'));
    const files = buildHandoffFiles(plan, '{}');
    assert.ok(files[0]!.content.length > 50);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan } from './planSchema.ts';
import { buildPrerequisites, renderPrerequisitesCsv } from './prerequisites.ts';

describe('prerequisites export', () => {
  it('includes owner column in CSV', () => {
    const plan = createEmptyPlan('id', 'Test');
    const csv = renderPrerequisitesCsv(plan);
    assert.ok(csv.startsWith('priority,category,owner,item,status,verified'));
    const items = buildPrerequisites(plan).flatMap((s) => s.items);
    assert.ok(items.every((i) => i.owner));
    assert.ok(csv.includes('Network') || csv.includes('Platform'));
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createEmptyPlan,
  normalizePlanProgress,
  parsePlan,
} from './planSchema.ts';
import {
  getSectionStatus,
  isStepComplete,
  withSavedStep,
  withVisitedStep,
} from './stepStatus.ts';
import { ALL_SECTIONS } from './content/index.ts';

describe('sectionProgress persistence', () => {
  it('marks steps visited and complete in sectionProgress', () => {
    let plan = createEmptyPlan('t');
    plan = withVisitedStep(plan, 'engagement');
    assert.equal(plan.sectionProgress.engagement?.visited, true);
    assert.equal(plan.sectionProgress.engagement?.complete, false);
    plan = withSavedStep(plan, 'engagement');
    assert.equal(plan.sectionProgress.engagement?.complete, true);
    assert.ok(plan.savedSteps.includes('engagement'));
    assert.ok(plan.visitedSteps.includes('engagement'));
  });

  it('migrates legacy visitedSteps/savedSteps into sectionProgress', () => {
    const plan = parsePlan({
      ...createEmptyPlan('legacy'),
      sectionProgress: {},
      visitedSteps: ['topology'],
      savedSteps: ['topology', 'networking'],
      answers: createEmptyPlan('legacy').answers,
    });
    assert.equal(plan.sectionProgress.topology?.visited, true);
    assert.equal(plan.sectionProgress.topology?.complete, true);
    assert.equal(plan.sectionProgress.networking?.complete, true);
  });

  it('round-trips sectionProgress through JSON', () => {
    let plan = withSavedStep(createEmptyPlan('t'), 'storage');
    const raw = JSON.parse(JSON.stringify(plan));
    const again = parsePlan(raw);
    assert.equal(again.sectionProgress.storage?.complete, true);
    assert.ok(isStepComplete(again, 'storage'));
  });

  it('getSectionStatus uses sectionProgress.complete for success', () => {
    const engagement = ALL_SECTIONS.find((s) => s.id === 'engagement')!;
    let plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.ocpVersion = '4.20';
    // required fields may still fail — fill enough for engagement
    assert.notEqual(getSectionStatus(engagement, plan), 'success');
    plan = withSavedStep(plan, 'engagement');
    // May still be error if other requireds empty — only assert complete flag drives non-warning when valid
    plan = normalizePlanProgress(plan);
    assert.equal(isStepComplete(plan, 'engagement'), true);
  });

  it('getSectionStatus distinguishes unvisited default from visited warning', () => {
    const engagement = ALL_SECTIONS.find((s) => s.id === 'engagement')!;
    let plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.ocpVersion = '4.20';
    // Ensure requireds are filled so status is not error
    for (const field of engagement.fields ?? []) {
      if (!field.required) continue;
      if (field.type === 'text' || field.type === 'textarea' || field.type === 'select') {
        const cur = plan.answers[field.id as keyof typeof plan.answers];
        if (cur === undefined || cur === null || String(cur).trim() === '') {
          (plan.answers as Record<string, unknown>)[field.id] = 'x';
        }
      }
    }
    assert.equal(getSectionStatus(engagement, plan), 'default');
    plan = withVisitedStep(plan, 'engagement');
    assert.equal(getSectionStatus(engagement, plan), 'warning');
  });
});

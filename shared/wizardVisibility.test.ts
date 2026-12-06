import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEmptyPlan } from './planSchema.ts';
import {
  filterVisibleSections,
  isSectionVisibleInWizard,
  listVisibleContentSectionIds,
} from './wizardVisibility.ts';
import {
  observabilitySection,
  securityLifecycleSection,
  virtualizationSection,
  capacitySection,
} from './content/sections.ts';

describe('wizardVisibility', () => {
  it('hides Observability and Security & lifecycle when Advanced is off', () => {
    const plan = createEmptyPlan('t');
    assert.equal(isSectionVisibleInWizard(observabilitySection, plan.answers, false), false);
    assert.equal(
      isSectionVisibleInWizard(securityLifecycleSection, plan.answers, false),
      false,
    );
    assert.equal(isSectionVisibleInWizard(virtualizationSection, plan.answers, false), false);
  });

  it('shows those sections when Advanced is on', () => {
    const plan = createEmptyPlan('t');
    assert.equal(isSectionVisibleInWizard(observabilitySection, plan.answers, true), true);
    assert.equal(isSectionVisibleInWizard(virtualizationSection, plan.answers, true), true);
  });

  it('keeps Cluster capacity visible for the summary panel', () => {
    const plan = createEmptyPlan('t');
    assert.equal(isSectionVisibleInWizard(capacitySection, plan.answers, false), true);
  });

  it('filters ALL_SECTIONS for sidebar rendering', () => {
    const plan = createEmptyPlan('t');
    const visible = filterVisibleSections(
      [observabilitySection, capacitySection],
      plan.answers,
      false,
    );
    assert.equal(visible.length, 1);
    assert.equal(visible[0]!.id, 'capacity');
  });

  it('listVisibleContentSectionIds omits hidden advanced-only leaves', () => {
    const plan = createEmptyPlan('t');
    const ids = listVisibleContentSectionIds(plan.answers, false);
    assert.ok(!ids.includes('observability'));
    assert.ok(!ids.includes('security-lifecycle'));
    assert.ok(!ids.includes('virtualization'));
    assert.ok(ids.includes('capacity'));
    assert.ok(ids.includes('operators'));
  });
});

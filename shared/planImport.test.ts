import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyNetworkDerivations } from './answerDerivations.ts';
import {
  createDefaultAnswers,
  createEmptyPlan,
  mergeImportedAnswers,
  parsePlan,
} from './planSchema.ts';

describe('mergeImportedAnswers', () => {
  it('fills fields missing from older plan JSON with current defaults', () => {
    const old = createEmptyPlan('old');
    const { selectedOperators: _ignored, ...legacyAnswers } = old.answers;
    const merged = applyNetworkDerivations(
      mergeImportedAnswers(legacyAnswers as typeof old.answers),
    );
    assert.ok(merged.selectedOperators.includes('mtv'));
    assert.ok(merged.selectedOperators.includes('openshift-virtualization'));
  });

  it('preserves explicit imported values while adding new defaults', () => {
    const defaults = createDefaultAnswers();
    const merged = mergeImportedAnswers({
      ...defaults,
      customerName: 'Imported customer',
      mtvMigrationInScope: false,
    });
    assert.equal(merged.customerName, 'Imported customer');
    assert.equal(merged.mtvMigrationInScope, false);
    assert.ok(Array.isArray(merged.selectedOperators));
  });

  it('defaults Critical Success Factors to three empty slots', () => {
    assert.deepEqual(createDefaultAnswers().pocGoals, [
      { factor: '', metric: '' },
      { factor: '', metric: '' },
      { factor: '', metric: '' },
    ]);
  });

  it('coerces legacy POC goals text into a Critical Success Factors list', () => {
    const parsed = parsePlan({
      schemaVersion: 2,
      id: 'legacy-goals',
      name: 'Legacy goals',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      answers: {
        pocGoals: 'Migrate VMs with MTV; prove live migration; restore from backup',
      },
    });
    assert.deepEqual(parsed.answers.pocGoals, [
      { factor: 'Migrate VMs with MTV', metric: '' },
      { factor: 'prove live migration', metric: '' },
      { factor: 'restore from backup', metric: '' },
    ]);
  });

  it('preserves factor and metric when importing CSF objects', () => {
    const parsed = parsePlan({
      schemaVersion: 2,
      id: 'csf-metric',
      name: 'CSF metric',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      answers: {
        pocGoals: [
          { factor: 'Prove live migration', metric: '5 VMs, 0 unplanned downtime' },
        ],
      },
    });
    assert.deepEqual(parsed.answers.pocGoals, [
      { factor: 'Prove live migration', metric: '5 VMs, 0 unplanned downtime' },
    ]);
  });

  it('round-trips through parsePlan and merge on import-shaped payloads', () => {
    const parsed = parsePlan({
      schemaVersion: 2,
      id: 'legacy',
      name: 'Legacy plan',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      answers: {
        customerName: 'University of Canterbury',
        userWorkloadMonitoring: true,
        mtvMigrationInScope: false,
      },
    });
    const merged = mergeImportedAnswers(parsed.answers);
    assert.equal(merged.customerName, 'University of Canterbury');
    assert.equal(merged.userWorkloadMonitoring, true);
    assert.equal(merged.ocpVersion, defaultsMatch().ocpVersion);
  });
});

function defaultsMatch() {
  return createDefaultAnswers();
}

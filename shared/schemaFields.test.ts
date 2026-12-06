import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ALL_SECTIONS } from './content/index.ts';
import type { FieldDef, SectionDef } from './content/types.ts';
import { PlanAnswersSchema } from './planSchema.ts';

/** Schema keys intentionally without a wizard FieldDef (derived or import-compat notes). */
const SCHEMA_ONLY_KEYS = new Set([
  'haControlPlane',
  'sriovRequired',
  'nadCniBackend',
  'coresPerSocket',
  'secondaryNetworkNotes',
  'networkNotes',
  'installNotes',
  'virtNotes',
  /** Derived from nodeNics when inventory is set. */
  'nicsPerNode',
  'nicSpeedGbps',
]);

function collectFields(sections: SectionDef[]): FieldDef[] {
  return sections.flatMap((s) =>
    s.subsections?.length
      ? collectFields(s.subsections)
      : s.fields,
  );
}

describe('FieldDef ↔ PlanAnswersSchema', () => {
  it('every FieldDef.id exists on PlanAnswersSchema', () => {
    const schemaKeys = new Set(Object.keys(PlanAnswersSchema.shape));
    const fields = collectFields(ALL_SECTIONS);
    for (const field of fields) {
      assert.ok(
        schemaKeys.has(field.id),
        `FieldDef "${field.id}" missing from PlanAnswersSchema`,
      );
    }
  });

  it('every PlanAnswersSchema key has a FieldDef or is allowlisted', () => {
    const fieldIds = new Set(collectFields(ALL_SECTIONS).map((f) => f.id));
    for (const key of Object.keys(PlanAnswersSchema.shape)) {
      assert.ok(
        fieldIds.has(key as keyof typeof PlanAnswersSchema.shape) || SCHEMA_ONLY_KEYS.has(key),
        `PlanAnswersSchema key "${key}" has no FieldDef and is not allowlisted`,
      );
    }
  });
});

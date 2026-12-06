# Phase 2 — Workshop and handoff

**Goal:** Help field SAs run workshops and hand a single artifact to customers; help customer leads understand preset assumptions and assign site work.

**Estimated effort:** 3–5 days

**Personas served:** Priya (field SA), Elena (customer infra lead)

---

## Deliverables

### 1. Review issue deep-links

**Problem:** Conflicts and warnings on the Review step are not actionable — no navigation to the field that caused them.

**Approach:**

- Add optional `sectionId` and `fieldId` to each `analyzePlan()` issue in [shared/planAnalysis.ts](../shared/planAnalysis.ts).
- Extend issue type: `{ id, severity, message, sectionId?, fieldId? }`.
- In [ReviewStep.tsx](../src/components/ReviewStep.tsx), render a “Fix in {section}” link that calls wizard navigation (pass `onJumpToStep` from [App.tsx](../src/App.tsx) or a plan context callback).
- Map stable issue IDs in tests ([shared/planAnalysis.test.ts](../shared/planAnalysis.test.ts)).

**Acceptance criteria:**

- Every error-level issue has a deep-link where a single field is the fix.
- Clicking the link switches wizard step and scrolls/focuses the field when possible.

---

### 2. Customer handoff ZIP

**Problem:** SAs download LLD, prerequisites, diagrams, and plan JSON separately.

**Approach:**

- New module [shared/handoffBundle.ts](../shared/handoffBundle.ts) composing:
  - `renderLldMarkdown(plan)` from [lld.ts](../shared/lld.ts)
  - `renderPrerequisitesMarkdown(plan)` from [prerequisites.ts](../shared/prerequisites.ts)
  - Primary architecture Mermaid from [architectureDiagram.ts](../shared/architectureDiagram.ts)
  - `plan.json` (full export)
- Use existing `jszip` dependency; add download button on Review, Prerequisites, or Utilities.
- Filename: `{safePlanName}-handoff.zip`

**Acceptance criteria:**

- One-click ZIP contains at least: `lld.md`, `prerequisites.md`, `architecture.mmd`, `plan.json`.
- Works in browser without server changes (client-side ZIP).

---

### 3. Preset transparency card

**Problem:** When Advanced is off, MTV/ODF/LM net/Assisted defaults are invisible until Review.

**Approach:**

- On Topology step (and optionally Review), show a card listing the active preset bundle from [presetBundle.ts](../shared/presetBundle.ts) / [topology.ts](../shared/topology.ts).
- Reuse or extend [AssumedDefaultsSummary.tsx](../src/components/AssumedDefaultsSummary.tsx).
- Include: storage provider, live migration, dedicated nets, install method, MTV scope, logging/monitoring posture.

**Acceptance criteria:**

- User sees full preset summary before leaving Topology when Advanced is off.
- Card updates when topology mode changes.

---

### 4. Prerequisites owner column + CSV export

**Problem:** Site teams need RACI; Markdown alone is awkward for Jira/ServiceNow.

**Approach:**

- Add `owner?: 'network' | 'dns' | 'security' | 'platform' | 'storage'` to `PrereqItem` in [prerequisites.ts](../shared/prerequisites.ts).
- Tag each generated item with a default owner.
- Update [PrerequisitesStep.tsx](../src/components/PrerequisitesStep.tsx):
  - Show owner column in accordion
  - Add “Download CSV” alongside Markdown
- CSV columns: `priority`, `category`, `owner`, `item`, `status`, `verified`

**Acceptance criteria:**

- Every prerequisite has an owner label.
- CSV imports cleanly into spreadsheet/ticket tools.

---

## Dependencies

- Phase 1 (Guide on, incumbent alerts) improves workshop flow before handoff work.
- Deep-links require stable wizard step IDs from [wizardSteps.ts](../src/lib/wizardSteps.ts).

## Out of scope (Phase 2)

- Auth / read-only share (Phase 4)
- Export YAML quality (Phase 3)
- Scenario templates (Phase 4)

## Test plan

- Unit tests for handoff bundle file list and markdown inclusion
- Plan analysis deep-link mapping tests
- Prerequisites owner + CSV render tests
- Manual: create plan → Review → click issue link → land on correct step

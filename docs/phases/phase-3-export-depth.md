# Phase 3 — Technical depth

**Goal:** Make config export trustworthy for platform engineers; close Architecture Guide export gaps.

**Estimated effort:** 1–2 weeks

**Personas served:** Marcus (platform / SVT engineer), Priya (sets customer expectations on YAML quality)

---

## Deliverables

### 1. Export readiness badges

**Problem:** Marcus cannot tell which YAML areas are apply-ready vs stub placeholders.

**Approach:**

- Define per-area readiness: `ready` | `stub` | `not-exported` in [configExport.ts](../shared/configExport.ts).
- Show PatternFly `Label` badges in [ConfigExportStep.tsx](../src/components/ConfigExportStep.tsx) for each collapsible area.
- Legend at top: “Ready = review before apply; Stub = REPLACE_WITH placeholders; Not exported = no artifact for this install path.”

**Acceptance criteria:**

- Every export area shows a badge.
- Assisted/Agent install paths show install-config as `not-exported` with explanation.

---

### 2. Gate config export on plan errors

**Problem:** YAML downloads proceed even when Review shows blocking conflicts.

**Approach:**

- In [ConfigExportStep.tsx](../src/components/ConfigExportStep.tsx), call `analyzePlan(plan)` on render.
- If `severity === 'error'`, show danger Alert and disable ZIP download (allow per-area view with warning).
- Link to Review step.

**Acceptance criteria:**

- Plans with CIDR overlap errors cannot download ZIP without explicit override (optional “Download anyway” for SAs).

---

### 3. Wire priority `exportHint: future:*` fields

**Problem:** Expert answers and advanced networking fields are capture-only.

**Priority wiring** (in [configExport.ts](../shared/configExport.ts)):

| Field / answer | Export artifact |
|----------------|-----------------|
| `nicBonding` + `nmstateDesired` | NMState `NodeNetworkConfigurationPolicy` LACP bond |
| `vipMechanism === 'metallb'` | `IPAddressPool` + `L2Advertisement` stubs |
| `deschedulerInScope` | `KubeDescheduler` CR (not comment-only) |
| `multusSecondaryNetworks` + SR-IOV | `SriovNetworkNodePolicy` stub |
| `disconnectedInstall` | oc-mirror v2 `ImageSetConfiguration` (client); apply generated `cluster-resources` (IDMS/ITMS/CatalogSource) after install |

**Acceptance criteria:**

- Each wired field has a test in [configExport.test.ts](../shared/configExport.test.ts).
- Generated YAML includes plan-specific values where answers exist (CIDRs, names), placeholders elsewhere.

---

### 4. ODF + MetalLB operator auto-sync

**Problem:** Operators not selected when storage/LB choices imply them.

**Approach:**

- Extend [syncDerivedOperatorSelections](../shared/operators.ts) and [syncDerivedOperatorsFromAnswers](../shared/answerDerivations.ts):
  - `storageProvider === 'odf'` → ensure `odf` operator
  - `vipMechanism === 'metallb'` → ensure `metallb` operator
- Mirror MTV pattern: toggle updates source answers via `operatorToggleAnswerPatch`.

**Acceptance criteria:**

- Selecting ODF storage adds ODF operator; deselecting removes when safe.
- Tests in [operators.test.ts](../shared/operators.test.ts).

---

### 5. Assisted / Agent install stub

**Problem:** Recommended install paths produce no install artifacts.

**Approach:**

- Add `agent-config.yaml` checklist or minimal stub when `installMethod === 'assisted' | 'agent'`.
- Document in export area description what Assisted Installer UI still requires (hosts, networking).

**Acceptance criteria:**

- Assisted plans get a non-empty install area with actionable checklist markdown or YAML comments.

---

### 6. YAML snapshot tests

**Approach:**

- Golden-file tests for variants: standard+ODF+UPI, compact+LVMS, disconnected+OIDC.
- Snapshot `renderAllConfigExport()` output; update on intentional changes.

**Acceptance criteria:**

- CI catches accidental export regressions.
- Extend [lld.test.ts](../shared/lld.test.ts) with `renderLldMarkdown` smoke test.

---

## Dependencies

- Phase 2 handoff ZIP optional but complementary (LLD quality matters in bundle).
- Operator toggle bidirectional sync (MTV fix) is prerequisite pattern for ODF/MetalLB.

## Out of scope (Phase 3)

- Live `oc apply --dry-run` (needs cluster or offline schema validator)
- ACM, cert-manager operators unless POC scope expands

## Test plan

- Expand [configExport.test.ts](../shared/configExport.test.ts) and [operators.test.ts](../shared/operators.test.ts)
- Manual: standard plan → export ZIP → verify badges match file contents
- Manual: introduce CIDR error → confirm export gated

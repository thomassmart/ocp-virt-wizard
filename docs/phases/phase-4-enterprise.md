# Phase 4 — Enterprise readiness

**Goal:** Safe multi-user deployment, faster workshop starts, and customer-facing presentation modes.

**Estimated effort:** Larger / multi-sprint

**Personas served:** All three — Priya (workshops), Marcus (deployed instances), Elena (self-serve + trust)

---

## Deliverables

### 1. Auth proxy documentation + optional env flag

**Problem:** `/api/plans` has no authentication ([README.md](../README.md)); risky on untrusted networks.

**Approach:**

- Document OpenShift Route + OAuth proxy pattern in README (forward auth headers, TLS).
- Optional `AUTH_REQUIRED=true` + `AUTH_HEADER` in [server/index.ts](../server/index.ts) — reject unauthenticated API writes.
- In-UI banner when auth is disabled: “Plans on this server are readable by anyone with network access.”

**Acceptance criteria:**

- README includes copy-paste OAuth proxy example for OpenShift.
- When `AUTH_REQUIRED` is set, anonymous POST/PUT/DELETE return 401.

---

### 2. Read-only share link

**Problem:** Customers need to view a plan without edit access to shared server.

**Approach:**

- **Option A:** Static handoff ZIP URL (object storage) — build on Phase 2 bundle.
- **Option B:** `GET /api/plans/:id/readonly` tokenized route — server renders HTML summary or returns JSON with `Cache-Control`.
- UI: “Share read-only link” on Review generates time-limited token or downloads static bundle.

**Acceptance criteria:**

- Recipient can view LLD summary + prerequisites + diagram without write API access.
- No customer PII exposed in URL beyond opaque token.

---

### 3. POC scenario templates

**Problem:** Every plan starts empty; SAs repeat the same VMware migration / greenfield lab setup.

**Approach:**

- Template definitions in [shared/planTemplates.ts](../shared/planTemplates.ts):
  - `vmware-migration-poc` — incumbent vmware, MTV on, standard topology
  - `greenfield-virt-lab` — incumbent none, compact, HTPasswd
  - `disconnected-eval` — agent-based air gap, oc-mirror ImageSet, mirror registry notes
  - `ipi-baremetal-lab` — bare-metal IPI with Redfish (provisioning network disabled)
- “New plan from template” in [PlanToolbar.tsx](../src/components/PlanToolbar.tsx) dropdown.

**Acceptance criteria:**

- Template applies answers + incumbent + topology preset in one action.
- User can still change any field after template load.

---

### 4. Workshop / present mode

**Problem:** Full wizard UI is cluttered for screen-sharing with customers.

**Approach:**

- Toolbar toggle **Present** — simplified layout:
  - Hide advanced toolbar clutter (optional)
  - Full-width architecture diagram + topology summary + prerequisite progress
  - Read-only form fields (optional lock)
- Route or query param: `?mode=present`

**Acceptance criteria:**

- Present mode suitable for 1080p screen share without scrolling through form fields.
- Exit returns to full editor.

---

## Additional items (from persona review, deferred)

| Item | Notes |
|------|-------|
| Plan duplicate / version history | Load modal enhancements |
| Autosave + offline queue | [usePlan.tsx](../src/hooks/usePlan.tsx) |
| Exec summary one-pager | Separate from full LLD |
| Cloud platform paths | AWS/Azure/GCP/vSphere stubs |
| Assisted Installer API pull | Large integration |

---

## Dependencies

- Phase 2 customer handoff ZIP feeds read-only share option.
- Phase 3 export badges set expectations before sharing YAML externally.

## Security review checklist

- [ ] Auth proxy tested on OpenShift 4.x Route
- [ ] Read-only tokens expire
- [ ] No pull secrets in shared bundles
- [ ] Plan list API does not leak across tenants when auth enabled

## Test plan

- Integration tests for auth middleware
- E2E: template → present mode → handoff ZIP
- Pen-test style: unauthenticated write blocked when auth on

# Phase 1 — Quick UX wins

**Status:** Implemented

**Goal:** Lower friction for workshops and customer self-serve without changing planning logic.

**Estimated effort:** 1–2 days

**Personas served:** Priya (field SA), Elena (customer infra lead)

---

## Deliverables

### 1. Guide on by default

**Files:** [shared/planSchema.ts](../shared/planSchema.ts)

- Change `showGuide: z.boolean().default(true)`
- Change `createEmptyPlan()` → `showGuide: true`

---

### 2. Engagement onboarding nudge

**Files:** [src/components/SectionForm.tsx](../src/components/SectionForm.tsx)

Show info `Alert` when `section.id === 'engagement'` and (`!customerName.trim()` OR `incumbentPlatform === 'none'`):

> Set **Customer name** and **Incumbent virtualization platform** first — the Guide uses your platform choice to translate VMware, Hyper-V, and other concepts throughout the wizard.

---

### 3. Inline incumbent alerts

**Files:** New [src/components/IncumbentStepAlert.tsx](../src/components/IncumbentStepAlert.tsx), [SectionForm.tsx](../src/components/SectionForm.tsx)

- Use `getStepGuide(sectionId, answers, showAdvanced).incumbentTip` from [guide.ts](../shared/content/guide.ts)
- Render when `incumbentPlatform !== 'none'` and tip has body
- Place below `StepHeader`, above form fields

---

### 4. Plain-language field subtitles (top 10 jargon fields)

**Files:** [shared/content/types.ts](../shared/content/types.ts) (`plainLabel?: string`), [FieldWithTooltip.tsx](../src/components/FieldWithTooltip.tsx), [sections.ts](../shared/content/sections.ts)

| Field ID | `plainLabel` |
|----------|----------------|
| `liveMigrationRequired` | Like vMotion — move running VMs between hosts without downtime |
| `clusterNetworkCidr` | Internal IP range for pods (OVN-Kubernetes); set at install |
| `rwxAvailable` | Shared disk access across nodes — like a vSphere datastore |
| `multusSecondaryNetworks` | Extra virtual networks for VMs beyond the default pod network |
| `dedicatedLiveMigrationNetwork` | Separate network for VM memory copy during migration (like vMotion VLAN) |
| `storageProvider` | Where VM disks live — cluster software (ODF), local disks (LVMS), or external array |
| `vipMechanism` | How users reach the cluster API and applications (VIP or load balancer) |
| `identityProvider` | How people log in — lab passwords (HTPasswd) or corporate SSO (OIDC) |
| `kubeadminPlan` | Built-in emergency admin account created at install — remove after real IdP works |
| `nmstateDesired` | Declarative host networking (VLANs, bonds) applied to each node |

Render `plainLabel` as `HelperText` under the form group label in `FieldWithTooltip`.

---

### 5. Utilities — customer vs SA tools split

**Files:** [src/components/UtilitiesStep.tsx](../src/components/UtilitiesStep.tsx)

**Customer-facing (expanded by default):**

1. Architecture diagram
2. Light LLD (Markdown / PDF)
3. Implementation plan

**SA tools (collapsed `ExpandableSection`):**

- Generate LLM prompt
- POC presentation prompt

Update step description to lead with customer deliverables.

---

### 6. README dual-audience

**Files:** [README.md](../README.md)

- Opening paragraph: for **customer infrastructure teams and Red Hat field staff** planning a bare-metal OpenShift Virtualization POC
- Note that **Guide is on by default** for new plans

---

### 7. Label rename (no schema change)

**Files:** [sections.ts](../shared/content/sections.ts)

- `redHatterContact` label → **Vendor / partner contact**
- Tooltip → “Red Hat or partner lead for this POC (optional for customer self-serve plans).”

---

## Test plan

- `npm test` — update any test expecting `showGuide: false` on new plans
- `npm run build` — TypeScript clean
- Manual:
  - New plan → Guide drawer open
  - Engagement shows onboarding alert
  - Set incumbent VMware → Networking shows inline tip
  - RWX field shows plain-language subtitle
  - Utilities → SA tools collapsed, LLD/implementation visible first

---

## Dependencies

None — can ship independently of Phases 2–4.

See also: [phase-2-handoff.md](./phase-2-handoff.md), [phase-3-export-depth.md](./phase-3-export-depth.md), [phase-4-enterprise.md](./phase-4-enterprise.md).

import type { Plan } from './planSchema.ts';
import { relevantDiagrams } from './diagrams.ts';
import { buildPrerequisites, groupPrereqItemsByTopic } from './prerequisites.ts';
import {
  hldAppendixDocs,
  incumbentTerminology,
  pushPlanFacts,
} from './promptHelpers.ts';

/** Summarize mandatory site pre-requisites for HLD scope / open-decisions sections. */
function pushMandatoryPrerequisitesSummary(lines: string[], plan: Plan) {
  const sections = buildPrerequisites(plan);
  const mandatory = sections.find((s) => s.id === 'mandatory');
  if (!mandatory || mandatory.items.length === 0) return;

  lines.push('');
  lines.push('### Mandatory site pre-requisites (summary — do not copy as a runbook)');
  lines.push(
    'Summarize these under Purpose/scope or Open decisions. Do not reproduce as a step-by-step install checklist.',
  );
  for (const group of groupPrereqItemsByTopic(mandatory.items)) {
    lines.push(`- **${group.topic}**`);
    for (const prereq of group.items) {
      lines.push(`  - ${prereq.text}`);
    }
  }
}

/** Build an LLM prompt that produces a customer-facing Google Doc high-level design (HLD). */
export function renderHldPrompt(plan: Plan): string {
  const a = plan.answers;
  const terms = incumbentTerminology(a.incumbentPlatform);
  const appendix = hldAppendixDocs(a);
  const diagrams = relevantDiagrams(plan);

  const lines: string[] = [];

  lines.push(
    'You are a Red Hat OpenShift Virtualization specialist who prepares customer-facing high-level design (HLD) documents for architects, platform owners, and sponsors.',
  );
  lines.push('');
  lines.push(
    'Create a **Google Doc** high-level design for a single-cluster OpenShift Virtualization POC. This is a design document — not a slide deck, not a Light LLD field dump, and not an install runbook. Write in prose with headings and tables where helpful. Do **not** use a hard sales CTA.',
  );
  lines.push('');
  lines.push('## Branding & style');
  lines.push(
    '- If the user attached a Google Doc, treat it as the **primary style and brand guide** (fonts, colors, heading styles, logo, cover page, table formatting). Match that look closely.',
  );
  lines.push(
    '- Prefer Red Hat / OpenShift product naming and accurate technical language. Do not invent non-Red Hat product claims.',
  );
  lines.push(
    '- Keep the document scannable: clear headings, short paragraphs, tables for CSFs and capacity. This is document-length prose — not bullet-only slides.',
  );
  lines.push('');
  lines.push('## Document rules');
  lines.push('- Do **not invent** missing customer facts. Mark undecided items as open.');
  lines.push('- Call out decisions **already made** in the plan as decided — do not present them as open options.');
  lines.push('- Prefer “we propose / this POC will use …” over exhaustive comparison matrices.');
  lines.push('- Prefer official Red Hat guidance; do not cite third-party blogs as primary sources.');
  lines.push(
    '- **Every chapter below must appear** in the document. If a topic is out of scope for this POC, write a short “Not in scope for this POC” subsection — do not invent a design and do not omit the chapter.',
  );
  lines.push(
    '- **Render the Mermaid diagrams** provided below to PNG/SVG and embed them in the matching chapter. If rendering fails, place the Mermaid source in the appendix and describe the topology in text. Do not redraw from scratch unless the diagram fails to parse.',
  );
  lines.push('');
  lines.push('## Fixed HLD outline (required section order)');
  lines.push(
    'Use these chapter titles (adapt to match the attached Google Doc heading styles if provided):',
  );
  lines.push(
    '1. **Document control** — title, customer, Red Hatter, OCP version; state this is an HLD for a single-cluster OpenShift Virtualization POC, not an LLD or runbook.',
  );
  lines.push(
    '2. **Purpose, scope, and Critical Success Factors** — what the POC must prove; timeline and decision-maker if set. Summarize mandatory site pre-requisites (see planner summary below) — do not copy them as a runbook.',
  );
  lines.push(
    '3. **Current environment** — incumbent platform context and why OpenShift Virtualization for this engagement. Light terminology bridge only when incumbent is set.',
  );
  lines.push(
    '4. **Proposed architecture** — embed the architecture Mermaid diagram; topology, HA, live-migration posture, capacity snapshot.',
  );
  lines.push(
    '5. **Hardware and capacity** — CPU, RAM, disks, NICs, BMC/UEFI from the plan; computed capacity including HA (N−1) when applicable. Design-level — not a full BOM spreadsheet.',
  );
  lines.push(
    '6. **Networking** — embed the networking Mermaid diagram; CIDRs, VIP/LB, DNS, optional LM/storage/Multus/SR-IOV/NMState. Micro-segmentation subsection + diagram when in scope; otherwise state not in scope.',
  );
  lines.push(
    '7. **Storage** — embed the storage Mermaid diagram; provider, RWX vs live migration, StorageClass intent, dedicated storage network if planned.',
  );
  lines.push(
    '8. **Identity, access, and tenancy** — IdP, kubeadmin plan, roles/namespaces. Embed the identity diagram when an IdP is chosen; otherwise cover kubeadmin / not-yet-decided posture.',
  );
  lines.push(
    '9. **Security** — always present: Secure Boot, disconnected/mirroring, node fencing, NetworkPolicy/ANP (when micro-seg in scope), Compliance Operator (when selected). Explicitly mark items not in scope.',
  );
  lines.push(
    '10. **Install and day-0** — embed the install-flow diagram; method, boot, connected vs disconnected; what gets configured after install. No step-by-step runbook.',
  );
  lines.push(
    '11. **Virtualization and day-2** — always present: density, default VM network, snapshots, backup/DR, MTV, golden images, observability. In-scope items get design + matching diagrams (MTV, backup); out-of-scope items get “Not in scope for this POC”.',
  );
  lines.push(
    '12. **Lifecycle: upgrades and errata** — always present; embed the lifecycle diagram when upgrade/errata validation is in scope; otherwise state not in scope.',
  );
  lines.push(
    '13. **Open decisions and assumptions** — decided vs still open; engagement notes if present.',
  );
  lines.push(
    '14. **Appendix** — Red Hat documentation URLs from this prompt; Mermaid sources if diagrams could not be embedded.',
  );
  lines.push('');
  lines.push('## How to talk about decisions');
  lines.push('- Explicitly call out decisions already made in the plan.');
  lines.push(
    '- Where helpful, add a **light** incumbent terminology bridge in the Current environment chapter — one short mapping, not a glossary dump.',
  );
  lines.push(
    '- For each design chapter: state the decision, the rationale, and what remains open.',
  );

  if (terms.length) {
    lines.push('');
    lines.push(`## Light terminology bridge (incumbent: ${a.incumbentPlatform})`);
    lines.push('Use sparingly in the Current environment chapter:');
    for (const t of terms) {
      lines.push(`- ${t}`);
    }
  }

  lines.push('');
  lines.push('## Plan facts (source of truth — do not contradict)');
  pushPlanFacts(lines, plan, {
    secretContext: 'document',
    alwaysIncludeSecurityLifecycle: true,
  });
  pushMandatoryPrerequisitesSummary(lines, plan);

  lines.push('');
  lines.push('## Mermaid diagrams (render into matching chapters)');
  lines.push(
    'Use these exact diagrams as visuals. Render to PNG/SVG for the Google Doc; if rendering fails, place the source in the appendix and describe the topology in text.',
  );
  for (const diagram of diagrams) {
    lines.push('');
    lines.push(`### ${diagram.title} (Mermaid)`);
    lines.push(diagram.description);
    lines.push('```mermaid');
    lines.push(diagram.render(plan));
    lines.push('```');
  }

  lines.push('');
  lines.push('## Appendix — Red Hat documentation (include these URLs)');
  lines.push('Use only these Red Hat documentation links (plus others from docs.redhat.com if truly needed):');
  for (const doc of appendix) {
    lines.push(`- ${doc.title}: ${doc.url}`);
  }

  lines.push('');
  lines.push('## Please');
  lines.push(
    '1. Create the Google Doc following the fixed HLD outline — every chapter present, with “Not in scope” where applicable.',
  );
  lines.push(
    '2. Match the attached Google Doc branding/style guide if provided; otherwise use a clean Red Hat–appropriate document style.',
  );
  lines.push(
    '3. Embed all in-scope Mermaid diagrams in their matching chapters (architecture, networking, storage, identity, install flow, and conditional micro-seg / MTV / backup / lifecycle).',
  );
  lines.push('4. Call out existing decisions; use light incumbent terminology where it helps comfort.');
  lines.push(
    '5. This is an HLD — design decisions and rationale only. No install runbook, no Light LLD field dump, no slide deck, no hard sales CTA.',
  );
  lines.push('6. Put Red Hat documentation links in the appendix.');
  lines.push('');

  return lines.join('\n');
}

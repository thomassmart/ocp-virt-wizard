import type { Plan } from './planSchema.ts';
import {
  renderArchitectureMermaid,
  renderLifecycleMermaid,
  renderMicroSegmentationMermaid,
  renderNetworkingMermaid,
} from './architectureDiagram.ts';
import {
  buildPrerequisites,
  groupPrereqItemsByTopic,
} from './prerequisites.ts';
import {
  incumbentTerminology,
  pitchAppendixDocs,
  pushPlanFacts,
} from './promptHelpers.ts';

/** Embed the planner's site readiness checklist for timeline / immediate-next-steps slides. */
function pushPrerequisites(lines: string[], plan: Plan) {
  const sections = buildPrerequisites(plan);
  if (sections.length === 0) return;
  lines.push('');
  lines.push('### Site pre-requisites (from this planner — use on Immediate next steps slides)');
  lines.push(
    'Prefer Mandatory items on the timeline; fold Recommended in as capacity allows. Do not invent extra checklist items.',
  );
  for (const section of sections) {
    lines.push('');
    lines.push(`#### ${section.title}`);
    lines.push(section.description);
    for (const group of groupPrereqItemsByTopic(section.items)) {
      lines.push(`- **${group.topic}**`);
      for (const prereq of group.items) {
        lines.push(`  - ${prereq.text}`);
      }
    }
  }
}

/** Build an LLM prompt that produces a sponsorship-oriented POC pitch slide deck. */
export function renderPitchPrompt(plan: Plan): string {
  const a = plan.answers;
  const terms = incumbentTerminology(a.incumbentPlatform);
  const appendix = pitchAppendixDocs(a);

  const lines: string[] = [];

  lines.push(
    'You are a Red Hat OpenShift Virtualization specialist who prepares customer-facing POC pitch decks for mixed business and technical audiences (sponsors, architects, and platform owners).',
  );
  lines.push('');
  lines.push(
    'Create a PowerPoint / slide deck that helps the customer sponsor proceeding with a single-cluster OpenShift Virtualization POC. Open with where we are, agree Critical Success Factors, then show the journey (immediate next steps → provision & configure). Deep-dive those steps afterward. End with a Thank you / closing slide that leaves room for Q&A — do **not** use a hard sales CTA or “buy now / sign here” slide.',
  );
  lines.push('');
  lines.push('## Branding & style');
  lines.push(
    '- If the user attached any PowerPoint / slide files, treat them as the **primary style and brand guide** (colors, fonts, logo placement, title layouts, iconography). Match that look closely.',
  );
  lines.push(
    '- Prefer Red Hat / OpenShift product naming and accurate technical language. Do not invent non-Red Hat product claims.',
  );
  lines.push(
    '- Keep slides scannable: short bullets, clear headings. **Vary layouts** so consecutive slides do not look identical — pick a different template category for each beat (see below).',
  );
  lines.push('');
  lines.push('## Red Hat template slide categories (use for variety)');
  lines.push(
    'When attached templates are available, map each content beat to an appropriate layout from the Red Hat deck. Rotate categories deliberately — never run three body-bullet slides in a row if a timeline, divider, comparison, or image layout fits better.',
  );
  lines.push(
    '- **Title & closing** — standard title (with/without subheading); webinar title if display is small; Thank you / closing (photo placeholder OK).',
  );
  lines.push(
    '- **Divider / section** — mark major beats (Where we are → Journey → Deep dive → Appendix).',
  );
  lines.push(
    '- **Agenda & overview** — agenda list; “What we’ll discuss today” overview.',
  );
  lines.push(
    '- **Content & data** — text with body headline/subhead; comparison or grouped lists; data/table/graph layouts; quote slides (large quote + attribution); **timeline / process-flow** layouts (step-by-step progression).',
  );
  lines.push(
    '- **Image-focused** — image placeholder / collage; 3D-icon placement areas for architecture or capability highlights.',
  );
  lines.push('');
  lines.push('## Fixed narrative outline (omit only when incomplete or irrelevant)');
  lines.push(
    'Follow this story order. Skip a beat when the plan has no useful content or the topic is out of scope. Do not invent missing customer facts. For each slide, note which template category you are using.',
  );
  lines.push(
    '1. **Title** *(Title)* — customer + OpenShift Virtualization POC (OCP version if known).',
  );
  lines.push(
    '2. **Agenda / what we’ll discuss** *(Agenda & overview)* — short path: where we are → success factors → journey → how we’ll build it.',
  );
  lines.push(
    '3. **Where we are** *(Comparison or text + optional image)* — existing hypervisor / incumbent context; why OpenShift Virtualization for this engagement. Light terminology bridge only.',
  );
  lines.push(
    '4. **Business position (1 slide)** *(Text or quote)* — sponsorship framing: goals, decision-maker, why proceed now. Business language first.',
  );
  lines.push(
    '5. **Critical Success Factors / agreed POC outcomes** *(Table or grouped list)* — use the 3–5 Critical Success Factors from this plan as the slide, with Factor and Metric columns. Frame as what “good” looks like when the POC is done. Do not invent extra factors.',
  );
  lines.push(
    '6. **Journey overview — timeline** *(Timeline / process-flow — required)* — three phases early in the deck:',
  );
  lines.push(
    '   - **Now / immediate:** complete site pre-requisites (use the planner checklist below), secure / confirm hardware, freeze networking & storage decisions.',
  );
  lines.push(
    '   - **Next:** provision the cluster (install method from the plan) and apply baseline configuration (identity, storage, virt operators).',
  );
  lines.push(
    '   - **Then:** validate CSFs (workloads, live migration if in scope, migration/demo items' +
      (a.upgradeValidationInScope || a.errataManagementInScope
        ? ', upgrade/errata validation when enabled'
        : '') +
      ').',
  );
  lines.push(
    '7. **Immediate next steps — pre-requisites & hardware** *(List / grouped list; optional table)* — Mandatory pre-reqs by topic from the planner list; call out securing hardware (SKU, counts, BMC, NICs, disks). Recommended items only if space.',
  );
  lines.push(
    '8. **Following steps — provision & configure** *(Process-flow or agenda list)* — install → day-0 operators/storage/IdP → OpenShift Virtualization ready for CSF validation. Keep high-level here; detail comes later.',
  );
  lines.push('9. **Divider** *(Divider)* — “How we’ll build it” / technical deep dive.');
  lines.push(
    '10. **High-level architecture overview** *(Image-focused — required)* — render the architecture Mermaid diagram from this prompt as the visual (export to PNG/SVG and place on the slide). Add 3–5 bullets: topology, storage, live migration posture, capacity snapshot. Call out decisions already made.',
  );
  lines.push(
    '11. **Networking design** *(Image-focused or process + callouts — required)* — render the networking Mermaid diagram from this prompt as the visual. Cover machine/pod/service CIDRs, VIP or external LB, DNS; call out LM / storage / Multus nets only when planned.',
  );
  if (a.networkMicroSegmentationInScope) {
    lines.push(
      '11b. **Micro-segmentation deep dive** *(Image-focused — when in scope)* — render the micro-segmentation Mermaid from this prompt. Frame OVN NetworkPolicy/ANP (and Multus isolation if chosen); if NSX-T parity is noted, keep the POC OVN-centric.',
    );
  }
  lines.push(
    '12. **Storage approach** *(Text or comparison)* — ODF / external CSI / LVM, RWX vs live migration, capacity, storage network if planned.',
  );
  lines.push(
    '13. **Identity & access** *(List)* — IdP, kubeadmin plan, roles/namespaces. Omit if still “none yet” with nothing set.',
  );
  lines.push(
    '14. **Install & day-0 configuration** *(Process-flow)* — method, boot, connected/disconnected; what gets configured after install.',
  );
  lines.push(
    '15. **Virtualization & day-2 (optional)** *(List or comparison)* — MTV, snapshots/backup/DR, golden images, observability — in-scope only.',
  );
  if (a.upgradeValidationInScope || a.errataManagementInScope) {
    lines.push(
      '15b. **Upgrade & errata path** *(Process-flow or image — when in scope)* — render the lifecycle Mermaid; cite upgrade/errata validation on the journey “Then” phase and deep-dive drain/live-migration constraints.',
    );
  }
  lines.push(
    '16. **Confidence & open questions** *(Text)* — decided vs still open; invite discussion. Implied path to proceed — no sales CTA.',
  );
  lines.push(
    '17. **Thank you / closing** *(Closing)* — contact / Red Hatter if known; Q&A welcome.',
  );
  lines.push(
    '18. **Appendix — Red Hat documentation** *(List or agenda)* — links below only (docs.redhat.com). Group lightly by topic. Optionally repeat Mermaid sources here if slides cannot embed diagrams.',
  );
  lines.push('');
  lines.push('## How to talk about decisions');
  lines.push('- Explicitly call out decisions already made in the plan (do not present them as open options).');
  lines.push(
    '- Where helpful, add a **light** incumbent terminology bridge so audiences feel comfortable — one short mapping, not a glossary dump.',
  );
  lines.push('- Prefer “we propose / this POC will use …” over exhaustive comparison matrices.');
  lines.push('- Prefer official Red Hat guidance; do not cite third-party blogs as primary sources.');
  lines.push(
    '- Put the **timeline and immediate next steps before** the technical deep dive so sponsors see the path early.',
  );
  lines.push(
    '- For architecture and networking slides: **render the Mermaid source provided below** (do not redraw from scratch unless the diagram fails to parse). Keep labels consistent with the plan facts. When micro-segmentation or upgrade/errata Mermaid blocks are present, render them on the matching deep-dive slides.',
  );

  if (terms.length) {
    lines.push('');
    lines.push(`## Light terminology bridge (incumbent: ${a.incumbentPlatform})`);
    lines.push('Use sparingly on relevant technical slides:');
    for (const t of terms) {
      lines.push(`- ${t}`);
    }
  }

  lines.push('');
  lines.push('## Plan facts (source of truth — do not contradict)');
  pushPlanFacts(lines, plan, { secretContext: 'slides' });
  pushPrerequisites(lines, plan);

  lines.push('');
  lines.push('## Mermaid diagrams (render into matching slides)');
  lines.push(
    'Use these exact diagrams as visuals for the high-level overview, networking design, and any in-scope micro-segmentation or upgrade/errata deep-dive slides. Render to PNG/SVG for PowerPoint; if rendering fails, place the source in the appendix and describe the topology in bullets.',
  );
  lines.push('');
  lines.push('### Architecture overview (Mermaid)');
  lines.push('```mermaid');
  lines.push(renderArchitectureMermaid(plan));
  lines.push('```');
  lines.push('');
  lines.push('### Networking design (Mermaid)');
  lines.push('```mermaid');
  lines.push(renderNetworkingMermaid(plan));
  lines.push('```');

  if (a.networkMicroSegmentationInScope) {
    lines.push('');
    lines.push('### Micro-segmentation (Mermaid)');
    lines.push('```mermaid');
    lines.push(renderMicroSegmentationMermaid(plan));
    lines.push('```');
  }

  if (a.upgradeValidationInScope || a.errataManagementInScope) {
    lines.push('');
    lines.push('### Upgrade & errata path (Mermaid)');
    lines.push('```mermaid');
    lines.push(renderLifecycleMermaid(plan));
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
    '1. Produce the slide deck following the fixed narrative outline, omitting irrelevant or incomplete sections.',
  );
  lines.push(
    '2. Vary Red Hat template layouts (title, agenda, timeline, divider, comparison, image/icon, lists) so slides do not all look the same.',
  );
  lines.push(
    '3. Early in the deck: where we are (incumbent) → Critical Success Factors → journey timeline → immediate next steps (planner pre-requisites + secure hardware) → provision & configure — then deep-dive.',
  );
  lines.push(
    '4. Include a **high-level architecture overview** slide and a **networking design** slide; render the Mermaid sources from this prompt onto those slides. When micro-segmentation or upgrade/errata Mermaid blocks are included, render them on the matching deep-dive slides.',
  );
  lines.push('5. Call out existing decisions; use light incumbent terminology where it helps comfort.');
  lines.push('6. Match attached PowerPoint branding if provided; otherwise use a clean Red Hat–appropriate style.');
  lines.push(
    '7. Close with Thank you / Q&A — no hard sales CTA. Put Red Hat documentation links in the appendix.',
  );
  lines.push('');

  return lines.join('\n');
}

// Re-export for tests and consumers that imported from pitchPrompt.
export { pitchAppendixDocs } from './promptHelpers.ts';

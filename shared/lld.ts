import type { Plan, PlanAnswers } from './planSchema.ts';
import { filledPocGoals, formatPocGoal } from './planSchema.ts';
import { ALL_SECTIONS } from './content/sections.ts';
import { resolveFieldCopy } from './content/fieldCopy.ts';
import type { FieldDef, SectionDef } from './content/types.ts';
import { ocpVersionAtLeast } from './ocpVersion.ts';
import { topologySummary } from './topology.ts';
import { computeCapacity, capacityComparisonRows } from './capacity.ts';
import { findCpu } from './cpuCatalog.ts';
import { renderArchitectureMermaid } from './architectureDiagram.ts';
import { analyzePlanMessages } from './planAnalysis.ts';
import {
  formatHtpasswdGroupsSummary,
  formatHtpasswdUsersSummary,
} from './htpasswdAccess.ts';
import { formatSelectedOperatorsSummary } from './operators.ts';

/** Whether a section is available for the plan's target OpenShift version. */
export function isSectionAvailable(section: SectionDef, answers: PlanAnswers): boolean {
  if (!section.minOcpVersion) return true;
  return ocpVersionAtLeast(answers.ocpVersion, section.minOcpVersion);
}

export function isFieldVisible(
  field: FieldDef,
  answers: PlanAnswers,
  showAdvanced: boolean,
  expertExpanded = true,
): boolean {
  if (field.advanced && !showAdvanced) {
    return false;
  }
  if (field.expert && (!showAdvanced || !expertExpanded)) {
    return false;
  }
  if (field.platforms && !field.platforms.includes(answers.platform)) {
    return false;
  }
  if (field.dependsOn) {
    for (const dep of field.dependsOn) {
      const value = answers[dep.field];
      if (dep.equals !== undefined && value !== dep.equals) {
        return false;
      }
      if (dep.notEquals !== undefined && value === dep.notEquals) {
        return false;
      }
      if (dep.in !== undefined && !dep.in.includes(value)) {
        return false;
      }
    }
  }
  return true;
}

function formatValue(field: FieldDef, answers: PlanAnswers): string {
  const raw = answers[field.id];
  if (typeof raw === 'boolean') {
    return raw ? 'Yes' : 'No';
  }
  if (field.type === 'select' || field.type === 'radio' || field.type === 'bond-select') {
    if (field.type === 'bond-select') {
      const bond = String(raw ?? '').trim();
      return bond || '_Not set_';
    }
    const opt = field.options?.find((o: { value: string; label: string }) => o.value === String(raw));
    return opt?.label ?? String(raw ?? '');
  }
  if (field.type === 'cpu-search') {
    const cpu = findCpu(String(raw ?? ''));
    return cpu ? `${cpu.vendor} ${cpu.name}` : String(raw || '_Not set_');
  }
  if (field.type === 'disk-list') {
    const disks = answers.additionalDisks ?? [];
    if (!disks.length) return '_None_';
    return disks
      .map((d) => {
        const purpose = d.purpose ? ` (${d.purpose})` : '';
        return `${d.mediaType.toUpperCase()} ${d.sizeGiB} GiB${purpose}`;
      })
      .join('; ');
  }
  if (field.type === 'nic-list') {
    const nics = answers.nodeNics ?? [];
    if (!nics.length) return '_None_';
    return nics
      .map((n) => {
        const vendor = n.vendor.trim() || 'NIC';
        const roles = n.roles.length ? ` → ${n.roles.join(', ')}` : '';
        const bond = n.bondGroup.trim() ? ` [${n.bondGroup.trim()}]` : '';
        return `${n.count}×${n.speedGbps}G ${vendor} (${n.placement}/${n.kind})${bond}${roles}`;
      })
      .join('; ');
  }
  if (field.type === 'agent-host-list') {
    const hosts = answers.agentHosts ?? [];
    if (!hosts.length) return '_None_';
    return hosts
      .map((h) => {
        const mac = h.macAddress.trim() || 'MAC TBD';
        const ip = h.ipv4Address.trim() ? ` ${h.ipv4Address.trim()}` : '';
        return `${h.hostname.trim() || 'host'} (${h.role}, ${mac}${ip})`;
      })
      .join('; ');
  }
  if (field.type === 'htpasswd-groups') {
    return formatHtpasswdGroupsSummary(answers.htpasswdGroups ?? []);
  }
  if (field.type === 'htpasswd-users') {
    return formatHtpasswdUsersSummary(answers.htpasswdUsers ?? []);
  }
  if (field.type === 'operator-checklist') {
    return formatSelectedOperatorsSummary(answers.selectedOperators ?? []);
  }
  if (field.type === 'string-list') {
    const goals = filledPocGoals(answers.pocGoals);
    if (!goals.length) return '_Not set_';
    return goals.map(formatPocGoal).join('; ');
  }
  if (raw === '' || raw === undefined || raw === null) {
    return '_Not set_';
  }
  return String(raw);
}

export function collectWarnings(plan: Plan): string[] {
  return analyzePlanMessages(plan);
}

export function renderLldMarkdown(plan: Plan): string {
  const a = plan.answers;
  const warnings = collectWarnings(plan);
  const lines: string[] = [];

  lines.push(`# OpenShift Virtualization POC — Light LLD`);
  lines.push('');
  lines.push(`**Plan:** ${plan.name}`);
  lines.push(`**Customer:** ${a.customerName || '_TBD_'}`);
  lines.push(`**Red Hatter:** ${a.redHatterContact || '_TBD_'}`);
  lines.push(`**OpenShift version:** ${a.ocpVersion}`);
  if (ocpVersionAtLeast(a.ocpVersion, '5.0')) {
    lines.push(
      '**Node OS:** RHCOS 10.2 is the default. RHCOS 9.8 remains supported, including live migration between 9.x and 10.x workers. RHCOS 9.x is removed in OpenShift 5.3. Guest machine types `pc-q35-rhel7` and `pc-q35-rhel8` are deprecated; use `pc-q35-rhel9.8.0` (a restart is required).',
    );
  }
  lines.push(`**Generated:** ${new Date(plan.updatedAt).toUTCString()}`);
  lines.push('');
  lines.push(`> Single-cluster bare-metal planning document. Not a substitute for a full design.`);
  lines.push('');

  const goals = filledPocGoals(a.pocGoals);
  if (goals.length) {
    lines.push(`## Critical Success Factors`);
    lines.push('');
    lines.push('| Factor | Metric |');
    lines.push('| --- | --- |');
    for (const goal of goals) {
      const factor = goal.factor.replace(/\|/g, '\\|');
      const metric = (goal.metric.trim() || '—').replace(/\|/g, '\\|');
      lines.push(`| ${factor} | ${metric} |`);
    }
    lines.push('');
  }

  lines.push(`## Architecture`);
  lines.push('');
  lines.push(
    `High-level single-cluster diagram derived from plan answers. Optional networks appear only when planned.`,
  );
  if (a.vmDrStrategy === 'metro-dr' || a.vmDrStrategy === 'regional-dr') {
    lines.push('');
    lines.push(
      `_Note: Metro-DR / Regional-DR require additional clusters and are not shown on this single-cluster diagram._`,
    );
  }
  lines.push('');
  lines.push('```mermaid');
  lines.push(renderArchitectureMermaid(plan));
  lines.push('```');
  lines.push('');

  if (warnings.length) {
    lines.push(`## Planning warnings`);
    lines.push('');
    for (const w of warnings) {
      lines.push(`- ${w}`);
    }
    lines.push('');
  }

  for (const section of ALL_SECTIONS) {
    lines.push(`## ${section.title}`);
    lines.push('');
    if (section.description) {
      lines.push(section.description);
      lines.push('');
    }

    if (!isSectionAvailable(section, a)) {
      lines.push(
        `_Not applicable — requires OpenShift ${section.minOcpVersion}+ (plan targets ${a.ocpVersion})._`,
      );
      lines.push('');
      continue;
    }

    const writeFieldsTable = (fields: typeof section.fields) => {
      lines.push(`| Item | Value |`);
      lines.push(`| --- | --- |`);
      for (const field of fields) {
        if (!isFieldVisible(field, a, true)) {
          continue;
        }
        const value = formatValue(field, a).replace(/\|/g, '\\|');
        const { label } = resolveFieldCopy(field, a);
        lines.push(`| ${label} | ${value} |`);
      }
    };

    if (section.subsections?.length) {
      for (const sub of section.subsections) {
        lines.push(`### ${sub.title}`);
        lines.push('');
        if (sub.description) {
          lines.push(sub.description);
          lines.push('');
        }
        writeFieldsTable(sub.fields);
        lines.push('');
      }
    } else {
      writeFieldsTable(section.fields);
    }

    if (section.id === 'topology') {
      for (const row of topologySummary(a)) {
        lines.push(`| ${row.label} | ${row.value.replace(/\|/g, '\\|')} |`);
      }
    }
    if (section.id === 'capacity') {
      const c = computeCapacity(a);
      const rows = capacityComparisonRows(a);
      lines.push(`Topology: ${c.topologyLabel}. ${c.haNote}`);
      lines.push('');
      lines.push(`| Metric | Full capacity | HA capacity |`);
      lines.push(`| --- | --- | --- |`);
      for (const row of rows) {
        lines.push(
          `| ${row.metric.replace(/\|/g, '\\|')} | ${row.full.replace(/\|/g, '\\|')} | ${row.ha.replace(/\|/g, '\\|')} |`,
        );
      }
    }
    lines.push('');
  }

  lines.push(`## Next steps`);
  lines.push('');
  lines.push(`1. Resolve any planning warnings above with the customer.`);
  lines.push(`2. Confirm DNS, VIPs, storage RWX/Block, and BMC access before install day.`);
  lines.push(`3. Install the cluster, then OpenShift Virtualization, then day-2 networks (NADs) and StorageClasses.`);
  lines.push(`4. Export per-item manifests (NAD, StorageClass) from a future version of this tool as needed.`);
  lines.push('');
  lines.push(`---`);
  lines.push(`*Generated by OpenShift Virt POC Wizard (schema v${plan.schemaVersion}).*`);
  lines.push('');

  return lines.join('\n');
}

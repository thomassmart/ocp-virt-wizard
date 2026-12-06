import type { DocPathKey } from './content/docs.ts';
import { DOC_PATHS } from './content/docs.ts';
import type { Plan } from './planSchema.ts';
import type { RunbookStep } from './quickStartRunbook.ts';
import {
  buildDay2VirtRunbook,
  buildDisconnectedRunbook,
  buildHardwareRunbook,
  buildIdentityRunbook,
  buildInstallRunbook,
  buildNetworkingRunbook,
  buildObservabilityRunbook,
  buildStorageRunbook,
  buildValidationRunbook,
  buildVirtualizationRunbook,
} from './quickStartRunbook.ts';

export type { RunbookStep, RunbookSubstep } from './quickStartRunbook.ts';

/** Wizard step ids used for Quick Start jump links. */
export type ImplementationRelatedStepId =
  | 'prerequisites'
  | 'config-export'
  | 'diagrams'
  | 'lld'
  | 'ai-prompts';

export interface ImplementationPhase {
  id: string;
  title: string;
  steps: RunbookStep[];
  relatedStepId?: ImplementationRelatedStepId;
  docsPath?: DocPathKey;
}

/** @deprecated Prefer ImplementationPhase — kept for flat checklist consumers. */
export interface ImplementationStep {
  text: string;
}

export const IMPLEMENTATION_RELATED_STEP_LABEL: Record<ImplementationRelatedStepId, string> = {
  prerequisites: 'Pre-requisites',
  'config-export': 'Configuration export',
  diagrams: 'Diagrams',
  lld: 'LLD',
  'ai-prompts': 'AI prompts',
};

function storageDocsPath(a: Plan['answers']): DocPathKey {
  if (a.storageProvider === 'odf') return 'odf';
  if (a.storageProvider === 'lvm') return 'lvms';
  return 'virtStorage';
}

function installDocsPath(a: Plan['answers']): DocPathKey {
  if (a.installMethod === 'assisted') return 'assistedInstaller';
  if (a.installMethod === 'agent') return 'assisted';
  if (a.installMethod === 'ipi') return 'bareMetalIpi';
  if (a.disconnectedInstall) return 'disconnected';
  return 'bareMetalPrepare';
}

/**
 * Structured day-0 → day-2 phases for Quick Start and markdown export.
 */
export function buildImplementationPhases(plan: Plan): ImplementationPhase[] {
  const a = plan.answers;
  const phases: ImplementationPhase[] = [];

  phases.push({
    id: 'hardware',
    title: 'Hardware readiness',
    steps: buildHardwareRunbook(a),
    relatedStepId: 'prerequisites',
    docsPath: 'bareMetalPrepare',
  });

  phases.push({
    id: 'networking',
    title: 'Networking',
    steps: buildNetworkingRunbook(a),
    relatedStepId: 'prerequisites',
    docsPath: a.multusSecondaryNetworks ? 'multus' : 'bareMetalPrepare',
  });

  phases.push({
    id: 'storage',
    title: 'Storage',
    steps: buildStorageRunbook(a),
    relatedStepId: 'config-export',
    docsPath: storageDocsPath(a),
  });

  if (a.disconnectedInstall || a.httpProxy.trim() || a.httpsProxy.trim() || a.mirrorRegistry.trim()) {
    const discSteps = buildDisconnectedRunbook(a);
    if (discSteps.length) {
      phases.push({
        id: 'disconnected',
        title: a.disconnectedInstall
          ? a.httpProxy.trim() || a.httpsProxy.trim()
            ? 'Mirror with oc-mirror + proxy'
            : 'Mirror with oc-mirror'
          : 'Proxy configuration',
        steps: discSteps,
        relatedStepId: 'config-export',
        docsPath: a.disconnectedInstall ? 'ocMirror' : 'disconnected',
      });
    }
  }

  const installMethodTitle =
    a.installMethod === 'assisted'
      ? 'Assisted Installer'
      : a.installMethod === 'agent'
        ? 'Agent-based install'
        : a.installMethod === 'ipi'
          ? 'IPI install'
          : a.installMethod === 'upi'
            ? 'UPI install'
            : 'Install cluster';

  phases.push({
    id: 'install',
    title: installMethodTitle,
    steps: buildInstallRunbook(plan),
    relatedStepId: 'config-export',
    docsPath: installDocsPath(a),
  });

  phases.push({
    id: 'identity',
    title: 'Identity and access',
    steps: buildIdentityRunbook(a),
    relatedStepId: 'config-export',
    docsPath: 'identity',
  });

  phases.push({
    id: 'virtualization',
    title: 'OpenShift Virtualization',
    steps: buildVirtualizationRunbook(a),
    relatedStepId: 'config-export',
    docsPath: 'virtInstall',
  });

  const day2Steps = buildDay2VirtRunbook(a);
  if (day2Steps.length) {
    phases.push({
      id: 'day2-virt',
      title: 'Virt day-2 operations',
      steps: day2Steps,
      relatedStepId: a.mtvMigrationInScope ? 'config-export' : 'lld',
      docsPath: a.mtvMigrationInScope ? 'mtv' : 'virtBackupRestore',
    });
  }

  phases.push({
    id: 'observability',
    title: 'Observability',
    steps: buildObservabilityRunbook(a),
    relatedStepId: 'config-export',
    docsPath: 'monitoring',
  });

  phases.push({
    id: 'validation',
    title: 'Validation and handoff',
    steps: buildValidationRunbook(a),
    relatedStepId: 'diagrams',
    docsPath: 'virtPostInstall',
  });

  return phases;
}

/**
 * Flat checklist derived from phases (legacy API).
 */
export function buildImplementationPlan(plan: Plan): ImplementationStep[] {
  return buildImplementationPhases(plan).flatMap((phase) =>
    phase.steps.map((s) => ({
      text: `${s.title}: ${s.substeps.map((sub) => sub.text).join('; ')}.`,
    })),
  );
}

function substepLetter(index: number): string {
  return String.fromCharCode(97 + index);
}

/** Markdown runbook for copy/download. */
export function renderImplementationPlanMarkdown(plan: Plan): string {
  const phases = buildImplementationPhases(plan);
  const lines: string[] = [
    `# Implementation plan — ${plan.name}`,
    '',
    plan.answers.customerName.trim()
      ? `Customer: ${plan.answers.customerName.trim()}`
      : null,
    `Generated from the current POC plan answers.`,
    '',
  ].filter((l): l is string => l !== null);

  phases.forEach((phase, phaseIndex) => {
    lines.push(`## ${phaseIndex + 1}. ${phase.title}`);
    lines.push('');
    phase.steps.forEach((runbookStep, stepIndex) => {
      lines.push(`### Step ${stepIndex + 1}: ${runbookStep.title}`);
      lines.push('');
      runbookStep.substeps.forEach((sub, subIndex) => {
        const prefix = `${substepLetter(subIndex)})`;
        lines.push(sub.href ? `${prefix} ${sub.text} — ${sub.href}` : `${prefix} ${sub.text}`);
      });
      lines.push('');
    });
  });

  return lines.join('\n');
}

/** Resolve a phase docsPath key to the catalog path string (for docsUrl). */
export function phaseDocsCatalogPath(phase: ImplementationPhase): string | undefined {
  if (!phase.docsPath) return undefined;
  return DOC_PATHS[phase.docsPath];
}

/** Total procedural steps across all phases (for accordion summaries). */
export function countRunbookSteps(phases: ImplementationPhase[]): number {
  return phases.reduce((n, p) => n + p.steps.length, 0);
}

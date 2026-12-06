import { renderArchitectureMermaid } from './architectureDiagram.ts';
import { renderLldMarkdown } from './lld.ts';
import { renderPrerequisitesMarkdown } from './prerequisites.ts';
import type { Plan } from './planSchema.ts';

export interface HandoffFile {
  filename: string;
  content: string;
}

export function buildHandoffFiles(plan: Plan, planJson: string): HandoffFile[] {
  const safeName = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  return [
    { filename: 'lld.md', content: renderLldMarkdown(plan) },
    { filename: 'prerequisites.md', content: renderPrerequisitesMarkdown(plan) },
    { filename: 'architecture.mmd', content: renderArchitectureMermaid(plan) },
    { filename: `${safeName}.json`, content: planJson },
  ];
}

export function handoffZipFilename(planName: string): string {
  const safe = planName.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  return `${safe}-handoff.zip`;
}

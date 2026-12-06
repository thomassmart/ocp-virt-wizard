import type { Plan } from './planSchema.ts';
import {
  renderArchitectureMermaid,
  renderBackupMermaid,
  renderIdentityMermaid,
  renderInstallFlowMermaid,
  renderLifecycleMermaid,
  renderMicroSegmentationMermaid,
  renderMtvMermaid,
  renderNetworkingMermaid,
  renderNicMappingMermaid,
  renderStorageMermaid,
} from './architectureDiagram.ts';

export interface DiagramDef {
  id: string;
  title: string;
  description: string;
  /** Filename stem for .mmd downloads (without extension). */
  fileStem: string;
  render: (plan: Plan) => string;
  isRelevant: (plan: Plan) => boolean;
}

export const DIAGRAM_REGISTRY: DiagramDef[] = [
  {
    id: 'architecture',
    title: 'Cluster architecture',
    description:
      'High-level single-cluster view: nodes, storage, networks, and VIPs. Optional nets appear only when planned.',
    fileStem: 'architecture',
    render: renderArchitectureMermaid,
    isRelevant: () => true,
  },
  {
    id: 'networking',
    title: 'Networking design',
    description:
      'Machine, pod, and service CIDRs; VIP or external LB; DNS; optional live-migration, storage, and Multus nets.',
    fileStem: 'networking',
    render: renderNetworkingMermaid,
    isRelevant: () => true,
  },
  {
    id: 'nic-mapping',
    title: 'NIC → construct map',
    description:
      'Per-node baseboard and NIC classes mapped to bonds and constructs with CIDR / VLAN / VIP addressing (machine, storage, OVS, Multus, passthrough).',
    fileStem: 'nic-mapping',
    render: renderNicMappingMermaid,
    isRelevant: () => true,
  },
  {
    id: 'micro-segmentation',
    title: 'Micro-segmentation',
    description:
      'Policy layers from tenants/namespaces through NetworkPolicy or ANP (and optional Multus isolation).',
    fileStem: 'micro-segmentation',
    render: renderMicroSegmentationMermaid,
    isRelevant: (plan) => plan.answers.networkMicroSegmentationInScope,
  },
  {
    id: 'storage',
    title: 'Storage topology',
    description:
      'Storage provider, RWX posture, optional storage network, and snapshot/backup hooks.',
    fileStem: 'storage',
    render: renderStorageMermaid,
    isRelevant: () => true,
  },
  {
    id: 'identity',
    title: 'Identity & access',
    description: 'IdP → groups/roles → VM namespaces, plus kubeadmin and break-glass notes.',
    fileStem: 'identity',
    render: renderIdentityMermaid,
    isRelevant: (plan) => plan.answers.identityProvider !== 'none-yet',
  },
  {
    id: 'install-flow',
    title: 'Install / day-0 flow',
    description: 'Boot method → install → day-0 operators → OpenShift Virtualization ready.',
    fileStem: 'install-flow',
    render: renderInstallFlowMermaid,
    isRelevant: () => true,
  },
  {
    id: 'lifecycle',
    title: 'Upgrade & errata path',
    description:
      'Channel/patch → node drain (and live migration when required) → verify VMs → RHSA close-loop.',
    fileStem: 'lifecycle',
    render: renderLifecycleMermaid,
    isRelevant: (plan) =>
      plan.answers.upgradeValidationInScope || plan.answers.errataManagementInScope,
  },
  {
    id: 'mtv',
    title: 'MTV migration path',
    description: 'Source platform → Migration Toolkit for Virtualization → target virt.',
    fileStem: 'mtv',
    render: renderMtvMermaid,
    isRelevant: (plan) => plan.answers.mtvMigrationInScope,
  },
  {
    id: 'backup',
    title: 'Backup & restore',
    description: 'Backup strategy → object store / target → restore test.',
    fileStem: 'backup',
    render: renderBackupMermaid,
    isRelevant: (plan) => plan.answers.vmBackupStrategy !== 'not-in-scope',
  },
];

/** Diagrams relevant to the current plan (omits empty / out-of-scope). */
export function relevantDiagrams(plan: Plan): DiagramDef[] {
  return DIAGRAM_REGISTRY.filter((d) => d.isRelevant(plan));
}

export function getDiagramById(id: string): DiagramDef | undefined {
  return DIAGRAM_REGISTRY.find((d) => d.id === id);
}

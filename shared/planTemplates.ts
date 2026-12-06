import { applyPresetBundleToAnswers } from './presetBundle.ts';
import { createDefaultAnswers, type PlanAnswers } from './planSchema.ts';
import { topologyPreset } from './topology.ts';

export interface PlanTemplate {
  id: string;
  label: string;
  description: string;
  patch: Partial<PlanAnswers>;
}

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'vmware-migration-poc',
    label: 'VMware migration POC',
    description: 'Standard topology, MTV in scope, VMware incumbent platform.',
    patch: {
      incumbentPlatform: 'vmware',
      topologyMode: 'standard',
      mtvMigrationInScope: true,
      mtvSourcePlatform: 'vmware',
      pocGoals: [
        {
          factor: 'Migrate representative VMs from VMware using MTV',
          metric: '≥5 VMs cut over successfully',
        },
        { factor: 'Validate live migration', metric: 'Live-migrate a running VM with no guest outage' },
        { factor: 'Validate day-2 operations', metric: 'Complete backup/restore or drain of a virt node' },
      ],
    },
  },
  {
    id: 'greenfield-virt-lab',
    label: 'Greenfield virt lab',
    description: 'Compact topology, HTPasswd IdP, no incumbent platform.',
    patch: {
      incumbentPlatform: 'none',
      topologyMode: 'compact',
      identityProvider: 'htpasswd',
      mtvMigrationInScope: false,
      pocGoals: [
        {
          factor: 'Stand up a greenfield OpenShift Virtualization lab',
          metric: 'Cluster ready for guest create/start in the lab window',
        },
        { factor: 'Validate core virt features for training', metric: 'Demo create, live migrate, and snapshot' },
      ],
    },
  },
  {
    id: 'disconnected-eval',
    label: 'Disconnected evaluation',
    description: 'Agent-based air-gapped install with oc-mirror ImageSet and mirror registry notes.',
    patch: {
      disconnectedInstall: true,
      mirrorRegistry: 'artifactory.example.com:5000',
      mirrorWorkflow: 'mirror-to-disk',
      olmCatalogMirrored: true,
      installMethod: 'agent',
      pocGoals: [
        {
          factor: 'Evaluate OpenShift Virtualization in a disconnected / air-gapped lab',
          metric: 'Install and virt operators complete without outbound registry access',
        },
      ],
      engagementNotes:
        'Confirm oc-mirror ImageSet, Artifactory/Harbor/Quay Docker repo, and operator catalogs before install week.',
    },
  },
  {
    id: 'ipi-baremetal-lab',
    label: 'Bare-metal IPI lab',
    description: 'Installer-provisioned bare metal with Redfish (provisioning network disabled).',
    patch: {
      installMethod: 'ipi',
      bmcReachable: true,
      bootMethod: 'redfish-vmedia',
      ipiProvisioningMode: 'disabled',
      topologyMode: 'compact',
      pocGoals: [
        {
          factor: 'Validate bare-metal IPI with BMC / Redfish provisioning',
          metric: 'Cluster installs via openshift-install create cluster with platform.baremetal',
        },
      ],
      engagementNotes: 'Confirm BMC credentials and boot MACs before install day; replace install-config placeholders.',
    },
  },
];

export function applyPlanTemplate(templateId: string): PlanAnswers {
  const template = PLAN_TEMPLATES.find((t) => t.id === templateId);
  if (!template) {
    throw new Error(`Unknown plan template: ${templateId}`);
  }
  const mode = template.patch.topologyMode ?? createDefaultAnswers().topologyMode;
  const merged: PlanAnswers = {
    ...createDefaultAnswers(),
    ...topologyPreset(mode),
    ...template.patch,
    topologyMode: mode,
  };
  // Preset bundle re-applies topology easy-path (including installMethod); template patch must win.
  return {
    ...applyPresetBundleToAnswers(merged, mode),
    ...template.patch,
    topologyMode: mode,
  };
}

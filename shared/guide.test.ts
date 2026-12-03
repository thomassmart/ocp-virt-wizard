import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getStepGuide,
  guideBiasFromIncumbent,
  INCUMBENT_TIP_TITLES,
} from './content/guide.ts';
import { SECTION_GUIDES } from './content/guideContent.ts';
import type { IncumbentGuideKey } from './content/types.ts';
import { PLANNING_MINIMUMS } from './planAnalysis.ts';
import { createDefaultAnswers, IncumbentPlatformEnum } from './planSchema.ts';

const INCUMBENT_KEYS = IncumbentPlatformEnum.options.filter(
  (p): p is IncumbentGuideKey => p !== 'none',
);

describe('getStepGuide', () => {
  it('returns topology overview and documents all topology options', () => {
    const answers = {
      ...createDefaultAnswers(),
      topologyMode: 'standard' as const,
      incumbentPlatform: 'none' as const,
    };
    const guide = getStepGuide('topology', answers, false);
    assert.equal(guide.title, 'Cluster topology');
    assert.ok(guide.overview.includes('Topology'));
    const topology = guide.fields.find((f) => f.id === 'topologyMode');
    assert.ok(topology);
    assert.ok(topology!.options);
    const values = topology!.options!.map((o) => o.value);
    assert.deepEqual(
      values.sort(),
      ['compact', 'hcp', 'sno', 'standard', 'two-node'].sort(),
    );
    assert.ok(topology!.options!.find((o) => o.value === 'sno')?.detail.includes('One node'));
    assert.ok(topology!.options!.find((o) => o.value === 'hcp')?.detail.includes('management cluster'));
    assert.ok(topology!.options!.find((o) => o.value === 'hcp')?.disabled);
    assert.ok(topology!.options!.find((o) => o.value === 'two-node')?.disabled);
    assert.ok(topology!.options!.find((o) => o.value === 'sno')?.fromVMware);
    assert.ok(guide.fields.some((f) => f.id === 'workerCount'));
    assert.ok(guide.fields.some((f) => f.id === 'liveMigrationRequired'));
    assert.ok(!guide.fields.some((f) => f.id === 'expectedVmCount'));
  });

  it('keeps all topology options documented when selection is SNO', () => {
    const answers = {
      ...createDefaultAnswers(),
      topologyMode: 'sno' as const,
    };
    const guide = getStepGuide('topology', answers, false);
    const topology = guide.fields.find((f) => f.id === 'topologyMode');
    assert.equal(topology?.options?.length, 5);
    assert.ok(topology!.options!.some((o) => o.value === 'standard'));
    assert.ok(topology!.options!.some((o) => o.value === 'compact'));
    assert.ok(topology!.options!.some((o) => o.value === 'hcp' && o.disabled));
    assert.ok(topology!.options!.some((o) => o.value === 'two-node' && o.disabled));
  });

  it('includes advanced fields when Advanced is on', () => {
    const answers = createDefaultAnswers();
    const guide = getStepGuide('topology', answers, true);
    assert.ok(guide.fields.some((f) => f.id === 'expectedVmCount'));
  });

  it('falls back to tooltip when field guide detail is missing', () => {
    const answers = createDefaultAnswers();
    const guide = getStepGuide('engagement', answers, false);
    const customer = guide.fields.find((f) => f.id === 'customerName');
    assert.ok(customer);
    assert.ok(customer!.detail.length > 0);
    assert.match(customer!.detail, /engagement|LLD|customer/i);
  });

  it('uses rich field detail for priority virt density fields', () => {
    const answers = createDefaultAnswers();
    const guide = getStepGuide('virtualization', answers, true);
    const ratio = guide.fields.find((f) => f.id === 'vmiCpuAllocationRatio');
    assert.ok(ratio);
    assert.ok(ratio!.detail.includes('vmiCPUAllocationRatio'));
    assert.ok(ratio!.fromVMware);
  });

  it('biases hypervisor copy from incumbent platform', () => {
    assert.equal(guideBiasFromIncumbent('vmware'), 'vmware');
    assert.equal(guideBiasFromIncumbent('hyperv'), 'hyperv');
    assert.equal(guideBiasFromIncumbent('none'), 'none');
    assert.equal(guideBiasFromIncumbent('other'), 'both');
  });

  it('shows a Coming-from tip for each incumbent platform on topology', () => {
    for (const platform of INCUMBENT_KEYS) {
      const guide = getStepGuide(
        'topology',
        { ...createDefaultAnswers(), incumbentPlatform: platform },
        false,
      );
      assert.ok(guide.incumbentTip, `expected tip for ${platform}`);
      assert.equal(guide.incumbentTip!.title, INCUMBENT_TIP_TITLES[platform]);
      assert.ok(guide.incumbentTip!.body.length > 20);
    }
  });

  it('prompts to set incumbent when greenfield and tips exist', () => {
    const guide = getStepGuide(
      'topology',
      { ...createDefaultAnswers(), incumbentPlatform: 'none' },
      false,
    );
    assert.ok(guide.incumbentTip);
    assert.equal(guide.incumbentTip!.title, 'Coming from another hypervisor');
    assert.match(guide.incumbentTip!.body, /Engagement/i);
  });

  it('authors fromIncumbent tips for every dropdown platform on all guide steps', () => {
    for (const [stepId, section] of Object.entries(SECTION_GUIDES)) {
      assert.ok(section.fromIncumbent, `${stepId} missing fromIncumbent`);
      for (const platform of INCUMBENT_KEYS) {
        assert.ok(
          section.fromIncumbent![platform]?.length,
          `${stepId} missing tip for ${platform}`,
        );
      }
    }
  });

  it('returns terminal step overview without fields', () => {
    const guide = getStepGuide('review', createDefaultAnswers(), false);
    assert.equal(guide.title, 'Review');
    assert.ok(guide.overview.length > 0);
    assert.equal(guide.fields.length, 0);
    assert.ok(guide.incumbentTip);
  });

  it('only reveals dependsOn fields when selection unlocks them', () => {
    const sno = getStepGuide(
      'topology',
      { ...createDefaultAnswers(), topologyMode: 'sno' },
      false,
    );
    assert.ok(!sno.fields.some((f) => f.id === 'workerCount'));
    assert.ok(!sno.fields.some((f) => f.id === 'liveMigrationRequired'));
    assert.ok(!sno.fields.some((f) => f.id === 'controlPlaneCount'));

    const standard = getStepGuide(
      'topology',
      { ...createDefaultAnswers(), topologyMode: 'standard' },
      false,
    );
    assert.ok(standard.fields.some((f) => f.id === 'workerCount' && f.unlockedBySelection));
    assert.ok(standard.fields.some((f) => f.id === 'liveMigrationRequired'));

    const compact = getStepGuide(
      'topology',
      { ...createDefaultAnswers(), topologyMode: 'compact' },
      false,
    );
    assert.ok(compact.fields.some((f) => f.id === 'controlPlaneCount' && f.unlockedBySelection));
  });

  it('documents hardware memory floors in GiB', () => {
    const guide = getStepGuide(
      'hardware-memory',
      { ...createDefaultAnswers(), topologyMode: 'standard' },
      false,
    );
    assert.match(guide.overview, new RegExp(`${PLANNING_MINIMUMS.controlPlane.ramGiB} GiB`));
    assert.match(guide.overview, new RegExp(`${PLANNING_MINIMUMS.virtWorker.ramGiB} GiB`));
    assert.match(guide.overview, new RegExp(`${PLANNING_MINIMUMS.sno.virtRamGiB} GiB`));
    const workerRam = guide.fields.find((f) => f.id === 'ramPerWorkerGiB');
    assert.ok(workerRam?.detail.includes(`${PLANNING_MINIMUMS.virtWorker.ramGiB} GiB`));
  });

  it('documents hardware CPU and disk floors', () => {
    const cpu = getStepGuide('hardware-cpu', createDefaultAnswers(), false);
    assert.match(cpu.overview, new RegExp(String(PLANNING_MINIMUMS.sno.cores)));
    assert.match(cpu.overview, new RegExp(String(PLANNING_MINIMUMS.odfNode.cores)));
    const disks = getStepGuide('hardware-disks', createDefaultAnswers(), false);
    assert.match(disks.overview, new RegExp(`${PLANNING_MINIMUMS.osDiskGiB} GiB`));
    const boot = disks.fields.find((f) => f.id === 'localDiskPerNodeGiB');
    assert.ok(boot?.detail.includes(`${PLANNING_MINIMUMS.osDiskGiB} GiB`));
  });

  it('attaches critical and compare pills on topology mode', () => {
    const guide = getStepGuide('topology', createDefaultAnswers(), false);
    const topology = guide.fields.find((f) => f.id === 'topologyMode');
    assert.ok(topology);
    const ids = topology!.pills.map((p) => p.id);
    assert.ok(ids.includes('critical'));
    assert.ok(ids.includes('compare'));
  });

  it('documents identity IdP options and kubeadmin guidance', () => {
    const guide = getStepGuide('identity', createDefaultAnswers(), false);
    assert.match(guide.overview, /kubeadmin/i);
    const idp = guide.fields.find((f) => f.id === 'identityProvider');
    assert.ok(idp?.options?.some((o) => o.value === 'htpasswd' && /lab/i.test(o.detail)));
    assert.ok(idp?.options?.some((o) => o.value === 'oidc' && /OpenID Connect|SSO/i.test(o.detail)));
    const kube = guide.fields.find((f) => f.id === 'kubeadminPlan');
    assert.ok(kube?.detail.toLowerCase().includes('temporary'));
    const remove = kube?.options?.find((o) => o.value === 'remove-after-idp');
    assert.ok(remove?.detail.toLowerCase().includes('production'));
    assert.ok(remove?.detail.toLowerCase().includes('delete'));
  });

  it('documents install method options with real Guide detail', () => {
    const guide = getStepGuide('install', createDefaultAnswers(), false);
    assert.match(guide.overview, /bare metal|bootstrap|Assisted/i);
    const method = guide.fields.find((f) => f.id === 'installMethod');
    assert.ok(method);
    assert.ok(method!.pills.some((p) => p.id === 'critical'));
    assert.ok(method!.detail.includes('Assisted'));
    const assisted = method!.options?.find((o) => o.value === 'assisted');
    const agent = method!.options?.find((o) => o.value === 'agent');
    const upi = method!.options?.find((o) => o.value === 'upi');
    const ipi = method!.options?.find((o) => o.value === 'ipi');
    assert.ok(assisted && assisted.detail !== assisted.label);
    assert.match(assisted!.detail, /discovery ISO|console\.redhat\.com/i);
    assert.match(agent!.detail, /disconnected|air-gapped|offline/i);
    assert.match(upi!.detail, /load balancer|PXE|Ignition/i);
    assert.match(ipi!.detail, /BMC|openshift-install|install-config/i);
  });

  it('documents networking layers in the Guide overview', () => {
    const guide = getStepGuide('networking', createDefaultAnswers(), false);
    assert.match(guide.overview, /Machine network/i);
    assert.match(guide.overview, /Pod \(cluster\) network/i);
    assert.match(guide.overview, /Service network/i);
    assert.match(guide.overview, /live-migration/i);
    const machine = guide.fields.find((f) => f.id === 'machineNetworkCidr');
    assert.ok(machine!.detail.length > 80);
    const vip = guide.fields.find((f) => f.id === 'vipMechanism');
    assert.ok(vip?.options?.find((o) => o.value === 'keepalived')?.detail.includes('VIP'));
    assert.ok(vip?.options?.find((o) => o.value === 'external-lb')?.detail.includes('single frontend IP'));
    const api = guide.fields.find((f) => f.id === 'apiVip');
    assert.equal(api?.label, 'API and apps address');
    assert.ok(!guide.fields.some((f) => f.id === 'ingressVip'));
  });

  it('shows distinct API and Ingress VIP fields when MetalLB is selected', () => {
    const guide = getStepGuide(
      'networking',
      { ...createDefaultAnswers(), vipMechanism: 'metallb' },
      false,
    );
    assert.equal(guide.fields.find((f) => f.id === 'apiVip')?.label, 'API address');
    assert.ok(guide.fields.some((f) => f.id === 'ingressVip'));
  });

  it('documents verified CSI separately from third-party SDS', () => {
    const providerField = getStepGuide('storage', createDefaultAnswers(), false).fields.find(
      (f) => f.id === 'storageProvider',
    );
    assert.ok(
      providerField?.options?.find((o) => o.value === 'verified-csi')?.detail.includes(
        'works with virt',
      ),
    );
    assert.ok(
      providerField?.options?.find((o) => o.value === 'external-csi')?.detail.includes(
        'software-defined',
      ),
    );

    const verified = getStepGuide(
      'storage',
      { ...createDefaultAnswers(), storageProvider: 'verified-csi' },
      true,
    );
    assert.ok(!verified.fields.some((f) => f.id === 'thirdPartyStorageVendor'));
    assert.ok(verified.fields.some((f) => f.id === 'externalCsiRwx'));
    assert.ok(verified.fields.some((f) => f.id === 'storageNetworkPlanned'));

    const odf = getStepGuide(
      'storage',
      { ...createDefaultAnswers(), storageProvider: 'odf' },
      false,
    );
    assert.ok(!odf.fields.some((f) => f.id === 'thirdPartyStorageVendor'));

    const sds = getStepGuide(
      'storage',
      { ...createDefaultAnswers(), storageProvider: 'external-csi' },
      false,
    );
    const vendor = sds.fields.find((f) => f.id === 'thirdPartyStorageVendor');
    assert.ok(vendor);
    assert.ok(vendor!.unlockedBySelection);
    assert.ok(vendor!.options?.some((o) => o.value === 'pure' && !o.disabled));
    assert.ok(vendor!.options?.some((o) => o.value === 'netapp' && !o.disabled));
    assert.ok(vendor!.options?.some((o) => o.value === 'ibm-fusion-hci' && !o.disabled));
    assert.ok(vendor!.options?.some((o) => o.value === 'ibm-fusion-sds' && !o.disabled));
    assert.ok(vendor!.options?.some((o) => o.value === 'tbd' && !o.disabled));
    assert.ok(
      vendor!.options
        ?.find((o) => o.value === 'ibm-fusion-hci')
        ?.detail.includes('Fusion Data Foundation'),
    );
    assert.ok(
      vendor!.options?.find((o) => o.value === 'ibm-fusion-sds')?.detail.includes('Software-Defined'),
    );
  });
});

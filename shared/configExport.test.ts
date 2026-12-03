import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildConfigExportAreas,
  isYamlConfigArea,
  renderAllConfigExport,
} from './configExport.ts';
import { applyNetworkDerivations } from './answerDerivations.ts';
import { createEmptyPlan } from './planSchema.ts';

describe('buildConfigExportAreas', () => {
  it('emits only applyable YAML documents (apiVersion/kind)', () => {
    const plan = createEmptyPlan('t');
    const areas = buildConfigExportAreas(plan);
    assert.ok(areas.length >= 3);
    assert.ok(!areas.some((a) => a.id === 'topology-hardware' || a.id === 'install'));
    for (const area of areas.filter(isYamlConfigArea)) {
      assert.ok(area.content.includes('apiVersion:'));
      if (area.id !== 'install-config') {
        assert.ok(area.content.includes('kind:'));
      }
      assert.ok(!area.content.includes('kubeadminPlan:'));
    }
  });

  it('includes Multus NAD when Multus is on', () => {
    const plan = createEmptyPlan('t');
    plan.answers.multusSecondaryNetworks = true;
    plan.answers.nadNamesPlanned = 'vm-net';
    const net = buildConfigExportAreas(plan).find((a) => a.id === 'networking');
    assert.ok(net);
    assert.ok(net!.content.includes('kind: NetworkAttachmentDefinition'));
    assert.ok(net!.content.includes('name: vm-net'));
  });

  it('omits networking when Multus, SR-IOV, NMState, MetalLB, and dedicated nets are off', () => {
    const plan = createEmptyPlan('t');
    plan.answers.multusSecondaryNetworks = false;
    plan.answers.sriovRequired = false;
    plan.answers.nmstateDesired = false;
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.dedicatedLiveMigrationNetwork = false;
    plan.answers.liveMigrationRequired = false;
    plan.answers.storageNetworkPlanned = false;
    plan.answers.mtvImportNetworkPlanned = false;
    plan.answers.networkMicroSegmentationInScope = false;
    assert.ok(!buildConfigExportAreas(plan).some((a) => a.id === 'networking'));
  });

  it('omits install-config.yaml for Assisted (checklist only)', () => {
    const plan = createEmptyPlan('t');
    assert.ok(!buildConfigExportAreas(plan).some((a) => a.id === 'install-config'));
    assert.ok(buildConfigExportAreas(plan).some((a) => a.id === 'install-checklist'));
    assert.ok(!buildConfigExportAreas(plan).some((a) => a.id === 'agent-config'));
  });

  it('does not treat ImageSet as oc-apply YAML', () => {
    const plan = createEmptyPlan('t');
    plan.answers.disconnectedInstall = true;
    const imageset = buildConfigExportAreas(plan).find((a) => a.id === 'imageset-config');
    assert.ok(imageset);
    assert.ok(!isYamlConfigArea(imageset!));
  });

  it('emits bare-metal UPI install-config.yaml with platform none', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    plan.answers.clusterDnsDomain = 'virt.poc.example.com';
    plan.answers.machineNetworkCidr = '192.168.1.0/24';
    plan.answers.clusterNetworkCidr = '10.128.0.0/14';
    plan.answers.serviceNetworkCidr = '172.30.0.0/16';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 3;
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    assert.ok(area);
    assert.equal(area!.filename, 'install-config.yaml');
    assert.ok(area!.content.includes('platform:\n  none: {}'));
    assert.ok(area!.content.includes('baseDomain: poc.example.com'));
    assert.ok(area!.content.includes('name: virt'));
    assert.ok(area!.content.includes('replicas: 3'));
    assert.ok(area!.content.includes('architecture: amd64'));
    assert.ok(area!.content.includes('cidr: 192.168.1.0/24'));
    assert.ok(area!.content.includes('REPLACE_WITH_PULL_SECRET'));
  });

  it('includes UPI bootstrap script that pauses when install-config is missing', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    plan.answers.ocpVersion = '4.20';
    const script = buildConfigExportAreas(plan).find((a) => a.id === 'upi-bootstrap');
    assert.ok(script);
    assert.equal(script!.filename, 'upi-bootstrap.sh');
    assert.ok(script!.content.startsWith('#!/usr/bin/env bash'));
    assert.ok(script!.content.includes('stable-4.20'));
    assert.ok(script!.content.includes('Missing $CONFIG'));
    assert.ok(script!.content.includes('ssh-keygen'));
    assert.ok(script!.content.includes('<REPLACE_WITH_SSH_PUBLIC_KEY>'));
    assert.ok(script!.content.includes('pull-secret.json'));
    assert.ok(script!.content.includes('<REPLACE_WITH_PULL_SECRET_JSON>'));
    assert.ok(script!.content.includes('Injected pull secret'));
    assert.ok(script!.content.includes('create ignition-configs'));
    assert.ok(!renderAllConfigExport(plan).includes('#!/usr/bin/env bash'));
  });

  it('sets compute replicas to 0 for compact UPI', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    plan.answers.topologyMode = 'compact';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 0;
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    assert.ok(area);
    assert.match(area!.content, /name: worker\n  replicas: 0/);
    assert.match(area!.content, /name: master\n  replicas: 3/);
  });

  it('renderAllConfigExport is multi-doc YAML', () => {
    const plan = createEmptyPlan('t');
    const all = renderAllConfigExport(plan);
    assert.ok(all.includes('kind: HyperConverged'));
    assert.ok(all.includes('kind: Namespace'));
    assert.ok(all.includes('vmiCPUAllocationRatio: 10'));
    assert.ok(all.includes('memoryOvercommitPercentage: 100'));
    assert.ok(!all.includes('Topology & hardware'));
  });

  it('emits tuned HyperConverged density settings', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vmiCpuAllocationRatio = 4;
    plan.answers.memoryOvercommitPercentage = 150;
    const virt = buildConfigExportAreas(plan).find((a) => a.id === 'virtualization');
    assert.ok(virt);
    assert.match(virt!.content, /vmiCPUAllocationRatio: 4/);
    assert.match(virt!.content, /memoryOvercommitPercentage: 150/);
  });

  it('emits HTPasswd groups and an OAuth merge patch (not oc apply of cluster OAuth)', () => {
    const plan = createEmptyPlan('t');
    plan.answers.identityProvider = 'htpasswd';
    const identity = buildConfigExportAreas(plan).find((a) => a.id === 'identity');
    const oauth = buildConfigExportAreas(plan).find((a) => a.id === 'identity-oauth');
    assert.ok(identity);
    assert.ok(identity!.content.includes('kind: Group'));
    assert.ok(identity!.content.includes('name: cluster-admins'));
    assert.ok(identity!.content.includes('name: virt-operators'));
    assert.ok(identity!.content.includes('- admin'));
    assert.ok(identity!.content.includes('kind: Secret'));
    assert.ok(identity!.content.includes('htpass-secret'));
    assert.ok(identity!.content.includes('REPLACE_WITH_HTPASSWD_FILE'));
    assert.ok(identity!.content.includes('name: cluster-admin'));
    assert.ok(!identity!.content.includes('kind: OAuth'));
    assert.ok(oauth);
    assert.equal(oauth!.applyMode, 'merge');
    assert.ok(oauth!.content.includes('"type": "HTPasswd"'));
    assert.ok(oauth!.content.includes('oc patch oauth cluster'));
  });

  it('emits LDAP OAuth merge, bind/CA stubs, and keeps preferredUsername as uid', () => {
    const plan = createEmptyPlan('t');
    plan.answers.identityProvider = 'ldap';
    plan.answers.idpEndpointOrIssuer =
      'ldaps://ldap.example.com/ou=users,dc=example,dc=com?uid';
    plan.answers.idpClientOrBindNotes = 'cn=ocp-bind,ou=apps,dc=example,dc=com';
    plan.answers.idpGroupClaimOrAttribute = 'memberOf';
    plan.answers.groupBindingMethod = 'manual';
    plan.answers.clusterAdminPrincipals = 'ocp-admins';
    plan.answers.virtAdminGroup = 'virt-admins';
    plan.answers.virtUserGroup = 'virt-users';

    const areas = buildConfigExportAreas(plan);
    const identity = areas.find((a) => a.id === 'identity');
    const oauth = areas.find((a) => a.id === 'identity-oauth');

    assert.ok(identity);
    assert.equal(identity!.readiness, 'stub');
    assert.ok(identity!.content.includes('name: ldap-bind-secret'));
    assert.ok(identity!.content.includes('REPLACE_WITH_BIND_PASSWORD'));
    assert.ok(identity!.content.includes('name: ldap-ca'));
    assert.ok(identity!.content.includes('REPLACE_WITH_LDAP_CA_PEM'));
    assert.ok(!identity!.content.includes('name: ldap-group-sync'));
    assert.ok(!identity!.content.includes('kind: LDAPSyncConfig'));

    assert.ok(oauth);
    assert.equal(oauth!.applyMode, 'merge');
    assert.ok(oauth!.content.includes('"type": "LDAP"'));
    assert.ok(
      oauth!.content.includes(
        'ldaps://ldap.example.com/ou=users,dc=example,dc=com?uid',
      ),
    );
    assert.match(oauth!.content, /"preferredUsername":\s*\[\s*"uid"\s*\]/);
    assert.doesNotMatch(oauth!.content, /"preferredUsername":\s*\[\s*"memberOf"\s*\]/);
    assert.ok(oauth!.content.includes('"name": "ldap-ca"'));
    assert.ok(oauth!.content.includes('Group claim / attribute: memberOf'));
  });

  it('emits LDAPSyncConfig stub only when LDAP group sync is selected', () => {
    const plan = createEmptyPlan('t');
    plan.answers.identityProvider = 'ldap';
    plan.answers.idpEndpointOrIssuer =
      'ldaps://ad.example.com/CN=Users,DC=example,DC=com?sAMAccountName';
    plan.answers.idpClientOrBindNotes = 'cn=ocp-bind,ou=apps,dc=example,dc=com';
    plan.answers.idpGroupClaimOrAttribute = 'memberOf';
    plan.answers.groupBindingMethod = 'ldap-group-sync';
    plan.answers.clusterAdminPrincipals = 'ocp-admins, admin@example.com';
    plan.answers.virtAdminGroup = 'virt-admins';
    plan.answers.virtUserGroup = 'virt-users';

    const identity = buildConfigExportAreas(plan).find((a) => a.id === 'identity');
    assert.ok(identity);
    assert.equal(identity!.readiness, 'stub');
    assert.ok(identity!.content.includes('name: ldap-group-sync'));
    assert.ok(identity!.content.includes('kind: LDAPSyncConfig'));
    assert.ok(identity!.content.includes('groupMembershipAttributes: [ memberOf ]'));
    assert.ok(identity!.content.includes('- virt-admins'));
    assert.ok(identity!.content.includes('- virt-users'));
    assert.ok(identity!.content.includes('- ocp-admins'));
    assert.ok(!identity!.content.includes('- admin@example.com'));
  });

  it('UPI plan export areas include install-config YAML and bootstrap script for ZIP', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    const areas = buildConfigExportAreas(plan);
    const names = areas.map((a) => a.filename);
    assert.ok(names.includes('install-config.yaml'));
    assert.ok(names.includes('upi-bootstrap.sh'));
    assert.ok(areas.some((a) => isYamlConfigArea(a)));
    assert.ok(areas.some((a) => !isYamlConfigArea(a)));
  });

  it('emits Operators area with NMState subscription and NMState operand by default', () => {
    const plan = createEmptyPlan('t');
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'operators');
    assert.ok(area);
    assert.ok(area!.content.includes('kubernetes-nmstate-operator'));
    assert.ok(area!.content.includes('namespace: openshift-nmstate'));
    assert.ok(area!.content.includes('kind: NMState'));
    assert.ok(area!.content.includes('name: mtv-operator'));
    assert.ok(area!.content.includes('namespace: openshift-mtv'));
    assert.ok(!area!.content.includes('name: local-storage-operator'));
    assert.ok(!area!.content.includes('odf-operator'));
  });

  it('includes ODF and Local Storage operators when storage is ODF', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageProvider = 'odf';
    plan.answers.selectedOperators = applyNetworkDerivations(plan.answers).selectedOperators;
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'operators');
    assert.ok(area);
    assert.ok(area!.content.includes('name: local-storage-operator'));
    assert.ok(area!.content.includes('odf-operator'));
  });

  it('does not duplicate OpenShift Virtualization subscription in Operators area', () => {
    const plan = createEmptyPlan('t');
    plan.answers.selectedOperators = ['nmstate', 'openshift-virtualization'];
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'operators');
    assert.ok(area);
    assert.ok(area!.content.includes('exported under the Virtualization area'));
    assert.ok(!area!.content.includes('name: kubevirt-hyperconverged'));
  });

  it('includes MetalLB subscription when VIP mechanism is MetalLB', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'metallb';
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'operators');
    assert.ok(area);
    assert.ok(area!.content.includes('name: metallb-operator'));
    assert.ok(area!.content.includes('namespace: metallb-system'));
    assert.ok(area!.content.includes('kind: MetalLB'));
  });

  it('includes LVMS operator subscription when storage is lvm', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageProvider = 'lvm';
    plan.answers.selectedOperators = ['nmstate', 'openshift-virtualization', 'lvms'];
    const operators = buildConfigExportAreas(plan).find((a) => a.id === 'operators');
    const storage = buildConfigExportAreas(plan).find((a) => a.id === 'storage');
    assert.ok(operators);
    assert.ok(operators!.content.includes('name: lvms-operator'));
    assert.ok(operators!.content.includes('namespace: openshift-lvm-storage'));
    assert.ok(storage);
    assert.ok(storage!.content.includes('kind: LVMCluster'));
    assert.ok(storage!.content.includes('thinPoolConfig:'));
    assert.ok(!storage!.content.includes('paths: []'));
    assert.ok(storage!.content.includes('namespace: openshift-lvm-storage'));
  });

  it('exports observability merge CLI instead of replacing ConfigMap YAML', () => {
    const plan = createEmptyPlan('t');
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'observability');
    assert.ok(area);
    assert.ok(area!.filename.endsWith('-observability-merge.cli'));
    assert.equal(area!.applyMode, 'merge');
    assert.ok(area!.content.includes('oc -n openshift-monitoring patch configmap cluster-monitoring-config'));
    assert.ok(area!.content.includes('enableUserWorkload: true'));
    assert.ok(area!.content.includes('oc -n openshift-monitoring patch prometheus k8s'));
    assert.ok(area!.content.includes('"retention": "3d"'));
    assert.ok(area!.content.includes('--type merge'));
    assert.ok(!renderAllConfigExport(plan).includes('cluster-monitoring-config'));
  });

  it('assigns readiness badges to export areas', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    const areas = buildConfigExportAreas(plan);
    const install = areas.find((a) => a.id === 'install-config');
    assert.equal(install?.readiness, 'stub');
    assert.ok(areas.every((a) => a.readiness));
  });

  it('emits assisted install checklist when install method is assisted', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'assisted';
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-checklist');
    assert.ok(area);
    assert.ok(area!.content.includes('Assisted Installer checklist'));
    assert.equal(area!.readiness, 'stub');
  });

  it('exports MetalLB pool in metallb-system without consuming the whole machine CIDR', () => {
    const plan = createEmptyPlan('t');
    plan.answers.vipMechanism = 'metallb';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.multusSecondaryNetworks = false;
    plan.answers.nmstateDesired = false;
    plan.answers.dedicatedLiveMigrationNetwork = false;
    plan.answers.liveMigrationRequired = false;
    plan.answers.storageNetworkPlanned = false;
    const net = buildConfigExportAreas(plan).find((a) => a.id === 'networking');
    assert.ok(net);
    assert.ok(net!.content.includes('kind: IPAddressPool'));
    assert.ok(net!.content.includes('namespace: metallb-system'));
    assert.ok(net!.content.includes('192.168.1.10/32'));
    assert.ok(!net!.content.includes('192.168.1.0/24'));
  });

  it('exports KubeDescheduler CR when descheduler in scope on OpenShift 4', () => {
    const plan = createEmptyPlan('t');
    plan.answers.ocpVersion = '4.22';
    plan.answers.deschedulerInScope = true;
    const virt = buildConfigExportAreas(plan).find((a) => a.id === 'virtualization');
    assert.ok(virt!.content.includes('apiVersion: hco.kubevirt.io/v1beta1'));
    assert.ok(virt!.content.includes('kind: KubeDescheduler'));
    assert.ok(virt!.content.includes('DevKubeVirtRelieveAndMigrate'));
    assert.ok(virt!.content.includes('managementState: Managed'));
  });

  it('exports HyperConverged v1 for OpenShift 5 and leaves descheduler to autopilot', () => {
    const plan = createEmptyPlan('t');
    assert.equal(plan.answers.ocpVersion, '5.0');
    plan.answers.deschedulerInScope = true;
    const virt = buildConfigExportAreas(plan).find((a) => a.id === 'virtualization');
    assert.ok(virt!.content.includes('apiVersion: hco.kubevirt.io/v1'));
    assert.ok(virt!.content.includes('virtualization:'));
    assert.ok(virt!.content.includes('vmiCPUAllocationRatio: 10'));
    assert.ok(!virt!.content.includes('kind: KubeDescheduler'));
    assert.ok(virt!.content.includes('virt-platform-autopilot'));
  });

  it('wires dedicated live-migration network into HCO and a NAD', () => {
    const plan = createEmptyPlan('t');
    plan.answers.dedicatedLiveMigrationNetwork = true;
    plan.answers.liveMigrationRequired = true;
    plan.answers.liveMigrationNetworkCidr = '192.168.200.0/24';
    const virt = buildConfigExportAreas(plan).find((a) => a.id === 'virtualization');
    const net = buildConfigExportAreas(plan).find((a) => a.id === 'networking');
    assert.ok(virt!.content.includes('network: live-migration'));
    assert.ok(net);
    assert.ok(net!.content.includes('name: live-migration'));
    assert.ok(net!.content.includes('192.168.200.0/24'));
  });

  it('exports ODF StorageCluster with localblock PVs and Multus when a storage network is planned', () => {
    const plan = createEmptyPlan('t');
    plan.answers.storageProvider = 'odf';
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkCidr = '192.168.100.0/24';
    const storage = buildConfigExportAreas(plan).find((a) => a.id === 'storage');
    assert.ok(storage);
    assert.ok(storage!.content.includes('kind: LocalVolumeSet'));
    assert.ok(storage!.content.includes('storageClassName: localblock'));
    assert.ok(storage!.content.includes('portable: false'));
    assert.ok(storage!.content.includes('provider: multus'));
  });

  it('exports verified CSI StorageClass stub by default', () => {
    const plan = createEmptyPlan('t');
    assert.equal(plan.answers.storageProvider, 'verified-csi');
    const storage = buildConfigExportAreas(plan).find((a) => a.id === 'storage');
    assert.ok(storage);
    assert.ok(storage!.content.includes('kind: StorageClass'));
    assert.ok(storage!.content.includes('REPLACE_WITH_CSI_PROVISIONER'));
    assert.ok(storage!.content.includes('verified CSI'));
  });

  it('exports oc-mirror ImageSet for disconnected installs (not hand-written IDMS)', () => {
    const plan = createEmptyPlan('t');
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'mirror.lab.example:5000';
    plan.answers.olmCatalogMirrored = true;
    plan.answers.ocpVersion = '4.22';
    plan.answers.selectedOperators = ['nmstate', 'openshift-virtualization'];
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'imageset-config');
    assert.ok(area);
    assert.equal(area!.applyMode, 'client');
    assert.ok(area!.content.includes('kind: ImageSetConfiguration'));
    assert.ok(area!.content.includes('mirror.openshift.io/v2alpha1'));
    assert.ok(area!.content.includes('redhat-operator-index:v4.22'));
    assert.ok(area!.content.includes('kubevirt-hyperconverged'));
    assert.ok(area!.content.includes('kubernetes-nmstate-operator'));
    assert.ok(!area!.content.includes('kind: ImageDigestMirrorSet'));
    assert.ok(!area!.content.includes('kind: ImageContentSourcePolicy'));
    assert.ok(!buildConfigExportAreas(plan).some((a) => a.id === 'disconnected'));
  });

  it('adds private CA and oc-mirror digest paths on UPI install-config when disconnected', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'upi';
    plan.answers.platform = 'baremetal';
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'mirror.lab.example:5000';
    plan.answers.mirrorRegistryPrivateCA = true;
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    assert.ok(area);
    assert.ok(area!.content.includes('platform:\n  none: {}'));
    assert.ok(
      area!.content.includes('mirror.lab.example:5000/openshift-release-dev/ocp-release'),
    );
    assert.ok(area!.content.includes('additionalTrustBundlePolicy: Always'));
    assert.ok(area!.content.includes('REPLACE_WITH_MIRROR_REGISTRY_CA'));
  });

  it('exports bare-metal IPI install-config with platform.baremetal', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'ipi';
    plan.answers.platform = 'baremetal';
    plan.answers.topologyMode = 'standard';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 2;
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.ipiProvisioningMode = 'disabled';
    plan.answers.bmcReachable = true;
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    assert.ok(area);
    assert.ok(area!.content.includes('baremetal:'));
    assert.ok(area!.content.includes('provisioningNetwork: Disabled'));
    assert.ok(area!.content.includes('apiVIPs:'));
    assert.ok(area!.content.includes('192.168.1.10'));
    assert.ok(area!.content.includes('openshift-master-0'));
    assert.ok(area!.content.includes('openshift-worker-0'));
    assert.ok(area!.content.includes('REPLACE_WITH_BMC_ADDRESS_MASTER_0'));
    assert.ok(!area!.content.includes('platform:\n  none: {}'));
  });

  it('exports IPI provisioningNetworkCIDR when provisioning mode is network', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'ipi';
    plan.answers.platform = 'baremetal';
    plan.answers.ipiProvisioningMode = 'network';
    plan.answers.provisioningNetworkCidr = '172.22.0.0/24';
    plan.answers.apiVip = '10.0.0.10';
    plan.answers.ingressVip = '10.0.0.11';
    const area = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    assert.ok(area);
    assert.ok(area!.content.includes('provisioningNetworkCIDR: 172.22.0.0/24'));
    assert.ok(!area!.content.includes('provisioningNetwork: Disabled'));
  });

  it('puts captured NTP into the assisted checklist and a chrony MachineConfig', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'assisted';
    plan.answers.ntpSource = 'ntp.lab.example';
    const checklist = buildConfigExportAreas(plan).find((a) => a.id === 'install-checklist');
    const node = buildConfigExportAreas(plan).find((a) => a.id === 'node-config');
    assert.ok(checklist!.content.includes('ntp.lab.example'));
    assert.ok(node);
    assert.ok(node!.content.includes('99-worker-chrony'));
  });

  it('emits install-config and agent-config for Agent-based Installer', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'agent';
    plan.answers.platform = 'baremetal';
    plan.answers.clusterDnsDomain = 'virt.poc.example.com';
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    plan.answers.rendezvousIp = '192.168.1.20';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 2;
    const areas = buildConfigExportAreas(plan);
    assert.ok(!areas.some((a) => a.id === 'install-checklist'));
    const install = areas.find((a) => a.id === 'install-config');
    const agent = areas.find((a) => a.id === 'agent-config');
    assert.ok(install);
    assert.ok(agent);
    assert.equal(install!.applyMode, 'client');
    assert.equal(agent!.applyMode, 'client');
    assert.equal(agent!.filename, 'agent-config.yaml');
    assert.ok(install!.content.includes('baremetal:'));
    assert.ok(install!.content.includes('apiVIPs:'));
    assert.ok(!install!.content.includes('REPLACE_WITH_BMC_ADDRESS'));
    assert.ok(agent!.content.includes('kind: AgentConfig'));
    assert.ok(agent!.content.includes('rendezvousIP: 192.168.1.20'));
    assert.ok(agent!.content.includes('openshift-master-0'));
    assert.ok(agent!.content.includes('openshift-worker-0'));
    assert.ok(agent!.content.includes('REPLACE_WITH_MAC_MASTER_0'));
  });

  it('writes agent host inventory into agent-config.yaml', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'agent';
    plan.answers.platform = 'baremetal';
    plan.answers.vipMechanism = 'external-lb';
    plan.answers.rendezvousIp = '10.0.0.5';
    plan.answers.agentHosts = [
      {
        id: 'h1',
        hostname: 'cp-0',
        role: 'master',
        macAddress: 'AA-BB-CC-DD-EE-01',
        interfaceName: 'eno1',
        ipv4Address: '10.0.0.5',
        rootDeviceHint: '/dev/nvme0n1',
      },
      {
        id: 'h2',
        hostname: 'cp-1',
        role: 'master',
        macAddress: 'aa:bb:cc:dd:ee:02',
        interfaceName: 'eno1',
        ipv4Address: '',
        rootDeviceHint: '',
      },
      {
        id: 'h3',
        hostname: 'cp-2',
        role: 'master',
        macAddress: 'aa:bb:cc:dd:ee:03',
        interfaceName: 'eno1',
        ipv4Address: '',
        rootDeviceHint: '',
      },
    ];
    const install = buildConfigExportAreas(plan).find((a) => a.id === 'install-config');
    const agent = buildConfigExportAreas(plan).find((a) => a.id === 'agent-config');
    assert.ok(install!.content.includes('platform:\n  none: {}'));
    assert.ok(agent!.content.includes('hostname: cp-0'));
    assert.ok(agent!.content.includes('macAddress: aa:bb:cc:dd:ee:01'));
    assert.ok(agent!.content.includes('deviceName: /dev/nvme0n1'));
    assert.ok(agent!.content.includes('10.0.0.5'));
  });

  it('wires disconnected mirrors on agent install-config and keeps ImageSet', () => {
    const plan = createEmptyPlan('t');
    plan.answers.installMethod = 'agent';
    plan.answers.platform = 'baremetal';
    plan.answers.disconnectedInstall = true;
    plan.answers.mirrorRegistry = 'artifactory.example.com:5000';
    plan.answers.mirrorRegistryPrivateCA = true;
    plan.answers.olmCatalogMirrored = true;
    plan.answers.apiVip = '192.168.1.10';
    plan.answers.ingressVip = '192.168.1.11';
    const areas = buildConfigExportAreas(plan);
    const install = areas.find((a) => a.id === 'install-config');
    const imageset = areas.find((a) => a.id === 'imageset-config');
    assert.ok(install);
    assert.ok(imageset);
    assert.ok(install!.content.includes('Disconnected:'));
    assert.ok(
      install!.content.includes('artifactory.example.com:5000/openshift-release-dev/ocp-release'),
    );
    assert.ok(install!.content.includes('additionalTrustBundlePolicy: Always'));
    assert.ok(install!.content.includes('REPLACE_WITH_MIRROR_REGISTRY_CA'));
    assert.ok(imageset!.content.includes('kind: ImageSetConfiguration'));
  });

  it('emits NMState bonds from NIC inventory bond groups', () => {
    const plan = createEmptyPlan('t');
    plan.answers.nmstateDesired = true;
    plan.answers.nicBondingPlanned = true;
    plan.answers.storageNetworkPlanned = true;
    plan.answers.storageNetworkVlan = 'VLAN 100';
    plan.answers.nodeNics = [
      {
        id: 'n1',
        count: 2,
        speedGbps: 25,
        vendor: 'Intel',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['machine'],
        bondGroup: 'bond0',
      },
      {
        id: 'n2',
        count: 2,
        speedGbps: 25,
        vendor: 'Mellanox',
        placement: 'add-in',
        kind: 'ethernet',
        roles: ['storage'],
        bondGroup: 'bond-stor',
      },
    ];
    const net = buildConfigExportAreas(plan).find((a) => a.id === 'networking');
    assert.ok(net);
    assert.ok(net!.content.includes('name: bond0'));
    assert.ok(net!.content.includes('name: bond-stor'));
    assert.ok(net!.content.includes('bond-stor.100'));
  });
});

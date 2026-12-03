import type { Plan, PlanAnswers } from './planSchema.ts';
import { formatNodeNicsSummary } from './answerDerivations.ts';
import { nodeCounts } from './capacity.ts';
import { safePullSecretSourceNote } from './pullSecret.ts';
import {
  isPrereqEffectivelyComplete,
  verifyPrereqItem,
} from './prereqVerification.ts';

export type PrereqPriority = 'mandatory' | 'recommended';

export type PrereqOwner = 'network' | 'dns' | 'security' | 'platform' | 'storage';

export interface PrereqItem {
  id: string;
  /** Checklist line — concrete action for the customer / network team. */
  text: string;
  /** Mandatory = minimum to stand up the cluster; recommended = everything else. */
  priority: PrereqPriority;
  /** Topic label for grouping within a priority section. */
  topic: string;
  /** Team typically responsible (RACI hint). */
  owner: PrereqOwner;
}

export interface PrereqSection {
  id: PrereqPriority;
  title: string;
  description: string;
  items: PrereqItem[];
}

/** @deprecated Prefer PrereqSection — kept as an alias for topic-shaped test helpers. */
export type PrereqCategory = PrereqSection;

function orTbd(value: string, fallback = 'TBD'): string {
  const t = value.trim();
  return t || fallback;
}

function countLabel(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

function item(
  id: string,
  text: string,
  priority: PrereqPriority,
  topic: string,
  owner: PrereqOwner = 'platform',
): PrereqItem {
  return { id, text, priority, topic, owner };
}

function ipAllocation(a: PlanAnswers): PrereqItem[] {
  const counts = nodeCounts(a);
  const items: PrereqItem[] = [];
  const topic = 'IP allocation';
  const isSno = a.topologyMode === 'sno';

  items.push(
    item(
      'ip-machine-cidr',
      `Machine network CIDR ${a.machineNetworkCidr} is valid for ${countLabel(counts.totalNodes, 'node', 'nodes')} (reserve host addresses on site).`,
      'mandatory',
      topic,
    ),
  );

  if (isSno) {
    items.push(
      item(
        'ip-sno-node',
        'Machine CIDR is valid for SNO — assign the single-node cluster IP from this range on site (API and apps share it).',
        'mandatory',
        topic,
      ),
    );
  } else if (a.vipMechanism === 'external-lb') {
    items.push(
      item(
        'ip-api-vip',
        `Load balancer IP ${orTbd(a.apiVip)} is set (one frontend for API :6443 and apps :80/:443).`,
        'mandatory',
        topic,
      ),
      item(
        'ip-vip-mech',
        'API/apps load balancing mechanism selected: external load balancer (single frontend IP).',
        'mandatory',
        topic,
      ),
    );
  } else if (a.vipMechanism === 'keepalived') {
    items.push(
      item(
        'ip-api-vip',
        `API and apps address ${orTbd(a.apiVip)} is set (one VIP on the machine network for API :6443 and apps/console :443).`,
        'mandatory',
        topic,
      ),
      item(
        'ip-vip-mech',
        'API/apps load balancing mechanism selected: built-in keepalived (single VIP, port-separated).',
        'mandatory',
        topic,
      ),
    );
  } else if (a.vipMechanism === 'tbd') {
    items.push(
      item(
        'ip-vip-mech',
        'Decide API/apps load balancing: external load balancer (one IP for API and apps) vs dedicated API & Ingress VIPs (keepalived/MetalLB).',
        'mandatory',
        topic,
      ),
    );
  } else {
    // MetalLB (and any future distinct-VIP mechanism) — keepalived/external-lb handled above.
    items.push(
      item(
        'ip-api-vip',
        `API VIP ${orTbd(a.apiVip)} is set, valid, and inside machine network ${a.machineNetworkCidr}.`,
        'mandatory',
        topic,
      ),
      item(
        'ip-ingress-vip',
        `Ingress VIP ${orTbd(a.ingressVip)} is set, valid, distinct from API, and inside ${a.machineNetworkCidr}.`,
        'mandatory',
        topic,
      ),
      item(
        'ip-vip-mech',
        'API/apps load balancing mechanism selected: MetalLB.',
        'mandatory',
        topic,
      ),
    );
  }

  items.push(
    item(
      'ip-pod-svc',
      `Cluster (${a.clusterNetworkCidr}) and service (${a.serviceNetworkCidr}) CIDRs do not overlap machine, storage, or LM networks (checked from this plan).`,
      'mandatory',
      topic,
    ),
  );

  if (a.storageNetworkPlanned && a.storageProvider !== 'lvm') {
    items.push(
      item(
        'ip-storage-net',
        `Allocate storage-network addresses in ${orTbd(a.storageNetworkCidr, 'storage CIDR TBD')} for all nodes that will run storage (typically all ${counts.totalNodes} nodes).`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.dedicatedLiveMigrationNetwork && a.topologyMode !== 'sno') {
    items.push(
      item(
        'ip-lm-net',
        `Allocate live-migration network addresses in ${orTbd(a.liveMigrationNetworkCidr, 'LM CIDR TBD')} for schedulable nodes.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.multusSecondaryNetworks && a.secondaryNetworkIpam !== 'none') {
    items.push(
      item(
        'ip-multus',
        `Plan IPAM for ~${a.secondaryNetworkCount} Multus secondary network(s) (${a.secondaryNetworkType}, IPAM=${a.secondaryNetworkIpam})${a.secondaryNetworkVlans.trim() ? ` on VLAN(s) ${a.secondaryNetworkVlans.trim()}` : ''}.`,
        'recommended',
        topic,
      ),
    );
  }

  return items;
}

function switchPorts(a: PlanAnswers): PrereqItem[] {
  const counts = nodeCounts(a);
  const topic = 'Switch ports & configuration';
  const nicSummary = formatNodeNicsSummary(a.nodeNics ?? []);
  const portText = nicSummary
    ? `Provision switch ports for ${countLabel(counts.totalNodes, 'node', 'nodes')} × (${nicSummary}) (document port map: node ↔ switch/port).`
    : `Provision switch ports for ${countLabel(counts.totalNodes, 'node', 'nodes')} × ${countLabel(a.nicsPerNode, 'NIC', 'NICs')} at ~${a.nicSpeedGbps} Gbps (document port map: node ↔ switch/port).`;
  const items: PrereqItem[] = [
    item('sw-ports', portText, 'mandatory', topic),
    item(
      'sw-machine-vlan',
      `Configure machine / cluster VLAN (or L3) for ${a.machineNetworkCidr} on the ports that carry control plane and default cluster traffic.`,
      'mandatory',
      topic,
    ),
    item(
      'sw-mtu',
      `Set switch / NIC MTU consistently (plan MTU ${a.mtu}; match end-to-end including any storage or LM fabrics).`,
      'recommended',
      topic,
    ),
  ];

  if (a.storageNetworkPlanned && a.storageProvider !== 'lvm') {
    items.push(
      item(
        'sw-storage-vlan',
        `Configure dedicated storage network / VLAN${a.storageNetworkVlan.trim() ? ` (${a.storageNetworkVlan.trim()})` : ''} for ${orTbd(a.storageNetworkCidr, 'storage CIDR TBD')} — isolate from machine and VM traffic.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.dedicatedLiveMigrationNetwork && a.topologyMode !== 'sno') {
    items.push(
      item(
        'sw-lm-vlan',
        `Configure live-migration network / VLAN${a.liveMigrationNetworkVlan.trim() ? ` (${a.liveMigrationNetworkVlan.trim()})` : ''} for ${orTbd(a.liveMigrationNetworkCidr, 'LM CIDR TBD')}.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.multusSecondaryNetworks) {
    items.push(
      item(
        'sw-multus-vlan',
        `Trunk or access Multus secondary VLAN(s)${a.secondaryNetworkVlans.trim() ? `: ${a.secondaryNetworkVlans.trim()}` : ' (list VLANs with the network team)'} to the worker / compact nodes that will attach VM networks.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.sriovRequired) {
    items.push(
      item(
        'sw-sriov',
        `Confirm SR-IOV-capable switch ports and NIC firmware${a.sriovNicModel.trim() ? ` (${a.sriovNicModel.trim()})` : ''}; reserve VF inventory per node.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.nicsPerNode >= 2 || a.nicBondingPlanned || a.storageNetworkBond || a.liveMigrationNetworkBond) {
    const selected = [a.storageNetworkBond, a.liveMigrationNetworkBond]
      .map((b) => b.trim())
      .filter(Boolean);
    const bondHint =
      selected.length > 0
        ? ` Confirm LACP/teaming for planned bonds (${selected.join(', ')}) with the network team.`
        : ' Agree bonding / teaming mode (or LACP) with the network team if NICs will be bonded for machine or storage traffic.';
    items.push(item('sw-bond', bondHint.trim(), 'recommended', topic));
  }

  return items;
}

function dnsCreation(a: PlanAnswers): PrereqItem[] {
  const domain = orTbd(a.clusterDnsDomain, 'cluster.example.com');
  const isSno = a.topologyMode === 'sno';
  const topic = 'DNS';
  const items: PrereqItem[] = [
    item('dns-domain', `Create or own the cluster DNS domain: ${domain}.`, 'mandatory', topic),
  ];

  if (isSno) {
    items.push(
      item(
        'dns-api-sno',
        `Create A/AAAA record api.${domain} → SNO node IP.`,
        'mandatory',
        topic,
      ),
      item(
        'dns-apps-sno',
        `Create wildcard A/AAAA record *.apps.${domain} → SNO node IP.`,
        'mandatory',
        topic,
      ),
    );
  } else {
    const lbIp = orTbd(a.apiVip);
    const sharedFrontdoor =
      a.vipMechanism === 'external-lb' || a.vipMechanism === 'keepalived';
    const apiTarget = sharedFrontdoor
      ? a.vipMechanism === 'external-lb'
        ? `load balancer ${lbIp} (TCP 6443)`
        : `API/apps VIP ${lbIp} (TCP 6443)`
      : `API VIP ${orTbd(a.apiVip)}`;
    const appsTarget = sharedFrontdoor
      ? a.vipMechanism === 'external-lb'
        ? `load balancer ${lbIp} (TCP 80/443)`
        : `API/apps VIP ${lbIp} (TCP 443)`
      : `Ingress VIP ${orTbd(a.ingressVip)}`;
    items.push(
      item(
        'dns-api',
        `Create A/AAAA record api.${domain} → ${apiTarget}.`,
        'mandatory',
        topic,
      ),
      item(
        'dns-apps',
        `Create wildcard A/AAAA record *.apps.${domain} → ${appsTarget}.`,
        'mandatory',
        topic,
      ),
    );
  }

  items.push(
    item(
      'dns-resolve',
      'Verify forward (and reverse if required) resolution from the install jump host and from each node subnet before day-0.',
      'mandatory',
      topic,
    ),
  );

  return items;
}

function timeAndOob(a: PlanAnswers): PrereqItem[] {
  const topic = 'Time sync & out-of-band';
  const items: PrereqItem[] = [
    item(
      'ntp',
      a.ntpSource.trim()
        ? `Ensure NTP/chrony reachability to ${a.ntpSource.trim()} from all nodes (and BMC if used for install timing).`
        : 'Designate an NTP source reachable from all nodes; document it before install (Assisted validates time sync).',
      'mandatory',
      topic,
    ),
    item(
      'firmware',
      `Confirm firmware settings: UEFI boot ${a.uefiBoot ? 'enabled' : 'required'}, RAID/HBA mode ${a.raidMode}, secure boot ${a.secureBoot}.`,
      'mandatory',
      topic,
    ),
    item(
      'fw-verified',
      'Confirm system and NIC firmware are verified for the target OpenShift / Virtualization version (check Firmware verified on Hardware).',
      'mandatory',
      topic,
    ),
  ];

  if (a.platform === 'baremetal') {
    items.push(
      item(
        'bmc-net',
        a.bmcReachable
          ? 'Confirm BMC/Redfish IPs are allocated, routed, and reachable from the install workstation (virtual media / power).'
          : 'Allocate BMC/OOB IPs and credentials, or document a manual ISO/power workflow if Redfish will not be used.',
        'recommended',
        topic,
      ),
      item(
        'bmc-creds',
        'Collect BMC credentials per node (store outside this plan — never in exported YAML).',
        'recommended',
        topic,
      ),
    );
  }

  return items;
}

function firewallAndAccess(a: PlanAnswers): PrereqItem[] {
  const topic = 'Firewall & connectivity';
  const apiTarget =
    a.topologyMode === 'sno'
      ? 'SNO node'
      : a.vipMechanism === 'external-lb'
        ? 'external load balancer / control-plane backends'
        : a.vipMechanism === 'keepalived'
          ? 'API/apps VIP / control-plane nodes'
          : 'API VIP / control-plane nodes';
  const appsTarget =
    a.topologyMode === 'sno'
      ? 'SNO node'
      : a.vipMechanism === 'external-lb'
        ? 'external load balancer / router backends'
        : a.vipMechanism === 'keepalived'
          ? 'API/apps VIP / router nodes'
          : 'Ingress VIP';

  const items: PrereqItem[] = [
    item(
      'fw-api',
      `Allow install workstation → ${apiTarget}: TCP 6443 (Kubernetes API), TCP 22623 (machine config), and SSH TCP 22 during install if used.`,
      'mandatory',
      topic,
    ),
    item(
      'fw-apps',
      `Allow clients → ${appsTarget}: TCP 80/443 (and any custom app ports needed for the POC demo).`,
      'mandatory',
      topic,
    ),
    item(
      'fw-internal',
      a.vipMechanism === 'keepalived' || a.vipMechanism === 'metallb'
        ? 'Allow node-to-node cluster traffic on the machine network (and storage/LM nets if used); do not hairpin VIPs through a firewall that breaks keepalived/VRRP.'
        : 'Allow node-to-node cluster traffic on the machine network (and storage/LM nets if used); ensure the load balancer path to :6443/:22623/:80/:443 is not asymmetric.',
      'mandatory',
      topic,
    ),
  ];

  if (a.disconnectedInstall) {
    items.push(
      item(
        'fw-mirror',
        a.mirrorRegistry.trim()
          ? `Allow cluster nodes → mirror registry ${a.mirrorRegistry.trim()} (HTTPS) only; OLM catalogs must be mirrored into that registry.`
          : 'Allow cluster nodes → mirror registry (HTTPS); document registry URL and confirm OLM catalogs are mirrored.',
        'mandatory',
        topic,
      ),
      item(
        'fw-mirror-host',
        a.mirrorWorkflow === 'mirror-to-mirror'
          ? 'Allow the connected oc-mirror host outbound HTTPS to registry.redhat.io and quay.io, and to the mirror registry.'
          : 'On the connected side of the air gap, allow the oc-mirror host outbound HTTPS to registry.redhat.io and quay.io; transfer the disk archive into the air-gapped site separately.',
        'mandatory',
        topic,
      ),
    );
  } else {
    items.push(
      item(
        'fw-cdn',
        'Allow nodes / install host outbound HTTPS to registry.redhat.io and quay.io (or document proxy exceptions).',
        'mandatory',
        topic,
      ),
    );
  }

  if (a.httpProxy.trim() || a.httpsProxy.trim()) {
    items.push(
      item(
        'fw-proxy',
        `Configure HTTP(S) proxy for install and cluster${a.httpsProxy.trim() ? ` (${a.httpsProxy.trim()})` : ''}; set NO_PROXY for cluster CIDRs, VIPs, and .${orTbd(a.clusterDnsDomain, 'cluster.local')}.`,
        'mandatory',
        topic,
      ),
    );
  }

  return items;
}

function storageReady(a: PlanAnswers): PrereqItem[] {
  const items: PrereqItem[] = [];
  const counts = nodeCounts(a);
  const topic = 'Storage readiness';

  if (a.storageProvider === 'odf') {
    items.push(
      item(
        'stor-odf-disks',
        `Present raw disks (JBOD/HBA passthrough) on each of ${counts.totalNodes} nodes for ODF${a.additionalDisks.length ? ` — plan lists ${a.additionalDisks.length} additional disk(s)` : ' — add ODF disks on the Hardware step'}.`,
        'recommended',
        topic,
      ),
      item(
        'stor-odf-capacity',
        `Confirm usable capacity target (~${a.storageCapacityTiB} TiB planned) against disk size × failure domain.`,
        'recommended',
        topic,
      ),
    );
  } else if (a.storageProvider === 'lvm') {
    items.push(
      item(
        'stor-lvm-disks',
        'Identify unused local disks for LVMS ThinPool (not the OS disk); wipe signatures before day-0.',
        'recommended',
        topic,
      ),
    );
  } else if (a.storageProvider === 'verified-csi') {
    items.push(
      item(
        'stor-verified-csi',
        'Confirm the CSI driver is verified for OpenShift Virtualization (works with virt), endpoints/credentials are ready, and RWX/Block/clone/snapshot match the Storage step.',
        'recommended',
        topic,
      ),
    );
  } else if (a.storageProvider === 'external-csi') {
    const csiText =
      a.thirdPartyStorageVendor === 'ibm-fusion-hci'
        ? 'Confirm IBM Fusion HCI appliance readiness and Fusion Data Foundation (or Global Data Platform) storage services; verify RWX/clone/snapshot match the Storage step.'
        : a.thirdPartyStorageVendor === 'ibm-fusion-sds'
          ? 'Obtain IBM Fusion SDS CSI package, endpoints, and credentials; confirm RWX/clone/snapshot capabilities match the Storage step.'
          : 'Obtain third-party SDS CSI endpoints, credentials, and confirm RWX/clone/snapshot capabilities match the Storage step.';
    items.push(item('stor-csi', csiText, 'recommended', topic));
  }

  if (a.liveMigrationRequired && a.rwxAvailable) {
    items.push(
      item(
        'stor-rwx',
        'Validate RWX (or shared block) path for VM disks before relying on live migration in demos.',
        'recommended',
        topic,
      ),
    );
  }

  return items;
}

function identityAndCreds(a: PlanAnswers): PrereqItem[] {
  const topic = 'Identity & credentials';
  const pullNote = safePullSecretSourceNote(a);
  const items: PrereqItem[] = [
    item(
      'pull-secret',
      pullNote
        ? `Obtain the Red Hat pull secret (${pullNote}) and provide it at install time (e.g. pull-secret.json beside install-config.yaml for UPI/IPI). Do not paste the secret into this plan.`
        : 'Obtain a Red Hat pull secret (console.redhat.com) for install day; for UPI/IPI, save it as pull-secret.json beside install-config.yaml. Do not paste the secret into this plan.',
      'mandatory',
      topic,
    ),
    item(
      'ssh-key',
      'Generate an SSH public key for core/@node access during and after install; hold the private key securely.',
      'mandatory',
      topic,
    ),
  ];

  if (a.disconnectedInstall) {
    items.push(
      item(
        'mirror-registry-creds',
        a.mirrorRegistry.trim()
          ? `Obtain credentials for the third-party mirror registry ${a.mirrorRegistry.trim()} (Artifactory/Harbor/Quay robot user) for oc-mirror; merge into a local auth file — never into this plan.`
          : 'Obtain credentials for the third-party mirror registry (Artifactory/Harbor/Quay robot user) for oc-mirror; merge into a local auth file — never into this plan.',
        'mandatory',
        topic,
      ),
    );
  }

  if (a.identityProvider === 'htpasswd') {
    const userNames = (a.htpasswdUsers ?? [])
      .map((u) => u.username.trim())
      .filter(Boolean);
    const groupNames = (a.htpasswdGroups ?? [])
      .map((g) => g.name.trim())
      .filter(Boolean);
    items.push(
      item(
        'idp-htpasswd',
        userNames.length
          ? `Create htpass-secret for users (${userNames.join(', ')}) and apply Groups (${groupNames.join(', ') || 'from plan'}) before enabling the HTPasswd OAuth IdP.`
          : 'Prepare HTPasswd usernames/passwords, create htpass-secret, and apply Groups from the plan before enabling OAuth.',
        'recommended',
        topic,
      ),
    );
  } else if (a.identityProvider === 'ldap') {
    items.push(
      item(
        'idp-enterprise',
        `Coordinate LDAP/AD with the customer IAM team: ${orTbd(a.idpEndpointOrIssuer, 'ldaps:// endpoint TBD')}. Create ldap-bind-secret and ldap-ca in openshift-config before enabling the OAuth IdP (bind password and CA PEM are not stored in this plan).`,
        'recommended',
        topic,
      ),
    );
    if (a.groupBindingMethod === 'ldap-group-sync') {
      items.push(
        item(
          'idp-ldap-group-sync',
          `Prepare LDAP group sync: confirm base DN/filter and membership attribute (${orTbd(a.idpGroupClaimOrAttribute, 'memberOf')}), then run oc adm groups sync with the exported ldap-group-sync ConfigMap after OAuth login works.`,
          'recommended',
          topic,
        ),
      );
    }
  } else if (a.identityProvider === 'oidc') {
    items.push(
      item(
        'idp-enterprise',
        `Coordinate IdP details with the customer IAM team: OIDC at ${orTbd(a.idpEndpointOrIssuer, 'endpoint/issuer TBD')} (client secrets stored securely, not in this plan).`,
        'recommended',
        topic,
      ),
    );
  } else if (a.identityProvider === 'none-yet') {
    items.push(
      item(
        'idp-none',
        'Decide IdP before customer handoff; kubeadmin alone is not a durable access plan.',
        'recommended',
        topic,
      ),
    );
  } else {
    items.push(
      item(
        'idp-saas',
        `Register OAuth application for ${a.identityProvider} and collect client ID/secret before applying the OAuth CR.`,
        'recommended',
        topic,
      ),
    );
  }

  if (a.identityProvider === 'htpasswd') {
    const clusterAdminGroups = (a.htpasswdGroups ?? [])
      .filter((g) => g.permission === 'cluster-admin' && g.name.trim())
      .map((g) => g.name.trim());
    if (clusterAdminGroups.length) {
      items.push(
        item(
          'idp-admins',
          `Confirm HTPasswd cluster-admin group members can log in: ${clusterAdminGroups.join(', ')}.`,
          'recommended',
          topic,
        ),
      );
    }
  } else if (a.clusterAdminPrincipals.trim()) {
    items.push(
      item(
        'idp-admins',
        `Confirm cluster-admin principals exist in the IdP: ${a.clusterAdminPrincipals.trim()}.`,
        'recommended',
        topic,
      ),
    );
  }

  return items;
}

function lifecycleReady(a: PlanAnswers): PrereqItem[] {
  const topic = 'Upgrade & errata readiness';
  const items: PrereqItem[] = [];
  if (!a.upgradeValidationInScope && !a.errataManagementInScope) return items;

  if (a.upgradeValidationInScope) {
    items.push(
      item(
        'lifecycle-upgrade-window',
        'Agree a maintenance window and update channel (stable/fast) for the POC upgrade validation.',
        'recommended',
        topic,
      ),
    );
    items.push(
      item(
        'lifecycle-staging-channel',
        'Confirm staging vs production update-channel agreement with the customer before changing the POC cluster.',
        'recommended',
        topic,
      ),
    );
  }
  if (a.errataManagementInScope) {
    items.push(
      item(
        'lifecycle-errata-cadence',
        a.patchCadenceNotes.trim()
          ? `Confirm patch cadence / maintenance window: ${a.patchCadenceNotes.trim()}.`
          : 'Confirm monthly patch / RHSA cadence and an approved maintenance window for errata testing.',
        'recommended',
        topic,
      ),
    );
  }
  if (a.liveVmWorkloadDuringPatching === 'required') {
    items.push(
      item(
        'lifecycle-live-vm-capacity',
        'Confirm live migration + RWX and N−1 capacity so VMs stay up during node drain/reboot for patching.',
        'recommended',
        topic,
      ),
    );
  }
  return items;
}

function collectItems(plan: Plan): PrereqItem[] {
  const a = plan.answers;
  const TOPIC_OWNERS: Partial<Record<string, PrereqOwner>> = {
    'IP allocation': 'network',
    'Switch ports & configuration': 'network',
    DNS: 'dns',
    'Time sync & out-of-band': 'platform',
    'Firewall & connectivity': 'security',
    'Storage readiness': 'storage',
    'Identity & credentials': 'security',
    'Upgrade & errata readiness': 'platform',
  };
  const raw = [
    ...ipAllocation(a),
    ...switchPorts(a),
    ...dnsCreation(a),
    ...timeAndOob(a),
    ...firewallAndAccess(a),
    ...storageReady(a),
    ...identityAndCreds(a),
    ...lifecycleReady(a),
  ];
  return raw.map((prereq) => ({
    ...prereq,
    owner: TOPIC_OWNERS[prereq.topic] ?? prereq.owner,
  }));
}

/**
 * Build customer / site pre-requisite checklist as Mandatory + Recommended sections.
 */
export function buildPrerequisites(plan: Plan): PrereqSection[] {
  const items = collectItems(plan);
  const mandatory = items.filter((i) => i.priority === 'mandatory');
  const recommended = items.filter((i) => i.priority === 'recommended');

  const sections: PrereqSection[] = [];
  if (mandatory.length) {
    sections.push({
      id: 'mandatory',
      title: 'Mandatory',
      description:
        'Minimum site readiness to install and stand up the OpenShift cluster.',
      items: mandatory,
    });
  }
  if (recommended.length) {
    sections.push({
      id: 'recommended',
      title: 'Recommended',
      description:
        'Additional readiness for storage, identity, OOB, and optional networks — complete before demos and handoff.',
      items: recommended,
    });
  }
  return sections;
}

/** Group items by topic while preserving first-seen topic order. */
export function groupPrereqItemsByTopic(items: PrereqItem[]): Array<{ topic: string; items: PrereqItem[] }> {
  const order: string[] = [];
  const map = new Map<string, PrereqItem[]>();
  for (const item of items) {
    if (!map.has(item.topic)) {
      order.push(item.topic);
      map.set(item.topic, []);
    }
    map.get(item.topic)!.push(item);
  }
  return order.map((topic) => ({ topic, items: map.get(topic)! }));
}

/** Manual tick only (ignores planner auto-verification). */
export function isPrereqManuallyComplete(plan: Plan, itemId: string): boolean {
  return (plan.prerequisiteCompletedIds ?? []).includes(itemId);
}

/** Effective completion: auto-pass from planner or manual tick. */
export function isPrereqItemComplete(plan: Plan, itemId: string): boolean {
  return isPrereqEffectivelyComplete(plan, itemId);
}

export function isPrereqCategoryComplete(plan: Plan, category: PrereqSection): boolean {
  return category.items.length > 0 && category.items.every((i) => isPrereqItemComplete(plan, i.id));
}

/** True when every mandatory item is effectively complete (enough to stand up the cluster). */
export function areAllPrerequisitesComplete(plan: Plan): boolean {
  const mandatory = buildPrerequisites(plan).find((s) => s.id === 'mandatory');
  if (!mandatory || mandatory.items.length === 0) return false;
  return isPrereqCategoryComplete(plan, mandatory);
}

/** Count mandatory items that are effectively complete (auto-pass or manual tick). */
export function countMandatoryPrerequisitesComplete(plan: Plan): {
  done: number;
  total: number;
} {
  const mandatory = buildPrerequisites(plan).find((s) => s.id === 'mandatory');
  if (!mandatory) return { done: 0, total: 0 };
  const done = mandatory.items.filter((i) => isPrereqItemComplete(plan, i.id)).length;
  return { done, total: mandatory.items.length };
}

/** Wizard nav status for the Pre-requisites step. */
export function getPrerequisitesStepStatus(plan: Plan): 'default' | 'warning' | 'success' {
  if (areAllPrerequisitesComplete(plan)) return 'success';
  const hasManual = (plan.prerequisiteCompletedIds ?? []).length > 0;
  const hasAutoPass = buildPrerequisites(plan)
    .flatMap((s) => s.items)
    .some((i) => verifyPrereqItem(plan, i.id) === 'pass');
  if (hasManual || hasAutoPass || plan.visitedSteps.includes('prerequisites')) {
    return 'warning';
  }
  return 'default';
}

/** Markdown checklist for copy/download. */
export function renderPrerequisitesMarkdown(plan: Plan): string {
  const lines: string[] = [
    `# Pre-requisites — ${plan.name}`,
    '',
    'Site readiness checklist derived from the POC plan. Complete **Mandatory** before day-0 install; **Recommended** before demos and handoff.',
    '',
  ];
  for (const section of buildPrerequisites(plan)) {
    const done = isPrereqCategoryComplete(plan, section);
    lines.push(`## ${section.title}${done ? ' ✓' : ''}`);
    lines.push('');
    lines.push(section.description);
    lines.push('');
    for (const group of groupPrereqItemsByTopic(section.items)) {
      lines.push(`### ${group.topic}`);
      lines.push('');
      for (const prereq of group.items) {
        const mark = isPrereqItemComplete(plan, prereq.id) ? 'x' : ' ';
        const auto = verifyPrereqItem(plan, prereq.id);
        const suffix =
          auto === 'pass'
            ? ' _(verified by planner)_'
            : auto === 'fail'
              ? ' _(needs attention — planner check failed)_'
              : '';
        lines.push(`- [${mark}] (${prereq.owner}) ${prereq.text}${suffix}`);
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}

const PREREQ_OWNER_LABELS: Record<PrereqOwner, string> = {
  network: 'Network',
  dns: 'DNS',
  security: 'Security',
  platform: 'Platform',
  storage: 'Storage',
};

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** CSV export for ticket systems (Jira, ServiceNow, etc.). */
export function renderPrerequisitesCsv(plan: Plan): string {
  const rows = [
    ['priority', 'category', 'owner', 'item', 'status', 'verified'].join(','),
  ];
  for (const section of buildPrerequisites(plan)) {
    for (const prereq of section.items) {
      const complete = isPrereqItemComplete(plan, prereq.id);
      const verified = verifyPrereqItem(plan, prereq.id);
      rows.push(
        [
          csvEscape(prereq.priority),
          csvEscape(prereq.topic),
          csvEscape(PREREQ_OWNER_LABELS[prereq.owner]),
          csvEscape(prereq.text),
          csvEscape(complete ? 'complete' : 'open'),
          csvEscape(
            verified === 'pass' ? 'yes' : verified === 'fail' ? 'failed' : 'manual',
          ),
        ].join(','),
      );
    }
  }
  return rows.join('\n');
}

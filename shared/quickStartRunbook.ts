import type { Plan, PlanAnswers } from './planSchema.ts';
import { formatNodeNicsSummary } from './answerDerivations.ts';
import { nodeCounts } from './capacity.ts';
import { safePullSecretSourceNote } from './pullSecret.ts';

export interface RunbookSubstep {
  text: string;
  /** Optional actionable URL (console, docs, etc.). */
  href?: string;
}

export interface RunbookStep {
  title: string;
  substeps: RunbookSubstep[];
}

const CONSOLE_OPENSHIFT = 'https://console.redhat.com/openshift/';
const CONSOLE_ASSISTED = 'https://console.redhat.com/openshift/assisted-installer/clusters';
const CONSOLE_PULL_SECRET = 'https://console.redhat.com/openshift/install/pull-secret';

/** Client download directory on mirror.openshift.com for a plan OCP version. */
export function ocpClientMirrorUrl(ocpVersion: string): string {
  const raw = (ocpVersion || '').trim();
  const channel = /^\d+\.\d+$/.test(raw)
    ? `stable-${raw}`
    : raw.startsWith('stable-') || raw.startsWith('latest-') || raw.startsWith('fast-')
      ? raw
      : `stable-${raw || '4.20'}`;
  return `https://mirror.openshift.com/pub/openshift-v4/clients/ocp/${channel}/`;
}

function sub(text: string, href?: string): RunbookSubstep {
  return href ? { text, href } : { text };
}

function step(title: string, substeps: RunbookSubstep[]): RunbookStep {
  return { title, substeps };
}

/** Shared “get the right openshift-install” substeps for UPI / IPI. */
function downloadOpenshiftInstallSubs(a: PlanAnswers): RunbookSubstep[] {
  const url = ocpClientMirrorUrl(a.ocpVersion);
  return [
    sub(
      `Download the latest openshift-install and oc clients for OpenShift ${a.ocpVersion} (stable-${a.ocpVersion} channel on mirror.openshift.com).`,
      url,
    ),
    sub(
      'Unpack onto the install bastion, put both binaries on PATH, and confirm `openshift-install version` matches the planned release.',
    ),
  ];
}

const INSTALL_LABEL: Record<PlanAnswers['installMethod'], string> = {
  assisted: 'Assisted Installer',
  agent: 'Agent-based Installer',
  upi: 'UPI',
  ipi: 'IPI',
};

const STORAGE_LABEL: Record<PlanAnswers['storageProvider'], string> = {
  'verified-csi': 'external storage with a verified CSI driver',
  odf: 'OpenShift Data Foundation (ODF)',
  lvm: 'Logical Volume Manager Storage (LVMS)',
  'external-csi': 'third-party software-defined storage',
  other: 'the selected storage provider',
};

function topologySummary(a: PlanAnswers): string {
  const counts = nodeCounts(a);
  if (a.topologyMode === 'sno') return 'Single Node OpenShift (1 node)';
  if (a.topologyMode === 'compact') return `compact cluster (${counts.totalNodes} nodes)`;
  if (a.topologyMode === 'hcp') {
    return `Hosted Control Plane (${counts.workerNodes} workers; CP hosted externally)`;
  }
  return `${counts.controlPlaneNodes} control-plane + ${counts.workerNodes} worker nodes`;
}

export function buildHardwareRunbook(a: PlanAnswers): RunbookStep[] {
  const steps: RunbookStep[] = [
    step('Verify firmware and CPU virtualization', [
      sub('Open each server BMC (iDRAC, iLO, Redfish, or vendor equivalent).'),
      sub('Enable Intel VT-x or AMD-V (hardware virtualization) in BIOS/UEFI.'),
      sub(
        a.uefiBoot
          ? 'Confirm boot mode is UEFI (not legacy BIOS).'
          : 'Change boot mode to UEFI before install day.',
      ),
      sub(`Set RAID/HBA mode to ${a.raidMode} — ODF and local storage operators need JBOD or disk passthrough.`),
    ]),
  ];

  if (a.platform === 'baremetal') {
    steps.push(
      step('Confirm out-of-band management', [
        sub(
          a.bmcReachable
            ? 'From a jump host, ping or open the Redfish/BMC UI for every node.'
            : 'Document manual power and virtual-media workflow if BMC is unreachable.',
        ),
        sub('Record BMC credentials in your break-glass vault (not in this planner).'),
        sub('Attach virtual media or PXE boot path you will use on install day.'),
      ]),
    );
  }

  steps.push(
    step('Validate disks, NICs, and capacity', [
      sub(
        (a.nodeNics ?? []).length
          ? `NIC inventory: ${formatNodeNicsSummary(a.nodeNics)}${a.baseboardModel.trim() ? ` on ${a.baseboardModel.trim()}` : ''} — confirm role/bond mapping on Networking.`
          : `${a.nicsPerNode} NIC(s) per node at ~${a.nicSpeedGbps} Gbps — add a NIC inventory on Networking to map constructs.`,
      ),
      sub(
        `Confirm local OS disk ≥ ${a.localDiskPerNodeGiB} GiB` +
          (a.additionalDisks.length
            ? ` and ${a.additionalDisks.length} additional disk(s) for storage/scratch.`
            : '.'),
      ),
      sub('Compare RAM and CPU on each host against the Capacity step summary in this planner.'),
      ...( !a.cpuHomogeneous && a.liveMigrationRequired
        ? [sub('Document a CPU baseline and planned MigrationPolicy for mixed CPU generations.')]
        : []),
    ]),
    step('Close the site readiness loop', [
      sub('Open Pre-requisites in this wizard and complete every Mandatory row.'),
      sub('Assign owners for any Recommended rows still open before install day.'),
    ]),
  );

  return steps;
}

export function buildNetworkingRunbook(a: PlanAnswers): RunbookStep[] {
  const isSno = a.topologyMode === 'sno';
  const domain = a.clusterDnsDomain || 'cluster.local';

  const steps: RunbookStep[] = [
    step('Allocate CIDRs and document them', [
      sub(`Machine network: ${a.machineNetworkCidr}`),
      sub(`Cluster (Pod) network: ${a.clusterNetworkCidr}`),
      sub(`Service network: ${a.serviceNetworkCidr}`),
      sub('Share the worksheet with network and DNS teams — do not proceed until they sign off.'),
    ]),
    step(isSno ? 'Reserve the SNO node address and DNS' : 'Reserve API, Ingress, and load-balancer addresses', [
      ...(isSno
        ? [
            sub('Pick the single node IP that will serve API and Ingress.'),
            sub(`Create DNS A/AAAA records for api.${domain} and *.apps.${domain} pointing at that IP.`),
          ]
        : a.vipMechanism === 'external-lb'
          ? [
              sub(`Reserve load-balancer frontend ${a.apiVip || 'TBD'} for API :6443 and apps :80/:443.`),
              sub('Configure backend pools to all control-plane nodes (API) and workers/ingress (apps).'),
              sub(`Create DNS for api.${domain} and *.apps.${domain} pointing at the LB frontend.`),
            ]
          : a.vipMechanism === 'keepalived'
            ? [
                sub(
                  `Reserve API/apps VIP ${a.apiVip || 'TBD'} on the machine network (API :6443, apps/console :443).`,
                ),
                sub(`Create DNS for api.${domain} and *.apps.${domain} pointing at that VIP.`),
              ]
            : [
                sub(`Reserve API VIP ${a.apiVip || 'TBD'} and Ingress VIP ${a.ingressVip || 'TBD'}.`),
                sub(`Create DNS A/AAAA for api.${domain} → API VIP and *.apps.${domain} → Ingress VIP.`),
              ]),
      sub('Verify forward and reverse DNS from a host on the machine network.'),
    ]),
  ];

  if (a.ntpSource.trim()) {
    steps.push(
      step('Confirm time sync', [
        sub(`From each node (or BMC), verify NTP reachability to ${a.ntpSource.trim()}.`),
        sub('Fix stratum/firewall issues before install — etcd is time-sensitive.'),
      ]),
    );
  }

  if (!isSno && a.vipMechanism !== 'tbd') {
    const mech =
      a.vipMechanism === 'keepalived'
        ? 'keepalived VIPs on control-plane/worker nodes'
        : a.vipMechanism === 'metallb'
          ? 'MetalLB (install MetalLB operator after cluster is up)'
          : 'external load balancer';
    steps.push(
      step('Configure load balancing', [
        sub(`Implement ${mech} per your network standard.`),
        sub('Document health-check paths (:6443 for API, :80 or :443 for Ingress).'),
      ]),
    );
  }

  const optionalNets: RunbookSubstep[] = [];
  if (a.dedicatedLiveMigrationNetwork && !isSno) {
    optionalNets.push(
      sub(
        `Cable and VLAN the live-migration network` +
          (a.liveMigrationNetworkCidr ? ` (${a.liveMigrationNetworkCidr})` : '') +
          (a.liveMigrationNetworkVlan ? ` — VLAN/IF ${a.liveMigrationNetworkVlan}` : '') +
          '.',
      ),
    );
  }
  if (a.storageNetworkPlanned && a.storageProvider !== 'lvm') {
    optionalNets.push(
      sub(
        `Prepare storage network` +
          (a.storageNetworkCidr ? ` (${a.storageNetworkCidr})` : '') +
          (a.storageNetworkVlan ? ` — VLAN/IF ${a.storageNetworkVlan}` : '') +
          '.',
      ),
    );
  }
  if (a.multusSecondaryNetworks) {
    optionalNets.push(
      sub(
        `Plan ~${a.secondaryNetworkCount} Multus secondary network(s) (${a.secondaryNetworkType}` +
          (a.secondaryNetworkVlans.trim() ? ` on ${a.secondaryNetworkVlans.trim()}` : '') +
          `, IPAM=${a.secondaryNetworkIpam}).`,
      ),
    );
  }
  if (a.sriovRequired) {
    optionalNets.push(
      sub(
        `Inventory SR-IOV NICs` +
          (a.sriovNicModel ? ` (${a.sriovNicModel})` : '') +
          ' and available VFs per node.',
      ),
    );
  }
  if (optionalNets.length) {
    steps.push(step('Prepare optional data-plane networks', optionalNets));
  }

  if (a.nmstateDesired) {
    steps.push(
      step('Draft NMState host networking', [
        sub('Sketch desired-state policies for bonds/VLANs on each node role.'),
        sub('Open Configuration export later and apply NMState subscription + NNCP YAML.'),
      ]),
    );
  }

  steps.push(
    step('Hand off to DNS and switching', [
      sub('Send the finalized IP/DNS/VLAN worksheet to network operations.'),
      sub('Track switch port configuration (trunk/access) in the Pre-requisites checklist.'),
    ]),
  );

  return steps;
}

export function buildStorageRunbook(a: PlanAnswers): RunbookStep[] {
  const isSno = a.topologyMode === 'sno';
  const steps: RunbookStep[] = [
    step(`Prepare ${STORAGE_LABEL[a.storageProvider]}`, [
      ...(a.storageProvider === 'odf'
        ? [
            sub('Identify raw disks or LUNs per node for ODF — no hardware RAID on data disks.'),
            sub(`Size for ~${a.storageCapacityTiB} TiB usable capacity and your failure-domain layout.`),
          ]
        : a.storageProvider === 'lvm'
          ? [
              sub('Mark local disks that will back the LVMS ThinPool (common on SNO/compact).'),
              sub('Ensure disks are wiped and not held by hardware RAID volumes.'),
            ]
          : a.storageProvider === 'verified-csi'
            ? [
                sub(
                  'Confirm the CSI driver is on the works-with-virt verified list and obtain endpoints/credentials.',
                ),
                sub(
                  `Validate RWX=${a.externalCsiRwx}, clone=${a.externalCsiClone}, snapshot=${a.externalCsiSnapshot} before virt day-2.`,
                ),
              ]
            : a.storageProvider === 'external-csi'
            ? a.thirdPartyStorageVendor === 'ibm-fusion-hci'
              ? [
                  sub(
                    'Confirm IBM Fusion HCI rack/appliance readiness (power, networking, and Fusion base services).',
                  ),
                  sub(
                    'Plan VM disks on Fusion Data Foundation or Fusion Global Data Platform — prefer RWX Block for live migration.',
                  ),
                  sub(
                    `Validate RWX=${a.externalCsiRwx}, clone=${a.externalCsiClone}, snapshot=${a.externalCsiSnapshot} before virt day-2.`,
                  ),
                ]
              : a.thirdPartyStorageVendor === 'ibm-fusion-sds'
                ? [
                    sub(
                      'Confirm IBM Fusion SDS install path on the target hardware and obtain the CSI package / credentials.',
                    ),
                    sub(
                      `Validate RWX=${a.externalCsiRwx}, clone=${a.externalCsiClone}, snapshot=${a.externalCsiSnapshot} before virt day-2.`,
                    ),
                  ]
                : [
                    sub(
                      'Confirm CSI driver package, endpoints, and credentials with the storage vendor.',
                    ),
                    sub(
                      `Validate RWX=${a.externalCsiRwx}, clone=${a.externalCsiClone}, snapshot=${a.externalCsiSnapshot} before virt day-2.`,
                    ),
                  ]
            : [sub('Confirm storage backend details with the customer before install day.')]),
      sub(
        a.rwxAvailable
          ? 'Verify RWX exports for shared VM disks / live migration.'
          : isSno
            ? 'Plan RWO/local volumes — RWX may be limited on SNO.'
            : 'Close the RWX gap before relying on live migration of shared disks.',
      ),
    ]),
    step('Define StorageClass and snapshot classes', [
      sub(
        `Pick default StorageClass` +
          (a.defaultStorageClassName.trim() ? ` (${a.defaultStorageClassName.trim()})` : '') +
          ` with volumeMode ${a.volumeModePreference}.`,
      ),
      sub(
        a.volumeSnapshotClassName.trim()
          ? `Create VolumeSnapshotClass ${a.volumeSnapshotClassName.trim()} when the provisioner supports it.`
          : 'Create a VolumeSnapshotClass for VM snapshots when the provisioner supports it.',
      ),
      sub('Open Configuration export → Storage and copy the YAML blocks for your provider.'),
      sub('After cluster install: oc apply -f the storage manifests, then verify StorageClasses.'),
    ]),
  ];

  return steps;
}

export function buildDisconnectedRunbook(a: PlanAnswers): RunbookStep[] {
  const steps: RunbookStep[] = [];
  const registry = a.mirrorRegistry.trim() || '<mirror-registry>';
  const workflow = a.mirrorWorkflow;
  const installLabel = INSTALL_LABEL[a.installMethod];

  if (a.disconnectedInstall) {
    const prepSubs: RunbookSubstep[] = [
      sub(
        `Install oc-mirror v2 on a connected host — plugin version must match OpenShift ${a.ocpVersion}.`,
      ),
      sub(
        `Create a Docker/OCI repository on the mirror registry (Quay, Harbor, JFrog Artifactory, or equivalent) and record hostname:port as ${registry}.`,
      ),
      sub(
        'Create a robot/service user for oc-mirror and merge its credentials into a local pull-secret / auth.json (never paste secrets into this plan).',
      ),
      sub(
        'Download imageset-config.yaml from Configuration export — it lists the release channel and selected operator packages for this plan.',
      ),
    ];
    steps.push(step('Prepare oc-mirror and the mirror registry', prepSubs));

    const mirrorSubs: RunbookSubstep[] = [];
    if (workflow === 'mirror-to-mirror') {
      mirrorSubs.push(
        sub(
          `Mirror release + operators to the registry: oc mirror -c imageset-config.yaml --workspace file://<workspace> docker://${registry} --v2`,
        ),
      );
    } else {
      mirrorSubs.push(
        sub('Mirror to disk (air gap hop 1): oc mirror -c imageset-config.yaml file://<workspace> --v2'),
        sub(
          `Move the archive into the air-gapped site, then hop 2: oc mirror -c imageset-config.yaml --from file://<workspace> docker://${registry} --v2 (same oc-mirror version both hops).`,
        ),
      );
    }
    mirrorSubs.push(
      sub(
        a.olmCatalogMirrored
          ? 'Confirm the ImageSet includes redhat-operator-index packages for every operator in this plan.'
          : 'Enable “OLM catalogs mirrored” and re-export the ImageSet — operators will fail without mirrored catalogs.',
      ),
      sub(
        'Path layout under the registry follows what oc-mirror writes — do not invent Artifactory/Harbor repo keys in install-config.',
      ),
    );
    steps.push(step('Run oc-mirror v2', mirrorSubs));

    const trustSubs: RunbookSubstep[] = [];
    if (a.mirrorRegistryPrivateCA) {
      trustSubs.push(
        sub(
          'Trust the mirror registry CA on the oc-mirror host and paste it into install-config additionalTrustBundle (REPLACE_WITH_MIRROR_REGISTRY_CA) before ignition / create cluster.',
        ),
      );
    } else {
      trustSubs.push(
        sub('Confirm the mirror registry TLS certificate is trusted on the mirror host and install nodes.'),
      );
    }
    if (a.installMethod === 'assisted') {
      trustSubs.push(
        sub(
          'Assisted Installer on console.redhat.com needs outbound access — for a true air gap, switch Install method to Agent-based and use the local mirror; keep Assisted only if the lab can still reach the console and the mirror.',
        ),
      );
    } else if (a.installMethod === 'agent') {
      trustSubs.push(
        sub(
          'Order: finish oc-mirror → patch Configuration export → Install (install-config.yaml) imageDigestSources / additionalTrustBundle from working-dir/cluster-resources → then openshift-install agent create image. Also download the oc-mirror ImageSet from Configuration export.',
        ),
      );
      trustSubs.push(
        sub(
          'Pull secret in install-config must include mirror-registry credentials (merge robot/auth into the JSON). Agent ISO build does not need outbound quay.io once mirrors are set.',
        ),
      );
    } else if (a.installMethod === 'ipi' || a.installMethod === 'upi') {
      trustSubs.push(
        sub(
          `Before ${installLabel} create cluster / create ignition-configs: set imageDigestSources from oc-mirror working-dir/cluster-resources (do not hand-author IDMS).`,
        ),
      );
    }
    trustSubs.push(
      sub(
        'After the cluster is up: oc apply -f <workspace>/working-dir/cluster-resources (ImageDigestMirrorSet / ImageTagMirrorSet / CatalogSource). Do not hand-edit generated specs.',
      ),
    );
    steps.push(step('Wire the cluster to the mirror', trustSubs));
  }

  if (a.httpProxy.trim() || a.httpsProxy.trim()) {
    steps.push(
      step('Configure proxy settings', [
        sub(`Set HTTP proxy: ${a.httpProxy.trim() || '(none)'}`),
        sub(`Set HTTPS proxy: ${a.httpsProxy.trim() || '(none)'}`),
        sub(
          a.noProxy.trim()
            ? `Use noProxy: ${a.noProxy.trim()} (include machine/pod/service CIDRs, mirror registry, and BMC subnets).`
            : 'Define noProxy for cluster networks, mirror registry, and BMC subnets.',
        ),
        sub(
          a.installMethod === 'assisted'
            ? 'Apply proxy in Assisted Installer advanced networking (and install-config if you also export one).'
            : 'Apply proxy in install-config / agent config before bootstrap.',
        ),
      ]),
    );
  }
  return steps;
}

function buildAssistedInstallRunbook(plan: Plan): RunbookStep[] {
  const a = plan.answers;
  const topo = topologySummary(a);
  const pullNote = safePullSecretSourceNote(a);

  const createSubs: RunbookSubstep[] = [
    sub('Open the Red Hat Hybrid Cloud Console.', CONSOLE_OPENSHIFT),
    sub('Navigate to OpenShift → Cluster fleet → Create cluster (Assisted Installer).', CONSOLE_ASSISTED),
    sub(`Select OpenShift ${a.ocpVersion} and bare-metal / on-prem infrastructure.`),
    sub(`Choose topology matching this plan: ${topo}.`),
    sub('Paste your pull secret — download a fresh copy if needed.', CONSOLE_PULL_SECRET),
    ...(pullNote ? [sub(`Pull secret source for this plan: ${pullNote}.`)] : []),
    sub('Add the SSH public key you will use for core user access.'),
  ];
  if (a.disconnectedInstall) {
    createSubs.unshift(
      sub(
        'Disconnected is enabled — finish the Mirror with oc-mirror phase first. Prefer Agent-based install for a true air gap; continue with Assisted only if the lab can reach console.redhat.com and your mirror.',
      ),
    );
  }

  return [
    step('Create the Assisted Installer cluster', createSubs),
    step('Discover and approve hosts', [
      sub('Generate the discovery ISO or iPXE script from the Assisted Installer UI.'),
      sub(
        a.bootMethod !== 'tbd'
          ? `Boot each host via ${a.bootMethod} and attach the discovery image.`
          : 'Boot each host from virtual media or PXE with the discovery image.',
      ),
      sub('Wait until every node shows Ready in the discovery inventory.'),
      sub('Assign host roles (control plane / worker) to match your topology counts.'),
    ]),
    step('Enter networking from this plan', [
      sub(`Machine network CIDR: ${a.machineNetworkCidr}`),
      ...(a.topologyMode === 'sno'
        ? [sub('Use the single node IP for API and Ingress (no separate VIPs).')]
        : a.vipMechanism === 'external-lb'
          ? [sub(`API and Ingress frontend: ${a.apiVip || 'TBD'} (shared load-balancer IP).`)]
          : [
              sub(`API address: ${a.apiVip || 'TBD'}`),
              sub(`Ingress address: ${a.ingressVip || 'TBD'}`),
            ]),
      sub(`Cluster DNS domain: ${a.clusterDnsDomain || 'TBD'}`),
      sub('Run the Assisted Installer network validation — fix warnings before Install cluster.'),
    ]),
    step('Install and download kubeconfig', [
      sub('Confirm the Pre-requisites Mandatory checklist is complete in this wizard.'),
      sub('Click Install cluster and monitor progress until the cluster is Ready.'),
      sub('Download kubeconfig and oc login as cluster-admin.'),
      sub('Open Configuration export for Operators and Virtualization YAML to apply next.'),
    ]),
  ];
}

function buildAgentInstallRunbook(plan: Plan): RunbookStep[] {
  const a = plan.answers;
  const prep: RunbookSubstep[] = [];
  if (a.disconnectedInstall) {
    prep.push(
      sub(
        'Complete the Disconnected / mirror runbook first (oc-mirror ImageSet → registry), then return here before creating the agent ISO.',
      ),
      sub(
        'Transfer the openshift-install binary (and oc if needed) into the air-gapped site — same minor as the mirrored release.',
      ),
    );
  } else {
    prep.push(...downloadOpenshiftInstallSubs(a));
  }
  prep.push(
    sub(`Target OpenShift ${a.ocpVersion} with topology: ${topologySummary(a)}.`),
    sub(
      a.disconnectedInstall
        ? 'Collect pull secret that includes mirror-registry credentials, plus an SSH public key.'
        : 'Collect pull secret and SSH key as you would for Assisted Installer.',
      a.disconnectedInstall ? undefined : CONSOLE_PULL_SECRET,
    ),
    sub(
      'Open Configuration export → download install-config.yaml and agent-config.yaml. Replace pull-secret and sshKey placeholders.',
    ),
    sub(
      a.rendezvousIp.trim()
        ? `Confirm rendezvousIP ${a.rendezvousIp.trim()} and host MAC addresses in agent-config match the lab.`
        : 'Set rendezvousIP (or host IPv4) and MAC addresses in agent-config before create image.',
    ),
  );
  if (a.disconnectedInstall) {
    prep.push(
      sub(
        'Verify imageDigestSources / additionalTrustBundle in install-config against oc-mirror working-dir/cluster-resources before agent create image.',
      ),
    );
  }
  prep.push(
    sub(
      'From the directory that contains both YAML files: openshift-install agent create image (then copy the ISO to your boot media).',
    ),
  );
  return [
    step('Prepare agent-based installation', prep),
    step('Boot agents and monitor installation', [
      sub(
        a.bootMethod !== 'tbd'
          ? `Boot the agent ISO on each node via ${a.bootMethod}. MACs must match agent-config.`
          : 'Boot the agent ISO on each node (virtual media or PXE). MACs must match agent-config.',
      ),
      sub('Verify agents register and reach Ready state.'),
      sub(
        'Monitor with openshift-install agent wait-for bootstrap-complete / install-complete (or equivalent for your minor).',
      ),
      sub('Retrieve kubeconfig and validate oc get nodes shows all members Ready.'),
      ...(a.disconnectedInstall
        ? [
            sub(
              'After install: oc apply -f <workspace>/working-dir/cluster-resources (IDMS / ITMS / CatalogSource) unchanged.',
            ),
          ]
        : []),
    ]),
  ];
}

function buildUpiInstallRunbook(plan: Plan): RunbookStep[] {
  const a = plan.answers;
  return [
    step('Download openshift-install and prepare install-config', [
      ...downloadOpenshiftInstallSubs(a),
      sub('Open Configuration export → Install and download install-config.yaml.'),
      sub('Replace pull-secret and sshKey placeholders with real values.'),
      ...(a.disconnectedInstall
        ? [
            sub(
              'Verify imageDigestSources / additionalTrustBundle in install-config against oc-mirror working-dir/cluster-resources before create ignition-configs.',
            ),
          ]
        : []),
      sub('Run the UPI bootstrap script from Configuration export (or openshift-install create ignition-configs manually).'),
    ]),
    step('Complete bare-metal UPI install', [
      sub('Provide static IPs or DHCP reservations per machine network plan.'),
      sub('Boot control-plane nodes, then workers, with generated ignition configs.'),
      sub('Monitor bootstrap — openshift-install wait-for bootstrap-complete.'),
      sub('Remove bootstrap resources and confirm cluster operators become Available.'),
    ]),
  ];
}

function buildIpiInstallRunbook(plan: Plan): RunbookStep[] {
  const a = plan.answers;
  const provisioning =
    a.ipiProvisioningMode === 'disabled'
      ? 'provisioning network disabled (Redfish / virtual media)'
      : `provisioning network ${a.provisioningNetworkCidr.trim() || 'TBD'}`;
  return [
    step('Prepare bare-metal IPI prerequisites', [
      sub(`Confirm BMC / Redfish reachability for all hosts (${topologySummary(a)}).`),
      sub(`Provisioning mode: ${provisioning}.`),
      sub(
        a.bmcReachable
          ? `Boot method planned: ${a.bootMethod}.`
          : 'BMC is not marked reachable — IPI requires working out-of-band management before install day.',
      ),
      sub('Collect BMC addresses, credentials, and boot MACs (store outside this plan).'),
    ]),
    step('Download openshift-install and prepare install-config', [
      ...downloadOpenshiftInstallSubs(a),
      sub('Open Configuration export → Install and download install-config.yaml (platform.baremetal).'),
      sub('Replace pull-secret, sshKey, BMC, and boot MAC placeholders with real values.'),
      ...(a.disconnectedInstall
        ? [
            sub(
              'Verify imageDigestSources and additionalTrustBundle against oc-mirror working-dir/cluster-resources before create cluster.',
            ),
          ]
        : []),
    ]),
    step('Run installer-provisioned install', [
      sub('Run openshift-install create cluster — the installer provisions hosts via BMC.'),
      sub('Monitor until install completes; download kubeconfig and validate oc get nodes.'),
    ]),
  ];
}

export function buildInstallRunbook(plan: Plan): RunbookStep[] {
  const a = plan.answers;
  let methodSteps: RunbookStep[];
  switch (a.installMethod) {
    case 'assisted':
      methodSteps = buildAssistedInstallRunbook(plan);
      break;
    case 'agent':
      methodSteps = buildAgentInstallRunbook(plan);
      break;
    case 'upi':
      methodSteps = buildUpiInstallRunbook(plan);
      break;
    case 'ipi':
      methodSteps = buildIpiInstallRunbook(plan);
      break;
    default:
      methodSteps = [
        step(`Install with ${INSTALL_LABEL[a.installMethod]}`, [
          sub('Follow product documentation for your selected install method.'),
        ]),
      ];
  }

  return [
    step('Confirm install-day gate', [
      sub('Mandatory Pre-requisites in this wizard must be complete.'),
      sub('Network, DNS, and storage teams signed off on the plan snapshot.'),
    ]),
    ...methodSteps,
  ];
}

export function buildIdentityRunbook(a: PlanAnswers): RunbookStep[] {
  const steps: RunbookStep[] = [];

  if (a.identityProvider === 'htpasswd') {
    const users = (a.htpasswdUsers ?? []).map((u) => u.username.trim()).filter(Boolean);
    const groups = (a.htpasswdGroups ?? [])
      .filter((g) => g.name.trim())
      .map((g) => `${g.name.trim()} (${g.permission})`);
    steps.push(
      step('Apply HTPasswd identity', [
        sub('Open Configuration export → Identity and copy HTPasswd Secret, OAuth, Groups, and users.'),
        sub('oc apply -f the identity manifests in order (Secret, OAuth, Groups, users).'),
        ...(users.length ? [sub(`Verify login for bootstrap users: ${users.join(', ')}.`)] : []),
        ...(groups.length ? [sub(`Confirm group bindings: ${groups.join(', ')}.`)] : []),
      ]),
    );
  } else if (a.identityProvider === 'none-yet') {
    steps.push(
      step('Bootstrap temporary access', [
        sub('Use kubeadmin until a production IdP is configured.'),
        sub('Document the production IdP target and cutover window.'),
      ]),
    );
  } else if (a.identityProvider === 'ldap') {
    const ldapSteps = [
      ...(a.idpEndpointOrIssuer.trim()
        ? [sub(`Set LDAP URL: ${a.idpEndpointOrIssuer.trim()}.`)]
        : [sub('Gather ldaps:// URL, bind DN, and directory CA from the IAM team.')]),
      sub(
        'Open Configuration export → Identity: apply ldap-bind-secret and ldap-ca (replace REPLACE_WITH placeholders), then Groups/RBAC YAML.',
      ),
      sub('Open Configuration export → Identity provider (OAuth merge) and run the oc patch after secrets exist.'),
      sub('Test login with a non-admin directory account before removing kubeadmin.'),
    ];
    if (a.groupBindingMethod === 'ldap-group-sync') {
      ldapSteps.push(
        sub(
          'After login works, extract sync.yaml from the ldap-group-sync ConfigMap and run oc adm groups sync --sync-config=… --confirm.',
        ),
      );
    }
    steps.push(step('Configure LDAP / AD identity provider', ldapSteps));
  } else {
    steps.push(
      step(`Configure ${a.identityProvider} identity provider`, [
        ...(a.idpEndpointOrIssuer.trim()
          ? [sub(`Set issuer/endpoint: ${a.idpEndpointOrIssuer.trim()}.`)]
          : [sub('Gather issuer URL, client ID, and certificates from the IdP team.')]),
        sub('Open Configuration export → Identity and apply OAuth/custom resource YAML.'),
        sub('Test login with a non-admin account before removing kubeadmin.'),
      ]),
    );
  }

  const rbac: RunbookSubstep[] = [];
  if (a.identityProvider !== 'htpasswd' && a.clusterAdminPrincipals.trim()) {
    rbac.push(sub(`Grant cluster-admin to ${a.clusterAdminPrincipals.trim()}.`));
  }
  if (a.virtAdminGroup.trim()) {
    rbac.push(
      sub(
        `Bind ${a.virtAdminGroup.trim()} to ${a.virtAdminRole} via ${a.groupBindingMethod}.`,
      ),
    );
  }
  if (a.virtUserGroup.trim()) {
    rbac.push(sub(`Bind ${a.virtUserGroup.trim()} to ${a.virtUserRole}.`));
  }
  if (rbac.length) {
    steps.push(step('Apply virt RBAC', rbac));
  }

  if (a.vmNamespaceStrategy !== 'tbd') {
    const names = a.vmNamespaceNames.trim() || '(names TBD)';
    steps.push(
      step('Create VM tenant namespaces', [
        sub(`Strategy: ${a.vmNamespaceStrategy}; namespaces: ${names}.`),
        sub('Apply namespace and RoleBinding YAML from Configuration export.'),
      ]),
    );
  }

  steps.push(
    step('Finalize break-glass and kubeadmin', [
      ...(a.kubeadminPlan === 'remove-after-idp'
        ? [sub('Remove kubeadmin secret after IdP and cluster-admins are verified.')]
        : [sub('Retain kubeadmin for the POC — store credentials in break-glass vault only.')]),
      ...(a.breakGlassAccounts.trim()
        ? [sub(`Document break-glass accounts: ${a.breakGlassAccounts.trim()}.`)]
        : []),
    ]),
  );

  return steps;
}

export function buildVirtualizationRunbook(a: PlanAnswers): RunbookStep[] {
  const isSno = a.topologyMode === 'sno';
  const steps: RunbookStep[] = [
    step('Install OpenShift Virtualization', [
      sub('Open Configuration export → Operators and apply the operator subscription YAML (if not already).'),
      sub('Open Configuration export → Virtualization and apply HyperConverged (HCO) CR.'),
      sub(
        a.featureGatesAdvanced.trim()
          ? 'Merge advanced feature-gate settings from the plan into the HCO spec before applying.'
          : 'Use the plan density defaults in the exported HyperConverged manifest.',
      ),
      sub('Wait until kubevirt-hyperconverged operator reports Available.'),
    ]),
    step('Validate density and defaults', [
      sub(`Confirm vmiCPUAllocationRatio=${a.vmiCpuAllocationRatio} and memoryOvercommitPercentage=${a.memoryOvercommitPercentage}.`),
      ...(a.platformReservedPercent > 0
        ? [sub(`Plan VM capacity assuming ~${a.platformReservedPercent}% platform/storage reserve on nodes.`)]
        : []),
      sub(`Set default VM network model to ${a.defaultVmNetworkModel} in HCO if not already.`),
    ]),
  ];

  if (isSno || !a.liveMigrationRequired) {
    steps.push(
      step('Confirm live migration posture', [
        sub('Leave live migration disabled or limited — expected for SNO / non-HA topologies.'),
      ]),
    );
  } else {
    steps.push(
      step('Enable live migration', [
        sub('Ensure RWX storage and compatible CPU baseline are in place.'),
        ...(a.dedicatedLiveMigrationNetwork
          ? [sub('Bind live migration to the dedicated migration network in HCO/network settings.')]
          : []),
        sub('Run a test migration between two worker nodes with a small test VM.'),
      ]),
    );
  }

  if (a.vmSnapshotsInScope) {
    steps.push(
      step('Validate VM snapshots', [
        sub('Confirm VolumeSnapshotClass exists for your storage class.'),
        sub('Take a snapshot of a test VM and restore to a new PVC.'),
      ]),
    );
  }

  return steps;
}

export function buildDay2VirtRunbook(a: PlanAnswers): RunbookStep[] {
  const steps: RunbookStep[] = [];
  if (a.nodeFencingPlanned) {
    steps.push(
      step('Configure node fencing / remediation', [
        sub('Deploy Node Health Check / Self Node Remediation or fence agents per your standard.'),
        sub('Test remediation on a cordoned node in the lab before production.'),
      ]),
    );
  }
  if (a.liveMigrationRequired && a.migrationPolicyNotes.trim()) {
    steps.push(
      step('Apply MigrationPolicy', [
        sub(`Settings from plan: ${a.migrationPolicyNotes.trim()}.`),
        sub('oc apply MigrationPolicy CRs and verify they appear on the virt dashboard.'),
      ]),
    );
  }
  if (a.mtvMigrationInScope) {
    steps.push(
      step('Install Migration Toolkit for Virtualization (MTV)', [
        sub('Open Configuration export → Operators and apply MTV subscription if exported.'),
        sub(`Configure source platform ${a.mtvSourcePlatform}` +
          (a.mtvSourceConnectivity.trim() ? ` (${a.mtvSourceConnectivity.trim()}).` : '.')),
        ...(a.mtvMigrationNotes.trim() ? [sub(a.mtvMigrationNotes.trim())] : []),
        sub('Create a test migration plan for one non-critical VM.'),
      ]),
    );
  }
  if (a.vmBackupStrategy !== 'not-in-scope') {
    steps.push(
      step('Configure VM backups', [
        sub(`Strategy: ${a.vmBackupStrategy}` +
          (a.backupObjectStore.trim() ? ` → ${a.backupObjectStore.trim()}` : '') +
          (a.vmBackupTargetNotes.trim() ? ` (${a.vmBackupTargetNotes.trim()}).` : '.')),
        sub('Apply backup operator/plugin YAML from Configuration export when available.'),
      ]),
    );
  }
  if (a.goldenImageStrategy !== 'not-planned') {
    steps.push(
      step('Prepare golden images', [
        sub(`Approach: ${a.goldenImageStrategy}` +
          (a.goldenImageNotes.trim() ? ` — ${a.goldenImageNotes.trim()}` : '.')),
        sub('Upload or import boot sources and validate one template end-to-end.'),
      ]),
    );
  }
  return steps;
}

export function buildObservabilityRunbook(a: PlanAnswers): RunbookStep[] {
  return [
    step('Configure monitoring and logging', [
      sub(
        a.userWorkloadMonitoring
          ? 'Enable User Workload Monitoring for virt metrics (Configuration export → Observability).'
          : 'Decide whether to enable User Workload Monitoring for this POC.',
      ),
      ...(a.loggingStrategy !== 'not-planned'
        ? [sub(`Implement logging strategy: ${a.loggingStrategy}.`)]
        : []),
      ...(a.alertRouting.trim()
        ? [sub(`Route alerts to ${a.alertRouting.trim()}.`)]
        : [sub('Define alert routing before handing the cluster to operations.')]),
      sub('Verify Prometheus targets for virt controllers after UWM is enabled.'),
    ]),
  ];
}

export function buildValidationRunbook(a: PlanAnswers): RunbookStep[] {
  const steps: RunbookStep[] = [];
  if (a.multusSecondaryNetworks) {
    steps.push(
      step('Apply secondary networks', [
        sub('Open Configuration export → Networking and apply NetworkAttachmentDefinition YAML.'),
        ...(a.nadNamesPlanned.trim() ? [sub(`Planned NAD names: ${a.nadNamesPlanned.trim()}.`)] : []),
        ...(a.nadTargetNamespaces.trim()
          ? [sub(`Target namespaces: ${a.nadTargetNamespaces.trim()}.`)]
          : []),
        sub(`CNI backend: ${a.nadCniBackend}.`),
      ]),
    );
  }
  if (a.sriovRequired) {
    steps.push(
      step('Apply SR-IOV', [
        sub('Apply SR-IOV NetworkNodePolicy and SriovNetwork CRs from Configuration export.'),
        sub('Label nodes and verify VFs are allocated.'),
      ]),
    );
  }
  steps.push(
    step('Smoke-test and hand off', [
      sub('Create a test VM, start it, open console, and attach the planned storage class.'),
      sub(
        a.liveMigrationRequired && a.topologyMode !== 'sno'
          ? 'Optional: live-migrate the test VM between workers.'
          : 'Document any day-2 gaps in the LLD.',
      ),
      sub('Open Diagrams for architecture visuals and LLD for customer-facing documentation.'),
    ]),
  );
  return steps;
}

import type { PlanAnswers } from '../planSchema.ts';
import { PLANNING_MINIMUMS } from '../planAnalysis.ts';
import { DOC_PATHS } from './docs.ts';
import type { FieldGuide, SectionGuide } from './types.ts';

const M = PLANNING_MINIMUMS;

/**
 * Step-level Guide copy. Merged over SectionDef.guide when present.
 * fromIncumbent tips power the “Coming from…” alert for each dropdown platform.
 */
export const SECTION_GUIDES: Record<string, SectionGuide> = {
  engagement: {
    overview:
      'Capture who the customer is, which OpenShift version you are targeting, and 3–5 Critical Success Factors that define a successful POC. Good engagement notes keep architecture choices aligned with business outcomes. See the OpenShift Virtualization Architecture Guide for opinionated bare-metal design patterns.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Treat this like the brief before a vSphere design workshop — owners, success criteria, and MTV scope before you pick cluster shape.',
      hyperv:
        'Similar to scoping a Hyper-V / SCVMM POC: document owners, timeline, and exit criteria before sizing hosts or Failover Cluster layout.',
      nutanix:
        'Capture AHV / Prism context early — hyper-converged storage habits and whether migration tooling is Nutanix-native or export-based.',
      rhv:
        'RHV / oVirt engagements often already speak OpenStack-ish and KVM terms; note MTV from RHV and any existing Data Centers / Clusters to map.',
      openstack:
        'Note which OpenStack services matter (Nova, Neutron, Cinder/Glance) and whether MTV from OpenStack is in POC scope.',
      other:
        'Name the source platform in notes so Guide tips and MTV assumptions stay honest — pick the closest listed platform if one fits.',
    },
  },
  platform: {
    overview:
      'This planner focuses on bare-metal OpenShift with OpenShift Virtualization. Confirm the install target early — cloud platforms change networking and storage assumptions.',
    fromIncumbent: {
      vmware:
        'You are leaving ESXi hosts for bare-metal OpenShift nodes — not nesting virt under vSphere for this planner path.',
      hyperv:
        'Target is bare-metal OpenShift nodes, not Hyper-V guests hosting the control plane for this POC path.',
      nutanix:
        'Bare metal here means OpenShift on physical (or equivalently dedicated) nodes — not AHV VMs as the OpenShift platform unless you explicitly redesign later.',
      rhv:
        'Destination is OpenShift Virtualization on bare metal; RHV remains a possible MTV source, not the install target.',
      openstack:
        'OpenStack may be a MTV source; the install target in this tool is bare-metal OpenShift, not an OpenStack undercloud.',
      other:
        'Confirm the customer is installing OpenShift Virtualization on bare metal — cloud or nested targets need a different design.',
    },
  },
  topology: {
    overview:
      'Topology is the cluster shape: how many control-plane and worker nodes, and whether VMs can live-migrate. Choosing SNO, standard (dedicated masters + workers), compact, or Hosted Control Plane (HCP) drives storage, networking, and HA defaults for the rest of the plan. Avoid stretched two-site clusters unless you accept etcd latency and quorum tradeoffs — the architecture guide recommends multi-cluster DR instead.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Closest vSphere analogies: a single ESXi host (SNO), a multi-host cluster with dedicated management (standard), hyper-converged hosts that run both control and workloads (compact), or a compute-only cluster with management elsewhere (HCP). Live migration here is like vMotion — it needs shared storage and more than one schedulable host.',
      hyperv:
        'Think single-node Hyper-V vs a Failover Cluster. Live migration needs shared storage (CSV/SMB-style shared access) and multiple nodes — same idea as OpenShift Virtualization live migration. HCP is closer to compute hosts with the management plane elsewhere.',
      nutanix:
        'Map AHV cluster sizing to OpenShift topology: SNO ≈ one node lab; standard ≈ dedicated control plane plus compute; compact ≈ HCI nodes that run platform and VMs; HCP ≈ compute-only nodes with control plane hosted. Live migration still needs shared storage semantics (RWX) across nodes.',
      rhv:
        'Similar to choosing RHV Host counts and whether the Manager is separate. Multi-host live migration needs shared storage — OpenShift’s equivalent is RWX (usually Block) visible to every virt node. HCP maps to hosts with a remote Manager-style control plane.',
      openstack:
        'Closer to deciding control plane vs compute role split (and HA) than to Nova flavors. HCP is the strongest analogy to a separate control plane with compute-only nodes. Live migration of VMs still needs shared volume backends every compute can see.',
      other:
        'Pick SNO for a single-box lab, standard for dedicated masters + workers, compact for HA with fewer machines, or HCP when the control plane is hosted elsewhere — then plan shared storage if live migration is a demo goal.',
    },
  },
  'hardware-cpu': {
    overview: `Pick the node CPU SKU so capacity math uses real core and thread counts. OpenShift control-plane minimum is ${M.controlPlane.cores} physical cores/node; SNO minimum is ${M.sno.cores} cores. This planner recommends ≥ ${M.virtWorker.cores} cores on virt workers (product virt management overhead is 2 extra cores per virt worker). ODF recommended node size is ${M.odfNode.cores} cores when ODF is co-located (internal-mode base services are 30 CPU / 72 GiB aggregate). Homogeneous CPUs simplify live migration across the cluster.`,
    primaryDocsPath: DOC_PATHS.virtRequirements,
    fromIncumbent: {
      vmware:
        'Inventory host CPU models the way you would for EVC / CPU compatibility — mixed generations complicate live migration CPU models on OpenShift too.',
      hyperv:
        'Document CPU families across Hyper-V hosts the same way you would for cluster live migration compatibility; keep OpenShift virt nodes as homogeneous as practical.',
      nutanix:
        'AHV clusters usually prefer consistent node SKUs — carry that habit into OpenShift virt workers so live migration and capacity math stay predictable.',
      rhv:
        'Same discipline as RHV cluster CPU compatibility: record sockets/cores and prefer matching generations on nodes that will host migrating VMs.',
      openstack:
        'Like documenting Nova compute host CPU traits — sockets × cores feed capacity; mixed SKUs affect migration and placement.',
      other:
        'Capture the real CPU SKU early — capacity and live-migration friendliness both depend on homogeneous cores across virt nodes.',
    },
  },
  'hardware-memory': {
    overview: `RAM per role feeds cluster capacity and virt sizing. OpenShift control-plane minimum is ${M.controlPlane.ramGiB} GiB; SNO OpenShift minimum is ${M.sno.ramGiB} GiB. This planner recommends ≥ ${M.virtWorker.ramGiB} GiB on virt workers and ≥ ${M.sno.virtRamGiB} GiB on SNO virt POCs. ODF recommended node size is ${M.odfNode.ramGiB} GiB when ODF is co-located.`,
    primaryDocsPath: DOC_PATHS.virtRequirements,
    fromIncumbent: {
      vmware:
        'Size worker RAM like ESXi hosts that must hold guests plus hypervisor overhead — OpenShift and virt components need a platform reserve before guest memory.',
      hyperv:
        'Similar to sizing Hyper-V hosts for guests plus host OS — leave headroom for OpenShift system pods before applying any overcommit assumptions.',
      nutanix:
        'HCI nodes often carry storage + compute memory pressure — if ODF is co-located, plan RAM closer to ODF+virt floors, not “guest only”.',
      rhv:
        'RHV hosts needed RAM for VMs plus Host OS; here virt workers also run OpenShift — use the planner RAM recommendations, then density ratios later.',
      openstack:
        'Closer to sizing Nova compute RAM after reserving for the host OS — OpenShift’s platform reserve plays that role before guest overcommit.',
      other:
        'Workers need enough RAM for OpenShift + virt + guests; control planes can stay nearer the platform floor unless you schedule VMs there.',
    },
  },
  'hardware-disks': {
    overview: `Node storage is the per-node OS / RHCOS boot volume — size, model, media, RAID style, and optional read/write ratings. OpenShift installer minimum is ${M.osDiskGiB} GiB; the Virtualization architecture guide recommends ≥250 GiB flash for virt nodes. Extra local disks for ODF/LVMS, the storage network, and shared VM capacity live under Cluster storage.`,
    primaryDocsPath: DOC_PATHS.virtRequirements,
    fromIncumbent: {
      vmware:
        'Local ESXi boot disk inventory — not the shared datastore. Shared VM storage, OSD-style capacity disks, and storage networking are under Cluster storage.',
      hyperv:
        'Local OS boot disk vs CSV / shared SAN — capture the boot volume here; shared VM disks, extra capacity disks, and the storage network live under Cluster storage.',
      nutanix:
        'Separate the OpenShift/RHCOS boot disk from HCI capacity drives that become ODF OSDs (those go under Cluster storage with the storage fabric).',
      rhv:
        'Like RHV host boot disk vs shared storage domains — boot specs here; RWX VM disks, Host capacity disks, and storage network under Cluster storage.',
      openstack:
        'Ephemeral/local boot disk on compute vs Cinder — capture RHCOS here; shared RWX, OSD disks, and storage underlay under Cluster storage.',
      other:
        'Capture RHCOS boot specs here; decide shared VM storage, extra local disks, and the storage network on Cluster storage so live migration requirements stay clear.',
    },
  },
  'hardware-firmware': {
    overview:
      'Firmware and NIC inventory defaults (UEFI, JBOD, management reachability) are assumed for bare-metal install. Turn on Advanced to review or change; open Guide for what each setting means.',
    fromIncumbent: {
      vmware:
        'Closer to ESXi host firmware/BMC readiness than to VM guest settings — UEFI, NIC count, and out-of-band access matter for Assisted/UPI.',
      hyperv:
        'Bare-metal firmware and BMC reachability matter the way host hardware readiness does before you stand up Hyper-V clustering.',
      nutanix:
        'Prism-style node bring-up habits still apply: consistent firmware, BMC, and NIC layout before OpenShift install.',
      rhv:
        'Same class of Host preparation as RHV — firmware mode, disks presented as JBOD when needed, and management network reachability.',
      openstack:
        'Ironic/bare-metal style concerns: UEFI, cleaning, and management NICs — confirm defaults match the customer’s hardware standard.',
      other:
        'Confirm UEFI, BMC/IPMI reachability, and NIC inventory before install day; Advanced exposes the assumed defaults.',
    },
  },
  networking: {
    overview:
      'Start with the Node NIC inventory (baseboard + count × speed × vendor rows) and assign roles so everyone agrees which ports carry machine/OVN, storage, live migration, OVS/VM, Multus, SR-IOV, or passthrough — the diagram updates live for stakeholder sign-off.\n\n' +
      'OpenShift networking for a virt POC then has several layers that must not be confused.\n\n' +
      '1) Machine network — the L2/L3 fabric that carries bare-metal node IPs (and usually API/Ingress VIPs). Chosen as a CIDR at install; every node address and floating VIP must sit inside it.\n\n' +
      '2) Pod (cluster) network — OVN-Kubernetes overlay for pods and many platform services. Install-time only; hard to renumber later. No direct vSphere equivalent.\n\n' +
      '3) Service network — ClusterIP range for Kubernetes Services. Also install-time; must not overlap machine or pod CIDRs.\n\n' +
      '4) API / apps front door — how clients reach the Kubernetes API (TCP 6443) and *.apps (80/443): dedicated keepalived-style VIPs on the machine network, an external load balancer, or MetalLB. Must match Install method.\n\n' +
      '5) VM secondary networks (Multus / NAD) — optional day-2 NICs so guests get L2/VLAN/SR-IOV beyond the default pod network. Map Multus/SR-IOV roles in the NIC inventory.\n\n' +
      '6) Dedicated live-migration network — optional Multus network that isolates migration traffic (like vMotion). Strongly recommended when live migration is in scope.\n\n' +
      '7) Storage network — CIDR/VLAN under Storage; assign the storage role on NIC rows here.\n\n' +
      '8) Micro-segmentation (Advanced) — optional NetworkPolicy / AdminNetworkPolicy / Multus isolation to prove east-west controls. OVN-centric; not a full NSX-T DFW replacement exercise.\n\n' +
      'Architecture guide traffic worksheet: plan bonds for SDN, IP storage, live migration, MTV import, backup/replication, and VM/application traffic. Use LACP mode 4 bonds; prefer OVS over Linux bridge for external VM VLANs; apply VLAN tags on the bridge rather than host-level VLAN interfaces.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Machine network ≈ management / VMKernel for hosts. Pod and service CIDRs are Kubernetes-only (no direct vSphere equivalent). Multus / NADs are closer to additional port groups for guest NICs. A dedicated live-migration network is like a dedicated vMotion network.',
      hyperv:
        'Machine network ≈ host management. Pod/service CIDRs are cluster-internal. Multus secondary nets resemble additional Hyper-V virtual switches for guest traffic. A migration network is like a dedicated live-migration network in a Failover Cluster.',
      nutanix:
        'Management vs guest vs storage networks on AHV map cleanly here: machine CIDR for nodes, Multus for VM L2, and optional dedicated networks for migration and ODF.',
      rhv:
        'RHV logical networks (management, VM, migration, storage) are a good mental model — OpenShift adds pod/service CIDRs that must not overlap the machine network.',
      openstack:
        'Neutron provider/tenant nets ≈ Multus secondary; the machine network is closer to the undercloud/provisioning network for the OpenShift nodes themselves.',
      other:
        'Lock non-overlapping machine/pod/service CIDRs first, then decide API/Ingress LB vs VIPs and whether VMs need Multus or a dedicated migration NIC.',
    },
  },
  storage: {
    overview: `Cluster storage is what every worker needs for shared VM disks and live migration: storage approach (verified CSI, ODF, SDS, or LVMS), RWX/CSI capabilities, usable capacity, extra local disks for OSDs or LVMS thin pools, and the dedicated storage network (CIDR, bond, VLAN). Assign the storage NIC role on Networking first. ODF typically needs enough extra disks and ≥ ${M.odfMinNodes} nodes. OS/RHCOS boot disks are under Node Hardware → Node storage — not here.`,
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Closest to choosing between vSAN, NFS, or a Fibre Channel / iSCSI datastore that every ESXi host can see — plus local capacity disks and a storage VMkernel. RWX + Block is the OpenShift equivalent of a shared datastore that supports concurrent access for migrating VMs.',
      hyperv:
        'Like choosing CSV on a SAN, Storage Spaces Direct, or an SMB Continuously Available share — including local S2D capacity drives and the storage network — so every Hyper-V host can access the same VM disks for live migration.',
      nutanix:
        'AHV guests usually sit on distributed storage — ODF is the closest in-cluster analogue; external CSI is closer to presenting an existing array. Include HCI capacity disks that become OSDs and any storage fabric here. Local LVMS is not a multi-node live-migration datastore.',
      rhv:
        'Map RHV storage domains (NFS, iSCSI, FC, Gluster-style) to ODF or external CSI with RWX, plus Host disks/bricks and the storage network. Live migration still needs every virt node to see the same volumes.',
      openstack:
        'Think Cinder backends every Nova compute can use, plus OSD/local capacity and storage underlay — for OpenShift virt, insist on RWX (prefer Block) before promising live migration.',
      other:
        'If live migration is in scope, pick shared RWX storage (ODF or external CSI), list extra node disks for the storage layer, and plan the storage network. LVMS is node-local and fine for SNO/demos without cross-node migration. RHCOS boot specs stay under Node storage.',
    },
  },
  identity: {
    overview:
      'Decide who can log into the cluster and how privileges are granted. An identity provider (IdP) authenticates people; OpenShift Groups and roles authorize what they can do with VMs and the platform. Install also creates a temporary kubeadmin user — plan whether to keep it for a lab or remove it once real admins work through the IdP (required for production-like POCs).',
    primaryDocsPath: DOC_PATHS.identity,
    fromIncumbent: {
      vmware:
        'Similar to vCenter SSO / Active Directory integration for administrators — prefer the customer’s enterprise IdP for production-like POCs, and retire kubeadmin after real admins work.',
      hyperv:
        'Similar to Active Directory for SCVMM / Hyper-V admin access — wire OIDC or LDAP/AD when the POC must look like their production IAM.',
      nutanix:
        'Closer to Prism / AD/SSO for admins than to guest OS identity — OpenShift console/API auth is separate from VM guest directory join.',
      rhv:
        'RHV Manager AAA / directory integration is the analogue — plan IdP + groups for OpenShift admins, and a kubeadmin removal path.',
      openstack:
        'Keystone-style central auth is the mental model — OIDC/LDAP to the customer IdP, then OpenShift Groups for VM and cluster roles.',
      other:
        'Lab POCs can start with HTPasswd + kubeadmin; customer-facing demos should use their IdP and remove kubeadmin after break-glass admins exist.',
    },
  },
  install: {
    overview:
      'Install method is how bare-metal nodes become an OpenShift cluster: discovery/bootstrap tooling, who owns DHCP/DNS/LB, and whether you need a connected console.redhat.com flow or a fully offline ISO. The choice must agree with Networking (VIP vs external load balancer) and with disconnected/proxy settings. After the cluster is up, OpenShift Virtualization is still installed day-2 via operators — this step is about the platform install itself.',
    primaryDocsPath: DOC_PATHS.assistedInstaller,
    fromIncumbent: {
      vmware:
        'You are not deploying nested under vSphere here — Assisted/UPI bring up bare-metal OpenShift. Pull secret, DNS, and API VIP/LB choices replace “deploy VCSA + hosts” muscle memory.',
      hyperv:
        'Install method is about OpenShift bootstrap (Assisted vs UPI), not SCVMM templates — align VIP vs external LB with how the network team fronts the API.',
      nutanix:
        'If the customer is used to imaging nodes from Prism, map that energy to Assisted discovery or UPI ignition — still OpenShift install, not AHV guest deploy.',
      rhv:
        'Closer to Host deploy + engine setup than to VM templates — choose Assisted for guided bare metal or UPI when the customer owns PXE/DNS/LB tightly.',
      openstack:
        'Not an OpenStack Heat stack — OpenShift install-config / Assisted drives node bootstrap; keep undercloud habits out of the VIP and machine-network design.',
      other:
        'Pick Assisted for guided bare-metal POCs or UPI when the customer’s network/LB standards demand it; lock pull secret and proxy/disconnected needs early.',
    },
  },
  operators: {
    overview:
      'Operators extend the cluster after install via OLM subscriptions. NMState is on by default for declarative bare-metal NIC configuration. Consider Node Maintenance (virt node drain), Network Observability (Multus/LM networks), Cluster Logging (Loki), OADP, and Descheduler per the architecture guide. Additional operators are available in OperatorHub beyond this curated list.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Think vSphere add-ons (vSAN, NSX) installed after the hypervisor — except here each capability is an OLM operator with its own namespace and subscription.',
      hyperv:
        'Similar to optional Hyper-V feature roles post-install — plan operator subscriptions and disconnected catalog mirrors before demo day.',
      nutanix:
        'AOS services are baked in; on OpenShift you explicitly subscribe to storage, backup, and networking operators after the platform is up.',
      rhv:
        'RHV engine features map to discrete operators (virt, ODF, NMState) rather than a single management plane — coordinate channels with the target OCP version.',
      openstack:
        'Not OpenStack services on the nodes — OLM pulls Red Hat operators from OperatorHub (or a mirror) once the cluster exists.',
      other:
        'Default NMState for host networking; add ODF, MetalLB, or OADP only when those POC goals are in scope — mirror catalogs early for disconnected sites.',
    },
  },
  virtualization: {
    overview:
      'OpenShift Virtualization is assumed installed via the HyperConverged operator. Advanced unlocks workload density, backup/DR/MTV, and fencing. VM HA requires fencing (detect → fence → remediate). Consider descheduler, CPU manager, hugepages, and soft eviction for performance-sensitive workloads per the architecture guide.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'CPU allocation ratio is similar in spirit to CPU overcommit on ESXi. Memory overcommit above 100% is like ballooning / TPS goals — raise carefully. MTV is the common migration path from vSphere into OpenShift Virtualization.',
      hyperv:
        'CPU allocation ratio resembles Hyper-V CPU oversubscription; memory overcommit is closer to Dynamic Memory policies. MTV sources are VMware, RHV, OpenStack, OVA created by vSphere, and remote OpenShift Virtualization — Hyper-V often needs export/OVA or partner tooling.',
      nutanix:
        'Density knobs replace AHV overcommit intuition — set CPU/memory ratios deliberately for the POC. Plan migration tooling separately (export, partner, or future MTV paths).',
      rhv:
        'KVM density and RHV cluster policy habits transfer: tune vmiCPUAllocationRatio and memory overcommit for the demo, and use MTV when RHV→OpenShift migration is in scope.',
      openstack:
        'Closer to Nova CPU/RAM allocation ratios than to flavor extras — Advanced density settings feed capacity. MTV can source OpenStack in many engagements.',
      other:
        'HyperConverged installs OpenShift Virtualization; Advanced density ratios drive how many VMs fit in capacity math. Enable MTV only when a supported source platform is in scope.',
    },
  },
  observability: {
    overview:
      'OpenShift Observability covers monitoring, logging, and alerting. User Workload Monitoring is optional but useful for app teams exposing custom metrics. Plan Alertmanager routing at minimum; consider Cluster Logging (Loki) and Network Observability for virt POCs per the architecture guide.',
    primaryDocsPath: DOC_PATHS.virtArchitectureGuide,
    fromIncumbent: {
      vmware:
        'Think vCenter / Aria Operations-style visibility for the new platform — OpenShift User Workload Monitoring covers VM and app metrics on-cluster.',
      hyperv:
        'Similar intent to Windows Admin Center / SCOM coverage — start with User Workload Monitoring, add logging when the POC must prove day-2 ops.',
      nutanix:
        'Prism monitoring habits map to OpenShift metrics/alerting — confirm what the customer expects to see for VM health during the POC.',
      rhv:
        'RHV Manager metrics/events → OpenShift monitoring stack; keep User Workload Monitoring on for virt demos.',
      openstack:
        'Ceilometer/Telemetry-style goals — on OpenShift, User Workload Monitoring is the default path for VM/app metrics.',
      other:
        'Leave User Workload Monitoring on for virt POCs; turn on Advanced logging/alerting when ops proof is part of success criteria.',
    },
  },
  'security-lifecycle': {
    overview:
      'Optional day-2 lifecycle planning: OpenShift upgrades, errata/patch cadence, and whether VMs must stay up while nodes drain. When live VM workload is required during patching, node drain depends on live migration + RWX and enough capacity for N−1. Enable Advanced only when upgrade/errata validation is part of POC success.',
    primaryDocsPath: DOC_PATHS.clusterUpgrades,
    fromIncumbent: {
      vmware:
        'Closer to vSphere Update Manager / lifecycle manager windows than to guest patching — OpenShift updates drain nodes; keep VMs up with live migration when the fleet cannot go down.',
      hyperv:
        'Like Cluster-Aware Updating: nodes reboot while workloads move — map that to OpenShift drain + virt live migration when “no VM downtime” is required.',
      nutanix:
        'Prism one-click upgrade mental model still needs a maintenance window agreement — document channel, cadence, and VM uptime constraints for the POC.',
      rhv:
        'Host upgrade + VM live migration habits transfer: prove OpenShift update drain does not strand VMs when live-migration is in scope.',
      openstack:
        'Undercloud/overcloud update windows are the analogue — agree staging channel and whether compute reboot can disrupt guests.',
      other:
        'Turn on upgrade/errata scope only when day-2 patch proof is a CSF; otherwise leave this Advanced section unused.',
    },
  },
  capacity: {
    overview:
      'Capacity is computed from topology, node hardware, and Virtualization density defaults. Full capacity is the whole schedulable pool; HA capacity is N−1 (lose one schedulable node). Effective VM vCPU and guest memory apply platform reserve and overcommit ratios — treat them as planning estimates, not guarantees.',
    primaryDocsPath: DOC_PATHS.virtRequirements,
    fromIncumbent: {
      vmware:
        'Similar to a vSphere cluster resource view: total vs what remains if one host fails (admission / HA slot thinking). Overcommit ratios change how many VMs fit, not the raw hardware inventory.',
      hyperv:
        'Similar to Failover Cluster sizing: plan for one host down, then apply CPU/memory oversubscription assumptions for guest density.',
      nutanix:
        'HCI capacity talks often mix storage and compute — here the numbers are compute/virt planning estimates; storage usable TiB is decided on the Storage step.',
      rhv:
        'Like sizing an RHV cluster for N−1 Host failure, then applying overcommit — OpenShift HA capacity is the schedulable pool minus one node.',
      openstack:
        'Closer to Nova capacity / allocation ratio planning than to quota UI — full vs HA (N−1) plus density ratios drive the estimate.',
      other:
        'Read full vs HA (N−1) first, then effective vCPU/memory after platform reserve and overcommit — use it for POC scoping, not as a hard guarantee.',
    },
  },
  review: {
    overview:
      'Review analyzer warnings and sound decisions before site readiness. Conflicts here (for example live migration without RWX) should be fixed in earlier steps.',
    fromIncumbent: {
      vmware:
        'Catch “vMotion without shared datastore” class mistakes early — live migration without RWX is the usual red flag.',
      hyperv:
        'Same class of issue as live migration without CSV/shared storage — fix storage/topology warnings before prerequisites.',
      nutanix:
        'Confirm HCI assumptions survived translation — shared RWX for migration, enough disks/nodes for ODF if selected.',
      rhv:
        'Use this like a RHV design review: migration, storage domains, and Host counts must agree before you hand over a site checklist.',
      openstack:
        'Check that migration and volume assumptions still hold after OpenShift topology/storage choices — fix conflicts before install day.',
      other:
        'Clear analyzer conflicts (especially live migration vs storage) before you treat the plan as ready for site readiness.',
    },
  },
  prerequisites: {
    overview:
      'A site checklist derived from this plan — IPs, DNS, BMC, firewall, storage, and credentials. Mandatory items should be done before install day; Recommended items improve day-2 outcomes.',
    fromIncumbent: {
      vmware:
        'More like a bare-metal / network readiness checklist than a vCenter deploy worksheet — DNS, API VIP/LB, BMC, and pull secret dominate.',
      hyperv:
        'Host networking, DNS, and shared storage prerequisites matter the way they do before standing up a Failover Cluster — plus OpenShift-specific VIP/LB items.',
      nutanix:
        'Include anything Prism usually assumed (networks, disks, credentials) plus OpenShift DNS/API and storage network items from this plan.',
      rhv:
        'RHV Host network and storage-domain prep maps here — complete Mandatory items before install day.',
      openstack:
        'Undercloud-style pre-flight (IPs, DNS, credentials) still applies; treat Mandatory checklist rows as blockers for Assisted/UPI day.',
      other:
        'Work Mandatory items first (DNS, IPs, BMC, firewall, storage access); Recommended rows improve day-2 but should not block a lab POC without cause.',
    },
  },
  'config-export': {
    overview:
      'Applyable YAML generated from answers (install-config where relevant, networking, storage, identity, HyperConverged). Replace secrets and site values before oc apply.',
    fromIncumbent: {
      vmware:
        'These manifests are the OpenShift-side config — not vSphere tags/folders. Replace pull secrets and site IPs before apply; use MTV separately for VM migration.',
      hyperv:
        'Export is cluster configuration, not Hyper-V host config. Sanitize secrets, then apply; guest migration tooling is a separate track.',
      nutanix:
        'Think “desired state for OpenShift,” not Prism policies — review HyperConverged and storage YAML against the AHV habits you intentionally kept or dropped.',
      rhv:
        'Closer to engine/Host config exports than to VM templates — validate identity and HyperConverged settings before oc apply.',
      openstack:
        'Not Heat templates — OpenShift YAML for install/day-2. Replace placeholders; MTV handles OpenStack→virt when in scope.',
      other:
        'Download or copy area-by-area YAML (or the ZIP). Replace secrets and site-specific values before applying to a real cluster.',
    },
  },
  'quick-start': {
    overview:
      'Follow the bouncing ball: expand each phase accordion in order. Every phase has numbered steps and lettered substeps (console URLs, oc apply actions, validation checks). Jump buttons on the right open Pre-requisites, Configuration export, Diagrams, or LLD when that work starts.',
    fromIncumbent: {
      vmware:
        'Treat this like a vSphere migration runbook: hardware and networking first, then storage and install, then virt day-2. Jump to YAML when cluster config is ready.',
      hyperv:
        'Same sequence as a Failover Cluster rollout plan — site readiness, install, virt, validation — with links into the export and diagram steps.',
      nutanix:
        'HCI audiences can scan phases for compute+storage alignment before opening ODF/LVMS YAML on Configuration export.',
      rhv:
        'RHV teams often want a single ordered checklist — use Quick Start, then LLD and MTV notes on later phases.',
      openstack:
        'Maps Neutron/Keystone prep to networking and identity phases; open Diagrams when you need topology visuals.',
      other:
        'Work phases top to bottom; use jump buttons instead of hunting through collapsed sections.',
    },
  },
  lld: {
    overview:
      'Customer-facing light LLD: Markdown from plan answers plus optional architecture diagram in print-to-PDF. For deck visuals use the Diagrams gallery, not this page.',
    fromIncumbent: {
      vmware:
        'Use the LLD to explain OpenShift Virtualization next to the customer’s vSphere mental model — call out vMotion→live migration and datastore→RWX explicitly.',
      hyperv:
        'Package the LLD for stakeholders used to Failover Cluster language — keep migration and shared storage wording consistent with Quick Start.',
      nutanix:
        'HCI audiences often want one written design — LLD plus Storage answers usually carry that conversation.',
      rhv:
        'Good handoff doc for teams already on RHV alongside MTV migration notes.',
      openstack:
        'Useful when comparing Nova/Neutron/Cinder roles to OpenShift Virtualization networking and storage choices.',
      other:
        'Download Markdown or print PDF for the customer; regenerate after plan changes.',
    },
  },
  'ai-prompts': {
    overview:
      'Optional Red Hat SA tools — not required for cluster bring-up. Technical review, POC presentation, and high-level design (Google Doc) prompts summarize plan decisions for paste into an LLM.',
    fromIncumbent: {
      vmware:
        'POC presentation prompt emphasizes vMotion→live migration and datastore→RWX when pitching to vSphere admins.',
      hyperv:
        'Presentation prompt frames Failover Cluster and virtual-switch analogies for sponsorship decks.',
      nutanix:
        'Technical review prompt helps compare HCI density habits to virt density settings in the plan.',
      rhv:
        'Use presentation prompt when RHV→OpenShift migration is in scope; technical tab for architecture review.',
      openstack:
        'Technical prompt compares Nova/Neutron/Cinder habits to OpenShift networking and storage choices.',
      other:
        'Regenerate after plan edits before pasting into an LLM; attach branding guides for deck or Google Doc output.',
    },
  },
  diagrams: {
    overview:
      'Gallery of Mermaid diagrams derived from the current plan: architecture, networking, storage, identity, install flow, and conditional micro-segmentation, upgrade/errata, MTV, and backup diagrams. Copy or download .mmd for decks; Diagrams omits out-of-scope topics.',
    fromIncumbent: {
      vmware:
        'Use these visuals on deep-dive slides — especially networking and micro-seg when comparing to vSphere / NSX-T mental models.',
      hyperv:
        'Architecture and lifecycle diagrams help Failover Cluster audiences see drain/live-migration during patch windows.',
      nutanix:
        'Storage and architecture diagrams usually carry the HCI conversation; add micro-seg when east-west isolation is a CSF.',
      rhv:
        'Install and MTV path diagrams help RHV→OpenShift migration narratives stay concrete.',
      openstack:
        'Networking and identity diagrams map cleanly when comparing Neutron/Keystone habits to OpenShift.',
      other:
        'Render only the diagrams that match in-scope plan facts; skip empty or deferred topics.',
    },
  },
};

/** Field-level Guide detail for high-friction answers. Falls back to FieldDef.tooltip. */
export const FIELD_GUIDES: Partial<Record<keyof PlanAnswers, FieldGuide>> = {
  pocGoals: {
    detail:
      'List 3–5 Critical Success Factors — the outcomes that mean the POC succeeded. Put the outcome in Factor and how you will measure it in Metric (for example 5 VMs migrated, live migration proven in under 10 minutes, restore tested within RPO). More than five usually means the engagement is too broad.',
    tags: ['critical'],
  },
  topologyMode: {
    detail:
      'Pick the cluster shape that matches the POC. Compare the options below — each applies easiest storage and network defaults you can override in Advanced. Extra fields appear when a choice unlocks them (for example worker count on standard topology).',
    tags: ['critical'],
  },
  platform: {
    detail:
      'Install target for this planner release. Bare metal is the supported OpenShift Virtualization POC path; other platforms are stubs.',
    tags: ['critical'],
  },
  cpuModelId: {
    detail: `Search and select the host CPU so sockets × cores feed capacity. OpenShift control plane ≥ ${M.controlPlane.cores} physical cores, SNO ≥ ${M.sno.cores}. This planner recommends ≥ ${M.virtWorker.cores} on virt workers and ≥ ${M.odfNode.cores} when ODF runs on the same nodes.`,
  },
  socketsPerNode: {
    detail: `Physical CPU sockets per identical node SKU. Total physical cores = sockets × cores per socket. OpenShift control plane ≥ ${M.controlPlane.cores}, SNO ≥ ${M.sno.cores}. This planner recommends ≥ ${M.virtWorker.cores} on virt workers and ≥ ${M.odfNode.cores} on ODF nodes.`,
  },
  ramPerNodeGiB: {
    detail: `Memory per node when SNO or compact uses one SKU. OpenShift minimum for SNO is ${M.sno.ramGiB} GiB; for OpenShift Virtualization POCs this planner recommends ≥ ${M.sno.virtRamGiB} GiB. Compact nodes that also run ODF should target the ODF recommended node size of ≥ ${M.odfNode.ramGiB} GiB.`,
  },
  ramPerControlPlaneGiB: {
    detail: `Dedicated control-plane RAM. Planning minimum is ${M.controlPlane.ramGiB} GiB per control plane node. Guests usually run on workers — keep masters at the platform floor unless you intentionally schedule workloads there.`,
  },
  ramPerWorkerGiB: {
    detail: `Worker RAM must cover OpenShift, virtualization overhead, and guest VMs. This planner recommends ≥ ${M.virtWorker.ramGiB} GiB for virt workers; if ODF is co-located, use the ODF recommended node size of ≥ ${M.odfNode.ramGiB} GiB.`,
  },
  localDiskPerNodeGiB: {
    detail: `OS / boot disk size per node. OpenShift installer minimum is ≥ ${M.osDiskGiB} GiB; the Virtualization architecture guide recommends ≥250 GiB flash for virt nodes. Extra capacity for container images helps; VM disks and ODF usually use additionalDisks or shared storage — not this boot volume alone.`,
  },
  workerCount: {
    detail:
      'Workers are where VMs usually run in a standard or HCP topology. Live migration needs at least two schedulable workers; three or more is safer for POCs that demo HA. On HCP these workers are the entire cluster footprint.',
    fromVMware: 'Analogous to the number of ESXi hosts in a compute cluster.',
    fromHyperV: 'Analogous to Hyper-V hosts in a Failover Cluster.',
  },
  controlPlaneCount: {
    detail:
      'In compact mode these nodes are both control plane and schedulable for VMs. Keep at least three for etcd/API HA.',
  },
  liveMigrationRequired: {
    detail:
      'When enabled, the planner assumes shared RWX storage and multiple schedulable nodes. Not supported on ARM64 or SNO. Turning this off relaxes storage networking for SNO-style or non-HA demos.',
    fromVMware: 'Same decision as “do we need vMotion for this POC?”',
    fromHyperV: 'Same decision as “do we need Hyper-V live migration for this POC?”',
    tags: ['critical'],
  },
  networkMicroSegmentationInScope: {
    detail:
      'Enable when the POC must prove east-west isolation (tenants, namespaces, or deny-by-default between VM projects). Enforcement is OVN NetworkPolicy, AdminNetworkPolicy (ANP), and/or Multus network isolation — not a full NSX-T DFW feature-parity project.',
    fromVMware:
      'Stakeholders often compare this to NSX-T Distributed Firewall. Frame the POC as OVN policy proof, not 1:1 NSX rule migration.',
    fromHyperV: 'Closer to Hyper-V port ACLs / SDN micro-seg goals than to guest firewall alone.',
  },
  microSegmentationApproach: {
    detail:
      'NetworkPolicy is namespace-scoped and common for app tiers. AdminNetworkPolicy (ANP) adds cluster-scoped guardrails. Multus multi-network isolation separates tenants onto distinct L2/L3 attachments — usually needs Multus planned on Networking.',
  },
  upgradeValidationInScope: {
    detail:
      'Include a controlled OpenShift update (channel / z-stream or minor) as a POC outcome. Node drain during upgrades interacts with live migration when VMs must stay up.',
    fromVMware: 'Similar sponsorship ask to proving vSphere lifecycle / VUM-style host updates without stranding VMs.',
  },
  errataManagementInScope: {
    detail:
      'Prove monthly-style patch / RHSA application and vulnerability management cadence during the POC. Capture maintenance windows and reboot tolerance in notes.',
  },
  liveVmWorkloadDuringPatching: {
    detail:
      '“Required” means the VM fleet stays available while nodes drain/reboot — needs live migration, RWX storage, and N−1 capacity. Prefer live migration docs alongside cluster update guidance.',
  },
  expectedVmCount: {
    detail:
      'A rough guest count for density conversations. It does not create a quota; Cluster capacity still comes from hardware and density ratios.',
  },
  machineNetworkCidr: {
    detail:
      'The IPv4 CIDR that covers every bare-metal node address on the cluster network — and, when you use keepalived-style VIPs, the API and Ingress floating addresses too. Think “host management / provisioning LAN.” It must not overlap the pod (cluster) or service CIDRs. Size it for all node IPs plus VIPs and growth; overlapping with corporate RFC1918 ranges is a common install-day failure.',
    fromVMware: 'Closest to the host management / VMKernel / provisioning network CIDR — not a VM port-group range.',
    fromHyperV: 'Closest to the Hyper-V host management network CIDR — not a guest virtual-switch subnet.',
  },
  clusterNetworkCidr: {
    detail:
      'The OVN-Kubernetes pod network CIDR (often called the cluster network). Every pod and many platform components get addresses from this range. It is chosen at install time and is painful to change later. Pick a private range that does not overlap the machine network, service network, or important customer LANs. Larger POCs need enough host bits for the expected pod density.',
    fromVMware: 'No direct ESXi equivalent — this is Kubernetes overlay addressing, not a vSphere port group.',
    fromHyperV: 'No Hyper-V virtual-switch equivalent — cluster-internal overlay for containers/pods.',
  },
  serviceNetworkCidr: {
    detail:
      'The ClusterIP service CIDR (default often 172.30.0.0/16). Kubernetes Services get virtual IPs from this range inside the cluster. It must not overlap the machine or pod networks. Leave the default unless that range is already used on the customer LAN or by another cluster they route to.',
    fromVMware: 'No vSphere analogue — ClusterIPs are Kubernetes service virtual addresses.',
    fromHyperV: 'No Hyper-V analogue — internal to the OpenShift service abstraction.',
  },
  vipMechanism: {
    detail:
      'How external clients reach the Kubernetes API (TCP 6443) and the apps / Ingress wildcard (TCP 80/443). This is the “front door,” not the pod overlay. Dedicated API & Ingress VIPs (keepalived-style) float on the machine network and are common with Assisted / Agent installs. An external load balancer uses one frontend IP for both (API :6443 and apps :80/:443) and is common with UPI when the network team already standardizes on F5/Citrix/HAProxy. MetalLB can advertise IPs from the cluster itself. SNO usually skips this choice. Align with Install method before install day.',
    tags: ['critical'],
  },
  multusSecondaryNetworks: {
    detail:
      'Whether VMs need NICs beyond the default pod network. Multus attaches extra interfaces via NetworkAttachmentDefinitions (Linux bridge, OVN secondary/localnet, macvlan, SR-IOV, …). Use this when guests need L2 adjacency to physical VLANs, dedicated storage/backup NICs, or SR-IOV performance. Decide here, then inventory those NICs under Node Hardware. Day-2 operators (NMState, SR-IOV) often accompany this choice.',
    fromVMware: 'Like attaching VMs to additional port groups / VLANs beyond the management network.',
    fromHyperV: 'Like additional Hyper-V virtual switches / VLANs for guest traffic.',
  },
  dedicatedLiveMigrationNetwork: {
    detail:
      'A Multus secondary network reserved for live-migration traffic so large memory copies do not saturate the machine or tenant networks. Recommended whenever live migration is in scope on multi-node clusters (direct analogue of a dedicated vMotion / Hyper-V live-migration network). Requires the migration network to be present on every node that hosts migratable VMs.',
    fromVMware: 'Direct analogue of a dedicated vMotion network.',
    fromHyperV: 'Direct analogue of a dedicated live-migration network in a Failover Cluster.',
  },
  storageProvider: {
    detail:
      'Default POC path is an external array with a CSI driver verified for OpenShift Virtualization (works with virt). ODF provides shared RWX/Block on cluster disks. Third-party SDS is a separate software-defined platform (vendor stubs in this tool). LVMS is local (node-scoped) — usually incompatible with live migration across nodes. Confirm RWX + Block for virt.',
    tags: ['critical'],
  },
  thirdPartyStorageVendor: {
    detail:
      'Select the SDS vendor once this planner supports vendor-specific defaults. Until then, treat the choice as intent only — confirm RWX, Block, clone, and snapshot support with the vendor CSI docs, and note the SKU in Storage notes.',
    tags: ['critical'],
  },
  rwxAvailable: {
    detail:
      'ReadWriteMany means multiple nodes can mount the same volume — required for live migration of VM disks. Confirm the StorageClass AccessMode includes RWX.',
    fromVMware: 'Like every ESXi host seeing the same shared datastore.',
    fromHyperV: 'Like every host accessing the same CSV / shared volume.',
    tags: ['critical'],
  },
  volumeModePreference: {
    detail:
      'Block volumeMode is preferred for VM disks and live migration performance. Filesystem mode works for some workloads but is a weaker default for virt.',
  },
  storageCapacityTiB: {
    detail:
      'Usable shared capacity for planning (after replication overhead for ODF). Feeds the Cluster capacity table — not a hard quota.',
  },
  storageNetworkBond: {
    detail:
      'Pick the bond that carries storage traffic. Options come from Networking NIC rows with the Storage role and a bond group name. The NIC map updates with this bond plus the storage CIDR and VLAN.',
  },
  storageNetworkVlan: {
    detail: 'VLAN ID on the selected storage bond (for example 100). Keep this as digits when possible so NMState stubs can use bond.vlan.',
  },
  liveMigrationNetworkBond: {
    detail:
      'Pick the bond for live-migration traffic from Networking NIC rows marked Live migration. The NIC map shows this bond with the LM CIDR and VLAN.',
  },
  liveMigrationNetworkVlan: {
    detail: 'VLAN ID on the selected live-migration bond. Prefer digits so exports can emit bond.vlan interfaces.',
  },
  rhcosDiskMinGiB: {
    detail:
      'Minimum size for the RHCOS boot volume on virt nodes. Architecture guidance is ≥250 GiB flash; keep this separate from ODF/data disks.',
  },
  rhcosDiskModel: {
    detail:
      'Controller or drive SKU that hosts RHCOS (BOSS, M.2, enterprise NVMe). Useful for BOM and day-0 install checks.',
  },
  rhcosDiskMediaType: {
    detail: 'Physical media for the OS volume. Prefer NVMe or enterprise SSD on virt nodes.',
  },
  rhcosDiskRaidStyle: {
    detail:
      'How the OS volume is presented — single disk, hardware RAID1/BOSS mirror, RAID10, software RAID, or JBOD. Distinct from data-disk HBA mode under Node Hardware.',
  },
  rhcosDiskIoProfile: {
    detail:
      'Expected read/write mix for the OS disk (images, logs, journal). On control-plane nodes etcd lives on this boot volume and needs low write/fsync latency — avoid read-intensive / QLC media for masters; prefer mixed or write-intensive enterprise NVMe/SSD.',
  },
  rhcosDiskReadMBps: {
    detail: 'Optional vendor sequential-read rating in MB/s for the RHCOS boot device. Leave 0 if unknown.',
  },
  rhcosDiskWriteMBps: {
    detail: 'Optional vendor sequential-write rating in MB/s for the RHCOS boot device. Leave 0 if unknown.',
  },

  vmiCpuAllocationRatio: {
    detail:
      'HyperConverged vmiCPUAllocationRatio: each VM vCPU requests 1/ratio of a physical CPU thread (product default 10). Higher values pack more VMs and increase CPU contention. Does not apply to dedicated-CPU VMs.',
    fromVMware: 'Similar idea to allowing more vCPUs than physical cores on ESXi (CPU overcommit).',
    fromHyperV: 'Similar idea to CPU oversubscription on Hyper-V hosts.',
  },
  memoryOvercommitPercentage: {
    detail:
      'HyperConverged memoryOvercommitPercentage: 100 means no overcommit. Values above 100 increase guest RAM density and need node swap. OpenShift 5 applies the node config through virt-platform-autopilot (wasp-agent is removed). Use carefully on POCs.',
    fromVMware: 'Related to memory overcommit / TPS / ballooning goals — raising density without adding DIMMs.',
    fromHyperV: 'Related to Dynamic Memory / overcommit — guest sees more RAM than is strictly reserved.',
  },
  platformReservedPercent: {
    detail:
      'Planning-only headroom removed from schedulable CPU/RAM before density math (platform pods, ODF, monitoring). Not written to HyperConverged — adjust for your sizing assumptions.',
  },
  defaultVmNetworkModel: {
    detail:
      'Pod network is simplest for connectivity demos. Multus or bridge when VMs need L2 or dedicated interfaces planned under Networking.',
    fromVMware: 'Pod network ≈ a simple port group; Multus/bridge ≈ additional port groups.',
    fromHyperV: 'Pod network ≈ default switch; Multus/bridge ≈ additional virtual switches.',
  },
  mtvMigrationInScope: {
    detail:
      'Migration Toolkit for Virtualization (MTV) moves VMs from supported sources into OpenShift Virtualization. Enable when cold/warm migration is a POC goal. OpenShift 5 uses MTV 5.0 (channel release-v5.0); OpenShift 4.20–4.22 stay on MTV 2.9.',
    fromVMware: 'Primary path for vSphere → OpenShift Virtualization migrations.',
    fromHyperV:
      'MTV sources are VMware vSphere, RHV, OpenStack, OVA created by vSphere, and remote OpenShift Virtualization clusters — Hyper-V often needs export/OVA or partner tooling; call that out in notes.',
  },
  capacityNotes: {
    detail:
      'Free-text assumptions for the LLD (dedicated virt workers, customer headroom rules). Density ratios themselves are set under OpenShift Virtualization → Advanced.',
  },
  incumbentPlatform: {
    detail:
      'Who you are migrating from or competing with. Selects the Guide “Coming from…” tip on each step and biases field-level VMware/Hyper-V translations plus MTV context.',
  },
  identityProvider: {
    detail:
      'How users prove who they are when logging into the OpenShift console and API. Compare the options below. Lab POCs often start with HTPasswd; customer-facing or production-like demos should use the customer’s enterprise IdP (OIDC or LDAP/AD when available).',
    tags: ['critical'],
  },
  kubeadminPlan: {
    detail:
      'kubeadmin is a temporary, full cluster-admin account created at install time. Its password is emitted once in the install logs/kubeconfig and is not tied to your IdP. Use it for initial bootstrap only — see the options below for lab vs production-like POCs.',
    tags: ['critical'],
  },
  installMethod: {
    detail:
      'How you will bootstrap OpenShift on bare metal. Compare the options below. Assisted Installer is the usual connected POC path (discovery ISO + console.redhat.com). Agent-based is the offline cousin (same agent flow without SaaS). UPI and IPI are advanced: you own more of DHCP/PXE/LB/BMC automation. Pair this with Networking — keepalived-style API/Ingress VIPs are common with Assisted/Agent; external load balancers are common with UPI. Turn on Advanced for pull-secret ownership, boot method (Redfish/PXE), bare-metal IPI provisioning mode, and disconnected/proxy flags.',
    tags: ['critical'],
  },
  rendezvousIp: {
    detail:
      'For Agent-based Installer: IP of the bootstrap / assisted-service node on the machine network. Required unless at least one host row already has an IPv4 that the installer can use as rendezvous.',
  },
  agentHosts: {
    detail:
      'Per-host rows exported to agent-config.yaml: hostname, master/worker role, boot NIC MAC, optional interface name, static IPv4, and root device hint. Prefill from topology so role counts match control plane + workers, then fill MACs before generating the agent ISO.',
    tags: ['critical'],
  },
  baseboardModel: {
    detail:
      'Server or motherboard SKU for the homogeneous node set. Onboard LOMs are inventory rows with placement = baseboard; add-in NICs are PCIe.',
  },
  nodeNics: {
    detail:
      'Identical NIC classes on every node: count × speed × vendor (e.g. 2×10GbE Intel baseboard, 4×25GbE Mellanox add-in). Assign roles so machine/OVN, storage, live migration, OVS/VM, Multus, SR-IOV, and passthrough map clearly. Bond group names feed NMState stubs and the NIC→construct diagram. Mark a class Unused / spare to leave it out of any bond. SR-IOV PF vs hostdev passthrough are different kinds — do not conflate them.',
    tags: ['critical'],
  },
  firmwareVerified: {
    detail:
      'Check when BIOS, BMC, and NIC firmware are validated for the planned OpenShift minor and virt operators. Prerequisites auto-pass the firmware-verified item when this is on.',
  },
  disconnectedInstall: {
    detail:
      'When the cluster cannot pull from registry.redhat.io / quay.io, plan an oc-mirror v2 ImageSet and a reachable Docker/OCI mirror registry before install day. Agent-based install is the usual air-gapped cousin of Assisted. Export imageset-config.yaml, mirror, then apply oc-mirror’s generated cluster-resources (IDMS/ITMS/CatalogSource) after the cluster exists — do not hand-author those objects.',
    tags: ['critical'],
  },
  mirrorRegistry: {
    detail:
      'Hostname:port of the registry that will store mirrored release and operator images. Quay, Harbor, JFrog Artifactory, or any Docker/OCI-compatible registry works. Create a local (or virtual) Docker repo, give oc-mirror a robot/service user, and put the hostname here — path layout under the host follows what oc-mirror writes.',
  },
  mirrorWorkflow: {
    detail:
      'mirror-to-disk is true air gap: mirror on a connected host to disk/USB, then load into the air-gapped registry. mirror-to-mirror suits a bastion that can reach both the internet and the customer registry.',
  },
  ipiProvisioningMode: {
    detail:
      'Bare-metal IPI can use a dedicated provisioning network or disable it when hosts boot via Redfish virtual media. Disabled is common in PoC labs that already have working BMC virtual media.',
  },
  vmNamespaceStrategy: {
    detail:
      'How VM workloads are isolated into OpenShift projects (namespaces). Shared is simplest for a single-team POC; per-team or per-owner supports multi-tenant demos and cleaner RBAC.',
  },
};

/** Per-option Guide copy for select/radio fields (helps users choose). */
export const OPTION_GUIDES: Partial<
  Record<keyof PlanAnswers, Record<string, FieldGuide>>
> = {
  topologyMode: {
    sno: {
      detail:
        'One node runs control plane and workloads. Best for labs, edge, or a minimal demo. No multi-node HA and no live migration between hosts. Storage defaults toward local (LVMS).',
      fromVMware: 'Like a single ESXi host — fine for a POC box, not a cluster.',
      fromHyperV: 'Like a standalone Hyper-V host without Failover Clustering.',
    },
    standard: {
      detail:
        'Three dedicated control-plane nodes plus separate workers. The usual OpenShift Virtualization POC shape: workers run VMs; masters stay protected. Live migration and shared storage (ODF/CSI) are assumed. Choosing this unlocks worker count.',
      fromVMware: 'Like a small management cluster plus a compute cluster of ESXi hosts.',
      fromHyperV: 'Like dedicated management roles plus Hyper-V compute hosts in a cluster.',
    },
    compact: {
      detail:
        'Schedulable control-plane nodes (no dedicated workers). Good when you want HA with fewer machines. Nodes run both platform and VM workloads — size RAM/CPU carefully. Choosing this unlocks compact node count.',
      fromVMware: 'Like hyper-converged hosts that run both management and VMs.',
      fromHyperV: 'Like every cluster node hosting both system services and VMs.',
    },
    hcp: {
      detail:
        'Hosted Control Plane is not configurable in this planner yet. When enabled: control plane runs as pods on a management cluster (HyperShift / ACM); workers are the OpenShift Virtualization footprint. Prefer standard (3 masters + workers) or compact (≥3) for HA POCs today.',
      fromVMware: 'Like a compute-only ESXi cluster with vCenter running elsewhere.',
      fromHyperV: 'Like Hyper-V compute hosts with SCVMM / management plane hosted separately.',
    },
    'two-node': {
      detail:
        'Two-node topologies are not configurable in this planner yet. Prefer standard (3 masters + workers) or compact (≥3) for HA POCs today.',
    },
  },
  storageProvider: {
    'verified-csi': {
      detail:
        'Use an existing external array, SAN, or NAS with a CSI driver verified for OpenShift Virtualization. This is the usual POC path when the customer already has shared storage. Confirm RWX + Block, clone, and snapshot support; see works with virt (red.ht/workswithvirt). Not the same as third-party SDS software — that option is for platforms like Portworx or vendor SDS with planning stubs in this tool.',
      fromVMware: 'Like presenting a shared FC/iSCSI/NFS datastore to every ESXi host.',
      fromHyperV: 'Like a shared SAN or Continuously Available SMB share for every host.',
    },
    odf: {
      detail:
        'OpenShift Data Foundation on cluster disks — common for shared RWX/Block and live migration when you do not use an existing array. Needs enough disks/nodes and usually a storage network.',
      fromVMware: 'Closest to a vSAN-style hyper-converged datastore.',
      fromHyperV: 'Closest to Storage Spaces Direct–style shared storage.',
    },
    'external-csi': {
      detail:
        'Third-party software-defined storage platform (Pure, NetApp, Dell, Portworx, …) with vendor-specific planning still limited in this tool. Choosing this unlocks a vendor list. Prefer “External storage with verified CSI driver” when you only need a certified array CSI path — not a full SDS product plan.',
      fromVMware: 'Like a vendor SDS / array stack behind shared datastores.',
      fromHyperV: 'Like a vendor SDS or SAN product behind shared volumes.',
    },
    lvm: {
      detail:
        'LVM Storage is node-local. Fine for SNO or demos without live migration across nodes — not a substitute for shared RWX on multi-node virt POCs.',
      fromVMware: 'Like local datastores only — no shared datastore for vMotion.',
      fromHyperV: 'Like local disks only — no CSV/shared volume for live migration.',
    },
    other: {
      detail: 'Capture the approach in notes and confirm RWX + Block before install day.',
    },
  },
  thirdPartyStorageVendor: {
    tbd: {
      detail:
        'Vendor not chosen yet. Keep third-party SDS selected and document the intended platform in Storage notes until vendor options are enabled in this tool.',
    },
    pure: {
      detail: 'Pure Storage CSI (FlashArray / FlashBlade). Coming soon to this tool.',
    },
    netapp: {
      detail: 'NetApp Trident / ONTAP CSI. Coming soon to this tool.',
    },
    dell: {
      detail: 'Dell PowerFlex, PowerStore, or PowerMax CSI. Coming soon to this tool.',
    },
    portworx: {
      detail: 'Portworx Enterprise CSI. Coming soon to this tool.',
    },
    'ibm-fusion-hci': {
      detail:
        'IBM Fusion HCI appliance path — compute, networking, and storage as a package. VM disks typically use Fusion Data Foundation (Ceph CSI / RWX Block) or Fusion Global Data Platform on the HCI; OpenShift Virtualization has known storage profiles for Fusion HCI. Confirm RWX Block for live migration. Vendor-specific YAML in this tool is limited — capture SKU and storage services in Storage notes and consult works with virt / IBM Fusion docs. Coming soon to this tool.',
    },
    'ibm-fusion-sds': {
      detail:
        'IBM Fusion Software-Defined Storage on customer or cluster hardware (not the HCI appliance). Provides RWX Block suitable for OpenShift Virtualization live migration, with HA replication via the Fusion SDS CSI stack. Confirm install path, CSI package, and clone/snapshot capabilities before virt day-2. Planning-only in this tool — note the SKU in Storage notes. Coming soon to this tool.',
    },
    ibm: {
      detail:
        'Non-Fusion IBM CSI (FlashSystem and other IBM Storage arrays). Confirm the driver is on the works-with-virt list and that RWX/Block/clone/snapshot match the Storage step. Coming soon to this tool.',
    },
    hitachi: {
      detail: 'Hitachi Vantara CSI. Coming soon to this tool.',
    },
    other: {
      detail: 'Another SDS / CSI vendor — capture the name and capabilities in Storage notes. Coming soon to this tool.',
    },
  },
  installMethod: {
    assisted: {
      detail:
        'Recommended for most on-prem virt POCs with outbound connectivity (or a proxy) to console.redhat.com. You boot a discovery ISO (often via Redfish virtual media), register hosts in Assisted, set roles, and let the service generate Ignition and drive install. DNS for api / apps must resolve; API and Ingress are usually VIP-based (keepalived-style) on the machine network unless you deliberately front them with an external LB. Lowest friction for demos when BMC and networking are ready.',
      fromVMware:
        'Closest to a guided host-bring-up wizard — not nested ESXi under vSphere. Think “register hardware, assign roles, install OS/cluster” rather than deploying a VCSA appliance.',
      fromHyperV:
        'More like imaging Hyper-V hosts into a cluster with a guided tool than cloning VMs from SCVMM templates — BMC/ISO boot and VIPs matter.',
    },
    agent: {
      detail:
        'Preferred air-gapped / disconnected on-prem path: export install-config.yaml + agent-config.yaml from this wizard, mirror the release (and OLM catalogs) with oc-mirror, then run openshift-install agent create image on a host that can reach only the local mirror. Fill rendezvous IP and host MAC inventory so agents register without SaaS Assisted. Same VIP vs external-LB decisions as Assisted; pull secret must include mirror-registry credentials when disconnected.',
      fromVMware:
        'Like doing the same bare-metal bring-up without phoning home to a vendor cloud — mirrors and local artifacts replace the connected Assisted console.',
      fromHyperV:
        'Same host discovery idea as Assisted, but everything stays inside the customer network — align with their proxy/offline standards.',
    },
    upi: {
      detail:
        'User-provisioned infrastructure: you (or automation you own) PXE/boot nodes, supply Ignition, and usually front the Kubernetes API (and often apps) with a customer or appliance load balancer. Maximum control for custom DHCP, firewalls, and LB standards — also maximum install-day risk. Pair with Networking → external LB when that is the customer pattern; document machine network, DNS, and bootstrap host carefully. Common when the network team refuses VIPs or already standardizes on F5/Citrix/etc. Advanced in this planner because prerequisites and export differ from Assisted.',
      fromVMware:
        'Closer to a fully manual ESXi/kickstart-style bare-metal build than to a click-through installer — you own bootstrapping and often the LB tier.',
      fromHyperV:
        'Like standing up hosts with your own imaging/PXE pipeline and an external VIP/LB — OpenShift still needs correct DNS to the API endpoint you publish.',
    },
    ipi: {
      detail:
        'Installer-provisioned infrastructure: openshift-install drives more of provisioning (often via BMC/Redfish on bare metal) from an install-config. Powerful when BMC credentials, machine network, and platform stanzas are solid; brittle in POCs if firmware, DNS, or networking are still moving. On bare metal, confirm the IPI path matches the customer’s OCP minor and lab constraints — many virt POCs still choose Assisted for speed. Advanced here because VIP/LB, disconnect, and BMC prerequisites must be explicit before install day.',
      fromVMware:
        'Analogous to letting an installer talk to hardware APIs to create hosts — not the same as deploying OpenShift as VMs on vSphere IPI.',
      fromHyperV:
        'Think automated bare-metal provisioning via BMC, not Hyper-V guest deployment — credentials and out-of-band network must work first.',
    },
  },
  vipMechanism: {
    'external-lb': {
      detail:
        'A customer or appliance load balancer fronts the cluster on a single frontend IP: TCP 6443 (Kubernetes API) and TCP 80/443 (*.apps). Common with UPI when host-owned VIPs are not allowed. DNS for api.<cluster>.<domain> and *.apps.<cluster>.<domain> both point at that IP. Health checks and backend pools (control plane for 6443, routers for 80/443) are a network-team prerequisite.',
      fromVMware: 'Closer to a hardware/software LB in front of management endpoints than to a simple host VIP.',
      fromHyperV: 'Like publishing cluster endpoints through an existing ADC / LB tier instead of host-owned floating IPs.',
    },
    keepalived: {
      detail:
        'Dedicated API and Ingress VIP addresses on the machine network (keepalived / VRRP-style). Typical for Assisted and Agent-based bare-metal installs. Both VIPs must be free IPs inside the machine CIDR and distinct from each other. DNS must resolve api… to the API VIP and *.apps… to the Ingress VIP.',
      fromVMware: 'Similar spirit to a management VIP, but for OpenShift API and Ingress separately.',
      fromHyperV: 'Floating IPs on the host management network for API and apps — not guest-side networking.',
    },
    metallb: {
      detail:
        'MetalLB runs in-cluster to advertise service LoadBalancer IPs (L2 or BGP). Plan address pools with the network team and confirm it fits the install method. Less common as the sole API front door for day-0 Assisted installs than VIPs or an external LB — use when the POC explicitly wants on-cluster LB.',
    },
    tbd: {
      detail:
        'Decide before install day. VIP vs external LB changes DNS, firewall, and Assisted/UPI prerequisites — leaving this open blocks a trustworthy site checklist.',
    },
  },
  incumbentPlatform: {
    none: {
      detail: 'Greenfield — no migration factory assumed. Guide still offers VMware and Hyper-V translations as optional context.',
    },
    vmware: {
      detail: 'vSphere / ESXi background — Guide emphasizes vMotion, datastores, and port-group analogies; MTV from VMware is the common migration path.',
    },
    hyperv: {
      detail:
        'Hyper-V / SCVMM background — Guide emphasizes Failover Cluster and virtual-switch analogies. MTV 2.9 does not list Hyper-V as a source; plan export/OVA or partner tooling if migrating guests.',
    },
    nutanix: {
      detail: 'Nutanix AHV context — treat storage/network analogies as hyper-converged; confirm migration tooling separately.',
    },
    rhv: {
      detail: 'RHV / oVirt — MTV can source RHV; OpenShift Virtualization is the destination platform.',
    },
    openstack: {
      detail: 'OpenStack — MTV can source OpenStack workloads in many engagements.',
    },
    other: {
      detail: 'Document the source platform in engagement notes; Guide shows both VMware and Hyper-V translations where useful.',
    },
  },
  identityProvider: {
    htpasswd: {
      detail:
        'Local file-based users and passwords managed on the cluster (lab IdP). Fastest for a short internal POC. Not suitable as the long-term production IdP — passwords live in an OAuth secret, there is no central IAM lifecycle, and MFA/SSO are limited.',
      fromVMware: 'Closer to local ESXi / vCenter SSO users than to corporate Active Directory.',
      fromHyperV: 'Closer to local Hyper-V admin accounts than to domain-joined SCVMM identities.',
    },
    oidc: {
      detail:
        'OpenID Connect against the customer’s IdP (Keycloak, Azure AD / Entra ID, Okta, Red Hat SSO, etc.). Best default for customer-facing POCs: SSO, groups claims for RBAC, and alignment with how they already manage people. Choosing this unlocks issuer URL and admin/group fields.',
      fromVMware: 'Similar to federating vCenter to an enterprise identity provider.',
      fromHyperV: 'Similar to using Active Directory / Entra ID for admin access instead of local accounts.',
    },
    ldap: {
      detail:
        'LDAP or Active Directory bind for console and API login. Use the IdP endpoint field for an ldaps:// URL (host, base DN, search attribute), put the bind DN in Client ID / bind DN notes (never the bind password), and set the groups attribute (often memberOf) under Advanced. For directory-backed OpenShift Groups, choose LDAP group sync — the export includes bind/CA stubs plus an LDAPSyncConfig planning stub for oc adm groups sync.',
      fromVMware: 'Like vCenter linked to Active Directory / LDAP.',
      fromHyperV: 'Like domain authentication for Hyper-V / SCVMM admins.',
    },
    github: {
      detail:
        'GitHub OAuth for developer-centric labs (org or team membership). Coming soon in this planner — fine for open-source style demos, rarely the customer’s production IdP.',
    },
    gitlab: {
      detail:
        'GitLab OAuth for teams already living in GitLab. Coming soon in this planner.',
    },
    google: {
      detail:
        'Google / Workspace OAuth hosted domain login. Coming soon in this planner — useful when the customer’s workforce identity is Google.',
    },
    'none-yet': {
      detail:
        'IdP not chosen yet. The cluster will lean on kubeadmin until you configure one — acceptable only as a temporary planning state, not a handoff plan.',
    },
  },
  kubeadminPlan: {
    'keep-for-poc': {
      detail:
        'Leave kubeadmin enabled for the life of a short lab POC. Convenient for Red Hatters and early troubleshooting, but anyone with the kubeadmin password has full cluster-admin. Document who holds the password and rotate or retire it when the lab ends.',
    },
    'remove-after-idp': {
      detail:
        'Recommended for production-like and customer-facing POCs. After the IdP works and at least one real cluster-admin (user or group) can log in and administer the cluster, delete the kubeadmin secret. That removes a shared, non-IdP superuser that bypasses SSO, MFA, and joiner/mover/leaver processes. Keep a documented break-glass path (IdP break-glass group or offline recovery) before you remove it.',
    },
    tbd: {
      detail:
        'Decide before customer handoff. Defaulting to “keep forever” leaves a permanent backdoor account; defaulting to remove without verifying IdP admins can lock you out.',
    },
  },
  vmNamespaceStrategy: {
    shared: {
      detail: 'One or a few shared projects for all POC VMs — simplest RBAC and networking for a single team.',
    },
    'per-team': {
      detail: 'Isolate teams into separate projects — clearer ownership and quotas for multi-team demos.',
    },
    'per-owner': {
      detail: 'One project per VM owner — strongest isolation; more projects to create and bind roles to.',
    },
    tbd: {
      detail: 'Decide once you know how many teams will create VMs during the POC.',
    },
  },
};

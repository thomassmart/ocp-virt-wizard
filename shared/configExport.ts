import type { AgentHost, Plan, PlanAnswers } from './planSchema.ts';
import { applyNetworkDerivations } from './answerDerivations.ts';
import { nodeCounts } from './capacity.ts';
import { isExternalCsiStyleStorage } from './storageProvider.ts';
import {
  htpasswdPermissionMeta,
  usersInGroup,
  type HtpasswdGroup,
  type HtpasswdUser,
} from './htpasswdAccess.ts';
import { DEFAULT_OCP_VERSION, ocpVersionAtLeast } from './ocpVersion.ts';
import {
  operatorOperandManifests,
  operatorSubscriptionManifests,
  operatorsForConfigExport,
  POC_OPERATORS,
} from './operators.ts';

export type ConfigExportApplyMode = 'apply' | 'merge' | 'client';

export interface ConfigExportArea {
  id: string;
  title: string;
  /** Suggested download filename (no path). */
  filename: string;
  /** File body (YAML manifests, oc patch commands, or a helper script). */
  content: string;
  /** Apply readiness for UI badges. */
  readiness: ConfigExportReadiness;
  /**
   * `merge` = oc patch into existing resources;
   * `client` = tool input (e.g. oc-mirror) — downloadable, not oc apply;
   * default is oc apply -f YAML.
   */
  applyMode?: ConfigExportApplyMode;
}

export type ConfigExportReadiness = 'ready' | 'stub' | 'not-exported';

export function inferConfigExportReadiness(content: string, id: string): ConfigExportReadiness {
  if (id === 'install-checklist' || id === 'imageset-config' || id === 'agent-config') return 'stub';
  if (content.includes('REPLACE_WITH') || content.includes('<REPLACE')) return 'stub';
  return 'ready';
}

/** True when the area is Kubernetes YAML (not a helper script, merge CLI, or client tool input). */
export function isYamlConfigArea(area: ConfigExportArea): boolean {
  return (area.applyMode ?? 'apply') === 'apply' && /\.ya?ml$/i.test(area.filename);
}

/** True when the area exports oc patch commands that merge into existing resources. */
export function isMergeConfigArea(area: ConfigExportArea): boolean {
  return area.applyMode === 'merge';
}

/** True when the area is client-tool input (oc-mirror ImageSet), not cluster apply YAML. */
export function isClientConfigArea(area: ConfigExportArea): boolean {
  return area.applyMode === 'client';
}

/** OpenShift minor like "5.0" / "4.22" from a plan version string. */
export function ocpMinorVersion(version: string): string {
  return /^\d+\.\d+/.exec(version.trim())?.[0] || DEFAULT_OCP_VERSION;
}

function docs(...docsYaml: string[]): string {
  return docsYaml.filter((d) => d.trim().length > 0).join('\n---\n') + '\n';
}

function splitList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function principalKind(name: string): 'User' | 'Group' {
  return name.includes('@') ? 'User' : 'Group';
}

/**
 * Split cluster DNS domain into install-config metadata.name + baseDomain.
 * e.g. virt.poc.example.com → { name: 'virt', baseDomain: 'poc.example.com' }
 */
export function splitClusterDnsDomain(
  clusterDnsDomain: string,
  planName: string,
): { name: string; baseDomain: string } {
  const domain = clusterDnsDomain.trim().replace(/\.$/, '');
  if (domain) {
    const parts = domain.split('.').filter(Boolean);
    if (parts.length >= 2) {
      return { name: parts[0]!, baseDomain: parts.slice(1).join('.') };
    }
    return { name: slugClusterName(planName), baseDomain: domain };
  }
  return { name: slugClusterName(planName), baseDomain: 'example.com' };
}

function slugClusterName(planName: string): string {
  const slug = planName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 54);
  return slug || 'ocp';
}

function yamlQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function installArchitecture(cpuArch: PlanAnswers['cpuArch']): 'amd64' | 'arm64' | 's390x' {
  if (cpuArch === 'arm64') return 'arm64';
  if (cpuArch === 's390x') return 's390x';
  return 'amd64';
}

function firstVlanId(raw: string): number | undefined {
  const m = raw.match(/\b(\d{1,4})\b/);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n >= 1 && n <= 4094 ? n : undefined;
}

function jsonEscape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function vmNamespaces(a: PlanAnswers): string[] {
  if (a.vmNamespaceStrategy === 'tbd') return [];
  const named = splitList(a.vmNamespaceNames);
  return named.length ? named : ['vms'];
}

function primaryNamespace(a: PlanAnswers): string {
  return (
    splitList(a.nadTargetNamespaces)[0] ||
    vmNamespaces(a)[0] ||
    'vms'
  );
}

function kubeletPoolLabel(a: PlanAnswers): string {
  if (
    a.topologyMode === 'sno' ||
    a.topologyMode === 'compact' ||
    a.topologyMode === 'two-node'
  ) {
    return 'pools.operator.machineconfiguration.openshift.io/master';
  }
  return 'pools.operator.machineconfiguration.openshift.io/worker';
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function ipamConfigJson(a: PlanAnswers, rangeCidr?: string): string {
  switch (a.secondaryNetworkIpam) {
    case 'dhcp':
      return '{ "type": "dhcp" }';
    case 'whereabouts': {
      const range = (rangeCidr ?? '').trim() || 'REPLACE_WITH_IPAM_CIDR';
      return `{ "type": "whereabouts", "range": "${jsonEscape(range)}" }`;
    }
    default:
      return '{}';
  }
}

function answersForExport(plan: Plan): PlanAnswers {
  return applyNetworkDerivations(plan.answers);
}

function appendProxyAndMirrorInstallConfig(lines: string[], a: PlanAnswers): void {
  if (a.httpProxy.trim() || a.httpsProxy.trim() || a.noProxy.trim()) {
    lines.push('proxy:');
    if (a.httpProxy.trim()) {
      lines.push(`  httpProxy: ${yamlQuote(a.httpProxy.trim())}`);
    }
    if (a.httpsProxy.trim()) {
      lines.push(`  httpsProxy: ${yamlQuote(a.httpsProxy.trim())}`);
    }
    if (a.noProxy.trim()) {
      lines.push(`  noProxy: ${yamlQuote(a.noProxy.trim())}`);
    }
  }

  if (a.disconnectedInstall && a.mirrorRegistry.trim()) {
    const mirror = a.mirrorRegistry.trim().replace(/\/+$/, '');
    lines.push(
      '# Release digest mirrors for ignition only — verify against oc-mirror working-dir/cluster-resources IDMS before create ignition-configs / create cluster.',
      'imageDigestSources:',
      '- mirrors:',
      `  - ${mirror}/openshift-release-dev/ocp-release`,
      '  source: quay.io/openshift-release-dev/ocp-release',
      '- mirrors:',
      `  - ${mirror}/openshift-release-dev/ocp-v4.0-art-dev`,
      '  source: quay.io/openshift-release-dev/ocp-v4.0-art-dev',
    );
  }

  if (a.disconnectedInstall && a.mirrorRegistryPrivateCA) {
    lines.push(
      'additionalTrustBundlePolicy: Always',
      'additionalTrustBundle: |',
      '  REPLACE_WITH_MIRROR_REGISTRY_CA',
    );
  }
}

function bareMetalIpiPlatformYaml(a: PlanAnswers): string[] {
  const counts = nodeCounts(a);
  const apiVip = a.apiVip.trim() || 'REPLACE_WITH_API_VIP';
  const ingressVip =
    a.topologyMode === 'sno'
      ? apiVip
      : a.ingressVip.trim() || 'REPLACE_WITH_INGRESS_VIP';
  const lines: string[] = [
    'platform:',
    '  baremetal:',
    '    apiVIPs:',
    `    - ${apiVip}`,
    '    ingressVIPs:',
    `    - ${ingressVip}`,
  ];

  if (a.ipiProvisioningMode === 'disabled') {
    lines.push('    provisioningNetwork: Disabled');
  } else {
    const cidr = a.provisioningNetworkCidr.trim() || '172.22.0.0/24';
    lines.push(`    provisioningNetworkCIDR: ${cidr}`);
  }

  lines.push('    hosts:');
  const masters =
    a.topologyMode === 'sno' ? 1 : a.topologyMode === 'hcp' ? 0 : counts.controlPlaneNodes;
  const workers =
    a.topologyMode === 'sno' || a.topologyMode === 'compact' ? 0 : counts.workerNodes;

  for (let i = 0; i < masters; i++) {
    lines.push(
      `    - name: openshift-master-${i}`,
      '      role: master',
      '      bmc:',
      `        address: redfish://REPLACE_WITH_BMC_ADDRESS_MASTER_${i}/redfish/v1/Systems/1`,
      '        username: REPLACE_WITH_BMC_USERNAME',
      '        password: REPLACE_WITH_BMC_PASSWORD',
      `      bootMACAddress: REPLACE_WITH_BOOT_MAC_MASTER_${i}`,
      '      rootDeviceHints:',
      '        deviceName: /dev/sda',
    );
  }
  for (let i = 0; i < workers; i++) {
    lines.push(
      `    - name: openshift-worker-${i}`,
      '      role: worker',
      '      bmc:',
      `        address: redfish://REPLACE_WITH_BMC_ADDRESS_WORKER_${i}/redfish/v1/Systems/1`,
      '        username: REPLACE_WITH_BMC_USERNAME',
      '        password: REPLACE_WITH_BMC_PASSWORD',
      `      bootMACAddress: REPLACE_WITH_BOOT_MAC_WORKER_${i}`,
      '      rootDeviceHints:',
      '        deviceName: /dev/sda',
    );
  }

  return lines;
}

/**
 * Bare-metal VIP stanza for Agent-based Installer (no BMC hosts — those live in agent-config).
 */
function agentBareMetalVipPlatformYaml(a: PlanAnswers): string[] {
  const apiVip = a.apiVip.trim() || 'REPLACE_WITH_API_VIP';
  const ingressVip =
    a.topologyMode === 'sno' ? apiVip : a.ingressVip.trim() || 'REPLACE_WITH_INGRESS_VIP';
  return [
    'platform:',
    '  baremetal:',
    '    apiVIPs:',
    `    - ${apiVip}`,
    '    ingressVIPs:',
    `    - ${ingressVip}`,
  ];
}

/**
 * Bare-metal UPI (`platform: none`), IPI (`platform.baremetal`), or Agent-based install-config.yaml.
 * Secrets are placeholders — replace before running openshift-install.
 */
export function installConfigYaml(plan: Plan): string | null {
  const a = plan.answers;
  const isUpi = a.installMethod === 'upi' && a.platform === 'baremetal';
  const isIpi = a.installMethod === 'ipi' && a.platform === 'baremetal';
  const isAgent = a.installMethod === 'agent' && a.platform === 'baremetal';
  if (!isUpi && !isIpi && !isAgent) {
    return null;
  }

  const counts = nodeCounts(a);
  const { name, baseDomain } = splitClusterDnsDomain(a.clusterDnsDomain, plan.name);
  const arch = installArchitecture(a.cpuArch);
  const workerReplicas =
    a.topologyMode === 'sno' || a.topologyMode === 'compact' ? 0 : counts.workerNodes;
  const masterReplicas =
    a.topologyMode === 'sno' ? 1 : a.topologyMode === 'hcp' ? 0 : counts.controlPlaneNodes;

  const lines: string[] = [];
  if (isAgent) {
    lines.push(
      '# Agent-based Installer install-config.yaml — pair with agent-config.yaml; do not oc apply.',
    );
    if (a.disconnectedInstall) {
      lines.push(
        '# Disconnected: verify imageDigestSources against oc-mirror working-dir/cluster-resources.',
        '# Pull secret must include mirror-registry credentials (not only console.redhat.com).',
      );
    }
  }

  lines.push(
    'apiVersion: v1',
    `baseDomain: ${baseDomain}`,
    'compute:',
    `- architecture: ${arch}`,
    '  hyperthreading: Enabled',
    '  name: worker',
    `  replicas: ${workerReplicas}`,
    'controlPlane:',
    `  architecture: ${arch}`,
    '  hyperthreading: Enabled',
    '  name: master',
    `  replicas: ${masterReplicas}`,
    'metadata:',
    `  name: ${name}`,
    'networking:',
    '  clusterNetwork:',
    `  - cidr: ${a.clusterNetworkCidr}`,
    `    hostPrefix: ${a.hostPrefix}`,
    '  machineNetwork:',
    `  - cidr: ${a.machineNetworkCidr}`,
    '  networkType: OVNKubernetes',
    '  serviceNetwork:',
    `  - ${a.serviceNetworkCidr}`,
  );

  if (isIpi) {
    lines.push(...bareMetalIpiPlatformYaml(a));
  } else if (
    isAgent &&
    a.topologyMode !== 'sno' &&
    a.vipMechanism !== 'external-lb'
  ) {
    lines.push(...agentBareMetalVipPlatformYaml(a));
  } else {
    lines.push('platform:', '  none: {}');
  }

  lines.push(
    'fips: false',
    `pullSecret: ${yamlQuote('<REPLACE_WITH_PULL_SECRET_JSON>')}`,
    `sshKey: ${yamlQuote('<REPLACE_WITH_SSH_PUBLIC_KEY>')}`,
  );

  if (a.ntpSource.trim()) {
    lines.push(
      isIpi
        ? `# NTP: ${a.ntpSource.trim()} — configure on hosts or via chrony MachineConfig after install.`
        : isAgent
          ? `# NTP: set additionalNTPSources in agent-config.yaml or configure chrony — planned: ${a.ntpSource.trim()}`
          : `# Configure NTP on hosts (platform none has no additionalNTPSources): ${a.ntpSource.trim()}`,
    );
  }
  if (a.mtu !== 1500) {
    lines.push(
      `# Planned cluster MTU ${a.mtu} — set on host NICs / NMState before install (must match switch).`,
    );
  }

  appendProxyAndMirrorInstallConfig(lines, a);

  return lines.join('\n') + '\n';
}

function normalizeMacAddress(mac: string): string {
  const cleaned = mac.trim().toLowerCase().replace(/-/g, ':');
  return cleaned;
}

function stubAgentHosts(a: PlanAnswers): AgentHost[] {
  const counts = nodeCounts(a);
  const hosts: AgentHost[] = [];
  for (let i = 0; i < counts.controlPlaneNodes; i++) {
    hosts.push({
      id: `stub-master-${i}`,
      hostname: `openshift-master-${i}`,
      role: 'master',
      macAddress: '',
      interfaceName: '',
      ipv4Address: '',
      rootDeviceHint: '',
    });
  }
  for (let i = 0; i < counts.workerNodes; i++) {
    hosts.push({
      id: `stub-worker-${i}`,
      hostname: `openshift-worker-${i}`,
      role: 'worker',
      macAddress: '',
      interfaceName: '',
      ipv4Address: '',
      rootDeviceHint: '',
    });
  }
  return hosts;
}

/**
 * Agent-based Installer agent-config.yaml (hosts + rendezvous IP).
 * Client-tool input for openshift-install agent create image — not oc apply.
 */
export function agentConfigYaml(plan: Plan): string | null {
  const a = plan.answers;
  if (a.installMethod !== 'agent' || a.platform !== 'baremetal') {
    return null;
  }

  const { name } = splitClusterDnsDomain(a.clusterDnsDomain, plan.name);
  const inventory = a.agentHosts ?? [];
  const hosts = inventory.length > 0 ? inventory : stubAgentHosts(a);
  const fromInventory = inventory.length > 0;

  const rendezvous =
    a.rendezvousIp.trim() ||
    hosts.map((h) => h.ipv4Address.trim()).find(Boolean) ||
    'REPLACE_WITH_RENDEZVOUS_IP';

  const lines: string[] = [
    '# Agent-based Installer agent-config.yaml — pair with install-config.yaml; do not oc apply.',
    '# After mirrors are set in install-config, openshift-install agent create image does not need outbound quay.io.',
  ];
  if (!fromInventory) {
    lines.push(
      '# Host list stubbed from topology — fill MAC / interface / IPv4 in the wizard or edit below.',
    );
  }
  if (a.ntpSource.trim()) {
    lines.push(`# Planned NTP: ${a.ntpSource.trim()} — optionally add additionalNTPSources.`);
  }

  lines.push(
    'apiVersion: v1beta1',
    'kind: AgentConfig',
    'metadata:',
    `  name: ${name}`,
    `rendezvousIP: ${rendezvous}`,
    'hosts:',
  );

  hosts.forEach((host, index) => {
    const hostname = host.hostname.trim() || `openshift-node-${index}`;
    const mac =
      normalizeMacAddress(host.macAddress) || `REPLACE_WITH_MAC_${host.role.toUpperCase()}_${index}`;
    const iface = host.interfaceName.trim() || 'REPLACE_WITH_INTERFACE_NAME';
    lines.push(
      `  - hostname: ${hostname}`,
      `    role: ${host.role}`,
      '    interfaces:',
      `    - name: ${iface}`,
      `      macAddress: ${mac}`,
    );
    if (host.rootDeviceHint.trim()) {
      lines.push('    rootDeviceHints:', `      deviceName: ${host.rootDeviceHint.trim()}`);
    }
    if (host.ipv4Address.trim()) {
      lines.push(
        '    # Optional static addressing — expand to full nmstate networkConfig as needed:',
        `    # networkConfig: interfaces[0].ipv4.address = ${host.ipv4Address.trim()}`,
      );
    }
  });

  return lines.join('\n') + '\n';
}

/**
 * oc-mirror v2 ImageSetConfiguration for disconnected installs.
 * Client-tool input — apply working-dir/cluster-resources after mirror + install, not this file.
 */
export function imageSetConfigurationYaml(a: PlanAnswers): string | null {
  if (!a.disconnectedInstall) return null;

  const minor = ocpMinorVersion(a.ocpVersion);
  const registry = a.mirrorRegistry.trim() || 'registry.example.com:5000';
  const selected = new Set(a.selectedOperators ?? []);
  const packages = POC_OPERATORS.filter((op) => selected.has(op.id)).map((op) => op.packageName);

  const lines: string[] = [
    '# oc-mirror v2 ImageSetConfiguration — do not oc apply this file.',
    `# Target mirror: ${registry}`,
    `# Workflow: ${a.mirrorWorkflow}`,
    '# After mirroring, apply <workspace>/working-dir/cluster-resources (IDMS / ITMS / CatalogSource) unchanged.',
    '# Add virt boot sources under mirror.additionalImages if the site needs quay.io/containerdisks (or equivalents).',
    'apiVersion: mirror.openshift.io/v2alpha1',
    'kind: ImageSetConfiguration',
    'mirror:',
    '  platform:',
    '    channels:',
    '    - name: stable-' + minor,
    '      # Optionally pin minVersion / maxVersion to a z-stream.',
    '    architectures:',
    '    - amd64',
    '    graph: false',
  ];

  if (a.olmCatalogMirrored) {
    lines.push(
      '  operators:',
      '  - catalog: registry.redhat.io/redhat/redhat-operator-index:v' + minor,
      '    packages:',
    );
    if (packages.length === 0) {
      lines.push('    - name: kubevirt-hyperconverged');
    } else {
      for (const pkg of packages) {
        lines.push(`    - name: ${pkg}`);
      }
    }
  } else {
    lines.push(
      '  # OLM catalogs not marked mirrored — enable olmCatalogMirrored and re-export to include operators.',
    );
  }

  return lines.join('\n') + '\n';
}

/**
 * Bash helper for bare-metal UPI: download openshift-install + oc, generate an SSH key,
 * inject it into install-config.yaml, then create ignition configs.
 */
export function upiBootstrapScript(plan: Plan): string | null {
  const a = plan.answers;
  if (a.installMethod !== 'upi' || a.platform !== 'baremetal') {
    return null;
  }

  const rawVersion = (a.ocpVersion || DEFAULT_OCP_VERSION).trim();
  const channel = /^\d+\.\d+$/.test(rawVersion)
    ? `stable-${rawVersion}`
    : rawVersion.startsWith('stable-') || rawVersion.startsWith('latest-')
      ? rawVersion
      : `stable-${rawVersion}`;

  return `#!/usr/bin/env bash
# Generated by OpenShift Virt POC Wizard for plan: ${plan.name.replace(/'/g, "'\\''")}
# Bare-metal UPI bootstrap: tools → SSH key + pull secret → patch install-config.yaml → ignition configs
set -euo pipefail

OCP_CHANNEL="${channel}"
INSTALL_DIR="\${INSTALL_DIR:-.}"
CONFIG="\${INSTALL_DIR}/install-config.yaml"
SSH_KEY_PATH="\${SSH_KEY_PATH:-\${INSTALL_DIR}/ssh/id_ed25519}"
BIN_DIR="\${BIN_DIR:-\${INSTALL_DIR}/bin}"
${
  ocpVersionAtLeast(rawVersion, '5.0')
    ? '# OpenShift 5 client binaries are published under the openshift-v4 mirror tree.\n'
    : ''
}MIRROR_BASE="https://mirror.openshift.com/pub/openshift-v4/clients/ocp/\${OCP_CHANNEL}"
SSH_PLACEHOLDER='<REPLACE_WITH_SSH_PUBLIC_KEY>'
PULL_PLACEHOLDER='<REPLACE_WITH_PULL_SECRET_JSON>'
PULL_SECRET_FILE="\${PULL_SECRET_FILE:-\${INSTALL_DIR}/pull-secret.json}"

pause_exit() {
  echo ""
  echo "ERROR: \$1" >&2
  echo ""
  if [[ -t 0 ]]; then
    read -r -p "Press Enter to exit..."
  fi
  exit 1
}

if [[ ! -f "\$CONFIG" ]]; then
  pause_exit "Missing \$CONFIG — download install-config.yaml from Configuration export into this directory (or set INSTALL_DIR), then re-run."
fi

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "\$ARCH" in
  x86_64|amd64) ARCH_SUFFIX="amd64" ;;
  aarch64|arm64) ARCH_SUFFIX="arm64" ;;
  *) pause_exit "Unsupported architecture: \$ARCH" ;;
esac

case "\$OS" in
  linux)
    if [[ "\$ARCH_SUFFIX" == "arm64" ]]; then
      INSTALL_TGZ="openshift-install-linux-arm64.tar.gz"
      CLIENT_TGZ="openshift-client-linux-arm64.tar.gz"
    else
      INSTALL_TGZ="openshift-install-linux.tar.gz"
      CLIENT_TGZ="openshift-client-linux.tar.gz"
    fi
    ;;
  darwin)
    if [[ "\$ARCH_SUFFIX" == "arm64" ]]; then
      INSTALL_TGZ="openshift-install-mac-arm64.tar.gz"
      CLIENT_TGZ="openshift-client-mac-arm64.tar.gz"
    else
      INSTALL_TGZ="openshift-install-mac.tar.gz"
      CLIENT_TGZ="openshift-client-mac.tar.gz"
    fi
    ;;
  *)
    pause_exit "Unsupported OS: \$OS (use Linux or macOS)"
    ;;
esac

mkdir -p "\$BIN_DIR" "\$(dirname "\$SSH_KEY_PATH")"

need_cmd() {
  command -v "\$1" >/dev/null 2>&1 || pause_exit "Required command not found: \$1"
}

need_cmd curl
need_cmd tar
need_cmd ssh-keygen

download_extract() {
  local tgz="\$1"
  local url="\${MIRROR_BASE}/\${tgz}"
  echo "Downloading \${url} ..."
  curl -fL --retry 3 -o "\${BIN_DIR}/\${tgz}" "\$url"
  tar -xzf "\${BIN_DIR}/\${tgz}" -C "\$BIN_DIR"
  rm -f "\${BIN_DIR}/\${tgz}"
}

if [[ ! -x "\${BIN_DIR}/openshift-install" ]]; then
  download_extract "\$INSTALL_TGZ"
fi
if [[ ! -x "\${BIN_DIR}/oc" ]]; then
  download_extract "\$CLIENT_TGZ"
fi
chmod +x "\${BIN_DIR}/openshift-install" "\${BIN_DIR}/oc" 2>/dev/null || true
export PATH="\${BIN_DIR}:\${PATH}"

echo "openshift-install: \$(openshift-install version | head -n1)"
echo "oc: \$(oc version --client 2>/dev/null | head -n1 || true)"

if [[ ! -f "\$SSH_KEY_PATH" ]]; then
  echo "Generating SSH key at \$SSH_KEY_PATH ..."
  ssh-keygen -t ed25519 -N '' -f "\$SSH_KEY_PATH" -C "ocp-upi-\$(hostname -s 2>/dev/null || echo host)"
else
  echo "Using existing SSH key at \$SSH_KEY_PATH"
fi
PUB_KEY="\$(cat "\${SSH_KEY_PATH}.pub")"

if ! command -v python3 >/dev/null 2>&1; then
  pause_exit "python3 is required to patch install-config.yaml"
fi

python3 - "\$CONFIG" "\$SSH_PLACEHOLDER" "\$PUB_KEY" <<'PY'
import pathlib, sys
path = pathlib.Path(sys.argv[1])
placeholder = sys.argv[2]
pub = sys.argv[3]
text = path.read_text()
if placeholder not in text:
    if "sshKey:" not in text:
        raise SystemExit(f"Could not find sshKey / {placeholder} in {path}")
    print(f"SSH placeholder not found in {path}; leaving sshKey unchanged")
else:
    esc = pub.replace("'", "''")
    text = text.replace(placeholder, esc)
    path.write_text(text)
    print(f"Injected SSH public key into {path}")
PY

if grep -q "\$PULL_PLACEHOLDER" "\$CONFIG"; then
  if [[ ! -f "\$PULL_SECRET_FILE" ]]; then
    pause_exit "Missing pull secret file at \$PULL_SECRET_FILE — save your pull secret JSON from https://console.redhat.com/openshift/downloads as pull-secret.json next to install-config.yaml (or set PULL_SECRET_FILE), then re-run."
  fi
  python3 - "\$CONFIG" "\$PULL_PLACEHOLDER" "\$PULL_SECRET_FILE" <<'PY'
import json, pathlib, sys
path = pathlib.Path(sys.argv[1])
placeholder = sys.argv[2]
secret_path = pathlib.Path(sys.argv[3])
raw = secret_path.read_text().strip()
try:
    # Normalize to compact JSON (install-config expects a single-line JSON string)
    secret = json.dumps(json.loads(raw), separators=(",", ":"))
except json.JSONDecodeError as e:
    raise SystemExit(f"Invalid JSON in {secret_path}: {e}") from e
text = path.read_text()
if placeholder not in text:
    raise SystemExit(f"Could not find {placeholder} in {path}")
esc = secret.replace("'", "''")
path.write_text(text.replace(placeholder, esc))
print(f"Injected pull secret from {secret_path} into {path}")
PY
else
  echo "Pull secret already present in \$CONFIG (no placeholder) — skipping file inject"
fi

# openshift-install consumes install-config.yaml; keep a backup
BACKUP="\${INSTALL_DIR}/install-config.yaml.backup.\$(date +%Y%m%d%H%M%S)"
cp -f "\$CONFIG" "\$BACKUP"
echo "Backed up install-config.yaml → \$BACKUP"

echo "Creating ignition configs (UPI / platform none) in \$INSTALL_DIR ..."
openshift-install create ignition-configs --dir="\$INSTALL_DIR"

echo ""
echo "Done. Next steps for bare-metal UPI:"
echo "  1. Serve or copy ignition files from \$INSTALL_DIR (bootstrap.ign, master.ign, worker.ign)"
echo "  2. Boot bootstrap, then control-plane, then workers with those Ignition configs"
echo "  3. Monitor: openshift-install wait-for bootstrap-complete --dir=\$INSTALL_DIR"
echo "  4. Then: openshift-install wait-for install-complete --dir=\$INSTALL_DIR"
echo "  5. kubeconfig: export KUBECONFIG=\$INSTALL_DIR/auth/kubeconfig"
echo ""
`;
}

function virtUserClusterRole(role: PlanAnswers['virtUserRole']): string {
  switch (role) {
    case 'kubevirt-edit':
      return 'kubevirt.io:edit';
    case 'edit':
      return 'edit';
    case 'view':
      return 'view';
  }
}

function virtAdminClusterRole(role: PlanAnswers['virtAdminRole']): string {
  switch (role) {
    case 'kubevirt-admin':
      return 'kubevirt.io:admin';
    case 'namespace-admin':
      return 'admin';
    case 'cluster-admin':
      return 'cluster-admin';
  }
}

function yamlList(items: string[], indent: string): string {
  if (items.length === 0) return `${indent}[]`;
  return items.map((item) => `${indent}- ${item}`).join('\n');
}

function htpasswdIdentityYaml(
  namespaces: string[],
  groups: HtpasswdGroup[],
  users: HtpasswdUser[],
): string[] {
  const parts: string[] = [];
  const bindNamespaces = namespaces.length ? namespaces : [];

  for (const group of groups) {
    const name = group.name.trim();
    if (!name) continue;
    const members = usersInGroup(users, group.id);
    parts.push(`apiVersion: user.openshift.io/v1
kind: Group
metadata:
  name: ${name}
users:
${yamlList(members, '  ')}`);

    const meta = htpasswdPermissionMeta(group.permission);
    const safe = name.replace(/[^a-zA-Z0-9.-]+/g, '-').toLowerCase();
    if (meta.clusterScoped) {
      parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: ${safe}-${meta.role.replace(/[^a-zA-Z0-9]+/g, '-')}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: ${meta.role}
subjects:
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: ${name}`);
    } else {
      for (const ns of bindNamespaces) {
        parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: ${safe}
  namespace: ${ns}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: ${meta.role}
subjects:
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: ${name}`);
      }
    }
  }

  const userLines = users
    .filter((u) => u.username.trim())
    .map((u) => {
      const user = u.username.trim();
      const pass = u.password || 'ChangeMe!';
      return `    # htpasswd -nbB ${user} '${pass.replace(/'/g, `'\\''`)}'`;
    });

  parts.push(`apiVersion: v1
kind: Secret
metadata:
  name: htpass-secret
  namespace: openshift-config
type: Opaque
stringData:
  htpasswd: |
    # Generate entries (do not commit real hashes to git):
${userLines.length ? userLines.join('\n') + '\n' : '    # htpasswd -nbB <user> <password>\n'}    REPLACE_WITH_HTPASSWD_FILE`);

  return parts;
}

function secondaryNetworkNames(a: PlanAnswers): string[] {
  const names = splitList(a.nadNamesPlanned);
  if (names.length > 0) return names;
  return Array.from({ length: Math.max(1, a.secondaryNetworkCount) }, (_, i) =>
    i === 0 ? 'vm-secondary' : `vm-secondary-${i + 1}`,
  );
}

function cniConfigForNad(
  name: string,
  ns: string,
  a: PlanAnswers,
  opts?: { vlan?: number; ipamRange?: string; bridge?: string },
): string {
  const vlan = opts?.vlan ?? firstVlanId(a.secondaryNetworkVlans);
  const ipam = ipamConfigJson(a, opts?.ipamRange);
  const backend = a.nadCniBackend;
  if (backend === 'ovn-k8s-cni-overlay') {
    return `{
      "cniVersion": "0.4.0",
      "name": "${jsonEscape(name)}",
      "type": "ovn-k8s-cni-overlay",
      "topology": "layer2",
      "netAttachDefName": "${jsonEscape(`${ns}/${name}`)}"
    }`;
  }
  if (backend === 'macvlan') {
    const vlanLine = vlan ? `,\n      "vlan": ${vlan}` : '';
    return `{
      "cniVersion": "0.3.1",
      "name": "${jsonEscape(name)}",
      "type": "macvlan",
      "master": "REPLACE_WITH_PARENT_NIC",
      "mode": "bridge"${vlanLine},
      "ipam": ${ipam}
    }`;
  }
  const bridge = opts?.bridge ?? `br-${name}`.replace(/_/g, '-');
  const vlanLine = vlan ? `,\n      "vlan": ${vlan}` : '';
  return `{
      "cniVersion": "0.3.1",
      "name": "${jsonEscape(name)}",
      "type": "bridge",
      "bridge": "${jsonEscape(bridge)}",
      "allowCompatVeth": true${vlanLine},
      "ipam": ${ipam}
    }`;
}

function nadManifest(name: string, ns: string, config: string, extraAnnotations?: string): string {
  const annotations = extraAnnotations
    ? `\n  annotations:\n${extraAnnotations}`
    : '';
  return `apiVersion: k8s.cni.cncf.io/v1
kind: NetworkAttachmentDefinition
metadata:
  name: ${name}
  namespace: ${ns}${annotations}
spec:
  config: |-
    ${config}`;
}

function userDefinedNetworkManifest(name: string, ns: string, a: PlanAnswers): string {
  const vlan = firstVlanId(a.secondaryNetworkVlans);
  const vlanBlock = vlan
    ? `
    joinSubnets: []`
    : '';
  return `apiVersion: k8s.ovn.org/v1
kind: UserDefinedNetwork
metadata:
  name: ${name}
  namespace: ${ns}
spec:
  topology: Layer2
  layer2:
    role: Secondary${vlanBlock}`;
}

function metallbVipRanges(a: PlanAnswers): string[] {
  const vips = [...new Set([a.apiVip, a.ingressVip].map((s) => s.trim()).filter(Boolean))];
  if (vips.length > 0) {
    return vips.map((ip) => (ip.includes('/') ? ip : `${ip}/32`));
  }
  return ['REPLACE_WITH_LB_RANGE'];
}

function sriovVfCount(a: PlanAnswers): number {
  const m = a.sriovVfCountNotes.match(/\b(\d{1,3})\b/);
  if (!m) return 8;
  const n = Number(m[1]);
  return n >= 1 && n <= 256 ? n : 8;
}

function networkingYaml(a: PlanAnswers): string | null {
  const parts: string[] = [];
  const ns = primaryNamespace(a);
  const useUdn =
    a.nadCniBackend === 'ovn-k8s-cni-overlay' && ocpVersionAtLeast(a.ocpVersion, '4.18');

  if (a.multusSecondaryNetworks && a.nadCniBackend !== 'sriov') {
    for (const name of secondaryNetworkNames(a)) {
      if (useUdn) {
        parts.push(userDefinedNetworkManifest(name, ns, a));
      } else {
        parts.push(nadManifest(name, ns, cniConfigForNad(name, ns, a)));
      }
    }
  }

  if (a.sriovRequired) {
    const names = a.multusSecondaryNetworks ? secondaryNetworkNames(a) : ['vm-sriov'];
    const vlan = firstVlanId(a.secondaryNetworkVlans) ?? 0;
    const vfCount = sriovVfCount(a);
    const modelNote = a.sriovNicModel.trim()
      ? `\n  # NIC model from plan: ${a.sriovNicModel.trim()}`
      : '';
    for (const name of names) {
      parts.push(`apiVersion: sriovnetwork.openshift.io/v1
kind: SriovNetwork
metadata:
  name: ${name}
  namespace: openshift-sriov-network-operator
spec:
  resourceName: ${name.replace(/[^a-z0-9]/g, '_')}_net
  networkNamespace: ${ns}
  vlan: ${vlan}
  spoofChk: "off"
  trust: "on"`);
    }
    parts.push(`apiVersion: sriovnetwork.openshift.io/v1
kind: SriovNetworkNodePolicy
metadata:
  name: vm-sriov-policy
  namespace: openshift-sriov-network-operator
spec:
  resourceName: ${names[0]!.replace(/[^a-z0-9]/g, '_')}_net
  nodeSelector:
    feature.node.kubernetes.io/network-sriov.capable: "true"
  numVfs: ${vfCount}
  nicSelector:
    vendor: "REPLACE_WITH_PCI_VENDOR"
    deviceID: "REPLACE_WITH_PCI_DEVICE"${modelNote}
  deviceType: netdevice
  isRdma: false`);
  }

  if (a.dedicatedLiveMigrationNetwork && a.liveMigrationRequired) {
    const lmNs = 'openshift-cnv';
    const lmVlan = firstVlanId(a.liveMigrationNetworkVlan);
    const range = a.liveMigrationNetworkCidr.trim() || '192.168.200.0/24';
    const lmAnswers: PlanAnswers = { ...a, secondaryNetworkIpam: 'whereabouts', nadCniBackend: 'bridge' };
    parts.push(
      nadManifest(
        'live-migration',
        lmNs,
        cniConfigForNad('live-migration', lmNs, lmAnswers, {
          vlan: lmVlan,
          ipamRange: range,
          bridge: 'br-lm',
        }),
      ),
    );
  }

  if (
    a.storageNetworkPlanned &&
    (a.storageProvider === 'odf' || isExternalCsiStyleStorage(a.storageProvider))
  ) {
    const stNs = a.storageProvider === 'odf' ? 'openshift-storage' : ns;
    const stVlan = firstVlanId(a.storageNetworkVlan);
    const stAnswers: PlanAnswers = { ...a, secondaryNetworkIpam: 'whereabouts', nadCniBackend: 'bridge' };
    const range = a.storageNetworkCidr.trim() || '192.168.100.0/24';
    const annotations =
      a.storageProvider === 'odf'
        ? '    k8s.v1.cni.cncf.io/resourceName: openshift.io/odf-pub'
        : undefined;
    parts.push(
      nadManifest(
        'odf-public',
        stNs,
        cniConfigForNad('odf-public', stNs, stAnswers, {
          vlan: stVlan,
          ipamRange: range,
          bridge: 'br-storage',
        }),
        annotations,
      ),
    );
  }

  if (a.vipMechanism === 'metallb') {
    const ranges = metallbVipRanges(a);
    const addr = ranges.map((r) => `    - ${r}`).join('\n');
    parts.push(`# MetalLB address pool for LoadBalancer Services.
# Do not overlap node IPs, API VIP (${a.apiVip || 'unset'}), or Ingress VIP (${a.ingressVip || 'unset'}).
apiVersion: metallb.io/v1beta1
kind: IPAddressPool
metadata:
  name: poc-vips
  namespace: metallb-system
spec:
  addresses:
${addr}
---
apiVersion: metallb.io/v1beta1
kind: L2Advertisement
metadata:
  name: poc-l2
  namespace: metallb-system
spec:
  ipAddressPools:
    - poc-vips`);
  }

  if (a.nmstateDesired) {
    const ifaceLines: string[] = [];
    const mtuLine = a.mtu !== 1500 ? `\n        mtu: ${a.mtu}` : '';
    const inventory = a.nodeNics ?? [];
    const bondable = inventory.filter(
      (n) =>
        n.bondGroup.trim() &&
        n.count >= 1 &&
        !(n.roles.length === 1 && n.roles[0] === 'unused'),
    );
    const bondGroups = [...new Set(bondable.map((n) => n.bondGroup.trim()))];

    if (bondGroups.length > 0 && a.nicBondingPlanned) {
      for (const bondName of bondGroups) {
        const members = bondable.filter((n) => n.bondGroup.trim() === bondName);
        const portsNeeded = Math.max(
          2,
          members.reduce((sum, n) => sum + Math.max(1, n.count), 0),
        );
        const portLines = Array.from(
          { length: Math.min(portsNeeded, 8) },
          (_, i) => `            - REPLACE_WITH_${bondName.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_NIC${i}`,
        ).join('\n');
        ifaceLines.push(`      - name: ${bondName}
        type: bond
        state: up${mtuLine}
        link-aggregation:
          mode: 802.3ad
          options:
            miimon: '100'
            lacp_rate: fast
          port:
${portLines}`);
      }
    } else if (a.nicBondingPlanned) {
      ifaceLines.push(`      - name: bond0
        type: bond
        state: up${mtuLine}
        link-aggregation:
          mode: 802.3ad
          options:
            miimon: '100'
            lacp_rate: fast
          port:
            - REPLACE_WITH_NIC0
            - REPLACE_WITH_NIC1`);
    }

    const bondForRole = (role: string): string => {
      if (role === 'storage' && a.storageNetworkBond.trim()) {
        return a.storageNetworkBond.trim();
      }
      if (role === 'live-migration' && a.liveMigrationNetworkBond.trim()) {
        return a.liveMigrationNetworkBond.trim();
      }
      const hit = inventory.find(
        (n) =>
          n.roles.includes(role as (typeof n.roles)[number]) &&
          n.bondGroup.trim() &&
          !(n.roles.length === 1 && n.roles[0] === 'unused'),
      );
      if (hit) return hit.bondGroup.trim();
      if (a.nicBondingPlanned) return bondGroups[0] || 'bond0';
      return 'REPLACE_WITH_PARENT_NIC';
    };

    const lmVlan = firstVlanId(a.liveMigrationNetworkVlan);
    if (a.dedicatedLiveMigrationNetwork && lmVlan) {
      const parent = bondForRole('live-migration');
      ifaceLines.push(`      - name: ${parent}.${lmVlan}
        type: vlan
        state: up
        vlan:
          base-iface: ${parent}
          id: ${lmVlan}`);
    }
    const stVlan = firstVlanId(a.storageNetworkVlan);
    if (a.storageNetworkPlanned && stVlan) {
      const parent = bondForRole('storage');
      ifaceLines.push(`      - name: ${parent}.${stVlan}
        type: vlan
        state: up
        vlan:
          base-iface: ${parent}
          id: ${stVlan}`);
    }
    if (a.nmstatePolicyNotes.trim()) {
      ifaceLines.push(`      # Plan notes: ${a.nmstatePolicyNotes.trim().replace(/\n/g, ' ')}`);
    }
    if (ifaceLines.length > 0) {
      const nodeSelector =
        a.topologyMode === 'sno' || a.topologyMode === 'compact'
          ? '    node-role.kubernetes.io/master: ""'
          : '    node-role.kubernetes.io/worker: ""';
      parts.push(`apiVersion: nmstate.io/v1
kind: NodeNetworkConfigurationPolicy
metadata:
  name: virt-node-nics
spec:
  nodeSelector:
${nodeSelector}
  desiredState:
    interfaces:
${ifaceLines.join('\n')}`);
    }
  }

  if (a.mtvImportNetworkPlanned && a.mtvMigrationInScope) {
    parts.push(
      nadManifest(
        'mtv-import',
        ns,
        cniConfigForNad('mtv-import', ns, { ...a, nadCniBackend: 'bridge', secondaryNetworkIpam: 'none' }, {
          bridge: 'br-mtv-import',
        }),
      ),
    );
  }

  if (a.networkMicroSegmentationInScope) {
    for (const namespace of vmNamespaces(a).length ? vmNamespaces(a) : [ns]) {
      if (a.microSegmentationApproach === 'admin-network-policy') {
        parts.push(`apiVersion: policy.networking.k8s.io/v1alpha1
kind: AdminNetworkPolicy
metadata:
  name: virt-poc-default-deny
spec:
  priority: 50
  subject:
    namespaces:
      matchLabels:
        kubernetes.io/metadata.name: ${namespace}
  ingress:
    - name: deny-other-namespaces
      action: Deny
      from:
        - namespaces:
            matchLabels: {}`);
      } else {
        parts.push(`apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: ${namespace}
spec:
  podSelector: {}
  policyTypes:
    - Ingress`);
      }
    }
  }

  if (parts.length === 0) return null;
  return docs(...parts);
}

function lvmDiskComments(a: PlanAnswers): string {
  const disks = a.additionalDisks.filter((d) => d.purpose === 'lvms' || d.purpose === 'scratch');
  if (disks.length === 0) {
    return '        # Omit deviceSelector so LVMS claims unused disks. Pin WWNs here for production.';
  }
  return disks
    .map(
      (d) =>
        `        # Planned ${d.mediaType} ${d.sizeGiB}GiB (${d.purpose ?? 'disk'}) — replace with /dev/disk/by-id/…`,
    )
    .join('\n');
}

function storageYaml(a: PlanAnswers): string | null {
  if (a.storageProvider === 'lvm') {
    const vg = 'vg1';
    const scName = a.defaultStorageClassName.trim() || `lvms-${vg}`;
    const snapshot =
      a.vmSnapshotsInScope || a.csiSnapshotClassPlanned || a.volumeSnapshotClassName.trim();
    const parts: string[] = [
      `# LVMS: thin pool is required for VM PVCs, snapshots, and clones.
# Apply after the lvms CSV is Succeeded. Unused disks are claimed automatically unless you pin paths.
apiVersion: lvm.topolvm.io/v1alpha1
kind: LVMCluster
metadata:
  name: lvmcluster
  namespace: openshift-lvm-storage
spec:
  storage:
    deviceClasses:
      - name: ${vg}
        default: true
        thinPoolConfig:
          name: thin-pool-1
          sizePercent: 90
          overprovisionRatio: 10
${lvmDiskComments(a)}`,
    ];
    if (a.defaultStorageClassName.trim() && a.defaultStorageClassName.trim() !== `lvms-${vg}`) {
      parts.push(`# After LVMS creates lvms-${vg}, copy/rename or patch the default StorageClass to ${scName}.`);
    }
    if (snapshot && a.volumeSnapshotClassName.trim()) {
      parts.push(`apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshotClass
metadata:
  name: ${a.volumeSnapshotClassName.trim()}
driver: topolvm.io
deletionPolicy: Delete`);
    }
    return docs(...parts);
  }

  if (a.storageProvider === 'odf') {
    const diskGiB =
      a.additionalDisks.find((d) => d.purpose === 'odf')?.sizeGiB ??
      Math.max(100, Math.round((a.storageCapacityTiB * 1024) / Math.max(1, nodeCounts(a).totalNodes)));
    const replica = a.topologyMode === 'sno' ? 1 : 3;
    const minSize =
      a.additionalDisks.find((d) => d.purpose === 'odf')?.sizeGiB ?? diskGiB;
    const storageNet =
      a.storageNetworkPlanned
        ? `
  network:
    provider: multus
    selectors:
      public: openshift-storage/odf-public`
        : '';
    const volumeMode = a.volumeModePreference === 'filesystem' ? 'Filesystem' : 'Block';
    return docs(
      `# LocalVolumeSet discovers unused disks and exposes them as ${volumeMode === 'Block' ? 'block' : 'filesystem'} PVs.
# Label ODF nodes with cluster.ocs.openshift.io/openshift-storage="" before applying StorageCluster.
apiVersion: local.storage.openshift.io/v1alpha1
kind: LocalVolumeSet
metadata:
  name: odf-devices
  namespace: openshift-local-storage
spec:
  storageClassName: localblock
  volumeMode: Block
  fstype: ext4
  deviceInclusionSpec:
    deviceTypes:
      - disk
    minSize: ${Math.max(50, Math.round(minSize * 0.8))}Gi
  nodeSelector:
    nodeSelectorTerms:
      - matchExpressions:
          - key: cluster.ocs.openshift.io/openshift-storage
            operator: Exists`,
      `apiVersion: ocs.openshift.io/v1
kind: StorageCluster
metadata:
  name: ocs-storagecluster
  namespace: openshift-storage
spec:
  manageNodes: false
  monDataDirHostPath: /var/lib/rook
  resources: {}
  storageDeviceSets:
    - name: ocs-deviceset
      count: 1
      replica: ${replica}
      portable: false
      dataPVCTemplate:
        spec:
          storageClassName: localblock
          accessModes:
            - ReadWriteOnce
          volumeMode: Block
          resources:
            requests:
              storage: ${diskGiB}Gi${storageNet}`,
    );
  }

  if (isExternalCsiStyleStorage(a.storageProvider)) {
    const scName = a.defaultStorageClassName.trim() || 'external-csi-sc';
    const isSds = a.storageProvider === 'external-csi';
    const vendor =
      isSds && a.thirdPartyStorageVendor !== 'tbd' ? a.thirdPartyStorageVendor : 'vendor';
    const header = isSds
      ? `# Third-party SDS (${vendor}). Replace provisioner/parameters with the vendor CSI driver values.`
      : `# External storage with verified CSI driver. Replace provisioner/parameters with the array CSI driver (works with virt).`;
    const parts: string[] = [
      `${header}
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: ${scName}
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: REPLACE_WITH_CSI_PROVISIONER
reclaimPolicy: Delete
allowVolumeExpansion: true
volumeBindingMode: WaitForFirstConsumer
parameters: {}`,
    ];
    if (a.vmSnapshotsInScope || a.csiSnapshotClassPlanned || a.volumeSnapshotClassName.trim() || a.externalCsiSnapshot) {
      const vsc = a.volumeSnapshotClassName.trim() || `${scName}-snapclass`;
      parts.push(`apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshotClass
metadata:
  name: ${vsc}
driver: REPLACE_WITH_CSI_DRIVER
deletionPolicy: Delete`);
    }
    return docs(...parts);
  }

  return null;
}

function identityYaml(a: PlanAnswers): string | null {
  const parts: string[] = [];
  const namespaces = vmNamespaces(a);

  for (const ns of namespaces) {
    parts.push(`apiVersion: v1
kind: Namespace
metadata:
  name: ${ns}`);
  }

  if (a.identityProvider === 'htpasswd') {
    parts.push(
      ...htpasswdIdentityYaml(namespaces, a.htpasswdGroups ?? [], a.htpasswdUsers ?? []),
    );
  } else {
    if (a.virtAdminGroup.trim()) {
      parts.push(`apiVersion: user.openshift.io/v1
kind: Group
metadata:
  name: ${a.virtAdminGroup.trim()}
users: []`);
    }
    if (a.virtUserGroup.trim() && a.virtUserGroup.trim() !== a.virtAdminGroup.trim()) {
      parts.push(`apiVersion: user.openshift.io/v1
kind: Group
metadata:
  name: ${a.virtUserGroup.trim()}
users: []`);
    }

    for (const principal of splitList(a.clusterAdminPrincipals)) {
      const kind = principalKind(principal);
      const safe = principal.replace(/[^a-zA-Z0-9.-]+/g, '-').toLowerCase();
      parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: cluster-admin-${safe}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: cluster-admin
subjects:
  - kind: ${kind}
    apiGroup: rbac.authorization.k8s.io
    name: ${principal}`);
    }

    if (a.virtAdminGroup.trim()) {
      const role = virtAdminClusterRole(a.virtAdminRole);
      if (a.virtAdminRole === 'cluster-admin' || a.virtAdminRole === 'kubevirt-admin') {
        parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: virt-admins-${role.replace(/[^a-zA-Z0-9]+/g, '-')}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: ${role}
subjects:
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: ${a.virtAdminGroup.trim()}`);
      } else {
        for (const ns of namespaces) {
          parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: virt-admins
  namespace: ${ns}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: ${role}
subjects:
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: ${a.virtAdminGroup.trim()}`);
        }
      }
    }

    if (a.virtUserGroup.trim()) {
      const role = virtUserClusterRole(a.virtUserRole);
      for (const ns of namespaces) {
        parts.push(`apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: virt-users
  namespace: ${ns}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: ClusterRole
  name: ${role}
subjects:
  - kind: Group
    apiGroup: rbac.authorization.k8s.io
    name: ${a.virtUserGroup.trim()}`);
      }
    }
  }

  if (a.identityProvider === 'ldap') {
    parts.push(...ldapIdentityStubYaml(a));
  }

  if (a.kubeadminPlan === 'remove-after-idp') {
    parts.push(`# kubeadmin plan: remove the kubeadmin secret after this IdP is verified
# oc delete secret kubeadmin -n kube-system`);
  }

  if (parts.length === 0) return null;
  return docs(...parts);
}

/** Bind password Secret + CA ConfigMap stubs, plus optional LDAPSyncConfig planning stub. */
function ldapIdentityStubYaml(a: PlanAnswers): string[] {
  const parts: string[] = [];
  const bindDn = a.idpClientOrBindNotes.trim() || 'cn=ocp-bind,ou=apps,dc=example,dc=com';
  const ldapUrl =
    a.idpEndpointOrIssuer.trim() ||
    'ldaps://ldap.example.com/ou=users,dc=example,dc=com?uid';

  parts.push(`# LDAP bind password — store the real value in the cluster secret, never in this plan.
apiVersion: v1
kind: Secret
metadata:
  name: ldap-bind-secret
  namespace: openshift-config
type: Opaque
stringData:
  bindPassword: REPLACE_WITH_BIND_PASSWORD`);

  parts.push(`# LDAP / AD CA bundle for LDAPS (insecure: false on the OAuth IdP).
apiVersion: v1
kind: ConfigMap
metadata:
  name: ldap-ca
  namespace: openshift-config
data:
  ca.crt: |
    # REPLACE_WITH_LDAP_CA_PEM
    # -----BEGIN CERTIFICATE-----
    # ...
    # -----END CERTIFICATE-----`);

  if (a.groupBindingMethod === 'ldap-group-sync') {
    parts.push(ldapGroupSyncConfigMapYaml(a, ldapUrl, bindDn));
  }

  return parts;
}

/**
 * Planning stub for \`oc adm groups sync --sync-config=...\`.
 * Day-2 ops — not part of the OAuth identityProviders CR.
 */
function ldapGroupSyncConfigMapYaml(a: PlanAnswers, ldapUrl: string, bindDn: string): string {
  const membershipAttr = a.idpGroupClaimOrAttribute.trim() || 'memberOf';
  const whitelist = ldapSyncWhitelist(a);
  const whitelistYaml =
    whitelist.length > 0
      ? whitelist.map((g) => `      - ${g}`).join('\n')
      : '      - virt-admins\n      - virt-users';

  return `# LDAP group sync planning stub (not applied by the OAuth merge).
# 1. Replace base DN / filter / bind password secret references for the customer directory.
# 2. oc create -f this ConfigMap (or extract the LDAPSyncConfig body to a file).
# 3. oc adm groups sync --sync-config=/path/to/sync.yaml --confirm
# Group membership attribute hint: ${membershipAttr}
apiVersion: v1
kind: ConfigMap
metadata:
  name: ldap-group-sync
  namespace: openshift-config
data:
  sync.yaml: |
    kind: LDAPSyncConfig
    apiVersion: v1
    url: ${ldapUrl}
    insecure: false
    bindDN: ${bindDn}
    bindPassword:
      file: /etc/secrets/bindPassword
    ca: /etc/ldap-ca/ca.crt
    groupUIDNameMapping: {}
    rfc2307:
      groupsQuery:
        baseDN: "ou=groups,dc=example,dc=com"
        scope: sub
        derefAliases: never
        filter: "(objectClass=groupOfNames)"
      groupUIDAttribute: dn
      groupNameAttributes: [ cn ]
      groupMembershipAttributes: [ ${membershipAttr} ]
      usersQuery:
        baseDN: "ou=users,dc=example,dc=com"
        scope: sub
        derefAliases: never
      userUIDAttribute: dn
      userNameAttributes: [ uid ]
    whitelist:
${whitelistYaml}`;
}

function ldapSyncWhitelist(a: PlanAnswers): string[] {
  const names = new Set<string>();
  for (const g of [a.virtAdminGroup, a.virtUserGroup]) {
    const t = g.trim();
    if (t) names.add(t);
  }
  for (const principal of splitList(a.clusterAdminPrincipals)) {
    if (principalKind(principal) === 'Group') names.add(principal);
  }
  return [...names];
}

function oauthIdentityProviderSpec(a: PlanAnswers): Record<string, unknown> | null {
  switch (a.identityProvider) {
    case 'htpasswd':
      return {
        name: 'htpasswd_provider',
        mappingMethod: 'claim',
        type: 'HTPasswd',
        htpasswd: { fileData: { name: 'htpass-secret' } },
      };
    case 'ldap':
      return {
        name: 'ldap_provider',
        mappingMethod: 'claim',
        type: 'LDAP',
        ldap: {
          url:
            a.idpEndpointOrIssuer.trim() ||
            'ldaps://ldap.example.com/ou=users,dc=example,dc=com?uid',
          insecure: false,
          ca: { name: 'ldap-ca' },
          attributes: {
            id: ['dn'],
            email: ['mail'],
            name: ['cn'],
            preferredUsername: ['uid'],
          },
          bindDN: a.idpClientOrBindNotes.trim() || '',
          bindPassword: { name: 'ldap-bind-secret' },
        },
      };
    case 'oidc':
      return {
        name: 'oidc_provider',
        mappingMethod: 'claim',
        type: 'OpenID',
        openID: {
          clientID: 'REPLACE_CLIENT_ID',
          clientSecret: { name: 'oidc-client-secret' },
          claims: {
            preferredUsername: ['preferred_username'],
            name: ['name'],
            email: ['email'],
          },
          issuer: a.idpEndpointOrIssuer.trim() || 'https://idp.example.com/realms/ocp',
        },
      };
    case 'github':
      return {
        name: 'github_provider',
        mappingMethod: 'claim',
        type: 'GitHub',
        github: {
          clientID: 'REPLACE_CLIENT_ID',
          clientSecret: { name: 'github-client-secret' },
          organizations: splitList(a.idpGroupClaimOrAttribute),
        },
      };
    case 'gitlab':
      return {
        name: 'gitlab_provider',
        mappingMethod: 'claim',
        type: 'GitLab',
        gitlab: {
          url: a.idpEndpointOrIssuer.trim() || 'https://gitlab.com',
          clientID: 'REPLACE_CLIENT_ID',
          clientSecret: { name: 'gitlab-client-secret' },
        },
      };
    case 'google':
      return {
        name: 'google_provider',
        mappingMethod: 'claim',
        type: 'Google',
        google: {
          clientID: 'REPLACE_CLIENT_ID',
          clientSecret: { name: 'google-client-secret' },
          hostedDomain: a.idpEndpointOrIssuer.trim() || '',
        },
      };
    default:
      return null;
  }
}

function oauthMergeCommands(plan: Plan): string | null {
  const a = plan.answers;
  const provider = oauthIdentityProviderSpec(a);
  if (!provider) return null;
  const extra: string[] = [];
  if (a.idpClientOrBindNotes.trim()) {
    extra.push(`# Bind / client notes: ${a.idpClientOrBindNotes.trim()}`);
  }
  if (a.idpGroupClaimOrAttribute.trim()) {
    extra.push(`# Group claim / attribute: ${a.idpGroupClaimOrAttribute.trim()}`);
  } else if (a.identityProvider === 'ldap') {
    extra.push('# Group membership attribute (for LDAPSyncConfig, not OAuth preferredUsername): memberOf');
  }
  extra.push('# Merge identityProviders onto the existing cluster OAuth object (do not oc apply).');
  if (a.identityProvider === 'ldap') {
    extra.push('# Apply ldap-bind-secret and ldap-ca from the identity YAML before this patch.');
  } else {
    extra.push('# Apply htpass-secret (or IdP client secret) before this patch.');
  }
  return [
    `# Identity provider merge — ${plan.name}`,
    ...extra,
    '',
    formatOcMergePatch(
      '',
      'oauth',
      'cluster',
      { spec: { identityProviders: [provider] } },
      `Enable ${a.identityProvider} IdP. Review existing identityProviders first; this replaces the array.`,
    ),
  ].join('\n');
}

function hcoSpecYaml(a: PlanAnswers): string {
  const v1 = ocpVersionAtLeast(a.ocpVersion || DEFAULT_OCP_VERSION, '5.0');
  const pad = v1 ? '    ' : '  ';
  const lines: string[] = ['spec:'];
  if (v1) {
    lines.push('  virtualization:');
    lines.push(`    vmiCPUAllocationRatio: ${a.vmiCpuAllocationRatio}`);
    lines.push('    higherWorkloadDensity:');
    lines.push(`      memoryOvercommitPercentage: ${a.memoryOvercommitPercentage}`);
  } else {
    lines.push('  resourceRequirements:');
    lines.push(`    vmiCPUAllocationRatio: ${a.vmiCpuAllocationRatio}`);
    lines.push('  higherWorkloadDensity:');
    lines.push(`    memoryOvercommitPercentage: ${a.memoryOvercommitPercentage}`);
  }
  if (a.liveMigrationRequired) {
    lines.push(`${pad}liveMigrationConfig:`);
    if (a.dedicatedLiveMigrationNetwork) {
      lines.push(`${pad}  network: live-migration`);
    }
    lines.push(`${pad}  allowAutoConverge: true`);
    lines.push(`${pad}  allowPostCopy: false`);
    if (a.dedicatedLiveMigrationNetwork) {
      lines.push(`${pad}  parallelMigrationsPerCluster: 5`);
      lines.push(`${pad}  parallelOutboundMigrationsPerNode: 2`);
    }
  }
  if (a.featureGatesAdvanced.trim()) {
    lines.push(`${pad}# featureGates / custom HCO from plan:`);
    for (const line of a.featureGatesAdvanced.trim().split('\n')) {
      lines.push(`${pad}# ${line}`);
    }
  }
  return lines.join('\n');
}

function virtualizationYaml(a: PlanAnswers): string {
  const parts: string[] = [
    `apiVersion: v1
kind: Namespace
metadata:
  name: openshift-cnv`,
    `apiVersion: operators.coreos.com/v1
kind: OperatorGroup
metadata:
  name: kubevirt-hyperconverged-group
  namespace: openshift-cnv
spec:
  targetNamespaces:
    - openshift-cnv`,
    `apiVersion: operators.coreos.com/v1alpha1
kind: Subscription
metadata:
  name: hco-operatorhub
  namespace: openshift-cnv
spec:
  source: redhat-operators
  sourceNamespace: openshift-marketplace
  name: kubevirt-hyperconverged
  channel: stable
  installPlanApproval: Automatic`,
    `apiVersion: ${ocpVersionAtLeast(a.ocpVersion, '5.0') ? 'hco.kubevirt.io/v1' : 'hco.kubevirt.io/v1beta1'}
kind: HyperConverged
metadata:
  name: kubevirt-hyperconverged
  namespace: openshift-cnv
  annotations:
    deploy-as-unmanaged: "false"
${hcoSpecYaml(a)}`,
  ];

  if (a.deschedulerInScope) {
    if (ocpVersionAtLeast(a.ocpVersion, '5.0')) {
      parts[parts.length - 1] += `
# OpenShift 5: virt-platform-autopilot configures load-aware VM balancing
# after the Kube Descheduler Operator is installed. Do not apply a competing
# KubeDescheduler profile; autopilot reconciles the cluster object.`;
    } else {
      const virtProfile = ocpVersionAtLeast(a.ocpVersion, '4.17')
        ? 'DevKubeVirtRelieveAndMigrate'
        : 'LifecycleAndUtilization';
      parts.push(`apiVersion: operator.openshift.io/v1
kind: KubeDescheduler
metadata:
  name: cluster
  namespace: openshift-kube-descheduler-operator
spec:
  managementState: Managed
  deschedulingIntervalSeconds: 3600
  mode: Automatic
  profiles:
    - AffinityAndTaints
    - ${virtProfile}`);
    }
  }

  if (a.mtvMigrationInScope && a.mtvSourceConnectivity.trim()) {
    const typeMap: Record<PlanAnswers['mtvSourcePlatform'], string> = {
      vmware: 'vsphere',
      rhv: 'ovirt',
      openstack: 'openstack',
      ova: 'ova',
      openshift: 'openshift',
      other: 'vsphere',
    };
    const url = a.mtvSourceConnectivity.trim() || 'REPLACE_WITH_PROVIDER_URL';
    parts.push(`apiVersion: forklift.konveyor.io/v1beta1
kind: Provider
metadata:
  name: ${a.mtvSourcePlatform}
  namespace: openshift-mtv
spec:
  type: ${typeMap[a.mtvSourcePlatform]}
  url: ${url}
  secret:
    name: ${a.mtvSourcePlatform}-credentials
    namespace: openshift-mtv`);
  }

  return docs(...parts);
}

function oadpBackupYaml(a: PlanAnswers): string | null {
  if (a.vmBackupStrategy !== 'oadp') return null;
  const bucket = a.backupObjectStore.trim() || 's3://REPLACE_BUCKET';
  const notes = a.vmBackupTargetNotes.trim()
    ? `# Backup target notes: ${a.vmBackupTargetNotes.trim()}\n`
    : '';
  return docs(
    `${notes}apiVersion: v1
kind: Secret
metadata:
  name: cloud-credentials
  namespace: openshift-adp
type: Opaque
stringData:
  cloud: |
    [default]
    aws_access_key_id=REPLACE_WITH_ACCESS_KEY
    aws_secret_access_key=REPLACE_WITH_SECRET_KEY`,
    `apiVersion: oadp.openshift.io/v1alpha1
kind: DataProtectionApplication
metadata:
  name: oadp-virt
  namespace: openshift-adp
spec:
  configuration:
    velero:
      defaultPlugins:
        - openshift
        - kubevirt
        - csi
      resourceTimeout: 10m
    nodeAgent:
      enable: true
      uploaderType: kopia
  backupLocations:
    - velero:
        credential:
          name: cloud-credentials
          key: cloud
        config:
          region: minio
          s3ForcePathStyle: "true"
          s3Url: https://REPLACE_MINIO_ENDPOINT
          insecureSkipTLSVerify: "true"
        default: true
        objectStorage:
          bucket: ${bucket.replace(/^s3:\/\//, '')}
          prefix: virt
        provider: aws`,
  );
}

function formatOcMergePatch(
  namespace: string,
  resourceKind: string,
  name: string,
  patch: Record<string, unknown>,
  comment?: string,
): string {
  const json = JSON.stringify(patch, null, 2);
  const lines: string[] = [];
  if (comment) {
    lines.push(`# ${comment}`, '');
  }
  const nsFlag = namespace ? `-n ${namespace} ` : '';
  lines.push(`oc ${nsFlag}patch ${resourceKind} ${name} --type merge -p '${json}'`);
  return lines.join('\n');
}

function observabilityMergeCommands(plan: Plan): string | null {
  if (!plan.answers.userWorkloadMonitoring) return null;
  const sections = [
    `# Observability merge commands — ${plan.name}`,
    '# Generated by OpenShift Virt POC Wizard.',
    '#',
    '# These patch existing cluster resources (do not oc apply -f).',
    '# Merge updates only the fields shown; review current spec before running.',
    '#',
    formatOcMergePatch(
      'openshift-monitoring',
      'configmap',
      'cluster-monitoring-config',
      {
        data: {
          'config.yaml': 'enableUserWorkload: true\n',
        },
      },
      'Enable User Workload Monitoring. If config.yaml already has other keys, merge enableUserWorkload: true into the YAML before patching.',
    ),
    '',
    formatOcMergePatch(
      'openshift-monitoring',
      'prometheus',
      'k8s',
      {
        spec: {
          retention: '3d',
          resources: {
            requests: { memory: '1Gi', cpu: '200m' },
            limits: { memory: '2Gi' },
          },
          retentionSize: '4GB',
        },
      },
      'Tune platform Prometheus for short POC lab retention and resources.',
    ),
  ];
  return sections.join('\n');
}

function assistedInstallChecklist(plan: Plan): string | null {
  const a = plan.answers;
  if (a.installMethod !== 'assisted') return null;
  const method = 'Assisted Installer';
  const counts = nodeCounts(a);
  const disks =
    a.additionalDisks.length === 0
      ? '- [ ] Additional disks: none captured (OS disk ' + a.localDiskPerNodeGiB + ' GiB)'
      : a.additionalDisks
          .map(
            (d) =>
              `- [ ] Extra disk: ${d.mediaType} ${d.sizeGiB} GiB (${d.purpose ?? 'unspecified'})`,
          )
          .join('\n');
  return `# ${method} checklist — ${plan.name}
# Generated by OpenShift Virt POC Wizard. Complete in the ${method} UI; this file is not an install-config.
# OpenShift ${a.ocpVersion} · ${a.topologyMode} · ${a.cpuArch} · boot ${a.bootMethod}

## Before you start
- [ ] Pull secret from console.redhat.com (or mirror for disconnected)${a.pullSecretSource.trim() ? ` — source: ${a.pullSecretSource.trim()}` : ''}
- [ ] SSH public key for cluster nodes
- [ ] Cluster DNS domain: ${a.clusterDnsDomain || 'TBD'}
- [ ] Machine network: ${a.machineNetworkCidr}
- [ ] Cluster (pod) network: ${a.clusterNetworkCidr} hostPrefix ${a.hostPrefix}
- [ ] Service network: ${a.serviceNetworkCidr}
${
  a.topologyMode === 'sno'
    ? '- [ ] SNO node IP (API and apps share it)'
    : a.vipMechanism === 'external-lb'
      ? `- [ ] Load balancer IP (API :6443 and apps :80/:443): ${a.apiVip || 'TBD'}`
      : `- [ ] API address plan: ${a.apiVip || 'TBD'}
- [ ] Ingress / apps address: ${a.ingressVip || 'TBD'}
- [ ] VIP mechanism: ${a.vipMechanism}`
}
${a.ntpSource.trim() ? `- [ ] NTP source: ${a.ntpSource.trim()}\n` : ''}${
    a.httpProxy.trim() || a.httpsProxy.trim()
      ? `- [ ] Proxy: ${a.httpsProxy.trim() || a.httpProxy.trim()} (noProxy: ${a.noProxy || 'unset'})\n`
      : ''
  }${a.disconnectedInstall ? `- [ ] Mirror registry: ${a.mirrorRegistry || 'TBD'}\n` : ''}
## Hosts
- [ ] ${counts.totalNodes} node(s) for ${a.topologyMode} (${counts.controlPlaneNodes} control + ${counts.workerNodes} workers)
- [ ] RAM: control plane ${a.ramPerControlPlaneGiB} GiB, workers ${a.ramPerWorkerGiB} GiB, combined ${a.ramPerNodeGiB} GiB
- [ ] CPU: ${a.socketsPerNode} socket(s) × ${a.coresPerSocket} cores (${a.cpuArch}${a.cpuModelId ? `, ${a.cpuModelId}` : ''})
- [ ] OS / boot disk ≥ ${a.localDiskPerNodeGiB} GiB (RHCOS min ${a.rhcosDiskMinGiB} GiB${a.rhcosDiskModel.trim() ? `, ${a.rhcosDiskModel.trim()}` : ''}; ${a.rhcosDiskMediaType}; ${a.rhcosDiskRaidStyle}; ${a.rhcosDiskIoProfile}${a.rhcosDiskReadMBps > 0 || a.rhcosDiskWriteMBps > 0 ? `; ${a.rhcosDiskReadMBps || '—'} / ${a.rhcosDiskWriteMBps || '—'} MB/s R/W` : ''})
${disks}
- [ ] BMC reachable: ${a.bmcReachable ? 'yes' : 'no — confirm out-of-band or manual boot'} (${a.bootMethod})
- [ ] ${a.uefiBoot ? 'UEFI' : 'Legacy'} boot · Secure Boot ${a.secureBoot} · RAID ${a.raidMode}
- [ ] NICs: ${a.nicsPerNode} × ${a.nicSpeedGbps} Gbps${a.nicBondingPlanned ? ' · LACP bonding planned' : ''}
${a.mtu !== 1500 ? `- [ ] Jumbo/MTU ${a.mtu} end-to-end\n` : ''}
## Networking
- [ ] Switch ports trunked for machine network VLAN
${a.dedicatedLiveMigrationNetwork ? `- [ ] Live-migration network ${a.liveMigrationNetworkCidr}${a.liveMigrationNetworkVlan ? ` (${a.liveMigrationNetworkVlan})` : ''} ready\n` : ''}${a.storageNetworkPlanned ? `- [ ] Storage network ${a.storageNetworkCidr}${a.storageNetworkVlan ? ` (${a.storageNetworkVlan})` : ''} ready\n` : ''}${a.multusSecondaryNetworks ? `- [ ] Multus secondary networks: ${a.secondaryNetworkCount} × ${a.secondaryNetworkType} (IPAM ${a.secondaryNetworkIpam})\n` : ''}
## Storage
- [ ] ${a.storageProvider} storage prepared per plan${a.defaultStorageClassName.trim() ? ` (default SC ${a.defaultStorageClassName.trim()})` : ''}
- [ ] Volume mode preference: ${a.volumeModePreference}${a.rwxAvailable ? ' · RWX available' : ''}

## Identity
- [ ] IdP: ${a.identityProvider} · kubeadmin: ${a.kubeadminPlan}

## After cluster install
- [ ] Apply Operators YAML, wait for CSVs to Succeeded, then apply operand CRs (NMState, MetalLB, HCO, storage)
- [ ] Apply Virtualization, Identity (then OAuth merge), Networking, and Storage YAML from this export
- [ ] MTV migration: ${a.mtvMigrationInScope ? `in scope (${a.mtvSourcePlatform})` : 'not in scope'}
- [ ] Operators selected: ${(a.selectedOperators ?? []).join(', ') || 'none'}
`;
}

function kubeletConfigYaml(a: PlanAnswers): string | null {
  const kubelet: Record<string, unknown> = {};
  if (a.cpuManagerTopologyManager) {
    kubelet.cpuManagerPolicy = 'static';
    kubelet.cpuManagerReconcilePeriod = '5s';
    kubelet.topologyManagerPolicy = 'single-numa-node';
    kubelet.reservedSystemCPUs = '0,1';
  }
  if (a.maxPodsPerNode !== 250) {
    kubelet.maxPods = a.maxPodsPerNode;
  }
  if (a.softEvictionConfigured) {
    kubelet.evictionSoft = { 'memory.available': '1Gi' };
    kubelet.evictionSoftGracePeriod = { 'memory.available': '1m30s' };
  }
  if (a.hugepagesStrategy === 'preallocated-2mi' || a.hugepagesStrategy === 'preallocated-1gi') {
    kubelet.cpuManagerPolicy = kubelet.cpuManagerPolicy ?? 'none';
  }
  if (Object.keys(kubelet).length === 0) return null;
  const pool = kubeletPoolLabel(a);
  const json = JSON.stringify(kubelet, null, 2)
    .split('\n')
    .map((l, i) => (i === 0 ? l : `    ${l}`))
    .join('\n');
  return docs(`apiVersion: machineconfiguration.openshift.io/v1
kind: KubeletConfig
metadata:
  name: virt-workload-kubelet
spec:
  machineConfigPoolSelector:
    matchLabels:
      ${pool}: ""
  kubeletConfig: ${json}`);
}

function hugepagesMachineConfigYaml(a: PlanAnswers): string | null {
  if (a.hugepagesStrategy === 'transparent') return null;
  const args =
    a.hugepagesStrategy === 'preallocated-1gi'
      ? ['hugepagesz=1G', 'hugepages=8', 'default_hugepagesz=1G']
      : ['hugepagesz=2M', 'hugepages=1024'];
  const role =
    a.topologyMode === 'sno' || a.topologyMode === 'compact' ? 'master' : 'worker';
  return docs(`# Size hugepages to the node's RAM and instance-type plan (${a.instanceTypesInScope}).
apiVersion: machineconfiguration.openshift.io/v1
kind: MachineConfig
metadata:
  name: 99-${role}-hugepages
  labels:
    machineconfiguration.openshift.io/role: ${role}
spec:
  kernelArguments:
${args.map((arg) => `    - ${arg}`).join('\n')}`);
}

function ntpMachineConfigYaml(a: PlanAnswers): string | null {
  const ntp = a.ntpSource.trim();
  if (!ntp) return null;
  const conf = `# Generated by OpenShift Virt POC Wizard
server ${ntp} iburst
driftfile /var/lib/chrony/drift
makestep 1.0 3
rtcsync
`;
  const b64 = utf8ToBase64(conf);
  const role =
    a.topologyMode === 'sno' || a.topologyMode === 'compact' ? 'master' : 'worker';
  return docs(`apiVersion: machineconfiguration.openshift.io/v1
kind: MachineConfig
metadata:
  name: 99-${role}-chrony
  labels:
    machineconfiguration.openshift.io/role: ${role}
spec:
  config:
    ignition:
      version: 3.4.0
    storage:
      files:
        - path: /etc/chrony.conf
          mode: 0644
          overwrite: true
          contents:
            source: data:text/plain;charset=utf-8;base64,${b64}`);
}

function loggingYaml(a: PlanAnswers): string | null {
  if (a.loggingStrategy !== 'cluster-logging') return null;
  const sc =
    a.defaultStorageClassName.trim() ||
    (a.storageProvider === 'lvm' ? 'lvms-vg1' : 'ocs-storagecluster-ceph-rbd');
  return docs(
    `apiVersion: loki.grafana.com/v1
kind: LokiStack
metadata:
  name: logging-loki
  namespace: openshift-logging
spec:
  size: 1x.pico
  storage:
    schemas:
      - version: v13
        effectiveDate: "2024-01-01"
    secret:
      name: logging-loki-s3
      type: s3
  storageClassName: ${sc}
  tenants:
    mode: openshift-logging`,
    `# Create secret logging-loki-s3 in openshift-logging before applying LokiStack.
# oc -n openshift-logging create secret generic logging-loki-s3 --from-literal=...
apiVersion: observability.openshift.io/v1
kind: ClusterLogForwarder
metadata:
  name: collector
  namespace: openshift-logging
spec:
  serviceAccount:
    name: collector
  outputs:
    - name: default-lokistack
      type: lokiStack
      lokiStack:
        target:
          name: logging-loki
          namespace: openshift-logging
        authentication:
          token:
            from: serviceAccount
      tls:
        ca:
          key: service-ca.crt
          configMapName: openshift-service-ca.crt
  pipelines:
    - name: all-logs
      inputRefs:
        - application
        - infrastructure
        - audit
      outputRefs:
        - default-lokistack`,
  );
}

function goldenImageYaml(a: PlanAnswers): string | null {
  if (a.goldenImageStrategy !== 'boot-sources' && a.goldenImageStrategy !== 'templates') {
    return null;
  }
  const sc =
    a.defaultStorageClassName.trim() ||
    (a.storageProvider === 'lvm' ? 'lvms-vg1' : 'ocs-storagecluster-ceph-rbd');
  const notes = a.goldenImageNotes.trim()
    ? `# ${a.goldenImageNotes.trim()}\n`
    : '';
  return docs(`${notes}apiVersion: cdi.kubevirt.io/v1beta1
kind: DataImportCron
metadata:
  name: centos-stream9-image-cron
  namespace: openshift-virtualization-os-images
spec:
  schedule: "0 */12 * * *"
  managedDataSource: centos-stream9
  garbageCollect: Outdated
  template:
    spec:
      source:
        registry:
          url: docker://quay.io/containerdisks/centos-stream:9
      storage:
        resources:
          requests:
            storage: 30Gi
        storageClassName: ${sc}`);
}

function nodeConfigYaml(a: PlanAnswers): string | null {
  const parts = [
    kubeletConfigYaml(a),
    hugepagesMachineConfigYaml(a),
    ntpMachineConfigYaml(a),
  ].filter((p): p is string => Boolean(p));
  if (parts.length === 0) return null;
  return parts.map((p) => p.trimEnd()).join('\n---\n') + '\n';
}

function defaultStorageClassMerge(plan: Plan): string | null {
  const a = plan.answers;
  const name = a.defaultStorageClassName.trim();
  if (!name) return null;
  if (isExternalCsiStyleStorage(a.storageProvider)) return null;
  return [
    `# Default StorageClass annotation — ${plan.name}`,
    '# Run after the storage operator has created the StorageClass.',
    '',
    formatOcMergePatch(
      '',
      'storageclass',
      name,
      {
        metadata: {
          annotations: {
            'storageclass.kubernetes.io/is-default-class': 'true',
          },
        },
      },
      `Mark ${name} as the default StorageClass (volumeMode preference: ${a.volumeModePreference}).`,
    ),
  ].join('\n');
}

function area(
  partial: Omit<ConfigExportArea, 'readiness'> & { readiness?: ConfigExportReadiness },
): ConfigExportArea {
  return {
    ...partial,
    readiness: partial.readiness ?? inferConfigExportReadiness(partial.content, partial.id),
  };
}

function operatorsYaml(a: PlanAnswers): string | null {
  const selected = a.selectedOperators ?? [];
  const exportOps = operatorsForConfigExport(selected);
  const skippedVirt = selected.includes('openshift-virtualization');
  if (exportOps.length === 0) return null;

  const olm: string[] = [
    `# Apply this file first. Wait until each CSV is Succeeded before applying operand CRs
# (NMState, MetalLB, ForkliftController, SriovOperatorConfig) that follow in this file,
# and before applying Virtualization HyperConverged / StorageCluster / LVMCluster.
# oc get csv -A`,
  ];
  const operands: string[] = [];
  let first = true;
  for (const op of exportOps) {
    const manifests = operatorSubscriptionManifests(op, a.ocpVersion);
    if (first && skippedVirt) {
      manifests[0] =
        `# OpenShift Virtualization (kubevirt-hyperconverged) is exported under the Virtualization area.\n${manifests[0]}`;
      first = false;
    }
    olm.push(...manifests);
    operands.push(...operatorOperandManifests(op));
  }

  return docs(...olm, ...operands);
}

/**
 * Build collapsible configuration-export areas (YAML + UPI helper script when applicable).
 * Areas with nothing to apply are omitted.
 */
export function buildConfigExportAreas(plan: Plan): ConfigExportArea[] {
  const derived: Plan = { ...plan, answers: answersForExport(plan) };
  const a = derived.answers;
  const safe = plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan';
  const areas: ConfigExportArea[] = [];

  const installConfig = installConfigYaml(derived);
  if (installConfig) {
    areas.push(
      area({
        id: 'install-config',
        title: 'Install',
        filename: 'install-config.yaml',
        content: installConfig,
        readiness: 'stub',
        applyMode: a.installMethod === 'agent' ? 'client' : undefined,
      }),
    );
  } else if (a.installMethod === 'assisted') {
    const checklist = assistedInstallChecklist(derived);
    if (checklist) {
      areas.push(
        area({
          id: 'install-checklist',
          title: 'Install checklist',
          filename: `${safe}-install-checklist.md`,
          content: checklist,
          readiness: 'stub',
        }),
      );
    }
  } else if (a.installMethod === 'upi' || a.installMethod === 'ipi' || a.installMethod === 'agent') {
    areas.push(
      area({
        id: 'install-config',
        title: 'Install',
        filename: 'install-config.yaml',
        content: `# ${a.installMethod.toUpperCase()} install-config is only generated for bare-metal platform.`,
        readiness: 'not-exported',
        applyMode: a.installMethod === 'agent' ? 'client' : undefined,
      }),
    );
  }

  const agentConfig = agentConfigYaml(derived);
  if (agentConfig) {
    areas.push(
      area({
        id: 'agent-config',
        title: 'Agent config',
        filename: 'agent-config.yaml',
        content: agentConfig,
        readiness: 'stub',
        applyMode: 'client',
      }),
    );
  }

  const upiScript = upiBootstrapScript(derived);
  if (upiScript) {
    areas.push(
      area({
        id: 'upi-bootstrap',
        title: 'UPI bootstrap script',
        filename: 'upi-bootstrap.sh',
        content: upiScript,
        applyMode: 'client',
      }),
    );
  }

  const imageset = imageSetConfigurationYaml(a);
  if (imageset) {
    areas.push(
      area({
        id: 'imageset-config',
        title: 'oc-mirror ImageSet',
        filename: 'imageset-config.yaml',
        content: imageset,
        readiness: 'stub',
        applyMode: 'client',
      }),
    );
  }

  const networking = networkingYaml(a);
  if (networking) {
    areas.push(
      area({
        id: 'networking',
        title: 'Networking',
        filename: `${safe}-networking.yaml`,
        content: networking,
      }),
    );
  }

  const storage = storageYaml(a);
  if (storage) {
    areas.push(
      area({
        id: 'storage',
        title: 'Storage',
        filename: `${safe}-storage.yaml`,
        content: storage,
        readiness: 'stub',
      }),
    );
  }

  const identity = identityYaml(a);
  if (identity) {
    areas.push(
      area({
        id: 'identity',
        title: 'Identity & access',
        filename: `${safe}-identity.yaml`,
        content: identity,
      }),
    );
  }

  const oauth = oauthMergeCommands(derived);
  if (oauth) {
    areas.push(
      area({
        id: 'identity-oauth',
        title: 'Identity provider (OAuth merge)',
        filename: `${safe}-identity-oauth-merge.cli`,
        content: oauth,
        applyMode: 'merge',
      }),
    );
  }

  areas.push(
    area({
      id: 'virtualization',
      title: 'Virtualization',
      filename: `${safe}-virtualization.yaml`,
      content: virtualizationYaml(a),
    }),
  );

  const operators = operatorsYaml(a);
  if (operators) {
    areas.push(
      area({
        id: 'operators',
        title: 'Operators',
        filename: `${safe}-operators.yaml`,
        content: operators,
      }),
    );
  }

  const oadp = oadpBackupYaml(a);
  if (oadp) {
    areas.push(
      area({
        id: 'oadp-backup',
        title: 'OADP backup',
        filename: `${safe}-oadp-backup.yaml`,
        content: oadp,
        readiness: 'stub',
      }),
    );
  }

  const logging = loggingYaml(a);
  if (logging) {
    areas.push(
      area({
        id: 'logging',
        title: 'Logging',
        filename: `${safe}-logging.yaml`,
        content: logging,
        readiness: 'stub',
      }),
    );
  }

  const golden = goldenImageYaml(a);
  if (golden) {
    areas.push(
      area({
        id: 'golden-images',
        title: 'Golden images',
        filename: `${safe}-golden-images.yaml`,
        content: golden,
      }),
    );
  }

  const nodeConfig = nodeConfigYaml(a);
  if (nodeConfig) {
    areas.push(
      area({
        id: 'node-config',
        title: 'Node config (NTP / kubelet / hugepages)',
        filename: `${safe}-node-config.yaml`,
        content: nodeConfig,
      }),
    );
  }

  const observability = observabilityMergeCommands(derived);
  if (observability) {
    areas.push(
      area({
        id: 'observability',
        title: 'Observability',
        filename: `${safe}-observability-merge.cli`,
        content: observability,
        applyMode: 'merge',
      }),
    );
  }

  const defaultSc = defaultStorageClassMerge(derived);
  if (defaultSc) {
    areas.push(
      area({
        id: 'default-storageclass',
        title: 'Default StorageClass',
        filename: `${safe}-default-storageclass-merge.cli`,
        content: defaultSc,
        applyMode: 'merge',
      }),
    );
  }

  return areas;
}

/** Concatenate all applyable YAML documents (scripts omitted). */
export function renderAllConfigExport(plan: Plan): string {
  const chunks = buildConfigExportAreas(plan)
    .filter(isYamlConfigArea)
    .map((area) => area.content.trimEnd());
  if (chunks.length === 0) return '';
  return chunks.join('\n---\n') + '\n';
}

import { DEFAULT_OCP_VERSION, ocpVersionAtLeast } from '../ocpVersion.ts';

/**
 * Versioned Red Hat documentation links used by field tooltips and the Guide drawer.
 *
 * Conventions (checked against live docs.redhat.com, Nov 2026, OCP 4.20–5.0):
 * - Relative paths → OpenShift Container Platform book under /html/{path}
 * - Absolute https URLs → other products (ODF, MTV, Logging, Assisted, Monitoring,
 *   Workload Availability); may include `{version}` (OCP minor) or pinned
 *   `{mtvVersion}` / `{loggingVersion}` / `{assistedVersion}` / `{waVersion}`
 * - OpenShift 5 moved some chapter slugs (ODF bare metal, MTV planning book,
 *   Node Maintenance). docsUrl() rewrites those; 4.20–4.21 keep the older slugs.
 *
 * Fragment (#…) anchors are preserved by docsUrl(); only the path before # is fetched.
 */

const OCP_DOC_BASE =
  'https://docs.redhat.com/en/documentation/openshift_container_platform';

/** MTV 2.9 docs, used for OpenShift 4.20–4.22 plans. */
export const MTV_DOC_VERSION = '2.9';

/** MTV 5.0 docs and operator channel, used for OpenShift 5 plans. */
export const MTV_DOC_VERSION_OCP5 = '5.0';

/** MTV release that matches the plan's OpenShift version. */
export function mtvDocVersionForOcp(ocpVersion: string): string {
  return ocpVersionAtLeast(ocpVersion || DEFAULT_OCP_VERSION, '5.0')
    ? MTV_DOC_VERSION_OCP5
    : MTV_DOC_VERSION;
}

/** Red Hat OpenShift Logging product version (separate cadence from OCP). */
export const LOGGING_DOC_VERSION = '6.4';

/** Assisted Installer for OpenShift Container Platform (calendar-year product docs). */
export const ASSISTED_DOC_VERSION = '2026';

/**
 * Workload Availability for Red Hat OpenShift docs stream (Node Maintenance Operator).
 * NMO is a rolling-stream Operator; this pin is independent of the plan’s OCP minor.
 */
export const WA_DOC_VERSION = '4.22-0';

/**
 * ODF bare-metal chapter filenames changed in 4.22 (preparing) and 5.0 (deploy).
 * DOC_PATHS keeps the 4.20–4.21 names; this rewrites them for newer releases.
 */
function rewriteMovedProductPaths(version: string, pathPart: string, resolved: string): string {
  if (pathPart === DOC_PATHS.odf && ocpVersionAtLeast(version, '4.22')) {
    resolved = resolved.replace(
      'preparing_to_deploy_openshift_data_foundation',
      'preparing-to-deploy-odf-baremetal_rhodf',
    );
  }
  if (pathPart === DOC_PATHS.odfNetwork && ocpVersionAtLeast(version, '5.0')) {
    resolved = resolved.replace(
      'deploy-using-local-storage-devices-bm',
      'deploy-using-local-storage-devices_local-bare-metal',
    );
  }
  if (
    pathPart === DOC_PATHS.mtv &&
    mtvDocVersionForOcp(version) === MTV_DOC_VERSION_OCP5
  ) {
    resolved = resolved.replace(
      '/html/installing_and_using_the_migration_toolkit_for_virtualization/about-mtv_mtv',
      '/html/planning_your_migration_to_red_hat_openshift_virtualization/index',
    );
  }
  return resolved;
}

/** Build a documentation URL for the selected OCP minor (and related products). */
export function docsUrl(ocpVersion: string, path: string): string {
  const version = ocpVersion || DEFAULT_OCP_VERSION;
  let [pathPart, ...fragParts] = path.split('#');
  const fragment = fragParts.length ? `#${fragParts.join('#')}` : '';

  // OpenShift 5 documents Node Maintenance in the Virtualization book.
  // The Workload Availability 4.22-0 stream stays the link for 4.x plans.
  if (pathPart === DOC_PATHS.nodeMaintenance && ocpVersionAtLeast(version, '5.0')) {
    pathPart = 'virtualization/nodes';
  }

  let resolved: string;
  if (/^https?:\/\//i.test(pathPart)) {
    resolved = pathPart
      .replaceAll('{version}', version)
      .replaceAll('{mtvVersion}', mtvDocVersionForOcp(version))
      .replaceAll('{loggingVersion}', LOGGING_DOC_VERSION)
      .replaceAll('{assistedVersion}', ASSISTED_DOC_VERSION)
      .replaceAll('{waVersion}', WA_DOC_VERSION);
    resolved = rewriteMovedProductPaths(version, pathPart, resolved);
  } else {
    const clean = pathPart.startsWith('/') ? pathPart.slice(1) : pathPart;
    resolved = `${OCP_DOC_BASE}/${version}/html/${clean}`;
  }
  return `${resolved}${fragment}`;
}

/**
 * Catalog of documentation targets.
 * Values are either OCP-relative html paths or absolute product URLs.
 */
export const DOC_PATHS = {
  // Install / bare metal
  bareMetalPrepare: 'installing_on_bare_metal/preparing-to-install-on-bare-metal',
  /** Virt HA / live-migration planning constraints at install time (same book, dedicated section). */
  virtRequirements:
    'installing_on_bare_metal/preparing-to-install-on-bare-metal#bare-metal-cluster-installation-requirements-for-openshift-virtualization_preparing-to-install-on-bare-metal',
  /** Bare-metal installer-provisioned infrastructure (IPI). */
  bareMetalIpi:
    'installing_on_bare_metal/installing-bare-metal-installer-provisioned',
  assistedInstaller:
    'https://docs.redhat.com/en/documentation/assisted_installer_for_openshift_container_platform/{assistedVersion}/html/installing_openshift_container_platform_with_the_assisted_installer/about-ai',
  assisted:
    'installing_an_on-premise_cluster_with_the_agent-based_installer/preparing-to-install-with-agent-based-installer',
  disconnected: 'disconnected_environments/installing-disconnected-environments',
  /** oc-mirror (release and Operator catalog mirroring). */
  ocMirror:
    'disconnected_environments/mirroring-images-by-using-oc-mirror-plugin',

  // OpenShift Virtualization
  virtInstall: 'virtualization/installing',
  virtAbout: 'virtualization/about',
  virtWorkloadDensity:
    'virtualization/postinstallation-configuration#configuring-higher-vm-workload-density',
  virtStorage: 'virtualization/storage',
  virtNetworking: 'virtualization/networking',
  liveMigration: 'virtualization/live-migration',
  virtBackupRestore: 'virtualization/backup-and-restore',
  virtPostInstall: 'virtualization/postinstallation-configuration',

  // Cluster networking (platform)
  multus: 'multiple_networks/understanding-multiple-networks',
  nad: 'multiple_networks/secondary-networks',
  sriov: 'hardware_networks/configuring-sriov-device',
  nmstate: 'kubernetes_nmstate/k8s-nmstate-updating-node-network-config',
  networkPolicy: 'network_security/network-policy',
  adminNetworkPolicy: 'network_security/admin-network-policy',

  // Identity / RBAC
  identity: 'authentication_and_authorization/understanding-identity-provider',
  oauthConfig: 'authentication_and_authorization/understanding-identity-provider',
  rbac: 'authentication_and_authorization/using-rbac',

  // Observability / day-2 operators (some books moved off the OCP set)
  monitoring:
    'https://docs.redhat.com/en/documentation/monitoring_stack_for_red_hat_openshift/{version}/html/configuring_user_workload_monitoring/preparing-to-configure-the-monitoring-stack-uwm',
  logging:
    'https://docs.redhat.com/en/documentation/red_hat_openshift_logging/{loggingVersion}/html-single/about_openshift_logging/index',
  networkObservability: 'network_observability/network-observability-overview',
  nodeMaintenance:
    'https://docs.redhat.com/en/documentation/workload_availability_for_red_hat_openshift/{waVersion}/html/remediation_fencing_and_maintenance/node-maintenance-operator',
  compliance: 'security_and_compliance/compliance-operator',
  descheduler:
    'nodes/controlling-pod-placement-onto-nodes-scheduling#about-the-descheduler',

  /** OpenShift Virtualization Architecture Guide (PDF). */
  virtArchitectureGuide:
    'https://access.redhat.com/sites/default/files/attachments/openshift_virtualization_architecture_guide_v1.0.0.pdf',

  // Upgrades / lifecycle
  clusterUpgrades: 'updating_clusters/understanding-openshift-updates-1',

  // Platform storage concepts
  storageClasses: 'storage/understanding-persistent-storage',
  storageOverview: 'storage/storage-overview',
  oadp: 'backup_and_restore/oadp-application-backup-and-restore',
  metallb: 'ingress_and_load_balancing/load-balancing-with-metallb',
  localStorage:
    'storage/persistent-storage-using-local-storage#persistent-storage-using-local-volumes',
  lvms: 'storage/persistent-storage-using-local-storage#persistent-storage-using-logical-volume-manager-storage',

  /**
   * ODF is a separate product; version usually tracks the OCP minor.
   * Absolute URL so docsUrl substitutes {version}.
   */
  odf: 'https://docs.redhat.com/en/documentation/red_hat_openshift_data_foundation/{version}/html/deploying_openshift_data_foundation_using_bare_metal_infrastructure/preparing_to_deploy_openshift_data_foundation',
  /** ODF Multus / dedicated storage network guidance (same ODF bare-metal book). */
  odfNetwork:
    'https://docs.redhat.com/en/documentation/red_hat_openshift_data_foundation/{version}/html/deploying_openshift_data_foundation_using_bare_metal_infrastructure/deploy-using-local-storage-devices-bm',

  /**
   * MTV is a separate product with its own version line (not OCP minor).
   * Absolute URL so docsUrl substitutes {mtvVersion}.
   */
  mtv: 'https://docs.redhat.com/en/documentation/migration_toolkit_for_virtualization/{mtvVersion}/html/installing_and_using_the_migration_toolkit_for_virtualization/about-mtv_mtv',
} as const;

export type DocPathKey = keyof typeof DOC_PATHS;

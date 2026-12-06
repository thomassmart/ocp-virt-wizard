import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ASSISTED_DOC_VERSION,
  DOC_PATHS,
  LOGGING_DOC_VERSION,
  MTV_DOC_VERSION,
  WA_DOC_VERSION,
  docsUrl,
} from './content/docs.ts';

describe('docsUrl', () => {
  it('builds versioned OCP html URLs for relative paths', () => {
    assert.equal(
      docsUrl('4.20', 'virtualization/installing'),
      'https://docs.redhat.com/en/documentation/openshift_container_platform/4.20/html/virtualization/installing',
    );
  });

  it('preserves URL fragments', () => {
    const url = docsUrl('4.20', 'virtualization/postinstallation-configuration#configuring-higher-vm-workload-density');
    assert.match(url, /postinstallation-configuration#configuring-higher-vm-workload-density$/);
  });

  it('substitutes {version} and pinned product versions in absolute URLs', () => {
    assert.equal(
      docsUrl('4.20', DOC_PATHS.odf),
      'https://docs.redhat.com/en/documentation/red_hat_openshift_data_foundation/4.20/html/deploying_openshift_data_foundation_using_bare_metal_infrastructure/preparing_to_deploy_openshift_data_foundation',
    );
    assert.ok(docsUrl('4.18', DOC_PATHS.mtv).includes(`/migration_toolkit_for_virtualization/${MTV_DOC_VERSION}/`));
    assert.ok(
      docsUrl('5.0', DOC_PATHS.mtv).includes(
        '/migration_toolkit_for_virtualization/5.0/html/planning_your_migration_to_red_hat_openshift_virtualization/index',
      ),
    );
    assert.ok(
      docsUrl('4.22', DOC_PATHS.odf).includes('preparing-to-deploy-odf-baremetal_rhodf'),
    );
    assert.ok(
      docsUrl('4.20', DOC_PATHS.odf).includes('preparing_to_deploy_openshift_data_foundation'),
    );
    assert.ok(
      docsUrl('5.0', DOC_PATHS.odfNetwork).includes(
        'deploy-using-local-storage-devices_local-bare-metal',
      ),
    );
    assert.equal(
      docsUrl('5.0', DOC_PATHS.nodeMaintenance),
      'https://docs.redhat.com/en/documentation/openshift_container_platform/5.0/html/virtualization/nodes',
    );
    assert.ok(
      docsUrl('4.22', DOC_PATHS.monitoring).includes(
        `/monitoring_stack_for_red_hat_openshift/4.22/html/configuring_user_workload_monitoring/`,
      ),
    );
    assert.ok(docsUrl('4.22', DOC_PATHS.logging).includes(`/red_hat_openshift_logging/${LOGGING_DOC_VERSION}/`));
    assert.ok(
      docsUrl('4.22', DOC_PATHS.assistedInstaller).includes(
        `/assisted_installer_for_openshift_container_platform/${ASSISTED_DOC_VERSION}/`,
      ),
    );
    assert.ok(
      docsUrl('4.20', DOC_PATHS.nodeMaintenance).includes(
        `/workload_availability_for_red_hat_openshift/${WA_DOC_VERSION}/`,
      ),
    );
  });

  it('uses current OCP book slugs that replaced moved chapters', () => {
    assert.equal(DOC_PATHS.metallb, 'ingress_and_load_balancing/load-balancing-with-metallb');
    assert.equal(DOC_PATHS.clusterUpgrades, 'updating_clusters/understanding-openshift-updates-1');
    assert.equal(DOC_PATHS.compliance, 'security_and_compliance/compliance-operator');
    assert.match(DOC_PATHS.lvms, /^storage\/persistent-storage-using-local-storage/);
    assert.match(DOC_PATHS.localStorage, /^storage\/persistent-storage-using-local-storage/);
    assert.match(DOC_PATHS.descheduler, /^nodes\/controlling-pod-placement-onto-nodes-scheduling/);
  });

  it('keeps every DOC_PATHS entry non-empty', () => {
    for (const [key, path] of Object.entries(DOC_PATHS)) {
      assert.ok(path.length > 8, key);
    }
  });
});

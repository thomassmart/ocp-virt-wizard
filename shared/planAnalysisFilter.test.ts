import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PlanIssue } from './planAnalysis.ts';
import {
  filterDismissedPlanningIssues,
  getReviewStepStatus,
  visiblePlanningIssues,
} from './planAnalysisFilter.ts';
import { createEmptyPlan } from './planSchema.ts';
import { withVisitedStep } from './stepStatus.ts';

describe('filterDismissedPlanningIssues', () => {
  const issues: PlanIssue[] = [
    { id: 'a', severity: 'warning', message: 'warn a' },
    { id: 'b', severity: 'error', message: 'err b' },
  ];

  it('filters dismissed warnings only', () => {
    const out = filterDismissedPlanningIssues(issues, ['a']);
    assert.deepEqual(out.map((i) => i.id), ['b']);
  });

  it('keeps errors even when id is in dismissed list', () => {
    const out = filterDismissedPlanningIssues(issues, ['b']);
    assert.deepEqual(out.map((i) => i.id), ['a', 'b']);
  });
});

describe('visiblePlanningIssues / getReviewStepStatus', () => {
  it('hides dismissed warnings from Review health', () => {
    let plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.liveMigrationRequired = true;
    plan.answers.rwxAvailable = false;
    // lm-no-rwx is a warning
    const before = visiblePlanningIssues(plan);
    assert.ok(before.some((i) => i.id === 'lm-no-rwx'));

    plan = {
      ...plan,
      dismissedPlanningIssueIds: before
        .filter((i) => i.severity === 'warning')
        .map((i) => i.id),
    };
    const after = visiblePlanningIssues(plan);
    assert.equal(
      after.some((i) => i.severity === 'warning'),
      false,
    );
  });

  it('returns error status when conflicts remain', () => {
    const plan = createEmptyPlan('t');
    plan.answers.clusterNetworkCidr = '192.168.1.0/24'; // overlaps default machine CIDR
    assert.equal(getReviewStepStatus(plan), 'error');
  });

  it('returns warning when only warnings remain', () => {
    const plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.liveMigrationRequired = true;
    plan.answers.rwxAvailable = false;
    assert.equal(getReviewStepStatus(plan), 'warning');
  });

  it('returns success when clean and visited', () => {
    let plan = createEmptyPlan('t');
    plan.answers.customerName = 'Acme';
    plan.answers.platform = 'baremetal';
    plan.answers.topologyMode = 'standard';
    plan.answers.controlPlaneCount = 3;
    plan.answers.workerCount = 3;
    plan.answers.liveMigrationRequired = false;
    plan.answers.storageProvider = 'lvm';
    plan.answers.rwxAvailable = false;
    plan.answers.uefiBoot = true;
    plan.answers.cpuHomogeneous = true;
    plan.answers.raidMode = 'jbod';
    plan.answers.nicsPerNode = 2;
    plan.answers.nicBondingPlanned = true;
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
    ];
    plan.answers.identityProvider = 'htpasswd';
    plan.answers.defaultVmNetworkModel = 'multus';
    plan.answers.expectedVmCount = 2;
    plan.answers.localDiskPerNodeGiB = 120;
    plan.answers.rhcosDiskMinGiB = 120;
    plan.answers.vmSnapshotsInScope = false;
    plan.answers.disconnectedInstall = false;
    // Dismiss residual soft warnings so health can go clean
    const residual = visiblePlanningIssues(plan).filter((i) => i.severity === 'warning');
    plan = {
      ...plan,
      dismissedPlanningIssueIds: residual.map((i) => i.id),
    };
    assert.equal(visiblePlanningIssues(plan).length, 0);
    plan = withVisitedStep(plan, 'review');
    assert.equal(getReviewStepStatus(plan), 'success');
  });
});

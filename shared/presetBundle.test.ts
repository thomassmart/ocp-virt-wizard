import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyPresetBundleToAnswers,
  presetBundleForTopology,
  topologyPresetLabel,
} from './presetBundle.ts';
import { createDefaultAnswers } from './planSchema.ts';

describe('presetBundle', () => {
  it('labels topology presets for Review banner', () => {
    assert.equal(topologyPresetLabel('standard'), 'Standard HA');
    assert.equal(topologyPresetLabel('sno'), 'Single-node (SNO)');
  });

  it('applies virt/obs defaults from topology preset in basic mode', () => {
    const base = createDefaultAnswers();
    const bundled = applyPresetBundleToAnswers(base, 'sno');
    assert.equal(bundled.storageProvider, 'lvm');
    assert.equal(bundled.liveMigrationRequired, false);
    assert.equal(bundled.userWorkloadMonitoring, true);
  });

  it('standard preset keeps verified CSI and live migration', () => {
    const preset = presetBundleForTopology('standard');
    assert.equal(preset.storageProvider, 'verified-csi');
    assert.equal(preset.liveMigrationRequired, true);
    assert.equal(preset.mtvMigrationInScope, true);
  });
});

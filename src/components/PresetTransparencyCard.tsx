import { Alert } from '@patternfly/react-core';
import { assumedDefaultsSummary, topologyPresetLabel } from '@shared/presetBundle';
import { usePlan } from '../hooks/usePlan';

interface Props {
  className?: string;
}

/** Shows preset bundle assumptions when Advanced is off. */
export function PresetTransparencyCard({ className }: Props) {
  const { plan } = usePlan();
  if (plan.showAdvanced) return null;

  const rows = assumedDefaultsSummary(plan.answers);
  const summary = rows.map((r) => `${r.label}: ${r.value}`).join('; ');

  return (
    <Alert
      variant="info"
      isInline
      title={`${topologyPresetLabel(plan.answers.topologyMode)} preset — what is assumed`}
      className={className}
    >
      <p className="pf-v6-u-mb-sm">
        With <strong>Advanced</strong> off, these values apply automatically (virtualization,
        observability, and lifecycle steps are hidden):
      </p>
      <p>{summary}</p>
    </Alert>
  );
}

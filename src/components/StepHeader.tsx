import { Label, Title } from '@patternfly/react-core';
import type { ReactNode } from 'react';

export interface StepHeaderProps {
  /** 1-based step number shown in the outlined circle. */
  index: number;
  title: string;
  labels?: ReactNode;
  /** Extra content after the title (e.g. completion icon). */
  titleAddon?: ReactNode;
}

export function StepHeader({
  index,
  title,
  labels,
  titleAddon,
}: StepHeaderProps) {
  return (
    <header className="planner-step-header">
      <div className="planner-step-header__title-row">
        <span className="planner-step-index" aria-hidden="true">
          {index}
        </span>
        <span className="pf-v6-u-screen-reader">Step {index}</span>
        <Title headingLevel="h2" size="2xl" className="planner-step-title">
          {title}
          {titleAddon}
        </Title>
      </div>
      {labels && <div className="planner-step-labels">{labels}</div>}
    </header>
  );
}

export function AdvancedHiddenLabel() {
  return (
    <Label color="orange" isCompact>
      Advanced fields hidden
    </Label>
  );
}

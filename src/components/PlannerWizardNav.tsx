import {
  WizardNav,
  WizardNavItem,
  isWizardParentStep,
  isWizardSubStep,
  type CustomWizardNavFunction,
  type WizardStepType,
} from '@patternfly/react-core';
import { AngleDownIcon } from '@patternfly/react-icons';
import { css } from '@patternfly/react-styles';
import wizardStyles from '@patternfly/react-styles/css/components/Wizard/wizard';
import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react';
import {
  getWizardNavPhaseId,
  WIZARD_NAV_PHASES,
  type WizardNavPhaseId,
} from '../lib/wizardSteps';

function renderWizardNavItem(
  step: WizardStepType,
  steps: WizardStepType[],
  activeStep: WizardStepType,
  goToStepByIndex: (index: number) => void,
): ReactNode {
  if (isWizardSubStep(step) || step.isHidden) {
    return null;
  }

  if (isWizardParentStep(step)) {
    let firstSubStepIndex: number | undefined;
    let hasActiveChild = false;

    const subNavItems = step.subStepIds?.map((subStepId) => {
      const subStep = steps.find((candidate) => candidate.id === subStepId);
      if (!subStep || subStep.isHidden) {
        return null;
      }
      if (firstSubStepIndex === undefined) {
        firstSubStepIndex = subStep.index;
      }
      if (activeStep?.id === subStep.id) {
        hasActiveChild = true;
      }
      return (
        <WizardNavItem
          key={String(subStep.id)}
          id={subStep.id}
          content={subStep.name}
          isCurrent={activeStep?.id === subStep.id}
          isDisabled={subStep.isDisabled}
          isVisited={subStep.isVisited}
          stepIndex={subStep.index}
          onClick={() => goToStepByIndex(subStep.index)}
          status={subStep.status}
        />
      );
    });

    const hasEnabledChildren = Children.toArray(subNavItems).some(
      (child) => isValidElement(child) && !(child.props as { isDisabled?: boolean }).isDisabled,
    );
    const parentIndex = firstSubStepIndex ?? step.index;

    return (
      <WizardNavItem
        key={String(step.id)}
        id={step.id}
        content={step.name}
        isExpandable={step.isExpandable}
        isCurrent={hasActiveChild}
        isDisabled={!hasEnabledChildren || step.isDisabled}
        isVisited={step.isVisited}
        stepIndex={parentIndex}
        onClick={() => goToStepByIndex(parentIndex)}
        status={step.status}
      >
        <WizardNav isInnerList>{subNavItems}</WizardNav>
      </WizardNavItem>
    );
  }

  return (
    <WizardNavItem
      key={String(step.id)}
      id={step.id}
      content={step.name}
      isCurrent={activeStep?.id === step.id}
      isDisabled={step.isDisabled}
      isVisited={step.isVisited}
      stepIndex={step.index}
      onClick={() => goToStepByIndex(step.index)}
      status={step.status}
    />
  );
}

const ALL_EXPANDED: Record<WizardNavPhaseId, boolean> = {
  plan: true,
  validate: true,
  execute: true,
};

interface PlannerWizardNavBodyProps {
  isNavExpanded: boolean;
  steps: WizardStepType[];
  activeStep: WizardStepType;
  goToStepByIndex: (index: number) => void;
}

function PlannerWizardNavBody({
  isNavExpanded,
  steps,
  activeStep,
  goToStepByIndex,
}: PlannerWizardNavBodyProps) {
  const [expanded, setExpanded] = useState(ALL_EXPANDED);
  const activePhase = getWizardNavPhaseId(String(activeStep.id));

  useEffect(() => {
    setExpanded((prev) => (prev[activePhase] ? prev : { ...prev, [activePhase]: true }));
  }, [activePhase]);

  const topLevel = steps.filter((step) => !isWizardSubStep(step) && !step.isHidden);
  const groups = WIZARD_NAV_PHASES.map((phase) => ({
    ...phase,
    steps: topLevel.filter((step) => getWizardNavPhaseId(String(step.id)) === phase.id),
  })).filter((group) => group.steps.length > 0);

  return (
    <nav
      className={css(wizardStyles.wizardNav, isNavExpanded && wizardStyles.modifiers.expanded)}
      aria-label="POC pre-req steps"
    >
      <div className="planner-wizard-nav-groups">
        {groups.map((group) => {
          const titleId = `planner-wizard-nav-${group.id}`;
          const listId = `${titleId}-list`;
          const isGroupExpanded = expanded[group.id];
          return (
            <section
              key={group.id}
              className={css(
                'planner-wizard-nav-group',
                isGroupExpanded && 'planner-wizard-nav-group--expanded',
              )}
              aria-labelledby={titleId}
            >
              <button
                type="button"
                className="planner-wizard-nav-group__toggle"
                aria-expanded={isGroupExpanded}
                aria-controls={listId}
                onClick={() =>
                  setExpanded((prev) => ({ ...prev, [group.id]: !prev[group.id] }))
                }
              >
                <span className="planner-wizard-nav-group__title" id={titleId}>
                  {group.title}
                </span>
                <AngleDownIcon className="planner-wizard-nav-group__toggle-icon" />
              </button>
              <div id={listId} hidden={!isGroupExpanded} inert={!isGroupExpanded || undefined}>
                <WizardNav isInnerList aria-label={`${group.title} steps`}>
                  {group.steps.map((step) =>
                    renderWizardNavItem(step, steps, activeStep, goToStepByIndex),
                  )}
                </WizardNav>
              </div>
            </section>
          );
        })}
      </div>
    </nav>
  );
}

export const plannerWizardNav: CustomWizardNavFunction = (
  isExpanded,
  steps,
  activeStep,
  goToStepByIndex,
) => (
  <PlannerWizardNavBody
    isNavExpanded={isExpanded}
    steps={steps}
    activeStep={activeStep}
    goToStepByIndex={goToStepByIndex}
  />
);

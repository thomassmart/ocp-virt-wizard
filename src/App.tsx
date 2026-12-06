import {
  Alert,
  AlertActionCloseButton,
  AlertVariant,
  Brand,
  Button,
  Drawer,
  DrawerContent,
  DrawerContentBody,
  List,
  ListItem,
  Masthead,
  MastheadBrand,
  MastheadContent,
  MastheadLogo,
  MastheadMain,
  Page,
  PageSection,
  Toolbar,
  ToolbarContent,
  ToolbarGroup,
  ToolbarItem,
  Wizard,
  WizardFooter,
  WizardFooterWrapper,
  WizardStep,
} from '@patternfly/react-core';
import { useEffect, useRef } from 'react';
import { ALL_SECTIONS } from '@shared/content';
import type { SectionDef } from '@shared/content/types';
import { filterVisibleSections } from '@shared/wizardVisibility';
import { getSectionStatus, isStepComplete } from '@shared/stepStatus';
import { getReviewStepStatus } from '@shared/planAnalysisFilter';
import { getPrerequisitesStepStatus } from '@shared/prerequisites';
import { GuideDrawerPanel } from './components/GuideDrawer';
import { PlanToolbar } from './components/PlanToolbar';
import { PlannerBreadcrumbs } from './components/PlannerBreadcrumbs';
import { SectionForm } from './components/SectionForm';
import { ReviewStep } from './components/ReviewStep';
import { PrerequisitesStep } from './components/PrerequisitesStep';
import { ConfigExportStep } from './components/ConfigExportStep';
import { DiagramsStep } from './components/DiagramsStep';
import { PresentView } from './components/PresentView';
import { QuickStartStep } from './components/QuickStartStep';
import { LldStep } from './components/LldStep';
import { AiPromptsStep } from './components/AiPromptsStep';
import { PlanProvider, usePlan } from './hooks/usePlan';
import { plannerWizardNav } from './components/PlannerWizardNav';
import { wizardLeafStartIndex } from './lib/wizardSteps';

function firstWizardStepId(sections: SectionDef[]): string {
  const first = sections[0];
  if (!first) return 'engagement';
  return first.subsections?.[0]?.id ?? first.id;
}

function renderSectionStep(section: SectionDef, plan: ReturnType<typeof usePlan>['plan']) {
  if (!filterVisibleSections([section], plan.answers, plan.showAdvanced).length) {
    return null;
  }

  if (section.subsections?.length) {
    const visibleSubs = filterVisibleSections(
      [section],
      plan.answers,
      plan.showAdvanced,
    )[0]?.subsections;
    if (!visibleSubs?.length) return null;
    return (
      <WizardStep
        key={section.id}
        id={section.id}
        name={section.title}
        isExpandable
        status={getSectionStatus(section, plan)}
        steps={visibleSubs.map((sub) => (
          <WizardStep
            key={sub.id}
            id={sub.id}
            name={sub.title}
            status={getSectionStatus(sub, plan)}
          >
            <SectionForm section={sub} />
          </WizardStep>
        ))}
      />
    );
  }

  return (
    <WizardStep
      key={section.id}
      id={section.id}
      name={section.title}
      status={getSectionStatus(section, plan)}
    >
      <SectionForm section={section} />
    </WizardStep>
  );
}

function PlannerApp() {
  const {
    plan,
    statusMessage,
    setStatusMessage,
    savePlan,
    saving,
    saveStatus,
    saveError,
    clearSaveError,
    analysisIssues,
    dismissAnalysisIssues,
    markStepVisited,
    setActiveWizardStepId,
    activeWizardStepId,
    wizardJumpNonce,
    presentMode,
    readOnly,
  } = usePlan();

  const saveAlertRef = useRef<HTMLDivElement>(null);
  const analysisAlertRef = useRef<HTMLDivElement>(null);
  const visibleSections = filterVisibleSections(
    ALL_SECTIONS,
    plan.answers,
    plan.showAdvanced,
  );
  const initialStepId = firstWizardStepId(visibleSections);
  // Remount (Advanced / visibility / jump) must keep the current leaf; only a new
  // plan identity should force startIndex back to the first step.
  const planIdForWizardRef = useRef(plan.id);
  const planJustChanged = planIdForWizardRef.current !== plan.id;
  if (planJustChanged) {
    planIdForWizardRef.current = plan.id;
  }
  const wizardStartIndex =
    activeWizardStepId && (!planJustChanged || wizardJumpNonce > 0)
      ? wizardLeafStartIndex(activeWizardStepId, plan.answers, plan.showAdvanced)
      : 1;

  useEffect(() => {
    setActiveWizardStepId(initialStepId);
    markStepVisited(initialStepId);
  }, [plan.id, initialStepId, markStepVisited, setActiveWizardStepId]);

  useEffect(() => {
    if (saveStatus === 'error' && saveError) {
      saveAlertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      saveAlertRef.current?.focus();
    }
  }, [saveStatus, saveError]);

  useEffect(() => {
    if (analysisIssues.length > 0) {
      analysisAlertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      analysisAlertRef.current?.focus();
    }
  }, [analysisIssues]);

  const errorCount = analysisIssues.filter((i) => i.severity === 'error').length;
  const warningCount = analysisIssues.length - errorCount;
  const analysisVariant =
    errorCount > 0 ? AlertVariant.danger : AlertVariant.warning;

  const header = (
    <Masthead className="planner-masthead">
      <MastheadMain>
        <MastheadBrand>
          <MastheadLogo href="/" className="planner-brand-link">
            <Brand
              src="/wizard-hat.svg"
              alt="OpenShift Virt POC Wizard"
              className="planner-brand-mark"
            />
            <span className="planner-brand-text">
              <span className="planner-brand-product">OpenShift</span>
              <span className="planner-brand-name">Virt POC Wizard</span>
            </span>
          </MastheadLogo>
        </MastheadBrand>
      </MastheadMain>
      <MastheadContent>
        <Toolbar id="planner-toolbar" className="planner-masthead-toolbar" isFullHeight>
          <ToolbarContent>
            <ToolbarGroup align={{ default: 'alignEnd' }} variant="action-group">
              <ToolbarItem className="planner-masthead-plan-item">
                <PlanToolbar />
              </ToolbarItem>
            </ToolbarGroup>
          </ToolbarContent>
        </Toolbar>
      </MastheadContent>
    </Masthead>
  );

  const hasAlerts =
    (saveStatus === 'error' && Boolean(saveError)) ||
    analysisIssues.length > 0 ||
    Boolean(statusMessage);

  return (
    <Page masthead={header} className="planner-page" isContentFilled>
      {hasAlerts && (
        <PageSection className="planner-alerts-section" isFilled={false}>
          {saveStatus === 'error' && saveError && (
            <div ref={saveAlertRef} tabIndex={-1}>
              <Alert
                variant={AlertVariant.danger}
                title={`Save error: ${saveError}`}
                isInline
                className="pf-v6-u-mb-md"
                actionClose={<AlertActionCloseButton onClose={clearSaveError} />}
              />
            </div>
          )}
          {analysisIssues.length > 0 && (
            <div ref={analysisAlertRef} tabIndex={-1}>
              <Alert
                variant={analysisVariant}
                title={
                  errorCount > 0
                    ? `Plan saved — ${errorCount} conflict${errorCount === 1 ? '' : 's'}${
                        warningCount
                          ? `, ${warningCount} warning${warningCount === 1 ? '' : 's'}`
                          : ''
                      }`
                    : `Plan saved — ${warningCount} planning warning${warningCount === 1 ? '' : 's'}`
                }
                isInline
                className="pf-v6-u-mb-md"
                actionClose={<AlertActionCloseButton onClose={dismissAnalysisIssues} />}
              >
                <p className="pf-v6-u-mb-sm">
                  Save succeeded. Resolve these before install day — they do not block saving.
                </p>
                <List>
                  {analysisIssues.map((issue) => (
                    <ListItem key={issue.id}>
                      {issue.severity === 'error' ? 'Conflict: ' : ''}
                      {issue.message}
                    </ListItem>
                  ))}
                </List>
              </Alert>
            </div>
          )}
          {statusMessage && (
            <Alert
              variant={AlertVariant.info}
              title={statusMessage}
              isInline
              className="pf-v6-u-mb-md"
              actionClose={
                <AlertActionCloseButton onClose={() => setStatusMessage(null)} />
              }
            />
          )}
        </PageSection>
      )}
      <PageSection className="planner-main-section" isFilled>
        <div className="planner-breadcrumbs-bar">
          <PlannerBreadcrumbs />
        </div>
        {readOnly && (
          <Alert variant={AlertVariant.warning} isInline title="Read-only shared plan" className="pf-v6-u-mb-md">
            This plan was opened from a share link. Editing and saving are disabled.
          </Alert>
        )}
        {presentMode ? (
          <PresentView />
        ) : (
        <Drawer
          isExpanded={plan.showGuide}
          isInline
          position="end"
          onExpand={() => undefined}
          className="planner-guide-drawer"
        >
          <DrawerContent panelContent={<GuideDrawerPanel />}>
            <DrawerContentBody className="planner-guide-drawer__body">
              <div className="planner-wizard-wrap">
                <Wizard
                  key={`${plan.id}-${plan.showAdvanced}-${visibleSections.length}-${wizardJumpNonce}`}
                  startIndex={wizardStartIndex}
                  height="100%"
                  nav={plannerWizardNav}
                  navAriaLabel="POC pre-req steps"
                  shouldFocusContent
                  onStepChange={(_event, currentStep) => {
                    const currentId = String(currentStep.id);
                    setActiveWizardStepId(currentId);
                    markStepVisited(currentId);
                  }}
                  footer={(activeStep, onNext, onBack, onClose) => {
                    const stepId = String(activeStep.id);
                    const isLastExecuteStep = stepId === 'ai-prompts';
                    const isFirst = activeStep.index === 1;
                    if (isLastExecuteStep) {
                      return (
                        <WizardFooterWrapper>
                          <Button
                            variant="secondary"
                            onClick={async (event) => {
                              const ok = await savePlan({ quiet: true, markSavedStepId: stepId });
                              if (ok) await onBack(event);
                            }}
                            isDisabled={isFirst || saving}
                            isLoading={saving}
                          >
                            Back
                          </Button>
                        </WizardFooterWrapper>
                      );
                    }
                    return (
                      <WizardFooter
                        activeStep={activeStep}
                        onNext={async (event) => {
                          const ok = await savePlan({ quiet: true, markSavedStepId: stepId });
                          if (ok) await onNext(event);
                        }}
                        onBack={async (event) => {
                          const ok = await savePlan({ quiet: true, markSavedStepId: stepId });
                          if (ok) await onBack(event);
                        }}
                        onClose={onClose}
                        isCancelHidden
                        isNextDisabled={saving}
                        isBackDisabled={isFirst || saving}
                        nextButtonText="Save & Next"
                        nextButtonProps={{ isLoading: saving }}
                        backButtonProps={{ isLoading: saving }}
                      />
                    );
                  }}
                >
                  {filterVisibleSections(ALL_SECTIONS, plan.answers, plan.showAdvanced).map(
                    (section) => renderSectionStep(section, plan),
                  )}
                  <WizardStep
                    id="review"
                    name="Review"
                    status={getReviewStepStatus(plan)}
                  >
                    <ReviewStep />
                  </WizardStep>
                  <WizardStep
                    id="prerequisites"
                    name="Pre-requisites"
                    status={getPrerequisitesStepStatus(plan)}
                  >
                    <PrerequisitesStep />
                  </WizardStep>
                  <WizardStep
                    id="quick-start"
                    name="Quick Start"
                    status={isStepComplete(plan, 'quick-start') ? 'success' : 'default'}
                  >
                    <QuickStartStep />
                  </WizardStep>
                  <WizardStep
                    id="config-export"
                    name="Configuration export"
                    status={isStepComplete(plan, 'config-export') ? 'success' : 'warning'}
                  >
                    <ConfigExportStep />
                  </WizardStep>
                  <WizardStep
                    id="diagrams"
                    name="Diagrams"
                    status={isStepComplete(plan, 'diagrams') ? 'success' : 'default'}
                  >
                    <DiagramsStep />
                  </WizardStep>
                  <WizardStep
                    id="lld"
                    name="LLD"
                    status={isStepComplete(plan, 'lld') ? 'success' : 'default'}
                  >
                    <LldStep />
                  </WizardStep>
                  <WizardStep
                    id="ai-prompts"
                    name="AI prompts"
                    status={isStepComplete(plan, 'ai-prompts') ? 'success' : 'default'}
                  >
                    <AiPromptsStep />
                  </WizardStep>
                </Wizard>
              </div>
            </DrawerContentBody>
          </DrawerContent>
        </Drawer>
        )}
      </PageSection>
    </Page>
  );
}

export default function App() {
  return (
    <PlanProvider>
      <PlannerApp />
    </PlanProvider>
  );
}

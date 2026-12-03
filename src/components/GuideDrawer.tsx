import {
  DrawerActions,
  DrawerCloseButton,
  DrawerHead,
  DrawerPanelBody,
  DrawerPanelContent,
  DrawerPanelDescription,
  Label,
  Title,
} from '@patternfly/react-core';
import { ExternalLinkAltIcon } from '@patternfly/react-icons';
import {
  getStepGuide,
  guidePill,
  type GuidePillDef,
  type StepGuide,
  type StepGuideFieldEntry,
  type StepGuideOptionEntry,
} from '@shared/content/guide';
import { resolveLeafStepId } from '../lib/wizardSteps';
import { usePlan } from '../hooks/usePlan';

function GuidePills({ pills }: { pills: GuidePillDef[] }) {
  if (!pills.length) return null;
  return (
    <div className="planner-guide-pills" aria-label="Guide labels">
      {pills.map((pill) => (
        <Label key={`${pill.id}:${pill.label}`} color={pill.color} isCompact>
          {pill.label}
        </Label>
      ))}
    </div>
  );
}

function comingFromPill(bias: StepGuide['bias']): GuidePillDef {
  if (bias === 'vmware') return guidePill('coming-from', 'Coming from VMware');
  if (bias === 'hyperv') return guidePill('coming-from', 'Coming from Hyper-V');
  return guidePill('coming-from');
}

function translationFor(
  fromVMware: string | undefined,
  fromHyperV: string | undefined,
  bias: StepGuide['bias'],
): string | null {
  if (bias === 'vmware') return fromVMware ?? null;
  if (bias === 'hyperv') return fromHyperV ?? null;
  const parts = [
    fromVMware ? `VMware: ${fromVMware}` : null,
    fromHyperV ? `Hyper-V: ${fromHyperV}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : null;
}

function OptionBlock({
  option,
  bias,
}: {
  option: StepGuideOptionEntry;
  bias: StepGuide['bias'];
}) {
  const alias = translationFor(option.fromVMware, option.fromHyperV, bias);
  return (
    <li className="planner-guide-option">
      <div className="planner-guide-option__title">
        <strong>{option.label}</strong>
        {option.badge && (
          <Label isCompact color="blue">
            {option.badge}
          </Label>
        )}
        {option.disabled && (
          <Label isCompact color="grey">
            Unavailable
          </Label>
        )}
      </div>
      <p className="planner-guide-field__detail">{option.detail}</p>
      {alias && (
        <div className="planner-guide-field__alias">
          <GuidePills pills={[comingFromPill(bias)]} />
          <p className="pf-v6-u-color-200">{alias}</p>
        </div>
      )}
    </li>
  );
}

function FieldBlock({ field, guide }: { field: StepGuideFieldEntry; guide: StepGuide }) {
  const translation =
    field.options && field.options.length > 0
      ? null
      : translationFor(field.fromVMware, field.fromHyperV, guide.bias);

  return (
    <li className="planner-guide-field">
      <div className="planner-guide-field__head">
        <strong className="planner-guide-field__label">{field.label}</strong>
        <GuidePills pills={field.pills} />
      </div>
      {field.unlockedBySelection && (
        <p className="planner-guide-field__unlocked pf-v6-u-color-200">
          Appears because of your current selection — complete this on the form.
        </p>
      )}
      <p className="planner-guide-field__detail">{field.detail}</p>
      {translation && (
        <div className="planner-guide-field__alias">
          <GuidePills pills={[comingFromPill(guide.bias)]} />
          <p className="pf-v6-u-color-200">{translation}</p>
        </div>
      )}
      {field.options && field.options.length > 0 && (
        <ul className="planner-guide-option-list">
          {field.options.map((opt) => (
            <OptionBlock key={opt.value} option={opt} bias={guide.bias} />
          ))}
        </ul>
      )}
      {field.docsHref && (
        <p className="planner-guide-field__docs">
          <a href={field.docsHref} target="_blank" rel="noopener noreferrer">
            Documentation <ExternalLinkAltIcon />
          </a>
        </p>
      )}
    </li>
  );
}

export function GuideDrawerPanel() {
  const { plan, activeWizardStepId, setShowGuide } = usePlan();
  const stepId = resolveLeafStepId(
    activeWizardStepId || 'engagement',
    plan.answers,
    plan.showAdvanced,
  );
  const guide = getStepGuide(stepId, plan.answers, plan.showAdvanced);

  return (
    <DrawerPanelContent
      className="planner-guide-panel"
      widths={{ default: 'width_33', lg: 'width_33', xl: 'width_25' }}
      minSize="18rem"
      defaultSize="24rem"
      isResizable
    >
      <DrawerHead>
        <Title headingLevel="h2" size="lg">
          {guide.title}
        </Title>
        <DrawerPanelDescription>Guide</DrawerPanelDescription>
        <DrawerActions>
          <DrawerCloseButton onClick={() => setShowGuide(false)} />
        </DrawerActions>
      </DrawerHead>
      <DrawerPanelBody className="planner-guide-panel__body">
        <section className="planner-guide-section">
          <div className="planner-guide-section__head">
            <GuidePills pills={[guidePill('good-to-know')]} />
            <Title headingLevel="h3" size="md">
              Why this step
            </Title>
          </div>
          {guide.overview.split(/\n\n+/).map((para) => (
            <p key={para.slice(0, 48)} className="pf-v6-u-color-200 planner-guide-overview-para">
              {para}
            </p>
          ))}
        </section>

        {guide.incumbentTip && (
          <section className="planner-guide-section planner-guide-section--tip">
            <GuidePills
              pills={[guidePill('coming-from', guide.incumbentTip.title)]}
            />
            <p className="planner-guide-tip__body pf-v6-u-color-200">
              {guide.incumbentTip.body}
            </p>
          </section>
        )}

        <section className="planner-guide-section">
          <Title headingLevel="h3" size="md" className="pf-v6-u-mb-sm">
            On this page
          </Title>
          {guide.fields.length === 0 ? (
            <p className="pf-v6-u-color-200">
              {plan.showAdvanced
                ? 'No fields on this step — see the overview above.'
                : 'Only assumed defaults are active. Turn on Advanced to reveal more fields, or read the overview above.'}
            </p>
          ) : (
            <ul className="planner-guide-field-list">
              {guide.fields.map((field) => (
                <FieldBlock key={field.id} field={field} guide={guide} />
              ))}
            </ul>
          )}
        </section>

        {guide.primaryDocsHref && (
          <section className="planner-guide-section planner-guide-section--footer">
            <a href={guide.primaryDocsHref} target="_blank" rel="noopener noreferrer">
              Open Red Hat docs for this topic <ExternalLinkAltIcon />
            </a>
          </section>
        )}
      </DrawerPanelBody>
    </DrawerPanelContent>
  );
}

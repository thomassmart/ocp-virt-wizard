import {
  Button,
  Divider,
  Dropdown,
  DropdownItem,
  DropdownList,
  Label,
  MenuToggle,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalVariant,
  Switch,
  TextArea,
  TextInput,
  Toolbar,
  ToolbarContent,
  ToolbarGroup,
  ToolbarItem,
} from '@patternfly/react-core';
import { EllipsisVIcon, SaveIcon } from '@patternfly/react-icons';
import { useEffect, useRef, useState } from 'react';
import { PLAN_TEMPLATES } from '@shared/planTemplates';
import { api, type PlanSummary } from '../lib/api';
import { usePlan } from '../hooks/usePlan';

export function PlanToolbar() {
  const {
    plan,
    setPlanName,
    setShowAdvanced,
    setShowGuide,
    savePlan,
    newPlan,
    newPlanFromTemplate,
    loadPlan,
    importPlanJson,
    exportPlanJson,
    saving,
    dirty,
    setStatusMessage,
    presentMode,
    setPresentMode,
    readOnly,
  } = usePlan();

  const [menuOpen, setMenuOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loadOpen) {
      api.listPlans().then(setPlans).catch(() => setPlans([]));
    }
  }, [loadOpen]);

  const closeMenu = () => setMenuOpen(false);

  const downloadExport = () => {
    const json = exportPlanJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plan.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'plan'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Plan JSON exported');
    closeMenu();
  };

  const applyImport = () => {
    try {
      const parsed = JSON.parse(importText);
      importPlanJson(parsed);
      setImportOpen(false);
      setImportText('');
      setImportError(null);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e));
    }
  };

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      importPlanJson(JSON.parse(text));
      setStatusMessage(`Imported ${file.name}`);
    } catch (e) {
      setStatusMessage(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <>
      <Toolbar id="plan-toolbar" className="planner-plan-toolbar" isFullHeight>
        <ToolbarContent>
          <ToolbarGroup variant="filter-group" className="planner-plan-name-group">
            <ToolbarItem className="planner-mode-switches-item" alignSelf="center">
              <div className="planner-mode-switches" role="group" aria-label="Plan display modes">
                <Switch
                  id="advanced-switch"
                  label="Advanced"
                  isChecked={plan.showAdvanced}
                  onChange={(_e, checked) => setShowAdvanced(checked)}
                />
                <Switch
                  id="guide-switch"
                  label="Guide"
                  isChecked={plan.showGuide}
                  onChange={(_e, checked) => setShowGuide(checked)}
                />
              </div>
            </ToolbarItem>
            <ToolbarItem alignSelf="center">
              <TextInput
                value={plan.name}
                onChange={(_e, v) => setPlanName(v)}
                aria-label="Plan name"
                className="planner-plan-name"
                isDisabled={readOnly}
              />
            </ToolbarItem>
            {dirty && (
              <ToolbarItem alignSelf="center">
                <Label color="orange" isCompact>
                  Unsaved
                </Label>
              </ToolbarItem>
            )}
          </ToolbarGroup>
          <ToolbarGroup variant="action-group" align={{ default: 'alignEnd' }}>
            <ToolbarItem>
              <Button
                variant="primary"
                icon={<SaveIcon />}
                onClick={() => void savePlan()}
                isLoading={saving}
                isDisabled={saving || readOnly}
              >
                Save
              </Button>
            </ToolbarItem>
            <ToolbarItem>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onFile(f);
                  e.target.value = '';
                }}
              />
              <Dropdown
                isOpen={menuOpen}
                onOpenChange={setMenuOpen}
                popperProps={{ position: 'right' }}
                toggle={(toggleRef) => (
                  <MenuToggle
                    ref={toggleRef}
                    variant="plain"
                    onClick={() => setMenuOpen(!menuOpen)}
                    aria-label="Plan actions"
                    icon={<EllipsisVIcon />}
                  />
                )}
              >
                <DropdownList>
                  <DropdownItem key="present" component="div">
                    <Switch
                      id="present-switch"
                      label="Present"
                      isChecked={presentMode}
                      onChange={(_e, checked) => {
                        setPresentMode(checked);
                        closeMenu();
                      }}
                    />
                  </DropdownItem>
                  <Divider />
                  <DropdownItem
                    key="new"
                    onClick={() => {
                      closeMenu();
                      void newPlan().catch((e) => setStatusMessage(String(e)));
                    }}
                  >
                    New plan
                  </DropdownItem>
                  {PLAN_TEMPLATES.map((template) => (
                    <DropdownItem
                      key={template.id}
                      onClick={() => {
                        closeMenu();
                        void newPlanFromTemplate(template.id).catch((e) =>
                          setStatusMessage(String(e)),
                        );
                      }}
                    >
                      New from: {template.label}
                    </DropdownItem>
                  ))}
                  <DropdownItem
                    key="load"
                    onClick={() => {
                      closeMenu();
                      setLoadOpen(true);
                    }}
                  >
                    Load…
                  </DropdownItem>
                  <DropdownItem key="export" onClick={downloadExport}>
                    Export JSON
                  </DropdownItem>
                  <DropdownItem
                    key="import"
                    onClick={() => {
                      closeMenu();
                      setImportOpen(true);
                      setImportError(null);
                    }}
                  >
                    Import JSON…
                  </DropdownItem>
                  <DropdownItem
                    key="file"
                    onClick={() => {
                      closeMenu();
                      fileRef.current?.click();
                    }}
                  >
                    Import from file…
                  </DropdownItem>
                </DropdownList>
              </Dropdown>
            </ToolbarItem>
          </ToolbarGroup>
        </ToolbarContent>
      </Toolbar>

      <Modal
        variant={ModalVariant.medium}
        isOpen={loadOpen}
        onClose={() => setLoadOpen(false)}
      >
        <ModalHeader title="Load saved plan" />
        <ModalBody>
          {plans.length === 0 ? (
            <p>No saved plans on the server yet.</p>
          ) : (
            <ul className="pf-v6-c-list">
              {plans.map((p) => (
                <li key={p.id} className="pf-v6-u-mb-sm">
                  <Button
                    variant="link"
                    isInline
                    onClick={() => {
                      void loadPlan(p.id).then(() => setLoadOpen(false));
                    }}
                  >
                    {p.name}
                  </Button>
                  <span className="pf-v6-u-ml-sm pf-v6-u-color-200 pf-v6-u-font-size-sm">
                    updated {new Date(p.updatedAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="link" onClick={() => setLoadOpen(false)}>
            Close
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        variant={ModalVariant.large}
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
      >
        <ModalHeader title="Import plan JSON" />
        <ModalBody>
          <p className="pf-v6-u-mb-md">Paste an exported plan JSON document.</p>
          <TextArea
            value={importText}
            onChange={(_e, v) => setImportText(v)}
            rows={16}
            aria-label="Plan JSON"
          />
          {importError && <p className="pf-v6-u-danger-color-100">{importError}</p>}
        </ModalBody>
        <ModalFooter>
          <Button onClick={applyImport}>Import</Button>
          <Button variant="link" onClick={() => setImportOpen(false)}>
            Cancel
          </Button>
        </ModalFooter>
      </Modal>
    </>
  );
}

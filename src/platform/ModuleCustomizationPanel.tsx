import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { ModuleServiceId } from '../modules/moduleRegistry';
import {
  BlueprintModuleCustomizationDto,
  CustomModuleFieldSchemaDto,
  CustomWorkflowStatusSchemaDto,
  moduleCustomizationClient,
} from './experienceClients';

interface ModuleCustomizationPanelProps {
  moduleId: ModuleServiceId;
  initialCustomization?: BlueprintModuleCustomizationDto | null;
  onSaved: (next: BlueprintModuleCustomizationDto) => void;
}

export const ModuleCustomizationPanel: React.FC<ModuleCustomizationPanelProps> = ({
  moduleId,
  initialCustomization,
  onSaved,
}) => {
  const [draft, setDraft] = useState<BlueprintModuleCustomizationDto | null>(
    initialCustomization || null
  );
  const [loading, setLoading] = useState(!initialCustomization);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Quick-add status inputs
  const [newStatusLabel, setNewStatusLabel] = useState('');
  const [newStatusTone, setNewStatusTone] = useState<CustomWorkflowStatusSchemaDto['tone']>('teal');

  // Quick-add custom field inputs
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomModuleFieldSchemaDto['type']>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    moduleCustomizationClient
      .getCustomization(moduleId)
      .then((res) => {
        if (active && res?.customization) {
          setDraft(res.customization);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [moduleId]);

  if (loading || !draft) {
    return (
      <div className="p-8 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/90 dark:bg-[#0b204d]/75 text-center text-xs text-slate-500 dark:text-sky-200/75">
        Loading module customization schema...
      </div>
    );
  }

  const handleAddStatus = () => {
    const label = newStatusLabel.trim();
    if (!label) return;
    const id = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!id || draft.workflowStatuses.some((s) => s.id === id)) return;
    setDraft({
      ...draft,
      workflowStatuses: [
        ...draft.workflowStatuses,
        { id, label, tone: newStatusTone, isTerminal: false },
      ],
    });
    setNewStatusLabel('');
  };

  const handleAddField = () => {
    const label = newFieldLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key || draft.customFields.some((f) => f.key === key)) return;
    const options =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;
    setDraft({
      ...draft,
      customFields: [
        ...draft.customFields,
        {
          key,
          label,
          type: newFieldType,
          required: newFieldRequired,
          options,
          placeholder: `Enter ${label.toLowerCase()}...`,
        },
      ],
    });
    setNewFieldLabel('');
    setNewFieldOptions('');
    setNewFieldRequired(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await moduleCustomizationClient.saveCustomization(moduleId, draft);
      setDraft(res.customization);
      onSaved(res.customization);
      setStatusMsg({
        tone: 'ok',
        text: `Saved customization for ${res.customization.displayNameOverride}. Changes are now active across this module.`,
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'err',
        text: err?.message || 'Unable to save module customization.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await moduleCustomizationClient.resetCustomization(moduleId);
      setDraft(res.customization);
      onSaved(res.customization);
      setStatusMsg({
        tone: 'ok',
        text: 'Restored module schema and terminology to factory defaults.',
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'err',
        text: err?.message || 'Unable to reset customization.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid={`module-customization-panel-${moduleId}`}
      className="space-y-4 text-xs text-slate-900 dark:text-sky-50"
    >
      {/* Top Save Bar */}
      <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="w-4 h-4 text-[#FF6B1A]" />
          <div>
            <div className="font-bold text-sm text-slate-950 dark:text-white">
              Deep Module Customization Studio
            </div>
            <div className="text-[11px] text-slate-500 dark:text-sky-200/75">
              Customize labels, record prefixes, workflow stages, custom fields, SLA &amp; maker-checker thresholds per tenant.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 bg-white dark:bg-[#071636] text-slate-700 dark:text-sky-100 font-semibold hover:border-red-400 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="sz-btn-corenge inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Customization'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs ${
            statusMsg.tone === 'ok'
              ? 'border-teal-300/70 dark:border-teal-400/30 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
              : 'border-red-300/70 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/40 text-red-700 dark:text-red-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Identity, Terminology & Numbering */}
        <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/75 space-y-3">
          <div className="font-bold uppercase tracking-wider text-[11px] text-[#FF6B1A] dark:text-[#FF8542]">
            1. Terminology &amp; Record Numbering
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-600 dark:text-sky-200/80">Module Display Title</span>
              <input
                type="text"
                value={draft.displayNameOverride}
                onChange={(e) => setDraft({ ...draft, displayNameOverride: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-600 dark:text-sky-200/80">Module Subtitle / Mission</span>
              <input
                type="text"
                value={draft.descriptionOverride}
                onChange={(e) => setDraft({ ...draft, descriptionOverride: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Singular Record Label</span>
              <input
                type="text"
                value={draft.recordSingularLabel}
                onChange={(e) => setDraft({ ...draft, recordSingularLabel: e.target.value })}
                placeholder="e.g. Deal, Ticket, Case"
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Plural Record Label</span>
              <input
                type="text"
                value={draft.recordPluralLabel}
                onChange={(e) => setDraft({ ...draft, recordPluralLabel: e.target.value })}
                placeholder="e.g. Deals, Tickets, Cases"
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Record Code Prefix</span>
              <input
                type="text"
                maxLength={10}
                value={draft.codePrefix}
                onChange={(e) => setDraft({ ...draft, codePrefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono uppercase"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Default Currency</span>
              <select
                value={draft.defaultCurrency}
                onChange={(e) => setDraft({ ...draft, defaultCurrency: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono"
              >
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'CHF'].map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* 2. Governance, SLA & Workspace Layout */}
        <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/75 space-y-3">
          <div className="font-bold uppercase tracking-wider text-[11px] text-teal-600 dark:text-teal-300">
            2. Governance Guardrails &amp; Layout Preferences
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">
                Auto-Approval Threshold (INR, 0 = off)
              </span>
              <input
                type="number"
                min={0}
                value={draft.governance.approvalThresholdINR}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    governance: {
                      ...draft.governance,
                      approvalThresholdINR: Math.max(0, Number(e.target.value || 0)),
                    },
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">SLA Target (Hours)</span>
              <input
                type="number"
                min={1}
                max={720}
                value={draft.governance.slaTargetHours}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    governance: {
                      ...draft.governance,
                      slaTargetHours: Math.max(1, Number(e.target.value || 24)),
                    },
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636] font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Table Density</span>
              <select
                value={draft.viewPreferences.tableDensity}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    viewPreferences: {
                      ...draft.viewPreferences,
                      tableDensity: e.target.value as 'compact' | 'comfortable',
                    },
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact Dense</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600 dark:text-sky-200/80">Default Landing Tab</span>
              <select
                value={draft.viewPreferences.defaultView}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    viewPreferences: {
                      ...draft.viewPreferences,
                      defaultView: e.target.value as any,
                    },
                  })
                }
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              >
                <option value="records">Records Table</option>
                <option value="features">Feature Controls</option>
                <option value="approvals">Approval Gates</option>
                <option value="handoffs">Cross-Module Handoffs</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.governance.autoEmitCrossModuleEvents}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    governance: {
                      ...draft.governance,
                      autoEmitCrossModuleEvents: e.target.checked,
                    },
                  })
                }
                className="accent-[#FF6B1A]"
              />
              <span>Auto-emit cross-module sync events</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.viewPreferences.showKpiStrip}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    viewPreferences: {
                      ...draft.viewPreferences,
                      showKpiStrip: e.target.checked,
                    },
                  })
                }
                className="accent-[#FF6B1A]"
              />
              <span>Display executive KPI strip</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.viewPreferences.showWorkbench}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    viewPreferences: {
                      ...draft.viewPreferences,
                      showWorkbench: e.target.checked,
                    },
                  })
                }
                className="accent-[#FF6B1A]"
              />
              <span>Display quick-action domain workbench</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.governance.requireOwnerAssignment}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    governance: {
                      ...draft.governance,
                      requireOwnerAssignment: e.target.checked,
                    },
                  })
                }
                className="accent-[#FF6B1A]"
              />
              <span>Require assignee / owner on creation</span>
            </label>
          </div>
        </div>

        {/* 3. Custom Workflow Status Pipeline */}
        <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/75 space-y-3">
          <div className="font-bold uppercase tracking-wider text-[11px] text-[#FF6B1A] dark:text-[#FF8542]">
            3. Custom Workflow Statuses ({draft.workflowStatuses.length})
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {draft.workflowStatuses.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10px] text-slate-500 dark:text-sky-200/70">
                    {st.id}
                  </span>
                  <span className="font-semibold truncate">{st.label}</span>
                  <span className="text-[10px] font-mono text-teal-600 dark:text-teal-300">
                    ({st.tone})
                  </span>
                </div>
                {draft.workflowStatuses.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        workflowStatuses: draft.workflowStatuses.filter((x) => x.id !== st.id),
                      })
                    }
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                    aria-label={`Remove status ${st.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newStatusLabel}
              onChange={(e) => setNewStatusLabel(e.target.value)}
              placeholder="Add status (e.g. QA Review)"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
            />
            <select
              value={newStatusTone}
              onChange={(e) => setNewStatusTone(e.target.value as any)}
              className="px-2 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
            >
              <option value="neutral">Neutral</option>
              <option value="amber">Amber</option>
              <option value="teal">Teal</option>
              <option value="corenge">Corenge</option>
              <option value="crimson">Crimson</option>
            </select>
            <button
              type="button"
              onClick={handleAddStatus}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 font-semibold hover:border-[#FF6B1A] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        {/* 4. Dynamic Custom Fields Schema */}
        <div className="p-4 rounded-xl border border-blue-200/80 dark:border-sky-300/20 bg-white/95 dark:bg-[#0b204d]/75 space-y-3">
          <div className="font-bold uppercase tracking-wider text-[11px] text-teal-600 dark:text-teal-300">
            4. Dynamic Custom Fields ({draft.customFields.length})
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {draft.customFields.length === 0 ? (
              <div className="text-slate-500 dark:text-sky-200/70 py-2">
                No custom fields added yet. Add industry-specific fields (e.g., GSTIN, Batch No, Region, License Tier).
              </div>
            ) : (
              draft.customFields.map((fld) => (
                <div
                  key={fld.key}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-blue-200/70 dark:border-sky-300/15 bg-blue-50/40 dark:bg-[#071636]/75"
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{fld.label}</span>
                    <span className="ml-2 font-mono text-[10px] text-slate-500 dark:text-sky-200/70">
                      {fld.key} · {fld.type}
                      {fld.required ? ' · required' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        customFields: draft.customFields.filter((x) => x.key !== fld.key),
                      })
                    }
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                    aria-label={`Remove field ${fld.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <input
              type="text"
              value={newFieldLabel}
              onChange={(e) => setNewFieldLabel(e.target.value)}
              placeholder="Field label (e.g. Region)"
              className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
            />
            <select
              value={newFieldType}
              onChange={(e) => setNewFieldType(e.target.value as any)}
              className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
            >
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="currency">Currency</option>
              <option value="date">Date</option>
              <option value="select">Dropdown</option>
              <option value="boolean">Checkbox</option>
            </select>
            <label className="sm:col-span-2 flex items-center gap-1 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={newFieldRequired}
                onChange={(e) => setNewFieldRequired(e.target.checked)}
                className="accent-[#FF6B1A]"
              />
              Req
            </label>
            <button
              type="button"
              onClick={handleAddField}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/25 font-semibold hover:border-[#FF6B1A] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
            {newFieldType === 'select' && (
              <input
                type="text"
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
                placeholder="Comma-separated options (e.g. North, South, West, East)"
                className="sm:col-span-12 px-2.5 py-1.5 rounded-lg border border-blue-200/80 dark:border-sky-300/20 bg-white dark:bg-[#071636]"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

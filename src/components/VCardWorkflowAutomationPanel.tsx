import React, { useState } from 'react';
import {
  CheckCircle2,
  Contact2,
  Mail,
  MessageSquare,
  Palette,
  Play,
  Plus,
  Trash2,
  Workflow,
} from 'lucide-react';
import { CustomerProfile360, SalesPipelineStage } from '../types';
import {
  BusinessVCardStandardConfig,
  CRM_STATUS_STAGE_OPTIONS,
  StaffVCardProfile,
  VCardDeliveryChannel,
  VCardNamedTemplatePreset,
  VCardWorkflowExecutionRecord,
  VCardWorkflowRule,
} from '../utils/staffVCardEngine';
import { VCardTemplateEditorTab } from './VCardTemplateEditorTab';

interface VCardWorkflowAutomationPanelProps {
  tenantId: string;
  businessName?: string;
  accentColor: string;
  contrastTextOnAccent: string;
  rules: VCardWorkflowRule[];
  logs: VCardWorkflowExecutionRecord[];
  staffCards: StaffVCardProfile[];
  customers: CustomerProfile360[];
  standard: BusinessVCardStandardConfig;
  presets: VCardNamedTemplatePreset[];
  onUpdatePresets: (next: VCardNamedTemplatePreset[]) => void;
  onStandardSaved: (next: BusinessVCardStandardConfig) => void;
  onCreateRule: (rule: Omit<VCardWorkflowRule, 'id' | 'tenantId' | 'triggerCount'>) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onTestRuleOnCustomer: (customerId: string, stage: SalesPipelineStage, statusLabel: string) => void;
}

const CHANNEL_LABELS: Record<VCardDeliveryChannel, string> = {
  email_and_whatsapp: 'Email & WhatsApp',
  email: 'Email',
  whatsapp: 'WhatsApp',
};

export const VCardWorkflowAutomationPanel: React.FC<VCardWorkflowAutomationPanelProps> = ({
  tenantId,
  businessName = 'Succezo Enterprise',
  accentColor,
  contrastTextOnAccent,
  rules,
  logs,
  staffCards,
  customers,
  standard,
  presets,
  onUpdatePresets,
  onStandardSaved,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onTestRuleOnCustomer,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'rules' | 'template_editor'>('rules');
  const [ruleName, setRuleName] = useState(
    'Send executive digital VCard on status change to Meeting Scheduled'
  );
  const [selectedStage, setSelectedStage] = useState<SalesPipelineStage>('discovery');
  const [selectedChannel, setSelectedChannel] =
    useState<VCardDeliveryChannel>('email_and_whatsapp');
  const [selectedStaffCardId, setSelectedStaffCardId] = useState<string>('assigned_curator');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('workspace_standard');
  const [sampleCustomerId, setSampleCustomerId] = useState<string>(customers[0]?.id || '');

  const activeRulesCount = rules.filter((r) => r.enabled).length;
  const totalDispatches = rules.reduce((sum, r) => sum + (r.triggerCount || 0), 0);
  const meetingRule = rules.find((r) => r.triggerStage === 'discovery' && r.enabled);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedOption =
      CRM_STATUS_STAGE_OPTIONS.find((opt) => opt.stage === selectedStage) ||
      CRM_STATUS_STAGE_OPTIONS[1];
    onCreateRule({
      name:
        ruleName.trim() ||
        `Send digital VCard on status change to ${matchedOption.label}`,
      triggerStage: matchedOption.stage,
      triggerStatusLabel: matchedOption.label,
      deliveryChannel: selectedChannel,
      targetStaffCardId: selectedStaffCardId,
      templatePresetId: selectedPresetId,
      enabled: true,
    });
    setRuleName('');
  };

  return (
    <div data-testid="vcard-workflow-automation-panel" className="space-y-5">
      {/* Sub-Tab Bar: Workflow Rules vs Template Editor */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            type="button"
            data-testid="crm-vcard-subtab-rules"
            onClick={() => setActiveSubTab('rules')}
            style={
              activeSubTab === 'rules'
                ? { backgroundColor: accentColor, color: contrastTextOnAccent, borderColor: accentColor }
                : undefined
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === 'rules'
                ? ''
                : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            <span>Workflow Rules</span>
          </button>

          <button
            type="button"
            data-testid="crm-vcard-subtab-template-editor"
            onClick={() => setActiveSubTab('template_editor')}
            style={
              activeSubTab === 'template_editor'
                ? { backgroundColor: accentColor, color: contrastTextOnAccent, borderColor: accentColor }
                : undefined
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activeSubTab === 'template_editor'
                ? ''
                : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Template Editor</span>
          </button>
        </div>

        <div className="text-[11px] font-mono text-neutral-500 flex items-center gap-3">
          <span>Active Standard: {standard.templateId} · {standard.layoutDensity} · QR {standard.qrSize.toUpperCase()}</span>
        </div>
      </div>

      {activeSubTab === 'template_editor' ? (
        <VCardTemplateEditorTab
          tenantId={tenantId}
          businessName={businessName}
          accentColor={accentColor}
          contrastTextOnAccent={contrastTextOnAccent}
          staffCards={staffCards}
          standard={standard}
          presets={presets}
          onUpdatePresets={onUpdatePresets}
          onStandardSaved={onStandardSaved}
        />
      ) : (
        <>
          {/* KPI Header Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] font-mono uppercase text-neutral-500">
                Active VCard Triggers
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                {activeRulesCount} / {rules.length}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                Automated status-driven rules
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] font-mono uppercase text-neutral-500">
                Timeline VCards Logged
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-1">
                {Math.max(totalDispatches, logs.length)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                Recorded to CustomerTimelineEvent
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <div className="text-[10px] font-mono uppercase text-neutral-500">
                Meeting Scheduled Trigger
              </div>
              <div className="text-sm font-bold text-neutral-950 dark:text-white mt-2 flex items-center gap-1.5">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    meetingRule ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
                  }`}
                />
                <span>{meetingRule ? 'Armed (Discovery / Meeting)' : 'Paused'}</span>
              </div>
              <div className="text-[11px] text-neutral-500 mt-1">
                Auto-dispatches curator digital card
              </div>
            </div>
          </div>

          {/* Main Two-Column Rule Builder & Active Rules */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Rule Creation Form */}
            <form
              data-testid="create-vcard-workflow-form"
              onSubmit={handleSubmit}
              className="xl:col-span-5 p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3.5 text-xs"
            >
              <div className="pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Workflow className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <span>Configure Trigger Rule</span>
                </h3>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Automatically distribute a standardized staff digital vCard whenever a lead status advances.
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                  Rule Name
                </label>
                <input
                  type="text"
                  data-testid="vcard-workflow-name-input"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="e.g. Send digital VCard to lead on status change to Meeting Scheduled"
                  className="w-full px-3 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    On Lead Status Change To
                  </label>
                  <select
                    data-testid="vcard-workflow-stage-select"
                    value={selectedStage}
                    onChange={(e) => setSelectedStage(e.target.value as SalesPipelineStage)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                  >
                    {CRM_STATUS_STAGE_OPTIONS.map((opt) => (
                      <option key={opt.stage} value={opt.stage}>
                        {opt.label} ({opt.stage})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Delivery Channel
                  </label>
                  <select
                    data-testid="vcard-workflow-channel-select"
                    value={selectedChannel}
                    onChange={(e) => setSelectedChannel(e.target.value as VCardDeliveryChannel)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                  >
                    <option value="email_and_whatsapp">Email &amp; WhatsApp</option>
                    <option value="email">Email Only</option>
                    <option value="whatsapp">WhatsApp Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Staff Digital VCard Sender
                  </label>
                  <select
                    data-testid="vcard-workflow-staff-select"
                    value={selectedStaffCardId}
                    onChange={(e) => setSelectedStaffCardId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                  >
                    <option value="assigned_curator">Assigned Lead Curator (Auto-Match)</option>
                    {staffCards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} — {c.designation}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Card Template Preset
                  </label>
                  <select
                    data-testid="vcard-workflow-preset-select"
                    value={selectedPresetId}
                    onChange={(e) => setSelectedPresetId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-950 dark:text-white"
                  >
                    <option value="workspace_standard">Live Workspace Standard</option>
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  data-testid="add-vcard-workflow-rule-btn"
                  style={{ backgroundColor: accentColor, color: contrastTextOnAccent }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Workflow Rule</span>
                </button>
              </div>
            </form>

        {/* Active Trigger Rules List + Live Test Simulator */}
        <div className="xl:col-span-7 space-y-4">
          <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Contact2 className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <span>Dynamic VCard Distribution Rules</span>
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Rules execute immediately on Kanban drop, Grid status update, Bulk advance, or AI Stage confirmation.
                </p>
              </div>

              {customers.length > 0 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <select
                    value={sampleCustomerId || customers[0]?.id}
                    onChange={(e) => setSampleCustomerId(e.target.value)}
                    className="px-2 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-white max-w-[160px]"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="run-vcard-workflow-test-btn"
                    onClick={() => {
                      const targetId = sampleCustomerId || customers[0]?.id;
                      if (targetId) {
                        onTestRuleOnCustomer(targetId, 'discovery', 'Meeting Scheduled');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-white hover:border-neutral-400 font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3" style={{ color: accentColor }} />
                    <span>Trigger Meeting Scheduled</span>
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  data-testid={`vcard-workflow-rule-${rule.id}`}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-2">
                      <span>{rule.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-neutral-500">
                      <span>
                        Trigger: {rule.triggerStatusLabel} ({rule.triggerStage})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {rule.deliveryChannel === 'whatsapp' ? (
                          <MessageSquare className="w-3 h-3" />
                        ) : (
                          <Mail className="w-3 h-3" />
                        )}
                        {CHANNEL_LABELS[rule.deliveryChannel]}
                      </span>
                      <span>
                        Template:{' '}
                        {presets.find((p) => p.id === rule.templatePresetId)?.name ||
                          'Live Workspace Standard'}
                      </span>
                      <span className="tabular-nums">Fired: {rule.triggerCount}×</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`toggle-vcard-workflow-rule-${rule.id}`}
                      onClick={() => onToggleRule(rule.id)}
                      className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                        rule.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-neutral-100 dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={`Delete workflow rule ${rule.name}`}
                      className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {rules.length === 0 && (
                <div className="py-6 text-center text-xs text-neutral-500">
                  No VCard workflow rules configured. Create one using the form on the left.
                </div>
              )}
            </div>
          </section>

          {/* Automated Timeline Dispatch Log */}
          <section
            data-testid="vcard-workflow-execution-log"
            className="p-4 sm:p-5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <h4 className="text-xs font-bold uppercase font-mono text-neutral-600 dark:text-neutral-400">
                Automated CustomerTimelineEvent Dispatch Ledger
              </h4>
              <span className="text-[11px] font-mono tabular-nums text-neutral-500">
                {logs.length} dispatches
              </span>
            </div>

            {logs.length === 0 ? (
              <div className="py-5 text-center text-xs text-neutral-500">
                Move any lead to <span className="font-mono">Meeting Scheduled (discovery)</span> or click{' '}
                <span className="font-mono">Trigger Meeting Scheduled</span> to log the first automated VCard dispatch.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-56 overflow-y-auto text-xs">
                {logs.slice(0, 15).map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {log.customerName} ← {log.staffName}&apos;s VCard
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">
                        {log.ruleName} · via {CHANNEL_LABELS[log.channel]}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-[10px] text-neutral-500 shrink-0">
                      {new Date(log.triggeredAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

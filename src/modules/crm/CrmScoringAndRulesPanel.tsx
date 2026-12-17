import React, { useEffect, useState } from 'react';
import { GitMerge, History, Plus, Save, SlidersHorizontal, Trash2, Users } from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import type { CrmAssignmentRule, CrmMergeAuditEntry, CrmScoringConfig } from './crmTypes';

interface CrmScoringAndRulesPanelProps {
  tenantId: string;
  scoringConfig?: CrmScoringConfig;
  assignmentRules: CrmAssignmentRule[];
  mergeHistory: CrmMergeAuditEntry[];
  onRefresh: () => Promise<void> | void;
  onNotify: (tone: 'success' | 'error' | 'warning', message: string) => void;
}

export const CrmScoringAndRulesPanel: React.FC<CrmScoringAndRulesPanelProps> = ({
  tenantId,
  scoringConfig,
  assignmentRules,
  mergeHistory,
  onRefresh,
  onNotify,
}) => {
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingRule, setSavingRule] = useState(false);

  const [weights, setWeights] = useState({
    profileCompleteness: scoringConfig?.weights.profileCompleteness ?? 30,
    businessDomain: scoringConfig?.weights.businessDomain ?? 25,
    consentVerified: scoringConfig?.weights.consentVerified ?? 25,
    engagementSignal: scoringConfig?.weights.engagementSignal ?? 20,
  });
  const [decay, setDecay] = useState({
    enabled: scoringConfig?.decay.enabled ?? true,
    graceDays: scoringConfig?.decay.graceDays ?? 14,
    pointsPerWeek: scoringConfig?.decay.pointsPerWeek ?? 5,
    maxDecayPoints: scoringConfig?.decay.maxDecayPoints ?? 30,
  });
  const [suppression, setSuppression] = useState({
    suppressNoConsent: scoringConfig?.suppression.suppressNoConsent ?? false,
    suppressDisqualified: scoringConfig?.suppression.suppressDisqualified ?? true,
    suppressedDomainsText: (scoringConfig?.suppression.suppressedDomains || []).join(', '),
    competitorKeywordsText: (scoringConfig?.suppression.competitorKeywords || []).join(', '),
  });
  const [qualificationThreshold, setQualificationThreshold] = useState(
    scoringConfig?.qualificationThreshold ?? 70
  );

  const [newRule, setNewRule] = useState({
    name: '',
    priority: 25,
    targetEntity: 'both' as 'lead' | 'account' | 'both',
    territoryContains: '',
    industryContains: '',
    minLeadScore: '',
    assignToOwner: '',
    assignToTeam: '',
  });

  useEffect(() => {
    if (!scoringConfig) return;
    setWeights(scoringConfig.weights);
    setDecay(scoringConfig.decay);
    setSuppression({
      suppressNoConsent: scoringConfig.suppression.suppressNoConsent,
      suppressDisqualified: scoringConfig.suppression.suppressDisqualified,
      suppressedDomainsText: scoringConfig.suppression.suppressedDomains.join(', '),
      competitorKeywordsText: scoringConfig.suppression.competitorKeywords.join(', '),
    });
    setQualificationThreshold(scoringConfig.qualificationThreshold);
  }, [scoringConfig]);

  const totalWeight =
    weights.profileCompleteness +
    weights.businessDomain +
    weights.consentVerified +
    weights.engagementSignal;

  const handleSaveScoringConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await authorizedFetch('/api/services/crm/scoring-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          weights,
          decay,
          suppression: {
            suppressNoConsent: suppression.suppressNoConsent,
            suppressDisqualified: suppression.suppressDisqualified,
            suppressedDomains: suppression.suppressedDomainsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            competitorKeywords: suppression.competitorKeywordsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          },
          qualificationThreshold,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Failed to save scoring configuration.');
        return;
      }
      onNotify(
        'success',
        `Scoring rules updated and ${data.rescoredLeadCount ?? 0} lead(s) rescored live.`
      );
      await onRefresh();
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRule.name.trim() || !newRule.assignToOwner.trim()) return;
    setSavingRule(true);
    try {
      const res = await authorizedFetch('/api/services/crm/assignment-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantId },
        body: JSON.stringify({
          name: newRule.name,
          priority: Number(newRule.priority) || 50,
          targetEntity: newRule.targetEntity,
          territoryContains: newRule.territoryContains || undefined,
          industryContains: newRule.industryContains || undefined,
          minLeadScore: newRule.minLeadScore ? Number(newRule.minLeadScore) : undefined,
          assignToOwner: newRule.assignToOwner,
          assignToTeam: newRule.assignToTeam || 'Relationship Desk',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify('error', data?.error || 'Unable to create assignment rule.');
        return;
      }
      setNewRule({
        name: '',
        priority: 25,
        targetEntity: 'both',
        territoryContains: '',
        industryContains: '',
        minLeadScore: '',
        assignToOwner: '',
        assignToTeam: '',
      });
      onNotify('success', `Territory routing rule "${data.rule?.name}" saved.`);
      await onRefresh();
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    setSavingRule(true);
    try {
      const res = await authorizedFetch(`/api/services/crm/assignment-rules/${ruleId}`, {
        method: 'DELETE',
        headers: { 'X-Tenant-ID': tenantId },
      });
      if (res.ok) {
        onNotify('success', 'Territory assignment rule removed.');
        await onRefresh();
      }
    } finally {
      setSavingRule(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="crm-scoring-rules-panel">
      {/* Configurable Lead Scoring, Decay & Suppression */}
      <form
        onSubmit={handleSaveScoringConfig}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
              Configurable Lead Scoring, Inactivity Decay &amp; Suppression Rules
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes immediately re-score all active leads with transparent factor attribution.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              Factor Total: {totalWeight} pts
            </span>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-3.5 py-2 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingConfig ? 'Rescoring...' : 'Save & Rescore All Leads'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Weights */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              1. Scoring Factor Weights
            </div>
            {(
              [
                { key: 'profileCompleteness', label: 'Profile Completeness' },
                { key: 'businessDomain', label: 'Business Email Domain' },
                { key: 'consentVerified', label: 'Verified Consent' },
                { key: 'engagementSignal', label: 'Source / Engagement Signal' },
              ] as const
            ).map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {weights[item.key]} pts
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={weights[item.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-indigo-600"
                />
              </div>
            ))}
            <div className="pt-1 flex items-center justify-between text-xs">
              <span className="text-slate-700 dark:text-slate-300">Qualification Threshold</span>
              <input
                type="number"
                min={20}
                max={95}
                value={qualificationThreshold}
                onChange={(e) => setQualificationThreshold(Number(e.target.value))}
                className="w-20 px-2 py-1 text-right font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Decay */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              2. Inactivity Scoring Decay
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={decay.enabled}
                onChange={(e) => setDecay((p) => ({ ...p, enabled: e.target.checked }))}
              />
              Enable automatic score decay on inactive leads
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 block">Grace Days</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={decay.graceDays}
                  onChange={(e) => setDecay((p) => ({ ...p, graceDays: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 block">Pts / Week</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={decay.pointsPerWeek}
                  onChange={(e) => setDecay((p) => ({ ...p, pointsPerWeek: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 block">Max Decay</span>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={decay.maxDecayPoints}
                  onChange={(e) => setDecay((p) => ({ ...p, maxDecayPoints: Number(e.target.value) }))}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Leads idle longer than {decay.graceDays} days lose {decay.pointsPerWeek} pts/week (up to -
              {decay.maxDecayPoints} pts).
            </p>
          </div>

          {/* Suppression */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              3. Score Suppression Rules
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={suppression.suppressDisqualified}
                onChange={(e) =>
                  setSuppression((p) => ({ ...p, suppressDisqualified: e.target.checked }))
                }
              />
              Zero score when lead is Disqualified
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={suppression.suppressNoConsent}
                onChange={(e) =>
                  setSuppression((p) => ({ ...p, suppressNoConsent: e.target.checked }))
                }
              />
              Suppress leads lacking verified consent
            </label>
            <label className="space-y-1 block text-xs">
              <span className="text-slate-500 block">Suppressed Email Domains (comma-separated)</span>
              <input
                type="text"
                value={suppression.suppressedDomainsText}
                onChange={(e) =>
                  setSuppression((p) => ({ ...p, suppressedDomainsText: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="space-y-1 block text-xs">
              <span className="text-slate-500 block">Competitor / Block Keywords</span>
              <input
                type="text"
                value={suppression.competitorKeywordsText}
                onChange={(e) =>
                  setSuppression((p) => ({ ...p, competitorKeywordsText: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
          </div>
        </div>
      </form>

      {/* Territory & Account/Lead Assignment Rules */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            Territory &amp; Account Assignment Rules
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Priority-ordered routing evaluated automatically on lead capture, account creation, and 1-click Auto-Assign.
          </p>
        </div>

        <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            placeholder="Rule Name *"
            value={newRule.name}
            onChange={(e) => setNewRule((p) => ({ ...p, name: e.target.value }))}
            className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sm:col-span-2"
          />
          <input
            type="text"
            placeholder="Territory contains (e.g. North)"
            value={newRule.territoryContains}
            onChange={(e) => setNewRule((p) => ({ ...p, territoryContains: e.target.value }))}
            className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          />
          <input
            type="text"
            required
            placeholder="Assign Owner email *"
            value={newRule.assignToOwner}
            onChange={(e) => setNewRule((p) => ({ ...p, assignToOwner: e.target.value }))}
            className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          />
          <input
            type="text"
            placeholder="Team / Pod"
            value={newRule.assignToTeam}
            onChange={(e) => setNewRule((p) => ({ ...p, assignToTeam: e.target.value }))}
            className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
          />
          <button
            type="submit"
            disabled={savingRule}
            className="px-3 py-2 rounded-md bg-slate-900 dark:bg-indigo-600 text-white text-xs font-medium flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Rule
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 pr-3 font-medium">Pri</th>
                <th className="py-2 pr-3 font-medium">Rule Name</th>
                <th className="py-2 pr-3 font-medium">Scope</th>
                <th className="py-2 pr-3 font-medium">Match Criteria</th>
                <th className="py-2 pr-3 font-medium">Assigned Owner &amp; Team</th>
                <th className="py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {assignmentRules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                    #{rule.priority}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                    {rule.name}
                  </td>
                  <td className="py-2.5 pr-3 font-mono uppercase text-slate-500">
                    {rule.targetEntity}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">
                    {[
                      rule.territoryContains ? `Territory ~ "${rule.territoryContains}"` : '',
                      rule.industryContains ? `Industry ~ "${rule.industryContains}"` : '',
                      rule.source ? `Source = ${rule.source}` : '',
                      rule.minLeadScore ? `Score >= ${rule.minLeadScore}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Fallback (All)'}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {rule.assignToOwner}
                    </div>
                    <div className="text-[11px] text-slate-500">{rule.assignToTeam}</div>
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      disabled={savingRule}
                      onClick={() => void handleDeleteRule(rule.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Duplicate Merge Audit History */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-600" />
            Duplicate Merge Audit History
          </h3>
          <span className="text-xs font-mono text-slate-500">{mergeHistory.length} event(s)</span>
        </div>

        {mergeHistory.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
            <GitMerge className="w-4 h-4 text-slate-400" />
            <span>No duplicate merges committed yet. Preview &amp; merge a duplicate lead to populate audit history.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {mergeHistory.map((entry) => (
              <div key={entry.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="font-medium text-slate-900 dark:text-white">
                    Merged <span className="font-mono">{entry.duplicateLeadCode}</span> →{' '}
                    <span className="font-mono">{entry.primaryLeadCode}</span>{' '}
                    <span className="font-mono text-indigo-600">({entry.confidencePercent}% confidence)</span>
                  </div>
                  <div className="text-slate-500">
                    {entry.matchReason} · {entry.reason}
                  </div>
                  {entry.fieldResolutionSummary.length > 0 && (
                    <div className="text-[11px] font-mono text-slate-400">
                      Fields: {entry.fieldResolutionSummary.join(' | ')}
                    </div>
                  )}
                </div>
                <div className="text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                  <div>{entry.mergedBy}</div>
                  <div>{new Date(entry.mergedAt).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

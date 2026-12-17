import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  LmsBillingState,
  LmsGamificationState,
  LmsLeaderboardEntry,
  LmsLearnerProfile,
  LmsPlanTier,
} from '../types';
import { LMS_BADGES } from '../data/defaultLmsData';
import { getEffectivePlanTier, getLevelForXp } from '../utils/lmsEngine';

interface LmsGamificationHubProps {
  gamification: LmsGamificationState;
  profile: LmsLearnerProfile;
  billing: LmsBillingState;
  leaderboard: LmsLeaderboardEntry[];
  avgQuizScore: number;
  totalHours: number;
  onLogDailyCheckIn: () => void;
  checkedInToday: boolean;
  accentColor: string;
}

export const LmsGamificationHub: React.FC<LmsGamificationHubProps> = ({
  gamification,
  profile,
  billing,
  leaderboard,
  avgQuizScore,
  totalHours,
  onLogDailyCheckIn,
  checkedInToday,
  accentColor,
}) => {
  const [segmentBy, setSegmentBy] = useState<'all' | 'cohort' | 'tier'>('all');
  const [selectedCohort, setSelectedCohort] = useState<string>(profile.cohort);
  const [selectedTier, setSelectedTier] = useState<LmsPlanTier>(getEffectivePlanTier(billing));

  const effectiveTier = getEffectivePlanTier(billing);
  const levelInfo = getLevelForXp(gamification.xp);

  const cohorts = useMemo(
    () => Array.from(new Set([profile.cohort, ...leaderboard.map((l) => l.cohort)])),
    [leaderboard, profile.cohort]
  );

  const rankedEntries = useMemo(() => {
    const currentUserEntry: LmsLeaderboardEntry = {
      id: 'current-learner',
      name: profile.name || 'You',
      role: profile.role,
      cohort: profile.cohort,
      plan: effectiveTier,
      xp: gamification.xp,
      level: gamification.level,
      streakDays: gamification.streakDays,
      avgQuizScore,
      learningHours: totalHours,
      isCurrentUser: true,
    };

    const merged = [...leaderboard, currentUserEntry].filter((entry) => {
      if (segmentBy === 'cohort') return entry.cohort === selectedCohort;
      if (segmentBy === 'tier') return entry.plan === selectedTier;
      return true;
    });

    return merged.sort((a, b) => b.xp - a.xp);
  }, [
    leaderboard,
    profile,
    effectiveTier,
    gamification,
    avgQuizScore,
    totalHours,
    segmentBy,
    selectedCohort,
    selectedTier,
  ]);

  return (
    <div className="space-y-6">
      {/* Level, XP & Daily Streak Header */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-lg flex items-center justify-center font-mono font-bold text-lg text-white dark:text-neutral-950"
                style={{ backgroundColor: accentColor }}
              >
                L{levelInfo.level}
              </div>
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                  Learner Standing · {effectiveTier.toUpperCase()} Tier
                </div>
                <h3 className="text-lg font-bold text-neutral-950 dark:text-white">
                  {levelInfo.levelTitle}
                </h3>
              </div>
            </div>

            <div className="text-right font-mono tabular-nums">
              <div className="text-2xl font-bold text-neutral-950 dark:text-white">
                {gamification.xp.toLocaleString()} XP
              </div>
              <div className="text-[11px] text-neutral-500">
                {levelInfo.nextLevelXp
                  ? `${levelInfo.nextLevelXp - gamification.xp} XP to Level ${levelInfo.level + 1}`
                  : 'Maximum Sovereign Rank Reached'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
              <span>Level Progression</span>
              <span className="tabular-nums">{levelInfo.progressPercent}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${levelInfo.progressPercent}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>
          </div>
        </div>

        {/* Daily Streak Card */}
        <div className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                Daily Learning Streak
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-3xl font-bold text-neutral-950 dark:text-white">
                  {gamification.streakDays}
                </span>
                <span className="text-xs text-neutral-500">days active</span>
              </div>
              <div className="text-[11px] font-mono text-neutral-500 mt-1">
                Longest streak: {gamification.longestStreak} days
              </div>
            </div>
            <Flame className="w-7 h-7 text-amber-500" />
          </div>

          <button
            type="button"
            onClick={onLogDailyCheckIn}
            disabled={checkedInToday}
            className={`w-full py-2 px-3 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
              checkedInToday
                ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 cursor-default'
                : 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90'
            }`}
          >
            {checkedInToday
              ? 'Today’s Streak Logged (+25 XP)'
              : 'Log Daily Study Check-In (+25 XP)'}
          </button>
        </div>
      </div>

      {/* Achievement Badges Grid (Enforces Billing/Plan Gate) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Achievement Badges & Tier-Gated Honors
            </h4>
            <p className="text-xs text-neutral-500 font-mono">
              Pro badges automatically lock or revoke if Pro plan expires or downgrades
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
            {gamification.unlockedBadgeIds.length} / {LMS_BADGES.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {LMS_BADGES.map((badge) => {
            const unlocked = gamification.unlockedBadgeIds.includes(badge.id);
            const planGated =
              badge.requiredPlan &&
              (billing.status === 'expired' ||
                (badge.requiredPlan === 'pro' && effectiveTier !== 'pro') ||
                (badge.requiredPlan === 'basic' && effectiveTier === 'free'));

            return (
              <div
                key={badge.id}
                className={`p-4 rounded-lg border transition-colors ${
                  unlocked
                    ? 'border-amber-500/50 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 opacity-85'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unlocked ? (
                      <Award className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : planGated ? (
                      <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : (
                      <Sparkles className="w-5 h-5 text-neutral-400 shrink-0" />
                    )}
                    <div className="text-xs font-bold text-neutral-950 dark:text-white">
                      {badge.title}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                    +{badge.xpBonus} XP
                  </span>
                </div>

                <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {badge.description}
                </p>

                <div className="mt-3 pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] font-mono">
                  <span className="text-neutral-500">{badge.criteria}</span>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Earned
                    </span>
                  ) : planGated ? (
                    <span className="text-rose-600 dark:text-rose-400 font-semibold">
                      Requires {badge.requiredPlan?.toUpperCase()}
                    </span>
                  ) : (
                    <span className="text-neutral-500">Locked</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Segmented Competitive Leaderboard */}
      <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Competitive Leaderboard
            </h4>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <div className="inline-flex rounded-lg border border-neutral-300 dark:border-neutral-700 overflow-hidden">
              {(['all', 'cohort', 'tier'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSegmentBy(mode)}
                  className={`px-2.5 py-1 capitalize cursor-pointer ${
                    segmentBy === mode
                      ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 font-semibold'
                      : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {mode === 'all' ? 'All Learners' : mode === 'cohort' ? 'By Cohort' : 'By Plan Tier'}
                </button>
              ))}
            </div>

            {segmentBy === 'cohort' && (
              <select
                value={selectedCohort}
                onChange={(e) => setSelectedCohort(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              >
                {cohorts.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            {segmentBy === 'tier' && (
              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value as LmsPlanTier)}
                className="px-2.5 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 uppercase"
              >
                <option value="free">Free</option>
                <option value="basic">Basic</option>
                <option value="pro">Pro</option>
              </select>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="py-2.5 px-4">Rank</th>
                <th className="py-2.5 px-4">Learner</th>
                <th className="py-2.5 px-4">Cohort & Role</th>
                <th className="py-2.5 px-4">Tier</th>
                <th className="py-2.5 px-4">Streak</th>
                <th className="py-2.5 px-4">Quiz Avg</th>
                <th className="py-2.5 px-4 text-right">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 font-mono tabular-nums">
              {rankedEntries.map((entry, idx) => (
                <tr
                  key={entry.id}
                  className={
                    entry.isCurrentUser
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 font-semibold'
                      : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/40'
                  }
                >
                  <td className="py-2.5 px-4 text-neutral-700 dark:text-neutral-300">
                    #{idx + 1}
                  </td>
                  <td className="py-2.5 px-4 font-sans">
                    <div className="flex items-center gap-2 text-neutral-950 dark:text-white">
                      <span>{entry.name}</span>
                      {entry.isCurrentUser && (
                        <span className="text-[10px] font-mono uppercase text-amber-700 dark:text-amber-300">
                          (You)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-sans text-neutral-600 dark:text-neutral-400">
                    {entry.cohort} · {entry.role}
                  </td>
                  <td className="py-2.5 px-4 uppercase">
                    <span className="inline-flex items-center gap-1 text-neutral-800 dark:text-neutral-200">
                      {entry.plan === 'pro' && <Crown className="w-3 h-3 text-amber-500" />}
                      {entry.plan}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-amber-700 dark:text-amber-400">
                    {entry.streakDays}d
                  </td>
                  <td className="py-2.5 px-4 text-neutral-700 dark:text-neutral-300">
                    {entry.avgQuizScore}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-bold text-neutral-950 dark:text-white">
                    {entry.xp.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

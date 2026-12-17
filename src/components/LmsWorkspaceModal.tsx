import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  CreditCard,
  FileText,
  Flame,
  FolderOpen,
  FolderPlus,
  FolderSync,
  Globe,
  GraduationCap,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  LmsBillingState,
  LmsCourse,
  LmsLearnerProfile,
  LmsLearnerRole,
  LmsLesson,
  LmsLessonProgress,
  LmsMappedDriveResource,
  LmsPlanTier,
  LmsSkillLevel,
} from '../types';
import {
  LMS_COURSES,
  LMS_GOAL_OPTIONS,
  LMS_LEARNING_PATHS,
  LMS_SEED_LEADERBOARD,
} from '../data/defaultLmsData';
import {
  assignAdaptiveLearningPath,
  computeGamificationSnapshot,
  getEffectivePlanTier,
  getOrderedCourseLessons,
  hasTierOrPurchaseAccess,
  isLessonSequentiallyUnlocked,
} from '../utils/lmsEngine';
import { ProtectedVideoPlayer } from './ProtectedVideoPlayer';
import { DriveDocumentViewer } from './DriveDocumentViewer';
import { GoogleDriveFileRenderer } from './GoogleDriveFileRenderer';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { GoogleWorkspaceHubPanel } from './GoogleWorkspaceHubPanel';
import { LmsAnalyticsDashboard } from './LmsAnalyticsDashboard';
import { LmsGamificationHub } from './LmsGamificationHub';
import { LmsBillingAccessPanel } from './LmsBillingAccessPanel';
import { LmsMediaMapper } from './LmsMediaMapper';
import { authorizedFetch } from '../utils/apiClient';

const LMS_STORAGE_KEY = 'succezo_lms_state_v1';

interface PersistedLmsState {
  profile: LmsLearnerProfile;
  billing: LmsBillingState;
  progressMap: Record<string, LmsLessonProgress>;
  courses: LmsCourse[];
  pathMappings?: Record<string, LmsMappedDriveResource[]>;
  streakDays: number;
  lastCheckInDate: string;
}

type LmsTabId = 'learn' | 'analytics' | 'gamification' | 'mapper' | 'workspace' | 'billing';

interface LmsWorkspaceModalProps {
  isOpen: boolean;
  onClose?: () => void;
  embedded?: boolean;
  accentColor?: string;
  currentUser?: {
    email: string | null;
    displayName: string | null;
  } | null;
}

const ROLES: { id: LmsLearnerRole; summary: string }[] = [
  { id: 'Founder', summary: 'Full-stack revenue ops, financial controls & strategy' },
  { id: 'Operator', summary: 'Fulfillment SLAs, GST invoicing & CRM execution' },
  { id: 'Engineer', summary: 'Zero-trust RBAC, OAuth scopes & vault encryption' },
  { id: 'Creative Director', summary: 'Flagship UX, collateral & omnichannel growth' },
  { id: 'Analyst', summary: 'Financial statements, attribution & cohort telemetry' },
];

const SKILL_LEVELS: LmsSkillLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

function buildInitialLmsState(
  currentUser?: { email: string | null; displayName: string | null } | null
): PersistedLmsState {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LMS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedLmsState;
        if (parsed?.profile && parsed?.billing && Array.isArray(parsed?.courses)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted local storage
    }
  }

  return {
    profile: {
      onboarded: false,
      name: currentUser?.displayName || 'Executive Learner',
      email: currentUser?.email || 'learner@succezo.internal',
      role: 'Founder',
      skillLevel: 'Beginner',
      goals: [LMS_GOAL_OPTIONS[0]],
      assignedPathId: LMS_LEARNING_PATHS[0].id,
      cohort: '2026-Q4 Founders',
    },
    billing: {
      plan: 'free',
      status: 'active',
      renewalDate: new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10),
      unlockedCourseIds: [],
      invoices: [],
    },
    progressMap: {},
    courses: LMS_COURSES,
    pathMappings: {},
    streakDays: 3,
    lastCheckInDate: '',
  };
}

export const LmsWorkspaceModal: React.FC<LmsWorkspaceModalProps> = ({
  isOpen,
  onClose,
  embedded = false,
  accentColor = '#d97706',
  currentUser,
}) => {
  const [lmsState, setLmsState] = useState<PersistedLmsState>(() =>
    buildInitialLmsState(currentUser)
  );
  const [activeTab, setActiveTab] = useState<LmsTabId>('learn');
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => !buildInitialLmsState(currentUser).profile.onboarded
  );
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3>(1);

  // Onboarding Wizard Draft
  const [draftName, setDraftName] = useState(lmsState.profile.name);
  const [draftRole, setDraftRole] = useState<LmsLearnerRole>(lmsState.profile.role);
  const [draftSkill, setDraftSkill] = useState<LmsSkillLevel>(lmsState.profile.skillLevel);
  const [draftGoals, setDraftGoals] = useState<string[]>(lmsState.profile.goals);

  // Curriculum Selection
  const [courseFilter, setCourseFilter] = useState<'path' | 'all'>('path');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    lmsState.courses[0]?.id || 'crs-foundation-ops'
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    lmsState.courses[0]?.modules[0]?.lessons[0]?.id || 'les-ops-1'
  );

  // Quiz Draft State
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizFeedback, setQuizFeedback] = useState<{
    score: number;
    passed: boolean;
    passingScore: number;
  } | null>(null);

  // Google Drive File Picker & Inline Mapped Resource Viewer State
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);
  const [activeMappedResource, setActiveMappedResource] =
    useState<LmsMappedDriveResource | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    authorizedFetch('/api/lms/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.state?.profile || !Array.isArray(data?.state?.courses)) return;
        setLmsState((prev) => ({
          ...prev,
          ...data.state,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(LMS_STORAGE_KEY, JSON.stringify(lmsState));
    } catch {
      // ignore storage quota errors
    }
    const t = setTimeout(() => {
      authorizedFetch('/api/lms/state', {
        method: 'PUT',
        body: JSON.stringify({ state: lmsState }),
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [lmsState]);

  useEffect(() => {
    setQuizAnswers({});
    setQuizFeedback(null);
  }, [selectedLessonId]);

  const effectiveTier = getEffectivePlanTier(lmsState.billing);

  const snapshot = useMemo(
    () =>
      computeGamificationSnapshot(
        lmsState.courses,
        lmsState.progressMap,
        lmsState.billing,
        lmsState.streakDays
      ),
    [lmsState.courses, lmsState.progressMap, lmsState.billing, lmsState.streakDays]
  );

  const assignedPath = useMemo(
    () =>
      LMS_LEARNING_PATHS.find((p) => p.id === lmsState.profile.assignedPathId) ||
      LMS_LEARNING_PATHS[0],
    [lmsState.profile.assignedPathId]
  );

  const visibleCourses = useMemo(() => {
    if (courseFilter === 'all') return lmsState.courses;
    const filtered = lmsState.courses.filter((c) => assignedPath.courseIds.includes(c.id));
    return filtered.length > 0 ? filtered : lmsState.courses;
  }, [lmsState.courses, courseFilter, assignedPath]);

  const selectedCourse = useMemo(
    () =>
      lmsState.courses.find((c) => c.id === selectedCourseId) ||
      visibleCourses[0] ||
      lmsState.courses[0],
    [lmsState.courses, selectedCourseId, visibleCourses]
  );

  const orderedLessons = useMemo(
    () => getOrderedCourseLessons(selectedCourse),
    [selectedCourse]
  );

  const selectedLesson: LmsLesson = useMemo(
    () => orderedLessons.find((l) => l.id === selectedLessonId) || orderedLessons[0],
    [orderedLessons, selectedLessonId]
  );

  const selectedModule = useMemo(
    () =>
      selectedCourse.modules.find((m) =>
        m.lessons.some((l) => l.id === selectedLesson?.id)
      ) || selectedCourse.modules[0],
    [selectedCourse, selectedLesson]
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const checkedInToday = lmsState.lastCheckInDate === todayStr;

  if (!isOpen) return null;

  const handleCompleteOnboarding = () => {
    const chosenGoals = draftGoals.length > 0 ? draftGoals : [LMS_GOAL_OPTIONS[0]];
    const matchedPath = assignAdaptiveLearningPath(draftRole, draftSkill, chosenGoals);
    const cohortMap: Record<LmsLearnerRole, string> = {
      Founder: '2026-Q4 Founders',
      Operator: '2026-Q4 Operators',
      Engineer: '2026-Q4 Engineers',
      'Creative Director': '2026-Q4 Creative',
      Analyst: '2026-Q4 Analysts',
    };

    setLmsState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        onboarded: true,
        name: draftName.trim() || prev.profile.name,
        role: draftRole,
        skillLevel: draftSkill,
        goals: chosenGoals,
        assignedPathId: matchedPath.id,
        cohort: cohortMap[draftRole],
      },
    }));

    const firstCourse =
      lmsState.courses.find((c) => matchedPath.courseIds.includes(c.id)) ||
      lmsState.courses[0];
    if (firstCourse) {
      setSelectedCourseId(firstCourse.id);
      const firstLesson = getOrderedCourseLessons(firstCourse)[0];
      if (firstLesson) setSelectedLessonId(firstLesson.id);
    }

    setShowOnboarding(false);
    setActiveTab('learn');
  };

  const handleTelemetryUpdate = (update: {
    lessonId: string;
    courseId: string;
    watchSeconds: number;
    totalSeconds: number;
    completionPercent: number;
    pauseCount: number;
    seekEvents: number;
    maxValidPositionSec: number;
    videoVerified: boolean;
  }) => {
    setLmsState((prev) => {
      const existing = prev.progressMap[update.lessonId];
      const targetLesson = prev.courses
        .flatMap((c) => c.modules.flatMap((m) => m.lessons))
        .find((l) => l.id === update.lessonId);
      const hasQuiz = Boolean(targetLesson?.quiz);
      const autoComplete =
        update.videoVerified && (!hasQuiz || Boolean(existing?.quizPassed));

      return {
        ...prev,
        progressMap: {
          ...prev.progressMap,
          [update.lessonId]: {
            lessonId: update.lessonId,
            courseId: update.courseId,
            watchSeconds: update.watchSeconds,
            totalSeconds: update.totalSeconds,
            completionPercent: update.completionPercent,
            pauseCount: update.pauseCount,
            seekEvents: update.seekEvents,
            maxValidPositionSec: update.maxValidPositionSec,
            driveMaterialRead: existing?.driveMaterialRead || false,
            quizScore: existing?.quizScore,
            quizPassed: existing?.quizPassed,
            completed: existing?.completed || autoComplete,
            completedAt:
              existing?.completedAt || (autoComplete ? new Date().toISOString() : undefined),
          },
        },
      };
    });
  };

  const handleMarkDriveStudied = (lessonId: string) => {
    const targetLesson = orderedLessons.find((l) => l.id === lessonId);
    const hasQuiz = Boolean(targetLesson?.quiz);

    setLmsState((prev) => {
      const existing = prev.progressMap[lessonId];
      const completed = !hasQuiz || Boolean(existing?.quizPassed);
      return {
        ...prev,
        progressMap: {
          ...prev.progressMap,
          [lessonId]: {
            lessonId,
            courseId: selectedCourse.id,
            watchSeconds: existing?.watchSeconds || 0,
            totalSeconds: (targetLesson?.durationMinutes || 5) * 60,
            completionPercent: 100,
            pauseCount: existing?.pauseCount || 0,
            seekEvents: existing?.seekEvents || 0,
            maxValidPositionSec: (targetLesson?.durationMinutes || 5) * 60,
            driveMaterialRead: true,
            quizScore: existing?.quizScore,
            quizPassed: existing?.quizPassed,
            completed: existing?.completed || completed,
            completedAt:
              existing?.completedAt || (completed ? new Date().toISOString() : undefined),
          },
        },
      };
    });
  };

  const handleSubmitQuiz = () => {
    if (!selectedLesson?.quiz) return;
    const questions = selectedLesson.quiz.questions;
    let correct = 0;
    for (const q of questions) {
      if (quizAnswers[q.id] === q.correctIndex) correct += 1;
    }
    const score = Math.round((correct / questions.length) * 100);
    const passed = score >= selectedLesson.quiz.passingScore;

    setQuizFeedback({
      score,
      passed,
      passingScore: selectedLesson.quiz.passingScore,
    });

    setLmsState((prev) => {
      const existing = prev.progressMap[selectedLesson.id];
      const watchVerified =
        selectedLesson.mediaType !== 'video' ||
        (existing?.completionPercent || 0) >= 80;
      const shouldComplete = passed && watchVerified;

      return {
        ...prev,
        progressMap: {
          ...prev.progressMap,
          [selectedLesson.id]: {
            lessonId: selectedLesson.id,
            courseId: selectedCourse.id,
            watchSeconds: existing?.watchSeconds || 0,
            totalSeconds:
              existing?.totalSeconds || Math.max(120, selectedLesson.durationMinutes * 60),
            completionPercent: existing?.completionPercent || (selectedLesson.mediaType !== 'video' ? 100 : 0),
            pauseCount: existing?.pauseCount || 0,
            seekEvents: existing?.seekEvents || 0,
            maxValidPositionSec: existing?.maxValidPositionSec || 0,
            driveMaterialRead: existing?.driveMaterialRead || selectedLesson.mediaType !== 'video',
            quizScore: Math.max(score, existing?.quizScore || 0),
            quizPassed: Boolean(existing?.quizPassed || passed),
            completed: Boolean(existing?.completed || shouldComplete),
            completedAt:
              existing?.completedAt || (shouldComplete ? new Date().toISOString() : undefined),
          },
        },
      };
    });
  };

  const handleLogDailyCheckIn = () => {
    if (checkedInToday) return;
    setLmsState((prev) => ({
      ...prev,
      streakDays: prev.streakDays + 1,
      lastCheckInDate: todayStr,
    }));
  };

  const handleUpgradePlan = (plan: LmsPlanTier, paymentMethod: string) => {
    const price = plan === 'pro' ? 4999 : plan === 'basic' ? 1999 : 0;
    setLmsState((prev) => ({
      ...prev,
      billing: {
        ...prev.billing,
        plan,
        status: 'active',
        renewalDate: new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10),
        invoices:
          price > 0
            ? [
                {
                  id: `INV-LMS-${Math.floor(10000 + Math.random() * 90000)}`,
                  description: `Succezo Academy ${plan.toUpperCase()} Monthly Plan`,
                  amountINR: price,
                  date: new Date().toISOString().slice(0, 10),
                  method: paymentMethod,
                  status: 'paid',
                },
                ...prev.billing.invoices,
              ]
            : prev.billing.invoices,
      },
    }));
  };

  const handleUnlockCourseOneTime = (course: LmsCourse, paymentMethod: string) => {
    setLmsState((prev) => ({
      ...prev,
      billing: {
        ...prev.billing,
        unlockedCourseIds: prev.billing.unlockedCourseIds.includes(course.id)
          ? prev.billing.unlockedCourseIds
          : [...prev.billing.unlockedCourseIds, course.id],
        invoices: [
          {
            id: `INV-CRS-${Math.floor(10000 + Math.random() * 90000)}`,
            description: `One-Time Course License: ${course.title}`,
            amountINR: course.oneTimePriceINR,
            date: new Date().toISOString().slice(0, 10),
            method: paymentMethod,
            status: 'paid',
          },
          ...prev.billing.invoices,
        ],
      },
    }));
  };

  const handleToggleExpiration = (expired: boolean) => {
    setLmsState((prev) => ({
      ...prev,
      billing: {
        ...prev.billing,
        status: expired ? 'expired' : 'active',
      },
    }));
  };

  // Current Lesson Access Checks
  const highestRequiredPlan: LmsPlanTier =
    selectedLesson?.requiredPlan === 'pro' ||
    selectedModule?.requiredPlan === 'pro' ||
    selectedCourse.requiredPlan === 'pro'
      ? 'pro'
      : selectedLesson?.requiredPlan === 'basic' ||
        selectedModule?.requiredPlan === 'basic' ||
        selectedCourse.requiredPlan === 'basic'
      ? 'basic'
      : 'free';

  const billingAccess = hasTierOrPurchaseAccess(
    lmsState.billing,
    highestRequiredPlan,
    selectedCourse.id
  );
  const sequentialGate = selectedLesson
    ? isLessonSequentiallyUnlocked(selectedCourse, selectedLesson.id, lmsState.progressMap)
    : { unlocked: true };

  const currentLessonProgress = selectedLesson
    ? lmsState.progressMap[selectedLesson.id]
    : undefined;

  const isVideoWatchRequirementMet =
    selectedLesson?.mediaType !== 'video' ||
    (currentLessonProgress?.completionPercent || 0) >= 80;

  const tabs: { id: LmsTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'learn', label: 'Learning Path & Player', icon: BookOpen },
    { id: 'analytics', label: 'Analytics & Scoring', icon: BarChart3 },
    { id: 'gamification', label: 'Gamification & Leaderboard', icon: Trophy },
    { id: 'mapper', label: 'Drive & YouTube Mapper', icon: FolderSync },
    { id: 'workspace', label: 'Google Workspace & AI', icon: Globe },
    { id: 'billing', label: 'Billing & Access Control', icon: CreditCard },
  ];

  const mappedResourcesForPath = lmsState.pathMappings?.[assignedPath.id] || [];

  const handleMapDriveResources = ({
    resources,
    alsoAppendAsLessonsInCourseId,
  }: {
    resources: LmsMappedDriveResource[];
    alsoAppendAsLessonsInCourseId?: string;
  }) => {
    setLmsState((prev) => {
      const nextMappings = { ...(prev.pathMappings || {}) };
      resources.forEach((res) => {
        const list = nextMappings[res.learningPathId] || [];
        const deduped = list.filter((item) => item.fileId !== res.fileId);
        nextMappings[res.learningPathId] = [...deduped, res];
      });

      let nextCourses = prev.courses;
      if (alsoAppendAsLessonsInCourseId) {
        nextCourses = prev.courses.map((c) => {
          if (c.id !== alsoAppendAsLessonsInCourseId || c.modules.length === 0) return c;
          const firstMod = c.modules[0];
          const appended: LmsLesson[] = resources.map((res, idx) => ({
            id: `les-drv-${res.fileId.slice(0, 8)}-${Date.now().toString(36)}-${idx}`,
            moduleId: firstMod.id,
            title: res.name,
            summary: `Google Drive ${res.kindLabel} mapped via Workspace Picker.`,
            order: firstMod.lessons.length + idx + 1,
            mediaType:
              res.kindLabel === 'Slides / PPT'
                ? 'drive_slides'
                : res.kindLabel === 'PDF'
                ? 'drive_pdf'
                : res.kindLabel === 'Sheets / XLS'
                ? 'drive_sheet'
                : res.kindLabel === 'Folder'
                ? 'drive_folder'
                : 'drive_doc',
            driveFileId: res.fileId,
            driveFileName: res.name,
            driveMimeType: res.mimeType,
            driveResourceType: res.resourceType,
            driveWebViewLink: res.webViewLink,
            durationMinutes: 10,
            requiredPlan: res.requiredPlan,
            xpReward: 100,
            skillTag: c.category,
          }));
          return {
            ...c,
            modules: c.modules.map((m, i) =>
              i === 0 ? { ...m, lessons: [...m.lessons, ...appended] } : m
            ),
          };
        });
      }

      return {
        ...prev,
        pathMappings: nextMappings,
        courses: nextCourses,
      };
    });

    const firstOnActivePath = resources.find((r) => r.learningPathId === assignedPath.id);
    if (firstOnActivePath) {
      setActiveMappedResource(firstOnActivePath);
    }
  };

  const handleRemoveMappedResource = (pathId: string, fileId: string) => {
    setLmsState((prev) => {
      const nextMappings = { ...(prev.pathMappings || {}) };
      nextMappings[pathId] = (nextMappings[pathId] || []).filter(
        (r) => r.fileId !== fileId
      );
      return { ...prev, pathMappings: nextMappings };
    });
    if (activeMappedResource?.fileId === fileId) {
      setActiveMappedResource(null);
    }
  };

  const shellContent = (
    <div
      className={`flex flex-col bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 ${
        embedded
          ? 'rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden'
          : 'w-full max-w-7xl max-h-[92vh] rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden'
      }`}
    >
      {/* Top Workspace Header */}
      <header className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white dark:text-neutral-950 shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white truncate">
                Succezo Academy LMS
              </h2>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300">
                {effectiveTier.toUpperCase()} {lmsState.billing.status === 'expired' ? '(EXPIRED)' : ''}
              </span>
            </div>
            <div className="text-[11px] font-mono text-neutral-500 truncate">
              {lmsState.profile.name} · {lmsState.profile.role} ({lmsState.profile.skillLevel}) ·{' '}
              {lmsState.profile.cohort}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono tabular-nums">
          <div className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-semibold">{snapshot.gamification.xp.toLocaleString()} XP</span>
            <span className="text-neutral-400">· L{snapshot.gamification.level}</span>
          </div>

          <div className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <span className="font-semibold">{lmsState.streakDays}d streak</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setOnboardingStep(1);
              setShowOnboarding(true);
            }}
            className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Onboarding</span>
          </button>

          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
              aria-label="Close LMS"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Primary LMS Navigation Tabs */}
      {!showOnboarding && (
        <nav className="px-5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Main Viewport */}
      <div className="flex-1 overflow-y-auto p-5">
        {showOnboarding ? (
          /* Adaptive 3-Step Onboarding Wizard */
          <div className="max-w-3xl mx-auto py-4 space-y-6">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400">
                Personalized Onboarding · Step {onboardingStep} of 3
              </div>
              <h3 className="text-xl font-bold text-neutral-950 dark:text-white">
                {onboardingStep === 1
                  ? 'Select Your Operating Role'
                  : onboardingStep === 2
                  ? 'Calibrate Current Skill Level'
                  : 'Define Primary Learning Outcomes'}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Your responses automatically assign an adaptive learning path, cohort placement, and progression milestones.
              </p>
            </div>

            {onboardingStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-mono text-neutral-500 mb-1">
                    Learner Display Name
                  </label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm text-neutral-950 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ROLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setDraftRole(r.id)}
                      className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                        draftRole === r.id
                          ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-sm font-bold text-neutral-950 dark:text-white">
                        {r.id}
                      </div>
                      <div className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                        {r.summary}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {onboardingStep === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SKILL_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDraftSkill(lvl)}
                    className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                      draftSkill === lvl
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30'
                        : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="text-sm font-bold text-neutral-950 dark:text-white">
                      {lvl}
                    </div>
                    <div className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                      {lvl === 'Beginner'
                        ? 'Start from structured workspace foundations and step-by-step briefings.'
                        : lvl === 'Intermediate'
                        ? 'Focus on automation workflows, GST accounting, and omnichannel growth.'
                        : 'Deep architectural patterns, cryptographic vaults, and RBAC mastery.'}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {onboardingStep === 3 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5">
                  {LMS_GOAL_OPTIONS.map((goal) => {
                    const selected = draftGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() =>
                          setDraftGoals((prev) =>
                            prev.includes(goal)
                              ? prev.filter((g) => g !== goal)
                              : [...prev, goal]
                          )
                        }
                        className={`p-3.5 rounded-lg border flex items-center justify-between text-left cursor-pointer ${
                          selected
                            ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30'
                            : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-neutral-100">
                          {goal}
                        </span>
                        <CheckCircle2
                          className={`w-4 h-4 ${
                            selected ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-300 dark:text-neutral-700'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 text-xs font-mono text-neutral-700 dark:text-neutral-300">
                  Recommended Track:{' '}
                  <span className="font-bold text-neutral-950 dark:text-white">
                    {assignAdaptiveLearningPath(draftRole, draftSkill, draftGoals).title}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-neutral-200 dark:border-neutral-800">
              {onboardingStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setOnboardingStep((s) => (s === 3 ? 2 : 1))}
                  className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowOnboarding(false)}
                  className="px-4 py-2 rounded-lg text-xs font-mono text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
                >
                  Skip to Curriculum
                </button>
              )}

              {onboardingStep < 3 ? (
                <button
                  type="button"
                  onClick={() => setOnboardingStep((s) => (s === 1 ? 2 : 3))}
                  style={{ backgroundColor: accentColor }}
                  className="px-5 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Continue</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCompleteOnboarding}
                  style={{ backgroundColor: accentColor }}
                  className="px-5 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Generate My Adaptive Path</span>
                </button>
              )}
            </div>
          </div>
        ) : activeTab === 'learn' ? (
          <div className="space-y-5">
            {/* Adaptive Learning Path Banner */}
            <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  Assigned Adaptive Learning Path
                </div>
                <div className="text-sm font-bold text-neutral-950 dark:text-white">
                  {assignedPath.title}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {assignedPath.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setIsDrivePickerOpen(true)}
                  style={{ backgroundColor: accentColor }}
                  className="px-3 py-1.5 rounded-lg text-white dark:text-neutral-950 font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Pick Drive File / Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCourseFilter('path')}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    courseFilter === 'path'
                      ? 'bg-neutral-900 dark:bg-amber-400 border-transparent text-white dark:text-neutral-950 font-semibold'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  My Path ({assignedPath.courseIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCourseFilter('all')}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    courseFilter === 'all'
                      ? 'bg-neutral-900 dark:bg-amber-400 border-transparent text-white dark:text-neutral-950 font-semibold'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  All Courses ({lmsState.courses.length})
                </button>
              </div>
            </div>

            {/* Learning Path Mapped Drive Library + Inline Sandboxed File Renderer */}
            {mappedResourcesForPath.length > 0 && (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      Learning Path Google Drive Resources ({mappedResourcesForPath.length})
                    </div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      Documents & folders mapped to {assignedPath.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDrivePickerOpen(true)}
                    className="px-3 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-900"
                  >
                    + Add Drive Resource
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {mappedResourcesForPath.map((res) => {
                    const resAccess = hasTierOrPurchaseAccess(
                      lmsState.billing,
                      res.requiredPlan,
                      res.courseId || selectedCourse.id
                    );
                    const active = activeMappedResource?.fileId === res.fileId;
                    return (
                      <div
                        key={res.id}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono ${
                          active
                            ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/30'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveMappedResource(res)}
                          className="flex items-center gap-1.5 cursor-pointer text-left"
                        >
                          {!resAccess.allowed ? (
                            <Lock className="w-3.5 h-3.5 text-rose-500" />
                          ) : res.resourceType === 'folder' ? (
                            <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-sky-600" />
                          )}
                          <span className="font-semibold text-neutral-900 dark:text-neutral-100 max-w-[200px] truncate">
                            {res.name}
                          </span>
                          <span className="text-[10px] text-neutral-500">({res.kindLabel})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveMappedResource(assignedPath.id, res.fileId)}
                          className="text-neutral-400 hover:text-rose-500 cursor-pointer"
                          title="Unmap resource"
                          aria-label={`Remove ${res.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {activeMappedResource && (
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-neutral-500">
                      <span>Secure Inline Viewer: {activeMappedResource.name}</span>
                      <button
                        type="button"
                        onClick={() => setActiveMappedResource(null)}
                        className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Close Viewer
                      </button>
                    </div>
                    {hasTierOrPurchaseAccess(
                      lmsState.billing,
                      activeMappedResource.requiredPlan,
                      activeMappedResource.courseId || selectedCourse.id
                    ).allowed ? (
                      <GoogleDriveFileRenderer
                        fileId={activeMappedResource.fileId}
                        fileName={activeMappedResource.name}
                        mimeType={activeMappedResource.mimeType}
                        resourceType={activeMappedResource.resourceType}
                        webViewLink={activeMappedResource.webViewLink}
                        heightClass="h-[460px]"
                      />
                    ) : (
                      <div className="p-6 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 text-center space-y-2 text-xs">
                        <Lock className="w-6 h-6 text-rose-500 mx-auto" />
                        <div className="font-bold text-neutral-950 dark:text-white">
                          Locked Behind {activeMappedResource.requiredPlan.toUpperCase()} Plan
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('billing')}
                          className="px-3 py-1 rounded bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-mono cursor-pointer"
                        >
                          Upgrade Subscription
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Course Selector Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {visibleCourses.map((course) => {
                const access = hasTierOrPurchaseAccess(
                  lmsState.billing,
                  course.requiredPlan,
                  course.id
                );
                const cLessons = getOrderedCourseLessons(course);
                const cDone = cLessons.filter((l) => lmsState.progressMap[l.id]?.completed).length;
                const isSelected = selectedCourse.id === course.id;

                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => {
                      setSelectedCourseId(course.id);
                      const firstLes = cLessons[0];
                      if (firstLes) setSelectedLessonId(firstLes.id);
                    }}
                    className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-400 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase text-neutral-500">
                      <span>{course.category}</span>
                      {!access.allowed ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                          <Lock className="w-3 h-3" />
                          {course.requiredPlan}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {course.requiredPlan === 'free' ? 'Free' : `${course.requiredPlan} Unlocked`}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-neutral-950 dark:text-white line-clamp-2">
                      {course.title}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-500">
                      <span>
                        {cDone}/{cLessons.length} done
                      </span>
                      <span>{course.estimatedHours}h</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Course Syllabus Sidebar + Lesson Stage */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Syllabus Accordion */}
              <div className="lg:col-span-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden divide-y divide-neutral-200 dark:divide-neutral-800">
                <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900/60">
                  <div className="text-xs font-bold text-neutral-950 dark:text-white">
                    {selectedCourse.title}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
                    Sequential milestone progression enabled
                  </div>
                </div>

                {selectedCourse.modules
                  .slice()
                  .sort((a, b) => a.order - b.order)
                  .map((mod) => {
                    const modAccess = hasTierOrPurchaseAccess(
                      lmsState.billing,
                      mod.requiredPlan,
                      selectedCourse.id
                    );
                    return (
                      <div key={mod.id} className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                              {mod.title}
                            </div>
                            {mod.youtubePlaylistTitle && (
                              <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                                Playlist: {mod.youtubePlaylistTitle}
                              </div>
                            )}
                          </div>
                          {!modAccess.allowed && (
                            <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          )}
                        </div>

                        <div className="space-y-1">
                          {mod.lessons
                            .slice()
                            .sort((a, b) => a.order - b.order)
                            .map((les) => {
                              const prog = lmsState.progressMap[les.id];
                              const lesSeq = isLessonSequentiallyUnlocked(
                                selectedCourse,
                                les.id,
                                lmsState.progressMap
                              );
                              const lesTier = hasTierOrPurchaseAccess(
                                lmsState.billing,
                                les.requiredPlan === 'pro' || mod.requiredPlan === 'pro'
                                  ? 'pro'
                                  : les.requiredPlan === 'basic' || mod.requiredPlan === 'basic'
                                  ? 'basic'
                                  : 'free',
                                selectedCourse.id
                              );
                              const active = selectedLesson?.id === les.id;

                              return (
                                <button
                                  key={les.id}
                                  type="button"
                                  onClick={() => setSelectedLessonId(les.id)}
                                  className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 font-semibold'
                                      : 'hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {prog?.completed ? (
                                      <CheckCircle2
                                        className={`w-3.5 h-3.5 shrink-0 ${
                                          active
                                            ? 'text-emerald-300 dark:text-neutral-950'
                                            : 'text-emerald-600 dark:text-emerald-400'
                                        }`}
                                      />
                                    ) : !lesTier.allowed || !lesSeq.unlocked ? (
                                      <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
                                    ) : les.mediaType === 'video' ? (
                                      <Play className="w-3.5 h-3.5 shrink-0" />
                                    ) : (
                                      <FileText className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    <span className="truncate">{les.title}</span>
                                  </div>
                                  <span className="text-[10px] font-mono tabular-nums opacity-75 shrink-0">
                                    +{les.xpReward}XP
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Right Active Lesson Stage */}
              <div className="lg:col-span-8 space-y-5">
                {selectedLesson && (
                  <>
                    <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-500">
                          <span>{selectedModule?.title}</span>
                          <span>·</span>
                          <span>Skill: {selectedLesson.skillTag}</span>
                          <span>·</span>
                          <span>+{selectedLesson.xpReward} XP</span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white">
                          {selectedLesson.title}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {selectedLesson.summary}
                        </p>
                      </div>

                      {currentLessonProgress?.completed && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Lesson Completed
                        </span>
                      )}
                    </div>

                    {/* Access Control Gate */}
                    {!billingAccess.allowed ? (
                      <div className="p-8 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 text-center space-y-4">
                        <Lock className="w-10 h-10 text-rose-600 dark:text-rose-400 mx-auto" />
                        <div className="space-y-1 max-w-lg mx-auto">
                          <h4 className="text-base font-bold text-neutral-950 dark:text-white">
                            {lmsState.billing.status === 'expired'
                              ? 'Access Revoked — Subscription Expired'
                              : `Locked Behind ${highestRequiredPlan.toUpperCase()} Access Control`}
                          </h4>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400">
                            {billingAccess.reason}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setActiveTab('billing')}
                            style={{ backgroundColor: accentColor }}
                            className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer"
                          >
                            Manage Plan / Reactivate
                          </button>
                          {selectedCourse.oneTimePriceINR > 0 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('billing')}
                              className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-900 dark:text-neutral-100 cursor-pointer"
                            >
                              Or Buy Course Once (₹{selectedCourse.oneTimePriceINR.toLocaleString('en-IN')})
                            </button>
                          )}
                        </div>
                      </div>
                    ) : !sequentialGate.unlocked ? (
                      <div className="p-8 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 text-center space-y-4">
                        <ShieldCheck className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto" />
                        <div className="space-y-1 max-w-md mx-auto">
                          <h4 className="text-base font-bold text-neutral-950 dark:text-white">
                            Sequential Milestone Locked
                          </h4>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400">
                            Complete{' '}
                            <span className="font-semibold text-neutral-900 dark:text-white">
                              "{sequentialGate.blockingLessonTitle}"
                            </span>{' '}
                            (watch-time verification & passing assessment score) to unlock this lesson.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = orderedLessons.findIndex(
                              (l) => l.id === selectedLesson.id
                            );
                            if (idx > 0) setSelectedLessonId(orderedLessons[idx - 1].id);
                          }}
                          className="px-4 py-2 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-mono font-semibold cursor-pointer"
                        >
                          Go to Previous Lesson
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Media Viewer */}
                        {selectedLesson.mediaType === 'video' ? (
                          <ProtectedVideoPlayer
                            lesson={selectedLesson}
                            progress={currentLessonProgress}
                            onTelemetryUpdate={handleTelemetryUpdate}
                          />
                        ) : (
                          <DriveDocumentViewer
                            lesson={selectedLesson}
                            isCompleted={Boolean(currentLessonProgress?.completed)}
                            onMarkStudied={handleMarkDriveStudied}
                          />
                        )}

                        {/* Interactive Assessment Quiz */}
                        {selectedLesson.quiz && (
                          <div className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
                              <div className="flex items-center gap-2">
                                <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                                  Lesson Mastery Assessment
                                </h4>
                              </div>
                              <span className="text-[11px] font-mono text-neutral-500">
                                Passing Threshold: {selectedLesson.quiz.passingScore}%
                              </span>
                            </div>

                            {!isVideoWatchRequirementMet && (
                              <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs font-mono text-amber-900 dark:text-amber-200">
                                Watch at least 80% of the protected video above (currently{' '}
                                {currentLessonProgress?.completionPercent || 0}%) to unlock credit for this assessment.
                              </div>
                            )}

                            <div className="space-y-4">
                              {selectedLesson.quiz.questions.map((q, qIdx) => (
                                <div key={q.id} className="space-y-2">
                                  <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                                    Q{qIdx + 1}. {q.prompt}
                                  </div>
                                  <div className="space-y-1.5">
                                    {q.options.map((opt, optIdx) => {
                                      const chosen = quizAnswers[q.id] === optIdx;
                                      return (
                                        <button
                                          key={optIdx}
                                          type="button"
                                          onClick={() =>
                                            setQuizAnswers((prev) => ({
                                              ...prev,
                                              [q.id]: optIdx,
                                            }))
                                          }
                                          className={`w-full p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                                            chosen
                                              ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 text-neutral-950 dark:text-white font-medium'
                                              : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                                          }`}
                                        >
                                          {opt}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  {quizFeedback && (
                                    <div className="text-[11px] font-mono text-neutral-500">
                                      Explanation: {q.explanation}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>

                            {quizFeedback && (
                              <div
                                className={`p-3 rounded-lg border text-xs font-mono ${
                                  quizFeedback.passed
                                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                                    : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                                }`}
                              >
                                Score: {quizFeedback.score}% (Required: {quizFeedback.passingScore}%) —{' '}
                                {quizFeedback.passed
                                  ? isVideoWatchRequirementMet
                                    ? 'Passed! Next sequential lesson unlocked and XP awarded.'
                                    : 'Quiz passed — reach 80% verified video duration above to finalize lesson completion.'
                                  : 'Review the explanations above and retry to unlock the next lesson.'}
                              </div>
                            )}

                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={handleSubmitQuiz}
                                style={{ backgroundColor: accentColor }}
                                className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer hover:opacity-90"
                              >
                                Submit Assessment
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'analytics' ? (
          <LmsAnalyticsDashboard
            courses={lmsState.courses}
            progressMap={lmsState.progressMap}
            profile={lmsState.profile}
            totalHours={snapshot.totalHours}
            avgQuizScore={snapshot.avgQuizScore}
            completedLessonsCount={snapshot.completedLessonsCount}
            totalLessonsCount={snapshot.totalLessonsCount}
            skillBreakdown={snapshot.skillBreakdown}
            leaderboard={LMS_SEED_LEADERBOARD}
            accentColor={accentColor}
          />
        ) : activeTab === 'gamification' ? (
          <LmsGamificationHub
            gamification={snapshot.gamification}
            profile={lmsState.profile}
            billing={lmsState.billing}
            leaderboard={LMS_SEED_LEADERBOARD}
            avgQuizScore={snapshot.avgQuizScore}
            totalHours={snapshot.totalHours}
            onLogDailyCheckIn={handleLogDailyCheckIn}
            checkedInToday={checkedInToday}
            accentColor={accentColor}
          />
        ) : activeTab === 'mapper' ? (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsDrivePickerOpen(true)}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Open Google Drive Path Picker</span>
              </button>
            </div>
            <LmsMediaMapper
              courses={lmsState.courses}
              onUpdateCourses={(updatedCourses) =>
                setLmsState((prev) => ({ ...prev, courses: updatedCourses }))
              }
              accentColor={accentColor}
            />
          </div>
        ) : activeTab === 'workspace' ? (
          <GoogleWorkspaceHubPanel
            accentColor={accentColor}
            courses={lmsState.courses}
            learningPaths={LMS_LEARNING_PATHS}
            onUpdateCourses={(updatedCourses) =>
              setLmsState((prev) => ({ ...prev, courses: updatedCourses }))
            }
            onOpenDrivePickerModal={() => setIsDrivePickerOpen(true)}
          />
        ) : (
          <LmsBillingAccessPanel
            billing={lmsState.billing}
            courses={lmsState.courses}
            onUpgradePlan={handleUpgradePlan}
            onUnlockCourseOneTime={handleUnlockCourseOneTime}
            onToggleExpiration={handleToggleExpiration}
            accentColor={accentColor}
          />
        )}
      </div>

      <GoogleDrivePickerModal
        isOpen={isDrivePickerOpen}
        onClose={() => setIsDrivePickerOpen(false)}
        learningPaths={LMS_LEARNING_PATHS}
        courses={lmsState.courses}
        defaultLearningPathId={assignedPath.id}
        onMapResources={handleMapDriveResources}
        accentColor={accentColor}
      />
    </div>
  );

  if (embedded) return shellContent;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md animate-fade-in">
      {shellContent}
    </div>
  );
};

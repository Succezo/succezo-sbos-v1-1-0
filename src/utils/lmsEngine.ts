import {
  LmsBadge,
  LmsBillingState,
  LmsCourse,
  LmsGamificationState,
  LmsLearnerRole,
  LmsLearningPath,
  LmsLesson,
  LmsLessonProgress,
  LmsPlanTier,
  LmsSkillLevel,
} from '../types';
import { LMS_BADGES, LMS_LEARNING_PATHS } from '../data/defaultLmsData';

const PLAN_RANK: Record<LmsPlanTier, number> = {
  free: 0,
  basic: 1,
  pro: 2,
};

export function getEffectivePlanTier(billing: LmsBillingState): LmsPlanTier {
  if (billing.status === 'expired') return 'free';
  return billing.plan;
}

export function hasTierOrPurchaseAccess(
  billing: LmsBillingState,
  requiredPlan: LmsPlanTier,
  courseId?: string
): { allowed: boolean; reason?: string } {
  if (requiredPlan === 'free') return { allowed: true };
  if (courseId && billing.unlockedCourseIds.includes(courseId)) {
    return { allowed: true };
  }
  const effective = getEffectivePlanTier(billing);
  if (PLAN_RANK[effective] >= PLAN_RANK[requiredPlan]) {
    return { allowed: true };
  }
  if (billing.status === 'expired') {
    return {
      allowed: false,
      reason: `Plan expired — downgraded to Free. Renew ${requiredPlan.toUpperCase()} or unlock this course to restore access.`,
    };
  }
  return {
    allowed: false,
    reason: `Requires ${requiredPlan.toUpperCase()} subscription or one-time course unlock.`,
  };
}

export function assignAdaptiveLearningPath(
  role: LmsLearnerRole,
  skillLevel: LmsSkillLevel,
  goals: string[],
  paths: LmsLearningPath[] = LMS_LEARNING_PATHS
): LmsLearningPath {
  let best = paths[0];
  let bestScore = -1;

  for (const path of paths) {
    let score = 0;
    if (path.targetRole === role) score += 50;
    if (path.skillLevel === skillLevel) score += 25;
    if (goals.some((g) => g.toLowerCase() === path.goalTag.toLowerCase())) {
      score += 40;
    }
    if (score > bestScore) {
      bestScore = score;
      best = path;
    }
  }

  return best;
}

export function getOrderedCourseLessons(course: LmsCourse): LmsLesson[] {
  const sortedMods = [...course.modules].sort((a, b) => a.order - b.order);
  return sortedMods.flatMap((mod) => [...mod.lessons].sort((a, b) => a.order - b.order));
}

export function isLessonSequentiallyUnlocked(
  course: LmsCourse,
  lessonId: string,
  progressMap: Record<string, LmsLessonProgress>
): { unlocked: boolean; blockingLessonTitle?: string } {
  const ordered = getOrderedCourseLessons(course);
  const idx = ordered.findIndex((l) => l.id === lessonId);
  if (idx <= 0) return { unlocked: true };

  const previous = ordered[idx - 1];
  const prevProg = progressMap[previous.id];
  if (prevProg?.completed) {
    return { unlocked: true };
  }
  return {
    unlocked: false,
    blockingLessonTitle: previous.title,
  };
}

export function getLevelForXp(xp: number): {
  level: number;
  levelTitle: string;
  nextLevelXp: number | null;
  progressPercent: number;
} {
  const bands = [
    { level: 1, min: 0, max: 350, title: 'Initiate' },
    { level: 2, min: 350, max: 900, title: 'Practitioner' },
    { level: 3, min: 900, max: 1800, title: 'Strategist' },
    { level: 4, min: 1800, max: 3000, title: 'Architect' },
    { level: 5, min: 3000, max: null as number | null, title: 'Sovereign Fellow' },
  ];

  const current =
    [...bands].reverse().find((b) => xp >= b.min) || bands[0];
  if (!current.max) {
    return {
      level: current.level,
      levelTitle: current.title,
      nextLevelXp: null,
      progressPercent: 100,
    };
  }
  const pct = Math.min(
    100,
    Math.round(((xp - current.min) / (current.max - current.min)) * 100)
  );
  return {
    level: current.level,
    levelTitle: current.title,
    nextLevelXp: current.max,
    progressPercent: pct,
  };
}

export function computeGamificationSnapshot(
  courses: LmsCourse[],
  progressMap: Record<string, LmsLessonProgress>,
  billing: LmsBillingState,
  streakDays: number,
  badges: LmsBadge[] = LMS_BADGES
): {
  gamification: LmsGamificationState;
  totalHours: number;
  avgQuizScore: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  skillBreakdown: { skill: string; masteryPercent: number; completed: number; total: number }[];
} {
  const allLessons = courses.flatMap((c) => getOrderedCourseLessons(c));
  let xp = 0;
  let totalWatchSeconds = 0;
  let quizScores: number[] = [];
  let completedVideoCount = 0;
  let completedDriveCount = 0;

  const skillStats: Record<string, { completed: number; total: number; quizSum: number; quizCount: number }> = {};

  for (const lesson of allLessons) {
    if (!skillStats[lesson.skillTag]) {
      skillStats[lesson.skillTag] = { completed: 0, total: 0, quizSum: 0, quizCount: 0 };
    }
    skillStats[lesson.skillTag].total += 1;

    const prog = progressMap[lesson.id];
    if (!prog) continue;

    totalWatchSeconds += prog.watchSeconds || 0;
    if (prog.quizScore !== undefined) {
      quizScores.push(prog.quizScore);
      skillStats[lesson.skillTag].quizSum += prog.quizScore;
      skillStats[lesson.skillTag].quizCount += 1;
    }

    if (prog.completed) {
      xp += lesson.xpReward;
      skillStats[lesson.skillTag].completed += 1;
      if (lesson.mediaType === 'video') completedVideoCount += 1;
      else completedDriveCount += 1;
      if ((prog.quizScore || 0) >= 90) {
        xp += 50;
      }
    }
  }

  const avgQuizScore =
    quizScores.length > 0
      ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
      : 0;

  const completedCourses = courses.filter((c) => {
    const lessons = getOrderedCourseLessons(c);
    return lessons.length > 0 && lessons.every((l) => progressMap[l.id]?.completed);
  });

  const effectiveTier = getEffectivePlanTier(billing);
  const unlockedBadgeIds: string[] = [];

  for (const badge of badges) {
    if (badge.requiredPlan && PLAN_RANK[effectiveTier] < PLAN_RANK[badge.requiredPlan]) {
      continue;
    }
    let earned = false;
    if (badge.id === 'badge-first-watch' && completedVideoCount >= 1) earned = true;
    if (badge.id === 'badge-drive-scholar' && completedDriveCount >= 2) earned = true;
    if (badge.id === 'badge-quiz-ace' && quizScores.length >= 1 && avgQuizScore >= 90) earned = true;
    if (badge.id === 'badge-pathfinder' && completedCourses.some((c) => c.id === 'crs-foundation-ops')) earned = true;
    if (badge.id === 'badge-streak-7' && streakDays >= 7) earned = true;
    if (
      badge.id === 'badge-sovereign-architect' &&
      effectiveTier === 'pro' &&
      completedCourses.some((c) => c.id === 'crs-security-rbac')
    ) {
      earned = true;
    }

    if (earned) {
      unlockedBadgeIds.push(badge.id);
      xp += badge.xpBonus;
    }
  }

  const levelInfo = getLevelForXp(xp);

  const skillBreakdown = Object.entries(skillStats).map(([skill, s]) => {
    const completionRatio = s.total > 0 ? (s.completed / s.total) * 100 : 0;
    const quizAvg = s.quizCount > 0 ? s.quizSum / s.quizCount : completionRatio;
    const masteryPercent = Math.round(completionRatio * 0.65 + quizAvg * 0.35);
    return {
      skill,
      masteryPercent,
      completed: s.completed,
      total: s.total,
    };
  });

  const completedLessonsCount = allLessons.filter((l) => progressMap[l.id]?.completed).length;

  return {
    gamification: {
      xp,
      level: levelInfo.level,
      levelTitle: levelInfo.levelTitle,
      streakDays,
      longestStreak: Math.max(streakDays, 7),
      lastActiveDate: new Date().toISOString().slice(0, 10),
      unlockedBadgeIds,
    },
    totalHours: Math.round((totalWatchSeconds / 3600 + completedDriveCount * 0.25) * 10) / 10,
    avgQuizScore,
    completedLessonsCount,
    totalLessonsCount: allLessons.length,
    skillBreakdown,
  };
}

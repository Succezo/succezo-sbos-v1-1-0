import { authorizedFetch } from '../utils/apiClient';
import type {
  ILmsService,
  IPersistencePort,
  LmsCourseSummary,
  LmsStateSnapshot,
} from './contracts';

const LMS_STORAGE_PREFIX = 'succezo_lms_state_v1:';

const DEFAULT_COURSES: LmsCourseSummary[] = [
  {
    id: 'course-business-os',
    title: 'Succezo Business OS & Modular Architecture Mastery',
    category: 'Operations',
    lessonsCount: 8,
    enrolledCount: 42,
    completionRate: 76,
  },
  {
    id: 'course-gst-accounting',
    title: 'Double-Entry Accounting, GST & Compliance Automation',
    category: 'Finance',
    lessonsCount: 6,
    enrolledCount: 29,
    completionRate: 84,
  },
  {
    id: 'course-omnichannel-crm',
    title: 'Omnichannel CRM, Storefront & Booking Workflows',
    category: 'Growth',
    lessonsCount: 5,
    enrolledCount: 35,
    completionRate: 68,
  },
];

/**
 * Learning Management System (LMS) Domain Service Container.
 * Isolates course catalog, learner progress, and remote LMS synchronization
 * behind the ILmsService contract.
 */
export class LmsService implements ILmsService {
  readonly serviceId = 'lms' as const;

  constructor(private readonly persistence: IPersistencePort) {}

  private buildDefaultState(tenantId: string): LmsStateSnapshot {
    return {
      tenantId,
      courses: DEFAULT_COURSES.map((c) => ({ ...c })),
      activeEnrollments: DEFAULT_COURSES.reduce((sum, c) => sum + c.enrolledCount, 0),
      completedLessonsByCourse: {},
      lastSyncedAt: new Date().toISOString(),
    };
  }

  private getKey(tenantId: string): string {
    return `${LMS_STORAGE_PREFIX}${tenantId}`;
  }

  loadState(tenantId: string): LmsStateSnapshot {
    return this.persistence.readLocal<LmsStateSnapshot>(
      this.getKey(tenantId),
      this.buildDefaultState(tenantId)
    );
  }

  async fetchRemoteState(tenantId: string): Promise<LmsStateSnapshot> {
    const local = this.loadState(tenantId);
    if (!this.persistence.isOnline()) return local;

    try {
      const resp = await authorizedFetch('/api/v1/lms/state', {
        method: 'GET',
        headers: { 'x-tenant-id': tenantId },
      });
      if (!resp.ok) return local;
      const json = await resp.json();
      const courses = Array.isArray(json?.courses)
        ? json.courses.map((c: any) => ({
            id: String(c.id),
            title: String(c.title || 'Course'),
            category: String(c.category || 'General'),
            lessonsCount: Number(c.lessonsCount || c.lessons?.length || 1),
            enrolledCount: Number(c.enrolledCount || 0),
            completionRate: Number(c.completionRate || 0),
          }))
        : local.courses;
      const synced: LmsStateSnapshot = {
        ...local,
        tenantId,
        courses,
        activeEnrollments: courses.reduce((sum: number, c: LmsCourseSummary) => sum + c.enrolledCount, 0),
        lastSyncedAt: new Date().toISOString(),
      };
      this.persistence.writeLocal(this.getKey(tenantId), synced);
      return synced;
    } catch {
      return local;
    }
  }

  markLessonCompleted(tenantId: string, courseId: string, lessonId: string): LmsStateSnapshot {
    const state = this.loadState(tenantId);
    const existing = new Set(state.completedLessonsByCourse[courseId] || []);
    existing.add(lessonId);
    const completedList = Array.from(existing);

    const updated: LmsStateSnapshot = {
      ...state,
      completedLessonsByCourse: {
        ...state.completedLessonsByCourse,
        [courseId]: completedList,
      },
      courses: state.courses.map((course) => {
        if (course.id !== courseId) return course;
        const pct = Math.min(
          100,
          Math.round((completedList.length / Math.max(1, course.lessonsCount)) * 100)
        );
        return { ...course, completionRate: Math.max(course.completionRate, pct) };
      }),
      lastSyncedAt: new Date().toISOString(),
    };

    this.persistence.writeLocal(this.getKey(tenantId), updated);
    void this.persistence.saveSnapshot(tenantId, 'lms_state', updated);
    return updated;
  }

  enrollLearner(tenantId: string, courseId: string): LmsStateSnapshot {
    const state = this.loadState(tenantId);
    const updatedCourses = state.courses.map((course) =>
      course.id === courseId
        ? { ...course, enrolledCount: course.enrolledCount + 1 }
        : course
    );
    const updated: LmsStateSnapshot = {
      ...state,
      courses: updatedCourses,
      activeEnrollments: updatedCourses.reduce((sum, c) => sum + c.enrolledCount, 0),
      lastSyncedAt: new Date().toISOString(),
    };
    this.persistence.writeLocal(this.getKey(tenantId), updated);
    void this.persistence.saveSnapshot(tenantId, 'lms_state', updated);
    return updated;
  }

  getCompletionPercent(tenantId: string, courseId: string): number {
    const state = this.loadState(tenantId);
    const course = state.courses.find((c) => c.id === courseId);
    if (!course) return 0;
    const completed = state.completedLessonsByCourse[courseId]?.length || 0;
    return Math.min(100, Math.round((completed / Math.max(1, course.lessonsCount)) * 100));
  }
}

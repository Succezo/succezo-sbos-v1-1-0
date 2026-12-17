import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { authorizedFetch } from '../../utils/apiClient';
import { ModuleServiceId } from '../moduleRegistry';

type EduTabId = 'campus_admissions' | 'courses_lms' | 'assessments' | 'credentials_fees';

interface EducationMicroserviceModuleProps {
  tenantId?: string;
  enabledSubmodules?: string[];
  onNavigateModule?: (targetModuleId: ModuleServiceId) => void;
}

export const EducationMicroserviceModule: React.FC<EducationMicroserviceModuleProps> = ({
  enabledSubmodules,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<EduTabId>('campus_admissions');

  // Enrolment with prerequisite check
  const [enrolLearnerId, setEnrolLearnerId] = useState('');
  const [enrolCourseId, setEnrolCourseId] = useState('');
  const [waivePrereq, setWaivePrereq] = useState(false);

  // New learner
  const [learnerName, setLearnerName] = useState('');
  const [learnerEmail, setLearnerEmail] = useState('');

  // Attendance & Grading
  const [attLearnerId, setAttLearnerId] = useState('');
  const [attStatus, setAttStatus] = useState('present');

  const isSubEnabled = (subId: string) =>
    !enabledSubmodules || enabledSubmodules.length === 0 || enabledSubmodules.includes(subId);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authorizedFetch('/api/services/education/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to load Education platform.');
      setData(json);
      if (!enrolLearnerId && json.learners?.length > 0) setEnrolLearnerId(json.learners[0].id);
      if (!attLearnerId && json.learners?.length > 0) setAttLearnerId(json.learners[0].id);
      if (!enrolCourseId && json.courses?.length > 0) setEnrolCourseId(json.courses[json.courses.length - 1].id);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Education microservice.');
    } finally {
      setLoading(false);
    }
  }, [enrolLearnerId, attLearnerId, enrolCourseId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleAddLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerName.trim() || !learnerEmail.trim()) return;
    const res = await authorizedFetch('/api/services/education/admissions/learners', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: learnerName, email: learnerEmail }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to register learner.');
    setLearnerName('');
    setLearnerEmail('');
    notify(`Registered learner ${json.learner.fullName} (${json.learner.learnerCode}).`);
    void loadOverview();
  };

  const handleAdmitApplication = async (appId: string, status: 'admitted' | 'waitlisted') => {
    const res = await authorizedFetch(`/api/services/education/admissions/applications/${appId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Admission update failed.');
    notify(`Application updated to "${json.application.status}".`);
    void loadOverview();
  };

  const handleEnrolLearner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrolLearnerId || !enrolCourseId) return;
    const res = await authorizedFetch('/api/services/education/admissions/enrolments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        learnerId: enrolLearnerId,
        courseId: enrolCourseId,
        waivePrerequisites: waivePrereq,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Enrolment blocked by prerequisite rules.');
    notify(`Enrolled learner (${json.enrolment.id}).`);
    void loadOverview();
  };

  const handleLogAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const courseId = data?.courses?.[0]?.id;
    if (!attLearnerId || !courseId) return;
    const res = await authorizedFetch('/api/services/education/gradebook/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ learnerId: attLearnerId, courseId, status: attStatus }),
    });
    if (res.ok) {
      notify(`Recorded attendance (${attStatus}) and refreshed early-support signals.`);
      void loadOverview();
    }
  };

  const handleModerateGrade = async (gradeId: string, score: number) => {
    const res = await authorizedFetch(`/api/services/education/gradebook/grades/${gradeId}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        moderatedScorePercent: Math.min(100, score + 2),
        moderationNote: 'Second-marker rubric calibration adjustment (+2%)',
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Moderation failed.');
    notify(`Grade moderated to ${json.grade.finalScorePercent}% (${json.grade.letterGrade}).`);
    void loadOverview();
  };

  const handleReviewRecommendation = async (recId: string, decision: 'approved' | 'declined') => {
    const res = await authorizedFetch(`/api/services/education/credentials/recommendations/${recId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      notify(`Educator ${decision} personalized learning recommendation.`);
      void loadOverview();
    }
  };

  const handleIssueCredential = async (learnerId: string) => {
    const res = await authorizedFetch('/api/services/education/credentials/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        learnerId,
        programOrCourseId: data?.courses?.[1]?.id || data?.courses?.[0]?.id,
      }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error || 'Unable to issue credential.');
    notify(`Issued evidence-backed credential with SHA-256 hash ${json.credential.verificationHashSha256.slice(0, 14)}...`);
    void loadOverview();
  };

  if (loading && !data) {
    return <div className="p-6 text-sm text-slate-600 dark:text-slate-300">Loading Education & Learning Workspace...</div>;
  }

  const summary = data?.summary;
  const learners: any[] = data?.learners || [];
  const courses: any[] = data?.courses || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Education & Multi-Model Academic Learning Suite
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Institutions & campuses · Prerequisite-gated enrolments · Rubrics, moderation & integrity · Evidence-backed credentials · Fair early-support signals
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline ml-3">Dismiss</button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Learners', value: summary?.totalLearners ?? 0 },
          { label: 'Courses', value: summary?.totalCourses ?? 0 },
          { label: 'Active Enrolments', value: summary?.activeEnrolments ?? 0 },
          { label: 'Pending Admissions', value: summary?.pendingAdmissions ?? 0 },
          { label: 'Early-Support Watch', value: summary?.earlySupportCount ?? 0 },
          { label: 'Credentials Issued', value: summary?.issuedCredentials ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Submodule Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'campus_admissions' as const, sub: 'education.campus_admissions', label: 'Campuses, Learners & Enrolment', icon: GraduationCap },
          { id: 'courses_lms' as const, sub: 'education.courses_lms', label: 'Courses, Paths & LMS/SCORM', icon: BookOpen },
          { id: 'assessments' as const, sub: 'education.assessments', label: 'Rubrics, Gradebook & Attendance', icon: ClipboardCheck },
          { id: 'credentials_fees' as const, sub: 'education.credentials_fees', label: 'Credentials, Fees & Early Support', icon: Award },
        ].map((tab) => {
          const Icon = tab.icon;
          const enabled = isSubEnabled(tab.sub);
          return (
            <button
              key={tab.id}
              type="button"
              disabled={!enabled}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              } ${!enabled ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Campuses, Learners, Guardians, Accommodations, Admissions & Enrolment */}
      {activeTab === 'campus_admissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleAddLearner}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Register Learner</div>
              <input
                value={learnerName}
                onChange={(e) => setLearnerName(e.target.value)}
                placeholder="Learner full name"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
              <input
                type="email"
                value={learnerEmail}
                onChange={(e) => setLearnerEmail(e.target.value)}
                placeholder="Learner email"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                required
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                <Plus className="w-3.5 h-3.5" /> Add Learner
              </button>
            </form>

            <form
              onSubmit={handleEnrolLearner}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Prerequisite-Validated Course Enrolment
              </div>
              <select
                value={enrolLearnerId}
                onChange={(e) => setEnrolLearnerId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {learners.map((l) => (
                  <option key={l.id} value={l.id}>{l.fullName} ({l.learnerCode})</option>
                ))}
              </select>
              <select
                value={enrolCourseId}
                onChange={(e) => setEnrolCourseId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}: {c.title} {c.prerequisiteCourseIds?.length > 0 ? `(Prereqs: ${c.prerequisiteCourseIds.length})` : ''}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={waivePrereq} onChange={(e) => setWaivePrereq(e.target.checked)} />
                <span>Academic Advisor prerequisite waiver</span>
              </label>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
              >
                Validate & Enrol
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Admissions Queue ({data?.admissions?.length || 0}) & Active Learners ({learners.length})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {(data?.admissions || []).map((a: any) => (
                  <div key={a.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">
                        Applicant: {a.applicantName} · {a.programId}
                      </div>
                      <div className="text-slate-500 font-mono">status:{a.status} · guardian:{a.guardianName || 'None'}</div>
                    </div>
                    {(a.status === 'applied' || a.status === 'under_review') && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleAdmitApplication(a.id, 'admitted')}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                        >
                          Admit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAdmitApplication(a.id, 'waitlisted')}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                        >
                          Waitlist
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {learners.map((l) => (
                  <div key={l.id} className="p-3.5">
                    <div className="font-medium text-slate-900 dark:text-white">
                      {l.fullName} <span className="font-mono text-slate-500">({l.learnerCode})</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Accommodations: {(l.accommodations || []).length > 0 ? l.accommodations.map((ac: any) => ac.multiplierOrDetail).join('; ') : 'Standard'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Courses, Learning Paths, Timetable & LMS/SCORM/LTI */}
      {activeTab === 'courses_lms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
              Program Catalogue, Learning Paths & LTI/SCORM/xAPI Delivery ({courses.length})
            </div>
            {courses.map((c) => (
              <div key={c.id} className="p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Step {c.learningPathOrder}. {c.code} — {c.title}
                  </span>
                  <span className="font-mono text-slate-500">{c.credits} credits · {c.lmsIntegration?.standard}</span>
                </div>
                <div className="text-slate-500">
                  Instructor: {c.instructorName} · Competencies: {(c.competencyTags || []).join(', ')}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  Published Lessons ({c.lessons?.length || 0}): {(c.lessons || []).map((les: any) => les.title).join(' / ')}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white">
              Timetable & Scheduled Sessions ({data?.timetable?.length || 0})
            </div>
            {(data?.timetable || []).map((tt: any) => (
              <div key={tt.id} className="p-3.5 text-xs">
                <div className="font-medium text-slate-900 dark:text-white">
                  {tt.dayOfWeek} · {tt.startTime}–{tt.endTime} ({tt.sessionDate})
                </div>
                <div className="text-slate-500 mt-0.5">
                  {tt.instructorName} · {tt.roomOrLink}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Attendance, Rubrics, Assessments, Integrity & Grade Moderation */}
      {activeTab === 'assessments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleLogAttendance}
            className="lg:col-span-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 h-fit"
          >
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Record Session Attendance</div>
            <select
              value={attLearnerId}
              onChange={(e) => setAttLearnerId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {learners.map((l) => (
                <option key={l.id} value={l.id}>{l.fullName}</option>
              ))}
            </select>
            <select
              value={attStatus}
              onChange={(e) => setAttStatus(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
              <option value="absent">Absent</option>
            </select>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900"
            >
              Save Attendance
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
              Gradebook, Rubric Scoring, Integrity & Moderation ({data?.grades?.length || 0})
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {(data?.grades || []).map((g: any) => (
                <div key={g.id} className="p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Attempt #{g.attemptNumber} ({g.assessmentVersion}) · Score {g.finalScorePercent}% ({g.letterGrade})
                    </span>
                    <span className="font-mono text-slate-500">
                      integrity:{g.integrityStatus} · {g.moderationStatus}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">Feedback: {g.feedbackText}</div>
                  {g.accommodationsApplied?.length > 0 && (
                    <div className="text-slate-500">Accommodations applied: {g.accommodationsApplied.join(', ')}</div>
                  )}
                  {g.moderationStatus === 'unmoderated' && (
                    <button
                      type="button"
                      onClick={() => void handleModerateGrade(g.id, g.rawScorePercent)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                    >
                      Run Second-Marker Moderation
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Evidence-Backed Credentials, Fees, Educator Oversight & Fair Early-Support Signals */}
      {activeTab === 'credentials_fees' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> Transparent Early-Support Signals (Documented Attendance & Progress Only)
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {(data?.earlySupportSignals || []).map((sig: any) => (
                  <div key={sig.learnerId} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">{sig.learnerName}</span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        att {sig.attendanceRatePercent}% · prog {sig.avgProgressPercent}% · avg {sig.avgGradePercent}% · {sig.riskLevel}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Documented Factors: {(sig.documentedFactors || []).join(' ')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Fairness Guardrail: Evaluates documented academic records only; excludes demographic attributes.
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-white">
                Educator-Reviewed Recommendations ({data?.recommendations?.length || 0})
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {(data?.recommendations || []).map((r: any) => (
                  <div key={r.id} className="p-3.5 space-y-2">
                    <div className="font-medium text-slate-900 dark:text-white">{r.suggestion}</div>
                    <div className="text-slate-500">Basis: {(r.documentedBasis || []).join(' · ')} · status:{r.status}</div>
                    {r.status === 'pending_educator_review' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewRecommendation(r.id, 'approved')}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewRecommendation(r.id, 'declined')}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Evidence-Backed Credentials ({data?.credentials?.length || 0})
                </div>
                {learners[0] && (
                  <button
                    type="button"
                    onClick={() => void handleIssueCredential(learners[0].id)}
                    className="px-2.5 py-1 text-xs rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-medium whitespace-nowrap"
                  >
                    Issue Verified Credential
                  </button>
                )}
              </div>
              {(data?.credentials || []).map((cred: any) => (
                <div key={cred.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">{cred.title}</div>
                  <div className="font-mono text-[11px] text-slate-500 break-all">
                    SHA-256: {cred.verificationHashSha256}
                  </div>
                  <div className="text-slate-500">Evidence grades: {cred.evidenceGradeIds?.length || 0}</div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Fee & Payment References ({data?.fees?.length || 0})
              </div>
              {(data?.fees || []).map((f: any) => (
                <div key={f.id} className="text-xs flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                  <span className="font-mono text-slate-800 dark:text-slate-200">{f.invoiceRef}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    ₹{Number(f.paidINR).toLocaleString()} / ₹{Number(f.amountINR).toLocaleString()} · {f.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

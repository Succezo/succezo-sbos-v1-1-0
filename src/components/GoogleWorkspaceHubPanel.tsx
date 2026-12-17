import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Link2,
  ListTodo,
  Mail,
  Presentation,
  RefreshCw,
  Send,
  Sparkles,
  Tv,
  X,
  CirclePlay as Youtube,
} from 'lucide-react';
import { LmsCourse, LmsLearningPath, LmsLesson, LmsQuizQuestion } from '../types';
import {
  DriveCourseFile,
  YouTubePlaylistSummary,
  clearLmsWorkspaceAccessToken,
  fetchDriveCourseFiles,
  fetchYouTubeChannelPlaylists,
  fetchYouTubePlaylistVideos,
  getLmsWorkspaceAccessToken,
  getLmsWorkspaceEmail,
  parseGoogleDriveResourceInput,
  signInWithWorkspaceGoogle,
} from '../services/googleLmsMediaService';
import {
  CalendarEventSummary,
  GeminiLmsAssistResult,
  GmailMessageSummary,
  GoogleTaskItem,
  YouTubeChannelProfile,
  checkGeminiServerStatus,
  createCalendarEvent,
  fetchCalendarEvents,
  fetchGmailMessages,
  fetchGoogleTasks,
  fetchYouTubeChannelProfile,
  launchGoogleDrivePicker,
  requestLmsGeminiAssist,
  sendGmailMessage,
} from '../services/googleWorkspaceSuiteService';
import { GoogleDriveFileRenderer } from './GoogleDriveFileRenderer';

interface GoogleWorkspaceHubPanelProps {
  accentColor: string;
  courses?: LmsCourse[];
  learningPaths?: LmsLearningPath[];
  onUpdateCourses?: (updated: LmsCourse[]) => void;
  onOpenDrivePickerModal?: () => void;
  onOpenLmsAcademy?: () => void;
}

type SuiteSubTab = 'overview' | 'drive' | 'youtube' | 'gmail' | 'calendar' | 'tasks_ai';

type PendingMutation =
  | {
      type: 'gmail';
      to: string;
      subject: string;
      body: string;
    }
  | {
      type: 'calendar';
      summary: string;
      description: string;
      startIso: string;
      endIso: string;
      attendeeEmail?: string;
    };

export const GoogleWorkspaceHubPanel: React.FC<GoogleWorkspaceHubPanelProps> = ({
  accentColor,
  courses = [],
  learningPaths = [],
  onUpdateCourses,
  onOpenDrivePickerModal,
  onOpenLmsAcademy,
}) => {
  const [subTab, setSubTab] = useState<SuiteSubTab>('overview');
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getLmsWorkspaceAccessToken()
  );
  const [connectedEmail, setConnectedEmail] = useState<string | null>(() =>
    getLmsWorkspaceEmail()
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Live service datasets
  const [driveFiles, setDriveFiles] = useState<DriveCourseFile[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [activeDrivePreview, setActiveDrivePreview] = useState<DriveCourseFile | null>(null);
  const [directDriveUrl, setDirectDriveUrl] = useState('');
  const [directDriveTitle, setDirectDriveTitle] = useState('');

  const [ytChannel, setYtChannel] = useState<YouTubeChannelProfile | null>(null);
  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistSummary[]>([]);
  const [targetCourseId, setTargetCourseId] = useState<string>(courses[0]?.id || '');

  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('Succezo Academy Cohort Briefing');
  const [emailBody, setEmailBody] = useState(
    'Your updated learning path materials and protected workshop briefings are now live inside the Academy LMS.'
  );

  const [calendarEvents, setCalendarEvents] = useState<CalendarEventSummary[]>([]);
  const [calSummary, setCalSummary] = useState('Academy Live Cohort Q&A');
  const [calDateTime, setCalDateTime] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000);
    tomorrow.setMinutes(0, 0, 0);
    return tomorrow.toISOString().slice(0, 16);
  });
  const [calDurationMin, setCalDurationMin] = useState(45);
  const [calAttendee, setCalAttendee] = useState('');

  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);

  // Gemini AI Server Status & Copilot
  const [geminiStatus, setGeminiStatus] = useState<{ configured: boolean; model: string }>({
    configured: false,
    model: 'gemini-4-hydrogen',
  });
  const [aiTask, setAiTask] = useState<'outline' | 'quiz' | 'summary'>('outline');
  const [aiTopic, setAiTopic] = useState('');
  const [aiPathTitle, setAiPathTitle] = useState(learningPaths[0]?.title || '');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<GeminiLmsAssistResult | null>(null);

  // Explicit Confirmation Dialog for Mutating Actions (Gmail Send / Calendar Create)
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [mutating, setMutating] = useState(false);

  useEffect(() => {
    checkGeminiServerStatus().then(setGeminiStatus);
  }, []);

  useEffect(() => {
    if (!targetCourseId && courses.length > 0) {
      setTargetCourseId(courses[0].id);
    }
  }, [courses, targetCourseId]);

  const syncAllWorkspaceServices = async (token: string) => {
    setSyncingAll(true);
    setErrorBanner(null);
    const results = await Promise.allSettled([
      fetchDriveCourseFiles(token, driveSearch, true),
      fetchYouTubeChannelProfile(token),
      fetchYouTubeChannelPlaylists(token),
      fetchGmailMessages(token, 6),
      fetchCalendarEvents(token, 8),
      fetchGoogleTasks(token),
    ]);

    const warnings: string[] = [];
    if (results[0].status === 'fulfilled') setDriveFiles(results[0].value);
    else warnings.push(`Drive: ${results[0].reason?.message || 'sync error'}`);

    if (results[1].status === 'fulfilled') setYtChannel(results[1].value);
    else warnings.push(`YouTube Channel: ${results[1].reason?.message || 'sync error'}`);

    if (results[2].status === 'fulfilled') setYtPlaylists(results[2].value);
    else warnings.push(`YouTube Playlists: ${results[2].reason?.message || 'sync error'}`);

    if (results[3].status === 'fulfilled') setGmailMessages(results[3].value);
    else warnings.push(`Gmail: ${results[3].reason?.message || 'sync error'}`);

    if (results[4].status === 'fulfilled') setCalendarEvents(results[4].value);
    else warnings.push(`Calendar: ${results[4].reason?.message || 'sync error'}`);

    if (results[5].status === 'fulfilled') setGoogleTasks(results[5].value);
    else warnings.push(`Tasks: ${results[5].reason?.message || 'sync error'}`);

    if (warnings.length > 0) {
      setErrorBanner(`Partial sync alerts: ${warnings.join(' · ')}`);
    } else {
      setStatusBanner(
        'All Google Workspace services (Drive, YouTube, Gmail, Calendar, Docs/Sheets/Slides, Tasks) synced in one session.'
      );
    }
    setSyncingAll(false);
  };

  const handleConnectAllInOne = async () => {
    setAuthLoading(true);
    setErrorBanner(null);
    try {
      const { user, accessToken: token } = await signInWithWorkspaceGoogle();
      setAccessToken(token);
      setConnectedEmail(user.email || user.displayName || 'Connected Account');
      await syncAllWorkspaceServices(token);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Google Workspace authentication failed or was cancelled.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDisconnectMemoryToken = () => {
    clearLmsWorkspaceAccessToken();
    setAccessToken(null);
    setConnectedEmail(null);
    setDriveFiles([]);
    setYtChannel(null);
    setYtPlaylists([]);
    setGmailMessages([]);
    setCalendarEvents([]);
    setGoogleTasks([]);
    setStatusBanner('Cleared in-memory Google Workspace OAuth token.');
  };

  const handleBindPlaylistToCourse = async (playlist: YouTubePlaylistSummary) => {
    if (!accessToken || !onUpdateCourses || !targetCourseId) return;
    setErrorBanner(null);
    try {
      const videos = await fetchYouTubePlaylistVideos(accessToken, playlist.id);
      const updated = courses.map((c) => {
        if (c.id !== targetCourseId) return c;
        const nextModuleId = `mod-yt-${playlist.id}`;
        const existingIdx = c.modules.findIndex(
          (m) => m.youtubePlaylistId === playlist.id || m.id === nextModuleId
        );
        const mappedLessons: LmsLesson[] = videos.map((v, idx) => ({
          id: `les-yt-${playlist.id}-${idx + 1}`,
          moduleId: nextModuleId,
          title: v.title,
          summary:
            v.description.slice(0, 140) || `YouTube briefing synced from "${playlist.title}".`,
          order: idx + 1,
          mediaType: 'video' as const,
          youtubeVideoId: v.videoId,
          durationMinutes: 10,
          requiredPlan: c.requiredPlan,
          xpReward: 120,
          skillTag: c.category,
        }));

        const nextMod = {
          id: nextModuleId,
          courseId: c.id,
          title: `YouTube: ${playlist.title}`,
          description: `Protected unlisted/private YouTube playlist synced for ${c.title}.`,
          order: existingIdx >= 0 ? c.modules[existingIdx].order : c.modules.length + 1,
          requiredPlan: c.requiredPlan,
          youtubePlaylistId: playlist.id,
          youtubePlaylistTitle: playlist.title,
          lessons: mappedLessons,
        };

        const modules =
          existingIdx >= 0
            ? c.modules.map((m, i) => (i === existingIdx ? nextMod : m))
            : [...c.modules, nextMod];

        return { ...c, modules };
      });
      onUpdateCourses(updated);
      setStatusBanner(
        `Synced playlist "${playlist.title}" (${videos.length} lessons) into course curriculum.`
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to bind YouTube playlist.');
    }
  };

  const handleRunOfficialPicker = async () => {
    if (!accessToken) {
      await handleConnectAllInOne();
      return;
    }
    try {
      const picked = await launchGoogleDrivePicker(accessToken, {
        allowFolders: true,
        multiSelect: true,
      });
      if (picked.length > 0) {
        setDriveFiles((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...picked.filter((p) => !existingIds.has(p.id)), ...prev];
        });
        setActiveDrivePreview(picked[0]);
        setStatusBanner(`Picked ${picked.length} Google Drive file(s)/folder(s).`);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to open Google Picker inside iframe.');
    }
  };

  const handleStageDirectDrive = () => {
    if (!directDriveUrl.trim()) return;
    const parsed = parseGoogleDriveResourceInput(directDriveUrl);
    const file: DriveCourseFile = {
      id: parsed.id,
      name: directDriveTitle.trim() || `Drive ${parsed.kindLabel}`,
      mimeType: parsed.mimeType,
      kindLabel: parsed.kindLabel,
      resourceType: parsed.resourceType,
      embedUrl: parsed.embedUrl,
      webViewLink: directDriveUrl.startsWith('http') ? directDriveUrl.trim() : undefined,
    };
    setDriveFiles((prev) => [file, ...prev.filter((x) => x.id !== file.id)]);
    setActiveDrivePreview(file);
    setDirectDriveUrl('');
    setDirectDriveTitle('');
    setStatusBanner(`Previewing direct resource "${file.name}".`);
  };

  const handleConfirmMutation = async () => {
    if (!pendingMutation || !accessToken) return;
    setMutating(true);
    setErrorBanner(null);
    try {
      if (pendingMutation.type === 'gmail') {
        await sendGmailMessage(accessToken, {
          to: pendingMutation.to,
          subject: pendingMutation.subject,
          body: pendingMutation.body,
        });
        setStatusBanner(`Email dispatched to ${pendingMutation.to} via Gmail API.`);
        setEmailTo('');
        const refreshed = await fetchGmailMessages(accessToken, 6);
        setGmailMessages(refreshed);
      } else if (pendingMutation.type === 'calendar') {
        await createCalendarEvent(accessToken, {
          summary: pendingMutation.summary,
          description: pendingMutation.description,
          startIso: pendingMutation.startIso,
          endIso: pendingMutation.endIso,
          attendeeEmail: pendingMutation.attendeeEmail,
        });
        setStatusBanner(
          `Google Calendar event "${pendingMutation.summary}" scheduled successfully.`
        );
        const refreshed = await fetchCalendarEvents(accessToken, 8);
        setCalendarEvents(refreshed);
      }
      setPendingMutation(null);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Workspace operation failed.');
      setPendingMutation(null);
    } finally {
      setMutating(false);
    }
  };

  const handleAskGeminiCopilot = async () => {
    if (!aiTopic.trim()) {
      setErrorBanner('Enter a lesson topic or material title for Gemini AI.');
      return;
    }
    setAiLoading(true);
    setErrorBanner(null);
    try {
      const res = await requestLmsGeminiAssist({
        task: aiTask,
        topic: aiTopic.trim(),
        learningPathTitle: aiPathTitle || undefined,
        resourceNames: driveFiles.slice(0, 8).map((f) => f.name),
      });
      setAiResult(res);
      setStatusBanner(`Gemini AI (${res.model || geminiStatus.model}) generated ${aiTask} output.`);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Gemini AI request failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAppendAiQuizToCourse = () => {
    if (!aiResult?.quizQuestions?.length || !onUpdateCourses || !targetCourseId) return;
    const generatedQs: LmsQuizQuestion[] = aiResult.quizQuestions.map((q, idx) => ({
      id: `q-ai-${Date.now()}-${idx}`,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    }));

    const updated = courses.map((c) => {
      if (c.id !== targetCourseId) return c;
      const firstMod = c.modules[0];
      if (!firstMod) return c;
      const newLesson: LmsLesson = {
        id: `les-ai-${Date.now().toString(36)}`,
        moduleId: firstMod.id,
        title: aiResult.title || `AI Assessment: ${aiTopic}`,
        summary: aiResult.summary || 'Assessment & takeaways generated by Gemini AI Copilot.',
        order: firstMod.lessons.length + 1,
        mediaType: 'drive_doc',
        durationMinutes: 8,
        requiredPlan: c.requiredPlan,
        xpReward: 150,
        skillTag: c.category,
        quiz: {
          id: `quiz-ai-${Date.now().toString(36)}`,
          passingScore: 70,
          questions: generatedQs,
        },
      };
      return {
        ...c,
        modules: c.modules.map((m, idx) =>
          idx === 0 ? { ...m, lessons: [...m.lessons, newLesson] } : m
        ),
      };
    });
    onUpdateCourses(updated);
    setStatusBanner('Appended AI-generated assessment lesson into selected course.');
  };

  const servicesSummary = [
    {
      id: 'drive',
      name: 'Google Drive & Picker',
      detail: accessToken ? `${driveFiles.length} docs & folders synced` : 'Requires OAuth sign-in',
      connected: Boolean(accessToken),
      icon: FolderOpen,
    },
    {
      id: 'office',
      name: 'Docs · Sheets · Slides',
      detail: accessToken ? 'Metadata & Sandboxed Iframe active' : 'Readonly scopes armed',
      connected: Boolean(accessToken),
      icon: Presentation,
    },
    {
      id: 'youtube',
      name: 'YouTube Channel',
      detail: ytChannel ? `${ytChannel.title} (${ytPlaylists.length} lists)` : 'Requires OAuth sign-in',
      connected: Boolean(accessToken),
      icon: Youtube,
    },
    {
      id: 'gmail',
      name: 'Gmail Concierge',
      detail: accessToken ? `${gmailMessages.length} recent threads` : 'Read & Confirmed Send ready',
      connected: Boolean(accessToken),
      icon: Mail,
    },
    {
      id: 'calendar',
      name: 'Google Calendar',
      detail: accessToken ? `${calendarEvents.length} upcoming sessions` : 'Live Cohort Events ready',
      connected: Boolean(accessToken),
      icon: Calendar,
    },
    {
      id: 'tasks',
      name: 'Google Tasks',
      detail: accessToken ? `${googleTasks.length} action items` : 'Task list sync ready',
      connected: Boolean(accessToken),
      icon: ListTodo,
    },
    {
      id: 'gemini',
      name: 'Gemini AI Server Engine',
      detail: geminiStatus.configured
        ? `${geminiStatus.model} ready (server-side)`
        : 'Server GEMINI_API_KEY not set',
      connected: geminiStatus.configured,
      icon: Bot,
    },
  ];

  const subTabs: { id: SuiteSubTab; label: string }[] = [
    { id: 'overview', label: 'Unified Suite Status' },
    { id: 'drive', label: 'Drive, Docs & Picker' },
    { id: 'youtube', label: 'YouTube Channel' },
    { id: 'gmail', label: 'Gmail' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'tasks_ai', label: 'Tasks & Gemini AI' },
  ];

  return (
    <div className="space-y-5">
      {/* Unified One-Go OAuth & Services Header */}
      <div className="p-4 sm:p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400">
            All-In-One Google Workspace & AI Configurator
          </div>
          <h3 className="text-base sm:text-lg font-bold text-neutral-950 dark:text-white">
            Mail · Drive · Docs/Sheets/Slides · YouTube · Calendar · Tasks · Gemini AI
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Configure and operate every Google Workspace & LMS media service in one unified in-memory OAuth session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!accessToken ? (
            <button
              type="button"
              onClick={handleConnectAllInOne}
              disabled={authLoading}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 shadow-sm hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{authLoading ? 'Authorizing Suite...' : 'Sign in with Google (All Services)'}</span>
            </button>
          ) : (
            <>
              <span className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-mono text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{connectedEmail || 'Workspace Connected'}</span>
              </span>
              <button
                type="button"
                onClick={() => syncAllWorkspaceServices(accessToken)}
                disabled={syncingAll}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                <span>{syncingAll ? 'Syncing...' : 'Sync All Services'}</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnectMemoryToken}
                className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-mono cursor-pointer"
              >
                Revoke Session
              </button>
            </>
          )}

          {onOpenDrivePickerModal && (
            <button
              type="button"
              onClick={onOpenDrivePickerModal}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Map Drive to Learning Paths</span>
            </button>
          )}

          {onOpenLmsAcademy && (
            <button
              type="button"
              onClick={onOpenLmsAcademy}
              className="px-3.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Open LMS Workspace</span>
            </button>
          )}
        </div>
      </div>

      {statusBanner && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-mono text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-emerald-700 dark:text-emerald-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorBanner && (
        <div className="px-4 py-2.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs font-mono text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-neutral-200 dark:border-neutral-800 text-xs font-mono">
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap cursor-pointer ${
              subTab === t.id
                ? 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 font-semibold'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. UNIFIED SUITE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {servicesSummary.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span
                    className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                      svc.connected
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-500'
                    }`}
                  >
                    {svc.connected ? 'Active' : 'Standby'}
                  </span>
                </div>
                <div className="text-sm font-bold text-neutral-950 dark:text-white">{svc.name}</div>
                <div className="text-xs font-mono text-neutral-500">{svc.detail}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. DRIVE, DOCS, SHEETS, SLIDES & PICKER */}
      {subTab === 'drive' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  Drive Picker & File Explorer
                </div>
                <button
                  type="button"
                  onClick={handleRunOfficialPicker}
                  style={{ backgroundColor: accentColor }}
                  className="px-3 py-1 rounded-lg text-[11px] font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer"
                >
                  Open Google Picker
                </button>
              </div>

              {accessToken && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    placeholder="Filter Docs, Slides, Sheets, Folders..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => syncAllWorkspaceServices(accessToken)}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-mono cursor-pointer"
                  >
                    Find
                  </button>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                {driveFiles.length === 0 ? (
                  <div className="p-4 text-xs font-mono text-neutral-500 text-center">
                    {accessToken
                      ? 'No Drive items loaded yet. Click Find or Open Google Picker.'
                      : 'Sign in with Google above or configure a direct Drive URL below.'}
                  </div>
                ) : (
                  driveFiles.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveDrivePreview(f)}
                      className={`w-full p-2.5 text-left flex items-center justify-between gap-2 text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900/60 cursor-pointer ${
                        activeDrivePreview?.id === f.id ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {f.resourceType === 'folder' ? (
                          <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : f.kindLabel === 'Sheets / XLS' ? (
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : f.kindLabel === 'Slides / PPT' ? (
                          <Presentation className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-sky-600 shrink-0" />
                        )}
                        <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                          {f.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                        {f.kindLabel}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Direct Link Preview */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-2.5">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-neutral-900 dark:text-white">
                <Link2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Direct Drive File / Folder Embed Test</span>
              </div>
              <input
                type="text"
                value={directDriveUrl}
                onChange={(e) => setDirectDriveUrl(e.target.value)}
                placeholder="Paste Google Doc, Slide, Sheet, PDF, or Folder URL"
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={directDriveTitle}
                  onChange={(e) => setDirectDriveTitle(e.target.value)}
                  placeholder="Optional display title"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
                />
                <button
                  type="button"
                  onClick={handleStageDirectDrive}
                  className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 text-xs font-mono font-semibold cursor-pointer"
                >
                  Render
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {activeDrivePreview ? (
              <GoogleDriveFileRenderer
                fileId={activeDrivePreview.id}
                fileName={activeDrivePreview.name}
                mimeType={activeDrivePreview.mimeType}
                resourceType={activeDrivePreview.resourceType}
                webViewLink={activeDrivePreview.webViewLink}
                heightClass="h-[440px]"
                onAuthChange={(tok) => setAccessToken(tok)}
              />
            ) : (
              <div className="h-[440px] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 flex items-center justify-center p-6 text-center text-xs font-mono text-neutral-500">
                Select any Drive file/folder on the left or configure a direct URL to render it inside the sandboxed Drive File Renderer.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. YOUTUBE CHANNEL & PLAYLISTS */}
      {subTab === 'youtube' && (
        <div className="space-y-4">
          {ytChannel ? (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {ytChannel.thumbnailUrl ? (
                  <img
                    src={ytChannel.thumbnailUrl}
                    alt={ytChannel.title}
                    className="w-11 h-11 rounded-full border border-neutral-200 dark:border-neutral-700"
                  />
                ) : (
                  <Tv className="w-8 h-8 text-rose-600" />
                )}
                <div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-white">
                    {ytChannel.title}
                  </div>
                  <div className="text-xs font-mono text-neutral-500">
                    {ytChannel.customUrl || ytChannel.id}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-neutral-500">Subscribers:</span>{' '}
                  <strong>{Number(ytChannel.subscriberCount).toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-neutral-500">Videos:</span>{' '}
                  <strong>{Number(ytChannel.videoCount).toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-neutral-500">Playlists:</span>{' '}
                  <strong>{ytPlaylists.length}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-500 text-center">
              Sign in with Google above to inspect your YouTube Channel profile & unlisted/private LMS playlists.
            </div>
          )}

          {courses.length > 0 && onUpdateCourses && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="text-neutral-500">Target Course for Playlist Binding:</span>
              <select
                value={targetCourseId}
                onChange={(e) => setTargetCourseId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {ytPlaylists.map((pl) => (
              <div
                key={pl.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-neutral-500">
                    <span>{pl.privacyStatus}</span>
                    <span>{pl.itemCount} videos</span>
                  </div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-white mt-1">
                    {pl.title}
                  </div>
                  {pl.description && (
                    <p className="text-xs text-neutral-500 line-clamp-2 mt-1">{pl.description}</p>
                  )}
                </div>

                {onUpdateCourses && courses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBindPlaylistToCourse(pl)}
                    style={{ backgroundColor: accentColor }}
                    className="w-full py-1.5 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer"
                  >
                    Sync Playlist as Protected Module
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. GMAIL CONCIERGE */}
      {subTab === 'gmail' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-600" />
              <span>Recent Gmail Threads</span>
            </div>
            {gmailMessages.length === 0 ? (
              <div className="p-4 text-xs font-mono text-neutral-500">
                {accessToken ? 'No messages retrieved.' : 'Connect Google Workspace to view inbox messages.'}
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-80 overflow-y-auto">
                {gmailMessages.map((msg) => (
                  <div key={msg.id} className="py-2.5 space-y-1">
                    <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                      {msg.subject}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 truncate">{msg.from}</div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                      {msg.snippet}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-amber-600" />
              <span>Send Cohort Dispatch via Gmail</span>
            </div>
            <input
              type="email"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="Recipient email (e.g. learner@domain.com)"
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
            />
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
            />
            <textarea
              rows={4}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
            />
            <button
              type="button"
              disabled={!accessToken || !emailTo.trim()}
              onClick={() =>
                setPendingMutation({
                  type: 'gmail',
                  to: emailTo.trim(),
                  subject: emailSubject.trim(),
                  body: emailBody,
                })
              }
              style={accessToken && emailTo.trim() ? { backgroundColor: accentColor } : undefined}
              className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 bg-neutral-400 disabled:opacity-50 cursor-pointer"
            >
              Review & Confirm Email Send
            </button>
          </div>
        </div>
      )}

      {/* 5. GOOGLE CALENDAR */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-600" />
              <span>Upcoming Google Calendar Sessions</span>
            </div>
            {calendarEvents.length === 0 ? (
              <div className="p-4 text-xs font-mono text-neutral-500">
                {accessToken ? 'No upcoming events found.' : 'Connect Google Workspace to load Calendar.'}
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-80 overflow-y-auto">
                {calendarEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 space-y-0.5">
                    <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {ev.summary}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">
                      {new Date(ev.start).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="text-sm font-bold text-neutral-950 dark:text-white">
              Schedule Live Cohort / Workshop Event
            </div>
            <input
              type="text"
              value={calSummary}
              onChange={(e) => setCalSummary(e.target.value)}
              placeholder="Event summary"
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="datetime-local"
                value={calDateTime}
                onChange={(e) => setCalDateTime(e.target.value)}
                className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
              />
              <input
                type="number"
                min={15}
                max={240}
                value={calDurationMin}
                onChange={(e) => setCalDurationMin(Number(e.target.value) || 45)}
                className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
              />
            </div>
            <input
              type="email"
              value={calAttendee}
              onChange={(e) => setCalAttendee(e.target.value)}
              placeholder="Optional attendee email"
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
            />
            <button
              type="button"
              disabled={!accessToken || !calSummary.trim()}
              onClick={() => {
                const start = new Date(calDateTime);
                const end = new Date(start.getTime() + calDurationMin * 60000);
                setPendingMutation({
                  type: 'calendar',
                  summary: calSummary.trim(),
                  description: 'Scheduled from Succezo Google Workspace Configurator.',
                  startIso: start.toISOString(),
                  endIso: end.toISOString(),
                  attendeeEmail: calAttendee.trim() || undefined,
                });
              }}
              style={accessToken && calSummary.trim() ? { backgroundColor: accentColor } : undefined}
              className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 bg-neutral-400 disabled:opacity-50 cursor-pointer"
            >
              Review & Confirm Calendar Event
            </button>
          </div>
        </div>
      )}

      {/* 6. GOOGLE TASKS & SERVER-SIDE GEMINI AI COPILOT */}
      {subTab === 'tasks_ai' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-amber-600" />
              <span>Google Tasks Sync</span>
            </div>
            {googleTasks.length === 0 ? (
              <div className="p-4 text-xs font-mono text-neutral-500">
                {accessToken ? 'No tasks in primary task list.' : 'Connect Google Workspace to sync Google Tasks.'}
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-96 overflow-y-auto">
                {googleTasks.map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span
                      className={
                        t.status === 'completed'
                          ? 'line-through text-neutral-400'
                          : 'text-neutral-900 dark:text-neutral-100'
                      }
                    >
                      {t.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-neutral-500">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-amber-600" />
                <span>Gemini AI Curriculum & Assessment Copilot</span>
              </div>
              <span className="text-[10px] font-mono text-neutral-500">
                Server Model: {geminiStatus.model}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={aiTask}
                onChange={(e) => setAiTask(e.target.value as 'outline' | 'quiz' | 'summary')}
                className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-mono"
              >
                <option value="outline">Module Outline + Quiz</option>
                <option value="quiz">3-Question Assessment</option>
                <option value="summary">Executive Summary</option>
              </select>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Topic (e.g. Zero-Trust OAuth & Drive Mapping)"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
              />
            </div>

            {learningPaths.length > 0 && (
              <select
                value={aiPathTitle}
                onChange={(e) => setAiPathTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
              >
                {learningPaths.map((lp) => (
                  <option key={lp.id} value={lp.title}>
                    Context Path: {lp.title}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={aiLoading}
              onClick={handleAskGeminiCopilot}
              style={{ backgroundColor: accentColor }}
              className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer disabled:opacity-50"
            >
              {aiLoading ? 'Synthesizing via Server Gemini...' : 'Generate with Gemini AI'}
            </button>

            {aiResult && (
              <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 space-y-3 text-xs">
                <div className="font-bold text-neutral-950 dark:text-white">{aiResult.title}</div>
                <p className="text-neutral-700 dark:text-neutral-300">{aiResult.summary}</p>
                {aiResult.keyTakeaways && aiResult.keyTakeaways.length > 0 && (
                  <ul className="list-disc pl-4 space-y-1 text-neutral-600 dark:text-neutral-400">
                    {aiResult.keyTakeaways.map((k, idx) => (
                      <li key={idx}>{k}</li>
                    ))}
                  </ul>
                )}
                {aiResult.quizQuestions && aiResult.quizQuestions.length > 0 && onUpdateCourses && (
                  <button
                    type="button"
                    onClick={handleAppendAiQuizToCourse}
                    className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-mono font-semibold cursor-pointer"
                  >
                    + Append {aiResult.quizQuestions.length} Quiz Questions to Course
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explicit User Confirmation Modal for Gmail Send & Calendar Event Creation */}
      {pendingMutation && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                  {pendingMutation.type === 'gmail'
                    ? 'Confirm Gmail Dispatch'
                    : 'Confirm Google Calendar Event'}
                </h4>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {pendingMutation.type === 'gmail'
                    ? 'This will transmit a real email from your connected Google account.'
                    : 'This will write an event onto your primary Google Calendar.'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono space-y-1.5">
              {pendingMutation.type === 'gmail' ? (
                <>
                  <div>
                    <strong>To:</strong> {pendingMutation.to}
                  </div>
                  <div>
                    <strong>Subject:</strong> {pendingMutation.subject}
                  </div>
                  <div className="text-neutral-500 line-clamp-3">{pendingMutation.body}</div>
                </>
              ) : (
                <>
                  <div>
                    <strong>Event:</strong> {pendingMutation.summary}
                  </div>
                  <div>
                    <strong>Start:</strong> {new Date(pendingMutation.startIso).toLocaleString()}
                  </div>
                  <div>
                    <strong>End:</strong> {new Date(pendingMutation.endIso).toLocaleString()}
                  </div>
                  {pendingMutation.attendeeEmail && (
                    <div>
                      <strong>Attendee:</strong> {pendingMutation.attendeeEmail}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingMutation(null)}
                className="px-4 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={handleConfirmMutation}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer disabled:opacity-50"
              >
                {mutating
                  ? 'Executing...'
                  : pendingMutation.type === 'gmail'
                  ? 'Confirm & Send'
                  : 'Confirm & Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

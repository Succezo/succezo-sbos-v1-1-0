import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  FolderSync,
  Link2,
  LogOut,
  PlaySquare,
  Search,
  Video,
} from 'lucide-react';
import { LmsCourse, LmsLesson, LmsModule } from '../types';
import {
  DriveCourseFile,
  YouTubePlaylistSummary,
  YouTubePlaylistVideo,
  clearLmsWorkspaceAccessToken,
  fetchDriveCourseFiles,
  fetchYouTubeChannelPlaylists,
  fetchYouTubePlaylistVideos,
  getLmsWorkspaceAccessToken,
  signInWithWorkspaceGoogle,
} from '../services/googleLmsMediaService';

interface LmsMediaMapperProps {
  courses: LmsCourse[];
  onUpdateCourses: (updated: LmsCourse[]) => void;
  accentColor: string;
}

export const LmsMediaMapper: React.FC<LmsMediaMapperProps> = ({
  courses,
  onUpdateCourses,
  accentColor,
}) => {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getLmsWorkspaceAccessToken()
  );
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [driveSearch, setDriveSearch] = useState('');
  const [driveFiles, setDriveFiles] = useState<DriveCourseFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);

  const [playlists, setPlaylists] = useState<YouTubePlaylistSummary[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [playlistVideos, setPlaylistVideos] = useState<YouTubePlaylistVideo[]>([]);
  const [loadingYouTube, setLoadingYouTube] = useState(false);

  const [targetCourseId, setTargetCourseId] = useState<string>(courses[0]?.id || '');
  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === targetCourseId) || courses[0],
    [courses, targetCourseId]
  );
  const [targetModuleId, setTargetModuleId] = useState<string>(
    selectedCourse?.modules[0]?.id || ''
  );
  const selectedModule: LmsModule | undefined = useMemo(
    () =>
      selectedCourse?.modules.find((m) => m.id === targetModuleId) ||
      selectedCourse?.modules[0],
    [selectedCourse, targetModuleId]
  );
  const [targetLessonId, setTargetLessonId] = useState<string>(
    selectedModule?.lessons[0]?.id || ''
  );

  const handleConnectGoogleWorkspace = async () => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const { user, accessToken: token } = await signInWithWorkspaceGoogle();
      setAccessToken(token);
      setConnectedEmail(user.email || user.displayName || 'Connected Google Account');
      setStatusMsg(
        'Google Drive (drive.readonly) & YouTube (youtube.readonly) connected in-memory.'
      );
      await Promise.all([loadDriveFiles(token, ''), loadPlaylists(token)]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to authenticate with Google Drive & YouTube.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDisconnect = () => {
    clearLmsWorkspaceAccessToken();
    setAccessToken(null);
    setConnectedEmail(null);
    setDriveFiles([]);
    setPlaylists([]);
    setPlaylistVideos([]);
    setStatusMsg('In-memory Google Workspace access token cleared.');
  };

  const loadDriveFiles = async (tokenOverride?: string, queryOverride?: string) => {
    const token = tokenOverride || accessToken;
    if (!token) return;
    setLoadingDrive(true);
    setErrorMsg(null);
    try {
      const files = await fetchDriveCourseFiles(
        token,
        queryOverride !== undefined ? queryOverride : driveSearch
      );
      setDriveFiles(files);
      setStatusMsg(`Fetched ${files.length} Drive Slides, Docs, and PDF files.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to list Google Drive course files.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const loadPlaylists = async (tokenOverride?: string) => {
    const token = tokenOverride || accessToken;
    if (!token) return;
    setLoadingYouTube(true);
    setErrorMsg(null);
    try {
      const lists = await fetchYouTubeChannelPlaylists(token);
      setPlaylists(lists);
      if (lists.length > 0) {
        setSelectedPlaylistId(lists[0].id);
        const vids = await fetchYouTubePlaylistVideos(token, lists[0].id);
        setPlaylistVideos(vids);
      }
      setStatusMsg(`Loaded ${lists.length} YouTube channel playlists.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to fetch YouTube channel playlists.');
    } finally {
      setLoadingYouTube(false);
    }
  };

  const handleSelectPlaylist = async (playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    if (!accessToken) return;
    setLoadingYouTube(true);
    try {
      const vids = await fetchYouTubePlaylistVideos(accessToken, playlistId);
      setPlaylistVideos(vids);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to fetch playlist videos.');
    } finally {
      setLoadingYouTube(false);
    }
  };

  const assignDriveFileToLesson = (file: DriveCourseFile) => {
    const mediaType: LmsLesson['mediaType'] =
      file.kindLabel === 'Slides / PPT'
        ? 'drive_slides'
        : file.kindLabel === 'PDF'
        ? 'drive_pdf'
        : 'drive_doc';

    const updated = courses.map((course) => {
      if (course.id !== selectedCourse?.id) return course;
      return {
        ...course,
        modules: course.modules.map((mod) => {
          if (mod.id !== selectedModule?.id) return mod;
          return {
            ...mod,
            lessons: mod.lessons.map((les) => {
              if (les.id !== targetLessonId) return les;
              return {
                ...les,
                mediaType,
                driveFileId: file.id,
                driveFileName: file.name,
                driveMimeType: file.mimeType,
              };
            }),
          };
        }),
      };
    });

    onUpdateCourses(updated);
    setStatusMsg(`Mapped Drive file "${file.name}" (${file.kindLabel}) to lesson.`);
  };

  const mapPlaylistToModule = () => {
    const pl = playlists.find((p) => p.id === selectedPlaylistId);
    if (!pl || !selectedCourse || !selectedModule) return;

    const updated = courses.map((course) => {
      if (course.id !== selectedCourse.id) return course;
      return {
        ...course,
        modules: course.modules.map((mod) => {
          if (mod.id !== selectedModule.id) return mod;
          const videoLessons = mod.lessons.filter((l) => l.mediaType === 'video');
          let vidIdx = 0;
          return {
            ...mod,
            youtubePlaylistId: pl.id,
            youtubePlaylistTitle: `${pl.privacyStatus} · ${pl.title}`,
            lessons: mod.lessons.map((les) => {
              if (les.mediaType !== 'video') return les;
              const matched = playlistVideos[vidIdx % Math.max(1, playlistVideos.length)];
              vidIdx += 1;
              if (!matched) return { ...les, youtubePlaylistId: pl.id };
              return {
                ...les,
                youtubePlaylistId: pl.id,
                youtubeVideoId: matched.videoId,
              };
            }),
          };
        }),
      };
    });

    onUpdateCourses(updated);
    setStatusMsg(
      `Mapped ${pl.privacyStatus} playlist "${pl.title}" and ${playlistVideos.length} videos to ${selectedModule.title}.`
    );
  };

  const assignVideoToLesson = (vid: YouTubePlaylistVideo) => {
    const updated = courses.map((course) => {
      if (course.id !== selectedCourse?.id) return course;
      return {
        ...course,
        modules: course.modules.map((mod) => {
          if (mod.id !== selectedModule?.id) return mod;
          return {
            ...mod,
            lessons: mod.lessons.map((les) => {
              if (les.id !== targetLessonId) return les;
              return {
                ...les,
                mediaType: 'video' as const,
                youtubeVideoId: vid.videoId,
                youtubePlaylistId: vid.playlistId,
              };
            }),
          };
        }),
      };
    });

    onUpdateCourses(updated);
    setStatusMsg(`Assigned video "${vid.title}" (${vid.videoId}) to selected lesson.`);
  };

  return (
    <div className="space-y-6">
      {/* OAuth Connection Card */}
      <div className="p-5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-neutral-500">
            <FolderSync className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Automated Content Mapping · Google Drive & YouTube Data API</span>
          </div>
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">
            Map Live Google Slides, Docs, PDFs & Unlisted YouTube Playlists
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            OAuth access tokens stay strictly in memory and are cleared automatically upon sign-out.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!accessToken ? (
            <button
              type="button"
              onClick={handleConnectGoogleWorkspace}
              disabled={authLoading}
              className="inline-flex items-center gap-2.5 px-4 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer transition-colors"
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
              <span>
                {authLoading ? 'Connecting...' : 'Sign in with Google (Drive + YouTube)'}
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                Connected{connectedEmail ? `: ${connectedEmail}` : ''}
              </span>
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Revoke Memory Token</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-mono text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs font-mono text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Mapping Destination Selector */}
      <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1">
            Target Course
          </label>
          <select
            value={selectedCourse?.id || ''}
            onChange={(e) => {
              const nextCourse = courses.find((c) => c.id === e.target.value);
              setTargetCourseId(e.target.value);
              const firstMod = nextCourse?.modules[0];
              setTargetModuleId(firstMod?.id || '');
              setTargetLessonId(firstMod?.lessons[0]?.id || '');
            }}
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1">
            Target Module (Playlist Host)
          </label>
          <select
            value={selectedModule?.id || ''}
            onChange={(e) => {
              const nextMod = selectedCourse?.modules.find((m) => m.id === e.target.value);
              setTargetModuleId(e.target.value);
              setTargetLessonId(nextMod?.lessons[0]?.id || '');
            }}
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
          >
            {(selectedCourse?.modules || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500 mb-1">
            Target Lesson
          </label>
          <select
            value={targetLessonId}
            onChange={(e) => setTargetLessonId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
          >
            {(selectedModule?.lessons || []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({l.mediaType})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Two-Column Drive & YouTube Live Browsers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Google Drive Mapper */}
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Google Drive Material Library
                </h4>
              </div>
              <button
                type="button"
                disabled={!accessToken || loadingDrive}
                onClick={() => loadDriveFiles()}
                className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 disabled:opacity-50 cursor-pointer"
              >
                {loadingDrive ? 'Syncing...' : 'Refresh Drive'}
              </button>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  placeholder="Filter Drive Slides, Docs, or PDFs..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                />
              </div>
              <button
                type="button"
                disabled={!accessToken}
                onClick={() => loadDriveFiles(undefined, driveSearch)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-mono disabled:opacity-40 cursor-pointer"
              >
                Query
              </button>
            </div>
          </div>

          <div className="p-3 divide-y divide-neutral-200 dark:divide-neutral-800 max-h-80 overflow-y-auto">
            {!accessToken ? (
              <div className="p-6 text-center text-xs font-mono text-neutral-500">
                Sign in with Google above to browse your live Slides (.gslides/.pptx), Docs (.gdoc/.docx), and PDF files. Built-in course previews remain active in the viewer.
              </div>
            ) : driveFiles.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-neutral-500">
                No matching Slides, Docs, or PDFs found in Google Drive.
              </div>
            ) : (
              driveFiles.map((file) => (
                <div
                  key={file.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {file.name}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">
                      {file.kindLabel} · ID: {file.id.slice(0, 14)}...
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => assignDriveFileToLesson(file)}
                    className="px-2.5 py-1 rounded border border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 text-[11px] font-mono font-semibold text-amber-900 dark:text-amber-200 shrink-0 cursor-pointer flex items-center gap-1"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Bind to Lesson</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* YouTube Private & Unlisted Playlist Mapper */}
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PlaySquare className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h4 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  YouTube Channel Playlists (Private / Unlisted)
                </h4>
              </div>
              <button
                type="button"
                disabled={!accessToken || loadingYouTube}
                onClick={() => loadPlaylists()}
                className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[11px] font-mono text-neutral-800 dark:text-neutral-200 disabled:opacity-50 cursor-pointer"
              >
                {loadingYouTube ? 'Loading...' : 'Refresh Playlists'}
              </button>
            </div>

            {playlists.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedPlaylistId}
                  onChange={(e) => handleSelectPlaylist(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                >
                  {playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      [{pl.privacyStatus.toUpperCase()}] {pl.title} ({pl.itemCount} videos)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={mapPlaylistToModule}
                  style={{ backgroundColor: accentColor }}
                  className="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer"
                >
                  Auto-Map Module
                </button>
              </div>
            )}
          </div>

          <div className="p-3 divide-y divide-neutral-200 dark:divide-neutral-800 max-h-80 overflow-y-auto">
            {!accessToken ? (
              <div className="p-6 text-center text-xs font-mono text-neutral-500">
                Sign in with Google above to sync your channel’s unlisted and private playlists directly into course modules.
              </div>
            ) : playlistVideos.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-neutral-500">
                Select a YouTube playlist with videos to bind them to ProtectedVideoPlayer lessons.
              </div>
            ) : (
              playlistVideos.map((vid) => (
                <div
                  key={`${vid.playlistId}-${vid.videoId}`}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Video className="w-4 h-4 text-neutral-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {vid.position + 1}. {vid.title}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500">
                        Video ID: {vid.videoId}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => assignVideoToLesson(vid)}
                    className="px-2.5 py-1 rounded border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-[11px] font-mono font-semibold text-rose-800 dark:text-rose-200 shrink-0 cursor-pointer"
                  >
                    Assign Video
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Active Course Media Bindings Summary */}
      <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 space-y-2">
        <div className="text-xs font-mono uppercase tracking-wider text-neutral-500">
          Current Module Binding Summary · {selectedModule?.title}
        </div>
        <div className="text-xs text-neutral-700 dark:text-neutral-300 font-mono">
          YouTube Playlist: {selectedModule?.youtubePlaylistTitle || 'Unassigned'} (
          {selectedModule?.youtubePlaylistId || 'None'})
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
          {(selectedModule?.lessons || []).map((les) => (
            <div
              key={les.id}
              className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs flex items-center justify-between gap-2"
            >
              <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                {les.title}
              </span>
              <span className="font-mono text-[11px] text-neutral-500 shrink-0">
                {les.mediaType === 'video'
                  ? `YT: ${les.youtubeVideoId || 'unassigned'}`
                  : `Drive: ${les.driveFileName || les.driveFileId || 'unassigned'}`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

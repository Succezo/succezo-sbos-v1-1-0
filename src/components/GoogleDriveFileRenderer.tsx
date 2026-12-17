import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  Presentation,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  DriveCourseFile,
  buildDriveEmbedUrl,
  classifyDriveMime,
  fetchDriveFolderChildren,
  getLmsWorkspaceAccessToken,
  signInWithWorkspaceGoogle,
} from '../services/googleLmsMediaService';
import { inspectGoogleOfficeDocument } from '../services/googleWorkspaceSuiteService';

interface GoogleDriveFileRendererProps {
  fileId: string;
  fileName: string;
  mimeType: string;
  resourceType?: 'file' | 'folder';
  webViewLink?: string;
  heightClass?: string;
  xpReward?: number;
  isCompleted?: boolean;
  onMarkStudied?: () => void;
  onAuthChange?: (token: string | null) => void;
}

export const GoogleDriveFileRenderer: React.FC<GoogleDriveFileRendererProps> = ({
  fileId,
  fileName,
  mimeType,
  resourceType,
  heightClass = 'h-[480px]',
  xpReward,
  isCompleted,
  onMarkStudied,
  onAuthChange,
}) => {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getLmsWorkspaceAccessToken()
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [frameKey, setFrameKey] = useState(0);
  const [officeMeta, setOfficeMeta] = useState<{ title: string; detail: string } | null>(
    null
  );

  // When resource is a folder, allow exploring child items inline inside the renderer
  const isFolder =
    resourceType === 'folder' || mimeType === 'application/vnd.google-apps.folder';
  const [folderItems, setFolderItems] = useState<DriveCourseFile[]>([]);
  const [loadingFolder, setLoadingFolder] = useState(false);
  const [activeSubFile, setActiveSubFile] = useState<DriveCourseFile | null>(null);

  const displayedFile = activeSubFile || {
    id: fileId,
    name: fileName,
    mimeType,
    kindLabel: classifyDriveMime(mimeType),
    resourceType: isFolder ? ('folder' as const) : ('file' as const),
    embedUrl: buildDriveEmbedUrl(fileId, mimeType),
  };

  useEffect(() => {
    setActiveSubFile(null);
    setOfficeMeta(null);
    setFolderItems([]);
    setAuthError(null);
  }, [fileId, mimeType]);

  useEffect(() => {
    const token = accessToken || getLmsWorkspaceAccessToken();
    if (!token) return;

    if (isFolder) {
      setLoadingFolder(true);
      fetchDriveFolderChildren(token, fileId)
        .then((items) => setFolderItems(items))
        .catch(() => {
          // Folder iframe fallback still works without breaking view
        })
        .finally(() => setLoadingFolder(false));
    } else if (
      mimeType === 'application/vnd.google-apps.document' ||
      mimeType === 'application/vnd.google-apps.spreadsheet' ||
      mimeType === 'application/vnd.google-apps.presentation'
    ) {
      inspectGoogleOfficeDocument(token, fileId, mimeType)
        .then((meta) => setOfficeMeta(meta))
        .catch(() => setOfficeMeta(null));
    }
  }, [accessToken, fileId, mimeType, isFolder]);

  const handleAuthenticate = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const { accessToken: nextToken } = await signInWithWorkspaceGoogle();
      setAccessToken(nextToken);
      onAuthChange?.(nextToken);
      setFrameKey((k) => k + 1);
    } catch (err: any) {
      setAuthError(err?.message || 'Google authentication was cancelled or failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const renderIcon = () => {
    if (displayedFile.resourceType === 'folder') {
      return <FolderOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    }
    if (displayedFile.kindLabel === 'Slides / PPT') {
      return <Presentation className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    }
    if (displayedFile.kindLabel === 'Sheets / XLS') {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden select-none"
    >
      {/* Security Header & Auth Status Bar */}
      <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex items-center gap-2 min-w-0">
          {renderIcon()}
          <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate max-w-[260px]">
            {displayedFile.name}
          </span>
          <span className="text-[11px] text-neutral-500">
            · {displayedFile.kindLabel}
          </span>
          {officeMeta && (
            <span className="hidden sm:inline text-[11px] text-emerald-700 dark:text-emerald-400">
              ({officeMeta.detail})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border ${
              accessToken
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
            }`}
          >
            {accessToken ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>OAuth Active · Sandboxed</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>Restricted Embed</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={() => setFrameKey((k) => k + 1)}
            className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 cursor-pointer"
            title="Reload secure Drive frame"
            aria-label="Reload secure Drive frame"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {onMarkStudied && (
            <button
              type="button"
              onClick={onMarkStudied}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                isCompleted
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-neutral-900 dark:bg-amber-400 text-white dark:text-neutral-950 hover:opacity-90'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {isCompleted
                  ? 'Material Studied'
                  : `Mark Studied${xpReward ? ` (+${xpReward} XP)` : ''}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Prompt In-Place Google Sign-In when unauthenticated for protected Drive resources */}
      {!accessToken && (
        <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-700 dark:text-neutral-300">
            Private Google Drive files & folders require an active Google Workspace session to verify viewer permissions cleanly.
          </div>
          <button
            type="button"
            onClick={handleAuthenticate}
            disabled={authLoading}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer shrink-0"
          >
            <svg width="15" height="15" viewBox="0 0 48 48" aria-hidden="true">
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
            <span>{authLoading ? 'Authenticating...' : 'Sign in with Google'}</span>
          </button>
        </div>
      )}

      {authError && (
        <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900 text-xs font-mono text-rose-700 dark:text-rose-300">
          {authError}
        </div>
      )}

      {/* Folder Sub-File Strip when browsing a Mapped Drive Folder */}
      {isFolder && (folderItems.length > 0 || loadingFolder) && (
        <div className="px-4 py-2.5 bg-neutral-50/80 dark:bg-neutral-900/50 border-b border-neutral-200 dark:border-neutral-800 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500">
            <span>
              Folder Contents ({loadingFolder ? 'syncing...' : `${folderItems.length} resources`})
            </span>
            {activeSubFile && (
              <button
                type="button"
                onClick={() => setActiveSubFile(null)}
                className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Back to Folder Overview
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {folderItems.map((item) => {
              const selected = activeSubFile?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSubFile(item);
                    setFrameKey((k) => k + 1);
                  }}
                  className={`px-2.5 py-1 rounded border text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-neutral-900 dark:bg-amber-400 border-transparent text-white dark:text-neutral-950 font-semibold'
                      : 'bg-white dark:bg-neutral-950 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Hardened Sandboxed Embed Iframe */}
      <div className="relative bg-neutral-100 dark:bg-neutral-900">
        <iframe
          key={`${displayedFile.id}-${frameKey}`}
          src={displayedFile.embedUrl}
          title={displayedFile.name}
          className={`w-full ${heightClass} border-0`}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
          allow="fullscreen"
        />
      </div>

      {/* Security Policy Footer */}
      <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-900/60 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500">
        <span className="truncate">
          Sandbox: allow-scripts allow-same-origin allow-forms · Referrer: strict-origin-when-cross-origin
        </span>
        <span className="tabular-nums">Resource ID: {displayedFile.id}</span>
      </div>
    </div>
  );
};

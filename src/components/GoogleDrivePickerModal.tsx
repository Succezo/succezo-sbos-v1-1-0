import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  Presentation,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  LmsCourse,
  LmsLearningPath,
  LmsMappedDriveResource,
  LmsPlanTier,
} from '../types';
import {
  DriveCourseFile,
  fetchDriveCourseFiles,
  fetchDriveFolderChildren,
  getLmsWorkspaceAccessToken,
  getLmsWorkspaceEmail,
  parseGoogleDriveResourceInput,
  signInWithWorkspaceGoogle,
} from '../services/googleLmsMediaService';
import { launchGoogleDrivePicker } from '../services/googleWorkspaceSuiteService';
import { GoogleDriveFileRenderer } from './GoogleDriveFileRenderer';

interface GoogleDrivePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  learningPaths: LmsLearningPath[];
  courses: LmsCourse[];
  defaultLearningPathId: string;
  onMapResources: (payload: {
    resources: LmsMappedDriveResource[];
    alsoAppendAsLessonsInCourseId?: string;
  }) => void;
  accentColor: string;
}

export const GoogleDrivePickerModal: React.FC<GoogleDrivePickerModalProps> = ({
  isOpen,
  onClose,
  learningPaths,
  courses,
  defaultLearningPathId,
  onMapResources,
  accentColor,
}) => {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getLmsWorkspaceAccessToken()
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [targetPathId, setTargetPathId] = useState<string>(
    defaultLearningPathId || learningPaths[0]?.id || ''
  );
  const [requiredPlan, setRequiredPlan] = useState<LmsPlanTier>('free');
  const [appendCourseId, setAppendCourseId] = useState<string>('');

  const [pickerMode, setPickerMode] = useState<'drive' | 'direct'>('drive');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'Folder' | 'Slides / PPT' | 'Docs / DOC' | 'Sheets / XLS' | 'PDF'>('all');
  const [driveItems, setDriveItems] = useState<DriveCourseFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [activeFolderName, setActiveFolderName] = useState<string | null>(null);
  const [selectedMap, setSelectedMap] = useState<Record<string, DriveCourseFile>>({});
  const [previewFile, setPreviewFile] = useState<DriveCourseFile | null>(null);

  // Direct URL/ID Resource Entry
  const [directUrlOrId, setDirectUrlOrId] = useState('');
  const [directName, setDirectName] = useState('');
  const [directKind, setDirectKind] = useState<DriveCourseFile['kindLabel']>('Slides / PPT');

  const selectedPath = useMemo(
    () => learningPaths.find((p) => p.id === targetPathId) || learningPaths[0],
    [learningPaths, targetPathId]
  );

  const visibleDriveItems = useMemo(() => {
    if (filterKind === 'all') return driveItems;
    return driveItems.filter((item) => item.kindLabel === filterKind);
  }, [driveItems, filterKind]);

  if (!isOpen) return null;

  const handleSignInAndLoad = async () => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const { accessToken: token } = await signInWithWorkspaceGoogle();
      setAccessToken(token);
      setLoadingDrive(true);
      const files = await fetchDriveCourseFiles(token, searchQuery, true);
      setDriveItems(files);
      setActiveFolderName(null);
      setStatusMsg(`Loaded ${files.length} Google Drive documents and folders.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to sign in with Google Drive.');
    } finally {
      setAuthLoading(false);
      setLoadingDrive(false);
    }
  };

  const handleLoadDrive = async (q = searchQuery) => {
    const token = accessToken || getLmsWorkspaceAccessToken();
    if (!token) return;
    setLoadingDrive(true);
    setErrorMsg(null);
    try {
      const files = await fetchDriveCourseFiles(token, q, true);
      setDriveItems(files);
      setActiveFolderName(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to query Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleOpenFolder = async (folder: DriveCourseFile) => {
    const token = accessToken || getLmsWorkspaceAccessToken();
    if (!token) return;
    setLoadingDrive(true);
    setErrorMsg(null);
    try {
      const children = await fetchDriveFolderChildren(token, folder.id);
      setDriveItems(children);
      setActiveFolderName(folder.name);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to browse inside Drive folder.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleLaunchOfficialPicker = async () => {
    let token = accessToken || getLmsWorkspaceAccessToken();
    setErrorMsg(null);
    try {
      if (!token) {
        const res = await signInWithWorkspaceGoogle();
        token = res.accessToken;
        setAccessToken(token);
      }
      const picked = await launchGoogleDrivePicker(token, {
        allowFolders: true,
        multiSelect: true,
      });
      if (picked.length > 0) {
        const next: Record<string, DriveCourseFile> = { ...selectedMap };
        picked.forEach((p) => {
          next[p.id] = p;
        });
        setSelectedMap(next);
        setPreviewFile(picked[0]);
        setStatusMsg(
          `Selected ${picked.length} item(s) via Google Drive Picker. Click "Confirm Mapping" below to save to ${selectedPath?.title}.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Picker could not open in this frame; use the built-in Drive browser below.');
    }
  };

  const toggleSelect = (item: DriveCourseFile) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  };

  const handleAddDirectResource = () => {
    if (!directUrlOrId.trim()) {
      setErrorMsg('Enter a Google Drive file URL, folder URL, or resource ID.');
      return;
    }
    const parsed = parseGoogleDriveResourceInput(directUrlOrId, directKind);
    const entry: DriveCourseFile = {
      id: parsed.id,
      name: directName.trim() || `Drive ${parsed.kindLabel} (${parsed.id.slice(0, 8)})`,
      mimeType: parsed.mimeType,
      kindLabel: parsed.kindLabel,
      resourceType: parsed.resourceType,
      embedUrl: parsed.embedUrl,
      webViewLink: directUrlOrId.startsWith('http') ? directUrlOrId.trim() : undefined,
    };
    setSelectedMap((prev) => ({ ...prev, [entry.id]: entry }));
    setPreviewFile(entry);
    setDirectUrlOrId('');
    setDirectName('');
    setErrorMsg(null);
    setStatusMsg(`Queued "${entry.name}" for mapping to ${selectedPath?.title}.`);
  };

  const selectedList: DriveCourseFile[] = Object.values(selectedMap);

  const handleConfirmMapping = () => {
    if (selectedList.length === 0) return;
    const now = new Date().toISOString();
    const mappedBy = getLmsWorkspaceEmail() || 'LMS Admin';
    const mapped: LmsMappedDriveResource[] = selectedList.map((file) => ({
      id: `map-${file.id}-${Date.now().toString(36)}`,
      fileId: file.id,
      name: file.name,
      mimeType: file.mimeType,
      kindLabel: file.kindLabel,
      resourceType: file.resourceType,
      embedUrl: file.embedUrl,
      webViewLink: file.webViewLink,
      learningPathId: targetPathId,
      courseId: appendCourseId || undefined,
      requiredPlan,
      mappedAt: now,
      mappedBy,
    }));

    onMapResources({
      resources: mapped,
      alsoAppendAsLessonsInCourseId: appendCourseId || undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="w-full max-w-6xl max-h-[90vh] bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-600 dark:text-amber-400">
              Google Drive File & Folder Picker · LMS Learning Path Mapper
            </div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-950 dark:text-white">
              Select & Map Drive Documents or Folders to Learning Paths
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mapping Target Controls */}
        <div className="px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-950 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              Target LMS Learning Path
            </label>
            <select
              value={targetPathId}
              onChange={(e) => setTargetPathId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white"
            >
              {learningPaths.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.targetRole})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              Also Create Lesson In Course (Optional)
            </label>
            <select
              value={appendCourseId}
              onChange={(e) => setAppendCourseId(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white"
            >
              <option value="">Attach to Learning Path Library Only</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  + Add Lesson inside: {c.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
              Access Plan Gate
            </label>
            <select
              value={requiredPlan}
              onChange={(e) => setRequiredPlan(e.target.value as LmsPlanTier)}
              className="w-full px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white uppercase font-mono"
            >
              <option value="free">Free Foundation</option>
              <option value="basic">Basic Practitioner</option>
              <option value="pro">Pro Sovereign Fellow</option>
            </select>
          </div>
        </div>

        {/* Mode Switcher & Google Picker Action Bar */}
        <div className="px-5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerMode('drive')}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                pickerMode === 'drive'
                  ? 'bg-neutral-900 dark:bg-amber-400 border-transparent text-white dark:text-neutral-950 font-semibold'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Google Drive Browser & Picker
            </button>
            <button
              type="button"
              onClick={() => setPickerMode('direct')}
              className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                pickerMode === 'direct'
                  ? 'bg-neutral-900 dark:bg-amber-400 border-transparent text-white dark:text-neutral-950 font-semibold'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Direct Link / ID Entry
            </button>
          </div>

          <button
            type="button"
            onClick={handleLaunchOfficialPicker}
            style={{ backgroundColor: accentColor }}
            className="px-3.5 py-1.5 rounded-lg text-white dark:text-neutral-950 font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Launch Official Google Drive Picker</span>
          </button>
        </div>

        {statusMsg && (
          <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-900 text-xs font-mono text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="px-5 py-2 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900 text-xs font-mono text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Selection Column */}
          <div className="lg:col-span-6 space-y-4">
            {pickerMode === 'drive' ? (
              <>
                {!accessToken ? (
                  <div className="p-6 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/40 text-center space-y-4">
                    <FolderOpen className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto" />
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-neutral-950 dark:text-white">
                        Connect Google Drive to Browse Files & Folders
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        Or switch to &ldquo;Direct Link / ID Entry&rdquo; above to map any Drive share URL directly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignInAndLoad}
                      disabled={authLoading}
                      className="inline-flex items-center gap-2.5 px-4 py-2 rounded-md bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 shadow-sm hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer"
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
                      <span>{authLoading ? 'Connecting...' : 'Sign in with Google'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search Drive documents & folders..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadDrive(searchQuery)}
                        disabled={loadingDrive}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-mono cursor-pointer"
                      >
                        {loadingDrive ? 'Sync...' : 'Search'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      {(['all', 'Folder', 'Slides / PPT', 'Docs / DOC', 'Sheets / XLS', 'PDF'] as const).map(
                        (k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setFilterKind(k)}
                            className={`px-2 py-0.5 rounded border cursor-pointer ${
                              filterKind === k
                                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold'
                                : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
                            }`}
                          >
                            {k}
                          </button>
                        )
                      )}
                      {activeFolderName && (
                        <button
                          type="button"
                          onClick={() => handleLoadDrive(searchQuery)}
                          className="ml-auto text-amber-600 dark:text-amber-400 underline cursor-pointer"
                        >
                          Reset from &ldquo;{activeFolderName}&rdquo;
                        </button>
                      )}
                    </div>

                    <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg divide-y divide-neutral-200 dark:divide-neutral-800 max-h-96 overflow-y-auto">
                      {visibleDriveItems.length === 0 ? (
                        <div className="p-6 text-center text-xs font-mono text-neutral-500">
                          No Drive items match your filter. Click Search to refresh.
                        </div>
                      ) : (
                        visibleDriveItems.map((item) => {
                          const isChecked = Boolean(selectedMap[item.id]);
                          return (
                            <div
                              key={item.id}
                              className="p-2.5 flex items-center justify-between gap-2 hover:bg-neutral-50 dark:hover:bg-neutral-900/40"
                            >
                              <button
                                type="button"
                                onClick={() => toggleSelect(item)}
                                className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                              >
                                <span
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    isChecked
                                      ? 'bg-amber-500 border-amber-500 text-white'
                                      : 'border-neutral-400 dark:border-neutral-600'
                                  }`}
                                >
                                  {isChecked && <Check className="w-3 h-3" />}
                                </span>
                                {item.resourceType === 'folder' ? (
                                  <FolderOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                ) : item.kindLabel === 'Slides / PPT' ? (
                                  <Presentation className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                ) : item.kindLabel === 'Sheets / XLS' ? (
                                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100 truncate">
                                    {item.name}
                                  </div>
                                  <div className="text-[10px] font-mono text-neutral-500">
                                    {item.kindLabel}
                                  </div>
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {item.resourceType === 'folder' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenFolder(item)}
                                    className="px-2 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-[10px] font-mono cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                  >
                                    Open
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(item)}
                                  className="p-1.5 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                  title="Preview inside secure iframe"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Direct URL / ID Configurator */
              <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-3">
                <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Configure Drive Document or Folder Directly</span>
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                    Google Drive Share URL or File/Folder ID
                  </label>
                  <input
                    type="text"
                    value={directUrlOrId}
                    onChange={(e) => setDirectUrlOrId(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/... or file ID"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                      Display Title
                    </label>
                    <input
                      type="text"
                      value={directName}
                      onChange={(e) => setDirectName(e.target.value)}
                      placeholder="e.g., Q4 Executive Onboarding Folder"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-neutral-500 mb-1">
                      Resource Format Hint
                    </label>
                    <select
                      value={directKind}
                      onChange={(e) =>
                        setDirectKind(e.target.value as DriveCourseFile['kindLabel'])
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs"
                    >
                      <option value="Slides / PPT">Slides / PPT</option>
                      <option value="Docs / DOC">Docs / DOC</option>
                      <option value="Sheets / XLS">Sheets / XLS</option>
                      <option value="PDF">PDF Document</option>
                      <option value="Folder">Drive Folder</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddDirectResource}
                  style={{ backgroundColor: accentColor }}
                  className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 cursor-pointer"
                >
                  Stage Resource for Mapping
                </button>
              </div>
            )}

            {/* Selected Queue */}
            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-2">
              <div className="text-[11px] font-mono uppercase text-neutral-500 flex items-center justify-between">
                <span>Queued for {selectedPath?.title}</span>
                <span className="tabular-nums font-bold text-neutral-900 dark:text-white">
                  {selectedList.length} selected
                </span>
              </div>
              {selectedList.length === 0 ? (
                <div className="text-xs text-neutral-500">
                  Select one or more Drive files/folders above, or use Official Google Drive Picker.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {selectedList.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-xs font-mono"
                    >
                      <span className="truncate max-w-[160px]">{s.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleSelect(s)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        aria-label={`Remove ${s.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Live Secure Renderer Preview */}
          <div className="lg:col-span-6 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Live Secure Iframe Preview
            </div>
            {previewFile ? (
              <GoogleDriveFileRenderer
                fileId={previewFile.id}
                fileName={previewFile.name}
                mimeType={previewFile.mimeType}
                resourceType={previewFile.resourceType}
                webViewLink={previewFile.webViewLink}
                heightClass="h-[380px]"
                onAuthChange={(tok) => setAccessToken(tok)}
              />
            ) : (
              <div className="h-[380px] rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 flex items-center justify-center p-6 text-center text-xs font-mono text-neutral-500">
                Click the eye icon next to any Drive file or folder to inspect its live sandboxed iframe render before mapping.
              </div>
            )}
          </div>
        </div>

        {/* Footer Confirm */}
        <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-between gap-3">
          <div className="text-xs font-mono text-neutral-500">
            Mapped items become immediately viewable inside the LMS without leaving the app.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-mono cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedList.length === 0}
              onClick={handleConfirmMapping}
              style={selectedList.length > 0 ? { backgroundColor: accentColor } : undefined}
              className="px-4 py-2 rounded-lg text-xs font-mono font-semibold text-white dark:text-neutral-950 bg-neutral-400 disabled:opacity-50 cursor-pointer"
            >
              Confirm & Map {selectedList.length > 0 ? `(${selectedList.length})` : ''} to Path
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

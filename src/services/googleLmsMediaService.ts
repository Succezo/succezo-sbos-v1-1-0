import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '../firebase/config';

export const LMS_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/presentations.readonly',
  'https://www.googleapis.com/auth/tasks.readonly',
] as const;

export interface DriveCourseFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  kindLabel: 'Slides / PPT' | 'Docs / DOC' | 'Sheets / XLS' | 'PDF' | 'Folder';
  resourceType: 'file' | 'folder';
  embedUrl: string;
}

export interface YouTubePlaylistSummary {
  id: string;
  title: string;
  description: string;
  privacyStatus: 'public' | 'unlisted' | 'private';
  itemCount: number;
  thumbnailUrl?: string;
}

export interface YouTubePlaylistVideo {
  videoId: string;
  title: string;
  description: string;
  position: number;
  playlistId: string;
}

// Strict in-memory token cache (never written to localStorage or sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceEmail: string | null = null;
let isSigningIn = false;

const lmsWorkspaceProvider = new GoogleAuthProvider();
LMS_WORKSPACE_SCOPES.forEach((scope) => lmsWorkspaceProvider.addScope(scope));
lmsWorkspaceProvider.setCustomParameters({ prompt: 'consent' });

export function initLmsWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (cachedWorkspaceAccessToken) {
        onAuthSuccess?.(user, cachedWorkspaceAccessToken);
      } else if (!isSigningIn) {
        cachedWorkspaceAccessToken = null;
        cachedWorkspaceEmail = null;
        onAuthCleared?.();
      }
    } else {
      cachedWorkspaceAccessToken = null;
      cachedWorkspaceEmail = null;
      onAuthCleared?.();
    }
  });
}

export async function signInWithWorkspaceGoogle(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, lmsWorkspaceProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Workspace token was not returned by sign-in flow.');
    }
    cachedWorkspaceAccessToken = credential.accessToken;
    cachedWorkspaceEmail = result.user.email || result.user.displayName || null;
    return { user: result.user, accessToken: cachedWorkspaceAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getLmsWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function getLmsWorkspaceEmail(): string | null {
  return cachedWorkspaceEmail;
}

export function clearLmsWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceEmail = null;
}

export function buildDriveEmbedUrl(fileId: string, mimeType: string): string {
  const safeId = encodeURIComponent(fileId);
  if (mimeType === 'application/vnd.google-apps.folder') {
    return `https://drive.google.com/embeddedfolderview?id=${safeId}#list`;
  }
  if (mimeType === 'application/vnd.google-apps.presentation') {
    return `https://docs.google.com/presentation/d/${safeId}/embed?start=false&loop=false&delayms=5000`;
  }
  if (mimeType === 'application/vnd.google-apps.document') {
    return `https://docs.google.com/document/d/${safeId}/preview`;
  }
  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    return `https://docs.google.com/spreadsheets/d/${safeId}/preview`;
  }
  return `https://drive.google.com/file/d/${safeId}/preview`;
}

export function classifyDriveMime(mimeType: string): DriveCourseFile['kindLabel'] {
  if (mimeType === 'application/vnd.google-apps.folder') {
    return 'Folder';
  }
  if (
    mimeType.includes('presentation') ||
    mimeType.includes('powerpoint') ||
    mimeType.includes('mspowerpoint')
  ) {
    return 'Slides / PPT';
  }
  if (
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    mimeType.includes('sheet')
  ) {
    return 'Sheets / XLS';
  }
  if (mimeType === 'application/pdf') {
    return 'PDF';
  }
  return 'Docs / DOC';
}

export function parseGoogleDriveResourceInput(
  rawInput: string,
  preferredKind?: DriveCourseFile['kindLabel']
): {
  id: string;
  mimeType: string;
  kindLabel: DriveCourseFile['kindLabel'];
  resourceType: 'file' | 'folder';
  embedUrl: string;
} {
  const trimmed = rawInput.trim();
  let id = trimmed;
  let inferredMime =
    preferredKind === 'Folder'
      ? 'application/vnd.google-apps.folder'
      : preferredKind === 'Slides / PPT'
      ? 'application/vnd.google-apps.presentation'
      : preferredKind === 'Sheets / XLS'
      ? 'application/vnd.google-apps.spreadsheet'
      : preferredKind === 'PDF'
      ? 'application/pdf'
      : 'application/vnd.google-apps.document';

  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  const docMatch = trimmed.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
  const slideMatch = trimmed.match(/\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  const sheetMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  const fileMatch = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);

  if (folderMatch) {
    id = folderMatch[1];
    inferredMime = 'application/vnd.google-apps.folder';
  } else if (slideMatch) {
    id = slideMatch[1];
    inferredMime = 'application/vnd.google-apps.presentation';
  } else if (docMatch) {
    id = docMatch[1];
    inferredMime = 'application/vnd.google-apps.document';
  } else if (sheetMatch) {
    id = sheetMatch[1];
    inferredMime = 'application/vnd.google-apps.spreadsheet';
  } else if (fileMatch) {
    id = fileMatch[1];
    if (!preferredKind) inferredMime = 'application/pdf';
  } else if (idParamMatch) {
    id = idParamMatch[1];
  }

  const kindLabel = classifyDriveMime(inferredMime);
  const resourceType =
    inferredMime === 'application/vnd.google-apps.folder' ? 'folder' : 'file';

  return {
    id,
    mimeType: inferredMime,
    kindLabel,
    resourceType,
    embedUrl: buildDriveEmbedUrl(id, inferredMime),
  };
}

export async function fetchDriveCourseFiles(
  accessToken: string,
  searchQuery = '',
  includeFolders = true
): Promise<DriveCourseFile[]> {
  const mimeClauses = [
    "mimeType='application/vnd.google-apps.presentation'",
    "mimeType='application/vnd.openxmlformats-officedocument.presentationml.presentation'",
    "mimeType='application/vnd.ms-powerpoint'",
    "mimeType='application/vnd.google-apps.document'",
    "mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document'",
    "mimeType='application/msword'",
    "mimeType='application/vnd.google-apps.spreadsheet'",
    "mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'",
    "mimeType='application/pdf'",
  ];
  if (includeFolders) {
    mimeClauses.push("mimeType='application/vnd.google-apps.folder'");
  }

  const nameClause = searchQuery.trim()
    ? ` and name contains '${searchQuery.trim().replace(/'/g, "\\'")}'`
    : '';
  const q = `(${mimeClauses.join(' or ')}) and trashed=false${nameClause}`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&pageSize=40&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&orderBy=folder,modifiedTime desc`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload?.error?.message || `Google Drive API returned HTTP ${response.status}`
    );
  }

  const data = await response.json();
  const files: any[] = Array.isArray(data?.files) ? data.files : [];
  return files.map((file) => {
    const mimeType = String(file.mimeType || 'application/pdf');
    return {
      id: String(file.id),
      name: String(file.name || 'Untitled Material'),
      mimeType,
      modifiedTime: file.modifiedTime,
      size: file.size,
      webViewLink: file.webViewLink,
      kindLabel: classifyDriveMime(mimeType),
      resourceType: mimeType === 'application/vnd.google-apps.folder' ? 'folder' : 'file',
      embedUrl: buildDriveEmbedUrl(String(file.id), mimeType),
    };
  });
}

export async function fetchDriveFolderChildren(
  accessToken: string,
  folderId: string
): Promise<DriveCourseFile[]> {
  const safeFolder = folderId.replace(/'/g, "\\'");
  const q = `'${safeFolder}' in parents and trashed=false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&pageSize=50&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&orderBy=folder,name`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload?.error?.message || `Google Drive folder API returned HTTP ${response.status}`
    );
  }

  const data = await response.json();
  const files: any[] = Array.isArray(data?.files) ? data.files : [];
  return files.map((file) => {
    const mimeType = String(file.mimeType || 'application/pdf');
    return {
      id: String(file.id),
      name: String(file.name || 'Untitled Resource'),
      mimeType,
      modifiedTime: file.modifiedTime,
      size: file.size,
      webViewLink: file.webViewLink,
      kindLabel: classifyDriveMime(mimeType),
      resourceType: mimeType === 'application/vnd.google-apps.folder' ? 'folder' : 'file',
      embedUrl: buildDriveEmbedUrl(String(file.id), mimeType),
    };
  });
}

export async function fetchYouTubeChannelPlaylists(
  accessToken: string
): Promise<YouTubePlaylistSummary[]> {
  const url =
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails,status&mine=true&maxResults=25';
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload?.error?.message || `YouTube Data API returned HTTP ${response.status}`
    );
  }

  const data = await response.json();
  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  return items.map((pl) => ({
    id: String(pl.id),
    title: String(pl.snippet?.title || 'Untitled Playlist'),
    description: String(pl.snippet?.description || ''),
    privacyStatus:
      (pl.status?.privacyStatus as YouTubePlaylistSummary['privacyStatus']) || 'unlisted',
    itemCount: Number(pl.contentDetails?.itemCount || 0),
    thumbnailUrl: pl.snippet?.thumbnails?.medium?.url,
  }));
}

export async function fetchYouTubePlaylistVideos(
  accessToken: string,
  playlistId: string
): Promise<YouTubePlaylistVideo[]> {
  const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
    playlistId
  )}&maxResults=50`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload?.error?.message || `YouTube PlaylistItems API returned HTTP ${response.status}`
    );
  }

  const data = await response.json();
  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  return items.map((item, idx) => ({
    videoId: String(item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || ''),
    title: String(item.snippet?.title || `Lesson Video ${idx + 1}`),
    description: String(item.snippet?.description || ''),
    position: Number(item.snippet?.position ?? idx),
    playlistId,
  }));
}

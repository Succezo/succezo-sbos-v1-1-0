import {
  DriveCourseFile,
  buildDriveEmbedUrl,
  classifyDriveMime,
} from './googleLmsMediaService';

declare global {
  interface Window {
    gapi?: any;
    google?: any;
  }
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  hangoutLink?: string;
  htmlLink?: string;
}

export interface YouTubeChannelProfile {
  id: string;
  title: string;
  customUrl?: string;
  subscriberCount: string;
  videoCount: string;
  viewCount: string;
  thumbnailUrl?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  status: 'needsAction' | 'completed';
  due?: string;
  notes?: string;
}

export interface GeminiLmsAssistResult {
  success: boolean;
  model?: string;
  title?: string;
  summary?: string;
  keyTakeaways?: string[];
  quizQuestions?: {
    prompt: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
  error?: string;
}

// ----------------------------------------------------------------------
// Google Picker Client Loader (No developer key per reference guidance)
// ----------------------------------------------------------------------
let pickerScriptPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in browser contexts.'));
  }
  if (window.google?.picker) {
    return Promise.resolve();
  }
  if (!pickerScriptPromise) {
    pickerScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[src="https://apis.google.com/js/api.js"]');
      const onLoaded = () => {
        if (!window.gapi) {
          reject(new Error('Google API loader unavailable.'));
          return;
        }
        window.gapi.load('picker', {
          callback: () => resolve(),
          onerror: () => reject(new Error('Failed to load Google Picker library.')),
        });
      };

      if (existing) {
        onLoaded();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.defer = true;
      script.onload = onLoaded;
      script.onerror = () => reject(new Error('Failed to load Google apis.js script.'));
      document.head.appendChild(script);
    });
  }
  return pickerScriptPromise;
}

export async function launchGoogleDrivePicker(
  accessToken: string,
  options: { allowFolders?: boolean; multiSelect?: boolean } = {
    allowFolders: true,
    multiSelect: true,
  }
): Promise<DriveCourseFile[]> {
  await loadGooglePickerApi();
  if (!window.google?.picker) {
    throw new Error('Google Picker runtime did not initialize.');
  }

  return new Promise<DriveCourseFile[]>((resolve, reject) => {
    try {
      const pickerOrigin =
        window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
          ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
          : window.location.origin;

      const googlePicker = window.google.picker;
      const docsView = new googlePicker.DocsView(googlePicker.ViewId.DOCS);
      docsView.setIncludeFolders(true);
      docsView.setSelectFolderEnabled(Boolean(options.allowFolders));

      const builder = new googlePicker.PickerBuilder()
        .addView(docsView)
        .setOAuthToken(accessToken)
        .setOrigin(pickerOrigin);

      if (options.allowFolders && googlePicker.ViewId.FOLDERS) {
        const folderView = new googlePicker.DocsView(googlePicker.ViewId.FOLDERS);
        folderView.setSelectFolderEnabled(true);
        builder.addView(folderView);
      }

      if (options.multiSelect && googlePicker.Feature?.MULTISELECT_ENABLED) {
        builder.enableFeature(googlePicker.Feature.MULTISELECT_ENABLED);
      }

      builder.setCallback((data: any) => {
        if (data.action === googlePicker.Action.PICKED) {
          const docs: any[] = Array.isArray(data.docs) ? data.docs : [];
          resolve(
            docs.map((doc) => {
              const mimeType = String(doc.mimeType || 'application/pdf');
              const id = String(doc.id);
              return {
                id,
                name: String(doc.name || 'Selected Drive Item'),
                mimeType,
                webViewLink: doc.url,
                kindLabel: classifyDriveMime(mimeType),
                resourceType:
                  mimeType === 'application/vnd.google-apps.folder' ? 'folder' : 'file',
                embedUrl: buildDriveEmbedUrl(id, mimeType),
              };
            })
          );
        } else if (data.action === googlePicker.Action.CANCEL) {
          resolve([]);
        }
      });

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err) {
      reject(err);
    }
  });
}

// ----------------------------------------------------------------------
// YouTube Channel Profile
// ----------------------------------------------------------------------
export async function fetchYouTubeChannelProfile(
  accessToken: string
): Promise<YouTubeChannelProfile | null> {
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `YouTube Channel API returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const ch = Array.isArray(data?.items) ? data.items[0] : null;
  if (!ch) return null;
  return {
    id: String(ch.id),
    title: String(ch.snippet?.title || 'Connected YouTube Channel'),
    customUrl: ch.snippet?.customUrl,
    subscriberCount: String(ch.statistics?.subscriberCount || '0'),
    videoCount: String(ch.statistics?.videoCount || '0'),
    viewCount: String(ch.statistics?.viewCount || '0'),
    thumbnailUrl: ch.snippet?.thumbnails?.default?.url,
  };
}

// ----------------------------------------------------------------------
// Gmail Read & Confirmed Send
// ----------------------------------------------------------------------
export async function fetchGmailMessages(
  accessToken: string,
  maxResults = 8
): Promise<GmailMessageSummary[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!listRes.ok) {
    const err = await listRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gmail list returned HTTP ${listRes.status}`);
  }
  const listData = await listRes.json();
  const ids: string[] = Array.isArray(listData?.messages)
    ? listData.messages.map((m: any) => String(m.id))
    : [];

  const details = await Promise.all(
    ids.slice(0, maxResults).map(async (id) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!msgRes.ok) return null;
      const msg = await msgRes.json();
      const headers: { name: string; value: string }[] = msg?.payload?.headers || [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      return {
        id: String(msg.id),
        threadId: String(msg.threadId || msg.id),
        subject: getHeader('Subject') || '(No Subject)',
        from: getHeader('From') || 'Unknown Sender',
        date: getHeader('Date') || '',
        snippet: String(msg.snippet || ''),
      } as GmailMessageSummary;
    })
  );

  return details.filter((item): item is GmailMessageSummary => item !== null);
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const mime = [
    `To: ${payload.to.trim()}`,
    `Subject: ${payload.subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    payload.body,
  ].join('\r\n');

  const bytes = new TextEncoder().encode(mime);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  const raw = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Gmail send returned HTTP ${res.status}`);
  }
  const data = await res.json();
  return { id: String(data.id) };
}

// ----------------------------------------------------------------------
// Google Calendar List & Confirmed Event Creation
// ----------------------------------------------------------------------
export async function fetchCalendarEvents(
  accessToken: string,
  maxResults = 10
): Promise<CalendarEventSummary[]> {
  const nowIso = new Date().toISOString();
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
      nowIso
    )}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Calendar API returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  return items.map((ev) => ({
    id: String(ev.id),
    summary: String(ev.summary || 'Untitled Event'),
    start: String(ev.start?.dateTime || ev.start?.date || ''),
    end: String(ev.end?.dateTime || ev.end?.date || ''),
    location: ev.location,
    hangoutLink: ev.hangoutLink,
    htmlLink: ev.htmlLink,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  payload: {
    summary: string;
    description?: string;
    startIso: string;
    endIso: string;
    attendeeEmail?: string;
  }
): Promise<CalendarEventSummary> {
  const body: any = {
    summary: payload.summary,
    description: payload.description || '',
    start: { dateTime: payload.startIso },
    end: { dateTime: payload.endIso },
  };
  if (payload.attendeeEmail?.trim()) {
    body.attendees = [{ email: payload.attendeeEmail.trim() }];
  }

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Calendar create returned HTTP ${res.status}`);
  }
  const ev = await res.json();
  return {
    id: String(ev.id),
    summary: String(ev.summary || payload.summary),
    start: String(ev.start?.dateTime || payload.startIso),
    end: String(ev.end?.dateTime || payload.endIso),
    htmlLink: ev.htmlLink,
  };
}

// ----------------------------------------------------------------------
// Google Docs / Sheets / Slides Metadata Verification
// ----------------------------------------------------------------------
export async function inspectGoogleOfficeDocument(
  accessToken: string,
  fileId: string,
  mimeType: string
): Promise<{ title: string; detail: string }> {
  const encodedId = encodeURIComponent(fileId);
  if (mimeType === 'application/vnd.google-apps.document') {
    const res = await fetch(`https://docs.googleapis.com/v1/documents/${encodedId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error(`Google Docs API HTTP ${res.status}`);
    const data = await res.json();
    const elements = Array.isArray(data?.body?.content) ? data.body.content.length : 0;
    return {
      title: String(data.title || 'Google Doc'),
      detail: `${elements} structural blocks verified`,
    };
  }
  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=properties.title,sheets.properties.title`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) throw new Error(`Google Sheets API HTTP ${res.status}`);
    const data = await res.json();
    const sheetNames = Array.isArray(data?.sheets)
      ? data.sheets.map((s: any) => s?.properties?.title).filter(Boolean)
      : [];
    return {
      title: String(data?.properties?.title || 'Google Sheet'),
      detail: `Tabs: ${sheetNames.join(', ') || 'Sheet1'}`,
    };
  }
  if (mimeType === 'application/vnd.google-apps.presentation') {
    const res = await fetch(
      `https://slides.googleapis.com/v1/presentations/${encodedId}?fields=title,slides.objectId`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (!res.ok) throw new Error(`Google Slides API HTTP ${res.status}`);
    const data = await res.json();
    const slideCount = Array.isArray(data?.slides) ? data.slides.length : 0;
    return {
      title: String(data?.title || 'Google Slides'),
      detail: `${slideCount} slides synced`,
    };
  }
  return { title: 'Drive Resource', detail: 'Ready for embedded viewer' };
}

// ----------------------------------------------------------------------
// Google Tasks Read
// ----------------------------------------------------------------------
export async function fetchGoogleTasks(accessToken: string): Promise<GoogleTaskItem[]> {
  const listsRes = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listsRes.ok) {
    const err = await listsRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Tasks API returned HTTP ${listsRes.status}`);
  }
  const listsData = await listsRes.json();
  const firstList = Array.isArray(listsData?.items) ? listsData.items[0] : null;
  if (!firstList) return [];

  const tasksRes = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      firstList.id
    )}/tasks?maxResults=15`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!tasksRes.ok) return [];
  const tasksData = await tasksRes.json();
  const items: any[] = Array.isArray(tasksData?.items) ? tasksData.items : [];
  return items.map((t) => ({
    id: String(t.id),
    title: String(t.title || 'Untitled Task'),
    status: t.status === 'completed' ? 'completed' : 'needsAction',
    due: t.due,
    notes: t.notes,
  }));
}

// ----------------------------------------------------------------------
// Server-Side Gemini AI Status & LMS Copilot
// ----------------------------------------------------------------------
export async function checkGeminiServerStatus(): Promise<{
  configured: boolean;
  model: string;
}> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return { configured: false, model: 'gemini-4-hydrogen' };
    return await res.json();
  } catch {
    return { configured: false, model: 'gemini-4-hydrogen' };
  }
}

export async function requestLmsGeminiAssist(payload: {
  task: 'outline' | 'quiz' | 'summary';
  topic: string;
  learningPathTitle?: string;
  resourceNames?: string[];
}): Promise<GeminiLmsAssistResult> {
  const res = await fetch('/api/gemini/lms-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Gemini AI service returned HTTP ${res.status}`);
  }
  return data as GeminiLmsAssistResult;
}

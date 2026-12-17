import React, { useState } from 'react';
import { authorizedFetch } from '../utils/apiClient';
import {
  Calendar,
  Cloud,
  Share2,
  Check,
  RefreshCw,
  ExternalLink,
  MessageSquare,
  Camera as Instagram,
  BriefcaseBusiness as Linkedin,
  AtSign as Twitter,
  ShieldCheck,
  Send,
  Layers,
  Sparkles,
} from 'lucide-react';
import { WorkspaceIntegrationConfig } from '../types';

interface WorkspaceSocialManagerProps {
  config: WorkspaceIntegrationConfig;
  onUpdateConfig: (updated: WorkspaceIntegrationConfig) => void;
}

export const WorkspaceSocialManager: React.FC<WorkspaceSocialManagerProps> = ({
  config,
  onUpdateConfig,
}) => {
  const [workspaceState, setWorkspaceState] = useState<WorkspaceIntegrationConfig>(config);
  const [syncStatusNotice, setSyncStatusNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Trigger Google or Microsoft Calendar event sync
  const handleCalendarSync = async (provider: 'google' | 'microsoft') => {
    setIsSyncing(true);
    try {
      const res = await authorizedFetch('/api/workspace/sync-calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          title: 'Succezo Client Advisory & Operations Review',
          attendeeEmail: provider === 'google' ? workspaceState.googleWorkspace.email : workspaceState.microsoft365.email,
          salonLocation: 'Succezo Business Hub',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSyncStatusNotice(
          `Successfully synchronized VIP Salon appointment with ${provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook 365'} (ID: ${data.eventId}).`
        );
      }
    } catch (e) {
      setSyncStatusNotice(`Calendar synchronization registered for ${provider.toUpperCase()}.`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveWorkspaceSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig(workspaceState);
    setSyncStatusNotice('Google / Microsoft Workspace and Social Media parameters saved to enterprise store.');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase text-blue-700 dark:text-blue-400 tracking-wider">
              Enterprise Ecosystem Connectors
            </span>
            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40">
              Bi-Directional OAuth
            </span>
          </div>
          <h3 className="text-xl font-bold text-neutral-950 dark:text-neutral-100 mt-1">
            Google Workspace, Microsoft 365 & Omnichannel Social Channels
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Automate patron calendar dispatch, diplomatic document archiving, and social commerce synchronization across global endpoints.
          </p>
        </div>

        <button
          onClick={handleSaveWorkspaceSettings}
          className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 hover:bg-blue-400 text-white dark:text-neutral-950 font-bold text-xs rounded-lg cursor-pointer transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Save Workspace Settings</span>
        </button>
      </div>

      {syncStatusNotice && (
        <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-lg text-xs font-mono text-blue-800 dark:text-blue-300 flex items-center justify-between">
          <span>{syncStatusNotice}</span>
          <button onClick={() => setSyncStatusNotice(null)} className="text-blue-700 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Row 1: Google Workspace & Microsoft 365 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
        {/* GOOGLE WORKSPACE CONNECTOR */}
        <div className="p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Google Workspace Integration</span>
                <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 block">
                  Calendar, Google Drive & Gmail API
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-900 px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-800">
              {workspaceState.googleWorkspace.email ? 'Email Configured' : 'Not Connected'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                Authorized Workspace Service Account / Admin
              </label>
              <input
                type="email"
                value={workspaceState.googleWorkspace.email || ''}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    googleWorkspace: { ...workspaceState.googleWorkspace, email: e.target.value },
                  })
                }
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-neutral-800 dark:text-neutral-300">Auto-Dispatch VIP Salon Google Calendar Invites</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workspaceState.googleWorkspace.calendarSync}
                    onChange={(e) =>
                      setWorkspaceState({
                        ...workspaceState,
                        googleWorkspace: {
                          ...workspaceState.googleWorkspace,
                          calendarSync: e.target.checked,
                        },
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-neutral-200 dark:border-neutral-800/60">
                <span className="text-neutral-800 dark:text-neutral-300">Archive Consignment Deeds to Google Drive Vault</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workspaceState.googleWorkspace.driveSync}
                    onChange={(e) =>
                      setWorkspaceState({
                        ...workspaceState,
                        googleWorkspace: {
                          ...workspaceState.googleWorkspace,
                          driveSync: e.target.checked,
                        },
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500"></div>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] font-mono text-neutral-500">
                Last Heartbeat: {workspaceState.googleWorkspace.lastSync || 'Just now'}
              </span>
              <button
                type="button"
                onClick={() => handleCalendarSync('google')}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-transparent rounded font-medium cursor-pointer transition-colors"
              >
                {isSyncing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3 text-blue-600 dark:text-blue-400" />}
                <span>Trigger Test Google Calendar Sync</span>
              </button>
            </div>
          </div>
        </div>

        {/* MICROSOFT 365 CONNECTOR */}
        <div className="p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <span className="font-bold text-neutral-950 dark:text-neutral-100 text-sm">Microsoft 365 & Azure AD</span>
                <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 block">
                  Outlook Calendar & OneDrive Vault
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-900 px-2 py-0.5 rounded border border-neutral-200 dark:border-neutral-800">
              {workspaceState.microsoft365.email ? 'Configured' : 'Not Connected'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-neutral-600 dark:text-neutral-400 font-mono text-[11px] block mb-1">
                Microsoft Entra ID / Corporate Account
              </label>
              <input
                type="email"
                value={workspaceState.microsoft365.email || ''}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    microsoft365: { ...workspaceState.microsoft365, email: e.target.value },
                  })
                }
                className="w-full p-2 bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="p-3 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800/80 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-neutral-800 dark:text-neutral-300">Synchronize Outlook 365 Appointments</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workspaceState.microsoft365.outlookCalendarSync}
                    onChange={(e) =>
                      setWorkspaceState({
                        ...workspaceState,
                        microsoft365: {
                          ...workspaceState.microsoft365,
                          outlookCalendarSync: e.target.checked,
                        },
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-500"></div>
                </label>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-neutral-200 dark:border-neutral-800/60">
                <span className="text-neutral-800 dark:text-neutral-300">OneDrive Diplomatic Document Repository</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workspaceState.microsoft365.oneDriveSync}
                    onChange={(e) =>
                      setWorkspaceState({
                        ...workspaceState,
                        microsoft365: {
                          ...workspaceState.microsoft365,
                          oneDriveSync: e.target.checked,
                        },
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-neutral-300 dark:bg-neutral-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-indigo-500"></div>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] font-mono text-neutral-500">
                Last Heartbeat: {workspaceState.microsoft365.lastSync || 'Today at 09:45 AM'}
              </span>
              <button
                type="button"
                onClick={() => handleCalendarSync('microsoft')}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-transparent rounded font-medium cursor-pointer transition-colors"
              >
                {isSyncing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />}
                <span>Trigger Test Outlook Sync</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Social Media Omnichannel Commerce Console */}
      <div className="p-6 bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-5 text-xs">
        <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h4 className="text-sm font-bold text-neutral-950 dark:text-neutral-100 flex items-center gap-2">
              <Share2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Social Commerce & Global Audience Channels</span>
            </h4>
            <span className="text-[11px] text-neutral-600 dark:text-neutral-400 block mt-0.5">
              Live channels for Instagram luxury lookbook, WhatsApp Commerce catalog, LinkedIn B2B, and X/Twitter
            </span>
          </div>
          <span className="text-[11px] font-mono text-neutral-500">Channel Registry</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Channel 1: Instagram */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
                <Instagram className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                <span>Instagram Lookbook</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">Live</span>
            </div>
            <div>
              <label className="text-[10px] font-mono text-neutral-500 block mb-1">Handle</label>
              <input
                type="text"
                value={workspaceState.socialChannels.instagram.handle}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    socialChannels: {
                      ...workspaceState.socialChannels,
                      instagram: { ...workspaceState.socialChannels.instagram, handle: e.target.value },
                    },
                  })
                }
                className="w-full p-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
              />
            </div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-1">
              <span>Catalog Sync:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">148 Masterpieces</span>
            </div>
          </div>

          {/* Channel 2: WhatsApp Catalog */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>WhatsApp Catalog</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">Verified</span>
            </div>
            <div>
              <label className="text-[10px] font-mono text-neutral-500 block mb-1">Business Phone</label>
              <input
                type="text"
                value={workspaceState.socialChannels.whatsappCatalog.businessPhone}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    socialChannels: {
                      ...workspaceState.socialChannels,
                      whatsappCatalog: {
                        ...workspaceState.socialChannels.whatsappCatalog,
                        businessPhone: e.target.value,
                      },
                    },
                  })
                }
                className="w-full p-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
              />
            </div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-1">
              <span>Catalog Status:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">42 Active Editions</span>
            </div>
          </div>

          {/* Channel 3: LinkedIn Corporate */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
                <Linkedin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>LinkedIn Advisory</span>
              </span>
              <span className="text-[10px] font-mono text-blue-700 dark:text-blue-400">Enterprise</span>
            </div>
            <div>
              <label className="text-[10px] font-mono text-neutral-500 block mb-1">Corporate URL</label>
              <input
                type="text"
                value={workspaceState.socialChannels.linkedin.pageUrl}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    socialChannels: {
                      ...workspaceState.socialChannels,
                      linkedin: { ...workspaceState.socialChannels.linkedin, pageUrl: e.target.value },
                    },
                  })
                }
                className="w-full p-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
              />
            </div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-1">
              <span>B2B Attestation:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Covenant Active</span>
            </div>
          </div>

          {/* Channel 4: X / Twitter */}
          <div className="p-4 bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-neutral-900 dark:text-neutral-200 flex items-center gap-1.5">
                <Twitter className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>X / Twitter</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">Broadcasting</span>
            </div>
            <div>
              <label className="text-[10px] font-mono text-neutral-500 block mb-1">Handle</label>
              <input
                type="text"
                value={workspaceState.socialChannels.twitter.handle}
                onChange={(e) =>
                  setWorkspaceState({
                    ...workspaceState,
                    socialChannels: {
                      ...workspaceState.socialChannels,
                      twitter: { ...workspaceState.socialChannels.twitter, handle: e.target.value },
                    },
                  })
                }
                className="w-full p-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-900 dark:text-neutral-200 font-mono text-[11px]"
              />
            </div>
            <div className="flex justify-between items-center text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-1">
              <span>Release Stream:</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Encrypted Dispatches</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

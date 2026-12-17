import React, { useState, useEffect } from 'react';
import {
  CheckSquare,
  Plus,
  Clock,
  User,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  X,
  Play,
  Pause,
  Receipt,
  Link2,
} from 'lucide-react';
import { ProjectTaskItem, TaskStatus, TaskPriority } from '../types';
import { auth } from '../firebase/config';
import {
  saveTaskToFirestore,
  subscribeTasks,
  fetchUserRoleFromFirestore,
} from '../firebase/firestoreService';
import { DataPortabilityBar, BulkActionBar } from './DataPortabilityBar';
import { exportToCsv, exportToJson, pickBoolean, pickNumber, pickString } from '../utils/dataPortability';
import { authorizedFetch } from '../utils/apiClient';
import { loadUgcSnapshot, saveUgcSnapshot } from '../utils/offlineUgcDb';
import {
  consumePendingQuickActionForTab,
  getSectorModuleCustomization,
  getTaskIndustryViewPreset,
  QuickActionShortcut,
  SectorTaskTemplate,
  TaskIndustryViewPresetId,
} from '../utils/sectorModuleCustomization';
import { subscribeWorkspaceHandoff } from '../utils/workspaceFlowEngine';

interface ProjectTaskTrackerProps {
  accentColor?: string;
  tenantId?: string;
  industryPackId?: string;
  onNavigateToBilling?: () => void;
  onClose?: () => void;
}

const DEFAULT_TASKS: ProjectTaskItem[] = [
  {
    id: 'task-101',
    title: 'Configure Opening GST Ledger & Chart of Accounts',
    description: 'Verify CGST/SGST and IGST tax ledgers and import opening trial balance.',
    assigneeName: 'Kavita Sharma',
    priority: 'High',
    status: 'in_progress',
    dueDate: '2026-11-12',
    loggedHours: 4.5,
    billable: true,
    hourlyRateINR: 3500,
    projectName: 'Client Onboarding',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'task-102',
    title: 'Conduct Multi-Branch POS Stock Count',
    description: 'Verify barcode inventory SKUs across primary and secondary counters.',
    assigneeName: 'Rameshwar Patil',
    priority: 'Normal',
    status: 'done',
    dueDate: '2026-11-08',
    loggedHours: 6.0,
    billable: false,
    hourlyRateINR: 2500,
    projectName: 'Quarterly Inventory Audit',
    createdAt: new Date().toISOString(),
  },
];

export const ProjectTaskTracker: React.FC<ProjectTaskTrackerProps> = ({
  accentColor = '#d4af37',
  tenantId = 'default-workspace',
  industryPackId,
  onNavigateToBilling,
  onClose,
}) => {
  const sectorCustomization = getSectorModuleCustomization(industryPackId);
  const taskSector = sectorCustomization.tasks;
  const [tasks, setTasks] = useState<ProjectTaskItem[]>(() => {
    try {
      const saved = localStorage.getItem('succezo_tasks_v1') || localStorage.getItem('sest_tasks_v1');
      if (saved) {
        localStorage.setItem('succezo_tasks_v1', saved);
        return JSON.parse(saved);
      }
    } catch (e) {}
    return DEFAULT_TASKS;
  });

  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAssignee, setNewAssignee] = useState('Kavita Sharma');
  const [newPriority, setNewPriority] = useState<TaskPriority>('Normal');
  const [newDue, setNewDue] = useState(new Date(Date.now() + 7 * 86400_000).toISOString().split('T')[0]);
  const [newHourlyRate, setNewHourlyRate] = useState(3500);
  const [newProjectName, setNewProjectName] = useState(taskSector.defaultProjectName);
  const [newDependencyTaskId, setNewDependencyTaskId] = useState('');
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [portabilityNotice, setPortabilityNotice] = useState<string | null>(null);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [timerStartedAt, setTimerStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [billingTaskId, setBillingTaskId] = useState<string | null>(null);
  const [activeIndustryViewId, setActiveIndustryViewId] = useState<TaskIndustryViewPresetId>(
    taskSector.industryViewPresetId
  );

  // Auto-toggle Industry View preset whenever active industryPackId switches
  useEffect(() => {
    setActiveIndustryViewId(taskSector.industryViewPresetId);
  }, [taskSector.industryViewPresetId, industryPackId]);

  const activeViewPreset = getTaskIndustryViewPreset(activeIndustryViewId);
  const quickViewPresetIds: TaskIndustryViewPresetId[] = Array.from(
    new Set<TaskIndustryViewPresetId>([
      taskSector.industryViewPresetId,
      'production_stages',
      'site_milestones',
      'appointment_queues',
      'standard_sprint',
    ])
  );

  useEffect(() => {
    setNewProjectName(taskSector.defaultProjectName);
  }, [taskSector.defaultProjectName]);

  useEffect(() => {
    const applyShortcut = (sc: QuickActionShortcut) => {
      if (sc.targetTab !== 'tasks' || !sc.openTaskModal) return;
      if (sc.defaultTitleHint) {
        setNewTitle(sc.defaultTitleHint);
      }
      setIsNewTaskOpen(true);
    };

    const pending = consumePendingQuickActionForTab('tasks');
    if (pending) applyShortcut(pending);

    const onEvent = (e: Event) => {
      const detail = (e as CustomEvent<QuickActionShortcut>).detail;
      if (detail) applyShortcut(detail);
    };
    window.addEventListener('succezo:quick-action', onEvent);
    const unsubHandoff = subscribeWorkspaceHandoff(
      'tasks',
      (payload) => {
        if (payload.title) setNewTitle(payload.title);
        if (payload.customerCompany || payload.customerName) {
          setNewProjectName(payload.customerCompany || payload.customerName || taskSector.defaultProjectName);
        }
        if (payload.description || payload.customerName) {
          setNewDesc(
            payload.description || `Linked to client ${payload.customerName || ''} (${payload.sourceTab}).`
          );
        }
        if (payload.amountINR && payload.amountINR > 0) {
          setNewHourlyRate(Math.round(payload.amountINR));
        }
        setIsNewTaskOpen(true);
        setPortabilityNotice(
          `Pre-filled task draft from ${payload.sourceTab.toUpperCase()} for ${payload.customerName || payload.title}.`
        );
      },
      ['task_from_customer', 'task_from_proposal']
    );
    return () => {
      window.removeEventListener('succezo:quick-action', onEvent);
      unsubHandoff();
    };
  }, [taskSector.defaultProjectName]);

  useEffect(() => {
    let active = true;
    loadUgcSnapshot<ProjectTaskItem[]>(tenantId, 'tasks')
      .then((snap) => {
        if (active && snap?.data?.length) {
          setTasks(snap.data);
        }
      })
      .catch(() => {});

    authorizedFetch('/api/tasks', {
      headers: { 'x-tenant-id': tenantId },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.tasks?.length > 0) {
          setTasks(data.tasks);
          saveUgcSnapshot(tenantId, 'tasks', data.tasks).catch(() => {});
        }
      })
      .catch(() => {});

    const user = auth.currentUser;
    if (!user) return () => { active = false; };
    let unsub = () => {};

    fetchUserRoleFromFirestore(user.uid, user.email).then((role) => {
      if (!active || !auth.currentUser) return;
      const isStaffMember = role === 'superadmin' || role === 'admin' || role === 'staff';
      if (!isStaffMember) return;
      unsub = subscribeTasks(
        (remoteItems) => {
          if (remoteItems && remoteItems.length > 0) {
            setTasks(remoteItems);
            saveUgcSnapshot(tenantId, 'tasks', remoteItems).catch(() => {});
          }
        },
        (err) => console.warn('Tasks Firestore sync note:', err.message)
      );
    });

    return () => {
      active = false;
      unsub();
    };
  }, [tenantId]);

  useEffect(() => {
    if (!activeTimerTaskId || !timerStartedAt) return;
    const interval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTimerTaskId, timerStartedAt]);

  const persistLocalTasks = (list: ProjectTaskItem[]) => {
    setTasks(list);
    try {
      localStorage.setItem('succezo_tasks_v1', JSON.stringify(list));
    } catch (e) {}
    saveUgcSnapshot(tenantId, 'tasks', list).catch(() => {});
  };

  const patchTaskRemote = (task: ProjectTaskItem) => {
    authorizedFetch(`/api/tasks/${encodeURIComponent(task.id)}`, {
      method: 'PATCH',
      headers: { 'x-tenant-id': tenantId },
      body: JSON.stringify(task),
    })
      .then((r) => {
        if (r.status === 404) {
          return authorizedFetch('/api/tasks', {
            method: 'POST',
            headers: { 'x-tenant-id': tenantId },
            body: JSON.stringify(task),
          });
        }
        return r;
      })
      .catch(() => {});
    saveTaskToFirestore(task).catch(() => {});
  };

  const saveTasks = (list: ProjectTaskItem[], changedItem?: ProjectTaskItem, isNew?: boolean) => {
    persistLocalTasks(list);
    if (changedItem) {
      if (isNew) {
        authorizedFetch('/api/tasks', {
          method: 'POST',
          headers: { 'x-tenant-id': tenantId },
          body: JSON.stringify(changedItem),
        }).catch(() => {});
        saveTaskToFirestore(changedItem).catch(() => {});
      } else {
        patchTaskRemote(changedItem);
      }
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle) return;

    const newTask: ProjectTaskItem = {
      id: `task-${Date.now().toString(36)}`,
      title: newTitle,
      description: newDesc,
      assigneeName: newAssignee,
      priority: newPriority,
      status: 'backlog',
      dueDate: newDue,
      loggedHours: 0,
      billable: true,
      hourlyRateINR: Number(newHourlyRate) || 2500,
      projectName: newProjectName || 'Operations Sprint',
      dependencyTaskId: newDependencyTaskId || undefined,
      createdAt: new Date().toISOString(),
    };

    saveTasks([newTask, ...tasks], newTask, true);
    setIsNewTaskOpen(false);
    setNewTitle('');
    setNewDesc('');
    setNewDependencyTaskId('');
  };

  const handleAddSectorTemplate = (tpl: SectorTaskTemplate) => {
    const newTask: ProjectTaskItem = {
      id: `task-tpl-${Date.now().toString(36)}`,
      title: tpl.title,
      description: tpl.description,
      assigneeName: newAssignee,
      priority: tpl.priority,
      status: 'backlog',
      dueDate: new Date(Date.now() + 5 * 86400_000).toISOString().split('T')[0],
      loggedHours: 0,
      billable: tpl.billable,
      hourlyRateINR: tpl.hourlyRateINR,
      projectName: tpl.projectName,
      createdAt: new Date().toISOString(),
    };
    saveTasks([newTask, ...tasks], newTask, true);
    setPortabilityNotice(`Added ${sectorCustomization.shortLabel} playbook task: "${tpl.title}".`);
  };

  const handleUpdateStatus = (id: string, newStatus: TaskStatus) => {
    let changedItem: ProjectTaskItem | undefined;
    const updated = tasks.map((t) => {
      if (t.id === id) {
        changedItem = { ...t, status: newStatus };
        return changedItem;
      }
      return t;
    });
    saveTasks(updated, changedItem);
  };

  const handleLogHour = (id: string, deltaHours = 1) => {
    let changedItem: ProjectTaskItem | undefined;
    const updated = tasks.map((t) => {
      if (t.id === id) {
        changedItem = { ...t, loggedHours: Number((t.loggedHours + deltaHours).toFixed(2)) };
        return changedItem;
      }
      return t;
    });
    saveTasks(updated, changedItem);
  };

  const handleToggleTimer = (taskId: string) => {
    if (activeTimerTaskId === taskId) {
      const secs = timerStartedAt ? Math.max(1, Math.floor((Date.now() - timerStartedAt) / 1000)) : elapsedSeconds;
      const addedHours = Math.max(0.05, Number((secs / 3600).toFixed(2)));
      handleLogHour(taskId, addedHours);
      setActiveTimerTaskId(null);
      setTimerStartedAt(null);
      setElapsedSeconds(0);
      setPortabilityNotice(`Logged +${addedHours}h (${secs}s) via live stopwatch timer.`);
      return;
    }

    if (activeTimerTaskId && timerStartedAt) {
      const prevSecs = Math.max(1, Math.floor((Date.now() - timerStartedAt) / 1000));
      const prevHours = Math.max(0.05, Number((prevSecs / 3600).toFixed(2)));
      handleLogHour(activeTimerTaskId, prevHours);
    }

    setActiveTimerTaskId(taskId);
    setTimerStartedAt(Date.now());
    setElapsedSeconds(0);
  };

  const handleConvertBillableToInvoice = async (task: ProjectTaskItem) => {
    const hours = Math.max(0.25, Number(task.loggedHours || 0));
    const unitRate = Math.max(1, Number(task.hourlyRateINR || 2500));
    setBillingTaskId(task.id);
    try {
      const res = await authorizedFetch('/api/finance/invoices', {
        method: 'POST',
        headers: { 'x-tenant-id': tenantId },
        body: JSON.stringify({
          clientName: task.projectName || 'Retainer Client',
          notes: `Converted from billable work order "${task.title}" (${hours}h @ ₹${unitRate}/hr)`,
          items: [
            {
              description: `${task.title} (${hours}h logged by ${task.assigneeName})`,
              hsnSac: '998314',
              quantity: 1,
              unitPriceINR: Number((hours * unitRate).toFixed(2)),
              taxRatePercent: 18,
            },
          ],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.invoice) {
        setPortabilityNotice(data?.error || 'Failed to generate GST invoice from work order.');
        return;
      }
      const invNo = String(data.invoice.invoiceNumber || data.invoice.id);
      let changedItem: ProjectTaskItem | undefined;
      const updated = tasks.map((t) => {
        if (t.id === task.id) {
          changedItem = { ...t, billedInvoiceNumber: invNo };
          return changedItem;
        }
        return t;
      });
      saveTasks(updated, changedItem);
      setPortabilityNotice(`Invoice ${invNo} issued for "${task.title}" (₹${(hours * unitRate).toLocaleString('en-IN')} + GST).`);
      if (onNavigateToBilling) {
        setTimeout(() => onNavigateToBilling(), 600);
      }
    } catch {
      setPortabilityNotice('Network error while converting work order to invoice.');
    } finally {
      setBillingTaskId(null);
    }
  };

  const taskExportCols = [
    { key: 'id', header: 'ID' },
    { key: 'title', header: 'Title' },
    { key: 'description', header: 'Description' },
    { key: 'assigneeName', header: 'Assignee' },
    { key: 'priority', header: 'Priority' },
    { key: 'status', header: 'Status' },
    { key: 'dueDate', header: 'Due Date' },
    { key: 'loggedHours', header: 'Logged Hours' },
    { key: 'billable', header: 'Billable' },
    { key: 'hourlyRateINR', header: 'Hourly Rate (INR)' },
    { key: 'projectName', header: 'Project' },
    { key: 'createdAt', header: 'Created At' },
  ];

  const handleImportTasks = (rows: Record<string, unknown>[], format: 'csv' | 'json') => {
    const validStatuses: TaskStatus[] = ['backlog', 'in_progress', 'in_review', 'done'];
    const validPriorities: TaskPriority[] = ['Low', 'Normal', 'High', 'Urgent'];
    const imported: ProjectTaskItem[] = rows
      .map((r, idx) => {
        const title = pickString(r, ['title', 'Title', 'task'], '');
        if (!title) return null;
        const rawStatus = pickString(r, ['status', 'Status'], 'backlog') as TaskStatus;
        const rawPriority = pickString(r, ['priority', 'Priority'], 'Normal') as TaskPriority;
        return {
          id: pickString(r, ['id', 'ID'], `task-imp-${Date.now().toString(36)}-${idx}`),
          title,
          description: pickString(r, ['description', 'Description'], ''),
          assigneeName: pickString(r, ['assigneeName', 'Assignee', 'assignee'], 'Aditya Vardhan Roy'),
          priority: validPriorities.includes(rawPriority) ? rawPriority : 'Normal',
          status: validStatuses.includes(rawStatus) ? rawStatus : 'backlog',
          dueDate: pickString(r, ['dueDate', 'Due Date', 'due_date'], '2026-11-30'),
          loggedHours: pickNumber(r, ['loggedHours', 'Logged Hours', 'hours'], 0),
          billable: pickBoolean(r, ['billable', 'Billable'], true),
          hourlyRateINR: pickNumber(r, ['hourlyRateINR', 'Hourly Rate (INR)', 'rate'], 6500),
          projectName: pickString(r, ['projectName', 'Project', 'project'], 'Operations Sprint'),
          createdAt: pickString(r, ['createdAt', 'Created At'], new Date().toISOString()),
        } as ProjectTaskItem;
      })
      .filter((x): x is ProjectTaskItem => Boolean(x));

    if (imported.length === 0) {
      setPortabilityNotice(`No valid work order rows detected in imported ${format.toUpperCase()} file.`);
      return;
    }
    const existingIds = new Set(tasks.map((t) => t.id));
    const merged = [
      ...imported.filter((t) => !existingIds.has(t.id)),
      ...tasks.map((prev) => imported.find((imp) => imp.id === prev.id) || prev),
    ];
    saveTasks(merged);
    imported.forEach((t) => saveTaskToFirestore(t).catch(() => {}));
    setPortabilityNotice(`Imported ${imported.length} work order(s) from ${format.toUpperCase()}.`);
    setTimeout(() => setPortabilityNotice(null), 5000);
  };

  const toggleSelectTask = (id: string) => {
    setSelectedTaskIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkStatus = (newStatus: TaskStatus) => {
    const idSet = new Set(selectedTaskIds);
    const updated = tasks.map((t) => (idSet.has(t.id) ? { ...t, status: newStatus } : t));
    persistLocalTasks(updated);
    updated.filter((t) => idSet.has(t.id)).forEach((t) => patchTaskRemote(t));
    setPortabilityNotice(`Moved ${selectedTaskIds.length} work order(s) to ${newStatus.replace('_', ' ')}.`);
    setSelectedTaskIds([]);
  };

  const handleBulkLogHour = () => {
    const idSet = new Set(selectedTaskIds);
    const updated = tasks.map((t) =>
      idSet.has(t.id) ? { ...t, loggedHours: Number((t.loggedHours + 1).toFixed(1)) } : t
    );
    persistLocalTasks(updated);
    updated.filter((t) => idSet.has(t.id)).forEach((t) => patchTaskRemote(t));
    setPortabilityNotice(`Logged +1.0h across ${selectedTaskIds.length} work order(s).`);
    setSelectedTaskIds([]);
  };

  const handleBulkDeleteTasks = () => {
    const idSet = new Set(selectedTaskIds);
    const remaining = tasks.filter((t) => !idSet.has(t.id));
    persistLocalTasks(remaining);
    selectedTaskIds.forEach((id) => {
      authorizedFetch(`/api/tasks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-tenant-id': tenantId },
      }).catch(() => {});
    });
    setPortabilityNotice(`Deleted ${selectedTaskIds.length} work order(s).`);
    setSelectedTaskIds([]);
  };

  const columns = activeViewPreset.stageColumns;
  const colInProgress = columns.find((c) => c.id === 'in_progress')?.label || 'In Progress';
  const colInReview = columns.find((c) => c.id === 'in_review')?.label || 'Review';
  const colDone = columns.find((c) => c.id === 'done')?.label || 'Completed';

  const totalBillableINR = tasks
    .filter((t) => t.billable)
    .reduce((sum, t) => sum + t.loggedHours * t.hourlyRateINR, 0);

  return (
    <div className="bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 rounded-xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-mono tracking-widest uppercase font-semibold"
              style={{ backgroundColor: `${accentColor}20`, color: accentColor }}
            >
              {sectorCustomization.shortLabel}
            </span>
            <h2 className="text-xl font-bold font-serif-luxury tracking-wide text-neutral-950 dark:text-neutral-100">
              {taskSector.boardTitle}
            </h2>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            {activeViewPreset.label}: {activeViewPreset.subtitle} — tracking {activeViewPreset.itemNounPlural.toLowerCase()} for {sectorCustomization.packName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono">
            <span className="text-neutral-600 dark:text-neutral-400">Billable Work Value: </span>
            <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">₹{totalBillableINR.toLocaleString('en-IN')}</span>
          </div>
          <DataPortabilityBar
            label="Work Orders"
            count={tasks.length}
            onImport={handleImportTasks}
            onExportCsv={() => {
              exportToCsv('succezo-work-orders', tasks, taskExportCols);
              setPortabilityNotice(`Exported ${tasks.length} work order(s) to CSV.`);
            }}
            onExportJson={() => {
              exportToJson('succezo-work-orders', tasks);
              setPortabilityNotice(`Exported ${tasks.length} work order(s) to JSON.`);
            }}
          />
          <button
            onClick={() => setIsNewTaskOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-neutral-950 transition-all cursor-pointer shadow-sm hover:opacity-90 whitespace-nowrap shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            <Plus className="w-3.5 h-3.5" />
            New {activeViewPreset.itemNounSingular}
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Industry View Preset Switcher (Auto-synced to active industryPackId) */}
      <div
        data-testid="tasks-industry-view-bar"
        data-active-preset={activeViewPreset.presetId}
        data-auto-preset={taskSector.industryViewPresetId}
        className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400 font-semibold">
              Industry View:
            </span>
            <span className="font-semibold text-neutral-950 dark:text-white">
              {activeViewPreset.label}
            </span>
            <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
              {activeViewPreset.presetId === taskSector.industryViewPresetId
                ? `(Auto for ${sectorCustomization.shortLabel})`
                : `(Preview · Auto is ${taskSector.industryViewLabel})`}
            </span>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Stages auto-adapt to your active industry pack or switch presets to preview another sector flow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {quickViewPresetIds.map((presetKey) => {
            const preset = getTaskIndustryViewPreset(presetKey);
            const isSelected = activeViewPreset.presetId === preset.presetId;
            return (
              <button
                key={preset.presetId}
                type="button"
                data-testid={`industry-view-preset-${preset.presetId}`}
                aria-pressed={isSelected}
                onClick={() => setActiveIndustryViewId(preset.presetId)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  isSelected
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white font-semibold'
                    : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:border-neutral-500'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {portabilityNotice && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800/70 rounded-lg text-xs font-mono text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <span>{portabilityNotice}</span>
          <button onClick={() => setPortabilityNotice(null)} className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Sector SOP Workflow Templates */}
      <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
          {sectorCustomization.shortLabel} Playbook Tasks:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {taskSector.workflowTemplates.map((tpl) => (
            <button
              key={tpl.title}
              type="button"
              onClick={() => handleAddSectorTemplate(tpl)}
              className="px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 hover:border-amber-500 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              + {tpl.title}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() =>
            setSelectedTaskIds((prev) => (prev.length === tasks.length ? [] : tasks.map((t) => t.id)))
          }
          className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 font-mono text-[11px] cursor-pointer hover:border-amber-500"
        >
          {selectedTaskIds.length === tasks.length && tasks.length > 0 ? 'Deselect All Tasks' : `Select All (${tasks.length})`}
        </button>
        <span className="text-[11px] font-mono text-neutral-500">Check task cards to trigger bulk sprint actions</span>
      </div>

      <BulkActionBar
        selectedCount={selectedTaskIds.length}
        totalCount={tasks.length}
        onClear={() => setSelectedTaskIds([])}
        actions={[
          { label: colInProgress, onClick: () => handleBulkStatus('in_progress') },
          { label: colInReview, onClick: () => handleBulkStatus('in_review') },
          { label: colDone, tone: 'primary', onClick: () => handleBulkStatus('done') },
          { label: 'Log +1h', onClick: handleBulkLogHour },
          {
            label: 'Export CSV',
            onClick: () => {
              const sel = tasks.filter((t) => selectedTaskIds.includes(t.id));
              exportToCsv('succezo-work-orders-selected', sel, taskExportCols);
            },
          },
          { label: 'Delete Selected', tone: 'danger', onClick: handleBulkDeleteTasks },
        ]}
      />

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              data-testid={`kanban-col-${col.id}`}
              className={`bg-neutral-50 dark:bg-neutral-900/40 border ${col.borderClass} rounded-xl p-3 flex flex-col min-h-[420px]`}
            >
              {/* Column Header */}
              <div className="pb-2 mb-3 border-b border-neutral-200 dark:border-neutral-800 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[9px] font-mono uppercase px-1 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 shrink-0">
                      {col.shortStageCode}
                    </span>
                    <span className="text-xs font-mono font-semibold text-neutral-900 dark:text-neutral-200 truncate">
                      {col.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-400 font-semibold tabular-nums shrink-0">
                    {colTasks.length}
                  </span>
                </div>
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                  {col.hint}
                </p>
              </div>

              {/* Tasks List */}
              <div className="space-y-3 flex-1 overflow-y-auto">
                {colTasks.map((task) => {
                  const blockerTask = task.dependencyTaskId
                    ? tasks.find((cand) => cand.id === task.dependencyTaskId)
                    : undefined;
                  const isBlocked = Boolean(blockerTask && blockerTask.status !== 'done');
                  const isTimerRunning = activeTimerTaskId === task.id;
                  const formattedElapsed = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
                    elapsedSeconds % 60
                  ).padStart(2, '0')}`;
                  return (
                  <div
                    key={task.id}
                    className={`p-3.5 rounded-lg bg-white dark:bg-neutral-900/90 border transition-all space-y-2 text-xs shadow-sm ${
                      selectedTaskIds.includes(task.id)
                        ? 'border-amber-500 dark:border-amber-400 ring-1 ring-amber-400/40'
                        : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(task.id)}
                          onChange={() => toggleSelectTask(task.id)}
                          aria-label={`Select work order ${task.title}`}
                          className="rounded border-neutral-400 dark:border-neutral-600 accent-amber-500 cursor-pointer"
                        />
                        <span
                          className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded font-semibold ${
                            task.priority === 'Urgent'
                              ? 'bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-600/40 text-rose-700 dark:text-rose-400'
                              : task.priority === 'High'
                              ? 'bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-600/40 text-amber-800 dark:text-amber-400'
                              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-transparent'
                          }`}
                        >
                          {task.priority}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-neutral-500">Due {task.dueDate}</span>
                    </div>

                    <h4 className="font-semibold text-neutral-950 dark:text-neutral-100 text-xs leading-snug">{task.title}</h4>
                    {task.description && (
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2">{task.description}</p>
                    )}

                    {blockerTask && (
                      <div
                        className={`flex items-center gap-1.5 px-2 py-1 rounded text-[10px] font-mono ${
                          isBlocked
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                        }`}
                      >
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {isBlocked ? `Blocked by: ${blockerTask.title}` : `Unblocked (${blockerTask.title} done)`}
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
                      <div className="flex items-center gap-1">
                        <User className="w-3 h-3 text-neutral-500" />
                        <span className="truncate max-w-[80px]">{task.assigneeName.split(' ')[0]}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                        <span className="font-mono font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                          {task.loggedHours}h
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleTimer(task.id)}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer whitespace-nowrap ${
                            isTimerRunning
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200'
                          }`}
                          title={isTimerRunning ? 'Stop Timer & Log Time' : 'Start Live Timer'}
                        >
                          {isTimerRunning ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                          {isTimerRunning ? formattedElapsed : 'Timer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLogHour(task.id)}
                          className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-transparent text-neutral-800 dark:text-neutral-300 rounded cursor-pointer font-semibold"
                          title="Log +1 Hour"
                        >
                          +1h
                        </button>
                      </div>
                    </div>

                    {/* Stage Transition & Billable Invoice Conversion */}
                    <div className="pt-1 flex items-center justify-between gap-2">
                      <select
                        value={task.status}
                        onChange={(e) => handleUpdateStatus(task.id, e.target.value as TaskStatus)}
                        className="bg-neutral-50 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded px-1.5 py-0.5 text-[10px] text-neutral-800 dark:text-neutral-300 focus:outline-none"
                      >
                        {columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      {task.billable && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            ₹{(task.loggedHours * task.hourlyRateINR).toLocaleString('en-IN')}
                          </span>
                          {task.billedInvoiceNumber ? (
                            <button
                              type="button"
                              onClick={() => onNavigateToBilling?.()}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-[10px] font-mono text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                            >
                              <Receipt className="w-2.5 h-2.5" />
                              {task.billedInvoiceNumber}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={billingTaskId === task.id}
                              onClick={() => handleConvertBillableToInvoice(task)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-900 dark:bg-neutral-800 hover:opacity-90 text-white text-[10px] font-mono cursor-pointer whitespace-nowrap disabled:opacity-50"
                              title="Convert billable hours into GST Tax Invoice"
                            >
                              <Receipt className="w-2.5 h-2.5" />
                              {billingTaskId === task.id ? 'Issuing...' : 'Invoice'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );})}

                {colTasks.length === 0 && (
                  <div className="h-28 flex items-center justify-center text-[11px] font-mono text-neutral-500 dark:text-neutral-600 border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg px-2 text-center">
                    No {activeViewPreset.itemNounPlural.toLowerCase()} in {col.label}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* New Task Modal */}
      {isNewTaskOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <h3 className="font-bold text-base text-neutral-950 dark:text-neutral-100">Create Work Order / Task</h3>
              <button
                onClick={() => setIsNewTaskOpen(false)}
                className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Task Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Monthly GST GSTR-1 & GSTR-3B reconciliation..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Operational deliverables, client reference, or SLA criteria..."
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Assignee</label>
                  <select
                    value={newAssignee}
                    onChange={(e) => setNewAssignee(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    <option value="Kavita Sharma">Kavita Sharma</option>
                    <option value="Rameshwar Patil">Rameshwar Patil</option>
                    <option value="Arjun Menon">Arjun Menon</option>
                    <option value="Priya Nair">Priya Nair</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Project / Client</label>
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Operations Sprint"
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Depends On (Blocker)</label>
                  <select
                    value={newDependencyTaskId}
                    onChange={(e) => setNewDependencyTaskId(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  >
                    <option value="">None (Ready immediately)</option>
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title.slice(0, 38)} ({t.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newDue}
                    onChange={(e) => setNewDue(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 dark:text-neutral-400 font-medium mb-1">Hourly Billing Rate (₹)</label>
                  <input
                    type="number"
                    value={newHourlyRate}
                    onChange={(e) => setNewHourlyRate(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800 rounded text-neutral-950 dark:text-neutral-100 font-mono focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsNewTaskOpen(false)}
                  className="px-3 py-2 rounded bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 cursor-pointer border border-neutral-200 dark:border-transparent"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded font-semibold text-neutral-950 transition-all cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: accentColor }}
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

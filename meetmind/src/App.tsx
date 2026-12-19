import { useCallback, useEffect, useState } from 'react';
import { FilePlus2, Menu } from 'lucide-react';
import { AssistantView } from './components/AssistantView';
import { DashboardView } from './components/DashboardView';
import { LogMeetingView } from './components/LogMeetingView';
import { MemoryRecallView } from './components/MemoryRecallView';
import { PrepareBriefView } from './components/PrepareBriefView';
import { SetupGuideView } from './components/SetupGuideView';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/Toast';
import { ApiError, fetchHealth, listMemories } from './lib/api';
import {
  loadRecallHistory,
  loadRecentBriefs,
  loadSidebarCollapsed,
  loadUpcomingMeetings,
  saveRecallHistory,
  saveRecentBriefs,
  saveSidebarCollapsed,
  saveUpcomingMeetings,
} from './lib/storage';
import type {
  BriefResponse,
  CreateMeetingResponse,
  HealthStatus,
  RecallHistoryEntry,
  RecalledMemory,
  SavedBriefRecord,
  ToastItem,
  ToastVariant,
  UpcomingMeeting,
  WorkspaceTab,
} from './types/meeting';

const TAB_LABELS: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  brief: 'Meeting Prep',
  log: 'Log Meeting',
  recall: 'Memory Vault',
  assistant: 'AI Assistant',
  setup: 'Integrations',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadSidebarCollapsed()
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [memories, setMemories] = useState<RecalledMemory[]>([]);
  const [memoriesTotal, setMemoriesTotal] = useState(0);
  const [loadingMemories, setLoadingMemories] = useState(false);
  const [memoriesError, setMemoriesError] = useState<string | null>(null);

  const [upcomingMeetings, setUpcomingMeetings] = useState<UpcomingMeeting[]>(() =>
    loadUpcomingMeetings()
  );
  const [recentBriefs, setRecentBriefs] = useState<SavedBriefRecord[]>(() =>
    loadRecentBriefs()
  );
  const [recallHistory, setRecallHistory] = useState<RecallHistoryEntry[]>(() =>
    loadRecallHistory()
  );

  const [prefillTitle, setPrefillTitle] = useState('');
  const [prefillTopic, setPrefillTopic] = useState('');
  const [prefillAttendees, setPrefillAttendees] = useState<string[]>([]);
  const [prefillAgenda, setPrefillAgenda] = useState('');
  const [selectedBrief, setSelectedBrief] = useState<BriefResponse | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (title: string, description?: string, variant: ToastVariant = 'info') => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshHealthAndMemories = useCallback(async () => {
    setLoadingHealth(true);
    setHealthError(null);
    try {
      const status = await fetchHealth();
      setHealth(status);

      if (status.hindsight_configured) {
        setLoadingMemories(true);
        setMemoriesError(null);
        try {
          const memRes = await listMemories(undefined, 50);
          setMemories(memRes.items);
          setMemoriesTotal(memRes.total);
        } catch (err) {
          setMemoriesError(
            err instanceof ApiError
              ? err.message
              : 'Unable to fetch recent memories from Hindsight Cloud.'
          );
        } finally {
          setLoadingMemories(false);
        }
      } else {
        setMemories([]);
        setMemoriesTotal(0);
        setMemoriesError(
          'Configure HINDSIGHT_API_KEY in backend secrets to load live Hindsight memories.'
        );
      }
    } catch (err) {
      setHealth(null);
      setHealthError(
        err instanceof Error ? err.message : 'Unable to reach FastAPI backend.'
      );
    } finally {
      setLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    refreshHealthAndMemories();
  }, [refreshHealthAndMemories]);

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      saveSidebarCollapsed(next);
      return next;
    });
  };

  const handleMeetingSaved = (
    _response: CreateMeetingResponse,
    attendees: string[],
    topic: string
  ) => {
    if (topic) setPrefillTopic(topic);
    if (attendees.length > 0) setPrefillAttendees(attendees);
    refreshHealthAndMemories();
  };

  const handleAddUpcomingMeeting = (meeting: Omit<UpcomingMeeting, 'id'>) => {
    const newItem: UpcomingMeeting = {
      ...meeting,
      id: `up-${Date.now()}`,
    };
    const next = [newItem, ...upcomingMeetings];
    setUpcomingMeetings(next);
    saveUpcomingMeetings(next);
    notify('Meeting scheduled', `"${meeting.title}" added to upcoming prep.`, 'success');
  };

  const handleDeleteUpcomingMeeting = (id: string) => {
    const next = upcomingMeetings.filter((item) => item.id !== id);
    setUpcomingMeetings(next);
    saveUpcomingMeetings(next);
    notify('Meeting removed', undefined, 'info');
  };

  const handlePrepareMeeting = (prefill: {
    title?: string;
    topic?: string;
    attendees?: string[];
    agenda?: string;
  }) => {
    setSelectedBrief(null);
    setPrefillTitle(prefill.title || '');
    setPrefillTopic(prefill.topic || '');
    setPrefillAttendees(prefill.attendees || []);
    setPrefillAgenda(prefill.agenda || '');
    setActiveTab('brief');
  };

  const handleBriefGenerated = (brief: BriefResponse) => {
    const record: SavedBriefRecord = {
      id: `br-${Date.now()}`,
      created_at: new Date().toISOString(),
      data: brief,
    };
    const next = [record, ...recentBriefs].slice(0, 15);
    setRecentBriefs(next);
    saveRecentBriefs(next);
  };

  const handleOpenSavedBrief = (record: SavedBriefRecord) => {
    setSelectedBrief(record.data);
    setActiveTab('brief');
  };

  const handleRecordRecall = (
    entry: Omit<RecallHistoryEntry, 'id' | 'timestamp'>
  ) => {
    const newEntry: RecallHistoryEntry = {
      ...entry,
      id: `rh-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    const next = [newEntry, ...recallHistory].slice(0, 20);
    setRecallHistory(next);
    saveRecallHistory(next);
  };

  const handleClearRecallHistory = () => {
    setRecallHistory([]);
    saveRecallHistory([]);
    notify('Recall history cleared', undefined, 'info');
  };

  return (
    <div className="min-h-screen bg-[#090B10] text-slate-100 flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        health={health}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#090B10]/85 backdrop-blur-md border-b border-white/[0.08] px-5 lg:px-10 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 text-sm text-slate-400 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="truncate">MeetMind AI</span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="font-medium text-white whitespace-nowrap">
              {TAB_LABELS[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('log')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-sm shadow-indigo-950/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Log Meeting
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 py-7 lg:px-10 lg:py-9">
          {activeTab === 'dashboard' && (
            <DashboardView
              health={health}
              memories={memories}
              memoriesTotal={memoriesTotal}
              loadingMemories={loadingMemories}
              memoriesError={memoriesError}
              upcomingMeetings={upcomingMeetings}
              onAddUpcomingMeeting={handleAddUpcomingMeeting}
              onDeleteUpcomingMeeting={handleDeleteUpcomingMeeting}
              recentBriefs={recentBriefs}
              onOpenBrief={handleOpenSavedBrief}
              onPrepareMeeting={handlePrepareMeeting}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'brief' && (
            <PrepareBriefView
              initialTitle={prefillTitle}
              initialTopic={prefillTopic}
              initialAttendees={prefillAttendees}
              initialAgenda={prefillAgenda}
              initialBrief={selectedBrief}
              knownMemories={memories}
              onBriefGenerated={handleBriefGenerated}
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'log' && (
            <LogMeetingView
              onMeetingSaved={handleMeetingSaved}
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'recall' && (
            <MemoryRecallView
              recallHistory={recallHistory}
              onRecordRecall={handleRecordRecall}
              onClearRecallHistory={handleClearRecallHistory}
              onPrepareFromMemory={(topic, attendees) =>
                handlePrepareMeeting({ topic, attendees })
              }
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'assistant' && (
            <AssistantView
              knownMemories={memories}
              onNavigateTab={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'setup' && (
            <SetupGuideView
              health={health}
              loadingHealth={loadingHealth}
              healthError={healthError}
              onRefreshHealth={refreshHealthAndMemories}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

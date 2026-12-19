import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarPlus,
  Clock,
  Database,
  FilePlus2,
  Plus,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  HealthStatus,
  RecalledMemory,
  SavedBriefRecord,
  UpcomingMeeting,
  WorkspaceTab,
} from '../types/meeting';

interface DashboardViewProps {
  health: HealthStatus | null;
  memories: RecalledMemory[];
  memoriesTotal: number;
  loadingMemories: boolean;
  memoriesError: string | null;
  upcomingMeetings: UpcomingMeeting[];
  onAddUpcomingMeeting: (meeting: Omit<UpcomingMeeting, 'id'>) => void;
  onDeleteUpcomingMeeting: (id: string) => void;
  recentBriefs: SavedBriefRecord[];
  onOpenBrief: (record: SavedBriefRecord) => void;
  onPrepareMeeting: (prefill: {
    title?: string;
    topic?: string;
    attendees?: string[];
    agenda?: string;
  }) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(raw: string | null): string {
  if (!raw) return 'Undated';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function DashboardView({
  health,
  memories,
  memoriesTotal,
  loadingMemories,
  memoriesError,
  upcomingMeetings,
  onAddUpcomingMeeting,
  onDeleteUpcomingMeeting,
  recentBriefs,
  onOpenBrief,
  onPrepareMeeting,
  onNavigateTab,
}: DashboardViewProps) {
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [topic, setTopic] = useState('');
  const [attendeeInput, setAttendeeInput] = useState('');
  const [attendees, setAttendees] = useState<string[]>([]);
  const [agenda, setAgenda] = useState('');

  const uniquePeople = Array.from(
    new Set(
      memories.flatMap((m) => m.entities).filter((item) => item && item.trim().length > 0)
    )
  );

  const handleAddAttendee = () => {
    const parts = attendeeInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setAttendees((prev) => Array.from(new Set([...prev, ...parts])));
    setAttendeeInput('');
  };

  const handleAttendeeKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddAttendee();
    }
  };

  const handleScheduleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const pending = attendeeInput.trim();
    const finalAttendees = pending
      ? Array.from(new Set([...attendees, pending]))
      : attendees;

    onAddUpcomingMeeting({
      title: title.trim(),
      scheduled_at: scheduledAt || new Date().toISOString(),
      topic: topic.trim() || title.trim(),
      attendees: finalAttendees,
      agenda: agenda.trim(),
    });

    setTitle('');
    setScheduledAt('');
    setTopic('');
    setAttendees([]);
    setAttendeeInput('');
    setAgenda('');
    setShowScheduleForm(false);
  };

  const keysReady = Boolean(health?.hindsight_configured && health?.groq_configured);

  return (
    <div className="max-w-7xl space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141D] p-7 lg:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-indigo-600/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-600/10 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-medium text-indigo-300">
              {getGreeting()} · MeetMind Workspace
            </div>
            <h1 className="text-2xl lg:text-3xl font-semibold tracking-tight text-white text-balance">
              Walk into every meeting with full long-term context.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Capture decisions and commitments in Hindsight Cloud, recall stakeholder history in
              seconds, and generate Groq-powered preparation briefs before you join the call.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('brief')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-lg shadow-indigo-950/50 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Quick Meeting Prep
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('log')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4 text-slate-400" />
              Log Meeting
            </button>
          </div>
        </div>
      </section>

      {!keysReady && health && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div className="text-sm">
              <span className="font-medium text-amber-200">
                API keys required for live cloud memory and AI synthesis.
              </span>
              <span className="text-amber-300/80 ml-1.5">
                {!health.hindsight_configured && 'HINDSIGHT_API_KEY missing.'}{' '}
                {!health.groq_configured && 'GROQ_API_KEY missing.'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('setup')}
            className="px-3.5 py-1.5 text-xs font-medium text-amber-100 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Open Integrations
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/[0.08] bg-[#11141D] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Hindsight Memories</span>
            <Database className="w-4 h-4 text-indigo-400" />
          </div>
          {loadingMemories ? (
            <div className="h-8 w-16 bg-white/[0.06] rounded animate-pulse" />
          ) : (
            <div className="text-2xl font-semibold text-white font-mono tabular-nums">
              {memoriesTotal}
            </div>
          )}
          <div className="text-xs text-slate-500">Stored in long-term bank</div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11141D] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tracked Entities</span>
            <Users className="w-4 h-4 text-violet-400" />
          </div>
          {loadingMemories ? (
            <div className="h-8 w-16 bg-white/[0.06] rounded animate-pulse" />
          ) : (
            <div className="text-2xl font-semibold text-white font-mono tabular-nums">
              {uniquePeople.length}
            </div>
          )}
          <div className="text-xs text-slate-500">People & topics extracted</div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11141D] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Upcoming Meetings</span>
            <Clock className="w-4 h-4 text-indigo-300" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {upcomingMeetings.length}
          </div>
          <div className="text-xs text-slate-500">Scheduled for prep</div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#11141D] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Generated Briefs</span>
            <Sparkles className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {recentBriefs.length}
          </div>
          <div className="text-xs text-slate-500">Synthesized via Groq</div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Upcoming Meetings</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Schedule upcoming sessions for one-click AI preparation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowScheduleForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {showScheduleForm ? 'Cancel' : 'Add Meeting'}
            </button>
          </div>

          {showScheduleForm && (
            <form
              onSubmit={handleScheduleSubmit}
              className="p-6 border-b border-white/[0.08] bg-[#0D1017] space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Meeting Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enterprise Pricing Review"
                    className="w-full px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#161A26] border border-white/10 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Topic
                  </label>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Annual Renewal Strategy"
                    className="w-full px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Participants
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={attendeeInput}
                      onChange={(e) => setAttendeeInput(e.target.value)}
                      onKeyDown={handleAttendeeKey}
                      placeholder="Priya Nair, Marcus Chen"
                      className="flex-1 px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddAttendee}
                      className="px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/10 rounded-lg hover:bg-white/[0.1] whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {attendees.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {attendees.map((person) => (
                    <span
                      key={person}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/10 rounded-md"
                    >
                      <span>{person}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttendees((prev) => prev.filter((item) => item !== person))
                        }
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Objectives / Agenda
                </label>
                <input
                  type="text"
                  value={agenda}
                  onChange={(e) => setAgenda(e.target.value)}
                  placeholder="Review SLA commitments and finalize tier structure"
                  className="w-full px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
                >
                  Save Upcoming Meeting
                </button>
              </div>
            </form>
          )}

          {upcomingMeetings.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="mx-auto w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-400">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-200">
                  No upcoming meetings queued
                </div>
                <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Add an upcoming meeting to launch Hindsight memory recall and Groq brief
                  generation in a single click.
                </p>
              </div>
              {!showScheduleForm && (
                <button
                  type="button"
                  onClick={() => setShowScheduleForm(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/25 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Schedule Meeting
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {upcomingMeetings.map((meeting) => (
                <div
                  key={meeting.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-medium text-white truncate">
                      {meeting.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono tabular-nums text-indigo-300">
                        {formatDateTime(meeting.scheduled_at)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{meeting.topic}</span>
                      {meeting.attendees.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{meeting.attendees.join(', ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onPrepareMeeting({
                          title: meeting.title,
                          topic: meeting.topic,
                          attendees: meeting.attendees,
                          agenda: meeting.agenda,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Prepare Brief
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteUpcomingMeeting(meeting.id)}
                      aria-label={`Delete ${meeting.title}`}
                      className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-white/[0.05] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Recent AI Briefs</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Briefs synthesized from your Hindsight bank.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('brief')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
            >
              New Brief
            </button>
          </div>

          {recentBriefs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="mx-auto w-10 h-10 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-200">No briefs generated yet</div>
                <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                  Generated meeting preparation briefs will appear here for instant review.
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentBriefs.slice(0, 5).map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => onOpenBrief(record)}
                  className="w-full p-5 text-left hover:bg-white/[0.03] transition-colors flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-medium text-white truncate">
                      {record.data.meeting_title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono tabular-nums">
                        {formatDate(record.created_at)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {record.data.memories_recalled_count} memories
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {record.data.brief.executive_summary}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Recent Meeting Activity</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Latest entries retained inside Hindsight Cloud long-term memory.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('assistant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5 text-indigo-400" />
              Ask AI Assistant
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('recall')}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap"
            >
              Open Memory Vault
            </button>
          </div>
        </div>

        {loadingMemories && (
          <div className="p-6 space-y-4">
            {[1, 2, 3].map((row) => (
              <div key={row} className="space-y-2 animate-pulse">
                <div className="h-3 w-44 bg-white/[0.07] rounded" />
                <div className="h-4 w-full bg-white/[0.04] rounded" />
              </div>
            ))}
          </div>
        )}

        {!loadingMemories && memoriesError && (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-sm">
            <div className="text-slate-400">{memoriesError}</div>
            <button
              type="button"
              onClick={() => onNavigateTab('setup')}
              className="px-3.5 py-1.5 text-xs font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-400/25 rounded-lg hover:bg-indigo-500/20 whitespace-nowrap shrink-0"
            >
              Configure Backend
            </button>
          </div>
        )}

        {!loadingMemories && !memoriesError && memories.length === 0 && (
          <div className="p-10 text-center space-y-3">
            <div className="text-sm font-medium text-slate-200">
              Your Hindsight Cloud memory bank is empty
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              Log meeting notes, attendees, decisions, and commitments to build persistent
              institutional memory.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('log')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Log First Meeting
            </button>
          </div>
        )}

        {!loadingMemories && !memoriesError && memories.length > 0 && (
          <div className="divide-y divide-white/[0.06]">
            {memories.slice(0, 5).map((mem, idx) => (
              <div
                key={mem.id || idx}
                className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-indigo-300">
                      {formatDate(mem.occurred_start || mem.mentioned_at || mem.metadata?.meeting_date || null)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{mem.type || 'experience'}</span>
                    {mem.entities.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">{mem.entities.join(', ')}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-200 line-clamp-2 leading-relaxed">
                    {mem.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onPrepareMeeting({
                      topic: mem.metadata?.topic || 'Follow-up Discussion',
                      attendees: mem.entities,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0"
                >
                  Prepare brief
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FilePlus2,
  History,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { ApiError, listMemories, recallMemories } from '../lib/api';
import type {
  RecallBudget,
  RecallHistoryEntry,
  RecalledMemory,
  ToastVariant,
  WorkspaceTab,
} from '../types/meeting';

interface MemoryRecallViewProps {
  recallHistory: RecallHistoryEntry[];
  onRecordRecall: (entry: Omit<RecallHistoryEntry, 'id' | 'timestamp'>) => void;
  onClearRecallHistory: () => void;
  onPrepareFromMemory: (topic: string, attendees: string[]) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onNotify: (title: string, description?: string, variant?: ToastVariant) => void;
}

type MemoryCategory = 'all' | 'world' | 'experience' | 'observation';

function formatMemoryDate(raw: string | null): string {
  if (!raw) return 'Undated';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toISOString().slice(0, 10);
}

export function MemoryRecallView({
  recallHistory,
  onRecordRecall,
  onClearRecallHistory,
  onPrepareFromMemory,
  onNavigateTab,
  onNotify,
}: MemoryRecallViewProps) {
  const [query, setQuery] = useState('');
  const [attendee, setAttendee] = useState('');
  const [topic, setTopic] = useState('');
  const [budget, setBudget] = useState<RecallBudget>('mid');
  const [category, setCategory] = useState<MemoryCategory>('all');

  const [memories, setMemories] = useState<RecalledMemory[]>([]);
  const [activeQueryLabel, setActiveQueryLabel] = useState('Memory Timeline');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listMemories(undefined, 50);
      setMemories(res.items);
      setActiveQueryLabel(`Memory Timeline · ${res.bank_id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Unable to load Hindsight memories.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  const executeRecall = async (params: {
    query: string;
    attendee: string;
    topic: string;
    budget: RecallBudget;
  }) => {
    if (!params.query.trim() && !params.attendee.trim() && !params.topic.trim()) {
      await loadRecent();
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await recallMemories({
        query: params.query.trim(),
        attendee: params.attendee.trim(),
        topic: params.topic.trim(),
        budget: params.budget,
      });
      setMemories(res.memories);
      setActiveQueryLabel(`Hindsight Recall · "${res.query}"`);
      onRecordRecall({
        query: params.query.trim(),
        attendee: params.attendee.trim(),
        topic: params.topic.trim(),
        count: res.count,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
        onNotify('Recall failed', err.message, 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to search Hindsight Cloud.';
        setError({ message: msg });
        onNotify('Recall failed', msg, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    await executeRecall({ query, attendee, topic, budget });
  };

  const filteredMemories = useMemo(() => {
    if (category === 'all') return memories;
    return memories.filter((m) => (m.type || 'experience').toLowerCase() === category);
  }, [memories, category]);

  const importantPeople = useMemo(() => {
    const counts = new Map<string, number>();
    for (const mem of memories) {
      for (const ent of mem.entities) {
        const clean = ent.trim();
        if (clean) {
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [memories]);

  const importantTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const mem of memories) {
      const metaTopic = mem.metadata?.topic?.trim();
      if (metaTopic && metaTopic.toLowerCase() !== 'general') {
        counts.set(metaTopic, (counts.get(metaTopic) || 0) + 1);
      }
      for (const tag of mem.tags || []) {
        if (tag.startsWith('topic:')) {
          const val = tag.slice(6).replace(/-/g, ' ');
          if (val) counts.set(val, (counts.get(val) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [memories]);

  return (
    <div className="max-w-7xl space-y-6">
      <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Memory Vault</h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Browse your Hindsight Cloud memory timeline, explore extracted people and topics,
            and search past meetings using semantic and graph recall.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRecent}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Timeline
        </button>
      </div>

      <form
        onSubmit={handleSearch}
        className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5">
            <label htmlFor="vault-query" className="block text-xs font-medium text-slate-300 mb-1.5">
              Search Query
            </label>
            <input
              id="vault-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What decisions were made about Q4 pricing or architecture?"
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="vault-attendee" className="block text-xs font-medium text-slate-300 mb-1.5">
              Person / Stakeholder
            </label>
            <input
              id="vault-attendee"
              type="text"
              value={attendee}
              onChange={(e) => setAttendee(e.target.value)}
              placeholder="Priya Nair"
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="vault-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
              Topic
            </label>
            <input
              id="vault-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Migration"
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090B10] border border-white/[0.06] rounded-lg">
            {(
              [
                { id: 'all', label: 'All Memories' },
                { id: 'experience', label: 'Experiences' },
                { id: 'world', label: 'Facts' },
                { id: 'observation', label: 'Observations' },
              ] as Array<{ id: MemoryCategory; label: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === cat.id
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090B10] border border-white/[0.06] rounded-lg">
            {(['low', 'mid', 'high'] as RecallBudget[]).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setBudget(level)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  budget === level
                    ? 'bg-indigo-500/20 text-indigo-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {level === 'mid' ? 'Balanced' : level === 'low' ? 'Fast' : 'Deep'}
              </button>
            ))}
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] p-4 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium text-rose-200">Memory recall failed</div>
              <p className="text-rose-300/80 mt-0.5">{error.message}</p>
            </div>
          </div>
          {error.code === 'MISSING_HINDSIGHT_API_KEY' && (
            <button
              type="button"
              onClick={() => onNavigateTab('setup')}
              className="px-3 py-1.5 text-xs font-medium text-rose-100 bg-rose-500/20 border border-rose-400/30 rounded-lg hover:bg-rose-500/30 whitespace-nowrap shrink-0"
            >
              Integrations
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-white truncate">{activeQueryLabel}</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {filteredMemories.length} entries
            </span>
          </div>

          {loading && (
            <div className="p-6 space-y-5">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="space-y-2 pb-5 border-b border-white/[0.06] last:border-b-0 animate-pulse"
                >
                  <div className="h-3 w-48 bg-white/[0.08] rounded" />
                  <div className="h-4 w-full bg-white/[0.05] rounded" />
                  <div className="h-4 w-3/4 bg-white/[0.04] rounded" />
                </div>
              ))}
            </div>
          )}

          {!loading && filteredMemories.length === 0 && !error && (
            <div className="p-12 text-center space-y-3">
              <div className="text-sm font-medium text-slate-200">
                No memories match this view
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Log meeting notes, decisions, and commitments to store searchable long-term
                memories in Hindsight Cloud.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('log')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Log Meeting Notes
              </button>
            </div>
          )}

          {!loading && filteredMemories.length > 0 && (
            <div className="divide-y divide-white/[0.06]">
              {filteredMemories.map((mem, idx) => {
                const dateLabel = formatMemoryDate(
                  mem.occurred_start || mem.mentioned_at || mem.metadata?.meeting_date || null
                );
                const suggestedTopic =
                  mem.metadata?.topic || topic || query || 'Follow-up Discussion';
                const suggestedAttendees =
                  mem.entities.length > 0 ? mem.entities : attendee ? [attendee] : [];

                return (
                  <article
                    key={mem.id || idx}
                    className="p-6 space-y-2.5 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono tabular-nums text-indigo-300 font-medium">
                          {dateLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{mem.type || 'experience'}</span>
                        {mem.metadata?.title && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-200 font-medium">
                              {mem.metadata.title}
                            </span>
                          </>
                        )}
                        {mem.entities.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-300">{mem.entities.join(', ')}</span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onPrepareFromMemory(suggestedTopic, suggestedAttendees)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0"
                      >
                        Prepare brief
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed max-w-[78ch]">
                      {mem.text}
                    </p>

                    {mem.context && (
                      <div className="text-xs text-slate-500">{mem.context}</div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 space-y-6">
          <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Users className="w-4 h-4 text-indigo-400" />
                <span>Important People & Entities</span>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {importantPeople.length}
              </span>
            </div>

            {importantPeople.length === 0 ? (
              <p className="text-xs text-slate-400 leading-relaxed">
                Stakeholders and entities automatically appear here as memories are retrieved.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {importantPeople.map(([person, count]) => (
                  <button
                    key={person}
                    type="button"
                    onClick={() => {
                      setAttendee(person);
                      executeRecall({ query, attendee: person, topic, budget });
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.04] hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-400/30 rounded-lg transition-colors"
                  >
                    <span>{person}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400">
                      {count}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {importantTopics.length > 0 && (
              <div className="pt-4 border-t border-white/[0.06] space-y-3">
                <div className="text-xs font-medium text-slate-400">Active Topics</div>
                <div className="flex flex-wrap gap-1.5">
                  {importantTopics.map(([topicName, count]) => (
                    <button
                      key={topicName}
                      type="button"
                      onClick={() => {
                        setTopic(topicName);
                        executeRecall({ query, attendee, topic: topicName, budget });
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-slate-300 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] rounded-md transition-colors"
                    >
                      <span>{topicName}</span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500">
                        {count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="w-4 h-4 text-violet-400" />
                <span>Recall History</span>
              </div>
              {recallHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearRecallHistory}
                  className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {recallHistory.length === 0 ? (
              <div className="p-5 text-xs text-slate-400 leading-relaxed">
                Your recent Hindsight recall searches will be saved here for quick re-runs.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recallHistory.slice(0, 8).map((item) => {
                  const summary =
                    [item.query, item.attendee, item.topic].filter(Boolean).join(' · ') ||
                    'Search';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setQuery(item.query);
                        setAttendee(item.attendee);
                        setTopic(item.topic);
                        executeRecall({
                          query: item.query,
                          attendee: item.attendee,
                          topic: item.topic,
                          budget,
                        });
                      }}
                      className="w-full px-5 py-3 text-left hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-200 truncate">
                          {summary}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{item.count} matches</span>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

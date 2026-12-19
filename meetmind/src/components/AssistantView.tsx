import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bot,
  ChevronDown,
  ChevronUp,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { ApiError, askMemoryAssistant } from '../lib/api';
import type {
  AssistantTurn,
  RecallBudget,
  RecalledMemory,
  ToastVariant,
  WorkspaceTab,
} from '../types/meeting';

interface AssistantViewProps {
  knownMemories: RecalledMemory[];
  onNavigateTab: (tab: WorkspaceTab) => void;
  onNotify: (title: string, description?: string, variant?: ToastVariant) => void;
}

export function AssistantView({
  knownMemories,
  onNavigateTab,
  onNotify,
}: AssistantViewProps) {
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [input, setInput] = useState('');
  const [budget, setBudget] = useState<RecallBudget>('mid');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});

  const suggestedPrompts = (() => {
    const firstEntity = knownMemories.find((m) => m.entities.length > 0)?.entities[0];
    const list = [
      'Summarize all open commitments and pending action items from recent meetings.',
      'What key architectural or product decisions were agreed upon recently?',
      firstEntity
        ? `What is our full meeting history and pending follow-ups with ${firstEntity}?`
        : 'Which stakeholders have pending deliverables across our logged meetings?',
    ];
    return list;
  })();

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;

    setError(null);
    const userTurn: AssistantTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    setSending(true);

    try {
      const historyPayload = turns.slice(-10).map((t) => ({
        role: t.role,
        content: t.content,
      }));
      const res = await askMemoryAssistant({
        message: trimmed,
        history: historyPayload,
        budget,
      });

      const assistantTurn: AssistantTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        timestamp: new Date().toISOString(),
        recalled_memories: res.recalled_memories,
        model_used: res.model_used,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
        onNotify('Assistant error', err.message, 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to reach AI Assistant.';
        setError({ message: msg });
        onNotify('Assistant error', msg, 'error');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const toggleSource = (id: string) => {
    setExpandedSources((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            AI Memory Assistant
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Ask natural-language questions about past meetings, stakeholder commitments, and
            decisions. Every answer retrieves context via Hindsight Cloud and synthesizes via Groq.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#11141D] border border-white/[0.08] rounded-lg">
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

          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] p-4 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium text-rose-200">Assistant unavailable</div>
              <p className="text-rose-300/80 mt-0.5">{error.message}</p>
            </div>
          </div>
          {(error.code === 'MISSING_HINDSIGHT_API_KEY' ||
            error.code === 'MISSING_GROQ_API_KEY') && (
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

      <div className="rounded-2xl border border-white/[0.08] bg-[#11141D] flex flex-col min-h-[540px]">
        <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[62vh]">
          {turns.length === 0 ? (
            <div className="py-10 space-y-6 max-w-2xl mx-auto text-center">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
                <Bot className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-white">
                  Ask anything about your meeting history
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  MeetMind queries your Hindsight Cloud bank in real time and cites only grounded
                  records from past meetings.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 text-left pt-2">
                {suggestedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="px-4 py-3 rounded-xl border border-white/[0.08] bg-[#161A26] hover:bg-white/[0.06] hover:border-indigo-400/30 text-sm text-slate-200 transition-colors flex items-center justify-between gap-3"
                  >
                    <span>{prompt}</span>
                    <Send className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => {
              const isUser = turn.role === 'user';
              const sources = turn.recalled_memories || [];
              const expanded = Boolean(expandedSources[turn.id]);

              return (
                <div key={turn.id} className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isUser
                          ? 'bg-white/[0.08] text-slate-200 border border-white/10'
                          : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/25'
                      }`}
                    >
                      {isUser ? <User className="w-3.5 h-3.5" /> : <Bot className="w-3.5 h-3.5" />}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-300">
                          {isUser ? 'You' : 'MeetMind Assistant'}
                        </span>
                        {turn.model_used && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{turn.model_used}</span>
                          </>
                        )}
                      </div>

                      <div className="text-sm text-slate-200 whitespace-pre-line leading-relaxed max-w-[76ch]">
                        {turn.content}
                      </div>

                      {!isUser && sources.length > 0 && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => toggleSource(turn.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                          >
                            <span className="tabular-nums">
                              {sources.length} Hindsight memories referenced
                            </span>
                            {expanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {expanded && (
                            <div className="mt-2.5 rounded-xl border border-white/[0.08] bg-[#0D1017] divide-y divide-white/[0.06]">
                              {sources.map((mem, idx) => (
                                <div key={mem.id || idx} className="p-3.5 space-y-1">
                                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                                    {mem.occurred_start || mem.mentioned_at || 'Undated'}
                                    {mem.entities.length > 0 ? ` · ${mem.entities.join(', ')}` : ''}
                                  </div>
                                  <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                                    {mem.text}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start gap-3.5">
              <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-400/25 flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 space-y-2 pt-1 animate-pulse">
                <div className="h-3 w-36 bg-white/[0.08] rounded" />
                <div className="h-4 w-5/6 bg-white/[0.05] rounded" />
                <div className="h-4 w-2/3 bg-white/[0.04] rounded" />
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-white/[0.08] bg-[#0D1017] rounded-b-2xl"
        >
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about past decisions, stakeholder commitments, or upcoming context..."
              disabled={sending}
              className="flex-1 px-4 py-2.5 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

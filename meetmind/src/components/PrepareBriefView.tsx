import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Database,
  Download,
  FilePlus2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ApiError, generateMeetingBrief, recallMemories } from '../lib/api';
import type {
  BriefResponse,
  RecallBudget,
  RecalledMemory,
  ToastVariant,
  WorkspaceTab,
} from '../types/meeting';

interface PrepareBriefViewProps {
  initialTitle?: string;
  initialTopic?: string;
  initialAttendees?: string[];
  initialAgenda?: string;
  initialBrief?: BriefResponse | null;
  knownMemories: RecalledMemory[];
  onBriefGenerated: (brief: BriefResponse) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onNotify: (title: string, description?: string, variant?: ToastVariant) => void;
}

export function PrepareBriefView({
  initialTitle = '',
  initialTopic = '',
  initialAttendees = [],
  initialAgenda = '',
  initialBrief = null,
  knownMemories,
  onBriefGenerated,
  onNavigateTab,
  onNotify,
}: PrepareBriefViewProps) {
  const [meetingTitle, setMeetingTitle] = useState(initialTitle);
  const [topic, setTopic] = useState(initialTopic);
  const [attendeeInput, setAttendeeInput] = useState('');
  const [attendees, setAttendees] = useState<string[]>(initialAttendees);
  const [agenda, setAgenda] = useState(initialAgenda);
  const [extraContext, setExtraContext] = useState('');
  const [budget, setBudget] = useState<RecallBudget>('mid');

  const [generating, setGenerating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewMemories, setPreviewMemories] = useState<RecalledMemory[] | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [result, setResult] = useState<BriefResponse | null>(initialBrief);
  const [showMemories, setShowMemories] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialTitle) setMeetingTitle(initialTitle);
  }, [initialTitle]);

  useEffect(() => {
    if (initialTopic) setTopic(initialTopic);
  }, [initialTopic]);

  useEffect(() => {
    if (initialAttendees.length > 0) setAttendees(initialAttendees);
  }, [initialAttendees]);

  useEffect(() => {
    if (initialAgenda) setAgenda(initialAgenda);
  }, [initialAgenda]);

  useEffect(() => {
    if (initialBrief) {
      setResult(initialBrief);
      setMeetingTitle(initialBrief.meeting_title);
      setTopic(initialBrief.topic);
      setAttendees(initialBrief.attendees);
      setShowMemories(false);
    }
  }, [initialBrief]);

  const suggestedParticipants = useMemo(() => {
    const existingLower = new Set(attendees.map((a) => a.toLowerCase()));
    const pool = new Set<string>();
    for (const mem of knownMemories) {
      for (const ent of mem.entities) {
        const clean = ent.trim();
        if (clean && !existingLower.has(clean.toLowerCase())) {
          pool.add(clean);
        }
      }
    }
    return Array.from(pool).slice(0, 6);
  }, [knownMemories, attendees]);

  const addAttendee = (value?: string) => {
    const source = value ?? attendeeInput;
    const parts = source
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setAttendees((prev) => {
      const existing = new Set(prev.map((a) => a.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        if (!existing.has(p.toLowerCase())) {
          next.push(p);
          existing.add(p.toLowerCase());
        }
      }
      return next;
    });
    if (!value) setAttendeeInput('');
  };

  const handleAttendeeKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addAttendee();
    }
  };

  const removeAttendee = (name: string) => {
    setAttendees((prev) => prev.filter((item) => item !== name));
  };

  const handlePreviewMemories = async () => {
    const querySeed = [topic.trim(), meetingTitle.trim(), attendees.join(', ')]
      .filter(Boolean)
      .join(' ');
    if (!querySeed) {
      onNotify(
        'Enter a topic or participant',
        'Add a meeting title, topic, or participant to retrieve memories.',
        'info'
      );
      return;
    }

    setPreviewing(true);
    setError(null);
    try {
      const res = await recallMemories({
        query: querySeed,
        attendee: attendees[0] || undefined,
        topic: topic.trim() || undefined,
        budget,
      });
      setPreviewMemories(res.memories);
      onNotify(
        `Retrieved ${res.count} memories`,
        'Hindsight Cloud context ready for brief synthesis.',
        'info'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
        onNotify('Memory preview failed', err.message, 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to recall memories.';
        setError({ message: msg });
        onNotify('Memory preview failed', msg, 'error');
      }
    } finally {
      setPreviewing(false);
    }
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const pendingAttendee = attendeeInput.trim();
    const effectiveAttendees = pendingAttendee
      ? Array.from(new Set([...attendees, pendingAttendee]))
      : attendees;

    setGenerating(true);
    try {
      const response = await generateMeetingBrief({
        meeting_title: meetingTitle.trim(),
        topic: topic.trim(),
        attendees: effectiveAttendees,
        agenda: agenda.trim(),
        context: extraContext.trim() || undefined,
        budget,
      });
      setResult(response);
      setPreviewMemories(null);
      setShowMemories(false);
      onBriefGenerated(response);
      onNotify(
        'Preparation brief ready',
        `Synthesized from ${response.memories_recalled_count} Hindsight memories.`,
        'success'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
        onNotify('Brief generation failed', err.message, 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to generate meeting brief.';
        setError({ message: msg });
        onNotify('Brief generation failed', msg, 'error');
      }
    } finally {
      setGenerating(false);
    }
  };

  const buildMarkdown = (res: BriefResponse): string => {
    const { brief } = res;
    return [
      `# Meeting Brief: ${res.meeting_title}`,
      `Topic: ${res.topic}`,
      `Attendees: ${res.attendees.join(', ') || 'Not specified'}`,
      `Model: ${res.model_used} | Recalled Memories: ${res.memories_recalled_count}`,
      '',
      '## Executive Summary',
      brief.executive_summary,
      '',
      '## Previous Decisions',
      ...(brief.previous_decisions.length
        ? brief.previous_decisions.map(
            (d) => `- ${d.decision} (${d.date}${d.source_context ? ` — ${d.source_context}` : ''})`
          )
        : ['- None recorded in recalled memory']),
      '',
      '## Pending Tasks & Commitments',
      ...(brief.pending_tasks.length
        ? brief.pending_tasks.map(
            (t) => `- [${t.status}] ${t.owner}: ${t.task} (${t.due_or_context})`
          )
        : ['- No pending tasks found']),
      '',
      '## Suggested Questions',
      ...(brief.suggested_questions.length
        ? brief.suggested_questions.map(
            (q, i) => `${i + 1}. ${q.question} — ${q.rationale}`
          )
        : ['- None']),
      '',
      '## Discussion Points & Recommendations',
      ...(brief.talking_points.length
        ? brief.talking_points.map((p) => `- ${p}`)
        : ['- None']),
    ].join('\n');
  };

  const handleCopyMarkdown = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(buildMarkdown(result));
      setCopied(true);
      onNotify('Copied brief to clipboard', 'Formatted as Markdown.', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard unavailable', 'Unable to copy brief automatically.', 'error');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!result) return;
    const blob = new Blob([buildMarkdown(result)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = result.meeting_title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `${slug || 'meeting-brief'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderTaskStatus = (status: string) => {
    const normalized = status.toLowerCase();
    if (normalized === 'completed' || normalized === 'done') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Completed
        </span>
      );
    }
    if (normalized === 'at_risk' || normalized === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5" />
          At Risk
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" />
        Pending
      </span>
    );
  };

  return (
    <div className="max-w-7xl space-y-6">
      <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Meeting Preparation
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Retrieve long-term meeting memories from Hindsight Cloud and generate an actionable,
            Groq-synthesized brief with discussion points, open commitments, and questions.
          </p>
        </div>

        {result && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copied' : 'Copy Markdown'}
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export .md
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Meeting Setup</h2>
            <span className="text-xs text-slate-500">Hindsight + Groq</span>
          </div>

          <div>
            <label htmlFor="brief-title" className="block text-xs font-medium text-slate-300 mb-1.5">
              Meeting Title
            </label>
            <input
              id="brief-title"
              type="text"
              required
              minLength={2}
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Weekly Architecture Sync"
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="brief-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
              Primary Topic or Initiative
            </label>
            <input
              id="brief-topic"
              type="text"
              required
              minLength={2}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Cloud Migration"
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="brief-attendees" className="block text-xs font-medium text-slate-300 mb-1.5">
              Participants
            </label>
            <div className="flex gap-2">
              <input
                id="brief-attendees"
                type="text"
                value={attendeeInput}
                onChange={(e) => setAttendeeInput(e.target.value)}
                onKeyDown={handleAttendeeKeyDown}
                placeholder="Priya Nair, Marcus Chen"
                className="flex-1 px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => addAttendee()}
                className="px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl whitespace-nowrap shrink-0 transition-colors"
              >
                Add
              </button>
            </div>

            {attendees.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {attendees.map((person) => (
                  <span
                    key={person}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-indigo-100 bg-indigo-500/15 border border-indigo-400/25 rounded-lg"
                  >
                    <span>{person}</span>
                    <button
                      type="button"
                      onClick={() => removeAttendee(person)}
                      aria-label={`Remove ${person}`}
                      className="text-indigo-300 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {suggestedParticipants.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-500">From Hindsight memory:</div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedParticipants.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => addAttendee(name)}
                      className="px-2 py-1 text-[11px] text-slate-300 bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] rounded-md transition-colors"
                    >
                      + {name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="brief-agenda" className="block text-xs font-medium text-slate-300 mb-1.5">
              Meeting Objectives & Agenda
            </label>
            <textarea
              id="brief-agenda"
              rows={3}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Align on cutover milestones, review pending compliance sign-offs..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
            />
          </div>

          <div>
            <label htmlFor="brief-context" className="block text-xs font-medium text-slate-300 mb-1.5">
              Additional Context (optional)
            </label>
            <textarea
              id="brief-context"
              rows={2}
              value={extraContext}
              onChange={(e) => setExtraContext(e.target.value)}
              placeholder="Budget constraint changed, escalation requested by client..."
              className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-300 mb-1.5">Memory Recall Depth</div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#090B10] border border-white/[0.06] rounded-xl">
              {(['low', 'mid', 'high'] as RecallBudget[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setBudget(level)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    budget === level
                      ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/25'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {level === 'mid' ? 'Balanced' : level === 'low' ? 'Fast' : 'Deep'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-lg shadow-indigo-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Recalling & Synthesizing...' : 'Generate Preparation Brief'}
            </button>

            <button
              type="button"
              onClick={handlePreviewMemories}
              disabled={previewing || generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-300 bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-indigo-400" />
              {previewing ? 'Retrieving Memories...' : 'Retrieve Previous Memories'}
            </button>
          </div>
        </form>

        <div className="lg:col-span-8 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.08] p-5 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
                <div className="text-sm">
                  <div className="font-medium text-rose-200">Brief generation paused</div>
                  <p className="text-rose-300/80 mt-1">{error.message}</p>
                </div>
              </div>
              {(error.code === 'MISSING_HINDSIGHT_API_KEY' ||
                error.code === 'MISSING_GROQ_API_KEY') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('setup')}
                  className="px-3 py-1.5 text-xs font-medium text-rose-100 bg-rose-500/20 border border-rose-400/30 rounded-lg hover:bg-rose-500/30 whitespace-nowrap shrink-0"
                >
                  Open Integrations
                </button>
              )}
            </div>
          )}

          {previewMemories && (
            <div className="rounded-2xl border border-indigo-400/25 bg-[#11141D] overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Database className="w-4 h-4 text-indigo-400" />
                  <span className="tabular-nums">
                    Retrieved Hindsight Memories ({previewMemories.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMemories(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Dismiss
                </button>
              </div>
              {previewMemories.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">
                  No matching memories found in Hindsight Cloud for these keywords yet.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
                  {previewMemories.map((mem, idx) => (
                    <div key={mem.id || idx} className="p-4 space-y-1">
                      <div className="text-[11px] font-mono tabular-nums text-indigo-300">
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

          {generating && (
            <div className="space-y-4">
              {[1, 2, 3].map((block) => (
                <div
                  key={block}
                  className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-3 animate-pulse"
                >
                  <div className="h-4 w-44 bg-white/[0.08] rounded" />
                  <div className="h-3.5 w-full bg-white/[0.05] rounded" />
                  <div className="h-3.5 w-5/6 bg-white/[0.04] rounded" />
                </div>
              ))}
            </div>
          )}

          {!generating && !result && !error && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-12 text-center space-y-4">
              <div className="mx-auto w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-semibold text-white">
                  Ready to prepare your next meeting
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Fill in the meeting title, topic, and participants on the left. MeetMind AI
                  recalls historical decisions and open commitments from Hindsight Cloud, then
                  synthesizes a structured executive brief.
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigateTab('log')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 rounded-xl transition-colors"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-indigo-400" />
                  Log a meeting first
                </button>
              </div>
            </div>
          )}

          {!generating && result && (
            <div className="space-y-5">
              <section className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-3">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 right-0 h-44 w-64 rounded-full bg-indigo-500/10 blur-3xl"
                />
                <div className="relative flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <span className="text-indigo-300">
                    {result.memories_recalled_count} memories recalled
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{result.model_used}</span>
                  <span aria-hidden="true">·</span>
                  <span>{result.bank_id}</span>
                </div>
                <h2 className="relative text-xl font-semibold text-white">
                  {result.meeting_title}
                </h2>
                <p className="relative text-sm text-slate-300 leading-relaxed max-w-[74ch]">
                  {result.brief.executive_summary}
                </p>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">Previous Decisions</h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {result.brief.previous_decisions.length}
                    </span>
                  </div>
                  {result.brief.previous_decisions.length === 0 ? (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      No prior decisions surfaced in recalled memory for this topic or attendees.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/[0.06]">
                      {result.brief.previous_decisions.map((item, idx) => (
                        <li key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                          <div className="text-sm font-medium text-slate-100">
                            {item.decision}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className="font-mono tabular-nums text-indigo-300">
                              {item.date || 'Prior meeting'}
                            </span>
                            {item.source_context && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.source_context}</span>
                              </>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white">
                      Discussion Points & Recommendations
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {result.brief.talking_points.length}
                    </span>
                  </div>
                  {result.brief.talking_points.length === 0 ? (
                    <p className="text-xs text-slate-400">No talking points returned.</p>
                  ) : (
                    <ul className="space-y-2.5 text-sm text-slate-300">
                      {result.brief.talking_points.map((point, idx) => (
                        <li key={idx} className="flex gap-2.5 leading-relaxed">
                          <span className="font-mono text-xs text-indigo-400 pt-0.5 tabular-nums shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Pending Tasks & Commitments
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {result.brief.pending_tasks.length} tracked
                  </span>
                </div>
                {result.brief.pending_tasks.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No open tasks or commitments found in recalled meetings.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-xs font-medium text-slate-400">
                          <th className="py-2.5 pr-4">Owner</th>
                          <th className="py-2.5 pr-4">Commitment</th>
                          <th className="py-2.5 pr-4">Context / Due</th>
                          <th className="py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-sm">
                        {result.brief.pending_tasks.map((task, idx) => (
                          <tr key={idx} className="hover:bg-white/[0.02]">
                            <td className="py-3 pr-4 font-medium text-white whitespace-nowrap">
                              {task.owner}
                            </td>
                            <td className="py-3 pr-4 text-slate-300">{task.task}</td>
                            <td className="py-3 pr-4 text-xs text-slate-400 font-mono tabular-nums">
                              {task.due_or_context || '—'}
                            </td>
                            <td className="py-3 text-right">{renderTaskStatus(task.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Potential Questions</h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {result.brief.suggested_questions.length}
                  </span>
                </div>
                {result.brief.suggested_questions.length === 0 ? (
                  <p className="text-xs text-slate-400">No suggested questions generated.</p>
                ) : (
                  <ol className="divide-y divide-white/[0.06]">
                    {result.brief.suggested_questions.map((q, idx) => (
                      <li key={idx} className="py-3.5 first:pt-0 last:pb-0 flex gap-3.5">
                        <span className="font-mono text-xs font-medium text-indigo-400 tabular-nums pt-0.5 shrink-0">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <div className="space-y-1">
                          <div className="text-sm font-medium text-white">{q.question}</div>
                          <div className="text-xs text-slate-400 leading-relaxed">
                            {q.rationale}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              {result.brief.attendee_insights.length > 0 && (
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
                  <h3 className="text-sm font-semibold text-white">Participant Context</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {result.brief.attendee_insights.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/[0.06] bg-[#0D1017] p-4 space-y-1"
                      >
                        <div className="text-sm font-medium text-white">{item.attendee}</div>
                        <p className="text-xs text-slate-400 leading-relaxed">{item.context}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6">
                <button
                  type="button"
                  onClick={() => setShowMemories((prev) => !prev)}
                  className="w-full flex items-center justify-between text-left text-xs font-medium text-slate-300 hover:text-white"
                >
                  <span className="tabular-nums">
                    Hindsight Cloud Sources ({result.recalled_memories.length} memories retrieved)
                  </span>
                  {showMemories ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>

                {showMemories && (
                  <div className="mt-4 divide-y divide-white/[0.06] border-t border-white/[0.06]">
                    {result.recalled_memories.length === 0 ? (
                      <p className="py-3 text-xs text-slate-400">
                        No memories matched this query in Hindsight Cloud yet.
                      </p>
                    ) : (
                      result.recalled_memories.map((mem, idx) => (
                        <div key={mem.id || idx} className="py-3.5 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                            <span className="text-indigo-300">{mem.type || 'memory'}</span>
                            <span aria-hidden="true">·</span>
                            <span>{mem.occurred_start || mem.mentioned_at || 'Undated'}</span>
                            {mem.entities.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-sans text-slate-300">
                                  {mem.entities.join(', ')}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                            {mem.text}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

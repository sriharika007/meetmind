import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, retainMeetingMemory } from '../lib/api';
import type {
  CommitmentInput,
  CreateMeetingResponse,
  ToastVariant,
  WorkspaceTab,
} from '../types/meeting';

interface LogMeetingViewProps {
  onMeetingSaved: (
    response: CreateMeetingResponse,
    attendees: string[],
    topic: string
  ) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onNotify: (title: string, description?: string, variant?: ToastVariant) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function LogMeetingView({
  onMeetingSaved,
  onNavigateTab,
  onNotify,
}: LogMeetingViewProps) {
  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(getTodayDateString());
  const [topic, setTopic] = useState('');
  const [attendeeInput, setAttendeeInput] = useState('');
  const [attendees, setAttendees] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [decisionInput, setDecisionInput] = useState('');
  const [decisions, setDecisions] = useState<string[]>([]);

  const [commitments, setCommitments] = useState<CommitmentInput[]>([
    { owner: '', task: '', due_date: '', status: 'pending' },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [savedResult, setSavedResult] = useState<CreateMeetingResponse | null>(null);

  const addAttendee = () => {
    const parts = attendeeInput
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
    setAttendeeInput('');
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

  const addDecision = () => {
    const trimmed = decisionInput.trim();
    if (!trimmed) return;
    setDecisions((prev) => [...prev, trimmed]);
    setDecisionInput('');
  };

  const handleDecisionKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDecision();
    }
  };

  const removeDecision = (index: number) => {
    setDecisions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateCommitment = (
    index: number,
    field: keyof CommitmentInput,
    value: string
  ) => {
    setCommitments((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const addCommitmentRow = () => {
    setCommitments((prev) => [
      ...prev,
      { owner: '', task: '', due_date: '', status: 'pending' },
    ]);
  };

  const removeCommitmentRow = (index: number) => {
    setCommitments((prev) =>
      prev.length <= 1
        ? [{ owner: '', task: '', due_date: '', status: 'pending' }]
        : prev.filter((_, idx) => idx !== index)
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedResult(null);

    const pendingAttendee = attendeeInput.trim();
    const effectiveAttendees = pendingAttendee
      ? Array.from(new Set([...attendees, pendingAttendee]))
      : attendees;

    if (effectiveAttendees.length === 0) {
      setError({ message: 'Please add at least one attendee before saving.' });
      return;
    }

    const pendingDecision = decisionInput.trim();
    const effectiveDecisions = pendingDecision
      ? [...decisions, pendingDecision]
      : decisions;

    const validCommitments = commitments
      .map((c) => ({
        owner: c.owner.trim(),
        task: c.task.trim(),
        due_date: c.due_date.trim(),
        status: c.status,
      }))
      .filter((c) => c.owner && c.task);

    setSubmitting(true);
    try {
      const response = await retainMeetingMemory({
        title: title.trim(),
        meeting_date: meetingDate
          ? new Date(`${meetingDate}T12:00:00Z`).toISOString()
          : new Date().toISOString(),
        topic: topic.trim(),
        attendees: effectiveAttendees,
        notes: notes.trim(),
        decisions: effectiveDecisions,
        commitments: validCommitments,
      });

      setSavedResult(response);
      onMeetingSaved(response, effectiveAttendees, topic.trim());
      onNotify(
        'Meeting saved to Hindsight Cloud',
        `"${response.title}" retained (${response.items_count} memory items).`,
        'success'
      );

      setTitle('');
      setTopic('');
      setAttendees([]);
      setAttendeeInput('');
      setNotes('');
      setDecisions([]);
      setDecisionInput('');
      setCommitments([{ owner: '', task: '', due_date: '', status: 'pending' }]);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.errorCode });
        onNotify('Failed to save meeting', err.message, 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to save meeting memory.';
        setError({ message: msg });
        onNotify('Failed to save meeting', msg, 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="pb-6 border-b border-white/[0.08]">
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Log Meeting to Memory
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">
          Capture meeting notes, attendees, key decisions, and owner commitments. MeetMind AI
          retains every record in Hindsight Cloud for future recall and preparation briefs.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] p-4 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium text-rose-200">Unable to retain meeting memory</div>
              <p className="text-rose-300/80 mt-0.5">{error.message}</p>
            </div>
          </div>
          {error.code === 'MISSING_HINDSIGHT_API_KEY' && (
            <button
              type="button"
              onClick={() => onNavigateTab('setup')}
              className="px-3 py-1.5 text-xs font-medium text-rose-100 bg-rose-500/20 border border-rose-400/30 rounded-lg hover:bg-rose-500/30 whitespace-nowrap shrink-0"
            >
              View Integrations
            </button>
          )}
        </div>
      )}

      {savedResult && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div className="text-sm">
              <div className="font-medium text-emerald-100">
                Retained &ldquo;{savedResult.title}&rdquo; in Hindsight Cloud
              </div>
              <div className="text-xs text-emerald-300/80 mt-1 font-mono tabular-nums">
                Bank: {savedResult.bank_id} · Items: {savedResult.items_count} · Document:{' '}
                {savedResult.document_id}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('brief')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-100 bg-emerald-500/20 border border-emerald-400/30 rounded-lg hover:bg-emerald-500/30 whitespace-nowrap shrink-0"
          >
            Prepare Brief
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white">Meeting Details</h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="meeting-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Meeting Title
              </label>
              <input
                id="meeting-title"
                type="text"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Q4 Infrastructure Roadmap Sync"
                className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="meeting-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                Meeting Date
              </label>
              <input
                id="meeting-date"
                type="date"
                required
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-[#161A26] border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="meeting-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
                Topic or Initiative
              </label>
              <input
                id="meeting-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Cloud Migration, Billing Revamp, Partner Deal"
                className="w-full px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="attendee-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                Attendees (press Enter or comma to add)
              </label>
              <div className="flex gap-2">
                <input
                  id="attendee-input"
                  type="text"
                  value={attendeeInput}
                  onChange={(e) => setAttendeeInput(e.target.value)}
                  onKeyDown={handleAttendeeKeyDown}
                  placeholder="Priya Nair, Marcus Chen"
                  className="flex-1 px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={addAttendee}
                  className="px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl whitespace-nowrap shrink-0 transition-colors"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {attendees.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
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

          <div>
            <label htmlFor="meeting-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
              Meeting Notes & Discussion Summary
            </label>
            <textarea
              id="meeting-notes"
              required
              rows={5}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize key points discussed, blockers raised, constraints, and stakeholder feedback..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Decisions Made</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {decisions.length} recorded
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={decisionInput}
              onChange={(e) => setDecisionInput(e.target.value)}
              onKeyDown={handleDecisionKeyDown}
              placeholder="e.g., Approved migrating analytics warehouse to regional cluster by Nov 15"
              className="flex-1 px-3.5 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={addDecision}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-xl whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Decision
            </button>
          </div>

          {decisions.length > 0 && (
            <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {decisions.map((item, idx) => (
                <li
                  key={`${item}-${idx}`}
                  className="py-2.5 flex items-start justify-between gap-4 text-sm text-slate-200"
                >
                  <div className="flex gap-3">
                    <span className="font-mono text-xs text-indigo-400 tabular-nums pt-0.5">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{item}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeDecision(idx)}
                    aria-label="Remove decision"
                    className="text-slate-500 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#11141D] p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-white">Commitments & Action Items</h2>
            <button
              type="button"
              onClick={addCommitmentRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 rounded-lg whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Commitment
            </button>
          </div>

          <div className="space-y-3">
            {commitments.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pb-3 border-b border-white/[0.06] last:border-b-0 last:pb-0"
              >
                <div className="md:col-span-3">
                  <input
                    type="text"
                    value={row.owner}
                    onChange={(e) => updateCommitment(idx, 'owner', e.target.value)}
                    placeholder="Owner (e.g. Marcus)"
                    className="w-full px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="md:col-span-5">
                  <input
                    type="text"
                    value={row.task}
                    onChange={(e) => updateCommitment(idx, 'task', e.target.value)}
                    placeholder="Action item or deliverable"
                    className="w-full px-3 py-2 text-sm bg-[#161A26] border border-white/10 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="md:col-span-2">
                  <input
                    type="date"
                    value={row.due_date}
                    onChange={(e) => updateCommitment(idx, 'due_date', e.target.value)}
                    aria-label="Due date"
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-[#161A26] border border-white/10 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-2">
                  <select
                    value={row.status}
                    onChange={(e) =>
                      updateCommitment(
                        idx,
                        'status',
                        e.target.value as 'pending' | 'completed'
                      )
                    }
                    aria-label="Commitment status"
                    className="w-full px-2.5 py-2 text-xs font-medium bg-[#161A26] border border-white/10 rounded-xl text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removeCommitmentRow(idx)}
                    aria-label="Remove commitment row"
                    className="p-2 text-slate-500 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors shadow-lg shadow-indigo-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {submitting ? 'Retaining in Hindsight...' : 'Save to Hindsight Memory'}
          </button>
        </div>
      </form>
    </div>
  );
}

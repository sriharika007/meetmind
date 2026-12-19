export type WorkspaceTab =
  | 'dashboard'
  | 'brief'
  | 'log'
  | 'recall'
  | 'assistant'
  | 'setup';

export type RecallBudget = 'low' | 'mid' | 'high';

export interface HealthStatus {
  status: string;
  service: string;
  hindsight_configured: boolean;
  groq_configured: boolean;
  hindsight_base_url: string;
  bank_id: string;
  groq_model: string;
}

export interface CommitmentInput {
  owner: string;
  task: string;
  due_date: string;
  status: 'pending' | 'completed';
}

export interface CreateMeetingPayload {
  title: string;
  meeting_date: string;
  topic: string;
  attendees: string[];
  notes: string;
  decisions: string[];
  commitments: CommitmentInput[];
  bank_id?: string;
}

export interface CreateMeetingResponse {
  success: boolean;
  bank_id: string;
  items_count: number;
  operation_id: string | null;
  document_id: string;
  title: string;
  meeting_date: string;
  message: string;
}

export interface RecalledMemory {
  id: string;
  text: string;
  type: string | null;
  context: string | null;
  occurred_start: string | null;
  mentioned_at: string | null;
  document_id: string | null;
  entities: string[];
  metadata: Record<string, string>;
  tags: string[];
  scores: Record<string, number> | null;
}

export interface RecallResponse {
  bank_id: string;
  query: string;
  count: number;
  memories: RecalledMemory[];
}

export interface ListMemoriesResponse {
  bank_id: string;
  total: number;
  items: RecalledMemory[];
}

export interface BriefRequestPayload {
  meeting_title: string;
  attendees: string[];
  topic: string;
  agenda: string;
  context?: string;
  budget: RecallBudget;
  bank_id?: string;
}

export interface AttendeeInsight {
  attendee: string;
  context: string;
}

export interface PreviousDecision {
  decision: string;
  date: string;
  source_context: string;
}

export interface PendingTask {
  task: string;
  owner: string;
  status: 'pending' | 'at_risk' | 'completed' | string;
  due_or_context: string;
}

export interface SuggestedQuestion {
  question: string;
  rationale: string;
}

export interface MeetingBriefData {
  executive_summary: string;
  attendee_insights: AttendeeInsight[];
  previous_decisions: PreviousDecision[];
  pending_tasks: PendingTask[];
  suggested_questions: SuggestedQuestion[];
  talking_points: string[];
}

export interface BriefResponse {
  meeting_title: string;
  topic: string;
  attendees: string[];
  model_used: string;
  bank_id: string;
  memories_recalled_count: number;
  brief: MeetingBriefData;
  recalled_memories: RecalledMemory[];
}

export interface SavedBriefRecord {
  id: string;
  created_at: string;
  data: BriefResponse;
}

export interface UpcomingMeeting {
  id: string;
  title: string;
  scheduled_at: string;
  topic: string;
  attendees: string[];
  agenda: string;
}

export interface RecallHistoryEntry {
  id: string;
  query: string;
  attendee: string;
  topic: string;
  count: number;
  timestamp: string;
}

export interface AssistantTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  recalled_memories?: RecalledMemory[];
  model_used?: string;
}

export interface AssistantResponse {
  answer: string;
  bank_id: string;
  model_used: string;
  memories_recalled_count: number;
  recalled_memories: RecalledMemory[];
}

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

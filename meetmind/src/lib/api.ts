import type {
  AssistantResponse,
  BriefRequestPayload,
  BriefResponse,
  CreateMeetingPayload,
  CreateMeetingResponse,
  HealthStatus,
  ListMemoriesResponse,
  RecallBudget,
  RecallResponse,
} from '../types/meeting';

export class ApiError extends Error {
  public readonly status: number;
  public readonly errorCode: string;

  constructor(message: string, status = 500, errorCode = 'UNKNOWN_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail = (parsed as { detail?: unknown } | null)?.detail;
    if (detail && typeof detail === 'object') {
      const d = detail as { message?: string; error_code?: string };
      throw new ApiError(
        d.message || `Request failed with status ${response.status}`,
        response.status,
        d.error_code || 'API_ERROR'
      );
    }
    if (typeof detail === 'string') {
      throw new ApiError(detail, response.status, 'API_ERROR');
    }
    throw new ApiError(
      `Request failed with status ${response.status}`,
      response.status,
      'API_ERROR'
    );
  }

  return parsed as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  return requestJson<HealthStatus>('/api/health');
}

export async function retainMeetingMemory(
  payload: CreateMeetingPayload
): Promise<CreateMeetingResponse> {
  return requestJson<CreateMeetingResponse>('/api/meetings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listMemories(
  query?: string,
  limit = 50
): Promise<ListMemoriesResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (query && query.trim()) {
    params.set('q', query.trim());
  }
  return requestJson<ListMemoriesResponse>(`/api/memories?${params.toString()}`);
}

export async function recallMemories(payload: {
  query: string;
  attendee?: string;
  topic?: string;
  budget?: RecallBudget;
}): Promise<RecallResponse> {
  return requestJson<RecallResponse>('/api/recall', {
    method: 'POST',
    body: JSON.stringify({
      query: payload.query,
      attendee: payload.attendee || null,
      topic: payload.topic || null,
      budget: payload.budget || 'mid',
    }),
  });
}

export async function generateMeetingBrief(
  payload: BriefRequestPayload
): Promise<BriefResponse> {
  return requestJson<BriefResponse>('/api/brief', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function askMemoryAssistant(payload: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  budget?: RecallBudget;
}): Promise<AssistantResponse> {
  return requestJson<AssistantResponse>('/api/assistant', {
    method: 'POST',
    body: JSON.stringify({
      message: payload.message,
      history: payload.history,
      budget: payload.budget || 'mid',
    }),
  });
}

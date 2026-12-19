import type {
  RecallHistoryEntry,
  SavedBriefRecord,
  UpcomingMeeting,
} from '../types/meeting';

const UPCOMING_KEY = 'meetmind_upcoming_meetings_v1';
const BRIEFS_KEY = 'meetmind_recent_briefs_v1';
const RECALL_HISTORY_KEY = 'meetmind_recall_history_v1';
const SIDEBAR_COLLAPSED_KEY = 'meetmind_sidebar_collapsed_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUpcomingMeetings(): UpcomingMeeting[] {
  return readJson<UpcomingMeeting[]>(UPCOMING_KEY, []);
}

export function saveUpcomingMeetings(items: UpcomingMeeting[]): void {
  writeJson(UPCOMING_KEY, items);
}

export function loadRecentBriefs(): SavedBriefRecord[] {
  return readJson<SavedBriefRecord[]>(BRIEFS_KEY, []);
}

export function saveRecentBriefs(items: SavedBriefRecord[]): void {
  writeJson(BRIEFS_KEY, items.slice(0, 15));
}

export function loadRecallHistory(): RecallHistoryEntry[] {
  return readJson<RecallHistoryEntry[]>(RECALL_HISTORY_KEY, []);
}

export function saveRecallHistory(items: RecallHistoryEntry[]): void {
  writeJson(RECALL_HISTORY_KEY, items.slice(0, 20));
}

export function loadSidebarCollapsed(): boolean {
  return readJson<boolean>(SIDEBAR_COLLAPSED_KEY, false);
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  writeJson(SIDEBAR_COLLAPSED_KEY, collapsed);
}

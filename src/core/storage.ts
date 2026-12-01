import type { SessionState } from './types';

export const STORAGE_KEY = 'usability-recorder:sessions';

export interface StoredSessions {
  version: 1;
  sessions: SessionState[];
}

export function loadSessions(storage: Storage = localStorage): SessionState[] {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as StoredSessions;
    if (parsed.version !== 1 || !Array.isArray(parsed.sessions)) {
      return [];
    }
    return parsed.sessions.filter(isSessionLike);
  } catch {
    return [];
  }
}

export function saveSessions(
  sessions: SessionState[],
  storage: Storage = localStorage,
): void {
  const payload: StoredSessions = { version: 1, sessions };
  storage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function exportSessionsToJson(sessions: SessionState[]): string {
  const payload: StoredSessions = { version: 1, sessions };
  return JSON.stringify(payload, null, 2);
}

export function importSessionsFromJson(text: string): SessionState[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('文件不是合法的 JSON');
  }
  const candidate = parsed as Partial<StoredSessions>;
  if (candidate.version !== 1 || !Array.isArray(candidate.sessions)) {
    throw new Error('缺少 version=1 或 sessions 数组，文件格式不受支持');
  }
  const valid = candidate.sessions.filter(isSessionLike);
  if (valid.length === 0) {
    throw new Error('文件中没有可导入的会话');
  }
  return valid;
}

function isSessionLike(value: unknown): value is SessionState {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.title === 'string' &&
    Array.isArray(record.participants) &&
    Array.isArray(record.events) &&
    typeof record.clock === 'object' &&
    record.clock !== null
  );
}

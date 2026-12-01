import { beforeEach, describe, expect, it } from 'vitest';
import { createSession } from '../src/core/recorder';
import {
  STORAGE_KEY,
  exportSessionsToJson,
  importSessionsFromJson,
  loadSessions,
  saveSessions,
} from '../src/core/storage';

describe('local storage', () => {
  beforeEach(() => localStorage.clear());

  it('round-trips sessions through localStorage', () => {
    const sessions = [createSession('A', 1_000), createSession('B', 2_000)];
    saveSessions(sessions);
    expect(localStorage.getItem(STORAGE_KEY)).toContain('"version":1');
    const loaded = loadSessions();
    expect(loaded.map((session) => session.title)).toEqual(['A', 'B']);
  });

  it('returns an empty list for corrupted data', () => {
    localStorage.setItem(STORAGE_KEY, '{not-json');
    expect(loadSessions()).toEqual([]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, sessions: [] }));
    expect(loadSessions()).toEqual([]);
  });

  it('exports and imports the same payload', () => {
    const sessions = [createSession('导出', 0)];
    const text = exportSessionsToJson(sessions);
    const imported = importSessionsFromJson(text);
    expect(imported).toEqual(sessions);
  });

  it('rejects unsupported import files with a readable error', () => {
    expect(() => importSessionsFromJson('{}')).toThrow(/格式不受支持/);
    expect(() => importSessionsFromJson('nope')).toThrow(/合法的 JSON/);
  });
});

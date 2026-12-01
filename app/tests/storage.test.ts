import { beforeEach, describe, expect, it } from 'vitest';
import {
  defaultUiState,
  loadMirrors,
  loadSessionDrafts,
  loadUiState,
  loadWorkspace,
  removeMirror,
  saveMirror,
  saveSessionDrafts,
  saveUiState,
  saveWorkspace
} from '../src/lib/storage';
import type { DraftMirror, NoteDraft } from '../src/lib/types';

function draft(noteId: string, dirty = true): NoteDraft {
  return {
    noteId,
    content: `草稿 ${noteId}`,
    tags: ['政策'],
    needsVerify: true,
    verifyComment: '待确认数字',
    base: { content: '', tags: [], needsVerify: false, verifyComment: '' },
    baseVersion: 1,
    baseFieldMeta: {
      content: { updatedAt: 1, updatedBy: 'tab_a' },
      tags: { updatedAt: 1, updatedBy: 'tab_a' },
      needsVerify: { updatedAt: 1, updatedBy: 'tab_a' },
      verifyComment: { updatedAt: 1, updatedBy: 'tab_a' }
    },
    updatedAt: Date.now(),
    dirty
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('ui state persistence', () => {
  it('round-trips filters, cursor and scroll positions', () => {
    const state = defaultUiState();
    state.filters = { query: '补贴', tags: ['经济'], onlyNeedsVerify: true };
    state.selectedInterviewId = 'int_1';
    state.cursors = { note_1: { start: 12, end: 18 } };
    state.scroll = { list: 240, editor: 66 };
    state.focusedNoteId = 'note_1';
    saveUiState(state);
    expect(loadUiState()).toEqual(state);
  });

  it('falls back to defaults on corrupt data', () => {
    window.sessionStorage.setItem('inw:ui', '{broken');
    expect(loadUiState()).toEqual(defaultUiState());
  });
});

describe('workspace persistence', () => {
  it('round-trips committed data', () => {
    const data = loadWorkspace();
    data.allTags = ['政策'];
    data.savedAt = 123;
    saveWorkspace(data);
    expect(loadWorkspace().allTags).toEqual(['政策']);
    expect(loadWorkspace().savedAt).toBe(123);
  });
});

describe('draft mirrors for crash recovery', () => {
  it('lists mirrors from other tabs and removes them', () => {
    const mirror: DraftMirror = {
      tabId: 'tab_dead',
      tabLabel: 'dead',
      heartbeat: Date.now() - 60_000,
      drafts: { note_1: draft('note_1') }
    };
    saveMirror(mirror);
    const mirrors = loadMirrors();
    expect(mirrors).toHaveLength(1);
    expect(mirrors[0].drafts.note_1.content).toBe('草稿 note_1');
    removeMirror('tab_dead');
    expect(loadMirrors()).toHaveLength(0);
  });

  it('round-trips per-tab session drafts', () => {
    saveSessionDrafts({ note_1: draft('note_1') });
    const restored = loadSessionDrafts();
    expect(restored.note_1.needsVerify).toBe(true);
    expect(restored.note_1.verifyComment).toBe('待确认数字');
  });
});

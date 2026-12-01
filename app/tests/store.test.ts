import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  addInterview,
  addNote,
  commitNote,
  conflicts,
  drafts,
  initStore,
  mergeAction,
  orphanDrafts,
  recoverOrphan,
  resolveFieldConflict,
  tabId,
  updateDraft,
  workspace
} from '../src/lib/store';
import { loadWorkspace, saveMirror, saveWorkspace } from '../src/lib/storage';
import type { DraftMirror } from '../src/lib/types';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  workspace.set(loadWorkspace());
  conflicts.set([]);
  drafts.set({});
  orphanDrafts.set([]);
});

function otherTabEditContent(noteId: string, content: string): void {
  const data = loadWorkspace();
  data.notes = data.notes.map((n) =>
    n.id === noteId
      ? {
          ...n,
          content,
          version: n.version + 1,
          fieldMeta: {
            ...n.fieldMeta,
            content: { updatedAt: Date.now() + 1, updatedBy: 'tab_other' }
          }
        }
      : n
  );
  saveWorkspace(data);
}

describe('cross-tab commit', () => {
  it('commits a draft and persists it to shared storage', () => {
    const interview = addInterview({
      title: '制造业调研',
      name: '张三',
      role: '厂长',
      organization: '某厂',
      date: '2026-12-02'
    });
    const note = addNote(interview.id);
    updateDraft(note.id, { content: '一季度产能利用率 70%' });
    commitNote(note.id);
    const persisted = loadWorkspace();
    expect(persisted.notes[0].content).toBe('一季度产能利用率 70%');
    expect(persisted.notes[0].revisions).toHaveLength(1);
    expect(get(drafts)[note.id].dirty).toBe(false);
  });

  it('raises a manual conflict when another tab edited the same field', () => {
    const interview = addInterview({
      title: 't',
      name: 'n',
      role: '',
      organization: '',
      date: '2026-12-02'
    });
    const note = addNote(interview.id);
    updateDraft(note.id, { content: '本标签页版本' });
    otherTabEditContent(note.id, '另一标签页版本');
    commitNote(note.id);
    const list = get(conflicts);
    expect(list).toHaveLength(1);
    expect(list[0].field).toBe('content');
    expect(loadWorkspace().notes[0].content).toBe('另一标签页版本');

    resolveFieldConflict(list[0].id, 'local');
    expect(get(conflicts)).toHaveLength(0);
    expect(loadWorkspace().notes[0].content).toBe('本标签页版本');
    expect(loadWorkspace().notes[0].revisions.length).toBeGreaterThan(0);
  });
});

describe('crash recovery', () => {
  it('surfaces stale mirrors and recovers their drafts', () => {
    const cleanup = initStore();
    const mirror: DraftMirror = {
      tabId: 'tab_crashed',
      tabLabel: 'dead',
      heartbeat: Date.now() - 60_000,
      drafts: {
        note_x: {
          noteId: 'note_x',
          content: '未提交内容',
          tags: ['民生'],
          needsVerify: false,
          verifyComment: '',
          base: { content: '', tags: [], needsVerify: false, verifyComment: '' },
          baseVersion: 1,
          baseFieldMeta: {
            content: { updatedAt: 1, updatedBy: 'tab_crashed' },
            tags: { updatedAt: 1, updatedBy: 'tab_crashed' },
            needsVerify: { updatedAt: 1, updatedBy: 'tab_crashed' },
            verifyComment: { updatedAt: 1, updatedBy: 'tab_crashed' }
          },
          updatedAt: Date.now() - 60_000,
          dirty: true
        }
      }
    };
    saveMirror(mirror);
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'inw:mirror:tab_crashed' })
    );
    const orphans = get(orphanDrafts);
    expect(orphans.map((m) => m.tabId)).toContain('tab_crashed');

    recoverOrphan(orphans.find((m) => m.tabId === 'tab_crashed')!);
    expect(get(drafts).note_x.content).toBe('未提交内容');
    expect(get(orphanDrafts)).toHaveLength(0);
    cleanup();
  });

  it('keeps this tab out of the orphan list', () => {
    const cleanup = initStore();
    saveMirror({
      tabId,
      tabLabel: 'self',
      heartbeat: Date.now() - 60_000,
      drafts: {}
    });
    window.dispatchEvent(new StorageEvent('storage', { key: `inw:mirror:${tabId}` }));
    expect(get(orphanDrafts)).toHaveLength(0);
    cleanup();
  });
});

describe('merge action', () => {
  it('merges interviews through the store and persists', () => {
    const a = addInterview({ title: 'A', name: '甲', role: '', organization: '', date: '2026-12-01' });
    const b = addInterview({ title: 'B', name: '乙', role: '', organization: '', date: '2026-12-02' });
    const noteA = addNote(a.id);
    const noteB = addNote(b.id);
    updateDraft(noteA.id, { tags: ['政策'] });
    commitNote(noteA.id);
    updateDraft(noteB.id, { tags: ['政策', '民生'] });
    commitNote(noteB.id);

    mergeAction(a.id, b.id);
    const persisted = loadWorkspace();
    expect(persisted.interviews.map((i) => i.id)).toEqual([a.id]);
    expect(persisted.notes).toHaveLength(2);
    expect(persisted.notes.every((n) => n.interviewId === a.id)).toBe(true);
    expect(persisted.allTags).toEqual(['政策', '民生']);
    expect(persisted.notes.flatMap((n) => n.revisions)).toHaveLength(2);
  });
});

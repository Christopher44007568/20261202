import { describe, expect, it } from 'vitest';
import { commitDraft, createDraft, createNote, resolveConflict } from '../src/lib/domain';
import type { Note, NoteDraft } from '../src/lib/types';

const TAB_A = 'tab_a';
const TAB_B = 'tab_b';

function committedWithContent(): Note {
  const note = createNote('int_1', TAB_A, 1000);
  note.content = '原始内容';
  note.tags = ['政策'];
  return note;
}

function draftFrom(note: Note, patch: Partial<NoteDraft>): NoteDraft {
  return { ...createDraft(note), ...patch, dirty: true };
}

describe('commitDraft', () => {
  it('applies changes and appends a revision', () => {
    const note = committedWithContent();
    const draft = draftFrom(note, { content: '新内容' });
    const result = commitDraft(note, draft, TAB_A, 2000);
    expect(result.conflicts).toHaveLength(0);
    expect(result.note.content).toBe('新内容');
    expect(result.note.version).toBe(note.version + 1);
    expect(result.revision).not.toBeNull();
    expect(result.note.revisions[0].changes).toEqual([
      { field: 'content', from: '原始内容', to: '新内容' }
    ]);
    expect(result.note.revisions[0].snapshot.content).toBe('新内容');
  });

  it('does not bump version when nothing changed', () => {
    const note = committedWithContent();
    const draft = createDraft(note);
    const result = commitDraft(note, draft, TAB_A, 2000);
    expect(result.note.version).toBe(note.version);
    expect(result.revision).toBeNull();
  });

  it('auto-merges fields touched by different tabs', () => {
    const note = committedWithContent();
    const draftB = draftFrom(note, { content: 'B 修改内容' });
    const afterB = commitDraft(note, draftB, TAB_B, 2000).note;

    const draftA = draftFrom(note, { tags: ['政策', '经济'] });
    const result = commitDraft(afterB, draftA, TAB_A, 3000);
    expect(result.conflicts).toHaveLength(0);
    expect(result.note.content).toBe('B 修改内容');
    expect(result.note.tags).toEqual(['政策', '经济']);
  });

  it('flags a manual conflict when both tabs edit the same field', () => {
    const note = committedWithContent();
    const draftB = draftFrom(note, { content: 'B 的版本' });
    const afterB = commitDraft(note, draftB, TAB_B, 2000).note;

    const draftA = draftFrom(note, { content: 'A 的版本' });
    const result = commitDraft(afterB, draftA, TAB_A, 3000);
    expect(result.conflicts).toHaveLength(1);
    const conflict = result.conflicts[0];
    expect(conflict.field).toBe('content');
    expect(conflict.localValue).toBe('A 的版本');
    expect(conflict.remoteValue).toBe('B 的版本');
    expect(result.note.content).toBe('B 的版本');
    expect(result.note.version).toBe(afterB.version);
  });

  it('does not conflict when values converge', () => {
    const note = committedWithContent();
    const draftB = draftFrom(note, { content: '相同结论' });
    const afterB = commitDraft(note, draftB, TAB_B, 2000).note;
    const draftA = draftFrom(note, { content: '相同结论' });
    const result = commitDraft(afterB, draftA, TAB_A, 3000);
    expect(result.conflicts).toHaveLength(0);
  });
});

describe('resolveConflict', () => {
  it('keeps committed value when choosing remote', () => {
    const note = committedWithContent();
    const conflict = {
      id: 'c1',
      noteId: note.id,
      field: 'content' as const,
      localValue: '本地',
      remoteValue: '远端',
      localBy: TAB_A,
      remoteBy: TAB_B,
      at: 5000
    };
    const resolved = resolveConflict(note, conflict, 'remote', TAB_A, 6000);
    expect(resolved.content).toBe(note.content);
    expect(resolved.version).toBe(note.version);
  });

  it('applies local value with a revision when choosing local', () => {
    const note = committedWithContent();
    const conflict = {
      id: 'c1',
      noteId: note.id,
      field: 'content' as const,
      localValue: '本地',
      remoteValue: '远端',
      localBy: TAB_A,
      remoteBy: TAB_B,
      at: 5000
    };
    const resolved = resolveConflict(note, conflict, 'local', TAB_A, 6000);
    expect(resolved.content).toBe('本地');
    expect(resolved.version).toBe(note.version + 1);
    expect(resolved.revisions.at(-1)?.changes).toEqual([
      { field: 'content', from: note.content, to: '本地' }
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { locateQuote } from './anchors';
import {
  reattachNote,
  restoreVersion,
  updateParagraphField
} from './operations';
import { createSeedWorkspace } from './seed';

const NOW = '2026-12-02T02:00:00.000Z';

describe('locateQuote', () => {
  it('finds an exact quote near the previous anchor', () => {
    const text = 'alpha beta gamma beta';
    const match = locateQuote(text, 'beta', 15);

    expect(match).toMatchObject({
      start: 17,
      end: 21,
      strategy: 'exact',
      confidence: 1
    });
  });

  it('falls back to diacritic- and whitespace-normalized matching', () => {
    const text = 'مشروع  الاستدامة   الثقافية القادم';
    const match = locateQuote(text, 'الاستدامة الثقافية');

    expect(match?.strategy).toBe('normalized');
    expect(text.slice(match?.start, match?.end)).toContain('الاستدامة');
  });
});

describe('paragraph editing and note review', () => {
  it('marks every note in an edited paragraph for review', () => {
    const workspace = createSeedWorkspace();
    const updated = updateParagraphField(
      workspace,
      'p-01',
      'source',
      `${workspace.paragraphs[0].source} وأضيفت جملة توضيحية.`,
      NOW
    );

    const paragraphOneNotes = updated.notes.filter(
      (note) => note.paragraphId === 'p-01'
    );
    const unrelatedNote = updated.notes.find((note) => note.id === 'n-04');

    expect(paragraphOneNotes).toHaveLength(1);
    expect(paragraphOneNotes[0].status).toBe('review');
    expect(paragraphOneNotes[0].anchor.state).toBe('stale');
    expect(unrelatedNote?.status).toBe('current');
    expect(updated.revision).toBe(workspace.revision + 1);
  });

  it('keeps a missing anchor visible for review', () => {
    const workspace = createSeedWorkspace();
    const updated = updateParagraphField(
      workspace,
      'p-04',
      'target',
      '会议记录将发布在新的站点上。',
      NOW
    );
    const note = updated.notes.find((item) => item.id === 'n-04');

    expect(note?.status).toBe('review');
    expect(note?.anchor.state).toBe('missing');
    expect(note?.anchor.quote).toBe('社区参与门户');
  });
});

describe('version restoration', () => {
  it('re-matches note anchors against restored paragraph text', () => {
    const workspace = createSeedWorkspace();
    const moved = updateParagraphField(
      workspace,
      'p-03',
      'source',
      `تمهيد جديد. ${workspace.paragraphs[2].source}`,
      NOW
    );
    const beforeRestore = moved.notes.find((note) => note.id === 'n-03');
    expect(beforeRestore?.anchor.start).toBeGreaterThan(
      workspace.notes.find((note) => note.id === 'n-03')?.anchor.start ?? 0
    );

    const restored = restoreVersion(moved, 'v-03', NOW).workspace;
    const restoredParagraph = restored.paragraphs.find(
      (paragraph) => paragraph.id === 'p-03'
    );
    const restoredNote = restored.notes.find((note) => note.id === 'n-03');

    expect(restoredNote?.status).toBe('review');
    expect(restoredNote?.anchor.state).toBe('rematched');
    expect(restoredNote?.anchor.start).toBe(
      restoredParagraph?.source.indexOf('الاستدامة الثقافية')
    );
  });

  it('preserves notes during restore and reports unmatchable quotes', () => {
    const workspace = createSeedWorkspace();
    const result = restoreVersion(workspace, 'v-02', NOW);
    const note = result.workspace.notes.find((item) => item.id === 'n-08');

    expect(result.workspace.notes).toHaveLength(workspace.notes.length);
    expect(result.summary.rematched + result.summary.missing).toBe(
      workspace.notes.length
    );
    expect(note?.status).toBe('review');
    expect(note?.anchor.state).toBe('missing');
    expect(result.workspace.versions[0].label).toBe('恢复前自动备份');
  });

  it('can explicitly re-anchor a note whose old quote disappeared', () => {
    const workspace = createSeedWorkspace();
    const restored = restoreVersion(workspace, 'v-02', NOW).workspace;
    const reanchored = reattachNote(restored, 'n-08', NOW);
    const note = reanchored.notes.find((item) => item.id === 'n-08');
    const paragraph = reanchored.paragraphs.find((item) => item.id === 'p-02');

    expect(note?.status).toBe('current');
    expect(note?.anchor.state).toBe('matched');
    expect(note?.anchor.start).toBe(0);
    expect(note?.anchor.quote).toBe(paragraph?.target.slice(0, 32));
  });
});

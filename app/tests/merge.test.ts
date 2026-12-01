import { describe, expect, it } from 'vitest';
import { mergeInterviews } from '../src/lib/merge';
import type { Interview, Note, WorkspaceData } from '../src/lib/types';

function interview(id: string): Interview {
  return {
    id,
    title: `采访 ${id}`,
    interviewee: { name: id, role: '', organization: '' },
    date: '2026-12-02',
    createdAt: 1,
    updatedAt: 1,
    version: 1,
    mergedFrom: []
  };
}

function note(id: string, interviewId: string, tags: string[], revisions: number): Note {
  const revPrefix = `${id}_${interviewId}`;
  return {
    id,
    interviewId,
    content: `内容 ${id}`,
    tags,
    needsVerify: false,
    verifyComment: '',
    createdAt: Number(id.replace(/\D/g, '')) || 1,
    updatedAt: 1,
    version: revisions + 1,
    fieldMeta: {
      content: { updatedAt: 1, updatedBy: 'tab_a' },
      tags: { updatedAt: 1, updatedBy: 'tab_a' },
      needsVerify: { updatedAt: 1, updatedBy: 'tab_a' },
      verifyComment: { updatedAt: 1, updatedBy: 'tab_a' }
    },
    revisions: Array.from({ length: revisions }, (_, i) => ({
      id: `${revPrefix}_rev${i}`,
      at: i,
      by: 'tab_a',
      version: i + 2,
      changes: [],
      snapshot: { content: '', tags: [], needsVerify: false, verifyComment: '' }
    }))
  };
}

function workspace(): WorkspaceData {
  return {
    interviews: [interview('A'), interview('B'), interview('C')],
    notes: [
      note('n1', 'A', ['政策', '经济'], 2),
      note('n2', 'B', ['经济', '民生'], 3),
      note('n3', 'C', ['科技'], 1)
    ],
    allTags: ['政策', '经济', '科技'],
    savedAt: 0
  };
}

describe('mergeInterviews', () => {
  it('repoints source notes to the target interview', () => {
    const { data } = mergeInterviews(workspace(), 'A', 'B');
    expect(data.notes.find((n) => n.id === 'n2')?.interviewId).toBe('A');
    expect(data.notes.find((n) => n.id === 'n3')?.interviewId).toBe('C');
  });

  it('removes the source interview and records mergedFrom', () => {
    const { data, merged } = mergeInterviews(workspace(), 'A', 'B');
    expect(data.interviews.map((i) => i.id)).toEqual(['A', 'C']);
    expect(merged.mergedFrom).toContain('B');
  });

  it('unions the tag registry without duplicates', () => {
    const { data } = mergeInterviews(workspace(), 'A', 'B');
    expect(data.allTags).toEqual(['政策', '经济', '科技', '民生']);
  });

  it('never loses revisions when note ids collide', () => {
    const data = workspace();
    data.notes.push(note('n1', 'B', ['民生'], 5));
    const { data: merged } = mergeInterviews(data, 'A', 'B');
    const combined = merged.notes.filter((n) => n.id === 'n1');
    expect(combined).toHaveLength(1);
    expect(combined[0].revisions).toHaveLength(2 + 5);
    expect(combined[0].tags.sort()).toEqual(['政策', '民生', '经济'].sort());
  });

  it('rejects merging an interview into itself', () => {
    expect(() => mergeInterviews(workspace(), 'A', 'A')).toThrow();
  });
});

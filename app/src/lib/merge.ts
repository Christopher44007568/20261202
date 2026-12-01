import type { Interview, Note, Revision, WorkspaceData } from './types';

function dedupe<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function mergeRevisions(a: Revision[], b: Revision[]): Revision[] {
  const byId = new Map<string, Revision>();
  for (const rev of [...a, ...b]) byId.set(rev.id, rev);
  return [...byId.values()].sort((x, y) => x.at - y.at || x.id.localeCompare(y.id));
}

export interface MergeResult {
  data: WorkspaceData;
  merged: Interview;
}

/**
 * Merge interview `sourceId` into `targetId`.
 * - notes are re-pointed to the target; notes sharing an id have their
 *   revisions unioned (never dropped) and tags unioned (never duplicated)
 * - the global tag registry is unioned
 * - the source interview is removed and recorded in `mergedFrom`
 */
export function mergeInterviews(
  data: WorkspaceData,
  targetId: string,
  sourceId: string,
  now = Date.now()
): MergeResult {
  if (targetId === sourceId) throw new Error('cannot merge an interview into itself');
  const target = data.interviews.find((i) => i.id === targetId);
  const source = data.interviews.find((i) => i.id === sourceId);
  if (!target || !source) throw new Error('interview not found');

  const byId = new Map<string, Note>();
  for (const note of data.notes) {
    if (note.interviewId !== targetId && note.interviewId !== sourceId) continue;
    const repointed: Note = { ...note, interviewId: targetId };
    const existing = byId.get(note.id);
    if (!existing) {
      byId.set(note.id, repointed);
      continue;
    }
    byId.set(note.id, {
      ...(existing.updatedAt >= repointed.updatedAt ? existing : repointed),
      interviewId: targetId,
      tags: dedupe([...existing.tags, ...repointed.tags]),
      revisions: mergeRevisions(existing.revisions, repointed.revisions),
      version: Math.max(existing.version, repointed.version)
    });
  }

  const keptNotes = data.notes.filter(
    (n) => n.interviewId !== targetId && n.interviewId !== sourceId
  );
  const mergedNotes = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt);

  const noteTags = mergedNotes.flatMap((n) => n.tags);
  const merged: Interview = {
    ...target,
    updatedAt: now,
    version: target.version + 1,
    mergedFrom: dedupe([...target.mergedFrom, source.id, ...source.mergedFrom])
  };

  return {
    merged,
    data: {
      interviews: data.interviews
        .filter((i) => i.id !== sourceId)
        .map((i) => (i.id === targetId ? merged : i)),
      notes: [...keptNotes, ...mergedNotes],
      allTags: dedupe([...data.allTags, ...noteTags]),
      savedAt: now
    }
  };
}

export function collectTags(notes: Note[]): string[] {
  return dedupe(notes.flatMap((n) => n.tags)).sort((a, b) => a.localeCompare(b));
}

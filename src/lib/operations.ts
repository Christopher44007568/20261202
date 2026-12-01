import {
  getParagraphText,
  locateQuote,
  markParagraphNotesForReview,
  rematchNoteAnchor
} from './anchors';
import type {
  Note,
  NoteKind,
  Paragraph,
  TextField,
  Workspace,
  WorkspaceVersion
} from './types';

export interface RestoreSummary {
  versionLabel: string;
  rematched: number;
  missing: number;
  pendingReview: number;
  changedParagraphs: number;
}

export interface RestoreResult {
  workspace: Workspace;
  summary: RestoreSummary;
}

function cloneWorkspaceData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function updateParagraphField(
  workspace: Workspace,
  paragraphId: string,
  field: TextField,
  value: string,
  now: string
): Workspace {
  const existing = workspace.paragraphs.find(
    (paragraph) => paragraph.id === paragraphId
  );
  if (!existing || existing[field] === value) return workspace;

  const updatedParagraph: Paragraph = { ...existing, [field]: value };
  const anchorUpdates = markParagraphNotesForReview(
    workspace.notes,
    paragraphId,
    field,
    updatedParagraph,
    now
  );
  const updatesById = new Map(
    anchorUpdates.filter((update) => update.changed).map((update) => [
      update.note.id,
      update.note
    ])
  );

  return {
    ...workspace,
    paragraphs: workspace.paragraphs.map((paragraph) =>
      paragraph.id === paragraphId ? updatedParagraph : paragraph
    ),
    notes: workspace.notes.map((note) => updatesById.get(note.id) ?? note),
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

export function setActiveParagraph(
  workspace: Workspace,
  paragraphId: string,
  now: string
): Workspace {
  if (workspace.activeParagraphId === paragraphId) return workspace;
  return {
    ...workspace,
    activeParagraphId: paragraphId,
    lastSavedAt: now
  };
}

export function createManualVersion(
  workspace: Workspace,
  label: string,
  now: string
): { workspace: Workspace; version: WorkspaceVersion } {
  const version: WorkspaceVersion = {
    id: `v-manual-${now}`,
    label: label.trim() || `快照 · 第 ${workspace.revision} 修订`,
    description: '手动保存的正文快照，批注未复制进版本。',
    createdAt: now,
    source: 'manual',
    paragraphs: cloneWorkspaceData(workspace.paragraphs)
  };

  return {
    version,
    workspace: {
      ...workspace,
      versions: [version, ...workspace.versions],
      lastSavedAt: now
    }
  };
}

function paragraphsDiffer(first: Paragraph[], second: Paragraph[]): number {
  return first.filter((paragraph) => {
    const candidate = second.find((item) => item.id === paragraph.id);
    return (
      !candidate ||
      candidate.source !== paragraph.source ||
      candidate.target !== paragraph.target
    );
  }).length;
}

function findParagraphForNote(
  note: Note,
  paragraphs: Paragraph[]
): Paragraph | null {
  const direct = paragraphs.find(
    (paragraph) => paragraph.id === note.paragraphId
  );
  if (direct) return direct;

  if (!note.anchor.quote.trim()) return paragraphs[0] ?? null;

  const candidates = paragraphs
    .map((paragraph) => {
      const match = locateQuote(
        getParagraphText(paragraph, note.anchor.field),
        note.anchor.quote
      );
      return { paragraph, match };
    })
    .filter(
      (candidate): candidate is {
        paragraph: Paragraph;
        match: NonNullable<ReturnType<typeof locateQuote>>;
      } => Boolean(candidate.match)
    )
    .sort((a, b) => b.match.confidence - a.match.confidence);

  return candidates[0]?.paragraph ?? null;
}

function noteHasAnchor(note: Note, paragraphs: Paragraph[]): boolean {
  const paragraph = findParagraphForNote(note, paragraphs);
  if (!paragraph) return false;
  return Boolean(
    locateQuote(
      getParagraphText(paragraph, note.anchor.field),
      note.anchor.quote,
      note.anchor.start
    )
  );
}

export function restoreVersion(
  workspace: Workspace,
  versionId: string,
  now: string
): RestoreResult {
  const version = workspace.versions.find((item) => item.id === versionId);
  if (!version) {
    return {
      workspace,
      summary: {
        versionLabel: '',
        rematched: 0,
        missing: 0,
        pendingReview: 0,
        changedParagraphs: 0
      }
    };
  }

  const backup: WorkspaceVersion = {
    id: `v-backup-${now}`,
    label: '恢复前自动备份',
    description: `恢复到「${version.label}」之前的工作区。`,
    createdAt: now,
    source: 'restore',
    paragraphs: cloneWorkspaceData(workspace.paragraphs)
  };

  let rematched = 0;
  let missing = 0;
  const restoredNotes = workspace.notes.map((note) => {
    const paragraph = findParagraphForNote(note, version.paragraphs);
    if (!paragraph || !noteHasAnchor(note, version.paragraphs)) {
      missing += 1;
      return {
        ...note,
        status: 'review' as const,
        updatedAt: now,
        anchor: {
          ...note.anchor,
          paragraphId: paragraph?.id ?? note.paragraphId,
          state: 'missing' as const,
          rematchedAt: now
        }
      };
    }

    rematched += 1;
    return rematchNoteAnchor(note, paragraph, now);
  });

  const activeParagraphStillExists = version.paragraphs.some(
    (paragraph) => paragraph.id === workspace.activeParagraphId
  );

  return {
    workspace: {
      ...workspace,
      paragraphs: cloneWorkspaceData(version.paragraphs),
      notes: restoredNotes,
      versions: [backup, ...workspace.versions],
      revision: workspace.revision + 1,
      activeParagraphId: activeParagraphStillExists
        ? workspace.activeParagraphId
        : (version.paragraphs[0]?.id ?? ''),
      lastSavedAt: now
    },
    summary: {
      versionLabel: version.label,
      rematched,
      missing,
      pendingReview: restoredNotes.length,
      changedParagraphs: paragraphsDiffer(
        workspace.paragraphs,
        version.paragraphs
      )
    }
  };
}

export interface NewNoteInput {
  paragraphId: string;
  kind: NoteKind;
  heading: string;
  body: string;
  field: TextField;
  quote: string;
}

export function addNote(
  workspace: Workspace,
  input: NewNoteInput,
  now: string
): Workspace {
  const paragraph = workspace.paragraphs.find(
    (item) => item.id === input.paragraphId
  );
  if (!paragraph) return workspace;

  const text = getParagraphText(paragraph, input.field);
  const quote = input.quote.trim() || text.slice(0, 32);
  const match = locateQuote(text, quote);
  const id = `n-${crypto.randomUUID()}`;

  const note: Note = {
    id,
    paragraphId: input.paragraphId,
    kind: input.kind,
    heading: input.heading.trim() || '未命名批注',
    body: input.body.trim(),
    anchor: {
      paragraphId: input.paragraphId,
      field: input.field,
      quote,
      start: match?.start ?? 0,
      end: match?.end ?? 0,
      state: match ? 'matched' : 'missing'
    },
    status: match ? 'current' : 'review',
    createdAt: now,
    updatedAt: now
  };

  return {
    ...workspace,
    notes: [note, ...workspace.notes],
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

export function markNoteReviewed(
  workspace: Workspace,
  noteId: string,
  now: string
): Workspace {
  return {
    ...workspace,
    notes: workspace.notes.map((note) =>
      note.id === noteId
        ? {
            ...note,
            status: 'current',
            updatedAt: now,
            anchor: {
              ...note.anchor,
              state:
                note.anchor.state === 'missing'
                  ? ('missing' as const)
                  : ('matched' as const)
            }
          }
        : note
    ),
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

export function deleteNote(
  workspace: Workspace,
  noteId: string,
  now: string
): Workspace {
  return {
    ...workspace,
    notes: workspace.notes.filter((note) => note.id !== noteId),
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

export function resetNoteInPlace(
  workspace: Workspace,
  noteId: string,
  now: string
): Workspace {
  const note = workspace.notes.find((item) => item.id === noteId);
  if (!note) return workspace;
  const paragraph = workspace.paragraphs.find(
    (item) => item.id === note.paragraphId
  );
  if (!paragraph) return workspace;

  const rematched = rematchNoteAnchor(note, paragraph, now);
  return {
    ...workspace,
    notes: workspace.notes.map((item) =>
      item.id === noteId ? rematched : item
    ),
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

export function reattachNote(
  workspace: Workspace,
  noteId: string,
  now: string
): Workspace {
  const note = workspace.notes.find((item) => item.id === noteId);
  if (!note) return workspace;
  const paragraph = workspace.paragraphs.find(
    (item) => item.id === note.paragraphId
  );
  if (!paragraph) return workspace;

  const text = getParagraphText(paragraph, note.anchor.field);
  const quote = text.slice(0, Math.min(32, text.length));
  return {
    ...workspace,
    notes: workspace.notes.map((item) =>
      item.id === noteId
        ? {
            ...item,
            status: 'current',
            updatedAt: now,
            anchor: {
              ...item.anchor,
              quote,
              start: 0,
              end: quote.length,
              state: 'matched',
              rematchedAt: now
            }
          }
        : item
    ),
    revision: workspace.revision + 1,
    lastSavedAt: now
  };
}

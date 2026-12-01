import type { Note, Paragraph, QuoteMatch } from './types';

function nearestMatch(positions: number[], hint: number): number {
  if (positions.length === 0) return -1;
  return positions.reduce((best, current) =>
    Math.abs(current - hint) < Math.abs(best - hint) ? current : best
  );
}

function normalizeWithMap(text: string): { value: string; map: number[] } {
  let value = '';
  const map: number[] = [];

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const normalized = char
      .normalize('NFKD')
      .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
      .toLowerCase();

    if (/\s/.test(normalized)) {
      if (value.length > 0 && !value.endsWith(' ')) {
        value += ' ';
        map.push(index);
      }
      continue;
    }

    for (const piece of normalized) {
      value += piece;
      map.push(index);
    }
  }

  return { value: value.trim(), map };
}

export function locateQuote(
  text: string,
  quote: string,
  hint = 0
): QuoteMatch | null {
  const cleanQuote = quote.trim();
  if (!cleanQuote) return null;

  const exactPositions: number[] = [];
  let cursor = text.indexOf(cleanQuote);
  while (cursor !== -1) {
    exactPositions.push(cursor);
    cursor = text.indexOf(cleanQuote, cursor + 1);
  }

  if (exactPositions.length > 0) {
    const start = nearestMatch(exactPositions, hint);
    return {
      start,
      end: start + cleanQuote.length,
      confidence: 1,
      strategy: 'exact'
    };
  }

  const normalizedText = normalizeWithMap(text);
  const normalizedQuote = normalizeWithMap(cleanQuote).value;
  if (!normalizedQuote) return null;

  const positions: number[] = [];
  let normalizedCursor = normalizedText.value.indexOf(normalizedQuote);
  while (normalizedCursor !== -1) {
    positions.push(normalizedCursor);
    normalizedCursor = normalizedText.value.indexOf(
      normalizedQuote,
      normalizedCursor + 1
    );
  }

  if (positions.length === 0) return null;

  const normalizedStart = nearestMatch(positions, hint);
  const start = normalizedText.map[normalizedStart] ?? 0;
  const finalIndex =
    normalizedText.map[normalizedStart + normalizedQuote.length - 1] ?? start;
  return {
    start,
    end: finalIndex + 1,
    confidence: 0.82,
    strategy: 'normalized'
  };
}

export function getParagraphText(
  paragraph: Paragraph,
  field: 'source' | 'target'
): string {
  return field === 'source' ? paragraph.source : paragraph.target;
}

export function rematchNoteAnchor(
  note: Note,
  paragraph: Paragraph,
  now: string
): Note {
  const match = locateQuote(
    getParagraphText(paragraph, note.anchor.field),
    note.anchor.quote,
    note.anchor.start
  );

  if (!match) {
    return {
      ...note,
      paragraphId: paragraph.id,
      status: 'review',
      updatedAt: now,
      anchor: {
        ...note.anchor,
        paragraphId: paragraph.id,
        state: 'missing',
        rematchedAt: now
      }
    };
  }

  return {
    ...note,
    paragraphId: paragraph.id,
    status: 'review',
    updatedAt: now,
    anchor: {
      ...note.anchor,
      paragraphId: paragraph.id,
      start: match.start,
      end: match.end,
      state: 'rematched',
      rematchedAt: now
    }
  };
}

export interface StaleAnchorUpdate {
  note: Note;
  changed: boolean;
}

export function markParagraphNotesForReview(
  notes: Note[],
  paragraphId: string,
  changedField: 'source' | 'target',
  paragraph: Paragraph,
  now: string
): StaleAnchorUpdate[] {
  return notes
    .filter((note) => note.paragraphId === paragraphId)
    .map((note) => {
      if (note.anchor.field === changedField) {
        const text = getParagraphText(paragraph, changedField);
        const stillPresent = locateQuote(
          text,
          note.anchor.quote,
          note.anchor.start
        );
        return {
          changed: true,
          note: {
            ...note,
            status: 'review' as const,
            updatedAt: now,
            anchor: {
              ...note.anchor,
              start: stillPresent?.start ?? note.anchor.start,
              end: stillPresent?.end ?? note.anchor.end,
              state: stillPresent ? ('stale' as const) : ('missing' as const)
            }
          }
        };
      }

      return {
        changed: note.status !== 'review',
        note: {
          ...note,
          status: 'review' as const,
          updatedAt: now
        }
      };
    });
}

export interface AnchorSegment {
  text: string;
  noteIds: string[];
}

export function segmentAnchoredText(
  text: string,
  notes: Note[],
  field: 'source' | 'target'
): AnchorSegment[] {
  const ranges = notes
    .filter(
      (note) =>
        note.anchor.field === field &&
        note.anchor.quote &&
        note.anchor.end > note.anchor.start
    )
    .map((note) => ({
      start: Math.max(0, Math.min(text.length, note.anchor.start)),
      end: Math.max(0, Math.min(text.length, note.anchor.end)),
      id: note.id
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  if (ranges.length === 0) {
    return [{ text, noteIds: [] }];
  }

  const boundaries = [...new Set([0, text.length, ...ranges.flatMap((range) => [range.start, range.end])])]
    .sort((a, b) => a - b);
  const segments: AnchorSegment[] = [];

  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    if (end <= start) continue;
    const noteIds = ranges
      .filter((range) => range.start < end && range.end > start)
      .map((range) => range.id);

    segments.push({
      text: text.slice(start, end),
      noteIds: [...new Set(noteIds)]
    });
  }

  return segments;
}

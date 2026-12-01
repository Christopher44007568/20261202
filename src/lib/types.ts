export type ReviewStatus = 'pending' | 'approved' | 'returned';

export interface Anchor {
  docId: string;
  quote: string;
  start: number;
  end: number;
  drifted: boolean;
}

export interface CrossRef {
  targetDocId: string;
  targetItemId: string | null;
  note: string;
}

export interface Annotation {
  id: string;
  author: string;
  text: string;
  at: number;
}

export interface Decision {
  status: Exclude<ReviewStatus, 'pending'>;
  tabId: string;
  at: number;
  version: number;
}

export interface ReviewItem {
  id: string;
  seq: number;
  docId: string;
  title: string;
  summary: string;
  anchor: Anchor;
  refs: CrossRef[];
  annotations: Annotation[];
  decision: Decision | null;
  orphaned: boolean;
  orphanReason: string | null;
}

export interface Doc {
  id: string;
  title: string;
  summary: string;
  content: string;
  version: number;
  deleted: boolean;
}

export type FilterKey = 'all' | 'pending' | 'approved' | 'returned' | 'orphaned';

export interface Conflict {
  itemId: string;
  local: Decision;
  remote: Decision;
}

export interface UndoEntry {
  label: string;
  at: number;
  prev: Record<string, Decision | null>;
}

export interface PersistedState {
  docs: Doc[];
  items: ReviewItem[];
  positions: Partial<Record<FilterKey, string>>;
}

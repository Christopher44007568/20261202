export type Direction = 'rtl' | 'ltr';
export type TextField = 'source' | 'target';
export type NoteKind = 'term' | 'question' | 'suggestion';
export type NoteStatus = 'current' | 'review';
export type AnchorState = 'matched' | 'stale' | 'missing' | 'rematched';
export type VersionSource = 'import' | 'edit' | 'manual' | 'restore';

export interface Language {
  name: string;
  code: string;
  dir: Direction;
}

export interface WorkspaceDocument {
  id: string;
  title: string;
  subtitle: string;
  client: string;
  projectCode: string;
  sourceFile: string;
  sourceLanguage: Language;
  targetLanguage: Language;
  createdAt: string;
}

export interface Paragraph {
  id: string;
  label: string;
  source: string;
  target: string;
  sourceDir: Direction;
  targetDir: Direction;
}

export interface NoteAnchor {
  paragraphId: string;
  field: TextField;
  quote: string;
  start: number;
  end: number;
  state: AnchorState;
  rematchedAt?: string;
}

export interface Note {
  id: string;
  paragraphId: string;
  kind: NoteKind;
  heading: string;
  body: string;
  anchor: NoteAnchor;
  status: NoteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceVersion {
  id: string;
  label: string;
  description: string;
  createdAt: string;
  source: VersionSource;
  paragraphs: Paragraph[];
}

export interface Workspace {
  schemaVersion: 1;
  document: WorkspaceDocument;
  paragraphs: Paragraph[];
  notes: Note[];
  versions: WorkspaceVersion[];
  revision: number;
  activeParagraphId: string;
  lastSavedAt: string;
}

export interface QuoteMatch {
  start: number;
  end: number;
  confidence: number;
  strategy: 'exact' | 'normalized';
}

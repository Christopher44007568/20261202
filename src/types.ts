export type NodeKind = 'event' | 'evidence' | 'hypothesis';
export type RelationKind = 'causes' | 'supports' | 'excludes';
export type EvidenceState = 'verified' | 'draft' | 'disputed';
export type HypothesisState = 'pending' | 'asserted';

export interface EvidenceVersion {
  id: string;
  label: string;
  capturedAt: string;
  source: string;
  state: EvidenceState;
  note: string;
}

interface NodeBase {
  id: string;
  kind: NodeKind;
  title: string;
  description: string;
  x: number;
  y: number;
}

export interface EventNode extends NodeBase {
  kind: 'event';
  occurredAt: string;
  certainty: 'observed' | 'reported' | 'inferred';
}

export interface EvidenceNode extends NodeBase {
  kind: 'evidence';
  versions: EvidenceVersion[];
  activeVersionId: string;
  keyEvidence: boolean;
}

export interface HypothesisNode extends NodeBase {
  kind: 'hypothesis';
  occurredAt: string;
  state: HypothesisState;
}

export type ChainNode = EventNode | EvidenceNode | HypothesisNode;

export type ReviewReason =
  | 'evidence-deleted'
  | 'evidence-version'
  | 'manual';

export interface ReviewFlag {
  id: string;
  reason: ReviewReason;
  detail: string;
  evidenceId?: string;
}

export interface ChainEdge {
  id: string;
  kind: RelationKind;
  sourceId: string;
  targetId: string;
  reviewFlags: ReviewFlag[];
}

export interface Activity {
  id: string;
  at: string;
  title: string;
  detail: string;
  tone: 'neutral' | 'warning' | 'success';
}

export interface Workspace {
  schemaVersion: 1;
  title: string;
  caseId: string;
  summary: string;
  nodes: ChainNode[];
  edges: ChainEdge[];
  activity: Activity[];
  updatedAt: string;
}

export type Selection =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | null;

export interface ValidationIssue {
  id: string;
  code:
    | 'temporal-inversion'
    | 'unsupported-chain'
    | 'hypothesis-as-fact'
    | 'evidence-disputed';
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  edgeIds: string[];
  nodeIds: string[];
}

export type ConclusionState =
  | 'stable'
  | 'pending-review'
  | 'unsupported'
  | 'temporal-conflict'
  | 'assumption';

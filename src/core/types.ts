export interface AttachmentRef {
  id: string;
  pointId: string;
  name: string;
  mimeType: string;
  size: number;
  note: string;
  addedAt: number;
}

export interface ObservationPoint {
  id: string;
  name: string;
  location: string;
  landform: string;
  conclusion: string;
  updatedAt: number;
}

export interface WorkspaceState {
  points: Record<string, ObservationPoint>;
  attachments: Record<string, AttachmentRef>;
  appliedOpIds: Record<string, true>;
}

export type OpPayload =
  | { kind: "upsertPoint"; point: ObservationPoint }
  | { kind: "deletePoint"; pointId: string }
  | { kind: "addAttachment"; attachment: AttachmentRef }
  | { kind: "removeAttachment"; attachmentId: string };

export interface Op {
  opId: string;
  createdAt: number;
  payload: OpPayload;
}

export interface QueuedOp extends Op {
  status: "pending" | "applied";
}

export interface Draft {
  pointId: string;
  name: string;
  location: string;
  landform: string;
  conclusion: string;
  savedAt: number;
}

export function emptyState(): WorkspaceState {
  return { points: {}, attachments: {}, appliedOpIds: {} };
}

export const COLLECTION_ID = "customer-archive";

export type RecordStatus = "stable" | "needs-review" | "archived";

export interface RecordItem {
  id: string;
  code: string;
  title: string;
  summary: string;
  owner: string;
  status: RecordStatus;
  content: string;
  updatedAt: number;
  revision: number;
}

export type RequestStatus = "pending" | "approved" | "rejected" | "expired";
export type Decision = "approved" | "rejected";

export interface FreezeRequest {
  id: string;
  collectionId: string;
  requesterId: string;
  requesterName: string;
  requesterTab: string;
  reason: string;
  durationMinutes: number;
  requestedAt: number;
  status: RequestStatus;
  decidedAt?: number;
  decidedBy?: string;
  decidedByName?: string;
  decisionNote?: string;
  lockUntil?: number;
}

export interface Draft {
  id: string;
  recordId: string;
  recordTitle: string;
  ownerId: string;
  ownerName: string;
  ownerTab: string;
  title: string;
  content: string;
  status: RecordStatus;
  updatedAt: number;
}

export type AuditKind =
  | "requested"
  | "approved"
  | "rejected"
  | "expired"
  | "draft-saved";

export interface AuditEvent {
  id: string;
  kind: AuditKind;
  requestId?: string;
  actorId: string;
  actorName: string;
  actorTab: string;
  at: number;
  detail: string;
  note?: string;
}

export interface AppState {
  version: 1;
  collectionName: string;
  records: RecordItem[];
  requests: FreezeRequest[];
  drafts: Draft[];
  audit: AuditEvent[];
}

export interface Identity {
  id: string;
  name: string;
  tab: string;
}

export interface NewRequestInput {
  reason: string;
  durationMinutes: number;
}

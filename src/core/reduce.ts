import type { Op, WorkspaceState } from "./types";

/**
 * Apply an op to the state. Idempotent: an opId that was already applied is a
 * no-op, and all mutations are upserts keyed by stable client-generated ids,
 * so replaying the same queue any number of times yields the same state with
 * no duplicate records.
 */
export function applyOp(state: WorkspaceState, op: Op): boolean {
  if (state.appliedOpIds[op.opId]) return false;
  state.appliedOpIds[op.opId] = true;
  const p = op.payload;
  switch (p.kind) {
    case "upsertPoint": {
      const existing = state.points[p.point.id];
      if (!existing || existing.updatedAt <= p.point.updatedAt) {
        state.points[p.point.id] = { ...p.point };
      }
      break;
    }
    case "deletePoint": {
      delete state.points[p.pointId];
      for (const att of Object.values(state.attachments)) {
        if (att.pointId === p.pointId) delete state.attachments[att.id];
      }
      break;
    }
    case "addAttachment": {
      state.attachments[p.attachment.id] = { ...p.attachment };
      break;
    }
    case "removeAttachment": {
      delete state.attachments[p.attachmentId];
      break;
    }
  }
  return true;
}

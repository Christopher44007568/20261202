import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../src/core/storage";
import type { ObservationPoint } from "../src/core/types";
import { Workspace } from "../src/core/workspace";

function makePoint(id: string, name: string, updatedAt = 1): ObservationPoint {
  return { id, name, location: "N30", landform: "冲积扇", conclusion: "结论", updatedAt };
}

describe("offline workspace queue", () => {
  it("enqueue is idempotent for the same opId (double-click safe)", () => {
    const ws = new Workspace(new MemoryStorage());
    ws.enqueue({ kind: "upsertPoint", point: makePoint("p1", "A") }, "op-1");
    ws.enqueue({ kind: "upsertPoint", point: makePoint("p1", "A") }, "op-1");
    expect(ws.getQueue()).toHaveLength(1);
    expect(Object.keys(ws.getState().points)).toEqual(["p1"]);
  });

  it("recovers pending ops, drafts and attachments after a simulated refresh", () => {
    const storage = new MemoryStorage();
    const ws1 = new Workspace(storage);
    ws1.enqueue({ kind: "upsertPoint", point: makePoint("p1", "A") }, "op-1");
    ws1.enqueue(
      {
        kind: "addAttachment",
        attachment: {
          id: "a1",
          pointId: "p1",
          name: "photo.jpg",
          mimeType: "image/jpeg",
          size: 1024,
          note: "露头",
          addedAt: 5,
        },
      },
      "op-2",
    );
    ws1.saveDraft({ pointId: "p2", name: "草稿点", location: "", landform: "", conclusion: "未完", savedAt: 9 });

    const ws2 = new Workspace(storage);
    expect(ws2.getState().points["p1"].name).toBe("A");
    expect(ws2.getState().attachments["a1"].name).toBe("photo.jpg");
    expect(ws2.getDraft("p2")?.conclusion).toBe("未完");
    expect(ws2.pendingCount()).toBe(0);
  });

  it("replaying the same queue twice produces no duplicate records", () => {
    const storage = new MemoryStorage();
    const ws1 = new Workspace(storage);
    ws1.enqueue({ kind: "upsertPoint", point: makePoint("p1", "A") }, "op-1");
    ws1.enqueue({ kind: "upsertPoint", point: makePoint("p2", "B") }, "op-2");
    ws1.enqueue(
      {
        kind: "addAttachment",
        attachment: {
          id: "a1",
          pointId: "p1",
          name: "f.pdf",
          mimeType: "application/pdf",
          size: 10,
          note: "",
          addedAt: 1,
        },
      },
      "op-3",
    );

    const ws2 = new Workspace(storage);
    const ws3 = new Workspace(storage);
    expect(Object.keys(ws3.getState().points).sort()).toEqual(["p1", "p2"]);
    expect(Object.keys(ws3.getState().attachments)).toEqual(["a1"]);
    expect(ws3.getState()).toEqual(ws2.getState());
    expect(ws3.getQueue()).toHaveLength(3);
  });

  it("batch edits survive a forced refresh mid-session without loss", () => {
    const storage = new MemoryStorage();
    const ws1 = new Workspace(storage);
    for (let i = 0; i < 20; i++) {
      ws1.enqueue({ kind: "upsertPoint", point: makePoint(`p${i}`, `点${i}`, i) }, `op-${i}`);
    }
    const ws2 = new Workspace(storage);
    expect(Object.keys(ws2.getState().points)).toHaveLength(20);
    expect(ws2.getQueue()).toHaveLength(20);
  });

  it("keeps the newest edit when the same record is updated repeatedly", () => {
    const ws = new Workspace(new MemoryStorage());
    ws.enqueue({ kind: "upsertPoint", point: makePoint("p1", "旧", 1) }, "op-1");
    ws.enqueue({ kind: "upsertPoint", point: makePoint("p1", "新", 2) }, "op-2");
    expect(ws.getState().points["p1"].name).toBe("新");
  });

  it("deletePoint cascades to its attachment references", () => {
    const ws = new Workspace(new MemoryStorage());
    ws.enqueue({ kind: "upsertPoint", point: makePoint("p1", "A") }, "op-1");
    ws.enqueue(
      {
        kind: "addAttachment",
        attachment: {
          id: "a1",
          pointId: "p1",
          name: "x.png",
          mimeType: "image/png",
          size: 1,
          note: "",
          addedAt: 1,
        },
      },
      "op-2",
    );
    ws.enqueue({ kind: "deletePoint", pointId: "p1" }, "op-3");
    expect(ws.getState().points["p1"]).toBeUndefined();
    expect(ws.getState().attachments["a1"]).toBeUndefined();
  });
});

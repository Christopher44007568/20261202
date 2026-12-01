import { useEffect, useRef, useState } from "react";
import type { ObservationPoint } from "../core/types";
import { newId, type Workspace } from "../core/workspace";

interface Props {
  ws: Workspace;
  point: ObservationPoint | null; // null => creating a new point
  onClose: () => void;
}

/**
 * Editor for one observation point. Every keystroke is persisted as a draft
 * (survives refresh), and submit enqueues exactly one op: the opId is
 * generated once per edit session, so double-clicks and forced refreshes
 * mid-submit can never create duplicate records.
 */
export function PointEditor({ ws, point, onClose }: Props) {
  const isNew = point === null;
  // Drafts are keyed by a stable id: the point id for existing points, and a
  // fixed "new" key for the create-form, so a refresh always finds the draft.
  const draftKey = point?.id ?? "new";
  const draft = ws.getDraft(draftKey);
  const pointIdRef = useRef(point?.id ?? newId());
  const opIdRef = useRef<string>(newId());

  const [name, setName] = useState(draft?.name ?? point?.name ?? "");
  const [location, setLocation] = useState(draft?.location ?? point?.location ?? "");
  const [landform, setLandform] = useState(draft?.landform ?? point?.landform ?? "");
  const [conclusion, setConclusion] = useState(draft?.conclusion ?? point?.conclusion ?? "");
  const [saving, setSaving] = useState(false);

  // Persist draft on every change so a refresh never loses unsaved edits.
  useEffect(() => {
    ws.saveDraft({
      pointId: draftKey,
      name,
      location,
      landform,
      conclusion,
      savedAt: Date.now(),
    });
  }, [ws, draftKey, name, location, landform, conclusion]);

  const dirty =
    name !== (point?.name ?? "") ||
    location !== (point?.location ?? "") ||
    landform !== (point?.landform ?? "") ||
    conclusion !== (point?.conclusion ?? "");

  const submit = () => {
    if (saving || !dirty || !name.trim()) return;
    setSaving(true);
    const record: ObservationPoint = {
      id: pointIdRef.current,
      name: name.trim(),
      location: location.trim(),
      landform: landform.trim(),
      conclusion,
      updatedAt: Date.now(),
    };
    // Same opId for the whole edit session: re-submission is a no-op.
    ws.enqueue({ kind: "upsertPoint", point: record }, opIdRef.current);
    ws.clearDraft(draftKey);
    onClose();
  };

  const discard = () => {
    ws.clearDraft(draftKey);
    onClose();
  };

  return (
    <section className="editor" aria-label="观察点编辑">
      <h2>{isNew ? "新建观察点" : "编辑观察点"}</h2>
      <label>
        名称
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：河谷阶地 T2" />
      </label>
      <label>
        位置
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="经纬度或地名" />
      </label>
      <label>
        地貌类型
        <input value={landform} onChange={(e) => setLandform(e.target.value)} placeholder="如：冲积扇、冰斗、风蚀柱" />
      </label>
      <label>
        文本结论
        <textarea
          rows={6}
          value={conclusion}
          onChange={(e) => setConclusion(e.target.value)}
          placeholder="野外观察结论…"
        />
      </label>
      <div className="editor-actions">
        <button onClick={submit} disabled={saving || !dirty || !name.trim()}>
          {saving ? "保存中…" : "保存（先入本地队列）"}
        </button>
        <button onClick={discard} className="secondary">
          放弃草稿
        </button>
        {draft && <span className="draft-hint">草稿已自动保存 {new Date(draft.savedAt).toLocaleTimeString()}</span>}
      </div>
    </section>
  );
}

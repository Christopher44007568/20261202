import { useRef, useState } from "react";
import { newId, type Workspace } from "../core/workspace";
import { fmtSize, fmtTime } from "./format";

interface Props {
  ws: Workspace;
  pointId: string;
}

/**
 * Attachment references for one observation point. Fully offline: we store a
 * durable reference (name, type, size, note) rather than uploading anything.
 * Each add uses a single pre-generated opId, so repeated clicks or queue
 * replays never duplicate a reference.
 */
export function Attachments({ ws, pointId }: Props) {
  const { attachments } = ws.getState();
  const list = Object.values(attachments)
    .filter((a) => a.pointId === pointId)
    .sort((a, b) => a.addedAt - b.addedAt);

  const fileRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const opIdRef = useRef<string | null>(null);

  const add = () => {
    if (!pendingFile) return;
    if (!opIdRef.current) opIdRef.current = newId();
    ws.enqueue(
      {
        kind: "addAttachment",
        attachment: {
          id: newId(),
          pointId,
          name: pendingFile.name,
          mimeType: pendingFile.type || "application/octet-stream",
          size: pendingFile.size,
          note: note.trim(),
          addedAt: Date.now(),
        },
      },
      opIdRef.current,
    );
    opIdRef.current = null;
    setPendingFile(null);
    setNote("");
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="attachments">
      <h3>附件引用（{list.length}）</h3>
      <ul>
        {list.map((a) => (
          <li key={a.id}>
            <span className="att-name">{a.name}</span>
            <span className="att-meta">
              {a.mimeType} · {fmtSize(a.size)} · {fmtTime(a.addedAt)}
            </span>
            {a.note && <span className="att-note">{a.note}</span>}
            <button
              className="link"
              onClick={() => ws.enqueue({ kind: "removeAttachment", attachmentId: a.id })}
            >
              移除
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="empty">暂无附件引用</li>}
      </ul>
      <div className="att-add">
        <input
          ref={fileRef}
          type="file"
          onChange={(e) => {
            setPendingFile(e.target.files?.[0] ?? null);
            opIdRef.current = null;
          }}
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注（如：露头照片，朝北）"
        />
        <button onClick={add} disabled={!pendingFile}>
          添加引用
        </button>
      </div>
    </div>
  );
}

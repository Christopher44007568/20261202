import { useState } from "react";
import type { ObservationPoint } from "../core/types";
import { Attachments } from "./Attachments";
import { fmtTime } from "./format";
import { PointEditor } from "./PointEditor";
import { useWorkspace } from "./useWorkspace";

export function App() {
  const { ws } = useWorkspace();
  const state = ws.getState();
  const [editing, setEditing] = useState<ObservationPoint | null | "new" | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const points = Object.values(state.points).sort((a, b) => a.name.localeCompare(b.name));
  const selected = selectedId ? state.points[selectedId] : undefined;
  const drafts = ws.getDrafts();
  const queue = ws.getQueue();

  return (
    <main>
      <header>
        <h1>地貌调查工作区（离线）</h1>
        <p className="subtitle">
          所有编辑先写入本地队列，刷新 / 关闭标签页不会丢失；队列重放幂等，不产生重复记录。
        </p>
        <p className="queue-status">
          队列：共 {queue.length} 条操作 · 待应用 {ws.pendingCount()} 条 · 草稿{" "}
          {Object.keys(drafts).length} 份
        </p>
      </header>

      <div className="layout">
        <section className="panel">
          <div className="panel-head">
            <h2>观察点（{points.length}）</h2>
            <button onClick={() => setEditing("new")}>新建观察点</button>
          </div>
          <ul className="point-list">
            {points.map((p) => (
              <li key={p.id} className={p.id === selectedId ? "selected" : ""}>
                <button className="point-link" onClick={() => setSelectedId(p.id)}>
                  <strong>{p.name}</strong>
                  <span>{p.landform || "未分类"}</span>
                  <span className="meta">更新于 {fmtTime(p.updatedAt)}</span>
                </button>
                <div className="row-actions">
                  <button className="link" onClick={() => setEditing(p)}>
                    编辑
                  </button>
                  <button
                    className="link danger"
                    onClick={() => {
                      ws.enqueue({ kind: "deletePoint", pointId: p.id });
                      if (selectedId === p.id) setSelectedId(null);
                    }}
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
            {points.length === 0 && <li className="empty">尚无观察点，点击“新建观察点”开始。</li>}
          </ul>
        </section>

        <section className="panel">
          {editing !== null ? (
            <PointEditor
              ws={ws}
              point={editing === "new" ? null : editing}
              onClose={() => setEditing(null)}
            />
          ) : selected ? (
            <div>
              <h2>{selected.name}</h2>
              <p className="meta">
                {selected.location || "（无位置）"} · {selected.landform || "未分类"}
              </p>
              <h3>文本结论</h3>
              <p className="conclusion">{selected.conclusion || "（暂无结论）"}</p>
              <Attachments ws={ws} pointId={selected.id} />
            </div>
          ) : (
            <p className="empty">选择左侧观察点查看详情，或新建观察点。</p>
          )}
        </section>
      </div>
    </main>
  );
}

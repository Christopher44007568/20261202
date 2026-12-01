import type { GraphNode, HistoryEntry, ValidationIssue } from '../graph/types';

export interface BatchPair {
  from: string;
  to: string;
}

interface Props {
  selectedNode: GraphNode | null;
  selectedEdge: { id: string; from: string; to: string } | null;
  issues: ValidationIssue[] | null;
  notice: string | null;
  cycles: string[][];
  cycleNodes: Set<string>;
  history: readonly HistoryEntry[];
  batchMode: boolean;
  batchPairs: BatchPair[];
  moveArm: 'from' | 'to' | null;
  onUpdateNode: (id: string, patch: Partial<GraphNode>) => void;
  onDeleteNode: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onArmMove: (end: 'from' | 'to') => void;
  onSubmitBatch: () => void;
  onClearBatch: () => void;
  onUndo: () => void;
}

export default function SidePanel(p: Props) {
  return (
    <aside className="side">
      <h2>校验结果</h2>
      {p.issues && p.issues.length > 0 ? (
        <div className="alert error">
          事务已拒绝，图与历史未变更：
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {p.issues.map((issue, i) => (
              <li key={i}>{issue.message}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="alert ok">{p.notice ?? '当前图通过全部校验（无环、层级合规）。'}</div>
      )}

      <h2>环检测</h2>
      {p.cycles.length === 0 ? (
        <div className="hint">未检测到环。</div>
      ) : (
        <>
          <div className="hint" style={{ marginBottom: 6 }}>
            参与环的节点（{p.cycleNodes.size} 个）：{[...p.cycleNodes].join('、')}
          </div>
          {p.cycles.map((cycle, i) => (
            <div className="cycle-item" key={i}>
              环 {i + 1}：{[...cycle, cycle[0]].join(' → ')}
            </div>
          ))}
        </>
      )}

      {p.selectedNode && (
        <>
          <h2>节点属性</h2>
          <div className="field">
            <label>名称</label>
            <input value={p.selectedNode.label} onChange={(e) => p.onUpdateNode(p.selectedNode!.id, { label: e.target.value })} />
          </div>
          <div className="field">
            <label>负责人</label>
            <input value={p.selectedNode.owner} onChange={(e) => p.onUpdateNode(p.selectedNode!.id, { owner: e.target.value })} />
          </div>
          <div className="field">
            <label>完成条件</label>
            <input
              value={p.selectedNode.completionCondition}
              onChange={(e) => p.onUpdateNode(p.selectedNode!.id, { completionCondition: e.target.value })}
            />
          </div>
          <div className="field">
            <label>层级</label>
            <input
              type="number"
              value={p.selectedNode.layer}
              onChange={(e) => p.onUpdateNode(p.selectedNode!.id, { layer: Number(e.target.value) || 0 })}
            />
          </div>
          <button className="btn danger" onClick={() => p.onDeleteNode(p.selectedNode!.id)}>
            删除节点（含关联连线）
          </button>
        </>
      )}

      {p.selectedEdge && (
        <>
          <h2>连线</h2>
          <div className="hint" style={{ marginBottom: 6 }}>
            {p.selectedEdge.from} → {p.selectedEdge.to}
            {p.moveArm && <strong>　请点击画布上的节点作为新{p.moveArm === 'from' ? '起点' : '终点'}</strong>}
          </div>
          <button className="btn" onClick={() => p.onArmMove('from')}>
            移动起点
          </button>
          <button className="btn" onClick={() => p.onArmMove('to')}>
            移动终点
          </button>
          <button className="btn danger" onClick={() => p.onDeleteEdge(p.selectedEdge!.id)}>
            删除连线
          </button>
        </>
      )}

      {p.batchMode && (
        <>
          <h2>批量连线（单事务）</h2>
          {p.batchPairs.length === 0 ? (
            <div className="hint">依次点击「起点 → 终点」节点以加入队列。</div>
          ) : (
            <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>
              {p.batchPairs.map((pair, i) => (
                <li key={i}>
                  {pair.from} → {pair.to}
                </li>
              ))}
            </ul>
          )}
          <button className="btn primary" disabled={p.batchPairs.length === 0} onClick={p.onSubmitBatch}>
            提交批量连线（{p.batchPairs.length} 项）
          </button>
          <button className="btn" onClick={p.onClearBatch}>
            清空
          </button>
        </>
      )}

      <h2>历史（{p.history.length} 条事务）</h2>
      <button className="btn" disabled={p.history.length === 0} onClick={p.onUndo}>
        撤销最近事务
      </button>
      <div style={{ marginTop: 8 }}>
        {p.history.length === 0 && <div className="hint">暂无历史记录。</div>}
        {[...p.history].reverse().map((entry) => (
          <div className="history-item" key={entry.id}>
            #{entry.id} {entry.label}
          </div>
        ))}
      </div>
    </aside>
  );
}

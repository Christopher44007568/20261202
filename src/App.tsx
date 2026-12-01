import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import GraphCanvas from './components/GraphCanvas';
import SidePanel, { type BatchPair } from './components/SidePanel';
import { findElementaryCycles, nodesInAnyCycle, nontrivialSCCs } from './graph/cycles';
import { GraphStore, validateGraph } from './graph/store';
import type { EdgeOp, GraphNode, ValidationIssue } from './graph/types';
import { multiCycleGraph, sampleGraph } from './demo';

type Mode = 'select' | 'connect' | 'batch';

const newEdgeId = () => `e-${crypto.randomUUID().slice(0, 8)}`;

export default function App() {
  const storeRef = useRef<GraphStore | null>(null);
  if (!storeRef.current) storeRef.current = new GraphStore(sampleGraph());
  const store = storeRef.current;

  const graph = useSyncExternalStore(store.subscribe.bind(store), () => store.getGraph());
  const history = useSyncExternalStore(store.subscribe.bind(store), () => store.getHistory());

  const [mode, setMode] = useState<Mode>('select');
  const [pendingSource, setPendingSource] = useState<string | null>(null);
  const [batchPairs, setBatchPairs] = useState<BatchPair[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [moveArm, setMoveArm] = useState<'from' | 'to' | null>(null);
  const [issues, setIssues] = useState<ValidationIssue[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const nodeIds = useMemo(() => graph.nodes.map((n) => n.id), [graph]);
  const cycles = useMemo(() => findElementaryCycles(nodeIds, graph.edges), [nodeIds, graph.edges]);
  const cycleNodes = useMemo(() => nodesInAnyCycle(nodeIds, graph.edges), [nodeIds, graph.edges]);
  const cycleEdgeIds = useMemo(() => {
    const sccs = nontrivialSCCs(nodeIds, graph.edges);
    const ids = new Set<string>();
    for (const scc of sccs) {
      const member = new Set(scc);
      for (const e of graph.edges) if (member.has(e.from) && member.has(e.to)) ids.add(e.id);
    }
    return ids;
  }, [nodeIds, graph.edges]);

  const commit = (ops: EdgeOp[]) => {
    const result = store.commit(ops);
    if (result.ok) {
      setIssues(null);
      setNotice(`事务 #${result.entry.id} 已写入历史：${result.entry.label}`);
    } else {
      setIssues(result.issues);
      setNotice(null);
    }
    return result.ok;
  };

  const handleNodeClick = (id: string) => {
    if (moveArm && selectedEdgeId) {
      const edge = graph.edges.find((e) => e.id === selectedEdgeId);
      if (edge) {
        commit([{ kind: 'move', edgeId: edge.id, from: moveArm === 'from' ? id : edge.from, to: moveArm === 'to' ? id : edge.to }]);
      }
      setMoveArm(null);
      return;
    }
    if (mode === 'connect') {
      if (!pendingSource) {
        setPendingSource(id);
      } else {
        commit([{ kind: 'add', edge: { id: newEdgeId(), from: pendingSource, to: id } }]);
        setPendingSource(null);
      }
      return;
    }
    if (mode === 'batch') {
      if (!pendingSource) {
        setPendingSource(id);
      } else {
        setBatchPairs((pairs) => [...pairs, { from: pendingSource, to: id }]);
        setPendingSource(null);
      }
      return;
    }
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = graph.edges.find((e) => e.id === selectedEdgeId) ?? null;

  return (
    <div className="app">
      <div className="toolbar">
        <h1>需求依赖图编辑器</h1>
        {(['select', 'connect', 'batch'] as Mode[]).map((m) => (
          <button
            key={m}
            className={mode === m ? 'active' : ''}
            onClick={() => {
              setMode(m);
              setPendingSource(null);
              setMoveArm(null);
            }}
          >
            {m === 'select' ? '选择/拖动' : m === 'connect' ? '连线' : '批量连线'}
          </button>
        ))}
        <button
          onClick={() =>
            store.mutateNodes((nodes) => {
              const id = `N${nodes.length + 1}-${crypto.randomUUID().slice(0, 4)}`;
              nodes.push({ id, label: '新需求', owner: '', completionCondition: '', layer: 0, x: 40 + nodes.length * 24, y: 40 });
            })
          }
        >
          新增节点
        </button>
        <button onClick={() => store.loadGraph(sampleGraph())}>载入示例</button>
        <button onClick={() => store.loadGraph(multiCycleGraph())}>多环演示</button>
        <span className="hint">
          {mode === 'connect' && '依次点击起点、终点节点，新增一条前置依赖连线（单事务校验）。'}
          {mode === 'batch' && '连续点击节点对加入队列，提交时作为一个事务校验并写入历史。'}
          {mode === 'select' && '拖动节点调整布局；点击节点/连线在右侧编辑。'}
        </span>
      </div>
      <div className="main">
        <div className="canvas-wrap">
          <GraphCanvas
            graph={graph}
            cycleNodes={cycleNodes}
            cycleEdgeIds={cycleEdgeIds}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            pendingSourceId={pendingSource}
            onNodeClick={handleNodeClick}
            onEdgeClick={(id) => {
              setSelectedEdgeId(id);
              setSelectedNodeId(null);
              setMoveArm(null);
            }}
            onCanvasClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
              setMoveArm(null);
            }}
            onNodeDrag={(id, x, y) =>
              store.mutateNodes((nodes) => {
                const n = nodes.find((node) => node.id === id);
                if (n) {
                  n.x = x;
                  n.y = y;
                }
              })
            }
          />
        </div>
        <SidePanel
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          issues={issues}
          notice={notice}
          cycles={cycles}
          cycleNodes={cycleNodes}
          history={history}
          batchMode={mode === 'batch'}
          batchPairs={batchPairs}
          moveArm={moveArm}
          onUpdateNode={(id, patch) => {
            store.mutateNodes((nodes) => {
              const n = nodes.find((node) => node.id === id);
              if (n) Object.assign(n, patch);
            });
            if ('layer' in patch) {
              const found = validateGraph(store.getGraph());
              setIssues(found.length > 0 ? found : null);
            }
          }}
          onDeleteNode={(id) => {
            store.mutateNodes((nodes) => {
              const i = nodes.findIndex((n) => n.id === id);
              if (i >= 0) nodes.splice(i, 1);
            }, true);
            setSelectedNodeId(null);
          }}
          onDeleteEdge={(id) => {
            if (commit([{ kind: 'remove', edgeId: id }])) setSelectedEdgeId(null);
          }}
          onArmMove={(end) => setMoveArm(moveArm === end ? null : end)}
          onSubmitBatch={() => {
            const ops: EdgeOp[] = batchPairs.map((pair) => ({
              kind: 'add',
              edge: { id: newEdgeId(), from: pair.from, to: pair.to },
            }));
            if (commit(ops)) setBatchPairs([]);
          }}
          onClearBatch={() => {
            setBatchPairs([]);
            setPendingSource(null);
          }}
          onUndo={() => {
            const entry = store.undo();
            setNotice(entry ? `已撤销事务 #${entry.id}：${entry.label}` : null);
            setIssues(null);
          }}
        />
      </div>
    </div>
  );
}

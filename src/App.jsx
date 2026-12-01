import { useEffect, useMemo, useState } from 'react'
import Icon from './components/Icons.jsx'
import Inspector from './components/Inspector.jsx'
import WorkflowCanvas from './components/WorkflowCanvas.jsx'
import {
  NODE_TYPES,
  createEdge,
  createInitialWorkflow,
  createNode,
  evaluateWorkflow,
} from './model/workflow.js'

const STORAGE_KEY = 'branchline-workflow-v1'

const TOOL_ITEMS = [
  { type: 'start', label: '开始' },
  { type: 'manual', label: '人工' },
  { type: 'split', label: '并行' },
  { type: 'merge', label: '汇合' },
  { type: 'cancel', label: '取消' },
  { type: 'end', label: '结束' },
]

function loadWorkflow() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return createInitialWorkflow()
    const parsed = JSON.parse(stored)
    if (!Array.isArray(parsed?.nodes) || !Array.isArray(parsed?.edges)) {
      return createInitialWorkflow()
    }
    return parsed
  } catch {
    return createInitialWorkflow()
  }
}

function uniqueTitle(nodes, type) {
  const base = NODE_TYPES[type]?.label ?? '节点'
  if (!nodes.some((node) => node.title === base)) return base
  let index = 2
  while (nodes.some((node) => node.title === `${base} ${index}`)) index += 1
  return `${base} ${index}`
}

function uniqueBranchName(edges, fromId) {
  const names = new Set(
    edges
      .filter((edge) => edge.from === fromId)
      .map((edge) => edge.branchName.trim().toLocaleLowerCase()),
  )
  let index = 1
  while (names.has(`分支 ${index}`.toLocaleLowerCase())) index += 1
  return `分支 ${index}`
}

function nextNodePosition(workflow, selected) {
  let anchor = null
  if (selected?.type === 'node') {
    anchor = workflow.nodes.find((node) => node.id === selected.id)
  } else if (selected?.type === 'edge') {
    const edge = workflow.edges.find((item) => item.id === selected.id)
    anchor = workflow.nodes.find((node) => node.id === edge?.from)
  }
  if (!anchor) return { x: 390 + (workflow.nodes.length % 3) * 36, y: 230 + (workflow.nodes.length % 4) * 32 }
  return {
    x: anchor.x + 250,
    y: anchor.y + (workflow.nodes.length % 2 === 0 ? 132 : -132),
  }
}

export default function App() {
  const [workflow, setWorkflow] = useState(loadWorkflow)
  const [selected, setSelected] = useState(null)
  const [fitSignal, setFitSignal] = useState(0)
  const [saved, setSaved] = useState(true)
  const [notice, setNotice] = useState('')

  const evaluation = useMemo(() => evaluateWorkflow(workflow), [workflow])

  useEffect(() => {
    setSaved(false)
    const timer = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workflow))
      setSaved(true)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [workflow])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 2400)
    return () => window.clearTimeout(timer)
  }, [notice])

  const deleteSelected = () => {
    if (!selected) return
    if (selected.type === 'node') {
      setWorkflow((current) => ({
        nodes: current.nodes.filter((node) => node.id !== selected.id),
        edges: current.edges.filter((edge) => edge.from !== selected.id && edge.to !== selected.id),
      }))
    } else {
      setWorkflow((current) => ({
        ...current,
        edges: current.edges.filter((edge) => edge.id !== selected.id),
      }))
    }
    setSelected(null)
  }

  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target
      const isTyping = target instanceof HTMLElement
        && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      if (isTyping) return
      if (event.key === 'Escape') setSelected(null)
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
        event.preventDefault()
        deleteSelected()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selected])

  const addNode = (type) => {
    const position = nextNodePosition(workflow, selected)
    const node = createNode(type, {
      title: uniqueTitle(workflow.nodes, type),
      ...position,
    })
    setWorkflow((current) => ({ ...current, nodes: [...current.nodes, node] }))
    setSelected({ type: 'node', id: node.id })
  }

  const moveNode = (nodeId, x, y) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) => node.id === nodeId ? { ...node, x, y } : node),
    }))
  }

  const createConnection = (from, to) => {
    const duplicate = workflow.edges.find((edge) => edge.from === from && edge.to === to)
    if (duplicate) {
      setSelected({ type: 'edge', id: duplicate.id })
      setNotice('这条连线已经存在')
      return
    }
    const source = workflow.nodes.find((node) => node.id === from)
    const edge = createEdge(from, to, {
      branchName: source?.type === 'split' ? uniqueBranchName(workflow.edges, from) : '',
      condition: '',
    })
    setWorkflow((current) => ({ ...current, edges: [...current.edges, edge] }))
    setSelected({ type: 'edge', id: edge.id })
  }

  const updateNode = (nodeId, patch) => {
    setWorkflow((current) => ({
      ...current,
      nodes: current.nodes.map((node) => node.id === nodeId ? { ...node, ...patch } : node),
    }))
  }

  const deleteNode = (nodeId) => {
    setWorkflow((current) => ({
      nodes: current.nodes.filter((node) => node.id !== nodeId),
      edges: current.edges.filter((edge) => edge.from !== nodeId && edge.to !== nodeId),
    }))
    setSelected(null)
  }

  const updateEdge = (edgeId, patch) => {
    setWorkflow((current) => ({
      ...current,
      edges: current.edges.map((edge) => edge.id === edgeId ? { ...edge, ...patch } : edge),
    }))
  }

  const deleteEdge = (edgeId) => {
    setWorkflow((current) => ({
      ...current,
      edges: current.edges.filter((edge) => edge.id !== edgeId),
    }))
    setSelected(null)
  }

  const locateIssue = (issue) => {
    if (issue.code === 'missing-merge' && issue.nodeIds?.length) {
      setSelected({ type: 'node', id: issue.nodeIds[0] })
    } else if (issue.edgeIds?.length) {
      setSelected({ type: 'edge', id: issue.edgeIds[0] })
    } else if (issue.nodeIds?.length) {
      setSelected({ type: 'node', id: issue.nodeIds[0] })
    }
  }

  const exportWorkflow = () => {
    const payload = {
      app: 'Branchline',
      exportedAt: new Date().toISOString(),
      workflow,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'branchline-workflow.json'
    link.click()
    URL.revokeObjectURL(url)
    setNotice('工作流已导出为 JSON')
  }

  const resetWorkflow = () => {
    if (!window.confirm('恢复示例流程？当前修改会被覆盖。')) return
    setWorkflow(createInitialWorkflow())
    setSelected(null)
    setFitSignal((value) => value + 1)
    setNotice('已恢复示例流程')
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <span /><span /><span />
          </span>
          <div className="brand-copy">
            <strong>Branchline</strong>
            <small>工作流分支编辑器</small>
          </div>
        </div>

        <div className="topbar-divider" />

        <div className="workflow-title">
          <span>WORKFLOW</span>
          <strong>需求交付流程</strong>
          <i>示例</i>
        </div>

        <div className="topbar-actions">
          <span className={`global-health ${evaluation.errorCount ? 'has-error' : 'is-clean'}`}>
            <span className="status-dot" />
            {evaluation.errorCount ? `${evaluation.errorCount} 项结构问题` : '结构检查通过'}
          </span>
          <span className="save-state">
            <span className={saved ? 'save-dot is-saved' : 'save-dot'} />
            {saved ? '已保存到本机' : '正在保存'}
          </span>
          <button type="button" className="top-button" onClick={exportWorkflow}>
            <Icon name="download" size={16} />
            <span>导出</span>
          </button>
          <button type="button" className="icon-button" onClick={resetWorkflow} title="恢复示例">
            <Icon name="reset" size={17} />
          </button>
        </div>
      </header>

      <div className="editor-layout">
        <aside className="tool-rail">
          <span className="rail-label">添加节点</span>
          <div className="tool-list">
            {TOOL_ITEMS.map((item) => (
              <button
                key={item.type}
                type="button"
                className="tool-button"
                onClick={() => addNode(item.type)}
                title={`添加${NODE_TYPES[item.type].label}`}
              >
                <span className="tool-icon" style={{ '--tool-color': NODE_TYPES[item.type].color }}>
                  <Icon name={item.type === 'start' ? 'play' : item.type} size={19} />
                </span>
                <small>{item.label}</small>
                <span className="tool-plus"><Icon name="plus" size={10} /></span>
              </button>
            ))}
          </div>
          <div className="rail-bottom">
            <span className="rail-rule" />
            <div className="local-badge">
              <Icon name="spark" size={15} />
              <span>纯本地运行</span>
            </div>
          </div>
        </aside>

        <main className="canvas-area">
          <WorkflowCanvas
            workflow={workflow}
            diagnostics={evaluation.diagnostics}
            selected={selected}
            onSelect={setSelected}
            onMoveNode={moveNode}
            onCreateEdge={createConnection}
            fitSignal={fitSignal}
          />
          <div className="canvas-title">
            <span className="canvas-title-dot" />
            <strong>分支画布</strong>
            <span>{workflow.nodes.length} 节点</span>
            <span>{workflow.edges.length} 连线</span>
          </div>
        </main>

        <Inspector
          workflow={workflow}
          evaluation={evaluation}
          selected={selected}
          onLocateIssue={locateIssue}
          onUpdateNode={updateNode}
          onDeleteNode={deleteNode}
          onUpdateEdge={updateEdge}
          onDeleteEdge={deleteEdge}
          onSelectEntity={setSelected}
        />
      </div>

      {notice && <div className="toast">{notice}</div>}
    </div>
  )
}

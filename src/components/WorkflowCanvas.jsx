import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icons.jsx'
import { NODE_TYPES, TERMINAL_TYPES, hasIssueOn } from '../model/workflow.js'

const BRANCH_COLORS = ['#2d6f8e', '#b06a2a', '#71549a', '#327d69', '#a85350']

function nodeSize(node) {
  const meta = NODE_TYPES[node.type] ?? NODE_TYPES.manual
  if (node.collapsed) return { width: meta.width, height: 56 }
  return { width: meta.width, height: meta.height }
}

function portsFor(node) {
  const { width, height } = nodeSize(node)
  return {
    input: { x: node.x, y: node.y + height / 2 },
    output: { x: node.x + width, y: node.y + height / 2 },
    width,
    height,
  }
}

function edgePath(fromNode, toNode) {
  const from = portsFor(fromNode).output
  const to = portsFor(toNode).input
  const distance = Math.max(70, Math.abs(to.x - from.x) * 0.46)
  const forward = to.x >= from.x
  const c1 = { x: from.x + (forward ? distance : 90), y: from.y }
  const c2 = { x: to.x - (forward ? distance : 90), y: to.y }
  return {
    d: `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`,
    from,
    to,
    c1,
    c2,
  }
}

function cubicPoint(path, t) {
  const mt = 1 - t
  return {
    x: mt ** 3 * path.from.x + 3 * mt ** 2 * t * path.c1.x + 3 * mt * t ** 2 * path.c2.x + t ** 3 * path.to.x,
    y: mt ** 3 * path.from.y + 3 * mt ** 2 * t * path.c1.y + 3 * mt * t ** 2 * path.c2.y + t ** 3 * path.to.y,
  }
}

function truncate(value = '', length = 14) {
  return value.length > length ? `${value.slice(0, length)}…` : value
}

function TypeGlyph({ type, color, size = 18 }) {
  const iconName = type === 'start' ? 'play' : type
  return <Icon name={iconName} size={size} strokeWidth={2} className="type-glyph" style={{ color }} />
}

function NodeCard({ node, selected, issue, branchCount, onPointerDown, onStartConnection, onFinishConnection, pending, hoverPort, setHoverPort }) {
  const meta = NODE_TYPES[node.type] ?? NODE_TYPES.manual
  const { width, height } = nodeSize(node)
  const ports = portsFor(node)
  const canInput = node.type !== 'start'
  const canOutput = !TERMINAL_TYPES.has(node.type)
  const isCompact = ['start', 'end', 'cancel'].includes(node.type)

  return (
    <g
      data-node={node.id}
      className={`node-group ${selected ? 'is-selected' : ''} ${issue ? 'has-issue' : ''} ${node.collapsed ? 'is-collapsed' : ''}`}
      transform={`translate(${node.x} ${node.y})`}
      onPointerDown={(event) => onPointerDown(event, node)}
    >
      {selected && <rect className="node-halo" x={-7} y={-7} width={width + 14} height={height + 14} rx={isCompact ? 38 : 18} />}
      <rect
        className="node-card"
        width={width}
        height={height}
        rx={isCompact ? 34 : 14}
        style={{ '--node-color': meta.color }}
      />
      {!isCompact && !node.collapsed && (
        <path className="node-accent" d={`M 14 0 H ${width - 14} Q ${width} 0 ${width} 14 V 4 H 0 V 14 Q 0 0 14 0`} />
      )}

      {node.collapsed ? (
        <>
          <g transform="translate(14 14)">
            <rect width="28" height="28" rx="8" fill={`${meta.color}14`} />
            <g transform="translate(5 5)" style={{ color: meta.color }}>
              <TypeGlyph type={node.type} color={meta.color} size={18} />
            </g>
          </g>
          <text className="node-title compact-title" x="52" y="24">{truncate(node.title, 15)}</text>
          <text className="node-meta compact-meta" x="52" y="41">已折叠 · {meta.short}</text>
          <g transform={`translate(${width - 28} 19)`} style={{ color: '#8b8f8a' }}>
            <Icon name="expand" size={14} />
          </g>
        </>
      ) : isCompact ? (
        <>
          <g transform="translate(16 16)">
            <circle cx="16" cy="16" r="16" fill={`${meta.color}12`} />
            <g transform="translate(7 7)">
              <TypeGlyph type={node.type} color={meta.color} size={18} />
            </g>
          </g>
          <text className="node-type compact-type" x="55" y="23">{meta.label}</text>
          <text className="node-title compact-title" x="55" y="43">{truncate(node.title, 12)}</text>
        </>
      ) : (
        <>
          <g transform="translate(14 13)">
            <rect width="29" height="29" rx="8" fill={`${meta.color}12`} />
            <g transform="translate(5.5 5.5)">
              <TypeGlyph type={node.type} color={meta.color} size={18} />
            </g>
          </g>
          <text className="node-type" x="52" y="24">{meta.label}</text>
          {node.type === 'split' && (
            <g transform={`translate(${width - 58} 15)`}>
              <rect className="branch-count-bg" width="43" height="20" rx="10" />
              <text className="branch-count" x="21.5" y="14">{branchCount} 路</text>
            </g>
          )}
          <text className="node-title" x="14" y="61">{truncate(node.title, 15)}</text>
          <text className="node-note" x="14" y="77">{truncate(node.note || '点击右侧面板补充说明', 20)}</text>
        </>
      )}

      {issue && (
        <g transform={`translate(${width - 10} -8)`} className="node-issue-badge">
          <circle r="10" />
          <path d="M0 -4.5V1M0 4.2v.1" />
        </g>
      )}

      {canInput && (
        <g
          className={`port input-port ${hoverPort === node.id ? 'is-hovered' : ''}`}
          transform={`translate(${ports.input.x - node.x} ${ports.input.y - node.y})`}
          onPointerEnter={() => setHoverPort(node.id)}
          onPointerLeave={() => setHoverPort(null)}
          onPointerUp={(event) => {
            event.stopPropagation()
            onFinishConnection(node.id)
          }}
        >
          <circle className="port-hit" r="14" />
          <circle className="port-ring" r="7" />
          <circle className="port-dot" r="2.5" />
          <title>连接到「{node.title}」</title>
        </g>
      )}

      {canOutput && (
        <g
          className={`port output-port ${pending?.from === node.id ? 'is-active' : ''}`}
          transform={`translate(${ports.output.x - node.x} ${ports.output.y - node.y})`}
          onPointerDown={(event) => onStartConnection(event, node)}
        >
          <circle className="port-hit" r="14" />
          <circle className="port-ring" r="7" />
          <circle className="port-dot" r="2.5" />
          <path className="port-plus" d="M0 -4V4M-4 0H4" />
          <title>拖出连线</title>
        </g>
      )}
    </g>
  )
}

function EdgeLine({ edge, fromNode, toNode, color, selected, issue, onSelect }) {
  const path = edgePath(fromNode, toNode)
  const labelPoint = cubicPoint(path, 0.48)
  const name = edge.branchName?.trim()
  const condition = edge.condition?.trim()
  const hasLabel = Boolean(name || condition)
  const labelWidth = Math.max(
    104,
    Math.min(228, Math.max(name.length * 13 + 28, condition.length * 8.5 + 28)),
  )
  const finalColor = issue ? '#b33d35' : color

  return (
    <g className={`edge-group ${selected ? 'is-selected' : ''} ${issue ? 'has-issue' : ''}`}>
      {selected && (
        <path className="edge-halo" d={path.d} />
      )}
      <path className="edge-hit" data-edge={edge.id} d={path.d} onPointerDown={(event) => onSelect(event, edge)} />
      <path
        className="edge-line"
        d={path.d}
        stroke={selected ? '#dc5b42' : finalColor}
        markerEnd="url(#arrow-head)"
        strokeDasharray={issue ? '7 5' : undefined}
      />
      {hasLabel && (
        <g transform={`translate(${labelPoint.x} ${labelPoint.y - 8})`} className="edge-label">
          <rect
            x={-labelWidth / 2}
            y={-26}
            width={labelWidth}
            height={condition ? 42 : 27}
            rx="8"
            style={{ stroke: finalColor }}
          />
          {name && (
            <text className="edge-label-name" x={-labelWidth / 2 + 12} y={-10}>{truncate(name, 20)}</text>
          )}
          {condition && (
            <text className="edge-label-condition" x={-labelWidth / 2 + 12} y={condition && name ? 7 : -8}>
              {truncate(condition, 26)}
            </text>
          )}
        </g>
      )}
    </g>
  )
}

export default function WorkflowCanvas({
  workflow,
  diagnostics,
  selected,
  onSelect,
  onMoveNode,
  onCreateEdge,
  fitSignal,
}) {
  const svgRef = useRef(null)
  const didFit = useRef(false)
  const [size, setSize] = useState({ width: 1000, height: 700 })
  const [view, setView] = useState({ x: 30, y: 30, zoom: 0.75 })
  const [drag, setDrag] = useState(null)
  const [panning, setPanning] = useState(null)
  const [pending, setPending] = useState(null)
  const [hoverPort, setHoverPort] = useState(null)

  const nodeMap = useMemo(
    () => new Map(workflow.nodes.map((node) => [node.id, node])),
    [workflow.nodes],
  )
  const outgoingCount = useMemo(() => {
    const counts = new Map()
    workflow.edges.forEach((edge) => counts.set(edge.from, (counts.get(edge.from) ?? 0) + 1))
    return counts
  }, [workflow.edges])

  const toWorld = useCallback((clientX, clientY) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (clientX - rect.left - view.x) / view.zoom,
      y: (clientY - rect.top - view.y) / view.zoom,
    }
  }, [view])

  const fitView = useCallback(() => {
    if (!workflow.nodes.length || !size.width || !size.height) return
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    workflow.nodes.forEach((node) => {
      const nodeBox = nodeSize(node)
      minX = Math.min(minX, node.x)
      minY = Math.min(minY, node.y)
      maxX = Math.max(maxX, node.x + nodeBox.width)
      maxY = Math.max(maxY, node.y + nodeBox.height)
    })
    const padding = 42
    const zoom = Math.min(
      1.15,
      Math.max(0.32, Math.min(
        (size.width - padding * 2) / Math.max(1, maxX - minX),
        (size.height - padding * 2) / Math.max(1, maxY - minY),
      )),
    )
    setView({
      x: (size.width - (maxX - minX) * zoom) / 2 - minX * zoom,
      y: (size.height - (maxY - minY) * zoom) / 2 - minY * zoom,
      zoom,
    })
  }, [size, workflow.nodes])

  useEffect(() => {
    if (!svgRef.current) return undefined
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(svgRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!didFit.current && size.width > 0) {
      didFit.current = true
      fitView()
    }
  }, [fitView, size.width])

  useEffect(() => {
    if (fitSignal > 0) fitView()
  }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleMove = (event) => {
      if (drag) {
        const dx = (event.clientX - drag.startX) / view.zoom
        const dy = (event.clientY - drag.startY) / view.zoom
        onMoveNode(drag.nodeId, Math.round(drag.originX + dx), Math.round(drag.originY + dy))
      }
      if (panning) {
        setView((current) => ({
          ...current,
          x: panning.originX + event.clientX - panning.startX,
          y: panning.originY + event.clientY - panning.startY,
        }))
      }
      if (pending) {
        const point = toWorld(event.clientX, event.clientY)
        setPending((current) => current ? { ...current, x2: point.x, y2: point.y } : null)
      }
    }
    const handleUp = () => {
      setDrag(null)
      setPanning(null)
      setPending(null)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [drag, onMoveNode, panning, pending, toWorld, view.zoom])

  const handleCanvasDown = (event) => {
    if (event.button !== 0) return
    if (event.target.closest('[data-node], [data-edge]')) return
    onSelect(null)
    setPanning({
      startX: event.clientX,
      startY: event.clientY,
      originX: view.x,
      originY: view.y,
    })
  }

  const handleNodeDown = (event, node) => {
    if (event.button !== 0 || event.target.closest('.port')) return
    event.stopPropagation()
    onSelect({ type: 'node', id: node.id })
    setDrag({
      nodeId: node.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: node.x,
      originY: node.y,
    })
  }

  const startConnection = (event, node) => {
    event.stopPropagation()
    event.preventDefault()
    const port = portsFor(node).output
    setPending({ from: node.id, x1: port.x, y1: port.y, x2: port.x, y2: port.y })
    onSelect({ type: 'node', id: node.id })
  }

  const finishConnection = (toId) => {
    if (!pending || pending.from === toId) return
    onCreateEdge(pending.from, toId)
    setPending(null)
  }

  const handleWheel = (event) => {
    event.preventDefault()
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    const nextZoom = Math.min(1.55, Math.max(0.3, view.zoom * (event.deltaY > 0 ? 0.9 : 1.1)))
    const worldX = (px - view.x) / view.zoom
    const worldY = (py - view.y) / view.zoom
    setView({
      zoom: nextZoom,
      x: px - worldX * nextZoom,
      y: py - worldY * nextZoom,
    })
  }

  const zoomBy = (factor) => {
    const nextZoom = Math.min(1.55, Math.max(0.3, view.zoom * factor))
    setView((current) => ({
      zoom: nextZoom,
      x: size.width / 2 - ((size.width / 2 - current.x) / current.zoom) * nextZoom,
      y: size.height / 2 - ((size.height / 2 - current.y) / current.zoom) * nextZoom,
    }))
  }

  const orderedEdges = useMemo(() => {
    return workflow.edges.filter(
      (edge) => nodeMap.has(edge.from) && nodeMap.has(edge.to),
    )
  }, [nodeMap, workflow.edges])

  return (
    <div className="canvas-shell">
      <svg
        ref={svgRef}
        className={`workflow-canvas ${panning ? 'is-panning' : ''}`}
        onPointerDown={handleCanvasDown}
        onWheel={handleWheel}
      >
        <defs>
          <pattern id="canvas-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1.2" cy="1.2" r="1.1" fill="#cfccc4" />
          </pattern>
          <marker id="arrow-head" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
          </marker>
          <filter id="node-shadow" x="-20%" y="-30%" width="140%" height="170%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#35433f" floodOpacity="0.08" />
          </filter>
        </defs>
        <rect className="canvas-background" data-canvas-bg="true" width="100%" height="100%" fill="url(#canvas-grid)" />

        <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
          <g className="edges-layer">
            {orderedEdges.map((edge) => {
              const fromNode = nodeMap.get(edge.from)
              const toNode = nodeMap.get(edge.to)
              const branchIndex = workflow.edges
                .filter((candidate) => candidate.from === edge.from)
                .findIndex((candidate) => candidate.id === edge.id)
              const color = fromNode.type === 'split'
                ? BRANCH_COLORS[Math.max(0, branchIndex) % BRANCH_COLORS.length]
                : '#89948d'
              return (
                <EdgeLine
                  key={edge.id}
                  edge={edge}
                  fromNode={fromNode}
                  toNode={toNode}
                  color={color}
                  selected={selected?.type === 'edge' && selected.id === edge.id}
                  issue={hasIssueOn(diagnostics, edge.id)}
                  onSelect={(event, selectedEdge) => {
                    event.stopPropagation()
                    onSelect({ type: 'edge', id: selectedEdge.id })
                  }}
                />
              )
            })}
          </g>

          {pending && (
            <path
              className="connection-preview"
              d={`M ${pending.x1} ${pending.y1} C ${pending.x1 + 80} ${pending.y1}, ${pending.x2 - 80} ${pending.y2}, ${pending.x2} ${pending.y2}`}
            />
          )}

          <g className="nodes-layer">
            {workflow.nodes.map((node) => (
              <NodeCard
                key={node.id}
                node={node}
                selected={selected?.type === 'node' && selected.id === node.id}
                issue={hasIssueOn(diagnostics, node.id)}
                branchCount={outgoingCount.get(node.id) ?? 0}
                onPointerDown={handleNodeDown}
                onStartConnection={startConnection}
                onFinishConnection={finishConnection}
                pending={pending}
                hoverPort={hoverPort}
                setHoverPort={setHoverPort}
              />
            ))}
          </g>
        </g>
      </svg>

      <div className="canvas-hint">
        <span className="hint-dot" />
        拖动节点
        <span className="hint-sep" />
        从右侧端口拖出分支
        <span className="hint-sep" />
        滚轮缩放
      </div>

      <div className="canvas-controls">
        <button type="button" onClick={() => zoomBy(0.88)} aria-label="缩小"><Icon name="zoomOut" size={17} /></button>
        <span>{Math.round(view.zoom * 100)}%</span>
        <button type="button" onClick={() => zoomBy(1.14)} aria-label="放大"><Icon name="zoomIn" size={17} /></button>
        <span className="control-divider" />
        <button type="button" onClick={fitView} aria-label="适应画布"><Icon name="fit" size={17} /></button>
      </div>

      {workflow.nodes.length === 0 && (
        <div className="canvas-empty">
          <div className="empty-icon"><Icon name="branch" size={26} /></div>
          <strong>画布还是空的</strong>
          <p>从左侧添加一个开始节点，开始描绘流程。</p>
        </div>
      )}
    </div>
  )
}

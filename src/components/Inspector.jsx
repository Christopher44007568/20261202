import Icon from './Icons.jsx'
import { NODE_TYPES } from '../model/workflow.js'

function CheckRow({ ok, label, detail }) {
  return (
    <div className={`check-row ${ok ? 'is-ok' : 'has-problem'}`}>
      <span className="check-icon"><Icon name={ok ? 'check' : 'alert'} size={16} /></span>
      <span className="check-copy">
        <strong>{label}</strong>
        <small>{detail}</small>
      </span>
      <span className="check-state">{ok ? '通过' : '需处理'}</span>
    </div>
  )
}

function Diagnostics({ evaluation, onLocate }) {
  const codes = new Set(evaluation.diagnostics.map((item) => item.code))
  const errors = evaluation.diagnostics.filter((item) => item.severity === 'error')
  const warnings = evaluation.diagnostics.filter((item) => item.severity === 'warning')

  return (
    <section className="sidebar-block diagnostics-block">
      <div className="block-heading">
        <div>
          <span className="eyebrow">STRUCTURE CHECK</span>
          <h2>流程检查</h2>
        </div>
        <span className={`health-pill ${errors.length ? 'has-error' : 'is-clean'}`}>
          {errors.length ? `${errors.length} 个问题` : '结构完整'}
        </span>
      </div>

      <div className="check-list">
        <CheckRow ok={!codes.has('missing-merge')} label="所有分支均已汇合" detail="并行分支应共享同一汇合节点" />
        <CheckRow ok={!codes.has('duplicate-branch-name')} label="分支名称唯一" detail="同一工作流内不出现重名分支" />
        <CheckRow ok={!codes.has('missing-branch-exit')} label="每条分支都有出口" detail="可到达正常结束或取消出口" />
      </div>

      {evaluation.diagnostics.length > 0 ? (
        <div className="issue-list">
          {errors.map((issue) => (
            <button key={issue.id} type="button" className="issue-card is-error" onClick={() => onLocate(issue)}>
              <span className="issue-icon"><Icon name="alert" size={16} /></span>
              <span className="issue-copy">
                <span className="issue-category">{issue.category}</span>
                <strong>{issue.title}</strong>
                <small>{issue.detail}</small>
              </span>
              <span className="issue-jump">定位</span>
            </button>
          ))}
          {warnings.map((issue) => (
            <button key={issue.id} type="button" className="issue-card is-warning" onClick={() => onLocate(issue)}>
              <span className="issue-icon"><Icon name="info" size={16} /></span>
              <span className="issue-copy">
                <span className="issue-category">{issue.category}</span>
                <strong>{issue.title}</strong>
                <small>{issue.detail}</small>
              </span>
              <span className="issue-jump">定位</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="all-clear">
          <span className="all-clear-icon"><Icon name="check" size={22} /></span>
          <div>
            <strong>三类结构检查均通过</strong>
            <p>汇合、命名和出口关系都没有发现问题。</p>
          </div>
        </div>
      )}
    </section>
  )
}

function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}{hint && <small>{hint}</small>}</span>
      {children}
    </label>
  )
}

function BranchFields({ edge, index, onUpdateEdge, onSelectEntity }) {
  return (
    <div className="inline-branch">
      <button type="button" className="inline-branch-head" onClick={() => onSelectEntity({ type: 'edge', id: edge.id })}>
        <span className="branch-index">{String(index + 1).padStart(2, '0')}</span>
        <span>{edge.branchName?.trim() || '未命名分支'}</span>
        <Icon name="chevron" size={14} />
      </button>
      <input
        className="text-input"
        value={edge.branchName}
        placeholder="唯一分支名称"
        onChange={(event) => onUpdateEdge(edge.id, { branchName: event.target.value })}
      />
      <textarea
        className="text-area compact"
        value={edge.condition}
        placeholder="完成条件，例如：评审通过"
        onChange={(event) => onUpdateEdge(edge.id, { condition: event.target.value })}
      />
    </div>
  )
}

function NodeInspector({ node, workflow, onUpdateNode, onDeleteNode, onUpdateEdge, onSelectEntity }) {
  const meta = NODE_TYPES[node.type] ?? NODE_TYPES.manual
  const outgoing = workflow.edges.filter((edge) => edge.from === node.id)
  const incoming = workflow.edges.filter((edge) => edge.to === node.id)

  return (
    <section className="sidebar-block inspector-block">
      <div className="block-heading">
        <div>
          <span className="eyebrow">NODE PROPERTIES</span>
          <h2>节点属性</h2>
        </div>
        <span className="type-chip" style={{ '--chip-color': meta.color }}>{meta.short}</span>
      </div>

      <div className="node-context">
        <span className="context-icon" style={{ '--context-color': meta.color }}>
          <Icon name={node.type === 'start' ? 'play' : node.type} size={18} />
        </span>
        <div>
          <strong>{node.title || '未命名节点'}</strong>
          <small>{incoming.length} 个输入 · {outgoing.length} 个输出</small>
        </div>
      </div>

      <div className="field-stack">
        <Field label="节点名称">
          <input
            className="text-input"
            value={node.title}
            onChange={(event) => onUpdateNode(node.id, { title: event.target.value })}
          />
        </Field>
        <Field label="说明" hint="可留空">
          <textarea
            className="text-area"
            value={node.note}
            placeholder="补充执行说明、负责人或边界"
            onChange={(event) => onUpdateNode(node.id, { note: event.target.value })}
          />
        </Field>
      </div>

      {node.type === 'split' && (
        <div className="branches-editor">
          <div className="subheading-row">
            <span className="subheading">并行分支</span>
            <span className="mini-count">{outgoing.length} 条</span>
          </div>
          {outgoing.length ? (
            outgoing.map((edge, index) => (
              <BranchFields
                key={edge.id}
                edge={edge}
                index={index}
                onUpdateEdge={onUpdateEdge}
                onSelectEntity={onSelectEntity}
              />
            ))
          ) : (
            <p className="inline-tip">从节点右侧的圆形端口拖线，建立第一条分支。</p>
          )}
        </div>
      )}

      <div className="inspector-actions">
        <button type="button" className="secondary-button wide" onClick={() => onUpdateNode(node.id, { collapsed: !node.collapsed })}>
          <Icon name={node.collapsed ? 'expand' : 'collapse'} size={16} />
          {node.collapsed ? '展开节点' : '折叠节点'}
        </button>
        <button type="button" className="danger-button wide" onClick={() => onDeleteNode(node.id)}>
          <Icon name="trash" size={16} />
          删除节点
        </button>
      </div>
    </section>
  )
}

function EdgeInspector({ edge, workflow, onUpdateEdge, onDeleteEdge }) {
  const source = workflow.nodes.find((node) => node.id === edge.from)
  const target = workflow.nodes.find((node) => node.id === edge.to)
  const isParallelBranch = source?.type === 'split'

  return (
    <section className="sidebar-block inspector-block">
      <div className="block-heading">
        <div>
          <span className="eyebrow">CONNECTION PROPERTIES</span>
          <h2>{isParallelBranch ? '分支属性' : '连线属性'}</h2>
        </div>
        <span className="type-chip" style={{ '--chip-color': '#89948d' }}>
          {isParallelBranch ? '分支' : '连线'}
        </span>
      </div>

      <div className="edge-context">
        <span>{source?.title || '未知节点'}</span>
        <Icon name="link" size={15} />
        <span>{target?.title || '未知节点'}</span>
      </div>

      <div className="field-stack">
        <Field
          label={isParallelBranch ? '分支名称' : '分支名称'}
          hint={isParallelBranch ? '全局唯一' : '可选'}
        >
          <input
            className="text-input"
            value={edge.branchName}
            placeholder={isParallelBranch ? '例如：设计线' : '例如：取消出口'}
            onChange={(event) => onUpdateEdge(edge.id, { branchName: event.target.value })}
          />
        </Field>
        <Field label="完成条件" hint={isParallelBranch ? '必填' : '可选'}>
          <textarea
            className="text-area"
            value={edge.condition}
            placeholder="写明何时可以离开这条分支"
            onChange={(event) => onUpdateEdge(edge.id, { condition: event.target.value })}
          />
        </Field>
      </div>

      <p className="form-note">
        <Icon name="info" size={14} />
        {isParallelBranch
          ? '并行分支的名称需要全局唯一，完成条件应可被客观判断。'
          : '连线上可以标注特殊转出条件，例如取消出口。'}
      </p>

      <div className="inspector-actions">
        <button type="button" className="danger-button wide" onClick={() => onDeleteEdge(edge.id)}>
          <Icon name="trash" size={16} />
          删除连线
        </button>
      </div>
    </section>
  )
}

function EmptyInspector({ workflow, evaluation }) {
  return (
    <section className="sidebar-block inspector-block empty-inspector">
      <div className="block-heading">
        <div>
          <span className="eyebrow">WORKFLOW GUIDE</span>
          <h2>编辑指南</h2>
        </div>
        <Icon name="spark" size={18} />
      </div>
      <div className="stats-row">
        <div><strong>{workflow.nodes.length}</strong><span>节点</span></div>
        <div><strong>{workflow.edges.length}</strong><span>连线</span></div>
        <div><strong>{evaluation.splitCount}</strong><span>并行组</span></div>
      </div>
      <div className="guide-steps">
        <div><span>01</span><p><strong>选择节点或分支</strong>在画布中单击任意元素，右侧会显示对应属性。</p></div>
        <div><span>02</span><p><strong>拖线建立关系</strong>从节点右侧端口拖到另一节点左侧端口。</p></div>
        <div><span>03</span><p><strong>处理结构问题</strong>点击诊断卡片即可定位到需要修正的分支。</p></div>
      </div>
      <div className="legend-block">
        <span className="subheading">节点图例</span>
        <div className="legend-grid">
          {Object.entries(NODE_TYPES).map(([type, meta]) => (
            <span key={type}><i style={{ background: meta.color }} />{meta.label}</span>
          ))}
        </div>
      </div>
    </section>
  )
}

export default function Inspector({
  workflow,
  evaluation,
  selected,
  onLocateIssue,
  onUpdateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
  onSelectEntity,
}) {
  const selectedNode = selected?.type === 'node'
    ? workflow.nodes.find((node) => node.id === selected.id)
    : null
  const selectedEdge = selected?.type === 'edge'
    ? workflow.edges.find((edge) => edge.id === selected.id)
    : null

  return (
    <aside className="sidebar">
      <Diagnostics evaluation={evaluation} onLocate={onLocateIssue} />
      {selectedNode && (
        <NodeInspector
          node={selectedNode}
          workflow={workflow}
          onUpdateNode={onUpdateNode}
          onDeleteNode={onDeleteNode}
          onUpdateEdge={onUpdateEdge}
          onSelectEntity={onSelectEntity}
        />
      )}
      {selectedEdge && (
        <EdgeInspector
          edge={selectedEdge}
          workflow={workflow}
          onUpdateEdge={onUpdateEdge}
          onDeleteEdge={onDeleteEdge}
        />
      )}
      {!selectedNode && !selectedEdge && (
        <EmptyInspector workflow={workflow} evaluation={evaluation} />
      )}
    </aside>
  )
}

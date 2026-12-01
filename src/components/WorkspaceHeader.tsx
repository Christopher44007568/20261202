import type { AuditProject } from '../types'
import { Icon } from './Icon'

interface WorkspaceHeaderProps {
  project: AuditProject
  done: number
  total: number
  issues: number
  blockers: number
  attachments: number
  changed: number
  search: string
  onSearch: (value: string) => void
  onSave: () => void
  onCopy: () => void
  onExport: () => void
}

export function WorkspaceHeader({
  project,
  done,
  total,
  issues,
  blockers,
  attachments,
  changed,
  search,
  onSearch,
  onSave,
  onCopy,
  onExport,
}: WorkspaceHeaderProps) {
  const progress = Math.round((done / total) * 100)

  return (
    <>
      <header className="topbar">
        <label className="search-box">
          <Icon name="search" size={17} />
          <span className="sr-only">搜索检查项</span>
          <input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="搜索检查项、标准或备注"
          />
          <kbd>⌘ K</kbd>
        </label>
        <div className="topbar-actions">
          <span className="local-status">
            <span className="status-pulse" />
            已自动保存至本机
          </span>
          <button type="button" className="icon-button" aria-label="通知">
            <Icon name="bell" size={18} />
            <span className="notification-dot" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="导出审查报告"
            onClick={onExport}
          >
            <Icon name="download" size={18} />
          </button>
        </div>
      </header>

      <section className="page-heading">
        <div>
          <div className="eyebrow">
            <span>FIELD INSPECTION</span>
            <span className="eyebrow-divider" />
            <span>{project.date.replaceAll('-', '.')}</span>
          </div>
          <div className="heading-line">
            <h2>{project.title}</h2>
            <span className="heading-status">
              <span className="status-pulse" />
              进行中
            </span>
          </div>
          <p className="heading-description">
            {project.venue} · 四个场地区块 · 现场记录与证据归档
          </p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" type="button" onClick={onCopy}>
            <Icon name="copy" size={16} />
            从快照复制
          </button>
          <button className="button primary" type="button" onClick={onSave}>
            <Icon name="shield" size={16} />
            保存快照
            {changed > 0 && <span className="button-count">{changed}</span>}
          </button>
        </div>
      </section>

      <section className="overview-strip" aria-label="审查概况">
        <div className="progress-card">
          <div
            className="progress-ring"
            style={{ '--progress': `${progress * 3.6}deg` } as React.CSSProperties}
            aria-label={`检查完成度 ${progress}%`}
          >
            <div>
              <strong>{progress}%</strong>
              <span>完成度</span>
            </div>
          </div>
          <div className="progress-copy">
            <span className="metric-label">检查完成</span>
            <strong>
              {done}
              <small> / {total} 项</small>
            </strong>
            <span className="progress-note">
              {done === total ? '全部检查已完成' : `还剩 ${total - done} 项待检查`}
            </span>
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-icon issue">
            <Icon name="alert" size={18} />
          </span>
          <div>
            <span className="metric-label">待整改问题</span>
            <strong>{issues}</strong>
            <span className="metric-note">含最新复核未关闭项</span>
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-icon critical">
            <Icon name="zap" size={18} />
          </span>
          <div>
            <span className="metric-label">阻断风险</span>
            <strong>{blockers}</strong>
            <span className="metric-note">需优先协调处理</span>
          </div>
        </div>
        <div className="metric-card">
          <span className="metric-icon evidence">
            <Icon name="paperclip" size={18} />
          </span>
          <div>
            <span className="metric-label">证据附件</span>
            <strong>{attachments}</strong>
            <span className="metric-note">照片、截图与测量记录</span>
          </div>
        </div>
      </section>
    </>
  )
}

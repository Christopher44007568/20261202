import type { AuditProject, DraftSnapshot, Snapshot } from '../types'
import { Icon } from './Icon'

interface SidebarProps {
  project: AuditProject
  snapshots: Snapshot[]
  draft: DraftSnapshot
  draftChanged: number
  onSaveSnapshot: () => void
  onCopySnapshot: (sourceId?: string) => void
}

const navItems = [
  { label: '审查总览', icon: 'grid' as const, active: false },
  { label: '检查记录', icon: 'clipboard' as const, active: true },
  { label: '证据附件', icon: 'paperclip' as const, active: false },
  { label: '统计报告', icon: 'chart' as const, active: false },
]

function formatSnapshotDate(date: string): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date))
}

export function Sidebar({
  project,
  snapshots,
  draft,
  draftChanged,
  onSaveSnapshot,
  onCopySnapshot,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Icon name="logo" size={22} />
        </div>
        <div>
          <div className="brand-name">循迹</div>
          <div className="brand-sub">FIELDNOTE</div>
        </div>
      </div>

      <section className="venue-card" aria-label="当前审查场地">
        <div className="venue-card-top">
          <span className="venue-kicker">当前场地</span>
          <span className="live-dot" title="离线可用" />
        </div>
        <h1>{project.venue}</h1>
        <p>
          <Icon name="mapPin" size={13} />
          {project.address}
        </p>
        <div className="venue-meta">
          <span>{project.date}</span>
          <span>{project.weather}</span>
        </div>
      </section>

      <nav className="main-nav" aria-label="工作区导航">
        <span className="nav-label">工作区</span>
        {navItems.map((item) => (
          <button
            key={item.label}
            className={`nav-item ${item.active ? 'is-active' : ''}`}
            type="button"
            aria-current={item.active ? 'page' : undefined}
          >
            <Icon name={item.icon} size={17} />
            <span>{item.label}</span>
            {item.active && <span className="nav-count">12</span>}
          </button>
        ))}
      </nav>

      <section className="snapshot-nav" aria-label="审查快照">
        <div className="snapshot-heading">
          <span className="nav-label">审查快照</span>
          <button
            type="button"
            className="icon-button tiny"
            onClick={() => onCopySnapshot()}
            title="从旧快照复制"
            aria-label="从旧快照复制检查项"
          >
            <Icon name="copy" size={14} />
          </button>
        </div>

        <div className="draft-entry">
          <span className="draft-status-dot" />
          <div className="draft-entry-copy">
            <strong>{draft.label}</strong>
            <span>
              {draftChanged > 0 ? `${draftChanged} 项待保存` : '与基线一致'}
            </span>
          </div>
          <span className="draft-tag">草稿</span>
        </div>

        <div className="snapshot-list">
          {[...snapshots].reverse().map((snapshot) => (
            <button
              className="snapshot-row"
              type="button"
              key={snapshot.id}
              onClick={() => onCopySnapshot(snapshot.id)}
              title={`查看 ${snapshot.label}，或从此快照复制`}
            >
              <span className="snapshot-version">
                V{String(snapshot.version).padStart(2, '0')}
              </span>
              <span className="snapshot-copy">
                <strong>{snapshot.label}</strong>
                <span>
                  {formatSnapshotDate(snapshot.createdAt)} · 已封存
                </span>
              </span>
              <Icon
                name="lock"
                size={12}
                className="snapshot-lock"
                aria-label="不可变快照"
              />
            </button>
          ))}
        </div>

        <button
          className="save-snapshot-link"
          type="button"
          onClick={onSaveSnapshot}
        >
          <Icon name="plus" size={14} />
          保存为新快照
        </button>
      </section>

      <div className="sidebar-footer">
        <div className="offline-pill">
          <Icon name="wifiOff" size={14} />
          <div>
            <strong>离线工作模式</strong>
            <span>所有记录已保存在本机</span>
          </div>
        </div>
        <div className="profile-row">
          <div className="avatar">{project.inspector.slice(-2)}</div>
          <div className="profile-copy">
            <strong>{project.inspector}</strong>
            <span>无障碍审查员</span>
          </div>
          <button
            type="button"
            className="icon-button tiny"
            aria-label="设置"
          >
            <Icon name="settings" size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}

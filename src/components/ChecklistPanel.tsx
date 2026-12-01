import { useMemo, useState } from 'react'
import { SEVERITY_META, STATUS_META } from '../data/project'
import type { AuditProject, ChecklistItem, CheckStatus, Zone } from '../types'
import { Icon } from './Icon'

type ViewFilter = 'all' | 'open' | 'issue'

interface ChecklistPanelProps {
  project: AuditProject
  items: ChecklistItem[]
  allItems: ChecklistItem[]
  selectedId: string
  onSelect: (itemId: string) => void
}

const filters: { value: ViewFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '待检查' },
  { value: 'issue', label: '有问题' },
]

function isComplete(status: CheckStatus): boolean {
  return status !== 'pending'
}

function StatusMark({ status }: { status: CheckStatus }) {
  const icon =
    status === 'pass'
      ? 'check'
      : status === 'issue'
        ? 'alert'
        : status === 'na'
          ? 'x'
          : undefined
  return (
    <span className={`status-mark ${STATUS_META[status].tone}`}>
      {icon ? <Icon name={icon} size={13} /> : <span />}
    </span>
  )
}

function ZoneBlock({
  zone,
  items,
  completedCount,
  totalCount,
  selectedId,
  onSelect,
}: {
  zone: Zone
  items: ChecklistItem[]
  completedCount: number
  totalCount: number
  selectedId: string
  onSelect: (id: string) => void
}) {
  const [open, setOpen] = useState(true)
  const percentage = totalCount ? (completedCount / totalCount) * 100 : 0

  return (
    <section className="zone-block">
      <button
        type="button"
        className="zone-heading"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="zone-code">{zone.code}</span>
        <span className="zone-title">
          <strong>{zone.name}</strong>
          <span>{zone.description}</span>
        </span>
        <span className="zone-progress-copy">
          {completedCount}/{totalCount}
        </span>
        <span className="zone-progress-track" aria-hidden="true">
          <span style={{ width: `${percentage}%` }} />
        </span>
        <Icon
          name="chevronDown"
          size={17}
          className={`zone-chevron ${open ? 'is-open' : ''}`}
        />
      </button>

      {open && (
        <div className="check-rows">
          {items.map((item, index) => {
            const issue = item.status === 'issue'
            return (
              <button
                type="button"
                key={item.id}
                className={`check-row ${selectedId === item.id ? 'is-selected' : ''}`}
                onClick={() => onSelect(item.id)}
                aria-pressed={selectedId === item.id}
              >
                <span className="check-index">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <StatusMark status={item.status} />
                <span className="check-main">
                  <span className="check-title-line">
                    <strong>{item.title}</strong>
                    {issue && (
                      <span className={`severity-dot ${SEVERITY_META[item.severity].tone}`} />
                    )}
                  </span>
                  <span className="check-subline">
                    {item.standard}
                    {item.notes && (
                      <>
                        <span className="subline-separator" />
                        <span className="check-note-preview">{item.notes}</span>
                      </>
                    )}
                  </span>
                </span>
                <span className="check-meta">
                  <span className={`severity-chip ${SEVERITY_META[item.severity].tone}`}>
                    {SEVERITY_META[item.severity].shortLabel}
                  </span>
                  {item.attachments.length > 0 && (
                    <span className="evidence-count">
                      <Icon name="paperclip" size={12} />
                      {item.attachments.length}
                    </span>
                  )}
                </span>
                <Icon name="chevronRight" size={15} className="row-chevron" />
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function ChecklistPanel({
  project,
  items,
  allItems,
  selectedId,
  onSelect,
}: ChecklistPanelProps) {
  const [filter, setFilter] = useState<ViewFilter>('all')

  const filteredItems = useMemo(() => {
    if (filter === 'open') {
      return items.filter((item) => item.status === 'pending')
    }
    if (filter === 'issue') {
      return items.filter((item) => item.status === 'issue')
    }
    return items
  }, [filter, items])

  const openCount = items.filter((item) => item.status === 'pending').length
  const issueCount = items.filter((item) => item.status === 'issue').length

  return (
    <section className="checklist-panel" aria-label="检查清单">
      <div className="panel-heading">
        <div>
          <span className="panel-kicker">CHECKLIST</span>
          <h3>场地区块与检查项</h3>
        </div>
        <div className="filter-group" role="group" aria-label="筛选检查项">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              className={filter === item.value ? 'is-active' : ''}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              <span>
                {item.value === 'all'
                  ? items.length
                  : item.value === 'open'
                    ? openCount
                    : issueCount}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="zones">
        {project.zones.map((zone) => {
          const allZoneItems = allItems.filter((item) => item.zoneId === zone.id)
          const zoneItems = filteredItems.filter((item) => item.zoneId === zone.id)
          if (zoneItems.length === 0) return null
          return (
            <ZoneBlock
              key={zone.id}
              zone={zone}
              items={zoneItems}
              completedCount={
                allZoneItems.filter((item) => isComplete(item.status)).length
              }
              totalCount={allZoneItems.length}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          )
        })}
        {filteredItems.length === 0 && (
          <div className="empty-checklist">
            <Icon name="search" size={22} />
            <strong>没有匹配的检查项</strong>
            <span>尝试更换筛选条件或清空搜索词。</span>
          </div>
        )}
      </div>
    </section>
  )
}

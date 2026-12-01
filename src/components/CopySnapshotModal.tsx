import { useEffect, useMemo, useState } from 'react'
import { SEVERITY_META, STATUS_META } from '../data/project'
import {
  getCopyCandidates,
  isCopyable,
  type CopyCandidate,
} from '../lib/snapshots'
import type { ChecklistItem, Snapshot } from '../types'
import { Icon } from './Icon'

interface CopySnapshotModalProps {
  open: boolean
  snapshots: Snapshot[]
  baseItems: ChecklistItem[]
  draftItems: ChecklistItem[]
  activeBaseId: string
  initialSourceId?: string
  copying: boolean
  onClose: () => void
  onConfirm: (sourceId: string, itemIds: string[]) => void
}

function candidateReason(candidate: CopyCandidate): string {
  if (candidate.state === 'modified') return '工作区已修改'
  if (candidate.state === 'synced') return '内容相同'
  if (candidate.state === 'missing') return '可恢复'
  return '未改动'
}

export function CopySnapshotModal({
  open,
  snapshots,
  baseItems,
  draftItems,
  activeBaseId,
  initialSourceId,
  copying,
  onClose,
  onConfirm,
}: CopySnapshotModalProps) {
  const defaultSource =
    snapshots.find(
      (snapshot) => snapshot.id === initialSourceId,
    )?.id ??
    [...snapshots]
      .reverse()
      .find((snapshot) => snapshot.id !== activeBaseId)?.id ??
    snapshots[0]?.id
  const [sourceId, setSourceId] = useState(defaultSource ?? '')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const source = snapshots.find((snapshot) => snapshot.id === sourceId)
  const candidates = useMemo(
    () => getCopyCandidates(source?.items ?? [], draftItems, baseItems),
    [baseItems, draftItems, source],
  )

  useEffect(() => {
    if (!open) return
    const sourceSnapshot =
      snapshots.find((snapshot) => snapshot.id === initialSourceId) ??
      [...snapshots]
        .reverse()
        .find((snapshot) => snapshot.id !== activeBaseId) ??
      snapshots[0]
    if (sourceSnapshot) setSourceId(sourceSnapshot.id)
  }, [activeBaseId, initialSourceId, open, snapshots])

  useEffect(() => {
    if (!source) {
      setSelected(new Set())
      return
    }
    const next = new Set(
      getCopyCandidates(source.items, draftItems, baseItems)
        .filter(isCopyable)
        .map((candidate) => candidate.item.id),
    )
    setSelected(next)
  }, [baseItems, draftItems, source])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !copying) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [copying, onClose, open])

  if (!open) return null

  const selectable = candidates.filter(isCopyable)
  const allSelected =
    selectable.length > 0 && selectable.every(({ item }) => selected.has(item.id))

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="modal-layer" role="presentation">
      <button
        type="button"
        className="modal-backdrop"
        onClick={onClose}
        aria-label="关闭复制快照对话框"
      />
      <section
        className="modal-card copy-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-snapshot-title"
      >
        <div className="modal-head">
          <div className="modal-icon copy">
            <Icon name="copy" size={20} />
          </div>
          <div>
            <span className="panel-kicker">SAFE SNAPSHOT COPY</span>
            <h3 id="copy-snapshot-title">从历史快照复制</h3>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="关闭"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <p className="modal-description">
          仅复制当前工作副本中尚未改动的检查项。已编辑项会被锁定，避免覆盖现场记录。
        </p>

        <div className="source-picker">
          <label htmlFor="source-snapshot">源快照</label>
          <div className="select-wrap">
            <select
              id="source-snapshot"
              value={sourceId}
              autoFocus
              onChange={(event) => setSourceId(event.target.value)}
            >
              {[...snapshots].reverse().map((snapshot) => (
                <option key={snapshot.id} value={snapshot.id}>
                  V{String(snapshot.version).padStart(2, '0')} · {snapshot.label}
                  {snapshot.id === activeBaseId ? '（当前基线）' : ''}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" size={15} />
          </div>
          {source && (
            <span className="source-note">
              <Icon name="lock" size={12} />
              {new Intl.DateTimeFormat('zh-CN', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date(source.createdAt))}
              · 源快照只读
            </span>
          )}
        </div>

        <div className="copy-list-head">
          <span>{candidates.length} 个检查项</span>
          <button
            type="button"
            className="text-button"
            onClick={() =>
              setSelected(
                allSelected
                  ? new Set()
                  : new Set(selectable.map(({ item }) => item.id)),
              )
            }
            disabled={selectable.length === 0}
          >
            {allSelected ? '取消全选' : '全选未改动项'}
          </button>
        </div>

        <div className="copy-list">
          {candidates.map((candidate) => {
            const copyable = isCopyable(candidate)
            const checked = selected.has(candidate.item.id)
            return (
              <label
                key={candidate.item.id}
                className={`copy-row ${!copyable ? 'is-locked' : ''} ${
                  checked ? 'is-checked' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!copyable || copying}
                  onChange={() => toggle(candidate.item.id)}
                />
                <span className="copy-checkbox">
                  {checked && <Icon name="check" size={12} />}
                </span>
                <span className="copy-main">
                  <strong>{candidate.item.title}</strong>
                  <span>
                    <span
                      className={`severity-chip ${SEVERITY_META[candidate.item.severity].tone}`}
                    >
                      {SEVERITY_META[candidate.item.severity].shortLabel}
                    </span>
                    <span className={`mini-status ${STATUS_META[candidate.item.status].tone}`}>
                      {STATUS_META[candidate.item.status].label}
                    </span>
                    {candidate.attachmentCount > 0 && (
                      <span className="copy-attachments">
                        <Icon name="paperclip" size={11} />
                        {candidate.attachmentCount} 个附件
                      </span>
                    )}
                  </span>
                </span>
                <span className={`copy-state ${candidate.state}`}>
                  {candidateReason(candidate)}
                </span>
              </label>
            )
          })}
        </div>

        <div className="copy-safety">
          <Icon name="shield" size={16} />
          <div>
            <strong>引用完整性保护</strong>
            <span>
              只会复制可读取的附件文件，并为目标工作副本生成新引用。缺失文件将被跳过，不会写入悬空路径。
            </span>
          </div>
        </div>

        <div className="modal-actions">
          <span className="selection-summary">已选择 {selected.size} 项</span>
          <button type="button" className="button ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            disabled={selected.size === 0 || copying || !source}
            onClick={() => onConfirm(sourceId, [...selected])}
          >
            <Icon name={copying ? 'history' : 'copy'} size={16} />
            {copying ? '正在校验附件…' : `复制 ${selected.size} 项`}
          </button>
        </div>
      </section>
    </div>
  )
}

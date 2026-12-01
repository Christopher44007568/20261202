import { useEffect, useState } from 'react'
import type { Snapshot } from '../types'
import { Icon } from './Icon'

interface SaveSnapshotModalProps {
  open: boolean
  snapshots: Snapshot[]
  changed: number
  total: number
  attachments: number
  saving: boolean
  onClose: () => void
  onSave: (label: string, note: string) => void
}

export function SaveSnapshotModal({
  open,
  snapshots,
  changed,
  total,
  attachments,
  saving,
  onClose,
  onSave,
}: SaveSnapshotModalProps) {
  const nextVersion =
    snapshots.reduce((max, snapshot) => Math.max(max, snapshot.version), 0) + 1
  const [label, setLabel] = useState(`现场复核 · V${nextVersion}`)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (open) {
      setLabel(`现场复核 · V${nextVersion}`)
      setNote('')
    }
  }, [open, nextVersion])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open, saving])

  if (!open) return null

  return (
    <div className="modal-layer" role="presentation">
      <button
        type="button"
        className="modal-backdrop"
        onClick={onClose}
        aria-label="关闭保存快照对话框"
      />
      <section
        className="modal-card save-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-snapshot-title"
      >
        <div className="modal-head">
          <div className="modal-icon">
            <Icon name="shield" size={20} />
          </div>
          <div>
            <span className="panel-kicker">IMMUTABLE SNAPSHOT</span>
            <h3 id="save-snapshot-title">保存审查快照</h3>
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
          快照会冻结当前检查结果与附件索引。保存后原快照仍可追溯，后续修改只会写入新的工作副本。
        </p>

        <div className="snapshot-summary">
          <div>
            <span>新版本</span>
            <strong>V{String(nextVersion).padStart(2, '0')}</strong>
          </div>
          <div>
            <span>检查项</span>
            <strong>{total}</strong>
          </div>
          <div>
            <span>待保存变更</span>
            <strong>{changed}</strong>
          </div>
          <div>
            <span>附件引用</span>
            <strong>{attachments}</strong>
          </div>
        </div>

        <label className="form-field">
          <span>快照名称</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={40}
            autoFocus
          />
        </label>
        <label className="form-field">
          <span>审查备注 <small>选填</small></span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="记录本轮复核范围、参与人员或遗留事项…"
          />
        </label>

        <div className="modal-safety-note">
          <Icon name="lock" size={15} />
          <span>
            保存时将为每个附件建立新的本地文件引用；不可读取的文件会被移除并提示，不会产生悬空引用。
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="button ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            disabled={!label.trim() || saving}
            onClick={() => onSave(label.trim(), note.trim())}
          >
            <Icon name={saving ? 'history' : 'shield'} size={16} />
            {saving ? '正在封存…' : '保存并封存'}
          </button>
        </div>
      </section>
    </div>
  )
}

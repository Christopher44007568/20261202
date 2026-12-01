import { useEffect, useId, useRef, useState } from 'react'
import { SEVERITY_META, STATUS_META } from '../data/project'
import { readAttachmentBlob } from '../lib/storage'
import type {
  AttachmentRef,
  ChecklistItem,
  CheckStatus,
  Severity,
  Zone,
} from '../types'
import { Icon } from './Icon'

interface InspectorPanelProps {
  item?: ChecklistItem
  zone?: Zone
  itemCode: string
  baselineItem?: ChecklistItem
  uploading: boolean
  onUpdate: (patch: Partial<ChecklistItem>) => void
  onAddFiles: (files: File[]) => void
  onRemoveAttachment: (attachmentId: string) => void
}

const statusOptions: {
  value: CheckStatus
  label: string
  icon: 'check' | 'alert' | 'eye' | 'x'
}[] = [
  { value: 'pass', label: '符合', icon: 'check' },
  { value: 'issue', label: '有问题', icon: 'alert' },
  { value: 'pending', label: '待检查', icon: 'eye' },
  { value: 'na', label: '不适用', icon: 'x' },
]

const severityOptions: Severity[] = ['blocker', 'major', 'minor', 'advice']

function formatSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function AttachmentCard({
  attachment,
  onRemove,
}: {
  attachment: AttachmentRef
  onRemove: () => void
}) {
  const [url, setUrl] = useState(attachment.assetPath ?? '')
  const [preview, setPreview] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (attachment.assetPath) {
      setUrl(attachment.assetPath)
      return
    }
    let objectUrl = ''
    let active = true
    readAttachmentBlob(attachment).then((blob) => {
      if (!active || !blob) {
        setFailed(true)
        return
      }
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attachment])

  return (
    <>
      <div className="attachment-card">
        <button
          type="button"
          className="attachment-preview"
          onClick={() => setPreview(true)}
          aria-label={`预览附件 ${attachment.name}`}
        >
          {url && !failed ? (
            <img src={url} alt="" onError={() => setFailed(true)} />
          ) : (
            <span className="attachment-fallback">
              <Icon name="file" size={24} />
            </span>
          )}
          <span className="preview-hint">
            <Icon name="eye" size={13} />
            预览
          </span>
        </button>
        <div className="attachment-info">
          <span className="attachment-file-icon">
            <Icon name="image" size={15} />
          </span>
          <div>
            <strong>{attachment.name}</strong>
            <span>
              {formatSize(attachment.size)} · 已存本机
            </span>
          </div>
          <button
            type="button"
            className="attachment-remove"
            onClick={onRemove}
            aria-label={`移除附件 ${attachment.name}`}
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      </div>

      {preview && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`附件预览：${attachment.name}`}
        >
          <button
            type="button"
            className="lightbox-backdrop"
            onClick={() => setPreview(false)}
            aria-label="关闭附件预览"
          />
          <div className="lightbox-content">
            <div className="lightbox-head">
              <div>
                <strong>{attachment.name}</strong>
                <span>
                  {formatSize(attachment.size)} · 原图预览
                </span>
              </div>
              <button
                type="button"
                className="icon-button inverse"
                onClick={() => setPreview(false)}
                aria-label="关闭预览"
                autoFocus
              >
                <Icon name="x" size={18} />
              </button>
            </div>
            {url && !failed ? (
              <img src={url} alt={attachment.name} />
            ) : (
              <div className="lightbox-error">附件文件不可读取</div>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export function InspectorPanel({
  item,
  zone,
  itemCode,
  baselineItem,
  uploading,
  onUpdate,
  onAddFiles,
  onRemoveAttachment,
}: InspectorPanelProps) {
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const changed =
    Boolean(item && baselineItem) &&
    (item?.notes !== baselineItem?.notes ||
      item?.status !== baselineItem?.status ||
      item?.severity !== baselineItem?.severity ||
      item?.attachments.length !== baselineItem?.attachments.length)

  if (!item) {
    return (
      <aside className="inspector-panel empty-inspector">
        <Icon name="clipboard" size={28} />
        <strong>选择一项检查</strong>
        <span>在左侧清单中选择检查项，查看标准并记录现场证据。</span>
      </aside>
    )
  }

  const handleFiles = (files: FileList | null) => {
    if (!files?.length) return
    onAddFiles(Array.from(files))
  }

  return (
    <aside className="inspector-panel" aria-label="检查详情">
      <div className="inspector-scroll">
        <div className="inspector-head">
          <div className="inspector-code">
            <span>{zone?.code ?? 'IN'}</span>
            {itemCode}
          </div>
          <div className="inspector-head-actions">
            {changed && <span className="edited-pill">已修改</span>}
            <button type="button" className="icon-button tiny" aria-label="更多操作">
              <Icon name="more" size={17} />
            </button>
          </div>
        </div>

        <h3>{item.title}</h3>
        <p className="inspector-description">{item.description}</p>
        <div className="standard-chip">
          <Icon name="file" size={13} />
          {item.standard}
        </div>

        <div className="field-group">
          <label className="field-label">检查结论</label>
          <div className="status-segment" role="group" aria-label="检查结论">
            {statusOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`${STATUS_META[option.value].tone} ${
                  item.status === option.value ? 'is-active' : ''
                }`}
                onClick={() => onUpdate({ status: option.value })}
                aria-pressed={item.status === option.value}
              >
                <Icon name={option.icon} size={14} />
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-group">
          <div className="field-label-row">
            <label className="field-label">严重程度</label>
            <span>影响通行或安全时优先标记</span>
          </div>
          <div className="severity-options" role="group" aria-label="严重程度">
            {severityOptions.map((severity) => {
              const meta = SEVERITY_META[severity]
              return (
                <button
                  key={severity}
                  type="button"
                  className={`${meta.tone} ${item.severity === severity ? 'is-active' : ''}`}
                  onClick={() => onUpdate({ severity })}
                  aria-pressed={item.severity === severity}
                >
                  <span />
                  {meta.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="field-group">
          <div className="field-label-row">
            <label className="field-label" htmlFor="inspection-notes">
              现场记录
            </label>
            <span className="autosave-label">
              <span className="status-pulse" />
              自动保存
            </span>
          </div>
          <textarea
            id="inspection-notes"
            rows={5}
            value={item.notes}
            onChange={(event) => onUpdate({ notes: event.target.value })}
            placeholder="记录测量值、现场状况和整改建议…"
          />
          <span className="field-hint">{item.notes.length} / 600 字符</span>
        </div>

        <div className="field-group evidence-group">
          <div className="field-label-row">
            <label className="field-label">
              证据附件
              <span className="count-badge">{item.attachments.length}</span>
            </label>
            <button
              type="button"
              className="text-button"
              onClick={() => fileInputRef.current?.click()}
            >
              <Icon name="plus" size={13} />
              添加
            </button>
            <input
              id={inputId}
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept="image/*,.pdf"
              multiple
              onChange={(event) => {
                handleFiles(event.target.files)
                event.target.value = ''
              }}
            />
          </div>

          <div className="attachment-grid">
            {item.attachments.map((attachment) => (
              <AttachmentCard
                key={attachment.id}
                attachment={attachment}
                onRemove={() => onRemoveAttachment(attachment.id)}
              />
            ))}
            <button
              type="button"
              className={`upload-drop ${dragging ? 'is-dragging' : ''} ${
                uploading ? 'is-uploading' : ''
              }`}
              onClick={() => fileInputRef.current?.click()}
              aria-label="拖入或选择证据附件"
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                handleFiles(event.dataTransfer.files)
              }}
            >
              <span className="upload-icon">
                <Icon name={uploading ? 'history' : 'upload'} size={17} />
              </span>
              <span>
                <strong>{uploading ? '正在写入本机…' : '拖入或选择文件'}</strong>
                <small>JPG、PNG、PDF · 单个 10 MB 内</small>
              </span>
            </button>
          </div>

          <div className="attachment-note">
            <Icon name="shield" size={14} />
            附件仅保存在当前设备，复制快照时会重新建立文件引用。
          </div>
        </div>
      </div>

      <div className="inspector-footer">
        <span className="inspector-owner">
          <span className="avatar mini">{item.assignee.slice(-2)}</span>
          {item.assignee}
        </span>
        <span>
          <Icon name="lock" size={12} />
          快照封存后不可修改
        </span>
      </div>
    </aside>
  )
}

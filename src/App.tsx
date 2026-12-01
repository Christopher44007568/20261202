import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChecklistPanel } from './components/ChecklistPanel'
import { CopySnapshotModal } from './components/CopySnapshotModal'
import { Icon } from './components/Icon'
import { InspectorPanel } from './components/InspectorPanel'
import { SaveSnapshotModal } from './components/SaveSnapshotModal'
import { Sidebar } from './components/Sidebar'
import { Toast, type ToastMessage } from './components/Toast'
import { WorkspaceHeader } from './components/WorkspaceHeader'
import { PROJECT } from './data/project'
import {
  cloneItem,
  cloneItems,
  copyItemsSafely,
  createId,
  createSnapshotFromDraft,
  itemsEqual,
} from './lib/snapshots'
import {
  cloneAttachmentsToSnapshot,
  loadState,
  putEvidenceBlob,
  saveState,
} from './lib/storage'
import type {
  AttachmentRef,
  ChecklistItem,
  DraftSnapshot,
  Snapshot,
} from './types'

const MAX_FILE_SIZE = 10 * 1024 * 1024

function countDraftChanges(draftItems: ChecklistItem[], baseItems: ChecklistItem[]) {
  const baseById = new Map(baseItems.map((item) => [item.id, item]))
  const currentIds = new Set(draftItems.map((item) => item.id))
  const changed = draftItems.filter((item) => {
    const baseline = baseById.get(item.id)
    return !baseline || !itemsEqual(item, baseline)
  }).length
  const removed = baseItems.filter((item) => !currentIds.has(item.id)).length
  return changed + removed
}

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function App() {
  const [initialState] = useState(() => loadState())
  const [snapshots, setSnapshots] = useState<Snapshot[]>(initialState.snapshots)
  const [draft, setDraft] = useState<DraftSnapshot>(initialState.draft)
  const [selectedId, setSelectedId] = useState('restroom-grab-bars')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copying, setCopying] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [copySourceId, setCopySourceId] = useState<string | undefined>()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveState({ snapshots, draft })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [draft, snapshots])

  const showToast = useCallback(
    (tone: ToastMessage['tone'], title: string, description?: string) => {
      setToast({ id: Date.now(), tone, title, description })
    },
    [],
  )

  const baseSnapshot = snapshots.find(
    (snapshot) => snapshot.id === draft.baseSnapshotId,
  )
  const baseItems = baseSnapshot?.items ?? []
  const draftChanged = useMemo(
    () => countDraftChanges(draft.items, baseItems),
    [baseItems, draft.items],
  )

  const selectedItem = draft.items.find((item) => item.id === selectedId)
  const selectedZone = PROJECT.zones.find(
    (zone) => zone.id === selectedItem?.zoneId,
  )
  const zoneItems = draft.items.filter(
    (item) => item.zoneId === selectedItem?.zoneId,
  )
  const itemIndex = zoneItems.findIndex((item) => item.id === selectedItem?.id)
  const itemCode = `${String(itemIndex + 1).padStart(2, '0')} / ${zoneItems.length}` 
  const baselineItem = baseItems.find((item) => item.id === selectedId)

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('zh-CN')
    if (!query) return draft.items
    return draft.items.filter((item) =>
      [item.title, item.description, item.standard, item.notes, item.assignee]
        .join(' ')
        .toLocaleLowerCase('zh-CN')
        .includes(query),
    )
  }, [draft.items, search])

  const done = draft.items.filter((item) => item.status !== 'pending').length
  const issues = draft.items.filter((item) => item.status === 'issue').length
  const blockers = draft.items.filter(
    (item) => item.status === 'issue' && item.severity === 'blocker',
  ).length
  const attachmentCount = draft.items.reduce(
    (total, item) => total + item.attachments.length,
    0,
  )

  const updateItem = useCallback(
    (itemId: string, patch: Partial<ChecklistItem>) => {
      const now = new Date().toISOString()
      setDraft((current) => ({
        ...current,
        updatedAt: now,
        items: current.items.map((item) =>
          item.id === itemId
            ? {
                ...cloneItem(item),
                ...patch,
                updatedAt: now,
              }
            : item,
        ),
      }))
    },
    [],
  )

  const removeAttachment = useCallback(
    (attachmentId: string) => {
      if (!selectedItem) return
      updateItem(selectedItem.id, {
        attachments: selectedItem.attachments.filter(
          (attachment) => attachment.id !== attachmentId,
        ),
      })
      showToast('info', '已从工作副本移除附件', '原快照中的文件仍保持可用。')
    },
    [selectedItem, showToast, updateItem],
  )

  const addFiles = useCallback(
    async (files: File[]) => {
      if (!selectedItem || files.length === 0) return
      const invalid = files.find(
        (file) =>
          file.size > MAX_FILE_SIZE ||
          (!file.type.startsWith('image/') && file.type !== 'application/pdf'),
      )
      if (invalid) {
        showToast(
          'error',
          '无法添加该文件',
          '仅支持 10 MB 以内的图片或 PDF 文件。',
        )
        return
      }

      setUploading(true)
      const itemId = selectedItem.id
      const created: AttachmentRef[] = []
      let failed = 0
      try {
        for (const file of files) {
          const id = createId('evidence')
          try {
            await putEvidenceBlob(id, file)
            created.push({
              id,
              name: file.name,
              mime: file.type || 'application/octet-stream',
              size: file.size,
              createdAt: new Date().toISOString(),
              snapshotId: draft.id,
              source: 'upload',
            })
          } catch {
            failed += 1
          }
        }

        if (created.length > 0) {
          updateItem(itemId, {
            attachments: [
              ...(draft.items.find((item) => item.id === itemId)?.attachments ??
                []),
              ...created,
            ],
          })
        }
        if (failed > 0) {
          showToast(
            'error',
            `${failed} 个文件写入失败`,
            '请检查本机存储空间后重试；未写入的文件不会产生引用。',
          )
        } else {
          showToast(
            'success',
            `已添加 ${created.length} 个证据附件`,
            '文件已离线写入本机。',
          )
        }
      } finally {
        setUploading(false)
      }
    },
    [draft.id, draft.items, selectedItem, showToast, updateItem],
  )

  const handleSaveSnapshot = async (label: string, note: string) => {
    setSaving(true)
    try {
      const result = await createSnapshotFromDraft({
        draft,
        snapshots,
        label,
        note,
        cloneAttachments: cloneAttachmentsToSnapshot,
      })
      setSnapshots((current) => [...current, result.snapshot])
      setDraft({
        id: createId('draft'),
        baseSnapshotId: result.snapshot.id,
        label: `现场复核 · V${result.snapshot.version} 工作副本`,
        updatedAt: new Date().toISOString(),
        items: cloneItems(result.snapshot.items),
      })
      setSaveOpen(false)
      showToast(
        'success',
        `V${String(result.snapshot.version).padStart(2, '0')} 快照已封存`,
        result.missingAttachmentCount > 0
          ? `${result.missingAttachmentCount} 个不可读取附件已跳过，未写入悬空引用。`
          : '检查结果与附件引用已写入本机。',
      )
    } catch {
      showToast('error', '快照保存失败', '请确认浏览器允许本地存储后重试。')
    } finally {
      setSaving(false)
    }
  }

  const handleCopySnapshot = async (sourceId: string, itemIds: string[]) => {
    const source = snapshots.find((snapshot) => snapshot.id === sourceId)
    if (!source) return
    setCopying(true)
    try {
      const result = await copyItemsSafely({
        sourceItems: source.items,
        targetItems: draft.items,
        baseItems,
        selectedIds: itemIds,
        targetSnapshotId: draft.id,
        cloneAttachments: cloneAttachmentsToSnapshot,
      })
      setDraft((current) => ({
        ...current,
        updatedAt: new Date().toISOString(),
        items: result.items,
      }))
      setCopyOpen(false)

      if (result.copiedItemCount === 0) {
        showToast('info', '没有可复制的检查项', '已编辑项不会被覆盖。')
        return
      }
      const missingText =
        result.missingAttachmentCount > 0
          ? `；${result.missingAttachmentCount} 个失效附件已跳过`
          : ''
      showToast(
        'success',
        `已复制 ${result.copiedItemCount} 个未变检查项`,
        `重建 ${result.copiedAttachmentCount} 个附件引用${missingText}。源快照保持不变。`,
      )
    } catch {
      showToast('error', '复制失败', '附件校验未完成，工作副本未被修改。')
    } finally {
      setCopying(false)
    }
  }

  const handleExport = () => {
    downloadJson(`无障碍审查_${PROJECT.venue}_${PROJECT.date}.json`, {
      exportedAt: new Date().toISOString(),
      project: PROJECT,
      currentDraft: draft,
      immutableSnapshots: snapshots,
    })
    showToast('success', '审查报告已导出', '包含当前工作副本与全部历史快照。')
  }

  const openCopy = (sourceId?: string) => {
    setCopySourceId(sourceId)
    setCopyOpen(true)
  }

  return (
    <div className="app-shell">
      <Sidebar
        project={PROJECT}
        snapshots={snapshots}
        draft={draft}
        draftChanged={draftChanged}
        onSaveSnapshot={() => setSaveOpen(true)}
        onCopySnapshot={openCopy}
      />

      <main className="main-workspace">
        <WorkspaceHeader
          project={PROJECT}
          done={done}
          total={draft.items.length}
          issues={issues}
          blockers={blockers}
          attachments={attachmentCount}
          changed={draftChanged}
          search={search}
          onSearch={setSearch}
          onSave={() => setSaveOpen(true)}
          onCopy={() => openCopy()}
          onExport={handleExport}
        />

        <div className="workspace-grid">
          <ChecklistPanel
            project={PROJECT}
            items={filteredItems}
            allItems={draft.items}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
          <InspectorPanel
            item={selectedItem}
            zone={selectedZone}
            itemCode={itemCode}
            baselineItem={baselineItem}
            uploading={uploading}
            onUpdate={(patch) => {
              if (selectedItem) updateItem(selectedItem.id, patch)
            }}
            onAddFiles={addFiles}
            onRemoveAttachment={removeAttachment}
          />
        </div>

        <footer className="workspace-footer">
          <span>
            <Icon name="shield" size={13} />
            工作副本自动保存 · 已封存快照不可变
          </span>
          <span>
            <span className="status-pulse" />
            离线可用 · 上次保存{' '}
            {new Intl.DateTimeFormat('zh-CN', {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(draft.updatedAt))}
          </span>
        </footer>
      </main>

      <SaveSnapshotModal
        open={saveOpen}
        snapshots={snapshots}
        changed={draftChanged}
        total={draft.items.length}
        attachments={attachmentCount}
        saving={saving}
        onClose={() => !saving && setSaveOpen(false)}
        onSave={handleSaveSnapshot}
      />
      <CopySnapshotModal
        open={copyOpen}
        snapshots={snapshots}
        baseItems={baseItems}
        draftItems={draft.items}
        activeBaseId={draft.baseSnapshotId}
        initialSourceId={copySourceId}
        copying={copying}
        onClose={() => !copying && setCopyOpen(false)}
        onConfirm={handleCopySnapshot}
      />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}

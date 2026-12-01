import { useState } from 'react';
import type { DeviceTab, Evidence, FileRecord } from '../core/types';

interface Props {
  evidence: Evidence[];
  tabs: DeviceTab[];
  files: Record<string, FileRecord>;
  availableBlobIds: ReadonlySet<string>;
  onEdit: (evidenceId: string, patch: Partial<Evidence>) => void;
  onDelete: (evidenceId: string) => void;
}

export function EvidenceList({
  evidence,
  tabs,
  files,
  availableBlobIds,
  onEdit,
  onDelete,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);

  if (evidence.length === 0) {
    return <p className="hint">当前设备标签页还没有证据，先在上方新增一条。</p>;
  }

  return (
    <section className="card">
      <h2>证据列表（{evidence.length}）</h2>
      <ul className="evidence-list">
        {evidence.map((item) => {
          const tab = tabs.find((candidate) => candidate.id === item.deviceTabId);
          const editing = editingId === item.id;
          return (
            <li key={item.id} className="evidence-item">
              {editing ? (
                <EvidenceEditor
                  item={item}
                  onSave={(patch) => {
                    onEdit(item.id, patch);
                    setEditingId(null);
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <div className="evidence-head">
                    <strong>{item.title}</strong>
                    <span className="badge">{tab?.name ?? '未知标签页'}</span>
                    <span className="spacer" />
                    <button type="button" className="text-button" onClick={() => setEditingId(item.id)}>
                      编辑
                    </button>
                    <button type="button" className="text-button danger" onClick={() => onDelete(item.id)}>
                      删除
                    </button>
                  </div>
                  <p className="evidence-desc">{item.description}</p>
                  <ul className="chip-list">
                    {item.attachmentIds.map((fileId) => {
                      const record = files[fileId];
                      const missing = !availableBlobIds.has(fileId);
                      return (
                        <li key={fileId} className={`chip ${missing ? 'chip-danger' : ''}`}>
                          {record?.fileName ?? fileId.slice(0, 12)}
                          {missing && '（附件缺失）'}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EvidenceEditor({
  item,
  onSave,
  onCancel,
}: {
  item: Evidence;
  onSave: (patch: Partial<Evidence>) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);
  return (
    <div className="editor">
      <input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="证据标题" />
      <textarea
        rows={3}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        aria-label="证据说明"
      />
      <div className="row-end">
        <button type="button" className="text-button" onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className="primary-button small"
          onClick={() => onSave({ title, description })}
          disabled={!title.trim() || !description.trim()}
        >
          保存
        </button>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import type { FileRecord } from '../core/types';

interface Props {
  files: Record<string, FileRecord>;
  onUpload: (file: File) => Promise<{ record: FileRecord; duplicated: boolean }>;
  onSubmit: (input: { title: string; description: string; attachmentIds: string[] }) => void;
}

export function EvidenceForm({ files, onUpload, onSubmit }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentIds, setAttachmentIds] = useState<string[]>([]);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(selected: FileList | null) {
    if (!selected || selected.length === 0) return;
    setBusy(true);
    setUploadMessage(null);
    const collected: string[] = [];
    let duplicatedCount = 0;
    for (const file of Array.from(selected)) {
      const result = await onUpload(file);
      collected.push(result.record.id);
      if (result.duplicated) duplicatedCount += 1;
    }
    setAttachmentIds((previous) => Array.from(new Set([...previous, ...collected])));
    setUploadMessage(
      duplicatedCount > 0
        ? `已加入 ${collected.length} 个引用，其中 ${duplicatedCount} 个为同一文件的重复引用（仅存一份）`
        : `已加入 ${collected.length} 个附件引用`,
    );
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
  }

  function submit() {
    if (!title.trim() || !description.trim()) return;
    onSubmit({ title, description, attachmentIds });
    setTitle('');
    setDescription('');
    setAttachmentIds([]);
    setUploadMessage(null);
  }

  return (
    <section className="card">
      <h2>新增证据说明</h2>
      <label className="field">
        <span>证据标题</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：采购审批留痕" />
      </label>
      <label className="field">
        <span>证据说明</span>
        <textarea
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="记录合规要点、采集过程、责任人等"
        />
      </label>
      <div className="field">
        <span>文件引用（本地选取，按内容哈希去重）</span>
        <input
          ref={inputRef}
          type="file"
          multiple
          onChange={(event) => void handleFiles(event.target.files)}
        />
        {busy && <p className="hint">正在本地计算哈希…</p>}
        {uploadMessage && <p className="hint success">{uploadMessage}</p>}
      </div>
      {attachmentIds.length > 0 && (
        <ul className="chip-list">
          {attachmentIds.map((id) => {
            const record = files[id];
            return (
              <li key={id} className="chip">
                {record?.fileName ?? id}
                <button
                  type="button"
                  className="chip-remove"
                  onClick={() => setAttachmentIds((previous) => previous.filter((item) => item !== id))}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className="primary-button"
        disabled={!title.trim() || !description.trim() || busy}
        onClick={submit}
      >
        添加到当前设备标签页
      </button>
    </section>
  );
}

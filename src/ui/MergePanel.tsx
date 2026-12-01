import { useMemo, useRef, useState } from 'react';
import type {
  ConflictResolution,
  MergeResult,
  ParsedPackage,
  ValidationReport,
  WorkspaceState,
} from '../core/types';
import { parsePackage } from '../core/packageIO';
import { validatePackage } from '../core/validation';
import { applyResolutions, mergePackages } from '../core/merge';
import { buildManifest } from '../core/workspace';
import { blockingReasons } from '../core/conflictGate';

interface Props {
  state: WorkspaceState;
  blobs: Map<string, Uint8Array>;
  onMerged: (next: WorkspaceState, mergedBlobs: Map<string, Uint8Array>) => Promise<void>;
}

export function MergePanel({ state, blobs, onMerged }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedPackage | null>(null);
  const [importReport, setImportReport] = useState<ValidationReport | null>(null);
  const [merge, setMerge] = useState<MergeResult | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, ConflictResolution>>({});
  const [error, setError] = useState<string | null>(null);
  const [lastMergeReport, setLastMergeReport] = useState<ValidationReport | null>(null);

  const localSide = useMemo(
    () => ({ manifest: buildManifest(state), blobs }),
    [state, blobs],
  );

  async function handleImport(file: File | undefined) {
    if (!file) return;
    setError(null);
    setMerge(null);
    setResolutions({});
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await parsePackage(bytes);
      const report = validatePackage(result.manifest, new Set(result.blobs.keys()));
      setParsed(result);
      setImportReport(report);
    } catch (caught) {
      setParsed(null);
      setImportReport(null);
      setError((caught as Error).message);
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  function runMerge() {
    if (!parsed) return;
    setError(null);
    const result = mergePackages(localSide, { manifest: parsed.manifest, blobs: parsed.blobs });
    setMerge(result);
    setResolutions({});
  }

  function choose(evidenceId: string, resolution: ConflictResolution) {
    if (!merge || !parsed) return;
    const nextResolutions = { ...resolutions, [evidenceId]: resolution };
    setResolutions(nextResolutions);
    setMerge(applyResolutions(merge, localSide, { manifest: parsed.manifest, blobs: parsed.blobs }, nextResolutions));
  }

  async function confirmMerge() {
    if (!merge || !merge.resolved) return;
    const validation = validatePackage(merge.manifest, new Set(merge.blobs.keys()));
    if (validation.status !== 'complete') {
      setError(`合并结果未通过完整性校验：${blockingReasons(validation, null).join('；')}`);
      return;
    }
    const next: WorkspaceState = {
      ...state,
      workspaceId: state.workspaceId,
      deviceTabs: merge.manifest.deviceTabs,
      files: Object.fromEntries(merge.manifest.files.map((file) => [file.id, file])),
      evidence: merge.manifest.evidence,
      updatedAt: new Date().toISOString(),
    };
    await onMerged(next, merge.blobs);
    setLastMergeReport(validation);
    setParsed(null);
    setImportReport(null);
    setMerge(null);
    setResolutions({});
  }

  return (
    <section className="card">
      <h2>合并另一标签页的证据包</h2>
      <input
        ref={inputRef}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        onChange={(event) => void handleImport(event.target.files?.[0])}
      />
      {error && <p className="hint danger">导入失败：{error}</p>}

      {importReport && parsed && (
        <div className="report-block">
          <h3>
            导入包校验：
            <span className={importReport.status === 'complete' ? 'ok-text' : 'danger-text'}>
              {importReport.status === 'complete' ? ' 完整' : ' 不完整'}
            </span>
          </h3>
          <p className="hint">
            证据 {parsed.manifest.evidence.length} 条，附件 {parsed.blobs.size} 个；
            缺失附件 {importReport.missingAttachments.length} 项，摘要失配{' '}
            {importReport.summaryMismatches.length} 项，结构问题 {importReport.structuralErrors.length} 项。
          </p>
          {importReport.missingAttachments.length > 0 && (
            <ul className="issue-list">
              {importReport.missingAttachments.map((item) => (
                <li key={item.fileId}>缺失附件：{item.detail}</li>
              ))}
            </ul>
          )}
          {importReport.summaryMismatches.map((item) => (
            <p key={item.field} className="hint danger">
              摘要失配：{item.field} 声明 {item.expected} / 实际 {item.actual}
            </p>
          ))}
          <button type="button" className="secondary-button" onClick={runMerge}>
            开始合并（重复内容自动去重）
          </button>
        </div>
      )}

      {merge && (
        <MergePreview
          merge={merge}
          resolutions={resolutions}
          onChoose={choose}
          onConfirm={() => void confirmMerge()}
        />
      )}
      {lastMergeReport && (
        <p className="hint success">
          合并已写入本地工作区，校验状态：{lastMergeReport.status}（证据{' '}
          {lastMergeReport.recomputedSummary.evidenceCount} 条、附件{' '}
          {lastMergeReport.recomputedSummary.attachmentCount} 个）
        </p>
      )}
    </section>
  );
}

function MergePreview({
  merge,
  resolutions,
  onChoose,
  onConfirm,
}: {
  merge: MergeResult;
  resolutions: Record<string, ConflictResolution>;
  onChoose: (evidenceId: string, resolution: ConflictResolution) => void;
  onConfirm: () => void;
}) {
  const { report } = merge;
  return (
    <div className="report-block">
      <h3>合并预览</h3>
      <p className="hint">
        重复附件去重 {report.deduplicatedFileCount} 个；重复证据合并 {report.duplicatedEvidenceCount} 条；
        待裁决冲突 {report.conflicts.length} 个。
      </p>
      {report.notes.length > 0 && (
        <ul className="issue-list">
          {report.notes.map((note, index) => (
            <li key={index}>{note.message}</li>
          ))}
        </ul>
      )}
      {report.conflicts.map((conflict) => (
        <div key={conflict.evidenceId} className="conflict">
          <p className="conflict-title">
            {conflict.kind === 'description' ? '说明冲突' : '附件冲突'}：{conflict.message}
          </p>
          <div className="conflict-options">
            <ConflictChoice
              label="保留当前版本"
              evidence={conflict.left}
              selected={resolutions[conflict.evidenceId] === 'left'}
              onPick={() => onChoose(conflict.evidenceId, 'left')}
            />
            <ConflictChoice
              label="采用导入版本"
              evidence={conflict.right}
              selected={resolutions[conflict.evidenceId] === 'right'}
              onPick={() => onChoose(conflict.evidenceId, 'right')}
            />
          </div>
        </div>
      ))}
      <button type="button" className="primary-button" disabled={!merge.resolved} onClick={onConfirm}>
        {merge.resolved ? '确认合并并写入本地工作区' : `还有 ${report.conflicts.length - Object.keys(resolutions).length} 个冲突未裁决`}
      </button>
      {!merge.resolved && (
        <p className="hint danger">未解决全部冲突前，不会生成“完整”状态，也无法确认合并。</p>
      )}
    </div>
  );
}

function ConflictChoice({
  label,
  evidence,
  selected,
  onPick,
}: {
  label: string;
  evidence: import('../core/types').Evidence;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className={`conflict-choice ${selected ? 'selected' : ''}`}
      onClick={onPick}
    >
      <strong>{label}</strong>
      <span>{evidence.title}</span>
      <span>{evidence.description}</span>
      <span>附件 {evidence.attachmentIds.length} 个</span>
    </button>
  );
}

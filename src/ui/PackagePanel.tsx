import { useMemo, useState } from 'react';
import type { ValidationReport } from '../core/types';
import { exportJsonPackage, exportZipPackage } from '../core/packageIO';
import { validatePackage } from '../core/validation';
import { buildManifest } from '../core/workspace';
import { downloadBytes, downloadText } from './download';

interface Props {
  state: import('../core/types').WorkspaceState;
  blobs: Map<string, Uint8Array>;
}

export function PackagePanel({ state, blobs }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report: ValidationReport = useMemo(() => {
    const manifest = buildManifest(state);
    return validatePackage(manifest, new Set(blobs.keys()));
  }, [state, blobs]);

  async function handleZip() {
    setBusy(true);
    setError(null);
    try {
      const bytes = await exportZipPackage({ state, blobs });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      downloadBytes(`evidence-package-${stamp}.zip`, bytes, 'application/zip');
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleJson() {
    setError(null);
    try {
      const pkg = exportJsonPackage({ state, blobs });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      downloadText(`evidence-package-${stamp}.json`, JSON.stringify(pkg, null, 2));
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <section className="card">
      <h2>打包与完整性状态</h2>
      <StatusBanner report={report} />
      <div className="summary-grid">
        <span>设备标签页：{report.recomputedSummary.deviceTabCount}</span>
        <span>证据：{report.recomputedSummary.evidenceCount}</span>
        <span>去重附件：{report.recomputedSummary.attachmentCount}</span>
        <span>附件总字节：{report.recomputedSummary.totalAttachmentBytes}</span>
      </div>
      <ReportSections report={report} />
      <div className="button-row">
        <button type="button" className="primary-button" disabled={busy} onClick={() => void handleZip()}>
          导出 ZIP 本地项目（含清单）
        </button>
        <button type="button" className="secondary-button" disabled={busy} onClick={handleJson}>
          导出 JSON 单文件包
        </button>
      </div>
      {error && <p className="hint danger">{error}</p>}
      <p className="hint">
        导出仅在本机生成 Blob 下载，不产生任何对外网络请求；附件缺失或摘要失配时状态不会标记为“完整”。
      </p>
    </section>
  );
}

function StatusBanner({ report }: { report: ValidationReport }) {
  const complete = report.status === 'complete';
  return (
    <div className={`status-banner ${complete ? 'status-ok' : 'status-bad'}`}>
      {complete ? '完整（complete）：附件齐全，清单摘要一致' : '不完整（incomplete）：存在待处理问题，禁止标记为完整'}
    </div>
  );
}

function ReportSections({ report }: { report: ValidationReport }) {
  return (
    <>
      {report.missingAttachments.length > 0 && (
        <div className="report-block">
          <h3>缺失附件（{report.missingAttachments.length}）</h3>
          <ul>
            {report.missingAttachments.map((item) => (
              <li key={item.fileId}>
                {item.detail}；引用方：{item.referencedByEvidence.join('、')}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.summaryMismatches.length > 0 && (
        <div className="report-block">
          <h3>摘要失配（{report.summaryMismatches.length}）</h3>
          <ul>
            {report.summaryMismatches.map((item) => (
              <li key={item.field}>
                字段 {item.field}：清单声明 {item.expected}，实际重算 {item.actual}
              </li>
            ))}
          </ul>
        </div>
      )}
      {report.structuralErrors.length > 0 && (
        <div className="report-block">
          <h3>结构问题（{report.structuralErrors.length}）</h3>
          <ul>
            {report.structuralErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

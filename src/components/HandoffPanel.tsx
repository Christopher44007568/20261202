import { useRef, useState } from 'react';
import type { MergeReport } from '../core/types';
import { store, useAppState } from '../state/useStore';

export function HandoffPanel(): JSX.Element {
  const state = useAppState();
  const [exportedText, setExportedText] = useState('');
  const [importText, setImportText] = useState('');
  const [report, setReport] = useState<MergeReport | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  function handleExport(): void {
    const pkg = store.exportPackage(state.sessionId);
    setExportedText(JSON.stringify(pkg, null, 2));
    store.downloadPackage(state.sessionId);
  }

  function handleImport(text: string): void {
    setError('');
    setReport(null);
    try {
      const result = store.importPackageText(text);
      setReport(result);
      setImportText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败');
    }
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;
    handleImport(await file.text());
    event.target.value = '';
  }

  return (
    <div className="panel handoff-panel">
      <section className="card-block">
        <h2>导出交接包</h2>
        <p className="hint">
          生成包含调查员、分层与全部样本（含版本号、锁定状态、待决原因）的 JSON 文件，可通过 U
          盘 / 内网共享离线传递。
        </p>
        <button className="btn-primary" onClick={handleExport}>
          生成并下载交接包
        </button>
        {exportedText && (
          <textarea className="package-text" readOnly value={exportedText} rows={8} />
        )}
      </section>

      <section className="card-block">
        <h2>导入并合并交接包</h2>
        <p className="hint">
          合并规则：同一样本归属不同调查员即判定冲突，该样本进入待决队列，绝不静默覆盖；
          分层超额部分同样进入待决队列，保证每个样本只属于一个调查员或处于待决。
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={handleFile} hidden />
        <div className="row-actions">
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}>
            选择 JSON 文件
          </button>
        </div>
        <textarea
          className="package-text"
          placeholder="也可以直接粘贴交接包 JSON 文本…"
          value={importText}
          rows={8}
          onChange={(event) => setImportText(event.target.value)}
        />
        <button
          className="btn-primary"
          disabled={!importText.trim()}
          onClick={() => handleImport(importText)}
        >
          合并粘贴的交接包
        </button>
        {error && <p className="form-error">{error}</p>}
      </section>

      {report && (
        <section className="card-block report-block">
          <h2>最近一次合并报告</h2>
          <ul className="report-list">
            <li>导入样本：{report.importedSamples}</li>
            <li>成功合并：{report.merged}</li>
            <li>冲突入待决：{report.conflicts.length}</li>
            <li>配额超额处理：{report.quotaExceeded.reduce((sum, item) => sum + item.count, 0)}</li>
          </ul>
          {report.conflicts.length > 0 && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>样本编号</th>
                  <th>冲突说明</th>
                </tr>
              </thead>
              <tbody>
                {report.conflicts.map((item, index) => (
                  <tr key={`${item.sampleCode}-${index}`} className="row-conflict">
                    <td>{item.sampleCode}</td>
                    <td className="note-cell">{item.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}

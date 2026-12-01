import { useState } from 'react';
import { store, useAppState } from '../state/useStore';

export function DataPanel(): JSX.Element {
  const state = useAppState();
  const [invName, setInvName] = useState('');
  const [stratumName, setStratumName] = useState('');
  const [quota, setQuota] = useState(5);
  const [bulkText, setBulkText] = useState('');
  const [bulkStratumId, setBulkStratumId] = useState(state.strata[0]?.id ?? '');

  function submitInvestigator(event: React.FormEvent): void {
    event.preventDefault();
    const result = store.addInvestigator(invName);
    if (result.ok) setInvName('');
  }

  function submitStratum(event: React.FormEvent): void {
    event.preventDefault();
    const result = store.addStratum(stratumName, quota);
    if (result.ok) {
      setStratumName('');
      setQuota(5);
    }
  }

  function importBulk(): void {
    const stratumId = bulkStratumId || state.strata[0]?.id;
    if (!stratumId) return;
    const codes = bulkText
      .split(/[\n,，;；\s]+/)
      .map((code) => code.trim())
      .filter(Boolean);
    const result = store.addSamples(codes.map((code) => ({ code, stratumId })));
    if (result.ok && result.data) {
      setBulkText('');
    }
  }

  return (
    <div className="panel data-panel">
      <section className="card-block">
        <h2>调查员（{state.investigators.length}）</h2>
        <form className="inline-form" onSubmit={submitInvestigator}>
          <input
            placeholder="调查员姓名"
            value={invName}
            onChange={(event) => setInvName(event.target.value)}
          />
          <button className="btn-primary" type="submit">
            添加
          </button>
        </form>
        <ul className="chip-list">
          {state.investigators.map((investigator) => (
            <li key={investigator.id} className={investigator.active ? '' : 'chip-muted'}>
              {investigator.name}
              {!investigator.active && '（停用）'}
            </li>
          ))}
        </ul>
      </section>

      <section className="card-block">
        <h2>分层与配额（{state.strata.length}）</h2>
        <form className="inline-form" onSubmit={submitStratum}>
          <input
            placeholder="分层名称"
            value={stratumName}
            onChange={(event) => setStratumName(event.target.value)}
          />
          <input
            type="number"
            min={0}
            value={quota}
            onChange={(event) => setQuota(Number(event.target.value))}
          />
          <button className="btn-primary" type="submit">
            添加分层
          </button>
        </form>
        <table className="data-table">
          <thead>
            <tr>
              <th>分层</th>
              <th>配额</th>
              <th>样本数</th>
            </tr>
          </thead>
          <tbody>
            {state.strata.map((stratum) => (
              <tr key={stratum.id}>
                <td>{stratum.name}</td>
                <td>{stratum.quota}</td>
                <td>
                  {state.samples.filter((sample) => sample.stratumId === stratum.id).length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card-block">
        <h2>批量导入样本编号</h2>
        <p className="hint">每行一个编号，也支持逗号 / 空格分隔；重复编号自动跳过。</p>
        <select value={bulkStratumId} onChange={(event) => setBulkStratumId(event.target.value)}>
          {state.strata.map((stratum) => (
            <option key={stratum.id} value={stratum.id}>
              {stratum.name}
            </option>
          ))}
        </select>
        <textarea
          className="package-text"
          rows={5}
          placeholder={'A001\nA002\nA003'}
          value={bulkText}
          onChange={(event) => setBulkText(event.target.value)}
        />
        <button className="btn-primary" onClick={importBulk} disabled={!state.strata.length}>
          导入样本
        </button>
      </section>

      <section className="card-block danger-zone">
        <h2>数据维护</h2>
        <div className="row-actions">
          <button className="btn-secondary" onClick={() => store.resetToDemo()}>
            重置为演示数据
          </button>
          <button
            className="btn-danger"
            onClick={() => {
              if (window.confirm('确认清空全部本地数据？此操作不可撤销。')) store.clearAll();
            }}
          >
            清空全部数据
          </button>
        </div>
      </section>
    </div>
  );
}

import { useMemo } from 'react';
import type { PendingReason } from '../core/types';
import { store, useAppState } from '../state/useStore';

const REASON_LABEL: Record<PendingReason, string> = {
  duplicate: '重复分配',
  quota: '配额超额',
  manual: '人工移入',
};

export function PendingPanel(): JSX.Element {
  const state = useAppState();
  const pending = useMemo(
    () =>
      state.samples
        .filter((sample) => sample.status === 'pending')
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [state.samples],
  );
  const activeInvestigators = state.investigators.filter((item) => item.active);

  if (!pending.length) {
    return <div className="empty-hint">待决队列为空。冲突或配额超额的样本会自动进入这里。</div>;
  }

  return (
    <div className="panel">
      <p className="hint">
        硬性规则：每个样本只能归属一个调查员或停留在待决队列。处理后样本从队列移除。
      </p>
      <table className="data-table">
        <thead>
          <tr>
            <th>样本编号</th>
            <th>所属分层</th>
            <th>原因</th>
            <th>说明</th>
            <th>处理操作</th>
          </tr>
        </thead>
        <tbody>
          {pending.map((sample) => {
            const stratum = state.strata.find((item) => item.id === sample.stratumId);
            return (
              <tr key={sample.id}>
                <td>{sample.code}</td>
                <td>{stratum?.name ?? '—'}</td>
                <td>
                  <span className={`reason-tag reason-${sample.pendingReason}`}>
                    {sample.pendingReason ? REASON_LABEL[sample.pendingReason] : '—'}
                  </span>
                </td>
                <td className="note-cell">{sample.conflictNote ?? '—'}</td>
                <td>
                  <div className="row-actions">
                    <select
                      defaultValue=""
                      onChange={(event) => {
                        if (event.target.value) store.resolve(sample.id, event.target.value);
                        event.currentTarget.value = '';
                      }}
                    >
                      <option value="" disabled>
                        分配给…
                      </option>
                      {activeInvestigators.map((investigator) => (
                        <option key={investigator.id} value={investigator.id}>
                          {investigator.name}
                        </option>
                      ))}
                    </select>
                    <button className="btn-secondary" onClick={() => store.resolve(sample.id, null)}>
                      退回未分配
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

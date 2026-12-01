import { store, useAppState } from '../state/useStore';

export function ConflictPanel(): JSX.Element {
  const state = useAppState();
  if (!state.conflicts.length) {
    return (
      <div className="empty-hint">
        暂无冲突。在两个标签页同时把同一样本分给不同调查员时，后提交的一方会被拦截并在此留痕。
      </div>
    );
  }

  return (
    <div className="panel">
      <table className="data-table">
        <thead>
          <tr>
            <th>时间</th>
            <th>样本</th>
            <th>分层</th>
            <th>现有归属</th>
            <th>竞争归属</th>
            <th>说明</th>
            <th>状态</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {state.conflicts.map((conflict) => {
            const stratum = state.strata.find((item) => item.id === conflict.stratumId);
            const existing = state.investigators.find(
              (item) => item.id === conflict.existingInvestigatorId,
            );
            const competing = state.investigators.find(
              (item) => item.id === conflict.competingInvestigatorId,
            );
            return (
              <tr key={conflict.id} className={conflict.resolved ? '' : 'row-conflict'}>
                <td>{new Date(conflict.createdAt).toLocaleTimeString('zh-CN')}</td>
                <td>{conflict.sampleCode}</td>
                <td>{stratum?.name ?? '—'}</td>
                <td>{existing?.name ?? '未分配'}</td>
                <td>{competing?.name ?? '—'}</td>
                <td className="note-cell">{conflict.message}</td>
                <td>{conflict.resolved ? '已处理' : '未处理'}</td>
                <td>
                  {!conflict.resolved && (
                    <button className="btn-secondary" onClick={() => store.resolveConflict(conflict.id)}>
                      标记已处理
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

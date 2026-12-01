import { evaluateBalance, quotaStatuses } from '../core/quota';
import { store, useAppState } from '../state/useStore';

export function BalancePanel(): JSX.Element {
  const state = useAppState();
  const balance = evaluateBalance(state.investigators, state.samples);
  const quotas = quotaStatuses(state.strata, state.samples);

  return (
    <div className="panel balance-panel">
      <section className="card-block">
        <h2>个人负载</h2>
        <div className={`balance-verdict ${balance.unbalanced ? 'verdict-warn' : 'verdict-ok'}`}>
          {balance.unbalanced ? '检测到负载不均衡' : '负载基本均衡'}
          <span>
            （最少 {balance.min} / 最多 {balance.max} / 极差 {balance.spread} / 变异系数{' '}
            {balance.coefficientOfVariation.toFixed(2)}）
          </span>
        </div>
        <button className="btn-primary" onClick={() => store.balance()}>
          自动均衡（仅移动未锁定样本）
        </button>
        <div className="load-bars">
          {balance.loads.map((load) => (
            <div key={load.investigatorId} className="load-row">
              <span className="load-name">{load.name}</span>
              <div className="load-track">
                <div
                  className="load-fill"
                  style={{ width: `${balance.max ? (load.total / balance.max) * 100 : 0}%` }}
                />
              </div>
              <span className="load-total">{load.total}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card-block">
        <h2>分层配额</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>分层</th>
              <th>配额</th>
              <th>已分配</th>
              <th>剩余</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {quotas.map((item) => (
              <tr key={item.stratum.id} className={item.exceeded ? 'row-conflict' : ''}>
                <td>{item.stratum.name}</td>
                <td>{item.stratum.quota}</td>
                <td>{item.assigned}</td>
                <td>{item.remaining}</td>
                <td>{item.exceeded ? '超额' : item.remaining === 0 ? '已满' : '正常'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

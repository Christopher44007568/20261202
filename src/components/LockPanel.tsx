import { useApp } from "../store/AppContext.tsx";
import { getRoutesInDirection } from "../store/selectors.ts";

export function LockPanel() {
  const { state, dispatch } = useApp();
  const { source, target } = getRoutesInDirection(state);
  const sourceById = new Map(source.steps.map((step) => [step.id, step]));
  const targetById = new Map(target.steps.map((step) => [step.id, step]));

  if (state.locks.length === 0) {
    return (
      <div className="panel">
        <h2>锁定的共用步骤</h2>
        <div className="sub">在上方并排视图中锁定“可复用”步骤，锁定时间窗会参与目标路线排程。</div>
      </div>
    );
  }

  return (
    <div className="panel">
      <h2>锁定的共用步骤（{state.locks.length}）</h2>
      <div className="sub">调整延后偏移可预览换线等待对后续步骤时间窗的影响。</div>
      {state.locks.map((lock) => {
        const leftStep = sourceById.get(lock.leftStepId);
        const rightStep = targetById.get(lock.rightStepId);
        if (!leftStep || !rightStep) return null;
        return (
          <div className="lock-row" key={lock.pairKey}>
            <strong style={{ minWidth: 150 }}>
              {leftStep.name} → {rightStep.name}
            </strong>
            <span className="badge pinned">{rightStep.equipment}</span>
            <label>
              延后
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={lock.offsetMin}
                onChange={(event) =>
                  dispatch({
                    type: "setLockOffset",
                    pairKey: lock.pairKey,
                    offsetMin: Number(event.target.value),
                  })
                }
              />
              {lock.offsetMin} 分钟
            </label>
            <button
              onClick={() =>
                dispatch({
                  type: "toggleLock",
                  entry: {
                    pairKey: lock.pairKey,
                    leftRouteId: lock.leftRouteId,
                    leftStepId: lock.leftStepId,
                    rightRouteId: lock.rightRouteId,
                    rightStepId: lock.rightStepId,
                    offsetMin: lock.offsetMin,
                  },
                })
              }
            >
              解锁
            </button>
          </div>
        );
      })}
      <button onClick={() => dispatch({ type: "clearLocks" })}>全部解锁</button>
    </div>
  );
}

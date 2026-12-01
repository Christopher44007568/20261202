import { useMemo } from "react";
import { useApp } from "../store/AppContext.tsx";
import type { AlignmentResult, RouteStep } from "../engine/types.ts";
import { StepCard } from "./StepCard.tsx";
import { DiffTable } from "./DiffTable.tsx";
import { findLockForPair, getRoutesInDirection, lockKeyForPair } from "../store/selectors.ts";

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DiffView({ alignment }: { alignment: AlignmentResult }) {
  const { state, dispatch } = useApp();
  const { source, target } = getRoutesInDirection(state);
  const sourceById = useMemo(
    () => new Map(source.steps.map((step) => [step.id, step])),
    [source],
  );
  const targetById = useMemo(
    () => new Map(target.steps.map((step) => [step.id, step])),
    [target],
  );

  const filter = state.view.filterKind;
  const visiblePairs = alignment.pairs.filter((pair) => filter === "all" || pair.kind === filter);
  const visibleRemoved = filter === "all" || filter === "removed" ? alignment.removedLeftIds : [];
  const visibleAdded = filter === "all" || filter === "added" ? alignment.addedRightIds : [];

  const toggleLock = (leftStep: RouteStep, rightStep: RouteStep) => {
    const pairKey = lockKeyForPair(leftStep.id, rightStep.id);
    dispatch({
      type: "toggleLock",
      entry: {
        pairKey,
        leftRouteId: source.id,
        leftStepId: leftStep.id,
        rightRouteId: target.id,
        rightStepId: rightStep.id,
        offsetMin: 0,
      },
    });
  };

  return (
    <div>
      <div className="grid-2">
        <div className="panel">
          <h2>{source.routeName}</h2>
          <div className="sub">
            {source.product} · {source.steps.length} 道步骤 · 数据版本 v{source.version}
          </div>
        </div>
        <div className="panel">
          <h2>{target.routeName}</h2>
          <div className="sub">
            {target.product} · {target.steps.length} 道步骤 · 数据版本 v{target.version}
          </div>
        </div>
      </div>

      {visiblePairs.map((pair) => {
        const leftStep = sourceById.get(pair.leftId);
        const rightStep = targetById.get(pair.rightId);
        if (!leftStep || !rightStep) return null;
        const pairKey = lockKeyForPair(pair.leftId, pair.rightId);
        const lock = findLockForPair(state.locks, pairKey);
        const lockable = pair.kind === "reusable";
        return (
          <div className="pair-row" key={pairKey}>
            <StepCard
              step={leftStep}
              kind={pair.kind}
              nameMismatch={pair.nameMismatch}
              pinned={Boolean(lock)}
            />
            <div className="connector" title="结构对齐（按设备/工具/角色/阻塞条件匹配）">
              <ArrowIcon />
            </div>
            <StepCard
              step={rightStep}
              kind={pair.kind}
              nameMismatch={pair.nameMismatch}
              pinned={Boolean(lock)}
            >
              <DiffTable diffs={pair.diffs} />
              {lockable ? (
                <div style={{ marginTop: 8 }}>
                  <button
                    className={lock ? "primary" : ""}
                    onClick={() => toggleLock(leftStep, rightStep)}
                  >
                    {lock ? "取消锁定该共用步骤" : "锁定该共用步骤"}
                  </button>
                </div>
              ) : (
                <div className="sub" style={{ marginTop: 8 }}>
                  冲突步骤需换模/换工具后才能复用，暂不可直接锁定。
                </div>
              )}
            </StepCard>
          </div>
        );
      })}

      {visibleRemoved.map((stepId) => {
        const step = sourceById.get(stepId);
        if (!step) return null;
        return (
          <div className="pair-row" key={`removed-${stepId}`}>
            <StepCard step={step} kind="removed" />
            <div className="connector">
              <ArrowIcon />
            </div>
            <div className="empty-slot">目标路线无对应步骤 · 设备 {step.equipment} 将停用</div>
          </div>
        );
      })}

      {visibleAdded.map((stepId) => {
        const step = targetById.get(stepId);
        if (!step) return null;
        return (
          <div className="pair-row" key={`added-${stepId}`}>
            <div className="empty-slot">来源路线无对应步骤 · 需新增资源与培训</div>
            <div className="connector">
              <ArrowIcon />
            </div>
            <StepCard step={step} kind="added" />
          </div>
        );
      })}

      {visiblePairs.length === 0 && visibleRemoved.length === 0 && visibleAdded.length === 0 && (
        <div className="empty-slot" style={{ padding: 24 }}>
          当前筛选条件下没有可显示的步骤。
        </div>
      )}
    </div>
  );
}

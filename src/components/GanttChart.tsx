import type { ProductionRoute, ScheduleResult } from "../engine/types.ts";

interface GanttChartProps {
  route: ProductionRoute;
  schedule: ScheduleResult;
  delayedStepIds: string[];
  title: string;
}

const TICK_COUNT = 6;

export function GanttChart({ route, schedule, delayedStepIds, title }: GanttChartProps) {
  const stepById = new Map(route.steps.map((step) => [step.id, step]));
  const makespan = Math.max(schedule.makespanMin, 1);
  const ticks = Array.from({ length: TICK_COUNT + 1 }, (_, index) =>
    Math.round((makespan * index) / TICK_COUNT),
  );

  return (
    <div className="gantt">
      <div style={{ marginBottom: 8, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <strong>{title}</strong>
        <span className="recompute-badge">
          引擎实际重算 <b>{schedule.recomputeCount}</b> 次 · 总工期 {schedule.makespanMin} 分钟
        </span>
      </div>
      <div className="gantt-axis">
        <div>步骤（设备）</div>
        <div className="ticks">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="tick"
              style={{ left: `${(tick / makespan) * 100}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
      </div>
      {schedule.steps.map((scheduled) => {
        const step = stepById.get(scheduled.stepId);
        if (!step) return null;
        const delayed = delayedStepIds.includes(scheduled.stepId);
        return (
          <div className="gantt-row" key={scheduled.stepId}>
            <div className="gantt-label" title={step.name}>
              {step.name} · {step.equipment}
            </div>
            <div className="gantt-track">
              <div
                className={`gantt-bar${scheduled.pinned ? " pinned" : ""}${delayed ? " delayed" : ""}`}
                style={{
                  left: `${(scheduled.startMin / makespan) * 100}%`,
                  width: `${Math.max(((scheduled.endMin - scheduled.startMin) / makespan) * 100, 2)}%`,
                }}
                title={`${scheduled.startMin}–${scheduled.endMin} 分钟${scheduled.pinned ? "（锁定）" : ""}${
                  delayed ? "（相对基线推迟）" : ""
                }`}
              >
                {scheduled.endMin - scheduled.startMin}
              </div>
            </div>
          </div>
        );
      })}
      {schedule.warnings.length > 0 && (
        <div className="toast" style={{ position: "static", marginTop: 10 }}>
          {schedule.warnings.join("；")}
        </div>
      )}
    </div>
  );
}

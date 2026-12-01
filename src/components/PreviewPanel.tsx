import { useApp } from "../store/AppContext.tsx";
import { getRoutesInDirection } from "../store/selectors.ts";
import { GanttChart } from "./GanttChart.tsx";

export function PreviewPanel() {
  const { state } = useApp();
  const preview = state.preview;
  const { target } = getRoutesInDirection(state);
  if (!preview) return null;

  const stats = [
    { label: "基线总工期", num: `${preview.baseline.makespanMin} 分` },
    { label: "切换后总工期", num: `${preview.projected.makespanMin} 分` },
    {
      label: "工期变化",
      num: `${preview.deltaMakespanMin >= 0 ? "+" : ""}${preview.deltaMakespanMin} 分`,
    },
    { label: "锁定步骤", num: `${preview.lockedStepIds.length} 个` },
    { label: "被推迟步骤", num: `${preview.delayedStepIds.length} 个` },
  ];

  return (
    <div className="panel">
      <h2>切换后时间窗预览 · {target.routeName}</h2>
      <div className="sub">
        青色为锁定步骤，黄框为相对基线被推迟的步骤；关闭预览开关可查看不带锁定的基线。
      </div>
      <div className="stat-row">
        {stats.map((stat) => (
          <div className="stat" key={stat.label}>
            <div className="num">{stat.num}</div>
            <div className="label">{stat.label}</div>
          </div>
        ))}
      </div>
      {state.view.previewEnabled ? (
        <GanttChart
          route={target}
          schedule={preview.projected}
          delayedStepIds={preview.delayedStepIds}
          title="应用锁定后的推演排程"
        />
      ) : (
        <GanttChart
          route={target}
          schedule={preview.baseline}
          delayedStepIds={[]}
          title="基线排程（未叠加锁定）"
        />
      )}
    </div>
  );
}

import { useApp } from "../store/AppContext.tsx";
import { wouldCreateCycle } from "../store/reducer.ts";

export function RelationEditor() {
  const { state, dispatch } = useApp();
  const route = state.routes[state.view.activeRouteId];
  if (!route) return null;

  return (
    <div className="panel">
      <h2>前置关系编辑 · {route.routeName}</h2>
      <div className="sub">
        改动仅使该路线版本号递增并重算该路线；会形成环路或悬空引用的组合已自动禁用。
        当前数据版本 v{route.version}
      </div>
      <div className="relation-editor">
        {route.steps.map((step, index) => {
          const selected = new Set(route.predecessors[step.id] ?? []);
          const candidates = route.steps.filter((candidate) => candidate.id !== step.id);
          return (
            <div className="relation-row" key={step.id} data-step-id={step.id}>
              <div>
                <strong>
                  {index + 1}. {step.name}
                </strong>
                <div className="sub" style={{ margin: 0 }}>
                  {step.equipment}
                </div>
              </div>
              <div className="pred-chips">
                {candidates.map((candidate) => {
                  const included = selected.has(candidate.id);
                  const blocked =
                    !included &&
                    wouldCreateCycle(route, step.id, candidate.id, true);
                  return (
                    <button
                      key={candidate.id}
                      className={`chip-toggle${included ? " on" : ""}`}
                      disabled={blocked}
                      title={blocked ? "添加该前置会形成环路，已禁止" : `切换 ${candidate.name} 为前置`}
                      onClick={() =>
                        dispatch({
                          type: "editPredecessor",
                          routeId: route.id,
                          stepId: step.id,
                          predecessorId: candidate.id,
                          include: !included,
                        })
                      }
                    >
                      {candidate.name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

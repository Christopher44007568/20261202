import { useEffect } from "react";
import { useApp } from "../store/AppContext.tsx";
import { DiffView } from "./DiffView.tsx";
import { LockPanel } from "./LockPanel.tsx";
import { PreviewPanel } from "./PreviewPanel.tsx";
import { RelationEditor } from "./RelationEditor.tsx";
import { RouteIO } from "./RouteIO.tsx";
import type { ViewState } from "../store/types.ts";

const FILTERS: { value: ViewState["filterKind"]; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "reusable", label: "可复用" },
  { value: "conflict", label: "冲突" },
  { value: "removed", label: "换线移除" },
  { value: "added", label: "必须新增" },
];

export function App() {
  const { state, dispatch, canUndo, canRedo } = useApp();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if ((event.metaKey || event.ctrlKey) && event.key === "z") {
        event.preventDefault();
        dispatch({ type: event.shiftKey ? "redo" : "undo" });
      }
      if ((event.metaKey || event.ctrlKey) && event.key === "y") {
        event.preventDefault();
        dispatch({ type: "redo" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch]);

  const alignment = state.alignment;
  const counts = alignment
    ? {
        reusable: alignment.pairs.filter((pair) => pair.kind === "reusable").length,
        conflict: alignment.pairs.filter((pair) => pair.kind === "conflict").length,
        removed: alignment.removedLeftIds.length,
        added: alignment.addedRightIds.length,
      }
    : { reusable: 0, conflict: 0, removed: 0, added: 0 };

  return (
    <div className="app-shell">
      <div className="topbar">
        <h1>生产路线换线步骤差异推演器</h1>
        <div className="legend">
          <span><i className="dot reusable" />可复用 {counts.reusable}</span>
          <span><i className="dot conflict" />冲突 {counts.conflict}</span>
          <span><i className="dot removed" />移除 {counts.removed}</span>
          <span><i className="dot added" />新增 {counts.added}</span>
        </div>
        <span className="spacer" />
        <button disabled={!canUndo} onClick={() => dispatch({ type: "undo" })}>
          撤销
        </button>
        <button disabled={!canRedo} onClick={() => dispatch({ type: "redo" })}>
          重做
        </button>
      </div>

      <div className="toolbar">
        <label>
          当前路线
          <select
            value={state.view.activeRouteId}
            onChange={(event) => dispatch({ type: "switchRoute", routeId: event.target.value })}
          >
            {state.routeOrder.map((routeId) => (
              <option key={routeId} value={routeId}>
                {state.routes[routeId]?.routeName}
              </option>
            ))}
          </select>
        </label>
        <label>
          换线方向
          <select
            value={state.view.diffDirection}
            onChange={(event) =>
              dispatch({
                type: "setDiffDirection",
                direction: event.target.value as ViewState["diffDirection"],
              })
            }
          >
            <option value="AtoB">A 线 → B 线</option>
            <option value="BtoA">B 线 → A 线</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={state.view.previewEnabled}
            onChange={(event) => dispatch({ type: "togglePreview", enabled: event.target.checked })}
          />
          时间窗叠加锁定
        </label>
        <label>
          筛选
          <select
            value={state.view.filterKind}
            onChange={(event) =>
              dispatch({ type: "setFilter", kind: event.target.value as ViewState["filterKind"] })
            }
          >
            {FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {alignment && <DiffView alignment={alignment} />}

      <h3 className="section-title">共用步骤锁定</h3>
      <LockPanel />

      <h3 className="section-title">换线时间窗</h3>
      <PreviewPanel />

      <h3 className="section-title">前置关系（修改仅重算所属路线）</h3>
      <RelationEditor />

      <h3 className="section-title">数据管理</h3>
      <RouteIO />
    </div>
  );
}

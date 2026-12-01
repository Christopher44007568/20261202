import { useRef, useState } from "react";
import { useApp } from "../store/AppContext.tsx";
import { validateDag } from "../engine/schedule.ts";
import type { ProductionRoute } from "../engine/types.ts";

function isRoute(value: unknown): value is ProductionRoute {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.product === "string" &&
    typeof candidate.routeName === "string" &&
    Array.isArray(candidate.steps) &&
    typeof candidate.predecessors === "object" &&
    candidate.predecessors !== null
  );
}

export function RouteIO() {
  const { state, dispatch } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const exportRoute = (routeId: string) => {
    const route = state.routes[routeId];
    if (!route) return;
    const blob = new Blob([JSON.stringify(route, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${route.id}-v${route.version}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importRoute = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isRoute(parsed)) {
        setError("文件结构不是合法的 ProductionRoute。");
        return;
      }
      if (validateDag(parsed).length > 0) {
        setError("导入路线的前置关系存在环路或悬空引用。");
        return;
      }
      dispatch({ type: "replaceRoute", route: parsed });
      setError(null);
    } catch {
      setError("JSON 解析失败，请检查文件内容。");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="panel">
      <h2>本地路线数据</h2>
      <div className="sub">路线 JSON 保存在浏览器 localStorage；也可导出备份或导入替换当前路线。</div>
      <div className="file-row">
        {state.routeOrder.map((routeId) => (
          <button key={routeId} onClick={() => exportRoute(routeId)}>
            导出 {state.routes[routeId]?.routeName}
          </button>
        ))}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importRoute(file);
          }}
        />
        <button className="primary" onClick={() => dispatch({ type: "resetAll" })}>
          恢复内置样例
        </button>
      </div>
      {error && <div className="toast" style={{ position: "static", marginTop: 10 }}>{error}</div>}
    </div>
  );
}

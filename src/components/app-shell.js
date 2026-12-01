import { LitElement, html, css } from 'lit';
import { loadState, resetState, saveState } from '../storage.js';
import {
  blockedEdges,
  enumeratePaths,
  maxFlowMinCut,
} from '../graph.js';
import { uniqueId } from '../identifiers.js';
import './query-panel.js';
import './constraint-panel.js';
import './edge-list-panel.js';
import './edge-editor-panel.js';
import './station-editor-panel.js';
import './result-panel.js';
import './graph-canvas.js';

/**
 * 应用根组件：持有唯一状态对象，所有编辑动作生成新状态后
 * 写入 localStorage，并重新计算可达路径与容量瓶颈。
 */
export class AppShell extends LitElement {
  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      background: #f1f5f9;
      color: #0f172a;
      font-family:
        'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', system-ui, sans-serif;
    }
    header {
      padding: 14px 22px 10px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
    }
    header p {
      margin: 4px 0 0;
      color: #64748b;
      font-size: 13px;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 380px;
      gap: 14px;
      padding: 0 22px 24px;
      align-items: start;
    }
    .canvas-wrap {
      position: sticky;
      top: 12px;
    }
    .sidebar {
      max-height: calc(100vh - 90px);
      overflow-y: auto;
      padding-right: 4px;
    }
    .toast {
      position: fixed;
      left: 50%;
      bottom: 26px;
      transform: translateX(-50%);
      background: #b91c1c;
      color: #ffffff;
      padding: 9px 18px;
      border-radius: 999px;
      font-size: 13px;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.25);
      z-index: 50;
    }
    .toast.ok {
      background: #15803d;
    }
    @media (max-width: 1100px) {
      .layout {
        grid-template-columns: 1fr;
      }
      .canvas-wrap {
        position: static;
      }
      .sidebar {
        max-height: none;
      }
    }
  `;

  static properties = {
    state: { state: true },
    analysis: { state: true },
    toast: { state: true },
  };

  constructor() {
    super();
    this.state = loadState();
    this.analysis = this.computeAnalysis(this.state);
    /** @type {{ message: string, kind: 'error'|'ok' }|null} */
    this.toast = null;
  }

  /**
   * 依据当前状态计算路径枚举、最大流/最小割与阻断边。
   * @param {typeof this.state} state
   */
  computeAnalysis(state) {
    const closedIds = new Set(
      state.edges.filter((edge) => edge.closed).map((edge) => edge.id),
    );
    const excluded = new Set(state.excludedConstraintIds);
    const paths = enumeratePaths(
      state.stations,
      state.edges,
      state.sourceId,
      state.targetId,
      closedIds,
      excluded,
      { maxPaths: 12 },
    );
    const flowResult = maxFlowMinCut(
      state.stations,
      state.edges,
      state.sourceId,
      state.targetId,
      closedIds,
      excluded,
    );
    return {
      paths,
      flowResult,
      blocked: blockedEdges(state.edges, closedIds, excluded),
    };
  }

  /**
   * 统一状态更新入口：复制状态、应用变更、重新分析并持久化。
   * @param {(draft: typeof this.state) => void} mutator
   */
  updateState(mutator) {
    const clone =
      typeof structuredClone === 'function'
        ? structuredClone(this.state)
        : JSON.parse(JSON.stringify(this.state));
    const draft = /** @type {typeof this.state} */ (clone);
    mutator(draft);
    this.state = draft;
    this.analysis = this.computeAnalysis(draft);
    saveState(draft);
  }

  highlightedPathEdgeIds() {
    if (!this.state.selectedPathKey) return [];
    return this.state.selectedPathKey.split('|');
  }

  onQueryChange(event) {
    const { sourceId, targetId } = event.detail;
    this.updateState((draft) => {
      if (sourceId !== undefined) draft.sourceId = sourceId;
      if (targetId !== undefined) draft.targetId = targetId;
      draft.selectedPathKey = null;
    });
  }

  onConstraintsChange(event) {
    this.updateState((draft) => {
      draft.excludedConstraintIds = event.detail.excludedConstraintIds;
      draft.selectedPathKey = null;
    });
  }

  onEdgeToggle(event) {
    const { edgeId, closed } = event.detail;
    this.updateState((draft) => {
      const edge = draft.edges.find((item) => item.id === edgeId);
      if (edge) edge.closed = closed;
      draft.selectedPathKey = null;
    });
  }

  onEdgeSelect(event) {
    this.updateState((draft) => {
      draft.selectedEdgeId = event.detail.edgeId;
    });
  }

  onNodeMove(event) {
    const { stationId, pos } = event.detail;
    this.updateState((draft) => {
      const station = draft.stations.find((item) => item.id === stationId);
      if (station) station.pos = pos;
    });
  }

  onPathSelect(event) {
    this.updateState((draft) => {
      draft.selectedPathKey = event.detail.pathKey;
    });
  }

  onResetData() {
    const fresh = resetState();
    this.state = fresh;
    this.analysis = this.computeAnalysis(fresh);
    saveState(fresh);
  }

  /**
   * @param {string} message
   * @param {'error'|'ok'} [kind]
   */
  showToast(message, kind = 'error') {
    this.toast = { message, kind };
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3200);
  }

  onEdgeEditor(event) {
    const action = event.detail;
    if (action.type === 'error') {
      this.showToast(action.message);
      return;
    }
    this.updateState((draft) => {
      if (action.type === 'add') {
        const edge = {
          id: uniqueId('e'),
          closed: false,
          ...action.edge,
        };
        draft.edges.push(edge);
        draft.selectedEdgeId = edge.id;
      } else if (action.type === 'update') {
        const edge = draft.edges.find((item) => item.id === action.edgeId);
        if (edge) Object.assign(edge, action.patch);
      } else if (action.type === 'delete') {
        draft.edges = draft.edges.filter((item) => item.id !== action.edgeId);
        if (draft.selectedEdgeId === action.edgeId) draft.selectedEdgeId = null;
      }
      draft.selectedPathKey = null;
    });
  }

  onStationEditor(event) {
    const action = event.detail;
    if (action.type === 'error') {
      this.showToast(action.message);
      return;
    }
    this.updateState((draft) => {
      if (action.type === 'add-station') {
        const index = draft.stations.length;
        draft.stations.push({
          id: uniqueId('st'),
          name: action.name,
          // 螺旋分布，避免新场站与已有节点完全重叠。
          pos: {
            x: Math.round(120 + (index % 5) * 170),
            y: Math.round(90 + Math.floor(index / 5) * 150),
          },
        });
      } else if (action.type === 'add-constraint') {
        draft.constraints.push({
          id: uniqueId('c'),
          name: action.constraint.name,
          desc: action.constraint.desc,
        });
      } else if (action.type === 'delete-constraint') {
        draft.constraints = draft.constraints.filter(
          (item) => item.id !== action.constraintId,
        );
        for (const edge of draft.edges) {
          if (edge.constraintId === action.constraintId) edge.constraintId = null;
        }
        draft.excludedConstraintIds = draft.excludedConstraintIds.filter(
          (id) => id !== action.constraintId,
        );
      }
      draft.selectedPathKey = null;
    });
  }

  render() {
    const { state, analysis } = this;
    return html`
      <header>
        <h1>运输路径容量视图</h1>
        <p>
          节点为场站，边标注容量/里程/限制条件；关闭边或排除限制条件后，
          替代路径、容量瓶颈与不可达结果立即刷新，数据自动保存在本浏览器。
        </p>
      </header>
      <div class="layout">
        <div class="canvas-wrap">
          <graph-canvas
            .stations=${state.stations}
            .edges=${state.edges}
            .constraints=${state.constraints}
            .sourceId=${state.sourceId}
            .targetId=${state.targetId}
            .excludedConstraintIds=${state.excludedConstraintIds}
            .selectedEdgeId=${state.selectedEdgeId}
            .highlightedPathEdgeIds=${this.highlightedPathEdgeIds()}
            .cutEdgeIds=${analysis.flowResult.cutEdgeIds}
            @edge-select=${this.onEdgeSelect}
            @node-move=${this.onNodeMove}
          ></graph-canvas>
        </div>
        <div class="sidebar">
          <query-panel
            .stations=${state.stations}
            .sourceId=${state.sourceId}
            .targetId=${state.targetId}
            @query-change=${this.onQueryChange}
            @reset-data=${this.onResetData}
          ></query-panel>
          <result-panel
            .stations=${state.stations}
            .edges=${state.edges}
            .constraints=${state.constraints}
            .sourceId=${state.sourceId}
            .targetId=${state.targetId}
            .paths=${analysis.paths}
            .flowResult=${analysis.flowResult}
            .blocked=${analysis.blocked}
            .selectedPathKey=${state.selectedPathKey}
            @path-select=${this.onPathSelect}
          ></result-panel>
          <edge-list-panel
            .stations=${state.stations}
            .edges=${state.edges}
            .constraints=${state.constraints}
            .excludedConstraintIds=${state.excludedConstraintIds}
            .selectedEdgeId=${state.selectedEdgeId}
            .cutEdgeIds=${analysis.flowResult.cutEdgeIds}
            @edge-toggle=${this.onEdgeToggle}
            @edge-select=${this.onEdgeSelect}
          ></edge-list-panel>
          <edge-editor-panel
            .stations=${state.stations}
            .constraints=${state.constraints}
            .edges=${state.edges}
            .selectedEdgeId=${state.selectedEdgeId}
            @edge-editor=${this.onEdgeEditor}
          ></edge-editor-panel>
          <constraint-panel
            .constraints=${state.constraints}
            .edges=${state.edges}
            .excludedConstraintIds=${state.excludedConstraintIds}
            @constraints-change=${this.onConstraintsChange}
          ></constraint-panel>
          <station-editor-panel
            .stations=${state.stations}
            .constraints=${state.constraints}
            .edges=${state.edges}
            @station-editor=${this.onStationEditor}
          ></station-editor-panel>
        </div>
      </div>
      ${this.toast
        ? html`<div class="toast ${this.toast.kind}">${this.toast.message}</div>`
        : ''}
    `;
  }
}

customElements.define('app-shell', AppShell);

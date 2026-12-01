# 20261202

Repository initialized for 20261202.

## 实验材料依赖图编辑器（Vue 3 + SVG）

覆盖材料批次 → 预处理 → 检测 → 最终产出的依赖图编辑，内置 500 节点演示数据。

### 运行

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 核心图算法单元测试
npm run e2e      # Playwright 端到端验证（需 dev server 已启动）
npm run build
```

### 功能

- 四类节点：材料批次（本地替代资源 + 有效期）、预处理、检测（检测记录）、最终产出
- 增量重算：移动/替换/删除节点只重算受影响下游状态，其余检测记录、筛选与视口保持不变
- 诊断：环、缺失输入、过期替代料、被阻断路径，点击可定位节点；关键路径按工期加权高亮
- 键盘编辑：Tab/方向键导航（最近邻）、Alt+方向键移动、E 连线、1-4 添加节点、Del 删除、Ctrl+Z/Y 撤销重做
- 500 节点性能：SVG 视口裁剪，仅渲染可见节点与连线
- 可验证性：localStorage 持久化（刷新可恢复）、跨标签页 storage 事件并发同步（last-write-wins + 同步提示）、`window.__store/__statuses/__actions` 调试句柄

### 结构

- `src/core/` 纯图算法（拓扑、下游集合、SCC 环检测、状态推导、关键路径、诊断、种子数据），不依赖 Vue
- `src/store/graphStore.js` 响应式状态、撤销栈、增量重算、持久化与并发同步
- `src/components/` GraphCanvas（SVG 画布）、GraphNode、NodeInspector、DiagnosticsPanel、FilterBar
- `scripts/e2e.mjs` 13 项端到端检查（渲染、键盘、撤销一致性、记录保留、刷新持久化、跨标签页同步）

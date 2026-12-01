# 20261202

Repository initialized for 20261202.

## 组织职责关系图

基于 Svelte 5 + SVG 的组织职责关系可视化，数据完全来自本地样例
`data/sample-org.json`，无后端依赖。

### 运行

```bash
npm install
npm run dev      # 开发服务器
npm run build    # 生产构建，输出到 dist/
npm run preview  # 预览构建产物
```

### 建模约定

- 部门（departments）：岗位按部门分栏展示。
- 岗位（positions）：含任职人 `holder`（为 `null` 表示岗位空缺）、
  实线汇报 `reportsTo`（支持多条，表示多重汇报）、主责列表
  `responsibilities`（`vacant: true` 表示该职责空缺）。
- 代理（delegations）：`fromPositionId -> toPositionId`，绑定单一职责，
  带 `startDate / endDate` 有效期。

### 关键规则

- 有效期：以工具栏「基准日期」判定，代理分为生效中、未生效、已过期；
  过期与未生效代理不参与权限路径计算（`src/lib/org-graph.js`
  的 `delegationStatus` / `authorityPath`）。
- 循环代理：仅在生效代理构成的有向图上做 DFS 三色标记，命中的代理边
  红色高亮并在表格中标注；切换基准日期使代理失效后循环自动消失。
- 空缺职责：岗位空缺或职责 `vacant` 时红色虚框卡片 + 红色职责点；
  若存在生效代理覆盖则标记「已覆盖」，否则标记「悬空」。
- 多重汇报：同一岗位出现多条实线汇报时，汇报线变为橙色并在卡片和
  面板中给出约束告警。
- 主责与代理区分：卡片上半区列本岗主责，底部「代理中 N 项」展示
  该岗位对外委托；代理边为虚线箭头，与实线汇报明确区分。

### 样例覆盖的场景

- `d1/d2` 生效代理，其中 `d2` 覆盖空缺的市场总监职责。
- `d3` 已过期代理（税务申报），权限路径中被忽略，职责回到原岗位。
- `d6` 未生效的预置代理。
- `d4 + d5` 互相委托构成循环代理，红色高亮。
- 安全工程师同时向技术总监、财务总监汇报，触发多重汇报告警。

### 目录

- `data/sample-org.json`：本地样例数据。
- `src/lib/org-graph.js`：有效期、循环检测、空缺、权限路径纯逻辑。
- `src/lib/layout.js`：分栏布局与 SVG 连线路径。
- `src/lib/PositionCard.svelte`：岗位卡片（主责/代理/空缺/循环）。
- `src/App.svelte`：SVG 画布、工具栏与三个信息面板。

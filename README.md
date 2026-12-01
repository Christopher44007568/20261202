# 运输路径容量视图（Lit + SVG）

基于 **Lit 3 + 原生 SVG** 的运输网络容量分析单页应用。场站是节点，有向边携带
方向、容量、里程与限制条件；用户可查询任意两个场站之间的可达路径与容量瓶颈，
关闭边或排除限制条件后，替代路径、最小割与不可达结果立即刷新。

## 功能

- **SVG 路径容量视图**：场站节点可拖拽，有向边带箭头，双向边自动向两侧弯曲；
  边标签显示 `容量/里程·限制条件`，关闭边灰显虚线、被排除条件的边橙色虚线。
- **任意两点查询**：选择起点/目的场站（可一键交换），输出全部简单路径，
  按里程升序，标注每条路径的里程合计与容量瓶颈边。
- **容量瓶颈分析**：Edmonds–Karp 最大流 + 最小割，给出网络整体最大可用容量、
  最小割边及其容量合计；点击路径可在图上绿色高亮。
- **即时刷新**：关闭/启用一条边、排除限制条件后，路径枚举与最大流同步重算；
  当无可用路径时展示「不可达」及具体阻断边与原因。
- **数据编辑**：新增/删除运输边、修改选中边的容量/里程/条件，新增场站与
  限制条件、删除条件（自动解除边上的引用）。
- **浏览器内持久化**：场站、限制条件、边、查询选择、关闭状态、节点坐标与
  高亮选择全部保存在 `localStorage`，刷新页面不丢失；可一键恢复示例数据。

## 为什么环上的边不会重复计算

朴素地把每条简单路径的瓶颈容量相加，会让环路上的同一条边被计入多次，高估总
容量。本项目用 **Edmonds–Karp 最大流**把每条边只建模为一条带残留容量的弧，
流量在残留网络中分配，环路上的流量可以通过反向弧回退，因此每条边最多贡献
自身容量；再由最大流-最小割定理得到整体瓶颈（最小割容量 == 最大流）。
`sumCapacity` 亦按边 id 去重，重复传入同一条割边只计算一次。

## 快速开始

```bash
npm install
npm run dev       # 开发服务器 http://127.0.0.1:5173
npm run build     # 生产构建，输出到 dist/
npm run preview   # 预览生产构建
npm test          # 运行全部测试（21 个）
```

## 测试

套件共 21 个用例，分三层：

- `test/graph.test.js`：纯算法单测——路径枚举、最大流/最小割、关闭边替代路径、
  不可达判定、限制条件排除与恢复、环边不重复计算。
- `test/ssr.test.js`：Lit SSR 冒烟测试，验证整个组件树可无异常服务端渲染。
- `test/app.dom.test.js`：jsdom 集成测试——点击关闭边即时刷新、localStorage
  持久化、不可达原因、路径高亮、数据增删改与节点拖拽。

## 项目结构

```text
src/
  main.js                    入口，注册 <app-shell>
  graph.js                   路径枚举、Edmonds-Karp 最大流/最小割（纯函数）
  geometry.js                SVG 边的弯曲、箭头端点与标签定位
  identifiers.js             浏览器内唯一 id 生成
  storage.js                 localStorage 读写、状态归一化与重置
  seed-data.js               含环的内置示例网络（7 场站 / 11 边 / 5 条件）
  styles.js                  面板共享样式
  components/
    app-shell.js             根组件：唯一状态、事件编排、派生分析与持久化
    graph-canvas.js          SVG 画布：节点拖拽、边渲染、路径/最小割高亮
    query-panel.js           起终点选择与交换、恢复示例
    result-panel.js          可达路径明细、最大流/最小割、不可达原因
    edge-list-panel.js       边列表与一键关闭/启用
    edge-editor-panel.js     新增边、编辑选中边、删除边
    constraint-panel.js      限制条件排除勾选
    station-editor-panel.js  场站与限制条件的增删管理
test/                       node:test 单元、SSR 与 jsdom 集成测试
```

## 数据模型

```js
// 场站
{ id: 's', name: '起始场站 S', pos: { x: 90, y: 300 } }
// 限制条件
{ id: 'c-height', name: '限高 3.8m', desc: '途经隧道…' }
// 有向边
{
  id: 'e-sa', from: 's', to: 'a',
  capacity: 15, distance: 42,
  constraintId: 'c-height', // 可为 null
  closed: false,
}
```

持久化键：`transport-capacity-view:v1`。

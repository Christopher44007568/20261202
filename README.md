# 论证图谱 · Argument Atlas

基于 Vue 3 与原生 SVG 的论证结构图编辑器，用于把主张、证据、反驳和限定条件组织为可审阅的论证关系。

## 启动

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

## 功能

- SVG 论证画布：四类论证节点可添加、拖拽、编辑和删除，支持缩放与画布平移。
- 关系标注：关系可设为“支持”或“削弱”，支持补充关系说明；批量连线可一次连接多个来源到一个目标。
- 结构检查：实时派生“已支持 / 受质疑 / 未支持”状态，展示未支持主张和从反驳传播到结论的完整链路。
- 聚焦视图：可只突出未支持主张或被反驳链，关系筛选支持全部、支持、削弱。
- 状态联动：删除证据会同步移除关系并重新计算受影响主张；审阅侧栏与画布徽标同步更新。
- 完整撤销：历史快照同时包含节点坐标和关系，撤销批量连线可精确恢复布局与关系。
- 浏览器持久化：节点、关系、坐标与筛选状态保存在 `localStorage`，刷新后继续编辑。

## 主要目录

```text
src/
  components/ArgumentCanvas.vue       SVG 画布与拖拽、缩放
  components/ReviewPanel.vue          未支持主张与被反驳链
  components/NodeInspector.vue        节点及关系属性编辑
  composables/useArgumentWorkspace.js 状态、持久化与撤销历史
  lib/argumentGraph.js                论证状态派生与反驳链计算
  data/seed.js                        示例论证数据
```

# 故障树编辑器（Fault Tree Editor）

浏览器端本地优先的故障树编辑与分析工具。Vue 3 + 原生 SVG，零构建、零网络请求，
所有编辑、分析与持久化均在本机完成。

## 功能

- 节点类型：与门（AND）、或门（OR）、基础事件、中间事件，SVG 采用故障树标准符号。
- 路径分析：自动计算根事件到每个基础事件的全部路径；空门/未展开事件处的中断路径单独统计。
- 结构检查：检出空门（错误）与未展开中间事件（警告），点击检查项可定位到画布节点。
- 最小割集（MCS）：自底向上布尔展开 + 去重 + 吸收化简；点击割集在画布高亮相关事件。
- 高亮一致性：门类型或任何结构变更后整棵树的派生数据（布局、割集、路径、高亮）全部重算，
  旧高亮索引立即失效，避免展示过期结果。
- 导入/导出：JSON 文件导出，重新导入时做严格结构校验（悬空引用、重复子节点、环路、孤立节点），
  保证导出再导入后父子关系完全一致。
- 本地持久化：每次变更防抖写入 `localStorage`，刷新页面自动恢复；不依赖任何后端。

## 目录结构

- `src/faultTree.js`：核心纯函数模块（数据模型、变更、校验、路径、MCS、序列化、布局），不依赖 DOM。
- `src/components/treeCanvas.js`：SVG 画布组件（节点符号、连线、高亮、问题标记）。
- `src/persistence.js`：`localStorage` 读写与 JSON 文件导入导出。
- `src/main.js`：Vue 应用入口，状态管理与派生计算。
- `src/vendor/vue.global.prod.js`：本地 vendor 的 Vue 3.5（含运行时模板编译器）。
- `tests/faultTree.test.js`：核心逻辑单元测试（Node 内置 test runner）。
- `tests/browser.smoke.test.js`：Playwright 浏览器端冒烟测试（渲染、MCS 重算、高亮、导入往返）。

## 运行

需要通过 HTTP 提供静态文件（ES module 不支持 `file://` 直接打开）：

```bash
python3 -m http.server 8080
# 浏览器访问 http://127.0.0.1:8080/
```

## 测试

```bash
npm test                 # 核心逻辑单元测试（16 项）
npm run test:browser     # 浏览器冒烟测试（使用本机缓存的 Chromium）
```

## 数据格式

导出文件为带版本号的 JSON：

```json
{
  "format": "fault-tree-editor",
  "version": 1,
  "rootId": "n_...",
  "nodes": {
    "n_...": { "id": "n_...", "type": "and", "label": "顶事件", "children": ["n_..."] }
  }
}
```

导入时任一结构约束不满足都会报错并拒绝加载，不会产生静默损坏的树。

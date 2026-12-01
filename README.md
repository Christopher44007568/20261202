# 设计令牌依赖图 · Design Token Dependency Graph

一个零依赖、可独立启动的 CSS 设计令牌依赖图工具：用 **Web Components + 原生 SVG** 表达颜色、间距、字体与语义别名之间的引用关系，自动检测**循环引用、未使用令牌、跨主题覆盖冲突与悬空引用**，支持主题切换查看每个令牌的最终解析值，以及令牌重命名后的引用同步 / 待修复清单流程。

## 功能一览

- **SVG 依赖图**：83 个令牌节点 + 3 个缺失目标幽灵节点、62 条去重引用边（同一边可携带基础/多主题作用域）；力导向布局（类别簇初始化 + 弹簧/斥力/AABB 碰撞），支持滚轮缩放、空白拖拽平移、节点拖拽、适配、重排、悬停高亮邻接、单击选中、双击重命名。
- **四类令牌**：`color`（色板，节点直接显示解析色）、`spacing`（尺度/圆角，显示比例标尺）、`font`（字体栈/字号/字重/行高与复合 `font` 简写，节点显示 `Aa`）、`alias`（语义别名，菱形标记）。
- **三种主题**：浅色 `light`、深色 `dark`、高对比 `contrast`。切换主题**只更新解析值与冲突状态，图结构（节点/边/布局）保持不变**（测试中断言 viewport transform 完全一致）。
- **最终解析值**：详情面板展示类型化预览（色块/标尺/字体样例）、完整解析链路、出边/入边（带 `基础/深色/高对比` 作用域标签）、静态资源使用处；顶部列表与图节点标签同步显示当前主题解析值。
- **四类检测**：
  - 循环引用：Tarjan SCC +  elementary cycle 枚举，红色高亮环路边与节点，解析器返回结构化 cycle 错误。
  - 未使用令牌：无任何入边且无 `usages` 静态资源记录（预置 15 个，含废弃 legacy 令牌）。
  - 跨主题覆盖冲突：覆盖值断链、类型域不兼容（如间距令牌被覆盖为 `#000000`、间距别名在深色主题指向颜色别名）、同一令牌跨主题落入不同值类型域；图节点用实心琥珀环表示当前主题活跃冲突、虚线琥珀点表示跨主题冲突。
  - 待修复引用：3 条预置悬空引用（基础结构化、复合模板内联、主题覆盖各一），支持候选令牌「重新指向」或「移除占位」，可忽略；修复后所有分析即时重算。
- **重命名**：对话框展示影响面（各作用域引用数、主题覆盖键数、静态 CSS 变量记录数）；确认后原子改写结构化 `{ref}`、内联 `{id}` 模板、主题覆盖键与 `usages` 片段中的 CSS 变量名；非法 ID / 重名被拒绝；图中节点位置按 ID 迁移，不重新布局。无法自动处理的引用进入「问题清单 → 待修复引用」。
- **导出 CSS**：按当前主题把所有成功解析的令牌导出为 `:root, [data-theme="..."]` 下的 CSS 自定义属性，支持复制与下载 `tokens-<theme>.css`（循环/断链令牌自动跳过并注明）。
- **重置数据**：一键还原内置示例；所有数据为本地 JS 数据文件，无任何网络/CDN 依赖，字体仅使用系统字体栈。

## 快速启动

```bash
# 方式一：内置零依赖 Node 静态服务器（推荐）
node server.js        # 默认 http://127.0.0.1:8123 ，可用 PORT=8080 node server.js

# 方式二：任意静态服务器
python3 -m http.server 8123
# 然后打开 http://127.0.0.1:8123/

# 方式三：直接双击打开 index.html 也可运行（全部为经典脚本，无 ES Module / fetch 依赖）
```

## 验证

```bash
npm test            # 70 项核心引擎断言（图构建/SCC 环/未使用/断链/主题解析/冲突/重命名/修复/布局）
npm run smoke       # CDP 驱动 Chromium 的端到端交互测试，截图输出到 /tmp/tdg-shots
```

## 目录结构

```
index.html                     应用外壳与脚本加载顺序
css/app.css                    外壳布局与主题样式
server.js                      零依赖静态服务器
js/data/tokens.data.js        令牌数据集（83 令牌 / 3 主题 / 23 条静态使用记录 / 预置问题）
js/core/util.js                引用提取、类型判定、ID 校验、CSS 变量名映射
js/core/resolver.js            主题感知递归解析（环/断链结构化错误、链路与 parts）
js/core/analysis.js            图构建、Tarjan SCC 环、未使用、断链、跨主题冲突
js/core/layout.js              力导向布局 + AABB 碰撞 + 卡片矩形求交
js/core/store.js               可观测状态、重命名改写、修复动作、重置
js/components/ui-shared.js     Shadow DOM 共享样式
js/components/theme-switcher.js <theme-switcher>
js/components/token-list.js     <token-list> 搜索/分类筛选/状态标记
js/components/token-graph.js    <token-graph> SVG 图（渲染/缩放/拖拽/交互）
js/components/token-detail.js    <token-detail> 解析值/链路/引用/使用处
js/components/issue-panel.js     <issue-panel> 环/未使用/冲突/待修复清单
js/components/rename-dialog.js  <rename-dialog>
js/components/export-dialog.js   <export-dialog>
js/components/toast.js          <app-toast>
js/app.js                      标签页、徽章、快捷键与接线
assets/token-usage.css         与令牌变量对应的示例消费者样式
test/run-tests.js              核心引擎测试
test/browser-smoke.mjs         CDP 浏览器冒烟与交互测试
```

## 数据模型

```js
token = { id: 'semantic.color.primary', category: 'color|spacing|font|alias',
          value: '#2563eb' | '16px' | 700 | { ref: 'color.blue.600' }
                 | '{font.weight.bold} {font.size.2xl} {font.family.sans}',
          desc: '中文说明' }
theme = { id: 'dark', label: '深色', overrides: { 'semantic.color.primary': { ref: 'color.blue.400' } } }
usage = { token: 'semantic.color.primary', file: 'src/components/Button.css',
          selector: '.btn-primary', property: 'background',
          snippet: 'background: var(--semantic-color-primary);' }
```

图拓扑在加载时由**基础值 + 所有主题覆盖**中的全部引用一次性构建（含缺失目标幽灵节点）；主题切换只选择不同的有效取值，因此图结构不变。

## 设计说明

- 所有组件使用 Shadow DOM 封装，样式随组件内聚；应用外壳样式在 `css/app.css`。
- 图为纯 SVG：边为手工计算的卡片矩形边界交点 + 三角形箭头，不依赖任何图形库。
- 布局为确定性初始化 + 同步力模拟（约 360  tick），首屏即可得到稳定结果；重命名/修复采用温启动保留节点位置。
- 预置问题均为真实可修复数据：在「问题清单」中完成全部修复后，徽章计数与图上标记会实时归零/更新。

# 本地网络拓扑规划器

纯前端实现的本地网络拓扑规划器，使用 **Web Components + 原生 SVG** 构建，无运行时第三方依赖。
节点、连线、分区策略与诊断基线全部从本地样例 `data/sample.json` 载入。

## 运行

```bash
npm start            # 等价于 python3 -m http.server 8080
# 浏览器打开 http://127.0.0.1:8080/topology-planner/
```

> 浏览器以 `file://` 打开会拦截 `fetch` 加载本地 JSON，请使用静态服务器。

## 测试

```bash
npm test             # 纯 Node 逻辑测试（无需任何依赖）
npm run test:dom     # 额外的 jsdom 组件冒烟测试（复用系统中的 jsdom）
```

## 功能

- 节点类型：路由器、交换机、主机；每个节点带端口列表与容量（Mbps），WAN 端口用 `role: "wan"` 标记。
- 安全分区：`zones` 定义矩形区域，`zonePolicies` 定义分区之间放通的链路模式。
- 连线属性：两端节点/端口、端口方向（`bidirectional` / `egress` / `ingress`）、带宽（Mbps）、链路模式（`full` / `half`）。
- SVG 画布：分区底色、节点拖拽、连线方向箭头与带宽标签、诊断角标与非法连接红色虚线。
- 把节点拖入另一个分区并松开，或在右侧检查器切换分区，模型会立即重算全部诊断。
- 工具栏支持导出 JSON 快照、重新导入快照（含往返校验）、重置为本地样例。

## 诊断规则（`src/diagnostics.js`）

| 规则 | 含义 | 判定方式 |
| --- | --- | --- |
| `no-egress` | 无出口子网 | 按连线求连通分量，分量内没有任何 `wan` 端口即报错 |
| `port-overusage` | 端口超配 | 端口上所有连线带宽累计超过端口 `capacity` 即告警 |
| `illegal-zone` | 跨分区非法连接 | 跨分区连线必须被 `zonePolicies` 放通；全双工要求双向策略，半双工按 `egress → ingress` 实际流向匹配 |
| `dangling-link` / `port-conflict` / `bad-direction` | 数据完整性辅助规则 | 悬空端口、端口重复占用、两端方向不兼容 |

## 导入导出往返

导出快照包含 `zones`、`zonePolicies`、`nodes`、`links` 与 `diagnosticSummary`。
导入时 `verifyRoundTrip` 会用同一份诊断引擎重新计算，并比对节点数、连线数、诊断总数及各规则数量，
全部一致才允许载入（对应测试：`test/diagnostics.test.js` 的“导出快照重新导入后节点、连线、诊断数量一致”）。

## 目录

```
data/sample.json                 本地样例（含 expectedDiagnostics 基线）
src/diagnostics.js               纯函数诊断引擎
src/model.js                     TopologyModel：状态、节点移动、变更事件
src/io.js                        快照解析、序列化、往返校验
src/components/topology-canvas.js    SVG 画布（分区/连线/节点/拖拽）
src/components/inspector-panel.js   节点属性与分区切换
src/components/diagnostic-list.js   全局诊断列表
src/components/topology-toolbar.js  导入/导出/重置工具栏
test/                            Node 测试与 jsdom 冒烟测试
```

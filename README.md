# 路径工作室 · Decision Path Studio

纯浏览器端的决策树路径编辑器，基于 **Svelte 5（runes）+ Vite + SVG** 实现。
条件节点按字段取值分流，支持优先级分支与默认分支；样例输入、路径追踪、
配置诊断全部在本地完成，不发起任何业务网络请求。

## 功能

- **条件节点 / 叶子结果 / 默认分支**：字段库维护取值集合，条件节点按
  P1、P2… 自上而下匹配，未命中时回落默认分支。
- **三类配置诊断**
  - 未覆盖取值：未显式覆盖且无默认分支时报错误，有默认兜底时降级为提示。
  - 重复优先级：同一条件节点内分支取值重复，标红后置分支。
  - 不可达分支：取值被更高优先级完全遮蔽，或默认分支在全量覆盖后永不生效；
    孤立节点同样会被标记。
- **样例路径追踪**：SVG 拓扑实时高亮命中的节点与边，右侧逐步展示
  `字段 = 取值` 与命中优先级，抵达叶子结果或报告断流原因。
- **分支排序即时重算**：Inspector 中上移/下移分支后，样例路径基于新优先级
  立即重新计算并弹出确认提示。
- **字段删除保护**：仍被条件节点引用的字段禁止删除，锁定图标并提示引用清单；
  未引用字段才允许删除。
- **本地优先**：模型与样例输入持久化在 `localStorage`，支持导出 JSON、
  重置示例；页面无任何外部请求。

## 目录结构

```
src/
  lib/
    model.js       节点/字段/分支数据模型与遍历工具
    validation.js  未覆盖、重复优先级、不可达等纯函数诊断
    tracer.js      样例输入路径追踪（含默认分支与断流原因）
    layout.js      SVG 递归分层布局与贝塞尔连边
    sample.js      会员权益路由示例数据
    studio.svelte.js  rune 状态仓库（所有编辑操作的唯一入口）
  components/      TopBar / FieldPanel / TopologyCanvas /
                   TreeCard / Simulator / ValidationPanel /
                   Inspector / Toasts
tests/
  engine.test.js   逻辑层单元测试（Vitest，12 个用例）
  e2e.smoke.js     Playwright 冒烟测试（16 项浏览器断言）
```

## 常用命令

```bash
npm install
npm run dev        # 本地开发
npm run build      # 生产构建
npm test           # 逻辑层单元测试
npm run test:e2e   # 端到端冒烟测试（自动启停 5199 端口的 Vite）
```

> 若环境带有失效的本地代理，安装依赖前可取消 `http_proxy/https_proxy`
> 环境变量；仓库 `.npmrc` 已指向 npmmirror。

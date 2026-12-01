# 地貌调查工作区（完全离线）

记录地貌观察点、文本结论与附件引用的单页应用。React + TypeScript 实现，
运行所需的一切（`index.html`、`styles.css`、`dist/app.js`）都在仓库内，
断网环境下直接用浏览器打开 `index.html` 或运行本地静态服务即可使用。

## 使用

```bash
npm run serve        # 本地静态服务，默认 http://localhost:8080（PORT=xxxx 可改）
# 或者直接用浏览器打开 index.html
```

## 离线可靠性设计

- **每次编辑先入本地队列**：所有修改序列化为操作（op），同步写入
  `localStorage` 的写前日志（write-ahead log），再应用到内存状态。
  刷新、关闭标签页、崩溃都不会丢失已提交的修改。
- **幂等重放**：每个 op 有唯一 `opId`，记录使用客户端生成的稳定 id 做
  upsert。同一队列连续重放任意多次（如重启恢复）不会产生重复记录。
- **防重复点击**：保存按钮在一次编辑会话内复用同一个 `opId`，重复提交是
  空操作；按钮在保存期间同时禁用。
- **草稿自动保存**：编辑表单每次变更都持久化草稿，强制刷新后重新打开
  页面会恢复未保存的文本与附件引用。

## 开发

```bash
npm install          # 安装开发依赖（react / esbuild / vitest）
npm test             # 核心队列幂等性 + jsdom 界面测试
npm run typecheck    # TypeScript 检查
npm run build        # 重新打包 dist/app.js（提交前请运行）
```

## 结构

- `src/core/` — 与框架无关的离线引擎：类型、幂等 reducer、持久化队列、草稿
- `src/ui/` — React 界面：观察点列表、编辑器、附件引用
- `tests/` — vitest 测试（含 jsdom 端到端：保存入队、刷新恢复草稿）
- `dist/` — 已构建的离线运行产物（随仓库提交）

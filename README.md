# Stepwise · 离线缺陷复现记录器

一个完全在浏览器本地运行的缺陷复现记录工具。按会话时间记录操作步骤、预期结果、实际结果与截图引用，支持暂停/继续，并导出可重放的事件序列。

## 直接运行

仓库内的 `index.html`、`app.js` 和 `styles.css` 就是完整运行产物，不依赖任何 CDN 或外部运行时：

```bash
python3 -m http.server 4173
# 打开 http://127.0.0.1:4173/
```

也可以直接用浏览器打开 `index.html`。Web Components、计时、持久化和导出逻辑均由仓库内的 TypeScript 编译而来。

## 功能

- 以会话起点为基准，为每个步骤记录相对时间；界面同时保留绝对记录时间。
- 记录操作步骤、预期结果、实际结果、结果标记和截图引用。
- 截图引用支持文件名/链接，以及本地图片上传（本地图片会压缩后离线保存）。
- 暂停时冻结计时；继续后从冻结位置恢复。
- 草稿随输入即时写入本地存储，强制关闭或刷新后可恢复。
- 计时基于“已累计时长 + 当前运行起点”，重开页面后仍可恢复准确计时。
- 截图引用按独立 ID 保存；删除引用只影响该截图，不会改写或删除同一步骤的其他文字。
- 导出 `*.replay.json`，包含事件相对时间、绝对时间、预期/实际结果、结果标记和截图引用。

## 数据结构

页面状态保存在 `localStorage` 的 `stepwise-repro-recorder:v1` 键中。核心结构如下：

```ts
interface RecorderState {
  version: 1;
  sessionId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  status: "recording" | "paused";
  accumulatedMs: number;
  runStartedAt: number | null;
  pausedAt: number | null;
  events: ReproEvent[];
  draft: StepDraft;
}
```

导出格式为 `stepwise.offline-repro` JSON v1。`replay.events[]` 中每个事件都带 `atMs`（相对会话起点）和 `at`（格式化时间），可直接作为回放序列的时间轴。

## 开发与构建

```bash
npm install
npm run check
npm run build
```

`npm run build` 使用 esbuild 将 `src/app.ts` 及其引用的 Web Components 打包为单文件 `app.js`，并同步 `src/styles.css`。`npm run check` 使用 TypeScript 严格模式做类型检查。

主要源码：

- `src/app.ts`：应用壳、事件路由、导出与截图处理
- `src/store.ts`：状态、计时与本地持久化
- `src/components/`：`recorder-clock`、`step-composer`、`event-timeline`、`screenshot-gallery`
- `src/models.ts` / `src/utils.ts`：数据模型与导出工具

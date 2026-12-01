# 译边 MARGIN · 离线翻译笔记工作区

基于 Svelte 5、TypeScript 和 Vite 的本地优先翻译工作台。示例文档为阿拉伯语 → 简体中文，逐段展示原文 RTL 方向、译文和段落批注。

## 功能

- 按段落记录“术语 / 疑问 / 建议”三类批注，支持引文锚点。
- 编辑原文或译文后，该段所有批注自动标记为待复核；引文仍存在时同步位置，消失时标记锚点丢失。
- 版本快照只保存正文。恢复旧版本时，当前批注会保留并按引文重新匹配；匹配失败可手动重新锚定。
- 每次恢复前自动备份当前正文，避免误操作丢失内容。
- 示例数据、正文、批注、版本和当前段落状态均保存在 `localStorage` 的 `margin.workspace.v1` 键中。
- 支持 JSON 导出、手动快照、`Ctrl/Cmd + S` 快捷快照及示例数据重载。

## 本地运行

```bash
npm install
npm run dev
```

构建与检查：

```bash
npm run check
npm run test
npm run build
```

主要逻辑位于 `src/lib/anchors.ts` 和 `src/lib/operations.ts`，本地状态封装在 `src/lib/store.svelte.ts`。

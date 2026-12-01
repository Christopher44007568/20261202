# 培训测验编排器

基于 **Svelte 5（runes）+ TypeScript + Vite** 的纯前端培训测验编排工具，无后端依赖：
题型卡片、分组、分值、条件跳转全部通过拖拽与内联编辑完成，并提供学员视图预览与错误定位。

## 启动

```bash
npm install
npm run dev        # 本地开发
npm run check      # svelte-check 类型与无障碍检查
npm run test       # Vitest 单元测试（27 个用例）
npm run build      # 生产构建到 dist/
```

> 若环境中本地代理不可用，npm 命令前可临时取消代理变量：
> `env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY npm install`

## 功能与验收对照

| 需求 | 实现位置 |
| --- | --- |
| 题型卡片（单选/多选/填空/判断） | `src/lib/types.ts`、`src/components/QuestionCard.svelte` |
| 分组与分组循环即时提示 | `src/components/GroupColumn.svelte`、`store.svelte.ts#toggleGroupRepeat` |
| 分值配置 | 卡片编辑区分值输入，校验非正分值告警 |
| 条件跳转拖拽式配置 | `src/components/JumpEditor.svelte`，支持选项 / 填空对错 / 判断对错触发，目标为任意题目、下一题或结束 |
| 拖拽跨组保持题型与分值 | `store.svelte.ts#moveQuestions` 仅改 `groupId` 与顺序，题目内容不变，有单测覆盖 |
| 删除被跳转引用的题目必须阻止 | `store.svelte.ts#deleteQuestion` + `validation.ts#findReferences`，卡片同步展示引用来源 |
| 依赖 / 循环即时提示 | `validation.ts#detectCycleFrom/detectAnyCycle`，配置跳转即检测成环并 Toast 提示 |
| 学员视图预览，路径与配置一致 | `src/lib/preview.ts`（`PreviewSession` / `runPreview`）与 `src/components/PreviewPanel.svelte` |
| 错误定位 | `src/components/IssuePanel.svelte` 点击问题条目滚动并高亮卡片 / 分组 |
| 撤销整批布局后顺序与分组完全恢复 | 所有布局修改走 `store.svelte.ts#transaction` 快照，单事务单历史条目，`undo/redo` 有单测 |

## 关键设计

- **事务式历史**：每次结构性修改前对 `QuizState` 做深快照，批量拖拽（含多选）、自动整理、分组排序都只产生一条历史记录，一次撤销即恢复完整顺序与分组。
- **跳转图校验**：`NEXT` / `END` 哨兵不参与成环；DFS 检测题目间显式跳转环，并覆盖悬空目标、自跳转、失效选项触发、空标题、空分组等问题。错误阻断预览，警告不阻断。
- **预览引擎**：按分组顺序展开题目，命中跳转则覆盖默认顺序；分组循环在组尾回到组首；同一题最多进入 3 次、总步数上限 200，防止无限循环，触发保护时在结果页提示。
- **判分**：选择类全对且无误选得满分，填空忽略大小写与首尾空格，结果页展示总分与逐步路径（含每步实际去向与得分）。
- **纯前端**：状态保存在 Svelte runes  store 中，刷新后回到内置示例数据，无需任何服务端。

## 目录结构

```
src/
  lib/
    types.ts            领域模型与常量
    id.ts               id 生成与深拷贝
    seed.ts             内置示例测验
    validation.ts       引用查询、环检测、全量校验
    preview.ts          判分、跳转解析、路径模拟与有状态会话
    store.svelte.ts     runes 状态、事务撤销/重做、全部变更操作
    *.test.ts           领域逻辑单元测试
  components/           编排板、分组列、题卡、跳转编辑、预览、问题面板、Toast
  App.svelte            顶部工具栏与编排/预览双视图
```

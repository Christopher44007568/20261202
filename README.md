# 班次任务交接台

本地运行的班次任务交接工作集。使用 Vue 3 + TypeScript + Vite 实现，不接模型 API、远程数据库或平台账号能力。

## 运行

```bash
npm install
npm run dev
```

应用默认运行在 `http://127.0.0.1:4200`。验收脚本需要先启动 dev server，再执行：

```bash
npm run build
npm run smoke
```

## 核心能力

- 每个本地角色拥有独立工作集，包括事项、备注、附件引用和视图状态。
- 一键演示会把早班周敏的未完成事项交接给晚班陈睿，并保留晚班自有事项。
- 导出 `.json` 交接包时只打包未完成事项，同时携带搜索词、筛选、排序和看板/列表模式。
- 文件导入后可恢复交接方的视图状态；备注与附件引用按稳定 ID 增量去重。
- 同一交接包可重复导入，不重复创建事项、备注或附件引用。
- `takeoverAllowed=false` 的事项以“仅同步”方式加入，后续导入不会覆盖。
- 接收方保存过的事项字段自动进入保护列表；后续导入保留本机值并记录在合并报告中。

## 交接包格式

```text
kind: shift-handover-package
formatVersion: 1
items[]: 未完成事项（含 takeoverAllowed、notes、attachments）
viewState: query / statusFilter / priorityFilter / tagFilter / sort / viewMode
contentHash: 对业务数据的 FNV-1a 校验值
```

附件仅保存名称、类型和本机引用路径，不包含文件本体，也不会上传。

## 本地数据与合并规则

角色与所有工作集保存在 `localStorage` 的 `shift-handover-desk:v1` 键中。应用没有后端、登录、遥测或外部数据请求。

1. 新事项直接加入当前工作集；未授权事项也只作为同步卡片存在。
2. 已存在且未授权接管的事项不更新，计入“未授权跳过”。
3. 允许接管的事项按字段更新；接收方改写过并被保护的字段保留本机值。
4. 备注与附件引用按 ID 合并，重复导入不会重复添加。
5. 合并后恢复交接包的视图状态，并提供“重新应用交接视图”入口。

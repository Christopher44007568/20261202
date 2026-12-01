# 活动场地检查表（Svelte + TypeScript）

分区域、分设施的活动场地安全检查前端应用。纯 Svelte 5 + TypeScript 实现，
**不接后端、不接模型接口**；草稿、照片引用与提交记录仅保存在浏览器本地。

## 功能对照

- **分区域、分设施**：两个区域标签页（`A 区 · 主会场` 10 项、`B 区 · 互动与后勤区` 8 项），
  每个区域下含 2 个设施分组，共 18 个检查项、7 条依赖补充项。
- **检查项四要素**：条件判定（正常/异常 + 异常类型 + 描述）、照片引用（上传压缩图或引用内置证据图库，
  自动生成 `IMG-xxx-001` 引用号，可预览/删除）、复查人（姓名输入 + 花名册快捷选择）、
  整改状态（待整改 / 整改中 / 已整改待复查 / 复查闭环 + 整改说明）。
- **依赖动态展开**：检查项通过 `dependsOn` 声明依赖；父项判定为「异常」时，下游补充检查项
  （可多级）与内嵌补充问题（数值/选择/单选/文本）动态展开。
- **联动重开范围**：异常条件变化时，纯函数归约 `applyVerdictChange` 只重置该检查项的传递下游依赖，
  父项自身与所有无关检查项草稿保留，并弹出重开项编号提示。
- **标签页切换保草稿、保焦点**：两个区域面板常驻 DOM（非活动面板 `display:none`），状态在
  rune store 中按 `区域::检查项` 分键、按区域分片写入 `localStorage`；字段带 `data-focus-key`，
  切回区域时自动恢复上次聚焦字段。另监听 `storage` 事件，支持多个浏览器标签页并行处理不同区域。
- **提交拦截**：最终提交执行全量校验；未判定项、异常项缺少必需照片（关键项 2 张）、
  缺少复查人、必填补充问题未答都会生成阻断问题抽屉，可「前往处理」自动切区、高亮卡片并聚焦字段。
- **两标签页汇总不重不漏**：汇总视图按目录顺序为每个检查项生成恰好一行，
  `checkAggregationIntegrity` 校验聚合键 `zoneId::itemId` 的唯一性与目录覆盖率，
  页面常驻「重复键 0 · 遗漏 0」口径徽章；支持筛选、打印/PDF、导出汇总 JSON。

## 快速开始

```bash
npm install
npm run dev        # 开发服务器 http://127.0.0.1:5180
npm run build      # 类型无关的生产构建（vite build）
npm run preview    # 预览构建产物 http://127.0.0.1:4180
npm run check      # svelte-check 类型与模板检查（0 error / 0 warning）
npm test           # Vitest 核心语义测试（11 项）
npm run smoke      # Puppeteer 端到端冒烟（需本机 Chrome，可用 CHROME_BIN 指定）
```

> 安装依赖时如本机存在失效代理，可绕过代理执行：
> `env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY npm install`

## 目录结构

- `src/lib/types.ts`：领域类型（检查项、响应、照片、问题、汇总行等）。
- `src/lib/catalog-zones.ts` / `catalog-items-a.ts` / `catalog-items-b.ts`：区域、设施与检查项目录。
- `src/lib/catalog.ts`：目录索引、唯一键、反向依赖图与下游闭包 `descendantIds`。
- `src/lib/checklist-core.ts`：依赖激活、选择性重开归约、校验、聚合与口径完整性（纯函数，可单测）。
- `src/lib/store.svelte.ts`：Svelte 5 rune 全局 store、持久化、焦点请求、提交与导出。
- `src/lib/photos.ts`：照片引用号、上传图片压缩、内置 SVG 证据图、JSON 下载。
- `src/components/`：`ZoneTabs`、`ZonePanel`、`FacilityGroup`、`CheckItemCard`、
  `QuestionField`、`PhotoField`、`SummaryView`、`IssuesPanel`、`ChromeOverlays`。
- `scripts/smoke.mjs`：真实浏览器端到端冒烟（29 项断言）。
- `src/app.css`：全部样式（含响应式与打印样式）。

## 验证结果

- `npm run check`：0 errors / 0 warnings。
- `npm test`：11/11 通过，覆盖目录口径、依赖展开、选择性重开、提交拦截与汇总完整性。
- `npm run smoke`：29/29 通过（真实 Chrome），覆盖切换保草稿/焦点、依赖联动、
  缺照片/复查人拦截、定位聚焦、合法提交、汇总 18 行无重复遗漏、刷新持久化、零页面错误。

Repository initialized for 20261202.

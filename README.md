# 离线合规证据采集包（Offline Evidence Collector）

纯 **React + TypeScript** 实现的离线合规证据采集工具。支持在多个“设备标签页”中
维护证据说明与文件引用，将内容打包为带清单（`manifest.json`）的本地项目，并能合并
两个标签页各自产出的证据包。运行时不产生任何对外网络请求。

## 离线保证

- 运行时依赖只有 `react` / `react-dom`，压缩、哈希、ZIP 读写均为自研本地实现
  （Web Crypto `SHA-256`、`CompressionStream`/`DecompressionStream`、CRC32）。
- 页面通过 CSP 锁定 `connect-src 'none'`、`default-src 'none'`，浏览器层面禁止外联。
- 所有状态与附件字节保存在本机 IndexedDB；导出仅通过本地 `Blob` 下载。
- 构建期需要 npm 安装依赖，产物（`dist/`）可完全离线打开使用。

## 快速开始

```bash
npm install
npm run dev        # 本地开发（127.0.0.1）
npm run build      # 类型检查 + 生产构建到 dist/
npm run preview    # 离线预览生产构建
npm test           # 运行 Vitest 单元/端到端逻辑测试（21 个用例）
```

## 数据模型

- **设备标签页（DeviceTab）**：采集来源，可新增、重命名、删除，证据归属于标签页。
- **附件（FileRecord）**：内容寻址，`id` 即文件字节的 SHA-256。相同文件在任意
  标签页或证据包中共享同一 id，重复引用只保存一份字节。
- **证据（Evidence）**：标题、说明文本、附件 id 列表，归属一个设备标签页。
- **清单（Manifest）**：包内 `manifest.json`，含标签页、附件元数据、证据与包级摘要
  （标签页数、证据数、去重附件数、附件总字节）。

## 打包格式

- **ZIP 本地项目**：`manifest.json` + `attachments/<哈希前缀>-<原文件名>`，
  使用 Store/Deflate 写入，导入时逐条做 CRC32 与 SHA-256 核验。
- **JSON 单文件包**：`{ format, manifest, blobs }`，附件以 Base64 内嵌，便于流转。
- 两种格式均由导入向导自动识别（按文件头嗅探）。

## 校验规则（分别报告）

`validatePackage` 输出三类相互独立的问题，任一存在时状态只能是 `incomplete`：

1. **缺失附件** `missingAttachments`：证据引用了附件，但包内没有对应字节，
   附带文件名与引用该附件的证据 id 列表。
2. **摘要失配** `summaryMismatches`：清单 `summary` 与按实际内容重算的摘要逐字段
   对比（声明值 vs 实际值）。
3. **结构问题** `structuralErrors`：schema 版本、哈希合法性、悬空引用等。

## 合并与冲突

- 附件按内容哈希并集合并，重复引用自动去重并在合并报告中计数。
- 证据按 id 匹配：完全相同记为重复证据；标题/说明不一致报 `description` 冲突，
  附件集合不一致报 `attachments` 冲突。
- 每个冲突必须由人工选择“保留当前版本 / 采用导入版本”。**未解决全部冲突时
  `resolved=false`，确认按钮禁用，且 `effectiveStatus` 强制降级为 `incomplete`，
  系统不会生成“完整”状态。**
- 合并结果在写入工作区前再次执行完整性校验，缺失附件/摘要失配会阻断写入。

## 目录结构

```
src/
  core/            # 纯 TS 领域逻辑（可独立测试，不依赖 React/DOM API 之外的东西）
    types.ts       # 领域模型与序列化类型
    workspace.ts   # 工作区操作与摘要/清单构建
    validation.ts  # 缺失附件、摘要失配、结构问题校验
    merge.ts       # 双包合并、冲突检测与裁决
    conflictGate.ts# 未解决冲突 → 禁止 complete 的闸门
    packageIO.ts   # JSON/ZIP 导出与导入、哈希核验
    zipWriter.ts / zipReader.ts / crc32.ts  # 自研本地 ZIP
    storage.ts     # IndexedDB 持久化
  ui/              # React 组件与状态 Hook
```

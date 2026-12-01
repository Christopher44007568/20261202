# 生产路线换线步骤差异推演器

加载两套本地产线工序，按设备、工具、人员角色与阻塞条件对齐步骤，在并排视图中区分
**可复用 / 冲突 / 换线移除 / 必须新增** 四类结果，支持锁定共用步骤并预览换线后的时间窗。
前端基于 React 19 + TypeScript + Vite，路线数据、模拟结果与视图状态全部保存在浏览器
`localStorage`，无后端依赖。

## 运行

```bash
npm install
npm run dev      # 开发服务器
npm test         # 29 个单元/集成测试（Vitest + Testing Library）
npm run build    # 类型检查 + 生产构建
```

## 需求对照

| 需求 | 实现位置 |
| --- | --- |
| 两套本地工序加载 | `src/data/sampleRoutes.ts` 内置 A/B 线；`RouteIO.tsx` 支持 JSON 导入/导出 |
| 按设备、工具、角色、阻塞条件对齐 | `src/engine/alignment.ts` 的结构签名（刻意不含 id/name） |
| 并排显示可复用/冲突/新增/移除 | `src/components/DiffView.tsx` + `StepCard.tsx` |
| 产品路线切换 | 工具栏路线下拉、换线方向 A→B / B→A |
| 锁定共用步骤 + 时间窗预览 | `LockPanel.tsx`、`PreviewPanel.tsx`、`GanttChart.tsx` |
| 数据/结果/视图状态存浏览器 | `src/store/AppContext.tsx`，键 `changeover-simulator:v1` |
| 重名步骤、不同顺序不得错配 | 两阶段匹配：完整签名优先、同设备桶内按序号配对；见 `alignment.test.ts` |
| 改一条前置关系只重算受影响路线 | 版本号 + 结构指纹备忘录 `selectors.ts`，未变路线缓存命中 |
| 撤销后布局/锁定/比较结果恢复 | 快照历史栈 `reducer.ts`，旧指纹排程缓存保留并重新命中 |

## 对齐算法（为什么重名不会错配）

1. 为每个步骤计算结构签名：设备 + 工具集合 + 角色集合 + 阻塞条件集合 + 时长，
   **名称与 id 不参与**。
2. 阶段一：两侧签名完全一致的步骤按各自路线中的出现顺序一一配对 → 可复用。
3. 阶段二：剩余步骤按设备分桶，同桶内按序号配对 → 冲突，并给出字段级差异。
4. 仍未匹配的步骤：来源侧为“换线移除”，目标侧为“必须新增”。

样例中两条路线都有两个同名“外观检查”（QC-01 人工 / QC-02 AOI），只会各自对齐；
同一台 `EQ-ASM-01` 上外壳装配与主板装配顺序互换，仍按设备稳定配对并提示名称交叉。

## 按需重算与撤销

- 每次结构变更（前置关系、导入替换）仅递增该路线 `version` 并改变其结构指纹。
- 排程结果以 `指纹 + pins` 为键缓存（`memoizedSchedule`），甘特图上的“引擎实际重算次数”
  只在真正调用排程引擎时递增。
- 撤销恢复旧快照后旧指纹重新命中缓存，因此布局、锁定与比较结果逐字节恢复，测试见
  `src/store/__tests__/store.test.ts`。
- 会形成环路或悬空引用的前置编辑在 UI 中禁用并在 reducer 层二次拦截（`validateDag`）。

## 目录结构

```
src/
  engine/        纯函数领域引擎：对齐、DAG 校验、列表调度（无 React 依赖）
  store/         reducer 历史栈、指纹缓存选择器、Context + localStorage
  components/    并排差异、锁定面板、甘特预览、关系编辑、导入导出
  data/          内置样例路线（含重名/错序/增删场景）
```

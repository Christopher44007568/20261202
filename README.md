# 离线审校队列

基于 Svelte 5 + TypeScript 的大体量离线审校队列，状态恢复与冲突处理完全在前端完成（localStorage + storage 事件跨标签页同步）。

## 运行

```bash
npm install
npm run dev      # 开发
npm run build    # 构建
npm run check    # 类型检查
```

逻辑冒烟测试（锚点漂移 / 孤立 / 决定保留）：

```bash
./node_modules/.bin/tsc --ignoreConfig scripts/smoke.ts src/lib/seed.ts src/lib/anchors.ts src/lib/types.ts \
  --outDir /tmp/smoke-out --module commonjs --target es2020 --moduleResolution bundler --skipLibCheck --types node
node /tmp/smoke-out/scripts/smoke.js
```

## 功能

- **审校队列**：种子生成 24 篇文档 / 1200 个审校项，支持通过 / 退回 / 待处理状态与批注。
- **键盘顺序处理**：`J/K` 或 `↑↓` 移动，`A` 通过，`R` 退回，`Enter` 打开详情（双击亦可），`N` 聚焦批注，`U` 撤销批量操作，`Esc` 关闭详情。
- **位置恢复**：每个筛选标签各自记住审校位置，切换筛选、开关详情、刷新页面后均可恢复。
- **锚点漂移检测**：编辑源文档保存后自动重新定位引文锚点，位置移动标记「锚点漂移」，引文消失则进入孤立清单。
- **孤立清单**：删除源文档或锚点丢失的审校项进入孤立清单，已处理决定与批注全部保留。
- **跨标签页冲突**：两个标签页对同一条目做出不同决定时，另一标签页收到冲突提示，可「保留我的」或「接受对方」。
- **批量操作一次撤销**：批量通过 / 退回整批压入一条撤销记录，一次 `U` 或点击「撤销」全部回滚。

## 结构

- `src/lib/types.ts` — 领域模型（审校项、锚点、决定、批注、冲突、撤销记录）
- `src/lib/seed.ts` — 大体量种子数据生成
- `src/lib/anchors.ts` — 锚点漂移检测与孤立化
- `src/lib/persistence.ts` — localStorage 持久化与跨标签页广播
- `src/lib/store.ts` — 队列状态、筛选位置、批量撤销、冲突合并
- `src/lib/*.svelte` — 筛选栏 / 队列 / 详情 / 文档管理 / 冲突对话框

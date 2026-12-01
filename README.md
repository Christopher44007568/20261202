# 20261202

Repository initialized for 20261202.

## 离线样本采集日志（Lit + TypeScript）

纯前端离线应用，不依赖远程服务。

### 运行

```bash
npm install
npm run dev    # 开发
npm run build  # 类型检查 + 生产构建
npm test       # 核心逻辑单元测试
```

### 功能与设计

- **采集记录**：对象编号、访视步骤、采集/处理时间、地点、容器、保存条件、数量、异常说明。
- **派生字段**：`durationMin`（处理时长）依赖两个时间字段，`overLimit`（超窗）依赖时长；
  修改采集时间只沿依赖链重算受影响字段（`src/derived.ts`）。
- **三态字段值**：`empty`（空）、`value`（真实值，含 0）、`exception`（异常值+原因），
  异常沿依赖链传播（`src/model.ts`）。
- **崩溃恢复**：每次编辑防抖写入 IndexedDB，刷新/崩溃后自动恢复草稿。
- **多标签页并行**：BroadcastChannel 同步 + 字段级版本向量合并（`src/merge.ts`）；
  不同字段自动合并，同字段并发冲突保留双方值，任一方解决后自动收敛。
- **整批原子提交**：校验（必填、未解决冲突）失败则整批不提交；
  写入在单个 IndexedDB 事务中完成，任一条失败整体回滚（`src/store.ts`）。

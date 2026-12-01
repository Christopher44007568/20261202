# 20261202

Repository initialized for 20261202.

## 展览动线关系设计器

Vue 3 + SVG 的展览动线规划工具：展厅/展项为节点，可通行路线为连线（方向、步行时长、容量），支持主路径规划、瓶颈与断点分析；关闭展厅后主路径与替代路径同步重算，环形路线保证“起点”唯一。

```bash
npm install
npm run dev        # 开发预览
node scripts/test-graph.mjs   # 图算法逻辑测试
```

- 样例数据：`src/data/sampleMap.json`（展厅、展项、方向与容量配置）
- 图算法：`src/composables/graph.js`（Dijkstra 主路径、K 短简单路径备选、可达性断点检测）

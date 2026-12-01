# CiteWeave · 引文网络编辑器

一个本地优先的文献引用网络工作台。使用 Svelte + SVG 展示文献节点与引用边，支持从本地书目文件生成网络、合并重复文献、拆解错误合并、查看引用簇和标记未被引用的条目。

## 运行

```bash
npm install
npm run dev
```

生产构建：`npm run build`；核心模型测试：`npm test`。

## 导入格式

- BibTeX：`.bib`，引用目标读取自 `references`、`refs`、`cites` 或 `citations` 字段。
- JSON：`.json`，接受 `entries`、`items`、`records`、`works`、`papers`、`nodes` 等数组，也可额外提供 `edges` / `links` / `citations`。
- CSV / TSV：`.csv`、`.tsv`，支持 `title`、`author(s)`、`year`、`venue`、`doi`、`references` 等列。
- RIS：`.ris`，支持 `TY`、`TI`、`AU`、`PY`、`JO`、`DO`、`UR` 等常用标签。

JSON 引用边示例：

```json
{
  "entries": [
    { "id": "a", "title": "Paper A", "year": "2020", "references": ["b"] },
    { "id": "b", "title": "Paper B", "year": "2021" }
  ],
  "edges": [{ "source": "a", "target": "b" }]
}
```

## 数据与合并语义

- 浏览器 localStorage 保存原始书目、合并记录、操作历史和最近一次分析快照，存储键为 `citeweave:workspace:v1`。
- 页面显示边始终由原始条目级引用边映射得到。合并后落在同一节点内的边会作为自引用隐藏，因此任一合并不产生自环。
- 拆分合并记录后，原始引用边会按照来源条目的 ID 重新映射，恢复合并前的节点间关系。
- “未被引用”按当前网络中零入边的节点计算；“引用簇”按当前引文图的连通分量计算。

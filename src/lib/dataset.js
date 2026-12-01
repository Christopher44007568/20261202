// 初始引用簇数据。所有清理/合并操作只修改内存中的本地副本。
export const topics = [
  { id: 't-gnn', label: '图神经网络', color: '#4f8ef7' },
  { id: 't-ir', label: '信息检索', color: '#34b37a' },
  { id: 't-vis', label: '可视化', color: '#f2a541' },
];

export const papers = [
  { id: 'p1', title: 'Graph Attention Networks', authors: 'Veličković et al.', year: 2018, topicId: 't-gnn', source: 'Crossref' },
  { id: 'p2', title: 'Semi-Supervised Classification with Graph Convolutional Networks', authors: 'Kipf & Welling', year: 2017, topicId: 't-gnn', source: 'Crossref' },
  { id: 'p3', title: 'Graph Attention Networks (arXiv preprint)', authors: 'Velickovic et al.', year: 2017, topicId: 't-gnn', source: 'OpenAlex', duplicateOf: 'p1' },
  { id: 'p4', title: 'Inductive Representation Learning on Large Graphs', authors: 'Hamilton et al.', year: 2017, topicId: 't-gnn', source: 'Crossref' },
  { id: 'p5', title: 'BERT: Pre-training of Deep Bidirectional Transformers', authors: 'Devlin et al.', year: 2019, topicId: 't-ir', source: 'Crossref' },
  { id: 'p6', title: 'Dense Passage Retrieval for Open-Domain QA', authors: 'Karpukhin et al.', year: 2020, topicId: 't-ir', source: 'OpenAlex' },
  { id: 'p7', title: 'BERT: Pre-training of Deep Bidirectional Transformers (extended)', authors: 'Devlin et al.', year: 2018, topicId: 't-ir', source: 'DBLP', duplicateOf: 'p5' },
  { id: 'p8', title: 'ColBERT: Efficient and Effective Passage Search', authors: 'Khattab & Zaharia', year: 2020, topicId: 't-ir', source: 'Crossref' },
  { id: 'p9', title: 'D3: Data-Driven Documents', authors: 'Bostock et al.', year: 2011, topicId: 't-vis', source: 'Crossref' },
  { id: 'p10', title: 'The Design of Everyday Visualizations', authors: 'Few', year: 2006, topicId: 't-vis', source: null },
  { id: 'p11', title: 'NodeTrix: A Hybrid Visualization of Social Networks', authors: 'Henry et al.', year: 2007, topicId: 't-vis', source: 'OpenAlex' },
  { id: 'p12', title: 'Unreferenced Survey Notes', authors: 'Unknown', year: 2021, topicId: 't-gnn', source: null },
  { id: 'p13', title: 'Isolated Reading List Draft', authors: 'Unknown', year: 2022, topicId: 't-vis', source: null },
];

// kind: 'cites' 表示 from 引用了 to；sourced=false 表示该边缺乏来源数据。
export const edges = [
  { id: 'e1', from: 'p1', to: 'p2', kind: 'cites', sourced: true },
  { id: 'e2', from: 'p3', to: 'p2', kind: 'cites', sourced: true },
  { id: 'e3', from: 'p4', to: 'p2', kind: 'cites', sourced: true },
  { id: 'e4', from: 'p1', to: 'p4', kind: 'cites', sourced: false },
  { id: 'e5', from: 'p6', to: 'p5', kind: 'cites', sourced: true },
  { id: 'e6', from: 'p7', to: 'p5', kind: 'cites', sourced: true },
  { id: 'e7', from: 'p8', to: 'p5', kind: 'cites', sourced: true },
  { id: 'e8', from: 'p8', to: 'p6', kind: 'cites', sourced: false },
  { id: 'e9', from: 'p11', to: 'p9', kind: 'cites', sourced: true },
  { id: 'e10', from: 'p10', to: 'p9', kind: 'cites', sourced: false },
  { id: 'e11', from: 'p4', to: 'p5', kind: 'cites', sourced: true },
  { id: 'e12', from: 'p11', to: 'p1', kind: 'cites', sourced: false },
];

export function createInitialData() {
  return {
    topics: topics.map((t) => ({ ...t })),
    papers: papers.map((p) => ({ ...p })),
    edges: edges.map((e) => ({ ...e })),
  };
}

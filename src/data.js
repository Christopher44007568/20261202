export const CATEGORIES = {
  foundation: { label: "基础概念", color: "#b7791f", tint: "#fff8e7" },
  paradigm: { label: "学习范式", color: "#147d64", tint: "#edf9f4" },
  model: { label: "模型与方法", color: "#2b6cb0", tint: "#eef6ff" },
  neural: { label: "神经网络", color: "#7857a8", tint: "#f5f0ff" },
  practice: { label: "评估与优化", color: "#c0565d", tint: "#fff1f1" },
};

export const SOURCES = [
  {
    id: "src-book",
    name: "《机器学习》",
    description: "周志华 · 西瓜书",
    kind: "book",
    color: "#d18b31",
  },
  {
    id: "src-course",
    name: "吴恩达课程",
    description: "Machine Learning Specialization",
    kind: "course",
    color: "#3478d4",
  },
  {
    id: "src-wiki",
    name: "维基百科",
    description: "概念词条与交叉引用",
    kind: "web",
    color: "#73808f",
  },
  {
    id: "src-notes",
    name: "个人笔记",
    description: "课程复习与思考",
    kind: "note",
    color: "#d45f82",
  },
  {
    id: "src-paper",
    name: "论文摘录",
    description: "经典论文与综述",
    kind: "paper",
    color: "#7c65b7",
  },
];

export const CONCEPTS = [
  {
    id: "c-ml",
    name: "机器学习",
    aliases: ["Machine Learning", "ML"],
    definition:
      "让计算机从数据中归纳规律，并利用规律对未知数据进行预测或决策的一类方法总称。",
    category: "foundation",
    sourceIds: ["src-book", "src-course", "src-wiki"],
    x: 520,
    y: 72,
  },
  {
    id: "c-supervised",
    name: "监督学习",
    aliases: ["Supervised Learning", "SL"],
    definition:
      "使用带标签样本学习输入到输出的映射；训练目标是让模型在新样本上的预测误差尽可能小。",
    category: "paradigm",
    sourceIds: ["src-book", "src-course", "src-wiki"],
    x: 255,
    y: 218,
  },
  {
    id: "c-supervised-alt",
    name: "有监督学习",
    aliases: ["监督式学习", "Supervised Learning"],
    definition:
      "又称监督学习，指训练数据同时包含特征与目标标签的学习方式。",
    category: "paradigm",
    sourceIds: ["src-notes", "src-course"],
    x: 225,
    y: 558,
  },
  {
    id: "c-unsupervised",
    name: "无监督学习",
    aliases: ["Unsupervised Learning", "UL"],
    definition:
      "在只有输入、没有人工标签的数据中发现结构、模式或分组的学习范式。",
    category: "paradigm",
    sourceIds: ["src-book", "src-course", "src-wiki"],
    x: 520,
    y: 218,
  },
  {
    id: "c-reinforcement",
    name: "强化学习",
    aliases: ["Reinforcement Learning", "RL"],
    definition:
      "智能体通过与环境交互获得奖励信号，并学习使长期回报最大化的策略。",
    category: "paradigm",
    sourceIds: ["src-wiki", "src-notes"],
    x: 785,
    y: 218,
  },
  {
    id: "c-nn",
    name: "神经网络",
    aliases: ["Neural Network", "NN"],
    definition:
      "由多层可学习参数单元组成、通过非线性变换逐层表示数据的计算模型。",
    category: "neural",
    sourceIds: ["src-book", "src-wiki", "src-paper"],
    x: 1010,
    y: 218,
  },
  {
    id: "c-nn-alt",
    name: "人工神经网络",
    aliases: ["Artificial Neural Network", "ANN"],
    definition:
      "受生物神经系统启发构造的计算模型，是神经网络方法的形式化名称。",
    category: "neural",
    sourceIds: ["src-course", "src-notes"],
    x: 1035,
    y: 392,
  },
  {
    id: "c-linear",
    name: "线性回归",
    aliases: ["Linear Regression"],
    definition:
      "假设目标与特征之间存在线性关系，并通过最小化残差平方和拟合参数的回归模型。",
    category: "model",
    sourceIds: ["src-book", "src-course", "src-wiki"],
    x: 115,
    y: 392,
  },
  {
    id: "c-logistic",
    name: "逻辑回归",
    aliases: ["Logistic Regression", "对数几率回归"],
    definition:
      "在线性得分上应用 Sigmoid 函数，用于估计类别概率的分类模型。",
    category: "model",
    sourceIds: ["src-course", "src-notes"],
    x: 310,
    y: 392,
  },
  {
    id: "c-decision",
    name: "决策树",
    aliases: ["Decision Tree"],
    definition:
      "通过递归选择划分特征形成树形结构，并依据叶节点输出预测结果的模型。",
    category: "model",
    sourceIds: ["src-book", "src-wiki"],
    x: 505,
    y: 392,
  },
  {
    id: "c-cluster",
    name: "聚类",
    aliases: ["Clustering", "Cluster Analysis"],
    definition:
      "依据样本之间的相似度，将无标签数据划分为若干组的分析方法。",
    category: "model",
    sourceIds: ["src-wiki", "src-notes"],
    x: 700,
    y: 392,
  },
  {
    id: "c-backprop",
    name: "反向传播",
    aliases: ["Backpropagation", "BP"],
    definition:
      "利用链式法则从输出层向前逐层计算梯度，以高效训练神经网络的算法。",
    category: "practice",
    sourceIds: ["src-paper", "src-wiki", "src-course"],
    x: 895,
    y: 392,
  },
  {
    id: "c-gradient",
    name: "梯度下降",
    aliases: ["Gradient Descent", "GD"],
    definition:
      "沿损失函数负梯度方向迭代更新参数，使目标函数逐步下降的优化方法。",
    category: "practice",
    sourceIds: ["src-book", "src-course", "src-notes"],
    x: 1005,
    y: 572,
  },
  {
    id: "c-dl",
    name: "深度学习",
    aliases: ["Deep Learning", "DL"],
    definition:
      "使用多层神经网络自动学习分层特征表示的机器学习分支。",
    category: "neural",
    sourceIds: ["src-paper", "src-course", "src-wiki"],
    x: 785,
    y: 580,
  },
  {
    id: "c-overfit",
    name: "过拟合",
    aliases: ["Overfitting"],
    definition:
      "模型过度记忆训练样本中的噪声，导致训练误差很低但泛化误差升高的现象。",
    category: "practice",
    sourceIds: ["src-course", "src-notes"],
    x: 475,
    y: 580,
  },
];

export const RELATIONS = [
  ["r-01", "c-ml", "c-supervised", "contains"],
  ["r-02", "c-ml", "c-unsupervised", "contains"],
  ["r-03", "c-ml", "c-reinforcement", "contains"],
  ["r-04", "c-ml", "c-nn", "related"],
  ["r-05", "c-supervised", "c-linear", "contains"],
  ["r-06", "c-supervised", "c-logistic", "contains"],
  ["r-07", "c-supervised", "c-decision", "contains"],
  ["r-08", "c-unsupervised", "c-cluster", "contains"],
  ["r-09", "c-supervised", "c-supervised-alt", "related"],
  ["r-10", "c-nn", "c-nn-alt", "related"],
  ["r-11", "c-nn", "c-dl", "prerequisite"],
  ["r-12", "c-nn", "c-backprop", "contains"],
  ["r-13", "c-gradient", "c-backprop", "prerequisite"],
  ["r-14", "c-linear", "c-gradient", "prerequisite"],
  ["r-15", "c-backprop", "c-dl", "prerequisite"],
  ["r-16", "c-reinforcement", "c-decision", "related"],
  ["r-17", "c-supervised", "c-overfit", "related"],
  ["r-18", "c-cluster", "c-overfit", "related"],
  ["r-19", "c-ml", "c-dl", "related"],
  ["r-20", "c-logistic", "c-linear", "related"],
].map(([id, from, to, type]) => ({ id, from, to, type }));

export const RELATION_TYPES = {
  prerequisite: {
    label: "前置",
    color: "#b7791f",
    description: "学习后者前，建议先掌握前者",
  },
  contains: {
    label: "包含",
    color: "#2b6cb0",
    description: "前者在知识体系中包含后者",
  },
  related: {
    label: "相关",
    color: "#718096",
    description: "两个概念存在交叉或补充关系",
  },
};

export const INITIAL_NOTE =
  "示例数据用于演示。合并只建立概念分组，原始概念、关系和来源均保留在本地浏览器中。";

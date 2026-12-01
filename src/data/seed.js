export const NODE_TYPES = {
  claim: {
    label: '主张',
    short: 'C',
    hint: '需要被论证的核心判断',
    color: '#24594f',
    soft: '#e7f0ec',
  },
  evidence: {
    label: '证据',
    short: 'E',
    hint: '数据、事实或案例依据',
    color: '#46715f',
    soft: '#eaf1e8',
  },
  rebuttal: {
    label: '反驳',
    short: 'R',
    hint: '替代解释或反对意见',
    color: '#a14f42',
    soft: '#f7e8e3',
  },
  qualifier: {
    label: '限定',
    short: 'Q',
    hint: '适用范围与成立条件',
    color: '#9a6c25',
    soft: '#f5edda',
  },
}

export const RELATION_TYPES = {
  support: {
    label: '支持',
    color: '#2d806c',
    soft: '#e4f1ec',
  },
  weaken: {
    label: '削弱',
    color: '#bb5749',
    soft: '#f7e7e3',
  },
}

export const SCENE_SIZE = { width: 1000, height: 710 }

export const seedNodes = [
  {
    id: 'claim-main',
    type: 'claim',
    title: '应优先扩建滨河夜骑网络',
    body: '将滨河绿道作为下一轮慢行系统投入的重点，而非平均铺开。',
    x: 360,
    y: 52,
    width: 250,
    height: 116,
  },
  {
    id: 'qualifier-season',
    type: 'qualifier',
    title: '年均温不低于 10°C',
    body: '适用于四季可骑行城市；冬季严寒地区需单独评估。',
    x: 38,
    y: 236,
    width: 205,
    height: 112,
  },
  {
    id: 'claim-demand',
    type: 'claim',
    title: '通勤需求足以支撑扩容',
    body: '现有骑行流量与沿线人口密度已超过道路承载阈值。',
    x: 278,
    y: 236,
    width: 225,
    height: 116,
  },
  {
    id: 'claim-safety',
    type: 'claim',
    title: '扩容将同步改善骑行安全',
    body: '连续、独立的骑行空间能显著减少机非冲突。',
    x: 565,
    y: 236,
    width: 225,
    height: 116,
  },
  {
    id: 'claim-lighting',
    type: 'claim',
    title: '应同步统一改造照明',
    body: '照明标准与绿道建设分属不同部门，目前尚无预算安排。',
    x: 820,
    y: 236,
    width: 160,
    height: 112,
  },
  {
    id: 'evidence-commute',
    type: 'evidence',
    title: '夜间骑行通勤占比 61%',
    body: '2025 年沿线 6 个社区、1,842 份有效问卷。',
    x: 278,
    y: 470,
    width: 225,
    height: 112,
  },
  {
    id: 'evidence-crash',
    type: 'evidence',
    title: '同类路段事故率下降 32%',
    body: '参考江湾、南浦两地连续骑行道 18 个月数据。',
    x: 565,
    y: 470,
    width: 225,
    height: 112,
  },
  {
    id: 'rebuttal-daylight',
    type: 'rebuttal',
    title: '事故下降主要发生在白天',
    body: '照明改善可能解释夜间收益，不能全部归因于道路扩容。',
    x: 814,
    y: 580,
    width: 176,
    height: 112,
  },
]

export const seedRelations = [
  {
    id: 'rel-qualifier',
    from: 'qualifier-season',
    to: 'claim-main',
    kind: 'support',
    note: '适用边界',
  },
  {
    id: 'rel-demand',
    from: 'claim-demand',
    to: 'claim-main',
    kind: 'support',
    note: '需求依据',
  },
  {
    id: 'rel-safety',
    from: 'claim-safety',
    to: 'claim-main',
    kind: 'support',
    note: '安全依据',
  },
  {
    id: 'rel-commute',
    from: 'evidence-commute',
    to: 'claim-demand',
    kind: 'support',
    note: '实地调研',
  },
  {
    id: 'rel-crash',
    from: 'evidence-crash',
    to: 'claim-safety',
    kind: 'support',
    note: '案例数据',
  },
  {
    id: 'rel-daylight',
    from: 'rebuttal-daylight',
    to: 'evidence-crash',
    kind: 'weaken',
    note: '替代解释',
  },
]

export const seedFilters = {
  relation: 'all',
  view: 'all',
}

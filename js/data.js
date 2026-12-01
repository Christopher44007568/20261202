/*
 * 应急任务依赖图 —— 演示数据
 * 时间约定：所有时间均为相对响应启动时刻 T0（08:00）的分钟数。
 *   win:[lo,hi]  = 允许的“开始窗口”（最早/最晚开始，T+分钟）
 *   dur          = 最短耗时（分钟）
 *   res          = 占用的独占资源 id（null 表示不占用）
 *   alternatives = 替代任务 [{id,label}]，替代节点通过 branch 归入同一条备选路径
 *   col/row      = SVG 分层布局坐标（组件内映射为像素）
 * edges.type   = 'hard' 硬依赖（完成-开始，失败会阻断）| 'soft' 软依赖（协同参考，失败不阻断）
 */
(function (root, factory) {
  var data = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  root.EmergencyData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  return {
    meta: {
      title: '化工储罐泄漏应急处置任务依赖图',
      baseClock: '08:00',
      baseMinutes: 8 * 60,
      goalId: 'T14',
      timeUnit: 'min'
    },

    resources: [
      { id: 'R_CMD',    name: '应急指挥车',     exclusive: true },
      { id: 'R_DRONE',  name: '无人机侦察机组', exclusive: true },
      { id: 'R_COMMS',  name: '通信中继车',     exclusive: true },
      { id: 'R_HAZMAT', name: '防化侦检组',     exclusive: true },
      { id: 'R_SEAL',   name: '堵漏突击队',     exclusive: true },
      { id: 'R_RESCUE', name: '重型搜救队',     exclusive: true },
      { id: 'R_MED',    name: '医疗急救组',     exclusive: true },
      { id: 'R_DECON',  name: '洗消作业组',     exclusive: true }
    ],

    nodes: [
      { id: 'T00', name: '接警启动应急预案', role: '值班指挥中心', dur: 5,  win: [0, 10],   res: null,       col: 0, row: 0.0,  alternatives: [] },
      { id: 'T01', name: '现场态势评估',       role: '现场指挥官',   dur: 10, win: [5, 25],   res: 'R_CMD',    col: 1, row: -1.2, alternatives: [] },
      { id: 'T02', name: '警戒隔离与交通管制', role: '治安交警组',   dur: 15, win: [5, 30],   res: null,       col: 1, row: 1.6,  alternatives: [] },

      { id: 'T03', name: '无人机空中侦察',     role: '无人机操作员', dur: 15, win: [15, 45],  res: 'R_DRONE',  col: 2, row: -2.6, alternatives: [] },
      {
        id: 'T04', name: '危险气体侦检', role: '防化侦检员', dur: 20, win: [15, 50], res: 'R_HAZMAT', col: 2, row: -0.2,
        alternatives: [
          { id: 'T04A', label: '路径α · 无人机红外遥测' },
          { id: 'T04B', label: '路径β · 徒步便携采样' }
        ]
      },
      {
        id: 'T05', name: '人员疏散引导', role: '疏散引导员', dur: 25, win: [20, 60], res: null, col: 2, row: 2.6,
        alternatives: [ { id: 'T05A', label: '社区志愿者疏散引导' } ]
      },

      // T04 的两条替代路径（α / β），各自含一个路径专属回传任务
      { id: 'T04A', name: '无人机红外遥测侦检', role: '无人机侦测员', dur: 18, win: [15, 60], res: 'R_DRONE', col: 3, row: -1.6, altOf: 'T04', branch: 'T04-α', alternatives: [] },
      { id: 'T15A', name: '热像图中继回传',     role: '通信技师',     dur: 10, win: [30, 80], res: 'R_COMMS', col: 4, row: -1.6, branch: 'T04-α', alternatives: [] },
      { id: 'T04B', name: '徒步便携采样侦检',   role: '防化采样员',   dur: 25, win: [15, 55], res: 'R_HAZMAT', col: 3, row: 1.2, altOf: 'T04', branch: 'T04-β', alternatives: [] },
      { id: 'T15B', name: '采样数据专线回传',   role: '通信技师',     dur: 12, win: [35, 90], res: 'R_COMMS', col: 4, row: 1.2, branch: 'T04-β', alternatives: [] },

      // T05 的替代路径
      { id: 'T05A', name: '社区志愿者疏散引导', role: '志愿疏散队', dur: 40, win: [20, 30], res: null, col: 3, row: 3.6, altOf: 'T05', branch: 'T05-α', alternatives: [] },

      // 汇合后的主网络
      { id: 'T06', name: '扩散建模与方案预演', role: '分析工程师', dur: 15, win: [30, 70],  res: null,       col: 5, row: -0.6, alternatives: [] },
      { id: 'T07', name: '工艺断料与堵漏',     role: '堵漏突击队员', dur: 30, win: [40, 90], res: 'R_SEAL',   col: 5, row: 1.4,  alternatives: [] },
      {
        id: 'T08', name: '被困人员搜救', role: '重型搜救队员', dur: 35, win: [45, 110], res: 'R_RESCUE', col: 5, row: 3.4,
        alternatives: [ { id: 'T08A', label: '邻区重型搜救队增援' } ]
      },
      { id: 'T08A', name: '邻区搜救队增援', role: '邻区搜救队', dur: 40, win: [45, 100], res: 'R_RESCUE', col: 6, row: 4.4, altOf: 'T08', branch: 'T08-α', alternatives: [] },

      { id: 'T09',  name: '制定应急处置方案', role: '现场指挥官', dur: 15, win: [50, 95],  res: 'R_CMD',    col: 6, row: 0.4,  alternatives: [] },
      { id: 'T10',  name: '伤员现场急救',       role: '医疗急救师', dur: 20, win: [80, 90],  res: 'R_MED',    col: 6, row: 2.6,  alternatives: [] },
      { id: 'T11',  name: '化学中和与封堵实施', role: '防化处置队', dur: 40, win: [70, 140], res: 'R_HAZMAT', col: 7, row: -0.4, alternatives: [] },
      { id: 'T12',  name: '伤员送医转运',       role: '医疗转运组', dur: 25, win: [110, 180], res: 'R_MED',   col: 7, row: 2.6,  alternatives: [] },
      { id: 'T13',  name: '场地与人员洗消',     role: '洗消作业组', dur: 30, win: [120, 200], res: 'R_DECON', col: 8, row: -0.4, alternatives: [] },
      { id: 'T14',  name: '应急终止与复盘',     role: '指挥中心',   dur: 10, win: [150, 240], res: 'R_CMD',   col: 9, row: 1.0,  alternatives: [] }
    ],

    edges: [
      { from: 'T00', to: 'T01', type: 'hard' },
      { from: 'T00', to: 'T02', type: 'hard' },
      { from: 'T01', to: 'T03', type: 'hard' },
      { from: 'T01', to: 'T04', type: 'hard' },
      { from: 'T02', to: 'T05', type: 'hard' },

      { from: 'T03', to: 'T06', type: 'soft' },
      { from: 'T04', to: 'T06', type: 'hard' },
      { from: 'T04', to: 'T07', type: 'hard' },
      { from: 'T05', to: 'T08', type: 'hard' },

      // T04 替代路径 α 接线
      { from: 'T01', to: 'T04A', type: 'hard' },
      { from: 'T04A', to: 'T15A', type: 'hard' },
      { from: 'T15A', to: 'T06', type: 'hard' },
      { from: 'T15A', to: 'T07', type: 'hard' },
      // T04 替代路径 β 接线
      { from: 'T01', to: 'T04B', type: 'hard', controls: [[1.5, 0.7], [2.5, 1.7]] },
      { from: 'T04B', to: 'T15B', type: 'hard' },
      { from: 'T15B', to: 'T06', type: 'hard' },
      { from: 'T15B', to: 'T07', type: 'hard' },

      // T05 替代路径接线
      { from: 'T02', to: 'T05A', type: 'hard', controls: [[1.5, 3.5], [2.7, 4.5]] },
      { from: 'T05A', to: 'T08', type: 'hard' },
      // T08 替代路径接线
      { from: 'T05', to: 'T08A', type: 'hard' },
      { from: 'T08A', to: 'T10', type: 'hard' },

      // 汇合主链
      { from: 'T06', to: 'T09', type: 'hard' },
      { from: 'T07', to: 'T09', type: 'hard' },
      { from: 'T08', to: 'T10', type: 'hard' },
      { from: 'T09', to: 'T11', type: 'hard' },
      { from: 'T10', to: 'T12', type: 'hard' },
      { from: 'T11', to: 'T13', type: 'hard' },
      { from: 'T12', to: 'T14', type: 'hard' },
      { from: 'T13', to: 'T14', type: 'hard' }
    ]
  };
});

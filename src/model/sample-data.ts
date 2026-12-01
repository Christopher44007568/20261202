import type { PlannerData } from './types';

export const sampleData: PlannerData = {
  resources: [
    { id: 'bench', name: '生物安全操作台', shortName: '操作台', unit: '台', capacity: 2, color: '#58d6c7' },
    { id: 'centrifuge', name: '高速离心机', shortName: '离心机', unit: '台', capacity: 1, color: '#76a9ff' },
    { id: 'analyzer', name: '自动化分析仪', shortName: '分析仪', unit: '台', capacity: 1, color: '#b18cff' },
    { id: 'incubator', name: '恒温培养箱', shortName: '培养箱', unit: '台', capacity: 1, color: '#f1a65a' },
    { id: 'sequencer', name: '高通量测序仪', shortName: '测序仪', unit: '台', capacity: 1, color: '#ff8a7d' },
    { id: 'analyst', name: '实验分析员', shortName: '分析员', unit: '人', capacity: 2, color: '#89d98e' },
  ],
  steps: [
    {
      id: 'A',
      code: 'S-01',
      name: '样本预处理',
      description: '登记样本、核对编号并在操作台完成预处理。',
      duration: 12,
      resources: [{ resourceId: 'bench', amount: 1 }],
      prerequisites: [],
      status: 'planned',
    },
    {
      id: 'B',
      code: 'S-02',
      name: '核酸提取',
      description: '使用离心机与操作台完成核酸提取和纯化。',
      duration: 28,
      resources: [
        { resourceId: 'bench', amount: 1 },
        { resourceId: 'centrifuge', amount: 1 },
      ],
      prerequisites: ['A'],
      status: 'planned',
    },
    {
      id: 'C',
      code: 'S-03',
      name: '试剂配制',
      description: '由分析员配制反应试剂并进行批次标记。',
      duration: 18,
      resources: [
        { resourceId: 'bench', amount: 1 },
        { resourceId: 'analyst', amount: 1 },
      ],
      prerequisites: ['A'],
      status: 'planned',
    },
    {
      id: 'D',
      code: 'S-04',
      name: '文库构建',
      description: '完成文库构建，并在恒温培养箱中孵育。',
      duration: 34,
      resources: [
        { resourceId: 'bench', amount: 1 },
        { resourceId: 'incubator', amount: 1 },
      ],
      prerequisites: ['B', 'C'],
      status: 'planned',
    },
    {
      id: 'E',
      code: 'S-05',
      name: '文库定量',
      description: '在测序仪上完成文库浓度与片段分布检测。',
      duration: 50,
      resources: [
        { resourceId: 'sequencer', amount: 1 },
        { resourceId: 'analyst', amount: 1 },
      ],
      prerequisites: ['C'],
      status: 'planned',
    },
    {
      id: 'F',
      code: 'S-06',
      name: '上机测序',
      description: '将合格文库转入测序仪，执行主测序运行。',
      duration: 45,
      resources: [{ resourceId: 'sequencer', amount: 1 }],
      prerequisites: ['D'],
      status: 'planned',
    },
    {
      id: 'G',
      code: 'S-07',
      name: '快速测序',
      description: '执行快速通道测序，与主测序共享测序仪。',
      duration: 32,
      resources: [{ resourceId: 'sequencer', amount: 1 }],
      prerequisites: ['E'],
      status: 'planned',
    },
    {
      id: 'H',
      code: 'S-08',
      name: '数据整合',
      description: '汇总双通道测序结果并形成实验报告。',
      duration: 24,
      resources: [{ resourceId: 'analyst', amount: 2 }],
      prerequisites: ['F', 'G'],
      status: 'planned',
    },
  ],
};

export function cloneSampleData(): PlannerData {
  return {
    resources: sampleData.resources.map((resource) => ({ ...resource })),
    steps: sampleData.steps.map((step) => ({
      ...step,
      prerequisites: [...step.prerequisites],
      resources: step.resources.map((requirement) => ({ ...requirement })),
    })),
  };
}

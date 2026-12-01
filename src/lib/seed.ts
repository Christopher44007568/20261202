import type { ScheduleVersion, Task } from '../types'
import { deepClone } from './clone'

const oldTasks: Task[] = [
  {
    id: 'T-001',
    title: '需求评审',
    assignee: '林岚',
    resource: '会议室 A',
    start: '2026-12-01',
    end: '2026-12-02',
    dependsOn: []
  },
  {
    id: 'T-002',
    title: '架构设计',
    assignee: '赵启',
    resource: '设计工作站',
    start: '2026-12-03',
    end: '2026-12-06',
    dependsOn: ['T-001']
  },
  {
    id: 'T-003',
    title: '接口开发',
    assignee: '陈默',
    resource: '开发环境',
    start: '2026-12-07',
    end: '2026-12-12',
    dependsOn: ['T-002']
  },
  {
    id: 'T-004',
    title: '联调测试',
    assignee: '周宁',
    resource: '测试环境',
    start: '2026-12-13',
    end: '2026-12-16',
    dependsOn: ['T-003']
  },
  {
    id: 'T-005',
    title: '上线准备',
    assignee: '孙珂',
    resource: '发布窗口',
    start: '2026-12-17',
    end: '2026-12-18',
    dependsOn: ['T-004']
  }
]

const newTasks: Task[] = [
  {
    id: 'T-001',
    title: '需求评审',
    assignee: '林岚',
    resource: '会议室 B',
    start: '2026-12-01',
    end: '2026-12-02',
    dependsOn: []
  },
  {
    id: 'T-002',
    title: '架构设计',
    assignee: '赵启',
    resource: '设计工作站',
    // 整体后移两天
    start: '2026-12-05',
    end: '2026-12-08',
    dependsOn: ['T-001']
  },
  {
    id: 'T-003',
    title: '接口开发',
    assignee: '陈默',
    resource: '开发环境',
    // 未随 T-002 顺延：开始日 12-07 早于 T-002 结束日 12-08，构成依赖冲突
    start: '2026-12-07',
    end: '2026-12-12',
    dependsOn: ['T-002']
  },
  {
    id: 'T-004',
    title: '联调测试',
    assignee: '周宁',
    resource: '测试环境',
    // 随链路顺延，无冲突
    start: '2026-12-15',
    end: '2026-12-18',
    dependsOn: ['T-003']
  },
  // T-005 在新版本中被移除
  {
    id: 'T-006',
    title: '安全扫描',
    assignee: '吴荻',
    resource: '扫描平台',
    start: '2026-12-09',
    end: '2026-12-10',
    dependsOn: ['T-002']
  }
]

export function seedVersions(): ScheduleVersion[] {
  return [
    {
      id: 'ver-seed-old',
      name: 'v1 基线排期',
      createdAt: '2026-11-28T02:00:00.000Z',
      tasks: deepClone(oldTasks)
    },
    {
      id: 'ver-seed-new',
      name: 'v2 调整排期',
      createdAt: '2026-12-01T02:00:00.000Z',
      tasks: deepClone(newTasks)
    }
  ]
}

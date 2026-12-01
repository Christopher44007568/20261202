import type { AuditProject, Severity } from '../types'

export const PROJECT: AuditProject = {
  id: 'audit-riverfront-2026',
  title: '无障碍现场审查',
  venue: '滨河文化中心',
  address: '云栖路 88 号 · 滨河公园东门',
  date: '2026-12-02',
  inspector: '林知夏',
  weather: '晴 · 18°C',
  zones: [
    {
      id: 'zone-entrance',
      code: 'EN',
      name: '入口与外部环境',
      description: '落客区、主入口、室外通路及导视',
    },
    {
      id: 'zone-lobby',
      code: 'LB',
      name: '一层公共大厅',
      description: '服务台、通行空间、休息区与公共设施',
    },
    {
      id: 'zone-vertical',
      code: 'VT',
      name: '垂直交通',
      description: '电梯厅、轿厢、楼梯及扶手',
    },
    {
      id: 'zone-restroom',
      code: 'WC',
      name: '无障碍卫生间',
      description: '门洞、洁具、抓杆与紧急呼叫装置',
    },
  ],
}

export const SEVERITY_META: Record<
  Severity,
  { label: string; shortLabel: string; tone: string }
> = {
  blocker: { label: '阻断级', shortLabel: '阻断', tone: 'critical' },
  major: { label: '严重', shortLabel: '严重', tone: 'major' },
  minor: { label: '一般', shortLabel: '一般', tone: 'minor' },
  advice: { label: '改进建议', shortLabel: '建议', tone: 'advice' },
}

export const STATUS_META = {
  pending: { label: '待检查', tone: 'pending' },
  pass: { label: '符合', tone: 'pass' },
  issue: { label: '存在问题', tone: 'issue' },
  na: { label: '不适用', tone: 'na' },
} as const

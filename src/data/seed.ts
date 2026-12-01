import type { AbnormalNote, Device, InspectionStep } from '@/types'

const now = Date.now()

export const seedDevices: Device[] = [
  {
    id: 'device_seed_pump',
    code: 'PUMP-001',
    name: '高原加压泵站',
    location: '1 号巡检点 · 海拔 3200m',
    remark: '冬季夜间需重点排查保温层',
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'device_seed_tower',
    code: 'TOWER-007',
    name: '无人值守通信塔',
    location: '2 号巡检点 · 北坡',
    remark: '太阳能供电，检查蓄电池电压',
    createdAt: now,
    updatedAt: now,
  },
]

export const seedSteps: InspectionStep[] = [
  {
    id: 'step_seed_pump_1',
    deviceId: 'device_seed_pump',
    title: '检查泵体外观与渗漏',
    detail: '观察密封件、法兰连接处是否有液体渗漏痕迹。',
    order: 0,
    status: 'pending',
    updatedAt: now,
  },
  {
    id: 'step_seed_pump_2',
    deviceId: 'device_seed_pump',
    title: '记录运行压力',
    detail: '读取压力表数值并确认处于 0.6–0.8 MPa 区间。',
    order: 1,
    status: 'pending',
    updatedAt: now,
  },
  {
    id: 'step_seed_tower_1',
    deviceId: 'device_seed_tower',
    title: '检查蓄电池组电压',
    detail: '万用表测量每组蓄电池电压，低于 12V 需登记异常。',
    order: 0,
    status: 'pending',
    updatedAt: now,
  },
]

export const seedNotes: AbnormalNote[] = []

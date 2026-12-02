import type { AttachmentRef, ShiftTask, TaskNote } from '../types'
import { makeId } from '../utils/id'

function minutesAgo(base: Date, minutes: number): string {
  return new Date(base.getTime() - minutes * 60_000).toISOString()
}

function minutesAfter(base: Date, minutes: number): string {
  return new Date(base.getTime() + minutes * 60_000).toISOString()
}

function note(
  id: string,
  text: string,
  authorRoleName: string,
  authorRoleId: string,
  createdAt: string,
): TaskNote {
  return { id, text, authorRoleName, authorRoleId, createdAt }
}

function attachment(
  id: string,
  name: string,
  kind: AttachmentRef['kind'],
  reference: string,
  addedAt: string,
  size?: number,
): AttachmentRef {
  return {
    id,
    name,
    mime:
      kind === 'image'
        ? 'image/jpeg'
        : kind === 'link'
          ? 'text/uri-list'
          : 'application/pdf',
    size,
    reference,
    kind,
    addedAt,
    note:
      kind === 'link'
        ? '本机知识库引用，不随交接包上传文件本体'
        : '附件仅保留本机路径引用',
  }
}

export function createDemoWorkspaces(now = new Date()): Record<string, ShiftTask[]> {
  const sourceName = '早班 · 周敏'
  const sourceId = 'demo-role-morning'
  const morningTasks: ShiftTask[] = [
    {
      id: 'demo-task-bed-check',
      title: '急诊留观区 12 张床位核对与去向登记',
      detail:
        '逐床核对留观人数、输液位与抢救位状态；3 床患者待 CT 复查，7 床家属已确认转住院部。床位登记表需与护理站白板一致。',
      status: 'in_progress',
      priority: 'urgent',
      tags: ['急诊', '床位', '护理交接'],
      dueAt: minutesAfter(now, 30),
      takeoverAllowed: true,
      createdAt: minutesAgo(now, 300),
      updatedAt: minutesAgo(now, 25),
      sourceRoleId: sourceId,
      sourceRoleName: sourceName,
      origin: 'handover',
      protectedFields: [],
      notes: [
        note(
          'demo-note-bed-1',
          '7 床转住院手续已开，等住院部空床确认；接班后请先跟进。',
          sourceName,
          sourceId,
          minutesAgo(now, 40),
        ),
        note(
          'demo-note-bed-2',
          '3 床 CT 复查预约在 16:20，需家属陪同，轮椅已在护士站。',
          sourceName,
          sourceId,
          minutesAgo(now, 18),
        ),
      ],
      attachments: [
        attachment(
          'demo-att-bed-1',
          '急诊留观床位核对表.xlsx',
          'file',
          'local-file://交接资料/急诊留观床位核对表.xlsx',
          minutesAgo(now, 180),
          48230,
        ),
        attachment(
          'demo-att-bed-2',
          '床位状态白板照片.jpg',
          'image',
          'local-file://交接资料/床位状态白板照片.jpg',
          minutesAgo(now, 120),
          1_842_000,
        ),
      ],
    },
    {
      id: 'demo-task-ventilator',
      title: '3 号抢救室呼吸机备用机开机自检',
      detail:
        '备用呼吸机昨日报修气道压力报警，厂家已更换流量传感器；接班后需完成开机自检并登记设备本。',
      status: 'pending',
      priority: 'high',
      tags: ['设备', '呼吸机', '抢救室'],
      dueAt: minutesAfter(now, 120),
      takeoverAllowed: true,
      createdAt: minutesAgo(now, 360),
      updatedAt: minutesAgo(now, 60),
      sourceRoleId: sourceId,
      sourceRoleName: sourceName,
      origin: 'handover',
      protectedFields: [],
      notes: [
        note(
          'demo-note-vent-1',
          '自检流程见设备柜第二层纸质 SOP，报警记录已贴在机身。',
          sourceName,
          sourceId,
          minutesAgo(now, 50),
        ),
      ],
      attachments: [
        attachment(
          'demo-att-vent-1',
          '呼吸机自检 SOP.pdf',
          'link',
          'local-link:科室知识库/设备SOP/呼吸机自检.pdf',
          minutesAgo(now, 240),
          820_400,
        ),
      ],
    },
    {
      id: 'demo-task-infusion',
      title: '晚班输液前排班与高危药品双人核对',
      detail:
        '核对今晚 9 组输液排班，其中 2 组为高危药品（氯化钾、胰岛素），必须双人签字；核对排班表与实际在岗护士。',
      status: 'pending',
      priority: 'normal',
      tags: ['输液', '排班', '用药安全'],
      dueAt: minutesAfter(now, 240),
      takeoverAllowed: true,
      createdAt: minutesAgo(now, 420),
      updatedAt: minutesAgo(now, 120),
      sourceRoleId: sourceId,
      sourceRoleName: sourceName,
      origin: 'handover',
      protectedFields: [],
      notes: [],
      attachments: [
        attachment(
          'demo-att-inf-1',
          '12月2日晚班输液排班表.pdf',
          'file',
          'local-file://交接资料/12月2日晚班输液排班表.pdf',
          minutesAgo(now, 120),
          210_500,
        ),
      ],
    },
    {
      id: 'demo-task-pharmacy',
      title: '药房补药申请单跟进（头孢类库存）',
      detail:
        '药房反馈头孢曲松库存不足，补药申请单已提交但尚未审批。此项涉及采购流程，早班未获得接管授权，仅作情况同步。',
      status: 'blocked',
      priority: 'high',
      tags: ['药房', '补药', '跨部门'],
      dueAt: minutesAfter(now, 1_440),
      takeoverAllowed: false,
      createdAt: minutesAgo(now, 480),
      updatedAt: minutesAgo(now, 30),
      sourceRoleId: sourceId,
      sourceRoleName: sourceName,
      origin: 'handover',
      protectedFields: [],
      notes: [
        note(
          'demo-note-pharm-1',
          '药剂科李老师说下午 4 点前给审批结果，电话 8201（内线）。',
          sourceName,
          sourceId,
          minutesAgo(now, 30),
        ),
      ],
      attachments: [
        attachment(
          'demo-att-pharm-1',
          '补药申请单扫描件.pdf',
          'file',
          'local-file://交接资料/补药申请单-头孢曲松.pdf',
          minutesAgo(now, 300),
          356_900,
        ),
      ],
    },
  ]

  return {
    'demo-role-on-duty': [],
    'demo-role-evening': [createEveningOwnTask(now)],
    'demo-role-morning': [...morningTasks, createMorningCompletedTask(now)],
  }
}

function createEveningOwnTask(now: Date): ShiftTask {
  return {
    id: makeId('task'),
    title: '更新夜巡路线并标定重点病房',
    detail: '晚班自己的例行事项：把 12、15 床加入夜间重点巡检路线，每 2 小时一次。',
    status: 'in_progress',
    priority: 'normal',
    tags: ['巡检', '夜班'],
    dueAt: minutesAfter(now, 180),
    takeoverAllowed: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    notes: [],
    attachments: [],
    protectedFields: [],
    origin: 'local',
  }
}

function createMorningCompletedTask(now: Date): ShiftTask {
  return {
    id: 'demo-task-archive',
    title: '早班交接班记录归档',
    detail: '核对早班交班记录签名页，已提交护理站存档。',
    status: 'done',
    priority: 'normal',
    tags: ['文书', '归档'],
    dueAt: minutesAgo(now, 15),
    takeoverAllowed: false,
    createdAt: minutesAgo(now, 420),
    updatedAt: minutesAgo(now, 10),
    notes: [],
    attachments: [],
    protectedFields: [],
    origin: 'local',
  }
}

import type {
  AttachmentRef,
  ChecklistItem,
  PersistedState,
  Snapshot,
} from '../types'

const INSPECTOR = '林知夏'
const DRAFT_ID = 'draft-current'

function attachment(
  id: string,
  snapshotId: string,
  name: string,
  assetPath: string,
  size: number,
  createdAt: string,
): AttachmentRef {
  return {
    id,
    snapshotId,
    name,
    mime: 'image/svg+xml',
    size,
    createdAt,
    source: 'seed',
    assetPath,
  }
}

type ItemSeed = Omit<ChecklistItem, 'attachments' | 'updatedAt'>

const BASE_ITEMS: ItemSeed[] = [
  {
    id: 'entry-approach',
    zoneId: 'zone-entrance',
    title: '落客区与入口的无障碍衔接',
    description: '检查缘石坡道、行进坡度、高差和连续通行宽度。',
    standard: 'GB 50763-2012 · 3.4.2',
    status: 'issue',
    severity: 'major',
    notes: '缘石坡道起点有约 18 mm 高差，横向坡度目测超过 1:50。轮椅通行时前轮有明显阻滞。',
    assignee: '林知夏',
  },
  {
    id: 'entry-door',
    zoneId: 'zone-entrance',
    title: '主入口门洞与门槛',
    description: '测量双扇门完全开启后的净宽，并确认门槛高差。',
    standard: 'GB 50763-2012 · 3.5.2',
    status: 'issue',
    severity: 'major',
    notes: '主入口一扇门无法完全开启，净宽实测 780 mm；门槛压条翘起约 12 mm。',
    assignee: '林知夏',
  },
  {
    id: 'entry-wayfinding',
    zoneId: 'zone-entrance',
    title: '室外导视与夜间照明',
    description: '检查从人行道至入口的连续导视、对比度与照度。',
    standard: 'GB 50763-2012 · 3.7.1',
    status: 'issue',
    severity: 'minor',
    notes: '入口导视牌被绿植部分遮挡，夜间照度 24 lx，低于建议值。',
    assignee: '周屿',
  },
  {
    id: 'lobby-desk',
    zoneId: 'zone-lobby',
    title: '服务台低位与容膝空间',
    description: '检查服务台高度、下方净空和轮椅正面接近条件。',
    standard: 'GB 50763-2012 · 3.9.3',
    status: 'issue',
    severity: 'major',
    notes: '服务台高 920 mm，台面下无容膝空间，轮椅使用者无法正面接近。',
    assignee: '林知夏',
  },
  {
    id: 'lobby-circulation',
    zoneId: 'zone-lobby',
    title: '大厅主通道净宽',
    description: '确认主通道连续净宽并检查临时展陈对通行的影响。',
    standard: 'GB 50763-2012 · 3.5.1',
    status: 'pass',
    severity: 'minor',
    notes: '主通道连续净宽 1.82 m，地面平整、防滑，展陈未占用通行空间。',
    assignee: '周屿',
  },
  {
    id: 'lobby-seating',
    zoneId: 'zone-lobby',
    title: '休息座椅与轮椅回转空间',
    description: '检查座椅扶手、靠背及旁侧轮椅停留空间。',
    standard: 'GB 50763-2012 · 3.9.4',
    status: 'pending',
    severity: 'advice',
    notes: '',
    assignee: '周屿',
  },
  {
    id: 'vertical-call',
    zoneId: 'zone-vertical',
    title: '电梯厅呼叫按钮可达性',
    description: '确认呼叫按钮高度、触觉标识和轮椅接近空间。',
    standard: 'GB 50763-2012 · 4.3.2',
    status: 'issue',
    severity: 'blocker',
    notes: '室外至电梯厅的唯一无障碍路径被临时围挡阻断，需由工作人员协助绕行。',
    assignee: '林知夏',
  },
  {
    id: 'vertical-controls',
    zoneId: 'zone-vertical',
    title: '轿厢内低位操作盘',
    description: '测量操作盘最高按钮高度并检查盲文与语音提示。',
    standard: 'GB 50763-2012 · 4.4.3',
    status: 'issue',
    severity: 'major',
    notes: '操作盘最高按钮距地 1.42 m，超出可及范围；到站语音提示音量偏低。',
    assignee: '林知夏',
  },
  {
    id: 'vertical-stairs',
    zoneId: 'zone-vertical',
    title: '楼梯扶手与踏步提示',
    description: '检查扶手连续性、端部处理及踏步边缘对比度。',
    standard: 'GB 50763-2012 · 4.2.3',
    status: 'issue',
    severity: 'minor',
    notes: '扶手端部未做水平延伸，二层转角处扶手中断约 180 mm。',
    assignee: '周屿',
  },
  {
    id: 'restroom-door',
    zoneId: 'zone-restroom',
    title: '无障碍卫生间门洞',
    description: '测量门扇净宽，测试门把手与闭门器操作力。',
    standard: 'GB 50763-2012 · 3.5.3',
    status: 'issue',
    severity: 'major',
    notes: '门扇净宽 760 mm，低于 800 mm 要求；闭门器回弹速度过快。',
    assignee: '林知夏',
  },
  {
    id: 'restroom-grab-bars',
    zoneId: 'zone-restroom',
    title: '坐便器抓杆与转移空间',
    description: '确认抓杆位置、牢固程度和轮椅侧向转移空间。',
    standard: 'GB 50763-2012 · 3.9.5',
    status: 'issue',
    severity: 'blocker',
    notes: '坐便器右侧无抓杆，左侧抓杆松动；转移空间被清洁工具占用。',
    assignee: '林知夏',
  },
  {
    id: 'restroom-alarm',
    zoneId: 'zone-restroom',
    title: '紧急呼叫按钮与响应',
    description: '测试按钮可达性、复位方式和值班端响应链路。',
    standard: 'GB 50763-2012 · 3.9.6',
    status: 'pending',
    severity: 'major',
    notes: '',
    assignee: '周屿',
  },
]

interface Revision {
  status: ChecklistItem['status']
  severity: ChecklistItem['severity']
  notes: string
  attachments?: AttachmentRef[]
}

function makeItems(
  updatedAt: string,
  revisions: Record<string, Revision> = {},
): ChecklistItem[] {
  return BASE_ITEMS.map((item) => {
    const revision = revisions[item.id]
    return {
      ...item,
      status: revision?.status ?? item.status,
      severity: revision?.severity ?? item.severity,
      notes: revision?.notes ?? item.notes,
      attachments: revision?.attachments ?? [],
      updatedAt,
    }
  })
}

function seedAttachments(): Record<string, AttachmentRef[]> {
  const at = '2026-11-26T10:12:00.000Z'
  return {
    'entry-approach': [
      attachment(
        'att-ramp-review',
        'snap-v2',
        '坡道复核_东侧.svg',
        '/evidence/ramp-review.svg',
        148_320,
        at,
      ),
    ],
    'entry-wayfinding': [
      attachment(
        'att-wayfinding',
        'snap-v2',
        '导视牌遮挡情况.svg',
        '/evidence/wayfinding.svg',
        96_480,
        at,
      ),
    ],
    'vertical-stairs': [
      attachment(
        'att-handrail',
        'snap-v2',
        '扶手延伸测量.svg',
        '/evidence/handrail.svg',
        212_640,
        at,
      ),
    ],
    'restroom-grab-bars': [
      attachment(
        'att-grab-bar',
        'snap-v2',
        '抓杆安装位置.svg',
        '/evidence/grab-bar.svg',
        173_820,
        at,
      ),
    ],
    'restroom-alarm': [
      attachment(
        'att-alarm',
        'snap-v2',
        '呼叫按钮标识.svg',
        '/evidence/alarm.svg',
        81_240,
        at,
      ),
    ],
  }
}

function buildV1(): Snapshot {
  const id = 'snap-v1'
  const at = '2026-10-18T09:40:00.000Z'
  return {
    id,
    version: 1,
    label: '初检基线',
    createdAt: at,
    inspector: INSPECTOR,
    note: '首次无障碍巡查，完成四个场地区块的现场测量。',
    parentId: null,
    items: makeItems(at),
  }
}

function buildV2(): Snapshot {
  const id = 'snap-v2'
  const at = '2026-11-26T10:22:00.000Z'
  const revisions: Record<string, Revision> = {
    'entry-approach': {
      status: 'issue',
      severity: 'minor',
      notes: '坡道边缘已重做，剩余约 6 mm 高差，可由轮椅独立通过；建议在雨天复测防滑。',
    },
    'entry-door': {
      status: 'pass',
      severity: 'major',
      notes: '闭门器与地弹簧已调整，双扇门完全开启后净宽 860 mm，门槛压条已更换。',
    },
    'entry-wayfinding': {
      status: 'issue',
      severity: 'minor',
      notes: '绿植已修剪，但夜间照度仍为 26 lx；建议增加一盏低位庭院灯。',
    },
    'lobby-desk': {
      status: 'issue',
      severity: 'major',
      notes: '尚未整改。服务台高 920 mm，台面下无容膝空间。',
    },
    'lobby-circulation': {
      status: 'pass',
      severity: 'minor',
      notes: '主通道连续净宽 1.82 m，复核通过。',
    },
    'lobby-seating': {
      status: 'issue',
      severity: 'advice',
      notes: '现有座椅无扶手，旁侧停留空间仅 0.9 m；建议更换带扶手的座椅并调整布局。',
    },
    'vertical-call': {
      status: 'pass',
      severity: 'blocker',
      notes: '临时围挡已移除，电梯厅呼叫按钮可独立到达，按钮高度 1.05 m。',
    },
    'vertical-controls': {
      status: 'pass',
      severity: 'major',
      notes: '操作盘已下调，最高按钮距地 1.12 m；语音提示音量已调高。',
    },
    'vertical-stairs': {
      status: 'issue',
      severity: 'minor',
      notes: '二层转角扶手仍中断 180 mm，端部未做水平延伸。',
    },
    'restroom-door': {
      status: 'pass',
      severity: 'major',
      notes: '门扇已更换，净宽 840 mm；闭门器回弹速度调整为 3 秒。',
    },
    'restroom-grab-bars': {
      status: 'issue',
      severity: 'blocker',
      notes: '左侧抓杆已加固，右侧仍缺失；清洁工具占用转移空间。',
    },
    'restroom-alarm': {
      status: 'issue',
      severity: 'major',
      notes: '按钮高度 480 mm，可从坐便器位置触及；现场测试后值班端 45 秒未响应。',
    },
  }
  const evidence = seedAttachments()
  for (const [itemId, attachments] of Object.entries(evidence)) {
    revisions[itemId] = { ...revisions[itemId], attachments } as Revision
  }
  return {
    id,
    version: 2,
    label: '整改复核',
    createdAt: at,
    inspector: INSPECTOR,
    note: '复核 10 月问题清单，确认入口、电梯与卫生间门洞整改结果。',
    parentId: 'snap-v1',
    items: makeItems(at, revisions),
  }
}

export function createSeedState(): PersistedState {
  const snapshots = [buildV1(), buildV2()]
  const latest = snapshots[snapshots.length - 1]
  return {
    snapshots,
    draft: {
      id: DRAFT_ID,
      baseSnapshotId: latest.id,
      label: '现场复核 · 工作副本',
      updatedAt: '2026-12-02T02:36:00.000Z',
      items: structuredClone(latest.items),
    },
  }
}

import type { AttachmentRecord, LiveState } from '../types';
import { nowIso } from './ids';
import { DEFAULT_FILTERS } from './filters';

export interface SeedBlob {
  attachment: AttachmentRecord;
  text: string;
}

export function buildSeedState(
  attachments: AttachmentRecord[],
  attachmentIds: string[],
): LiveState {
  const now = nowIso();
  return {
    filters: { ...DEFAULT_FILTERS },
    attachments,
    items: [
      {
        id: 'item-seed-1',
        title: '季度安全审计报告',
        author: '王敏',
        status: 'in-review',
        priority: 'high',
        tags: ['安全', '审计'],
        notes: '需要确认访问控制矩阵的附录是否完整。',
        attachmentIds,
        updatedAt: now,
      },
      {
        id: 'item-seed-2',
        title: '离线包升级方案评审',
        author: '李强',
        status: 'pending',
        priority: 'medium',
        tags: ['升级', '离线'],
        notes: '关注断网环境下的回滚路径。',
        attachmentIds: [],
        updatedAt: now,
      },
      {
        id: 'item-seed-3',
        title: '数据导出字段核对',
        author: '赵琳',
        status: 'changes-requested',
        priority: 'low',
        tags: ['数据'],
        notes: '缺少脱敏字段说明，已退回修改。',
        attachmentIds: [],
        updatedAt: now,
      },
      {
        id: 'item-seed-4',
        title: '审阅权限矩阵确认',
        author: '陈昊',
        status: 'approved',
        priority: 'high',
        tags: ['权限', '安全'],
        notes: '权限边界已与法务确认。',
        attachmentIds: [],
        updatedAt: now,
      },
    ],
    pendingOps: [],
  };
}

export function buildSeedBlobs(attachments: AttachmentRecord[]): SeedBlob[] {
  return [
    {
      attachment: attachments[0],
      text: '种子附件 1：访问控制矩阵示例（全部数据仅保存在本机 IndexedDB）。\n',
    },
    {
      attachment: attachments[1],
      text: '种子附件 2：审阅检查清单，包含权限、日志与加密检查项。\n',
    },
  ];
}

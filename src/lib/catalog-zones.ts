import type { FacilityDef, ZoneDef } from './types';

/** 两个并行处理的区域标签页 */
export const ZONES: ZoneDef[] = [
  {
    id: 'zone-a',
    code: 'A',
    name: 'A 区 · 主会场',
    subtitle: '主舞台、观众席与疏散动线',
    venue: '文化广场开幕式场地',
  },
  {
    id: 'zone-b',
    code: 'B',
    name: 'B 区 · 互动与后勤区',
    subtitle: '互动展位、配电与后勤保障',
    venue: '文化广场配套活动场地',
  },
];

export const FACILITIES: FacilityDef[] = [
  { id: 'fac-a-stage', zoneId: 'zone-a', name: '主舞台与演出设施', location: 'A 区北侧 · 中央舞台' },
  { id: 'fac-a-seat', zoneId: 'zone-a', name: '观众席与疏散系统', location: 'A 区南侧 · 阶梯坐席' },
  { id: 'fac-b-booth', zoneId: 'zone-b', name: '互动展位区', location: 'B 区东侧 · 展位阵列' },
  { id: 'fac-b-logi', zoneId: 'zone-b', name: '后勤保障区', location: 'B 区西侧 · 仓储与配电' },
];

/** 可选复查人花名册（纯前端建议项） */
export const REVIEWER_ROSTER: string[] = ['王建国', '李婉婷', '张海涛', '赵磊', '陈敏'];

/** 内置证据照片库（SVG 引用，保证无文件时也能形成照片引用） */
export const LIBRARY_PHOTOS: { ref: string; name: string; label: string; color: string }[] = [
  { ref: 'PH-LIB-01', name: '现场全景-01.svg', label: '现场全景', color: '#3b82f6' },
  { ref: 'PH-LIB-02', name: '隐患部位-02.svg', label: '隐患部位特写', color: '#ef4444' },
  { ref: 'PH-LIB-03', name: '整改后复核-03.svg', label: '整改后复核', color: '#10b981' },
];

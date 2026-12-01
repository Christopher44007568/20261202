/** 检查项判定结论 */
export type Verdict = 'unset' | 'normal' | 'abnormal';

/** 整改状态 */
export type RectStatus = 'none' | 'open' | 'rectifying' | 'rectified' | 'closed';

/** 动态补充问题的题型 */
export type QuestionKind = 'text' | 'number' | 'textarea' | 'select' | 'radio';

export interface QuestionOption {
  value: string;
  label: string;
}

/** 检查项异常后动态展开的补充问题 */
export interface FollowUpQuestion {
  id: string;
  label: string;
  kind: QuestionKind;
  required?: boolean;
  placeholder?: string;
  unit?: string;
  options?: QuestionOption[];
  min?: number;
  max?: number;
}

/** 照片引用（上传照片或图库引用均生成稳定引用编号） */
export interface PhotoRef {
  id: string;
  /** 照片引用号，例如 IMG-A-STAGE-FLOOR-001 */
  ref: string;
  name: string;
  source: 'upload' | 'library';
  /** 缩略图 dataURL（上传图片经压缩；图库为内联 SVG） */
  dataUrl?: string;
  addedAt: number;
}

/** 单个检查项的草稿/结果响应 */
export interface ItemResponse {
  verdict: Verdict;
  /** 异常条件/异常类型 */
  anomalyType: string;
  anomalyNote: string;
  /** 补充问题答案：questionId -> 值 */
  answers: Record<string, string>;
  photos: PhotoRef[];
  /** 复查人姓名 */
  reviewer: string;
  rectStatus: RectStatus;
  rectNote: string;
  updatedAt: number;
}

/** 依赖规则：本项仅当父项判定为 when 时才展开 */
export interface DependencyRule {
  parentId: string;
  when: Exclude<Verdict, 'unset'>;
}

/** 检查项定义（目录数据，跨区域全局唯一 id） */
export interface CheckItemDef {
  id: string;
  code: string;
  zoneId: string;
  facilityId: string;
  title: string;
  criterion: string;
  /** 异常时必需照片数量 */
  requiredPhotos: number;
  /** 异常类型候选项 */
  anomalyOptions: string[];
  /** 异常后内嵌展开的补充问题 */
  followUps: FollowUpQuestion[];
  /** 检查项之间的依赖（动态展开的补充检查项） */
  dependsOn?: DependencyRule[];
  /** 关键项：汇总与提交中高亮 */
  critical?: boolean;
}

export interface FacilityDef {
  id: string;
  zoneId: string;
  name: string;
  location: string;
}

export interface ZoneDef {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  venue: string;
}

/** 提交校验问题 */
export interface Issue {
  zoneId: string;
  itemId: string;
  kind: 'verdict' | 'photo' | 'reviewer' | 'question';
  message: string;
  /** 用于定位后聚焦的字段 key 后缀 */
  field?: string;
}

/** 汇总行（每个目录检查项恰好一行） */
export interface AggregateRow {
  key: string;
  item: CheckItemDef;
  zone: ZoneDef;
  facility: FacilityDef;
  response: ItemResponse;
  /** 依赖条件是否满足、当前是否应展开处理 */
  active: boolean;
  issues: Issue[];
}

export interface SubmissionRecord {
  id: string;
  submittedAt: number;
  zones: string[];
  totalItems: number;
  abnormalItems: number;
  photoCount: number;
  reviewerCount: number;
  payload: unknown;
}

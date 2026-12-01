export type QuestionType = 'single' | 'multiple' | 'fill' | 'judge';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: '单选题',
  multiple: '多选题',
  fill: '填空题',
  judge: '判断题'
};

export interface Option {
  id: string;
  label: string;
  /** 正确项，用于自动判分 */
  correct?: boolean;
}

/** 条件跳转：某选项（或填对/填错、判断对错）被命中时跳转到的题目 id；NEXT 表示顺序下一题 */
export interface JumpRule {
  /** 触发键：选项 id；填空题使用 __correct__ / __wrong__；判断题使用 __true__ / __false__ */
  trigger: string;
  /** 目标题目 id，或内置哨兵 NEXT / END */
  target: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  title: string;
  score: number;
  options: Option[];
  /** 填空题参考答案（忽略首尾空格、大小写不敏感） */
  answer?: string;
  jumps: JumpRule[];
  groupId: string;
}

export interface Group {
  id: string;
  name: string;
  /** 分组循环：学员答完组内最后一题后重新进入本组 */
  repeat: boolean;
  questionIds: string[];
}

export interface QuizState {
  groups: Group[];
  questions: Record<string, Question>;
}

/** 内置跳转哨兵 */
export const NEXT = '__next__';
export const END = '__end__';

export const JUMP_TARGET_LABELS: Record<string, string> = {
  [NEXT]: '下一题（顺序）',
  [END]: '结束测验'
};

/** 填空题 / 判断题的触发键 */
export const FILL_CORRECT_TRIGGER = '__correct__';
export const FILL_WRONG_TRIGGER = '__wrong__';
export const JUDGE_TRUE_TRIGGER = '__true__';
export const JUDGE_FALSE_TRIGGER = '__false__';

export type IssueLevel = 'error' | 'warning';

export interface Issue {
  id: string;
  level: IssueLevel;
  message: string;
  questionId?: string;
  groupId?: string;
}

export interface Reference {
  questionId: string;
  groupId: string;
}

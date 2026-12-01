import type { Question, QuizState } from './types';
import { END, FILL_CORRECT_TRIGGER, FILL_WRONG_TRIGGER, JUDGE_FALSE_TRIGGER, JUDGE_TRUE_TRIGGER, NEXT } from './types';
import { orderedQuestionIds } from './validation';

export interface Step {
  question: Question;
  /** 第几次进入该题（循环组可能重复进入），从 1 开始 */
  visit: number;
}

export interface PathRecord {
  questionId: string;
  visit: number;
  groupId: string;
  /** 实际答完后去往的目标题目 id；NEXT / END 为哨兵 */
  resolvedTarget: string;
  /** 该步得分 */
  earned: number;
}

export interface AnswerInput {
  /** 选择题：选中的选项 id 列表；填空题：填写的文本 */
  selected?: string[];
  text?: string;
}

export interface PreviewResult {
  path: PathRecord[];
  totalScore: number;
  maxScore: number;
  /** 因循环保护被强制结束 */
  stoppedByLoopGuard: boolean;
}

/** 同一题目最多进入次数，超出后强制结束，防止无限循环 */
export const MAX_VISITS_PER_QUESTION = 3;
export const MAX_STEPS = 200;

function isFillCorrect(question: Question, text: string): boolean {
  const expected = (question.answer ?? '').trim().toLowerCase();
  return expected === text.trim().toLowerCase();
}

/** 单题判分：选择类全对得满分，否则 0；填空匹配参考答案得满分 */
export function gradeQuestion(question: Question, answer: AnswerInput): number {
  if (question.type === 'fill') {
    return isFillCorrect(question, answer.text ?? '') ? question.score : 0;
  }
  const selected = new Set(answer.selected ?? []);
  const correct = question.options.filter((option) => option.correct).map((option) => option.id);
  if (correct.length === 0) return 0;
  const allCorrectPicked = correct.every((id) => selected.has(id));
  const noWrongPicked = [...selected].every((id) => question.options.find((o) => o.id === id)?.correct);
  return allCorrectPicked && noWrongPicked ? question.score : 0;
}

/** 计算当前作答命中的跳转目标；未配置则返回 NEXT */
export function resolveJump(question: Question, answer: AnswerInput): string {
  let trigger: string | undefined;
  if (question.type === 'fill') {
    trigger = isFillCorrect(question, answer.text ?? '') ? FILL_CORRECT_TRIGGER : FILL_WRONG_TRIGGER;
  } else if (question.type === 'judge') {
    const first = answer.selected?.[0];
    trigger = first === question.options[0]?.id ? JUDGE_TRUE_TRIGGER : JUDGE_FALSE_TRIGGER;
  } else {
    trigger = question.jumps
      .map((rule) => rule.trigger)
      .find((id) => answer.selected?.includes(id));
  }
  const rule = question.jumps.find((item) => item.trigger === trigger);
  return rule?.target ?? NEXT;
}

/**
 * 以给定答案序列完整模拟学员答题路径。
 * 答案按“进入题目”的顺序消费；答案不足时以空答案继续（便于预览引擎单测）。
 */
export function runPreview(state: QuizState, answers: AnswerInput[] = []): PreviewResult {
  const order = orderedQuestionIds(state);
  const groupOf = new Map<string, string>();
  for (const question of Object.values(state.questions)) groupOf.set(question.id, question.groupId);

  const path: PathRecord[] = [];
  const visits = new Map<string, number>();
  let cursor = 0;
  let totalScore = 0;
  const maxScore = order.reduce((sum, id) => sum + (state.questions[id]?.score ?? 0), 0);
  let stoppedByLoopGuard = false;

  while (cursor >= 0 && cursor < order.length) {
    const questionId = order[cursor];
    const question = state.questions[questionId];
    if (!question) {
      cursor += 1;
      continue;
    }

    const visit = (visits.get(questionId) ?? 0) + 1;
    visits.set(questionId, visit);
    if (visit > MAX_VISITS_PER_QUESTION || path.length >= MAX_STEPS) {
      stoppedByLoopGuard = true;
      break;
    }

    const answer = answers[path.length] ?? {};
    const earned = gradeQuestion(question, answer);
    totalScore += earned;
    const target = resolveJump(question, answer);
    path.push({
      questionId,
      visit,
      groupId: groupOf.get(questionId) ?? question.groupId,
      resolvedTarget: target,
      earned
    });

    if (target === END) break;
    if (target !== NEXT) {
      const index = order.indexOf(target);
      if (index >= 0) {
        cursor = index;
        continue;
      }
    }

    // 顺序推进：组内下一题；若到组尾且分组循环，回到本组第一题
    const group = state.groups.find((item) => item.id === question.groupId);
    const indexInGroup = group?.questionIds.indexOf(questionId) ?? -1;
    if (group && group.repeat && indexInGroup === group.questionIds.length - 1) {
      cursor = order.indexOf(group.questionIds[0]);
    } else {
      cursor += 1;
    }
  }

  return { path, totalScore, maxScore, stoppedByLoopGuard };
}

/** 构建逐步作答的有状态会话，供学员视图交互使用 */
export class PreviewSession {
  private order: string[];
  private cursor = 0;
  private visits = new Map<string, number>();
  private path: PathRecord[] = [];
  private totalScore = 0;
  private loopGuarded = false;

  constructor(private state: QuizState) {
    this.order = orderedQuestionIds(state);
  }

  get current(): Step | null {
    if (this.loopGuarded || this.cursor < 0 || this.cursor >= this.order.length) return null;
    const question = this.state.questions[this.order[this.cursor]];
    if (!question) return null;
    return { question, visit: (this.visits.get(question.id) ?? 0) + 1 };
  }

  get finished(): boolean {
    return this.current === null;
  }

  get result(): PreviewResult {
    const maxScore = this.order.reduce((sum, id) => sum + (this.state.questions[id]?.score ?? 0), 0);
    return {
      path: this.path,
      totalScore: this.totalScore,
      maxScore,
      stoppedByLoopGuard: this.loopGuarded
    };
  }

  answer(answer: AnswerInput): Step | null {
    const step = this.current;
    if (!step) return null;
    const { question } = step;
    const visit = (this.visits.get(question.id) ?? 0) + 1;
    this.visits.set(question.id, visit);

    const earned = gradeQuestion(question, answer);
    this.totalScore += earned;
    const target = resolveJump(question, answer);
    this.path.push({
      questionId: question.id,
      visit,
      groupId: question.groupId,
      resolvedTarget: target,
      earned
    });

    if (this.path.length >= MAX_STEPS) {
      this.loopGuarded = true;
      return null;
    }

    if (target === END) {
      this.cursor = this.order.length;
      return null;
    }
    if (target !== NEXT) {
      const index = this.order.indexOf(target);
      if (index >= 0) this.cursor = index;
      else this.cursor += 1;
    } else {
      this.advanceSequentially(question);
    }

    const next = this.current;
    if (next && (this.visits.get(next.question.id) ?? 0) + 1 > MAX_VISITS_PER_QUESTION) {
      this.loopGuarded = true;
      return null;
    }
    return this.current;
  }

  private advanceSequentially(question: Question): void {
    const group = this.state.groups.find((item) => item.id === question.groupId);
    const indexInGroup = group?.questionIds.indexOf(question.id) ?? -1;
    if (group && group.repeat && indexInGroup === group.questionIds.length - 1) {
      this.cursor = this.order.indexOf(group.questionIds[0]);
    } else {
      this.cursor += 1;
    }
  }
}

import { describe, expect, it } from 'vitest';
import { createSeedState } from './seed';
import type { QuizState } from './types';
import { END, NEXT } from './types';
import {
  canDeleteQuestion,
  detectCycleFrom,
  findReferences,
  hasBlockingErrors,
  orderedQuestionIds,
  validateQuiz
} from './validation';

function seed(): QuizState {
  return createSeedState();
}

describe('排序与引用', () => {
  it('按分组顺序展开题目', () => {
    const state = seed();
    expect(orderedQuestionIds(state)).toEqual([
      'q_welcome',
      'q_single',
      'q_multi',
      'q_judge',
      'q_fill',
      'q_branch'
    ]);
  });

  it('能找到跳转引用并阻止删除被引用题目', () => {
    const state = seed();
    const refs = findReferences(state, 'q_fill');
    expect(refs.map((ref) => ref.questionId)).toContain('q_welcome');
    expect(canDeleteQuestion(state, 'q_fill')).toBe(false);
    expect(canDeleteQuestion(state, 'q_branch')).toBe(true);
  });
});

describe('校验器', () => {
  it('种子数据没有阻断错误', () => {
    const issues = validateQuiz(seed());
    expect(hasBlockingErrors(issues)).toBe(false);
  });

  it('拦截空标题与非正分值', () => {
    const state = seed();
    state.questions.q_single.title = '  ';
    state.questions.q_single.score = 0;
    const issues = validateQuiz(state);
    expect(issues.some((item) => item.id === 'title_q_single')).toBe(true);
    expect(issues.some((item) => item.id === 'score_q_single' && item.level === 'warning')).toBe(true);
  });

  it('拦截悬空跳转目标与自跳转', () => {
    const state = seed();
    state.questions.q_welcome.jumps = [{ trigger: 'o_yes', target: 'ghost' }];
    expect(validateQuiz(state).some((item) => item.message.includes('不存在'))).toBe(true);

    const state2 = seed();
    state2.questions.q_welcome.jumps = [{ trigger: 'o_yes', target: 'q_welcome' }];
    expect(validateQuiz(state2).some((item) => item.message.includes('自身'))).toBe(true);
  });

  it('检测跳转环', () => {
    const state = seed();
    state.questions.q_welcome.jumps = [{ trigger: 'o_yes', target: 'q_single' }];
    state.questions.q_single.jumps = [{ trigger: 'o_a', target: 'q_welcome' }];
    const cycle = detectCycleFrom(state, 'q_welcome');
    expect(cycle).not.toBeNull();
    expect(cycle).toContain('q_welcome');
    expect(validateQuiz(state).some((item) => item.message.includes('循环'))).toBe(true);
  });

  it('NEXT 与 END 不参与成环', () => {
    const state = seed();
    state.questions.q_welcome.jumps = [
      { trigger: 'o_yes', target: NEXT },
      { trigger: 'o_no', target: END }
    ];
    expect(hasBlockingErrors(validateQuiz(state))).toBe(false);
  });

  it('空分组给出警告而不是错误', () => {
    const state = seed();
    state.groups[0].questionIds = [];
    const issues = validateQuiz(state);
    expect(issues.some((item) => item.level === 'warning' && item.message.includes('没有任何题目'))).toBe(true);
  });
});

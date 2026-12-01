import { describe, expect, it } from 'vitest';
import { MAX_VISITS_PER_QUESTION, PreviewSession, gradeQuestion, resolveJump, runPreview } from './preview';
import { createSeedState } from './seed';
import type { QuizState } from './types';
import { END, FILL_CORRECT_TRIGGER, NEXT } from './types';

function seed(): QuizState {
  return createSeedState();
}

describe('判分', () => {
  it('单选全对得分、选错零分', () => {
    const state = seed();
    const question = state.questions.q_single;
    expect(gradeQuestion(question, { selected: ['o_a'] })).toBe(10);
    expect(gradeQuestion(question, { selected: ['o_b'] })).toBe(0);
  });

  it('多选漏选或错选均零分', () => {
    const question = seed().questions.q_multi;
    expect(gradeQuestion(question, { selected: ['o_m1', 'o_m3'] })).toBe(15);
    expect(gradeQuestion(question, { selected: ['o_m1'] })).toBe(0);
    expect(gradeQuestion(question, { selected: ['o_m1', 'o_m2'] })).toBe(0);
  });

  it('填空忽略大小写与首尾空格', () => {
    const question = seed().questions.q_fill;
    expect(gradeQuestion(question, { text: '  培训测验  ' })).toBe(10);
    expect(gradeQuestion(question, { text: '错误答案' })).toBe(0);
  });
});

describe('跳转解析', () => {
  it('命中选项返回对应目标，否则 NEXT', () => {
    const question = seed().questions.q_welcome;
    expect(resolveJump(question, { selected: ['o_no'] })).toBe('q_fill');
    expect(resolveJump(question, { selected: ['o_yes'] })).toBe(NEXT);
  });

  it('填空按对错触发内置键', () => {
    const state = seed();
    const question = state.questions.q_fill;
    question.jumps = [
      { trigger: FILL_CORRECT_TRIGGER, target: END },
      { trigger: '__wrong__', target: 'q_welcome' }
    ];
    expect(resolveJump(question, { text: '培训测验' })).toBe(END);
    expect(resolveJump(question, { text: '不会' })).toBe('q_welcome');
  });
});

describe('答题路径', () => {
  it('无跳转时按分组顺序走完全部题目', () => {
    const result = runPreview(seed());
    expect(result.path.map((record) => record.questionId)).toEqual([
      'q_welcome',
      'q_single',
      'q_multi',
      'q_judge',
      'q_fill',
      'q_branch'
    ]);
    expect(result.maxScore).toBe(70);
    expect(result.stoppedByLoopGuard).toBe(false);
  });

  it('条件跳转改变后续路径', () => {
    const state = seed();
    const result = runPreview(state, [{ selected: ['o_no'] }]);
    expect(result.path[0].resolvedTarget).toBe('q_fill');
    expect(result.path[1].questionId).toBe('q_fill');
  });

  it('END 立即结束', () => {
    const state = seed();
    state.questions.q_welcome.jumps = [{ trigger: 'o_yes', target: END }];
    const result = runPreview(state, [{ selected: ['o_yes'] }]);
    expect(result.path).toHaveLength(1);
  });

  it('分组循环使学员重新进入本组，循环保护最终终止', () => {
    const state = seed();
    state.groups[1].repeat = true;
    const result = runPreview(state);
    const skillVisits = result.path.filter((record) => record.groupId === 'grp_skill');
    expect(skillVisits.length).toBeGreaterThan(state.groups[1].questionIds.length);
    expect(result.stoppedByLoopGuard).toBe(true);
    const maxVisit = Math.max(...result.path.map((record) => record.visit));
    expect(maxVisit).toBeLessThanOrEqual(MAX_VISITS_PER_QUESTION);
  });

  it('交互会话与整段模拟路径一致', () => {
    const state = seed();
    const session = new PreviewSession(state);
    const answers = [{ selected: ['o_no'] }, {}, {}, {}, {}, {}, {}, {}];
    let guard = 0;
    while (!session.finished && guard < 50) {
      session.answer(answers[session.result.path.length] ?? {});
      guard += 1;
    }
    const batch = runPreview(state, answers);
    expect(session.result.path.map((record) => record.questionId)).toEqual(
      batch.path.map((record) => record.questionId)
    );
  });
});

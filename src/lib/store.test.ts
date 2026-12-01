import { beforeEach, describe, expect, it } from 'vitest';
import { quizStore as freshStore } from './store.svelte';
import type { QuizState } from './types';
import { clone } from './id';

function snapshot(): QuizState {
  return clone(freshStore.state);
}

beforeEach(() => {
  freshStore.resetForTests();
});

describe('题目与分组变更', () => {
  it('新增题目并放入指定分组', () => {
    const before = freshStore.totalQuestionCount();
    freshStore.addQuestion('grp_intro', 'single');
    expect(freshStore.totalQuestionCount()).toBe(before + 1);
    expect(freshStore.canUndo).toBe(true);
  });

  it('被跳转引用的题目禁止删除', () => {
    const before = freshStore.totalQuestionCount();
    freshStore.deleteQuestion('q_fill');
    expect(freshStore.totalQuestionCount()).toBe(before);
    expect(freshStore.toasts.some((toast) => toast.kind === 'error')).toBe(true);
  });

  it('未被引用的题目可以删除', () => {
    const before = freshStore.totalQuestionCount();
    freshStore.deleteQuestion('q_branch');
    expect(freshStore.totalQuestionCount()).toBe(before - 1);
  });

  it('跨组拖拽只改归属与顺序，题型和分值保持不变', () => {
    const question = freshStore.state.questions.q_multi;
    const originalType = question.type;
    const originalScore = question.score;
    freshStore.moveQuestions(['q_multi'], 'grp_intro', 0);
    const moved = freshStore.state.questions.q_multi;
    expect(moved.groupId).toBe('grp_intro');
    expect(moved.type).toBe(originalType);
    expect(moved.score).toBe(originalScore);
    expect(freshStore.state.groups[0].questionIds[0]).toBe('q_multi');
    expect(freshStore.state.groups[1].questionIds).not.toContain('q_multi');
  });

  it('撤销整批布局后顺序和分组完全恢复', () => {
    const seedBefore = snapshot();
    freshStore.moveQuestions(['q_multi', 'q_judge'], 'grp_extra', 0);
    const afterMove = snapshot();
    freshStore.reorderGroups(0, 2);
    freshStore.undo();
    expect(clone(freshStore.state)).toEqual(afterMove);
    freshStore.undo();
    expect(clone(freshStore.state)).toEqual(seedBefore);
  });

  it('redo 可重做被撤销的修改', () => {
    const before = clone(freshStore.state);
    freshStore.addGroup();
    const afterAdd = clone(freshStore.state);
    freshStore.undo();
    expect(clone(freshStore.state)).toEqual(before);
    freshStore.redo();
    expect(clone(freshStore.state)).toEqual(afterAdd);
  });

  it('切换分组循环即时写入状态', () => {
    const group = freshStore.state.groups.find((item) => item.id === 'grp_intro')!;
    const original = group.repeat;
    freshStore.toggleGroupRepeat('grp_intro');
    expect(group.repeat).toBe(!original);
    freshStore.toggleGroupRepeat('grp_intro');
    expect(group.repeat).toBe(original);
  });

  it('自动整理可一次撤销', () => {
    const before = clone(freshStore.state);
    freshStore.autoLayout();
    freshStore.undo();
    expect(clone(freshStore.state)).toEqual(before);
  });
});

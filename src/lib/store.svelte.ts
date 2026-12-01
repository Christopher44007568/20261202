import { clone, uid } from './id';
import { createSeedState } from './seed';
import type {
  Group,
  Issue,
  Option,
  Question,
  QuizState,
  Reference
} from './types';
import { NEXT } from './types';
import { canDeleteQuestion, detectCycleFrom, findReferences, orderedQuestionIds, validateQuiz } from './validation';

const HISTORY_LIMIT = 100;

interface Toast {
  id: string;
  kind: 'info' | 'error' | 'success';
  text: string;
}

export class QuizStore {
  state = $state<QuizState>(createSeedState());
  issues = $state<Issue[]>([]);
  past = $state<QuizState[]>([]);
  future = $state<QuizState[]>([]);
  toasts = $state<Toast[]>([]);
  selectedIds = $state<string[]>([]);
  flashId = $state<string | null>(null);

  constructor() {
    this.revalidate();
  }

  /** 在单个事务内执行一组修改，整批仅产生一条撤销记录 */
  transaction(mutate: () => void): void {
    const snapshot = clone(this.state);
    mutate();
    this.past.push(snapshot);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.revalidate();
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(): void {
    const previous = this.past.pop();
    if (!previous) return;
    this.future.push(clone(this.state));
    this.state = previous;
    this.selectedIds = [];
    this.revalidate();
    this.notify('success', '已撤销整批布局修改，顺序与分组完全恢复');
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(clone(this.state));
    this.state = next;
    this.selectedIds = [];
    this.revalidate();
  }

  resetAll(): void {
    this.transaction(() => {
      this.state = createSeedState();
    });
    this.selectedIds = [];
  }

  /** 测试专用：直接回到种子状态并清空历史 */
  resetForTests(): void {
    this.state = createSeedState();
    this.past = [];
    this.future = [];
    this.toasts = [];
    this.selectedIds = [];
    this.revalidate();
  }

  // ---------- 选择与错误定位 ----------

  toggleSelected(questionId: string, additive: boolean): void {
    if (additive) {
      this.selectedIds = this.selectedIds.includes(questionId)
        ? this.selectedIds.filter((id) => id !== questionId)
        : [...this.selectedIds, questionId];
    } else {
      this.selectedIds = [questionId];
    }
  }

  clearSelection(): void {
    this.selectedIds = [];
  }

  locate(issue: Issue): void {
    const targetId = issue.questionId ?? issue.groupId;
    if (!targetId) return;
    this.flashId = targetId;
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-card-id="${targetId}"], [data-group-id="${targetId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    setTimeout(() => {
      if (this.flashId === targetId) this.flashId = null;
    }, 2400);
  }

  notify(kind: Toast['kind'], text: string): void {
    const toast: Toast = { id: uid('toast'), kind, text };
    this.toasts.push(toast);
    setTimeout(() => {
      this.toasts = this.toasts.filter((item) => item.id !== toast.id);
    }, 3200);
  }

  revalidate(): void {
    this.issues = validateQuiz(this.state);
  }

  get blockingErrorCount(): number {
    return this.issues.filter((issue) => issue.level === 'error').length;
  }

  // ---------- 分组 ----------

  addGroup(): void {
    this.transaction(() => {
      const group: Group = {
        id: uid('grp'),
        name: `新分组 ${this.state.groups.length + 1}`,
        repeat: false,
        questionIds: []
      };
      this.state.groups.push(group);
    });
  }

  renameGroup(groupId: string, name: string): void {
    this.transaction(() => {
      const group = this.state.groups.find((item) => item.id === groupId);
      if (group) group.name = name;
    });
  }

  toggleGroupRepeat(groupId: string): void {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (!group) return;
    const nextValue = !group.repeat;
    this.transaction(() => {
      group.repeat = nextValue;
    });
    if (nextValue) {
      this.notify(
        'info',
        `已开启「${group.name}」分组循环：最后一题答完将回到本组第一题，预览含循环次数保护`
      );
    } else {
      this.notify('info', `已关闭「${group.name}」分组循环`);
    }
  }

  deleteGroup(groupId: string): void {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (!group) return;
    const removed = [...group.questionIds];
    this.transaction(() => {
      for (const questionId of removed) delete this.state.questions[questionId];
      this.state.groups = this.state.groups.filter((item) => item.id !== groupId);
      this.selectedIds = this.selectedIds.filter((id) => !removed.includes(id));
    });
    this.notify('info', `已删除分组「${group.name}」及其题目`);
  }

  reorderGroups(fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    this.transaction(() => {
      const [moved] = this.state.groups.splice(fromIndex, 1);
      this.state.groups.splice(toIndex, 0, moved);
    });
  }

  // ---------- 题目 ----------

  addQuestion(groupId: string, type: Question['type']): void {
    const group = this.state.groups.find((item) => item.id === groupId);
    if (!group) return;
    this.transaction(() => {
      const question = this.buildQuestion(groupId, type);
      this.state.questions[question.id] = question;
      group.questionIds.push(question.id);
    });
  }

  private buildQuestion(groupId: string, type: Question['type']): Question {
    const id = uid('q');
    const base: Question = {
      id,
      type,
      title: '',
      score: 10,
      options: [],
      jumps: [],
      groupId
    };
    if (type === 'single' || type === 'multiple') {
      base.options = [
        { id: uid('o'), label: '选项 A' },
        { id: uid('o'), label: '选项 B' }
      ];
    } else if (type === 'judge') {
      base.options = [
        { id: uid('o'), label: '正确' },
        { id: uid('o'), label: '错误' }
      ];
    } else {
      base.answer = '';
    }
    return base;
  }

  updateQuestion(questionId: string, patch: Partial<Question>): void {
    this.transaction(() => {
      const question = this.state.questions[questionId];
      if (question) Object.assign(question, patch);
    });
  }

  /** 删除题目：被其他题目跳转引用时阻止，并即时给出依赖来源 */
  deleteQuestion(questionId: string): void {
    const references = findReferences(this.state, questionId);
    if (references.length > 0) {
      const names = references
        .map((ref) => this.state.questions[ref.questionId]?.title || ref.questionId)
        .join('、');
      this.notify('error', `删除被阻止：题目仍被 ${references.length} 处跳转引用（${names}），请先移除引用`);
      return;
    }
    this.transaction(() => {
      const question = this.state.questions[questionId];
      if (!question) return;
      const group = this.state.groups.find((item) => item.id === question.groupId);
      group!.questionIds = group!.questionIds.filter((id) => id !== questionId);
      delete this.state.questions[questionId];
      this.selectedIds = this.selectedIds.filter((id) => id !== questionId);
    });
  }

  referencesOf(questionId: string): Reference[] {
    return findReferences(this.state, questionId);
  }

  canDelete(questionId: string): boolean {
    return canDeleteQuestion(this.state, questionId);
  }

  // ---------- 选项与跳转 ----------

  addOption(questionId: string): void {
    this.transaction(() => {
      const question = this.state.questions[questionId];
      if (question) question.options.push({ id: uid('o'), label: `选项 ${String.fromCharCode(65 + question.options.length)}` });
    });
  }

  updateOption(questionId: string, optionId: string, patch: Partial<Option>): void {
    this.transaction(() => {
      const option = this.state.questions[questionId]?.options.find((item) => item.id === optionId);
      if (option) Object.assign(option, patch);
    });
  }

  deleteOption(questionId: string, optionId: string): void {
    this.transaction(() => {
      const question = this.state.questions[questionId];
      if (!question) return;
      question.options = question.options.filter((option) => option.id !== optionId);
      question.jumps = question.jumps.filter((rule) => rule.trigger !== optionId);
    });
  }

  setJump(questionId: string, trigger: string, target: string): void {
    this.transaction(() => {
      const question = this.state.questions[questionId];
      if (!question) return;
      const existing = question.jumps.find((rule) => rule.trigger === trigger);
      if (target === NEXT) {
        question.jumps = question.jumps.filter((rule) => rule.trigger !== trigger);
      } else if (existing) {
        existing.target = target;
      } else {
        question.jumps.push({ trigger, target });
      }
      this.warnIfCycle(questionId);
    });
  }

  private warnIfCycle(questionId: string): void {
    const cycle = detectCycleFrom(this.state, questionId);
    if (cycle) {
      const titles = cycle.map((id) => this.state.questions[id]?.title || id).join(' → ');
      this.notify('error', `检测到跳转循环：${titles}，请调整后再预览`);
    }
  }

  // ---------- 拖拽布局（跨组保持题型与分值不变） ----------

  /**
   * 移动题目（支持批量）。仅调整分组归属与顺序，不修改题目内容。
   * 整批移动为单个事务，撤销一次即恢复原始顺序与分组。
   */
  moveQuestions(questionIds: string[], targetGroupId: string, targetIndex: number): void {
    const moving = new Set(questionIds);
    const targetGroup = this.state.groups.find((group) => group.id === targetGroupId);
    if (!targetGroup || moving.size === 0) return;

    this.transaction(() => {
      for (const group of this.state.groups) {
        if (group.id !== targetGroupId) {
          group.questionIds = group.questionIds.filter((id) => !moving.has(id));
        }
      }
      const movedBlocks = questionIds.filter((id) => this.state.questions[id]);
      const remaining = targetGroup.questionIds.filter((id) => !moving.has(id));
      const insertAt = Math.max(0, Math.min(targetIndex, remaining.length));
      remaining.splice(insertAt, 0, ...movedBlocks);
      targetGroup.questionIds = remaining;
      for (const id of movedBlocks) this.state.questions[id].groupId = targetGroupId;
    });
  }

  /** 组内排序（卡片在同一分组内拖拽） */
  reorderQuestion(questionId: string, targetIndex: number): void {
    const question = this.state.questions[questionId];
    const group = this.state.groups.find((item) => item.id === question?.groupId);
    if (!group) return;
    const from = group.questionIds.indexOf(questionId);
    if (from < 0 || from === targetIndex) return;
    this.transaction(() => {
      group.questionIds.splice(from, 1);
      group.questionIds.splice(targetIndex, 0, questionId);
    });
  }

  /** 自动整理：按分组、分值降序重排，作为“整批布局”演示，可一次撤销 */
  autoLayout(): void {
    this.transaction(() => {
      for (const group of this.state.groups) {
        group.questionIds = [...group.questionIds].sort(
          (a, b) => (this.state.questions[b]?.score ?? 0) - (this.state.questions[a]?.score ?? 0)
        );
      }
    });
    this.notify('success', '已按分值降序自动整理，撤销可恢复原布局');
  }

  totalQuestionCount(): number {
    return orderedQuestionIds(this.state).length;
  }
}

export const quizStore = new QuizStore();

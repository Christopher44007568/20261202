import type { Group, Issue, Question, QuizState, Reference } from './types';
import { END, NEXT } from './types';

/** 按分组顺序返回全部题目 id */
export function orderedQuestionIds(state: QuizState): string[] {
  return state.groups.flatMap((group) => group.questionIds);
}

/** 按分组顺序返回全部题目 */
export function orderedQuestions(state: QuizState): Question[] {
  return orderedQuestionIds(state)
    .map((id) => state.questions[id])
    .filter((question): question is Question => Boolean(question));
}

export function questionGroup(state: QuizState, questionId: string): Group | undefined {
  const question = state.questions[questionId];
  return question ? state.groups.find((group) => group.id === question.groupId) : undefined;
}

/** 查找所有跳转到 targetQuestionId 的题目（删除拦截、即时依赖提示） */
export function findReferences(state: QuizState, targetQuestionId: string): Reference[] {
  const result: Reference[] = [];
  for (const question of Object.values(state.questions)) {
    const referenced = question.jumps.some((rule) => rule.target === targetQuestionId);
    if (referenced) {
      result.push({ questionId: question.id, groupId: question.groupId });
    }
  }
  return result;
}

/** 题目是否可删除：被任何跳转引用时禁止删除 */
export function canDeleteQuestion(state: QuizState, questionId: string): boolean {
  return findReferences(state, questionId).length === 0;
}

/** 题目显式跳转邻接表（NEXT / END 不参与成环检测） */
function jumpGraph(state: QuizState): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const question of Object.values(state.questions)) {
    graph.set(
      question.id,
      question.jumps
        .map((rule) => rule.target)
        .filter((target) => target !== NEXT && target !== END)
    );
  }
  return graph;
}

/** 从 startId 出发检测跳转环，返回环上的题目 id；无环返回 null */
export function detectCycleFrom(state: QuizState, startId: string): string[] | null {
  const graph = jumpGraph(state);
  const stack: string[] = [];
  const onStack = new Set<string>();

  const visit = (id: string): string[] | null => {
    stack.push(id);
    onStack.add(id);
    for (const next of graph.get(id) ?? []) {
      if (!state.questions[next]) continue;
      if (onStack.has(next)) {
        const index = stack.indexOf(next);
        return [...stack.slice(index), next];
      }
      const found = visit(next);
      if (found) return found;
    }
    stack.pop();
    onStack.delete(id);
    return null;
  };

  return visit(startId);
}

/** 全量检测任意跳转环，返回首个环 */
export function detectAnyCycle(state: QuizState): string[] | null {
  const graph = jumpGraph(state);
  const visited = new Set<string>();
  for (const id of graph.keys()) {
    if (visited.has(id)) continue;
    const cycle = detectCycleFrom(state, id);
    if (cycle) return cycle;
    visited.add(id);
  }
  return null;
}

/** 全量校验：返回错误与警告，用于错误面板与预览门禁 */
export function validateQuiz(state: QuizState): Issue[] {
  const issues: Issue[] = [];
  const known = new Set(Object.keys(state.questions));

  for (const group of state.groups) {
    if (group.name.trim() === '') {
      issues.push({ id: `grp_name_${group.id}`, level: 'error', message: '存在未命名分组', groupId: group.id });
    }
    if (group.questionIds.length === 0) {
      issues.push({
        id: `grp_empty_${group.id}`,
        level: 'warning',
        message: `分组「${group.name || '未命名'}」没有任何题目`,
        groupId: group.id
      });
    }
  }

  for (const question of orderedQuestions(state)) {
    if (question.title.trim() === '') {
      issues.push({
        id: `title_${question.id}`,
        level: 'error',
        message: '题目标题不能为空',
        questionId: question.id
      });
    }
    if (!Number.isFinite(question.score) || question.score <= 0) {
      issues.push({
        id: `score_${question.id}`,
        level: 'warning',
        message: '题目分值应为大于 0 的数字',
        questionId: question.id
      });
    }

    if (question.type !== 'fill' && question.options.length < 2) {
      issues.push({
        id: `opts_${question.id}`,
        level: 'error',
        message: '选择题 / 判断题至少需要两个选项',
        questionId: question.id
      });
    }

    const validTriggers = new Set(question.options.map((option) => option.id));
    for (const rule of question.jumps) {
      if (!validTriggers.has(rule.trigger)) {
        issues.push({
          id: `trigger_${question.id}_${rule.trigger}`,
          level: 'error',
          message: '存在绑定到已删除选项的跳转规则',
          questionId: question.id
        });
      }
      if (rule.target !== NEXT && rule.target !== END && !known.has(rule.target)) {
        issues.push({
          id: `target_${question.id}_${rule.target}`,
          level: 'error',
          message: '跳转目标题目不存在',
          questionId: question.id
        });
      }
      if (rule.target === question.id) {
        issues.push({
          id: `self_${question.id}`,
          level: 'error',
          message: '题目不能跳转到自身',
          questionId: question.id
        });
      }
    }
  }

  const cycle = detectAnyCycle(state);
  if (cycle) {
    for (const questionId of cycle) {
      issues.push({
        id: `cycle_${questionId}`,
        level: 'error',
        message: `跳转形成循环：${cycle.join(' → ')}`,
        questionId
      });
    }
  }

  return issues;
}

export function hasBlockingErrors(issues: Issue[]): boolean {
  return issues.some((issue) => issue.level === 'error');
}

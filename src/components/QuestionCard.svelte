<script lang="ts">
  import { untrack } from 'svelte';
  import { quizStore } from '../lib/store.svelte';
  import type { Question } from '../lib/types';
  import {
    END,
    FILL_CORRECT_TRIGGER,
    FILL_WRONG_TRIGGER,
    JUDGE_FALSE_TRIGGER,
    JUDGE_TRUE_TRIGGER,
    JUMP_TARGET_LABELS,
    NEXT,
    QUESTION_TYPE_LABELS
  } from '../lib/types';
  import JumpEditor from './JumpEditor.svelte';

  let { question }: { question: Question } = $props();
  let expanded = $state(false);
  const initial = untrack(() => question);
  let titleDraft = $state(initial.title);
  let scoreDraft = $state(String(initial.score));
  let answerDraft = $state(initial.answer ?? '');

  const errorIds = $derived(
    new Set(
      quizStore.issues
        .filter((issue) => issue.level === 'error' && issue.questionId === question.id)
        .map((issue) => issue.id)
    )
  );
  const hasError = $derived(errorIds.size > 0);
  const references = $derived(quizStore.referencesOf(question.id));
  const deletable = $derived(quizStore.canDelete(question.id));
  const selected = $derived(quizStore.selectedIds.includes(question.id));

  function startDrag(event: DragEvent): void {
    const ids = selected ? quizStore.selectedIds : [question.id];
    event.dataTransfer?.setData('text/question', JSON.stringify(ids));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  const jumpTriggers = $derived.by(() => {
    if (question.type === 'fill') {
      return [
        { trigger: FILL_CORRECT_TRIGGER, label: '回答正确' },
        { trigger: FILL_WRONG_TRIGGER, label: '回答错误' }
      ];
    }
    if (question.type === 'judge') {
      return [
        { trigger: JUDGE_TRUE_TRIGGER, label: '选择「正确」' },
        { trigger: JUDGE_FALSE_TRIGGER, label: '选择「错误」' }
      ];
    }
    return question.options.map((option) => ({ trigger: option.id, label: `选择「${option.label}」` }));
  });
</script>

<div
  data-card-id={question.id}
  class="card {selected ? 'selected' : ''} {hasError ? 'has-error' : ''} {quizStore.flashId === question.id ? 'flash' : ''}"
  draggable="true"
  ondragstart={startDrag}
  onclick={(event) => {
    if ((event.target as HTMLElement).closest('button, input, select, textarea, label')) return;
    quizStore.toggleSelected(question.id, event.ctrlKey || event.metaKey || event.shiftKey);
  }}
  onkeydown={(event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      quizStore.toggleSelected(question.id, event.ctrlKey || event.metaKey || event.shiftKey);
    }
  }}
  role="button"
  tabindex="0"
>
  <div class="card-head">
    <span class="grip" title="拖拽移动">⠿</span>
    <span class="badge type">{QUESTION_TYPE_LABELS[question.type]}</span>
    <span class="badge score">{question.score} 分</span>
    {#if question.jumps.length > 0}<span class="badge jump">跳转 ×{question.jumps.length}</span>{/if}
    <span class="spacer"></span>
    <button class="icon-btn" onclick={() => (expanded = !expanded)} aria-label="展开编辑">
      {expanded ? '收起' : '编辑'}
    </button>
    <button
      class="icon-btn danger"
      disabled={!deletable}
      title={deletable ? '删除题目' : '题目被跳转引用，禁止删除'}
      onclick={() => quizStore.deleteQuestion(question.id)}
    >
      删除
    </button>
  </div>

  <div class="title-line">
    {#if question.title.trim()}
      {question.title}
    {:else}
      <em>未命名题目</em>
    {/if}
  </div>

  {#if references.length > 0}
    <div class="refs">
      被 {references.length} 处跳转引用：
      {#each references as ref, index (ref.questionId)}
        <button class="ref-link" onclick={() => quizStore.locate({ id: `ref_${ref.questionId}`, level: 'error', message: '', questionId: ref.questionId })}>
          {quizStore.state.questions[ref.questionId]?.title || ref.questionId}{index < references.length - 1 ? '、' : ''}
        </button>
      {/each}
    </div>
  {/if}

  {#if expanded}
    <div class="editor" role="presentation" onclick={(event) => event.stopPropagation()}>
      <label>
        题干
        <textarea
          rows="2"
          bind:value={titleDraft}
          onchange={() => quizStore.updateQuestion(question.id, { title: titleDraft })}
        ></textarea>
      </label>
      <label class="score-input">
        分值
        <input
          type="number"
          min="0"
          bind:value={scoreDraft}
          onchange={() => quizStore.updateQuestion(question.id, { score: Number(scoreDraft) || 0 })}
        />
      </label>

      {#if question.type !== 'fill'}
        <div class="options">
          <h4>选项（勾选为正确答案）</h4>
          {#each question.options as option (option.id)}
            <div class="option-row">
              <input
                type={question.type === 'multiple' ? 'checkbox' : 'radio'}
                name={`correct_${question.id}`}
                checked={Boolean(option.correct)}
                onchange={(event) =>
                  quizStore.updateOption(question.id, option.id, { correct: event.currentTarget.checked })}
              />
              <input
                value={option.label}
                onchange={(event) => quizStore.updateOption(question.id, option.id, { label: event.currentTarget.value })}
              />
              <button class="icon-btn" onclick={() => quizStore.deleteOption(question.id, option.id)}>移除</button>
            </div>
          {/each}
          {#if question.type !== 'judge'}
            <button onclick={() => quizStore.addOption(question.id)}>+ 添加选项</button>
          {/if}
        </div>
      {:else}
        <label>
          参考答案
          <input
            bind:value={answerDraft}
            onchange={() => quizStore.updateQuestion(question.id, { answer: answerDraft })}
          />
        </label>
      {/if}

      <div class="jumps">
        <h4>条件跳转</h4>
        {#each jumpTriggers as item (item.trigger)}
          <JumpEditor {question} trigger={item.trigger} label={item.label} />
        {/each}
        <p class="jump-hint">
          内置目标：{JUMP_TARGET_LABELS[NEXT]}；{JUMP_TARGET_LABELS[END]}。循环依赖与悬空目标会即时报错。
        </p>
      </div>
    </div>
  {/if}
</div>

<style>
  .card {
    background: #fff;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 10px 12px;
    cursor: pointer;
    transition: border-color 0.15s, box-shadow 0.15s;
  }
  .card:hover {
    border-color: var(--primary);
  }
  .card.selected {
    border-color: var(--primary);
    box-shadow: 0 0 0 2px var(--primary-soft);
  }
  .card.has-error {
    border-color: var(--danger);
    background: #fff7f8;
  }
  .card-head {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .grip {
    cursor: grab;
    color: var(--muted);
    font-size: 16px;
  }
  .badge.type {
    background: #eef2ff;
  }
  .badge.jump {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .spacer {
    flex: 1;
  }
  .icon-btn {
    font-size: 12px;
    padding: 3px 9px;
  }
  .icon-btn.danger {
    color: var(--danger);
  }
  .title-line {
    margin-top: 8px;
    font-size: 14px;
    line-height: 1.5;
  }
  em {
    color: var(--danger);
  }
  .refs {
    margin-top: 8px;
    font-size: 12px;
    color: var(--warning);
    background: var(--warning-soft);
    border-radius: 8px;
    padding: 6px 8px;
    line-height: 1.6;
  }
  .ref-link {
    border: none;
    padding: 0;
    color: var(--warning);
    text-decoration: underline;
    display: inline;
    font-size: 12px;
  }
  .editor {
    margin-top: 10px;
    border-top: 1px solid var(--border);
    padding-top: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .score-input {
    max-width: 140px;
  }
  h4 {
    margin: 0 0 6px;
    font-size: 13px;
  }
  .option-row {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 6px;
  }
  .option-row input[type='radio'],
  .option-row input[type='checkbox'] {
    width: auto;
  }
  .jumps {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .jump-hint {
    font-size: 12px;
    color: var(--muted);
    margin: 4px 0 0;
  }
</style>

<script lang="ts">
  import { quizStore } from '../lib/store.svelte';
  import type { Group, QuestionType } from '../lib/types';
  import { QUESTION_TYPE_LABELS } from '../lib/types';
  import QuestionCard from './QuestionCard.svelte';

  let { group, groupIndex }: { group: Group; groupIndex: number } = $props();

  const questionTypes: QuestionType[] = ['single', 'multiple', 'fill', 'judge'];
  let dragOverIndex = $state<number | null>(null);

  function onCardDragOver(event: DragEvent, index: number): void {
    if (!event.dataTransfer || !event.dataTransfer.types.includes('text/question')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    dragOverIndex = index;
  }

  function onCardDrop(event: DragEvent, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    const raw = event.dataTransfer?.getData('text/question');
    if (!raw) return;
    const ids: string[] = JSON.parse(raw);
    quizStore.moveQuestions(ids, group.id, index);
    dragOverIndex = null;
  }

  function onColumnDrop(event: DragEvent): void {
    if (!event.dataTransfer || !event.dataTransfer.types.includes('text/question')) return;
    event.preventDefault();
    const raw = event.dataTransfer.getData('text/question');
    if (!raw) return;
    const ids: string[] = JSON.parse(raw);
    quizStore.moveQuestions(ids, group.id, group.questionIds.length);
    dragOverIndex = null;
  }
</script>

<article class="column" ondragover={(event) => event.preventDefault()} ondrop={onColumnDrop}>
  <header class="column-head">
    <div class="title-row">
      <span class="index">#{groupIndex + 1}</span>
      <input
        value={group.name}
        aria-label="分组名称"
        onchange={(event) => quizStore.renameGroup(group.id, event.currentTarget.value)}
      />
    </div>
    <div class="meta">
      <span class="badge">{group.questionIds.length} 题</span>
      <button
        class="repeat-btn {group.repeat ? 'on' : ''}"
        title="开启后组内最后一题答完将回到本组第一题"
        onclick={() => quizStore.toggleGroupRepeat(group.id)}
      >
        循环 {group.repeat ? '已开启' : '已关闭'}
      </button>
      <button
        class="danger small"
        onclick={() => {
          if (confirm(`删除分组「${group.name}」及其全部题目？`)) quizStore.deleteGroup(group.id);
        }}>删除</button
      >
    </div>
  </header>

  <div class="card-list">
    {#each group.questionIds as questionId, index (questionId)}
      {@const question = quizStore.state.questions[questionId]}
      {#if question}
        <div
          class="drop-slot {dragOverIndex === index ? 'drag-over' : ''}"
          role="presentation"
          ondragover={(event) => onCardDragOver(event, index)}
          ondragenter={(event) => onCardDragOver(event, index)}
          ondrop={(event) => onCardDrop(event, index)}
          ondragleave={() => (dragOverIndex = null)}
        >
          <QuestionCard {question} />
        </div>
      {/if}
    {/each}
    {#if group.questionIds.length === 0}
      <div class="empty-slot">拖拽题目到此处</div>
    {/if}
  </div>

  <div class="add-row">
    <select
      aria-label="选择题型"
      onchange={(event) => {
        quizStore.addQuestion(group.id, event.currentTarget.value as QuestionType);
        event.currentTarget.selectedIndex = 0;
      }}
    >
      <option value="" disabled selected>+ 添加题型…</option>
      {#each questionTypes as type (type)}
        <option value={type}>{QUESTION_TYPE_LABELS[type]}</option>
      {/each}
    </select>
  </div>
</article>

<style>
  .column {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px;
    min-height: 220px;
  }
  .column-head {
    margin-bottom: 10px;
  }
  .title-row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .index {
    color: var(--muted);
    font-size: 13px;
    font-weight: 700;
  }
  .meta {
    display: flex;
    gap: 6px;
    margin-top: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  .repeat-btn {
    font-size: 12px;
    padding: 3px 9px;
    border-style: dashed;
  }
  .repeat-btn.on {
    background: var(--warning-soft);
    border-color: var(--warning);
    color: var(--warning);
  }
  .small {
    font-size: 12px;
    padding: 3px 9px;
  }
  .card-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .drop-slot {
    border-radius: 10px;
  }
  .empty-slot {
    border: 1px dashed var(--border);
    border-radius: 10px;
    padding: 22px;
    text-align: center;
    color: var(--muted);
    font-size: 13px;
  }
  .add-row {
    margin-top: 10px;
  }
</style>

<script lang="ts">
  import { quizStore } from '../lib/store.svelte';
  import type { QuestionType } from '../lib/types';
  import { QUESTION_TYPE_LABELS } from '../lib/types';
  import GroupColumn from './GroupColumn.svelte';

  const questionTypes: QuestionType[] = ['single', 'multiple', 'fill', 'judge'];

  let dragGroupIndex = $state<number | null>(null);

  function onGroupDragStart(event: DragEvent, index: number): void {
    dragGroupIndex = index;
    event.dataTransfer?.setData('text/group', String(index));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function onGroupDrop(event: DragEvent, index: number): void {
    event.preventDefault();
    if (dragGroupIndex === null) return;
    quizStore.reorderGroups(dragGroupIndex, index);
    dragGroupIndex = null;
  }
</script>

<section class="board">
  <div class="board-head">
    <div>
      <h2>测验编排</h2>
      <p class="sub">
        共 {quizStore.totalQuestionCount()} 题 · 已选 {quizStore.selectedIds.length} 题 · 拖拽卡片可跨组移动（题型与分值保持不变）
      </p>
    </div>
    <div class="actions">
      {#if quizStore.selectedIds.length > 0}
        <button onclick={() => quizStore.clearSelection()}>清除多选（{quizStore.selectedIds.length}）</button>
      {/if}
      <button class="primary" onclick={() => quizStore.addGroup()}>+ 新增分组</button>
    </div>
  </div>

  <div class="groups">
    {#each quizStore.state.groups as group, groupIndex (group.id)}
      <div
        data-group-id={group.id}
        class:flash={quizStore.flashId === group.id}
        draggable="true"
        role="group"
        aria-label={`分组 ${group.name}，可拖拽调整分组顺序`}
        ondragstart={(event) => onGroupDragStart(event, groupIndex)}
        ondragover={(event) => event.preventDefault()}
        ondrop={(event) => onGroupDrop(event, groupIndex)}
      >
        <GroupColumn {group} {groupIndex} />
      </div>
    {/each}

    <div class="palette">
      <h3>题型卡片库</h3>
      <p class="sub">点击添加到第一个分组</p>
      {#each questionTypes as type (type)}
        <button class="palette-item" onclick={() => quizStore.addQuestion(quizStore.state.groups[0]?.id ?? '', type)}>
          <span class="type-tag">{QUESTION_TYPE_LABELS[type]}</span>
          <span>+ 添加</span>
        </button>
      {/each}
    </div>
  </div>
</section>

<style>
  .board-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
    margin-bottom: 14px;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  .sub {
    margin: 4px 0 0;
    color: var(--muted);
    font-size: 12px;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .groups {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(290px, 1fr);
    gap: 14px;
    overflow-x: auto;
    padding-bottom: 12px;
    align-items: start;
  }
  .palette {
    background: var(--panel);
    border: 1px dashed var(--border);
    border-radius: var(--radius);
    padding: 14px;
    min-width: 240px;
  }
  .palette h3 {
    margin: 0 0 4px;
    font-size: 14px;
  }
  .palette-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
  }
  .type-tag {
    font-weight: 600;
    color: var(--primary);
  }
</style>

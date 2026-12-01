<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { Interview } from './types';
  import { mergeAction, setUi } from './store';

  export let interviews: Interview[] = [];

  const dispatch = createEventDispatcher<{ close: void }>();

  let targetId = '';
  let sourceId = '';

  $: sources = interviews.filter((i) => i.id !== targetId);
  $: targets = interviews.filter((i) => i.id !== sourceId);

  function confirm(): void {
    if (!targetId || !sourceId || targetId === sourceId) return;
    mergeAction(targetId, sourceId);
    setUi({ selectedInterviewId: targetId });
    dispatch('close');
  }
</script>

<div class="overlay">
  <div class="dialog" role="dialog" aria-label="合并采访">
    <h2>合并两场采访</h2>
    <p class="hint">
      「来源」的笔记与标签将并入「目标」，修订历史全部保留，标签自动去重；来源采访随后删除。
    </p>
    <label>
      目标（保留）
      <select bind:value={targetId}>
        <option value="" disabled>选择采访</option>
        {#each targets as interview (interview.id)}
          <option value={interview.id}>{interview.title} — {interview.interviewee.name}</option>
        {/each}
      </select>
    </label>
    <label>
      来源（并入后删除）
      <select bind:value={sourceId}>
        <option value="" disabled>选择采访</option>
        {#each sources as interview (interview.id)}
          <option value={interview.id}>{interview.title} — {interview.interviewee.name}</option>
        {/each}
      </select>
    </label>
    <div class="actions">
      <button on:click={() => dispatch('close')}>取消</button>
      <button class="primary" on:click={confirm} disabled={!targetId || !sourceId}>
        合并
      </button>
    </div>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10;
  }
  .dialog {
    background: #fff;
    border-radius: 12px;
    padding: 20px;
    width: min(440px, 92vw);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  .hint {
    color: #6b7280;
    font-size: 13px;
    margin: 0;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }
  select {
    padding: 6px 8px;
    border: 1px solid #cbd2d9;
    border-radius: 6px;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .primary {
    background: #2563eb;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 6px 14px;
  }
</style>

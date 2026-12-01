<script lang="ts">
  import { quizStore } from '../lib/store.svelte';
  import type { Question } from '../lib/types';
  import { END, JUMP_TARGET_LABELS, NEXT } from '../lib/types';

  let { question, trigger, label }: { question: Question; trigger: string; label: string } = $props();

  const currentTarget = $derived(
    question.jumps.find((rule) => rule.trigger === trigger)?.target ?? NEXT
  );

  const targetQuestions = $derived(
    Object.values(quizStore.state.questions).filter((item) => item.id !== question.id)
  );

  function onChange(event: Event): void {
    quizStore.setJump(question.id, trigger, (event.currentTarget as HTMLSelectElement).value);
  }
</script>

<label class="jump-row">
  <span class="jump-label">{label}</span>
  <select value={currentTarget} onchange={onChange}>
    <option value={NEXT}>{JUMP_TARGET_LABELS[NEXT]}</option>
    <option value={END}>{JUMP_TARGET_LABELS[END]}</option>
    {#each targetQuestions as target (target.id)}
      <option value={target.id}>跳转到：{target.title || target.id}</option>
    {/each}
  </select>
</label>

<style>
  .jump-row {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 8px;
    align-items: center;
    font-size: 12px;
    color: var(--muted);
  }
  .jump-label {
    white-space: nowrap;
  }
</style>

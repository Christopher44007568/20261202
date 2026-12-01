<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { fieldFocusKey } from '../lib/focus';
  import type { FollowUpQuestion } from '../lib/types';

  interface Props {
    zoneId: string;
    itemId: string;
    question: FollowUpQuestion;
    value: string;
  }

  let { zoneId, itemId, question, value }: Props = $props();

  function handleInput(event: Event): void {
    const target = event.currentTarget as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    store.setAnswer(zoneId, itemId, question.id, target.value);
  }
</script>

<div class="field" class:col-span-2={question.kind === 'textarea'} data-testid={`question-${question.id}`}>
  <label class="field-label" for={`q-${question.id}`}>
    {question.label}
    {#if question.required}<span class="required-mark" title="必填">*</span>{/if}
  </label>

  {#if question.kind === 'text'}
    <input
      id={`q-${question.id}`}
      class="field-control"
      type="text"
      value={value}
      placeholder={question.placeholder ?? ''}
      data-focus-key={fieldFocusKey(zoneId, itemId, `question:${question.id}`)}
      oninput={handleInput}
    />
  {:else if question.kind === 'number'}
    <div class="input-with-unit">
      <input
        id={`q-${question.id}`}
        class="field-control"
        type="number"
        min={question.min}
        max={question.max}
        step="any"
        value={value}
        placeholder={question.placeholder ?? ''}
        data-focus-key={fieldFocusKey(zoneId, itemId, `question:${question.id}`)}
        oninput={handleInput}
      />
      {#if question.unit}<span class="input-unit">{question.unit}</span>{/if}
    </div>
  {:else if question.kind === 'textarea'}
    <textarea
      id={`q-${question.id}`}
      class="field-control"
      rows="2"
      value={value}
      placeholder={question.placeholder ?? ''}
      data-focus-key={fieldFocusKey(zoneId, itemId, `question:${question.id}`)}
      oninput={handleInput}
    ></textarea>
  {:else if question.kind === 'select'}
    <select
      id={`q-${question.id}`}
      class="field-control"
      value={value}
      data-focus-key={fieldFocusKey(zoneId, itemId, `question:${question.id}`)}
      onchange={handleInput}
    >
      <option value="">请选择…</option>
      {#each question.options ?? [] as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
  {:else}
    <div class="radio-group" role="radiogroup" aria-label={question.label}>
      {#each question.options ?? [] as option (option.value)}
        <label class="radio-chip">
          <input
            type="radio"
            name={`q-${question.id}`}
            value={option.value}
            checked={value === option.value}
            data-focus-key={fieldFocusKey(zoneId, itemId, `question:${question.id}`)}
            onchange={handleInput}
          />
          <span>{option.label}</span>
        </label>
      {/each}
    </div>
  {/if}
</div>

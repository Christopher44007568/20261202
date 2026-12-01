<script lang="ts">
  import { segmentAnchoredText } from './anchors';
  import Icon from './Icon.svelte';
  import type { Language, Note, Paragraph, TextField } from './types';

  interface Props {
    paragraph: Paragraph;
    notes: Note[];
    active: boolean;
    sourceLanguage: Language;
    targetLanguage: Language;
    onSelect: () => void;
    onSave: (field: TextField, value: string) => void;
    onNoteFocus: (noteId: string) => void;
  }

  let {
    paragraph,
    notes,
    active,
    sourceLanguage,
    targetLanguage,
    onSelect,
    onSave,
    onNoteFocus
  }: Props = $props();

  let editing = $state(false);
  let sourceDraft = $state('');
  let targetDraft = $state('');

  $effect(() => {
    if (!editing) {
      sourceDraft = paragraph.source;
      targetDraft = paragraph.target;
    }
  });

  let reviewIds = $derived(
    new Set(
      notes.filter((note) => note.status === 'review').map((note) => note.id)
    )
  );
  let sourceSegments = $derived(
    segmentAnchoredText(paragraph.source, notes, 'source')
  );
  let targetSegments = $derived(
    segmentAnchoredText(paragraph.target, notes, 'target')
  );
  let reviewCount = $derived(
    notes.filter((note) => note.status === 'review').length
  );

  function beginEdit(): void {
    onSelect();
    sourceDraft = paragraph.source;
    targetDraft = paragraph.target;
    editing = true;
  }

  function save(): void {
    if (sourceDraft !== paragraph.source) onSave('source', sourceDraft);
    if (targetDraft !== paragraph.target) onSave('target', targetDraft);
    editing = false;
  }

  function cancel(): void {
    sourceDraft = paragraph.source;
    targetDraft = paragraph.target;
    editing = false;
  }
</script>

<article
  class="paragraph-card"
  class:active
  class:editing
  onpointerdown={onSelect}
  aria-label={`第 ${paragraph.label} 段`}
>
  <header class="card-head">
    <div class="paragraph-index">
      <span class="index">{paragraph.label}</span>
      <span class="divider"></span>
      <span class="anchor-label">
        <span class="anchor-dot"></span>
        段落锚点
      </span>
    </div>
    <div class="card-actions">
      {#if notes.length > 0}
        <span class="note-tally" class:has-review={reviewCount > 0}>
          {#if reviewCount > 0}
            <Icon name="alert" size={12} />
            {reviewCount} 待复核
          {:else}
            <Icon name="message" size={12} />
            {notes.length} 条批注
          {/if}
        </span>
      {/if}
      {#if editing}
        <button class="text-button subtle" type="button" onclick={cancel}>
          取消
        </button>
        <button class="text-button save" type="button" onclick={save}>
          <Icon name="check" size={14} />
          完成并保存
        </button>
      {:else}
        <button
          class="icon-button edit-button"
          type="button"
          title="编辑这一段"
          aria-label={`编辑 ${paragraph.label}`}
          onclick={(event) => {
            event.stopPropagation();
            beginEdit();
          }}
        >
          <Icon name="pen" size={15} />
        </button>
      {/if}
    </div>
  </header>

  <div class="text-grid">
    <section class="text-column source-column">
      <div class="column-label">
        <span>原文</span>
        <span class="lang">{sourceLanguage.name}</span>
        <span class="direction">{paragraph.sourceDir.toUpperCase()}</span>
      </div>
      {#if editing}
        <textarea
          class="text-editor source-editor"
          dir={paragraph.sourceDir}
          bind:value={sourceDraft}
          aria-label={`${paragraph.label} 原文`}
          onclick={(event) => event.stopPropagation()}
        ></textarea>
      {:else}
        <p class="source-text" dir={paragraph.sourceDir} lang={sourceLanguage.code}>
          {#each sourceSegments as segment}
            {#if segment.noteIds.length > 0}
              <button
                type="button"
                class="anchored-text"
                class:review={segment.noteIds.some((id) => reviewIds.has(id))}
                title="查看此处批注"
                onclick={(event) => {
                  event.stopPropagation();
                  onNoteFocus(segment.noteIds[0]);
                }}
              >
                {segment.text}
              </button>
            {:else}
              {segment.text}
            {/if}
          {/each}
        </p>
      {/if}
    </section>

    <div class="column-rule"></div>

    <section class="text-column target-column">
      <div class="column-label">
        <span>译文</span>
        <span class="lang">{targetLanguage.name}</span>
        <span class="direction">{paragraph.targetDir.toUpperCase()}</span>
      </div>
      {#if editing}
        <textarea
          class="text-editor"
          dir={paragraph.targetDir}
          bind:value={targetDraft}
          aria-label={`${paragraph.label} 译文`}
          onclick={(event) => event.stopPropagation()}
        ></textarea>
      {:else}
        <p class="target-text" dir={paragraph.targetDir} lang={targetLanguage.code}>
          {#each targetSegments as segment}
            {#if segment.noteIds.length > 0}
              <button
                type="button"
                class="anchored-text"
                class:review={segment.noteIds.some((id) => reviewIds.has(id))}
                title="查看此处批注"
                onclick={(event) => {
                  event.stopPropagation();
                  onNoteFocus(segment.noteIds[0]);
                }}
              >
                {segment.text}
              </button>
            {:else}
              {segment.text}
            {/if}
          {/each}
        </p>
      {/if}
    </section>
  </div>

  {#if notes.length > 0 && !editing}
    <footer class="note-strip">
      <span class="note-strip-label">本段</span>
      {#each notes.slice(0, 4) as note}
        <button
          type="button"
          class="note-pill {note.kind}"
          class:review={note.status === 'review'}
          onclick={(event) => {
            event.stopPropagation();
            onNoteFocus(note.id);
          }}
        >
          <span class="pill-dot"></span>
          {note.heading.length > 24 ? `${note.heading.slice(0, 24)}…` : note.heading}
        </button>
      {/each}
      {#if notes.length > 4}
        <span class="note-more">+{notes.length - 4}</span>
      {/if}
    </footer>
  {/if}
</article>

<style>
  .paragraph-card {
    position: relative;
    background: rgba(255, 255, 252, 0.9);
    border: 1px solid var(--line);
    border-radius: 18px;
    padding: 16px 18px 15px;
    cursor: pointer;
    transition:
      border-color 160ms ease,
      box-shadow 160ms ease,
      transform 160ms ease;
    box-shadow: 0 1px 0 rgba(24, 47, 39, 0.03);
  }

  .paragraph-card:hover {
    border-color: #c7c4b7;
    box-shadow: 0 8px 24px rgba(25, 46, 39, 0.06);
  }

  .paragraph-card.active {
    border-color: rgba(200, 89, 58, 0.48);
    box-shadow:
      0 0 0 3px rgba(200, 89, 58, 0.07),
      0 8px 26px rgba(25, 46, 39, 0.05);
  }

  .paragraph-card.active::before {
    content: '';
    position: absolute;
    top: 24px;
    bottom: 24px;
    left: -1px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--accent);
  }

  .paragraph-card.editing {
    border-color: rgba(35, 92, 75, 0.48);
    box-shadow: 0 0 0 3px rgba(35, 92, 75, 0.07);
  }

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
    gap: 12px;
    margin-bottom: 12px;
  }

  .paragraph-index,
  .card-actions,
  .note-tally,
  .column-label {
    display: flex;
    align-items: center;
  }

  .paragraph-index {
    gap: 9px;
  }

  .index {
    font-family: var(--font-mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    font-weight: 700;
    color: var(--forest);
  }

  .divider {
    width: 18px;
    height: 1px;
    background: #d8d4c8;
  }

  .anchor-label {
    color: var(--ink-soft);
    font-size: 10px;
    letter-spacing: 0.08em;
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .anchor-dot {
    display: inline-block;
    width: 5px;
    height: 5px;
    border: 1px solid var(--sage);
    border-radius: 50%;
  }

  .card-actions {
    gap: 8px;
  }

  .note-tally {
    gap: 4px;
    color: var(--ink-soft);
    font-size: 10px;
    padding: 4px 8px;
    background: var(--paper-deep);
    border-radius: 999px;
  }

  .note-tally.has-review {
    color: #9b3e29;
    background: #fbebe4;
  }

  .text-button {
    border: 0;
    background: transparent;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    padding: 5px 7px;
    border-radius: 6px;
  }

  .text-button.subtle {
    color: var(--ink-soft);
  }

  .text-button.save {
    color: #fffaf2;
    background: var(--forest);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px;
  }

  .icon-button {
    display: grid;
    place-items: center;
    width: 27px;
    height: 27px;
    padding: 0;
    color: var(--ink-soft);
    border: 1px solid transparent;
    border-radius: 7px;
    background: transparent;
    cursor: pointer;
  }

  .edit-button:hover {
    color: var(--forest);
    border-color: var(--line);
    background: var(--paper);
  }

  .text-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 1px minmax(0, 1fr);
    gap: 18px;
  }

  .text-column {
    min-width: 0;
  }

  .column-rule {
    background: linear-gradient(
      to bottom,
      transparent,
      var(--line) 18%,
      var(--line) 82%,
      transparent
    );
  }

  .column-label {
    gap: 7px;
    margin-bottom: 8px;
    color: var(--ink-soft);
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .column-label > span:first-child {
    color: var(--ink-mid);
    font-weight: 700;
    letter-spacing: 0.12em;
  }

  .lang {
    max-width: 86px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .direction {
    margin-left: auto;
    padding: 1px 5px;
    border: 1px solid #ddd8ca;
    border-radius: 4px;
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.08em;
  }

  .source-text,
  .target-text {
    margin: 0;
    color: var(--ink);
    font-family: var(--font-source);
    font-size: 16px;
    line-height: 1.9;
    letter-spacing: 0.01em;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .source-text {
    font-size: 17.5px;
    line-height: 2;
  }

  .target-text {
    font-family: var(--font-serif);
    font-size: 15.5px;
    line-height: 1.95;
  }

  .anchored-text {
    all: unset;
    cursor: pointer;
    border-radius: 2px;
    text-decoration-line: underline;
    text-decoration-color: rgba(43, 104, 84, 0.45);
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
    transition: background 120ms ease;
  }

  .anchored-text:hover {
    background: rgba(217, 233, 225, 0.72);
  }

  .anchored-text.review {
    text-decoration-color: rgba(200, 89, 58, 0.65);
    background: linear-gradient(
      to top,
      rgba(240, 190, 168, 0.18),
      transparent 70%
    );
  }

  .text-editor {
    width: 100%;
    min-height: 126px;
    box-sizing: border-box;
    resize: vertical;
    border: 1px solid rgba(35, 92, 75, 0.25);
    border-radius: 10px;
    background: #fffefa;
    color: var(--ink);
    padding: 10px 11px;
    font-family: var(--font-serif);
    font-size: 14.5px;
    line-height: 1.8;
    outline: none;
  }

  .text-editor:focus {
    border-color: var(--forest);
    box-shadow: 0 0 0 3px rgba(35, 92, 75, 0.08);
  }

  .source-editor {
    font-family: var(--font-source);
    font-size: 16px;
    line-height: 1.9;
  }

  .note-strip {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 14px;
    padding-top: 11px;
    border-top: 1px dashed #e0dbcf;
  }

  .note-strip-label {
    font-size: 9px;
    letter-spacing: 0.1em;
    color: var(--ink-soft);
    margin-right: 3px;
  }

  .note-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 210px;
    border: 1px solid transparent;
    padding: 3px 7px;
    border-radius: 999px;
    font: inherit;
    font-size: 9.5px;
    color: var(--ink-mid);
    background: #f3f2eb;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note-pill:hover {
    border-color: #cec9ba;
  }

  .note-pill.review {
    color: #93402c;
    background: #fbece5;
  }

  .pill-dot {
    width: 5px;
    height: 5px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: var(--accent);
  }

  .note-pill.term .pill-dot {
    background: #2f7b63;
  }

  .note-pill.question .pill-dot {
    background: #c4912e;
  }

  .note-more {
    font-size: 9px;
    color: var(--ink-soft);
    margin-left: 2px;
  }

  @media (max-width: 760px) {
    .text-grid {
      grid-template-columns: 1fr;
      gap: 14px;
    }

    .column-rule {
      width: 100%;
      height: 1px;
      background: var(--line);
    }

    .source-text {
      font-size: 18px;
    }
  }
</style>

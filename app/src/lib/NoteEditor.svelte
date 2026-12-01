<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Note } from './types';
  import { drafts, ui, setUi, updateDraft, commitNote, ensureDraft } from './store';
  import RevisionHistory from './RevisionHistory.svelte';

  export let note: Note;

  let textarea: HTMLTextAreaElement;
  let showHistory = false;
  let tagInput = '';

  $: draft = $drafts[note.id];
  $: content = draft ? draft.content : note.content;
  $: tags = draft ? draft.tags : note.tags;
  $: needsVerify = draft ? draft.needsVerify : note.needsVerify;
  $: verifyComment = draft ? draft.verifyComment : note.verifyComment;
  $: dirty = draft?.dirty ?? false;

  onMount(() => {
    ensureDraft(note);
    restoreFocusIfNeeded();
  });

  async function restoreFocusIfNeeded(): Promise<void> {
    if ($ui.focusedNoteId !== note.id || !textarea) return;
    await tick();
    textarea.focus();
    const cursor = $ui.cursors[note.id];
    if (cursor) {
      const end = Math.min(cursor.end, textarea.value.length);
      const start = Math.min(cursor.start, end);
      textarea.setSelectionRange(start, end);
    }
    textarea.scrollTop = $ui.scroll.editor;
  }

  function saveCursor(): void {
    if (!textarea) return;
    setUi({
      cursors: {
        ...$ui.cursors,
        [note.id]: { start: textarea.selectionStart, end: textarea.selectionEnd }
      },
      scroll: { ...$ui.scroll, editor: textarea.scrollTop }
    });
  }

  function onFocus(): void {
    setUi({ focusedNoteId: note.id });
  }

  function onContent(event: Event): void {
    updateDraft(note.id, { content: (event.target as HTMLTextAreaElement).value });
    saveCursor();
  }

  function onVerify(event: Event): void {
    updateDraft(note.id, { needsVerify: (event.target as HTMLInputElement).checked });
  }

  function onVerifyComment(event: Event): void {
    updateDraft(note.id, { verifyComment: (event.target as HTMLInputElement).value });
  }

  function addTag(): void {
    const tag = tagInput.trim().replace(/^#/, '');
    if (!tag || tags.includes(tag)) {
      tagInput = '';
      return;
    }
    updateDraft(note.id, { tags: [...tags, tag] });
    tagInput = '';
  }

  function removeTag(tag: string): void {
    updateDraft(note.id, { tags: tags.filter((t) => t !== tag) });
  }

  function onTagKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTag();
    }
  }
</script>

<article class="note" class:dirty>
  <header>
    <span class="stamp">v{note.version} · {new Date(note.updatedAt).toLocaleString()}</span>
    {#if dirty}<span class="draft-badge">未提交草稿</span>{/if}
    <label class="verify">
      <input type="checkbox" checked={needsVerify} on:change={onVerify} />
      待核实
    </label>
    <button on:click={() => commitNote(note.id)} disabled={!dirty}>提交</button>
    <button on:click={() => (showHistory = !showHistory)}>
      历史 ({note.revisions.length})
    </button>
  </header>

  <textarea
    bind:this={textarea}
    rows="4"
    placeholder="记录访谈内容…"
    value={content}
    on:input={onContent}
    on:focus={onFocus}
    on:keyup={saveCursor}
    on:click={saveCursor}
    on:scroll={saveCursor}
  ></textarea>

  {#if needsVerify}
    <input
      class="verify-comment"
      placeholder="需要核实什么？"
      value={verifyComment}
      on:input={onVerifyComment}
    />
  {/if}

  <div class="tags">
    {#each tags as tag (tag)}
      <button class="chip" title="点击移除" on:click={() => removeTag(tag)}>#{tag} ×</button>
    {/each}
    <input
      class="tag-input"
      placeholder="+ 话题标签"
      bind:value={tagInput}
      on:keydown={onTagKeydown}
      on:blur={addTag}
    />
  </div>

  {#if showHistory}
    <RevisionHistory revisions={note.revisions} />
  {/if}
</article>

<style>
  .note {
    border: 1px solid #d9dee3;
    border-radius: 10px;
    padding: 10px 12px;
    background: #fff;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .note.dirty {
    border-color: #f59e0b;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 12px;
    color: #6b7280;
  }
  .stamp {
    flex: 1;
  }
  .draft-badge {
    color: #b45309;
    background: #fef3c7;
    border-radius: 8px;
    padding: 1px 8px;
  }
  .verify {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  textarea {
    width: 100%;
    resize: vertical;
    padding: 8px;
    border: 1px solid #cbd2d9;
    border-radius: 6px;
    font: inherit;
    box-sizing: border-box;
  }
  .verify-comment {
    padding: 6px 8px;
    border: 1px solid #f59e0b;
    border-radius: 6px;
    background: #fffbeb;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .chip {
    border: 1px solid #cbd2d9;
    background: #f1f5f9;
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 12px;
    cursor: pointer;
  }
  .tag-input {
    border: none;
    outline: none;
    font-size: 12px;
    width: 90px;
  }
</style>

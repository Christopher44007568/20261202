<script lang="ts">
  import Icon from './Icon.svelte';
  import type { NewNoteInput } from './operations';
  import type { Note, NoteKind, Paragraph, TextField } from './types';

  interface Props {
    paragraph: Paragraph;
    notes: Note[];
    selectedNoteId: string | null;
    onFocus: (noteId: string) => void;
    onReview: (noteId: string) => void;
    onDelete: (noteId: string) => void;
    onReanchor: (noteId: string) => void;
    onAdd: (input: NewNoteInput) => void;
  }

  let {
    paragraph,
    notes,
    selectedNoteId,
    onFocus,
    onReview,
    onDelete,
    onReanchor,
    onAdd
  }: Props = $props();

  const kindMeta: Record<
    NoteKind,
    { label: string; short: string; icon: 'tag' | 'help' | 'spark' }
  > = {
    term: { label: '术语', short: 'TERM', icon: 'tag' },
    question: { label: '疑问', short: 'Q', icon: 'help' },
    suggestion: { label: '建议', short: 'SUG', icon: 'spark' }
  };

  let filter = $state<'all' | NoteKind>('all');
  let composing = $state(false);
  let kind = $state<NoteKind>('term');
  let field = $state<TextField>('source');
  let heading = $state('');
  let body = $state('');
  let quote = $state('');
  let quoteTouched = $state(false);

  let filteredNotes = $derived(
    filter === 'all' ? notes : notes.filter((note) => note.kind === filter)
  );
  let counts = $derived({
    all: notes.length,
    term: notes.filter((note) => note.kind === 'term').length,
    question: notes.filter((note) => note.kind === 'question').length,
    suggestion: notes.filter((note) => note.kind === 'suggestion').length
  });

  $effect(() => {
    if (!composing) {
      field = 'source';
      kind = 'term';
      heading = '';
      body = '';
      quote = '';
      quoteTouched = false;
    }
  });

  function defaultQuote(): string {
    const text = field === 'source' ? paragraph.source : paragraph.target;
    return text.slice(0, 24);
  }

  function openComposer(nextKind: NoteKind = 'term'): void {
    kind = nextKind;
    field = 'source';
    quote = defaultQuote();
    quoteTouched = false;
    composing = true;
  }

  function chooseField(nextField: TextField): void {
    field = nextField;
    if (!quoteTouched) quote = defaultQuote();
  }

  function submit(): void {
    if (!heading.trim() && !body.trim()) return;
    onAdd({
      paragraphId: paragraph.id,
      kind,
      field,
      quote,
      heading: heading.trim() || `${kindMeta[kind].label}批注`,
      body: body.trim()
    });
    composing = false;
  }

  function anchorLabel(note: Note): string {
    if (note.anchor.state === 'missing') return '锚点丢失';
    if (note.anchor.state === 'rematched') return '锚点已重匹配';
    if (note.anchor.state === 'stale') return '原文已变';
    return '锚点稳定';
  }
</script>

<aside class="notes-panel">
  <header class="panel-head">
    <div>
      <div class="eyebrow">
        <span class="eyebrow-mark"></span>
        段落批注
      </div>
      <h2>
        {paragraph.label}
        <span class="panel-subtitle">· {notes.length} 条记录</span>
      </h2>
    </div>
    <button
      class="add-button"
      type="button"
      onclick={() => (composing ? (composing = false) : openComposer())}
    >
      <Icon name={composing ? 'x' : 'plus'} size={15} />
      {composing ? '收起' : '新增'}
    </button>
  </header>

  {#if composing}
    <form
      class="composer"
      onsubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div class="composer-topline">
        <div class="kind-switch" role="group" aria-label="批注类型">
          {#each ['term', 'question', 'suggestion'] as const as item}
            <button
              type="button"
              class:active={kind === item}
              class={item}
              onclick={() => (kind = item)}
            >
              <span class="kind-dot"></span>
              {kindMeta[item].label}
            </button>
          {/each}
        </div>
        <span class="composer-label">NEW NOTE</span>
      </div>

      <div class="field-switch">
        <span>锚定到</span>
        <button
          type="button"
          class:active={field === 'source'}
          onclick={() => chooseField('source')}
        >
          原文
        </button>
        <button
          type="button"
          class:active={field === 'target'}
          onclick={() => chooseField('target')}
        >
          译文
        </button>
      </div>

      <input
        class="composer-input title-input"
        bind:value={heading}
        placeholder={kind === 'term'
          ? '术语或对应译法'
          : kind === 'question'
            ? '需要确认的问题'
            : '具体的修改建议'}
        aria-label="批注标题"
      />
      <textarea
        class="composer-input body-input"
        bind:value={body}
        placeholder="补充依据、术语来源或修改说明…"
        aria-label="批注内容"
      ></textarea>
      <label class="quote-field">
        <span>
          锚点引文
          <em>用于版本恢复后重新定位</em>
        </span>
        <input
          class="composer-input"
          bind:value={quote}
          oninput={() => (quoteTouched = true)}
          placeholder="留空则锚定到段首"
          dir={field === 'source' ? paragraph.sourceDir : paragraph.targetDir}
        />
      </label>
      <div class="composer-actions">
        <span class="anchor-hint">
          <Icon name="lock" size={11} />
          {paragraph.label} · {field === 'source' ? '原文' : '译文'}
        </span>
        <button
          class="submit-button"
          type="submit"
          disabled={!heading.trim() && !body.trim()}
        >
          保存批注
          <Icon name="arrowRight" size={14} />
        </button>
      </div>
    </form>
  {:else}
    <div class="filter-row">
      {#each [
        ['all', '全部'],
        ['term', '术语'],
        ['question', '疑问'],
        ['suggestion', '建议']
      ] as const as [key, label]}
        <button
          type="button"
          class:active={filter === key}
          onclick={() => (filter = key)}
        >
          {label}
          <span>{counts[key]}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="note-list" class:composing>
    {#if filteredNotes.length === 0}
      <div class="empty-state">
        <span class="empty-icon"><Icon name="message" size={22} /></span>
        <h3>{notes.length === 0 ? '这一段还没有批注' : '此分类下没有批注'}</h3>
        <p>
          {notes.length === 0
            ? '记录术语、待确认的问题，或具体的修改建议。批注会固定在这一段。'
            : '切换到“全部”查看本段的其它记录。'}
        </p>
        {#if notes.length === 0}
          <button type="button" onclick={() => openComposer()}>
            <Icon name="plus" size={13} />
            写第一条批注
          </button>
        {/if}
      </div>
    {:else}
      {#each filteredNotes as note (note.id)}
        <article
          class="note-card {note.kind}"
          class:selected={selectedNoteId === note.id}
          class:review={note.status === 'review'}
          data-note-id={note.id}
        >
          <button
            class="note-card-main"
            type="button"
            onclick={() => onFocus(note.id)}
          >
            <div class="note-meta">
              <span class="kind-badge">
                <Icon name={kindMeta[note.kind].icon} size={12} />
                {kindMeta[note.kind].label}
              </span>
              <span class="anchor-state" class:warning={note.status === 'review'}>
                {#if note.status === 'review'}
                  <span class="pulse"></span>
                {/if}
                {anchorLabel(note)}
              </span>
            </div>
            <h3>{note.heading}</h3>
            {#if note.anchor.quote}
              <blockquote
                dir={note.anchor.field === 'source'
                  ? paragraph.sourceDir
                  : paragraph.targetDir}
              >
                <span>{note.anchor.field === 'source' ? '原文' : '译文'}</span>
                {note.anchor.quote}
              </blockquote>
            {:else}
              <div class="paragraph-anchor">
                <Icon name="lock" size={11} />
                整段锚定
              </div>
            {/if}
            {#if note.body}
              <p class="note-body">{note.body}</p>
            {/if}
          </button>

          <footer class="note-footer">
            <span class="note-time">
              <Icon name="clock" size={11} />
              {new Intl.DateTimeFormat('zh-CN', {
                hour: '2-digit',
                minute: '2-digit'
              }).format(new Date(note.updatedAt))}
            </span>
            <div class="note-actions">
              {#if note.anchor.state === 'missing'}
                <button
                  type="button"
                  class="review-button rebind"
                  onclick={() => onReanchor(note.id)}
                >
                  <Icon name="rotate" size={12} />
                  重新锚定
                </button>
              {:else if note.status === 'review'}
                <button
                  type="button"
                  class="review-button"
                  onclick={() => onReview(note.id)}
                >
                  <Icon name="check" size={12} />
                  已复核
                </button>
              {/if}
              <button
                type="button"
                class="delete-button"
                title="删除批注"
                aria-label="删除批注"
                onclick={() => onDelete(note.id)}
              >
                <Icon name="trash" size={12} />
              </button>
            </div>
          </footer>
        </article>
      {/each}
    {/if}
  </div>

  <footer class="panel-footer">
    <span class="local-mark">
      <span></span>
      本地保存
    </span>
    <span>批注不会上传</span>
  </footer>
</aside>

<style>
  .notes-panel {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    background:
      linear-gradient(180deg, rgba(255, 255, 252, 0.94), rgba(249, 247, 240, 0.96)),
      var(--paper);
    border: 1px solid var(--line);
    border-radius: 20px;
    overflow: hidden;
    box-shadow: 0 12px 36px rgba(32, 50, 43, 0.06);
  }

  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 20px 20px 14px;
    border-bottom: 1px solid var(--line-soft);
  }

  .eyebrow {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 9px;
    letter-spacing: 0.16em;
    color: var(--ink-soft);
    font-weight: 600;
    margin-bottom: 7px;
  }

  .eyebrow-mark {
    display: inline-block;
    width: 13px;
    height: 1px;
    background: var(--accent);
  }

  .panel-head h2 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 19px;
    line-height: 1.2;
    color: var(--ink);
    font-weight: 650;
  }

  .panel-subtitle {
    color: var(--ink-soft);
    font-family: var(--font-sans);
    font-size: 10px;
    font-weight: 400;
    letter-spacing: 0.02em;
  }

  .add-button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 7px 10px;
    border: 1px solid var(--forest);
    border-radius: 8px;
    color: #fff;
    background: var(--forest);
    font: inherit;
    font-size: 10px;
    cursor: pointer;
    transition:
      background 120ms ease,
      transform 120ms ease;
  }

  .add-button:hover {
    background: #245c4d;
  }

  .filter-row {
    display: flex;
    gap: 4px;
    padding: 11px 16px;
    border-bottom: 1px solid var(--line-soft);
    overflow-x: auto;
  }

  .filter-row button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex: 0 0 auto;
    padding: 5px 8px;
    border: 0;
    border-radius: 6px;
    color: var(--ink-soft);
    background: transparent;
    font: inherit;
    font-size: 10px;
    cursor: pointer;
  }

  .filter-row button span {
    font-family: var(--font-mono);
    font-size: 8px;
    color: #9a988d;
  }

  .filter-row button:hover {
    color: var(--ink);
    background: var(--paper-deep);
  }

  .filter-row button.active {
    color: var(--forest);
    background: #eaf0eb;
    font-weight: 600;
  }

  .filter-row button.active span {
    color: var(--forest);
  }

  .composer {
    margin: 13px 14px 0;
    padding: 14px;
    border: 1px solid rgba(35, 92, 75, 0.22);
    border-radius: 13px;
    background: #fffefa;
    box-shadow: 0 8px 22px rgba(28, 54, 45, 0.06);
  }

  .composer-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  .composer-label {
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.13em;
    color: #aaa69a;
  }

  .kind-switch {
    display: flex;
    padding: 2px;
    border-radius: 7px;
    background: var(--paper-deep);
  }

  .kind-switch button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 7px;
    border: 0;
    border-radius: 5px;
    color: var(--ink-soft);
    background: transparent;
    font: inherit;
    font-size: 9px;
    cursor: pointer;
  }

  .kind-switch button.active {
    color: var(--ink);
    background: #fff;
    box-shadow: 0 1px 3px rgba(40, 54, 48, 0.1);
  }

  .kind-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
  }

  .kind-switch .term .kind-dot {
    background: #2f7b63;
  }

  .kind-switch .question .kind-dot {
    background: #c4912e;
  }

  .field-switch {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 9px;
    color: var(--ink-soft);
    font-size: 9px;
  }

  .field-switch span {
    margin-right: 3px;
  }

  .field-switch button {
    padding: 2px 7px;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: transparent;
    color: var(--ink-soft);
    font: inherit;
    font-size: 9px;
    cursor: pointer;
  }

  .field-switch button.active {
    color: #fff;
    background: var(--forest);
    border-color: var(--forest);
  }

  .composer-input {
    display: block;
    width: 100%;
    box-sizing: border-box;
    border: 1px solid #dedacf;
    border-radius: 7px;
    background: #fff;
    color: var(--ink);
    font: inherit;
    font-size: 11px;
    line-height: 1.5;
    padding: 7px 8px;
    outline: none;
    transition: border-color 120ms ease;
  }

  .composer-input:focus {
    border-color: rgba(35, 92, 75, 0.55);
    box-shadow: 0 0 0 2px rgba(35, 92, 75, 0.06);
  }

  .composer-input::placeholder {
    color: #aaa79b;
  }

  .title-input {
    margin-bottom: 6px;
    font-weight: 600;
  }

  .body-input {
    min-height: 62px;
    resize: vertical;
    margin-bottom: 8px;
  }

  .quote-field {
    display: block;
  }

  .quote-field > span {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
    color: var(--ink-soft);
    font-size: 9px;
  }

  .quote-field em {
    font-style: normal;
    color: #a5a196;
    font-size: 8px;
  }

  .composer-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 11px;
  }

  .anchor-hint {
    display: flex;
    align-items: center;
    gap: 4px;
    font-family: var(--font-mono);
    font-size: 8px;
    color: #8e8d84;
  }

  .submit-button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 0;
    border-radius: 7px;
    padding: 7px 10px;
    background: var(--accent);
    color: #fff;
    font: inherit;
    font-size: 10px;
    cursor: pointer;
  }

  .submit-button:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .note-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 13px 14px 18px;
    scrollbar-width: thin;
    scrollbar-color: #d2cdc0 transparent;
  }

  .note-list.composing {
    padding-top: 11px;
  }

  .note-card {
    position: relative;
    margin-bottom: 9px;
    border: 1px solid #e4e0d6;
    border-radius: 12px;
    background: rgba(255, 255, 252, 0.86);
    overflow: hidden;
    transition:
      border-color 140ms ease,
      box-shadow 140ms ease,
      transform 140ms ease;
  }

  .note-card::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: #cdd8d2;
  }

  .note-card.term::before {
    background: #3e876f;
  }

  .note-card.question::before {
    background: #cda348;
  }

  .note-card.suggestion::before {
    background: #c26749;
  }

  .note-card:hover {
    border-color: #cec9bc;
    box-shadow: 0 6px 18px rgba(34, 52, 44, 0.06);
  }

  .note-card.selected {
    border-color: rgba(35, 92, 75, 0.5);
    box-shadow: 0 0 0 2px rgba(35, 92, 75, 0.06);
  }

  .note-card.review {
    border-color: #edd1c5;
    background: #fffbf8;
  }

  .note-card-main {
    display: block;
    width: 100%;
    padding: 12px 13px 10px 15px;
    border: 0;
    background: transparent;
    text-align: left;
    font: inherit;
    cursor: pointer;
  }

  .note-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 7px;
  }

  .kind-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ink-soft);
    font-size: 8.5px;
    letter-spacing: 0.08em;
  }

  .term .kind-badge {
    color: #2d705a;
  }

  .question .kind-badge {
    color: #9b7727;
  }

  .suggestion .kind-badge {
    color: #a35138;
  }

  .anchor-state {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #8d8a80;
    font-size: 8px;
    white-space: nowrap;
  }

  .anchor-state.warning {
    color: #a64b31;
  }

  .pulse {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 0 3px rgba(200, 89, 58, 0.1);
  }

  .note-card h3 {
    margin: 0 0 7px;
    color: var(--ink);
    font-family: var(--font-serif);
    font-size: 13.5px;
    font-weight: 650;
    line-height: 1.5;
  }

  .note-card blockquote {
    margin: 0 0 7px;
    padding: 6px 8px;
    border-radius: 6px;
    background: #f3f1e9;
    color: #5f675f;
    font-size: 10.5px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .note-card blockquote span {
    display: inline-block;
    margin-right: 5px;
    padding: 1px 4px;
    border: 1px solid #ddd8ca;
    border-radius: 3px;
    color: #8b897f;
    font-family: var(--font-mono);
    font-size: 7px;
    vertical-align: 1px;
  }

  .paragraph-anchor {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 7px;
    padding: 3px 6px;
    border-radius: 4px;
    color: #6e756e;
    background: #f1efe7;
    font-size: 8.5px;
  }

  .note-body {
    margin: 0;
    color: #56615a;
    font-size: 10.5px;
    line-height: 1.75;
  }

  .note-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px 7px 15px;
    border-top: 1px solid #eeeae0;
  }

  .note-time {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #9c998f;
    font-family: var(--font-mono);
    font-size: 8px;
  }

  .note-actions {
    display: flex;
    align-items: center;
    gap: 3px;
  }

  .review-button,
  .delete-button {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    font: inherit;
    font-size: 8.5px;
    cursor: pointer;
  }

  .review-button {
    padding: 3px 6px;
    color: #2d705a;
    background: #edf4f0;
  }

  .review-button:hover {
    background: #dfeee7;
  }

  .review-button.rebind {
    color: #9a4b32;
    background: #fae9e1;
  }

  .delete-button {
    padding: 4px;
    color: #aaa69b;
  }

  .delete-button:hover {
    color: #a64b31;
    background: #f9ebe5;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 44px 24px;
    text-align: center;
  }

  .empty-icon {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    margin-bottom: 12px;
    border: 1px dashed #cbc6b8;
    border-radius: 50%;
    color: #8d968f;
    background: #f8f6ef;
  }

  .empty-state h3 {
    margin: 0 0 5px;
    font-family: var(--font-serif);
    font-size: 14px;
    color: var(--ink);
  }

  .empty-state p {
    max-width: 220px;
    margin: 0;
    color: var(--ink-soft);
    font-size: 10px;
    line-height: 1.7;
  }

  .empty-state button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 14px;
    padding: 6px 9px;
    border: 1px solid var(--line);
    border-radius: 6px;
    color: var(--forest);
    background: #fff;
    font: inherit;
    font-size: 9.5px;
    cursor: pointer;
  }

  .panel-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 17px;
    border-top: 1px solid var(--line-soft);
    color: #9a978d;
    font-size: 8px;
    letter-spacing: 0.05em;
    background: rgba(249, 247, 240, 0.82);
  }

  .local-mark {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #5e796d;
  }

  .local-mark > span {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #4d8a70;
    box-shadow: 0 0 0 3px rgba(77, 138, 112, 0.1);
  }

  @media (max-width: 980px) {
    .notes-panel {
      min-height: 560px;
    }
  }
</style>

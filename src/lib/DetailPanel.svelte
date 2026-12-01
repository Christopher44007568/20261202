<script lang="ts">
  import { items, docs, detailId, closeDetail, decide, addAnnotation } from './store';

  let annText = '';
  let annInput: HTMLInputElement | null = null;

  $: item = $items.find((i) => i.id === $detailId) ?? null;
  $: doc = item ? $docs.find((d) => d.id === item!.docId) : null;

  export function focusAnnotation() {
    annInput?.focus();
  }

  function submitAnnotation() {
    if (item && annText.trim()) {
      addAnnotation(item.id, annText);
      annText = '';
    }
  }
</script>

{#if item}
  <div class="backdrop" role="presentation" on:click={closeDetail}>
    <div class="panel" role="dialog" aria-modal="true" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
      <header>
        <h2>{item.title}</h2>
        <button on:click={closeDetail}>关闭 (Esc)</button>
      </header>
      <p class="summary">{item.summary}</p>
      {#if doc}
        <section>
          <h3>源文档摘要</h3>
          <p>{doc.title}（v{doc.version}{doc.deleted ? '，已删除' : ''}）：{doc.summary}</p>
        </section>
      {/if}
      <section>
        <h3>锚点引文 {item.anchor.drifted ? '（已漂移，已重新定位）' : ''}</h3>
        <blockquote>{item.anchor.quote}</blockquote>
        <p class="meta">位置 {item.anchor.start}–{item.anchor.end}</p>
      </section>
      {#if item.refs.length > 0}
        <section>
          <h3>跨文档引用</h3>
          <ul>
            {#each item.refs as ref}
              <li>{ref.note}（{ref.targetDocId}）</li>
            {/each}
          </ul>
        </section>
      {/if}
      <section>
        <h3>批注（{item.annotations.length}）</h3>
        <ul>
          {#each item.annotations as ann}
            <li>{ann.text} <span class="meta">{new Date(ann.at).toLocaleTimeString()}</span></li>
          {/each}
        </ul>
        <div class="ann-form">
          <input
            bind:this={annInput}
            bind:value={annText}
            placeholder="添加批注，Enter 提交"
            on:keydown={(e) => e.key === 'Enter' && submitAnnotation()}
          />
          <button on:click={submitAnnotation}>添加</button>
        </div>
      </section>
      <footer>
        <button class="approve" on:click={() => decide(item!.id, 'approved')}>通过 (A)</button>
        <button class="return" on:click={() => decide(item!.id, 'returned')}>退回 (R)</button>
        {#if item.decision}
          <span class="meta">当前决定：{item.decision.status === 'approved' ? '通过' : '退回'} v{item.decision.version}</span>
        {/if}
      </footer>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10;
  }
  .panel {
    background: #161b22;
    border: 1px solid #30363d;
    border-radius: 8px;
    padding: 16px 20px;
    width: min(640px, 90vw);
    max-height: 85vh;
    overflow-y: auto;
  }
  header { display: flex; justify-content: space-between; align-items: center; }
  h2 { margin: 0; font-size: 1.1em; }
  h3 { font-size: 0.95em; margin: 12px 0 4px; color: #8b949e; }
  .summary { color: #c9d1d9; }
  blockquote {
    margin: 4px 0;
    padding: 6px 12px;
    border-left: 3px solid #1f6feb;
    background: #0d1117;
  }
  .meta { color: #8b949e; font-size: 0.8em; }
  .ann-form { display: flex; gap: 6px; margin-top: 6px; }
  .ann-form input { flex: 1; }
  footer { display: flex; gap: 8px; align-items: center; margin-top: 12px; }
  .approve { background: #238636; color: #fff; }
  .return { background: #da3633; color: #fff; }
</style>

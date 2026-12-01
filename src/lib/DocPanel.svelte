<script lang="ts">
  import { docs, editDoc, deleteDoc, setNotice } from './store';

  let open = false;
  let editingId: string | null = null;
  let editText = '';

  function startEdit(id: string, content: string) {
    editingId = id;
    editText = content;
  }

  function saveEdit() {
    if (!editingId) return;
    const { drifted, orphaned } = editDoc(editingId, editText);
    setNotice(`文档已保存：${drifted} 处锚点漂移，${orphaned} 项进入孤立清单`);
    editingId = null;
  }

  function remove(id: string, title: string) {
    if (!confirm(`确认删除《${title}》？相关审校项将进入孤立清单。`)) return;
    const n = deleteDoc(id);
    setNotice(`已删除文档，${n} 个审校项进入孤立清单（决定与批注已保留）`);
  }
</script>

<div class="docs">
  <button class="toggle" on:click={() => (open = !open)}>
    {open ? '收起' : '展开'}源文档管理（{$docs.filter((d) => !d.deleted).length} 篇）
  </button>
  {#if open}
    <div class="doc-list">
      {#each $docs as doc (doc.id)}
        <div class="doc-row" class:deleted={doc.deleted}>
          <span class="doc-title">{doc.title} <span class="meta">v{doc.version}</span></span>
          <span class="meta doc-summary">{doc.summary}</span>
          {#if !doc.deleted}
            <button on:click={() => startEdit(doc.id, doc.content)}>编辑</button>
            <button class="danger" on:click={() => remove(doc.id, doc.title)}>删除</button>
          {:else}
            <span class="meta">已删除</span>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
  {#if editingId}
    <div class="editor">
      <h3>编辑 {$docs.find((d) => d.id === editingId)?.title}（保存后自动检测锚点漂移）</h3>
      <textarea bind:value={editText} rows="10"></textarea>
      <div>
        <button on:click={saveEdit}>保存并重新定位锚点</button>
        <button on:click={() => (editingId = null)}>取消</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .docs { border: 1px solid #30363d; border-radius: 6px; padding: 8px 12px; }
  .toggle { width: 100%; text-align: left; }
  .doc-list { max-height: 240px; overflow-y: auto; margin-top: 8px; }
  .doc-row {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 4px 0;
    border-bottom: 1px solid #21262d;
  }
  .doc-row.deleted { opacity: 0.5; }
  .doc-title { white-space: nowrap; }
  .doc-summary { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { color: #8b949e; font-size: 0.8em; }
  .danger { color: #f85149; }
  .editor { margin-top: 8px; }
  .editor h3 { font-size: 0.9em; margin: 4px 0; }
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: #0d1117;
    color: #c9d1d9;
    border: 1px solid #30363d;
    border-radius: 4px;
    font-family: inherit;
  }
</style>

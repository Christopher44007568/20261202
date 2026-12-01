<script lang="ts">
  import type { FieldConflict, Note } from './types';
  import { resolveFieldConflict } from './store';

  export let conflicts: FieldConflict[] = [];
  export let notes: Note[] = [];

  const FIELD_LABELS: Record<string, string> = {
    content: '内容',
    tags: '标签',
    needsVerify: '待核实',
    verifyComment: '核实说明'
  };

  function fmt(value: unknown): string {
    if (Array.isArray(value)) return (value as string[]).map((t) => `#${t}`).join(' ');
    if (typeof value === 'boolean') return value ? '是' : '否';
    return String(value ?? '');
  }

  function noteOf(conflict: FieldConflict): Note | undefined {
    return notes.find((n) => n.id === conflict.noteId);
  }
</script>

<div class="overlay">
  <div class="dialog" role="dialog" aria-label="字段冲突">
    <h2>字段冲突 — 请手工选择</h2>
    <p class="hint">同一字段在两个标签页被同时修改，请选择保留哪一边。</p>
    {#each conflicts as conflict (conflict.id)}
      <div class="conflict">
        <div class="head">
          笔记 {conflict.noteId.slice(-6)} · 字段「{FIELD_LABELS[conflict.field] ?? conflict.field}」
          · {new Date(conflict.at).toLocaleTimeString()}
        </div>
        <div class="sides">
          <button class="side" on:click={() => resolveFieldConflict(conflict.id, 'remote')}>
            <span class="label">保留已提交（标签页 {conflict.remoteBy.slice(-4)}）</span>
            <span class="value">{fmt(conflict.remoteValue)}</span>
          </button>
          <button class="side" on:click={() => resolveFieldConflict(conflict.id, 'local')}>
            <span class="label">采用新提交（标签页 {conflict.localBy.slice(-4)}）</span>
            <span class="value">{fmt(conflict.localValue)}</span>
          </button>
        </div>
        {#if noteOf(conflict)}
          <div class="context">当前内容：{fmt(noteOf(conflict)?.[conflict.field])}</div>
        {/if}
      </div>
    {/each}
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
    z-index: 20;
  }
  .dialog {
    background: #fff;
    border-radius: 12px;
    padding: 20px;
    width: min(640px, 92vw);
    max-height: 84vh;
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  .hint {
    color: #6b7280;
    font-size: 13px;
    margin: 0 0 12px;
  }
  .conflict {
    border: 1px solid #f59e0b;
    border-radius: 8px;
    padding: 10px;
    margin-bottom: 10px;
  }
  .head {
    font-size: 12px;
    color: #6b7280;
    margin-bottom: 8px;
  }
  .sides {
    display: flex;
    gap: 8px;
  }
  .side {
    flex: 1;
    text-align: left;
    border: 1px solid #cbd2d9;
    border-radius: 8px;
    background: #f8fafc;
    padding: 8px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .side:hover {
    border-color: #2563eb;
    background: #eff6ff;
  }
  .label {
    font-size: 12px;
    font-weight: 600;
  }
  .value {
    font-size: 13px;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .context {
    margin-top: 6px;
    font-size: 12px;
    color: #9aa5b1;
  }
</style>

<script lang="ts">
  import type { ConflictResolution } from '../core/types';
  import type { WorkbenchStore } from '../state/store.svelte';
  import { formatTime } from '../core/format';

  let { store }: { store: WorkbenchStore } = $props();

  let selected = $state<Record<string, ConflictResolution>>({});
  let finalNotes = $state<Record<string, string>>({});

  const conflicts = $derived([...store.state.conflicts].reverse());

  function defaultNote(conflictId: string): string {
    const conflict = store.state.conflicts.find((item) => item.id === conflictId);
    const choice = selected[conflictId];
    if (!conflict) {
      return '';
    }
    if (choice === 'keep_both') {
      return conflict.statements.map((s) => `${s.user}：${s.note}`).join(' ｜ ');
    }
    const index = choice === 'a' ? 0 : 1;
    return conflict.statements[index]?.note ?? '';
  }

  function resolve(conflictId: string) {
    const choice = selected[conflictId] ?? 'keep_both';
    const note = finalNotes[conflictId]?.trim() || defaultNote(conflictId);
    if (!note) {
      return;
    }
    store.resolveConflict(conflictId, choice, note);
  }
</script>

<section class="panel">
  <h2>关闭冲突清单</h2>
  <p class="sync-hint">
    两个标签页基于同一版本各自关闭同一任务时，双方的最后说明都会原样保留；裁决结果通过本地事件同步回全部标签页。
  </p>

  {#if conflicts.length === 0}
    <p class="empty">当前没有冲突，重复关闭同一任务后将在此显示</p>
  {:else}
    <div class="conflict-list">
      {#each conflicts as conflict (conflict.id)}
        <article class="conflict-item">
          <div class="record-head">
            <strong>{conflict.taskTitle}</strong>
            <span>发现于 {formatTime(conflict.detectedAt)} · 基于 rev-{conflict.baseRev}</span>
          </div>

          {#each conflict.statements as statement, index (statement.tabId + statement.baseRev)}
            <div class="statement-box">
              <div class="statement-meta">
                方案 {String.fromCharCode(65 + index)} · {statement.user} · {statement.tabId} ·
                {formatTime(statement.at)}
              </div>
              <div>{statement.note}</div>
            </div>
          {/each}

          {#if conflict.resolved}
            <div class="resolved-banner" style="margin-top:10px">
              已由 {conflict.resolvedBy} 于 {conflict.resolvedAt ? formatTime(conflict.resolvedAt) : ''}
              裁决，最终说明：{conflict.finalNote}
            </div>
          {:else}
            <div class="grid-form" style="margin-top:12px">
              <div class="field">
                <label for={`pick-${conflict.id}`}>裁决方式</label>
                <select
                  id={`pick-${conflict.id}`}
                  value={selected[conflict.id] ?? 'keep_both'}
                  onchange={(event) => {
                    selected = {
                      ...selected,
                      [conflict.id]: (event.currentTarget as HTMLSelectElement)
                        .value as ConflictResolution
                    };
                  }}
                >
                  <option value="keep_both">保留双方说明</option>
                  <option value="a">采纳方案 A</option>
                  <option value="b">采纳方案 B</option>
                </select>
              </div>
              <div class="field" style="grid-column:1/-1">
                <label for={`note-${conflict.id}`}>最终说明</label>
                <textarea
                  id={`note-${conflict.id}`}
                  bind:value={finalNotes[conflict.id]}
                  placeholder={defaultNote(conflict.id)}
                ></textarea>
              </div>
            </div>
            <div style="margin-top:10px">
              <button class="btn danger" onclick={() => resolve(conflict.id)}>
                完成裁决并同步
              </button>
            </div>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</section>

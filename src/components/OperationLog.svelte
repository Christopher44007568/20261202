<script lang="ts">
  import { store } from '../store';
  import { ACTION_LABELS } from '../types';

  $: entries = [...$store.operations].reverse();
</script>

<section class="panel log-panel">
  <h2>操作记录（本地留痕）</h2>
  {#if entries.length === 0}
    <p class="empty">暂无操作。</p>
  {:else}
    <table>
      <thead>
        <tr>
          <th>本地时间</th>
          <th>证据编号</th>
          <th>版本</th>
          <th>操作</th>
          <th>说明</th>
        </tr>
      </thead>
      <tbody>
        {#each entries as entry (entry.id)}
          <tr class:reopen={entry.action === 'reopen'}>
            <td class="time">{entry.at}</td>
            <td>{entry.evidenceNo}</td>
            <td>{entry.versionNo ?? '—'}</td>
            <td>
              <span class="badge action-{entry.action}">
                {ACTION_LABELS[entry.action]}
              </span>
            </td>
            <td class="detail">{entry.detail}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .log-panel {
    overflow: auto;
    max-height: 320px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  th,
  td {
    text-align: left;
    padding: 6px 8px;
    border-bottom: 1px solid #e3e8ee;
    vertical-align: top;
  }
  th {
    color: #5a6b7d;
    font-weight: 600;
    white-space: nowrap;
  }
  .time {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .detail {
    color: #33414f;
  }
  .badge {
    display: inline-block;
    padding: 1px 8px;
    border-radius: 10px;
    font-size: 12px;
    white-space: nowrap;
    background: #eef2f6;
  }
  .action-confirm {
    background: #dcf2e3;
    color: #1c6b34;
  }
  .action-reopen {
    background: #fde8e8;
    color: #a02c2c;
  }
  .action-create {
    background: #e3edfb;
    color: #2456a6;
  }
  .action-delete {
    background: #f3e8e8;
    color: #7a3b3b;
  }
  tr.reopen td {
    background: #fff8f6;
  }
  .empty {
    color: #8a97a5;
    font-size: 13px;
  }
</style>

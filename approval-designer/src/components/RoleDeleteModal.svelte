<script lang="ts">
  import type { Graph, RoleReference } from '../lib/types';

  let {
    pending,
    graph,
    onconfirm,
    oncancel
  }: {
    pending: { roleNodeId: string; references: RoleReference[] };
    graph: Graph;
    onconfirm: (reassignTo: string | null) => void;
    oncancel: () => void;
  } = $props();

  let reassignTo = $state<string>('');

  const roleNode = $derived(graph.nodes.find((node) => node.id === pending.roleNodeId));
  const reassignTargets = $derived(
    graph.nodes.filter((node) => node.id !== pending.roleNodeId)
  );
</script>

<div class="backdrop" role="dialog" aria-modal="true" aria-label="删除角色节点">
  <div class="modal">
    <h3>无法直接删除角色节点</h3>
    <p class="lead">
      角色「{roleNode?.title ?? pending.roleNodeId}」仍被
      <strong>{pending.references.length}</strong> 条分支/连线引用，
      请先重新分配这些引用，或清空后再删除。
    </p>
    <ul class="refs">
      {#each pending.references as ref (ref.fromNodeId + ref.fromLabel)}
        <li>{ref.fromLabel}</li>
      {/each}
    </ul>

    <label class="field">
      <span>将以上引用统一改指向</span>
      <select bind:value={reassignTo}>
        <option value="">— 请选择目标节点 —</option>
        {#each reassignTargets as target (target.id)}
          <option value={target.id}>{target.title}</option>
        {/each}
      </select>
    </label>

    <div class="actions">
      <button class="ghost" onclick={oncancel}>取消（阻止删除）</button>
      <button
        class="primary"
        disabled={reassignTo === ''}
        onclick={() => onconfirm(reassignTo || null)}
      >
        重新分配并删除
      </button>
      <button class="danger" onclick={() => onconfirm(null)}>清空引用并删除</button>
    </div>
    <p class="hint">选择目标节点后，所有引用将一次性改指向它；清空则相关连线变为未连接。</p>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(20, 26, 38, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 50;
  }
  .modal {
    background: #fff;
    border-radius: 12px;
    padding: 20px;
    width: min(480px, 92vw);
    box-shadow: 0 18px 48px rgba(15, 23, 42, 0.28);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h3 {
    margin: 0;
    font-size: 17px;
    color: #1f2733;
  }
  .lead {
    margin: 0;
    font-size: 13px;
    color: #4a5468;
    line-height: 1.6;
  }
  .refs {
    margin: 0;
    padding-left: 18px;
    font-size: 12px;
    color: #6b7488;
    max-height: 140px;
    overflow: auto;
  }
  .refs li {
    margin: 3px 0;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: #55607a;
  }
  .field select {
    padding: 7px 8px;
    border: 1px solid #cfd6e0;
    border-radius: 6px;
    font-size: 13px;
  }
  .actions {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
  button {
    padding: 7px 14px;
    border-radius: 7px;
    font-size: 13px;
    cursor: pointer;
    border: 1px solid transparent;
  }
  button.ghost {
    background: #fff;
    border-color: #cfd6e0;
    color: #4a5468;
  }
  button.primary {
    background: #3b6fe0;
    color: #fff;
  }
  button.primary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  button.danger {
    background: #e0455a;
    color: #fff;
  }
  .hint {
    margin: 0;
    font-size: 11px;
    color: #8a94a6;
  }
</style>

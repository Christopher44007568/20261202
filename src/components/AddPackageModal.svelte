<script lang="ts">
  import { onMount } from 'svelte';
  import type { DependencyKind, DependencyNode, EdgeKind } from '../lib/types';
  import { truncate } from '../lib/utils';
  import Icon from './Icon.svelte';

  export interface AddPayload {
    mode: 'new' | 'link';
    name?: string;
    version?: string;
    kind?: DependencyKind;
    targetId?: string;
    constraint: string;
    edgeKind: EdgeKind;
    connectFrom: boolean;
  }

  interface Props {
    nodes: DependencyNode[];
    sourceNode: DependencyNode | null;
    initialMode?: 'new' | 'link';
    onclose: () => void;
    onsubmit: (payload: AddPayload) => void;
  }

  let {
    nodes,
    sourceNode,
    initialMode = 'new',
    onclose,
    onsubmit,
  }: Props = $props();

  let mode = $state<'new' | 'link'>('new');
  let name = $state('');
  let version = $state('1.0.0');
  let kind = $state<DependencyKind>('runtime');
  let edgeKind = $state<EdgeKind>('runtime');
  let constraint = $state('^1.0.0');
  let connectFrom = $state(false);
  let search = $state('');
  let targetId = $state<string | null>(null);
  let error = $state('');
  let nameInput = $state<HTMLInputElement>();
  let searchInput = $state<HTMLInputElement>();

  onMount(() => {
    mode = sourceNode ? initialMode : 'new';
    connectFrom = Boolean(sourceNode);
    requestAnimationFrame(() => {
      if (mode === 'link') searchInput?.focus();
      else nameInput?.focus();
    });
  });

  let candidates = $derived(
    nodes
      .filter((node) => node.id !== sourceNode?.id)
      .filter((node) => {
        const query = search.trim().toLocaleLowerCase();
        return (
          !query ||
          node.name.toLocaleLowerCase().includes(query) ||
          node.version.toLocaleLowerCase().includes(query)
        );
      })
      .slice(0, 24),
  );

  let selectedTarget = $derived(nodes.find((node) => node.id === targetId) ?? null);

  function submit(event: SubmitEvent): void {
    event.preventDefault();
    error = '';
    if (mode === 'new') {
      if (!name.trim()) {
        error = '请输入包名。';
        return;
      }
      if (!version.trim()) {
        error = '请输入版本号或版本范围。';
        return;
      }
      if (
        nodes.some(
          (node) =>
            node.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase() &&
            node.version === version.trim(),
        ) &&
        connectFrom
      ) {
        error = '已存在相同包与版本的节点，请改用“连接已有包”。';
        return;
      }
      onsubmit({
        mode,
        name: name.trim(),
        version: version.trim(),
        kind,
        constraint: constraint.trim() || '*',
        edgeKind,
        connectFrom: connectFrom && Boolean(sourceNode),
      });
      return;
    }

    if (!targetId) {
      error = '请选择一个已有依赖节点。';
      return;
    }
    onsubmit({
      mode,
      targetId,
      constraint: constraint.trim() || '*',
      edgeKind,
      connectFrom: Boolean(sourceNode),
    });
  }

  function switchMode(nextMode: 'new' | 'link'): void {
    mode = nextMode;
    error = '';
    requestAnimationFrame(() => {
      if (nextMode === 'link') searchInput?.focus();
      else nameInput?.focus();
    });
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') onclose();
  }}
/>

<div
  class="modal-backdrop"
  role="presentation"
  onpointerdown={(event) => {
    if (event.target === event.currentTarget) onclose();
  }}
>
  <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="add-title">
    <div class="modal-head">
      <div>
        <span class="eyebrow">依赖图编辑</span>
        <h2 id="add-title">添加软件包</h2>
      </div>
      <button class="icon-button" aria-label="关闭" onclick={onclose}>
        <Icon name="close" size={18} />
      </button>
    </div>

    <div class="mode-tabs">
      <button class:active={mode === 'new'} onclick={() => switchMode('new')}>
        <Icon name="package" size={15} />
        新建节点
      </button>
      <button
        class:active={mode === 'link'}
        disabled={!sourceNode}
        onclick={() => switchMode('link')}
      >
        <Icon name="link" size={15} />
        连接已有包
      </button>
    </div>

    <form onsubmit={submit}>
      {#if sourceNode}
        <div class="source-preview">
          <span class="source-preview-label">约束来源</span>
          <span class="source-package">
            <Icon name="package" size={14} />
            {sourceNode.name}
            <small>@{sourceNode.version}</small>
          </span>
          <Icon name="arrow-right" size={15} />
          <span class="source-preview-label">新依赖</span>
        </div>
      {/if}

      {#if mode === 'new'}
        <div class="field-grid">
          <label class="field span-2">
            <span>包名</span>
            <input
              bind:this={nameInput}
              bind:value={name}
              placeholder="例如 lodash 或 @scope/ui"
            />
          </label>
          <label class="field">
            <span>版本</span>
            <input bind:value={version} placeholder="1.0.0" spellcheck="false" />
          </label>
          <label class="field">
            <span>依赖类型</span>
            <select bind:value={kind}>
              <option value="runtime">运行时</option>
              <option value="dev">开发依赖</option>
              <option value="peer">对等依赖</option>
              <option value="optional">可选依赖</option>
            </select>
          </label>
        </div>
      {:else}
        <label class="field">
          <span>搜索已有包</span>
          <div class="search-field modal-search">
            <Icon name="search" size={15} />
            <input bind:this={searchInput} bind:value={search} placeholder="包名或版本" />
          </div>
        </label>
        <div class="target-list">
          {#each candidates as node (node.id)}
            <button
              type="button"
              class="target-row"
              class:selected={targetId === node.id}
              onclick={() => (targetId = node.id)}
            >
              <span class="target-name">{truncate(node.name, 30)}</span>
              <span class="target-version">{node.version}</span>
              {#if targetId === node.id}
                <Icon name="check" size={15} />
              {/if}
            </button>
          {/each}
          {#if candidates.length === 0}
            <div class="inspector-empty">没有匹配的节点。</div>
          {/if}
        </div>
        {#if selectedTarget}
          <div class="selected-target-note">
            已选择 <strong>{selectedTarget.name}@{selectedTarget.version}</strong>
          </div>
        {/if}
      {/if}

      {#if sourceNode}
        <div class="relation-fields">
          <label class="field grow-field">
            <span>版本约束</span>
            <input bind:value={constraint} placeholder="^1.0.0" spellcheck="false" />
          </label>
          <label class="field relation-kind">
            <span>边类型</span>
            <select bind:value={edgeKind}>
              <option value="runtime">runtime</option>
              <option value="dev">dev</option>
              <option value="peer">peer</option>
              <option value="optional">optional</option>
            </select>
          </label>
        </div>
        {#if mode === 'new'}
          <label class="check-row">
            <input type="checkbox" bind:checked={connectFrom} />
            <span>同时从来源包创建约束关系</span>
          </label>
        {/if}
      {/if}

      {#if error}
        <div class="form-error">
          <Icon name="warning" size={14} />
          {error}
        </div>
      {/if}

      <div class="modal-actions">
        <button type="button" class="secondary-button" onclick={onclose}>取消</button>
        <button type="submit" class="primary-button">
          <Icon name={mode === 'new' ? 'plus' : 'link'} size={15} />
          {mode === 'new' ? '创建节点' : '添加约束'}
        </button>
      </div>
    </form>
  </div>
</div>

<script lang="ts">
  import type {
    ConflictGroup,
    CycleGroup,
    DependencyEdge,
    DependencyNode,
    DependencyProject,
  } from '../lib/types';
  import { KIND_LABEL } from '../lib/types';
  import { truncate } from '../lib/utils';
  import Icon from './Icon.svelte';

  interface Props {
    project: DependencyProject;
    node: DependencyNode | null;
    conflictGroup: ConflictGroup | null;
    cycleGroup: CycleGroup | null;
    childCount: number;
    collapsed: boolean;
    onupdate: (id: string, patch: Partial<DependencyNode>) => void;
    onupdateedge: (id: string, patch: Partial<DependencyEdge>) => void;
    ondeleteedge: (id: string) => void;
    onaddedge: () => void;
    ondelete: (id: string) => void;
    ontoggle: (id: string) => void;
    onselect: (id: string) => void;
  }

  let {
    project,
    node,
    conflictGroup,
    cycleGroup,
    childCount,
    collapsed,
    onupdate,
    onupdateedge,
    ondeleteedge,
    onaddedge,
    ondelete,
    ontoggle,
    onselect,
  }: Props = $props();

  let nodeMap = $derived(new Map(project.nodes.map((item) => [item.id, item])));
  let outgoing = $derived(
    node ? project.edges.filter((edge) => edge.from === node!.id) : [],
  );
  let incoming = $derived(
    node ? project.edges.filter((edge) => edge.to === node!.id) : [],
  );

  function fieldValue(event: Event): string {
    return (event.currentTarget as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }
</script>

<aside class="inspector">
  {#if node}
    <div class="inspector-head">
      <div class="inspector-package-icon" class:root-icon={node.kind === 'root'}>
        <Icon name="package" size={21} />
      </div>
      <div class="inspector-title">
        <span class="eyebrow">软件包详情</span>
        <strong title={node.name}>{node.name}</strong>
        <span class="inspector-meta">{KIND_LABEL[node.kind]} · 出度 {outgoing.length}</span>
      </div>
      {#if conflictGroup}
        <span class="detail-badge danger">
          <Icon name="warning" size={12} />
          {conflictGroup.versions.length} 版本
        </span>
      {:else if cycleGroup}
        <span class="detail-badge warn">
          <Icon name="cycle" size={12} />
          环
        </span>
      {:else}
        <span class="detail-badge neutral">节点</span>
      {/if}
    </div>

    <div class="inspector-scroll">
      {#if conflictGroup}
        <div class="notice danger-notice">
          <Icon name="warning" size={15} />
          <span>
            同名包存在 {conflictGroup.versions.length} 个版本：
            {conflictGroup.versions.join(' / ')}。图内以独立节点保留，未合并。
          </span>
        </div>
      {/if}
      {#if cycleGroup}
        <div class="notice warn-notice">
          <Icon name="cycle" size={15} />
          <span>该包位于循环依赖中：{cycleGroup.label}</span>
        </div>
      {/if}

      <section class="inspector-section">
        <div class="section-heading">
          <span>可编辑属性</span>
          <span class="section-count">实时保存</span>
        </div>
        <label class="field">
          <span>包名</span>
          <input
            value={node.name}
            spellcheck="false"
            oninput={(event) => onupdate(node!.id, { name: fieldValue(event) })}
          />
        </label>
        <div class="field-row">
          <label class="field">
            <span>版本</span>
            <input
              value={node.version}
              spellcheck="false"
              oninput={(event) => onupdate(node!.id, { version: fieldValue(event) })}
            />
          </label>
          <label class="field">
            <span>类型</span>
            <select
              value={node.kind}
              onchange={(event) =>
                onupdate(node!.id, { kind: fieldValue(event) as DependencyNode['kind'] })}
            >
              <option value="root">根项目</option>
              <option value="runtime">运行时</option>
              <option value="dev">开发依赖</option>
              <option value="peer">对等依赖</option>
              <option value="optional">可选依赖</option>
            </select>
          </label>
        </div>
        <label class="field">
          <span>备注</span>
          <textarea
            rows="2"
            value={node.description ?? ''}
            placeholder="添加本地说明…"
            oninput={(event) => onupdate(node!.id, { description: fieldValue(event) })}
          ></textarea>
        </label>
      </section>

      <section class="inspector-section">
        <div class="section-heading">
          <span>依赖约束</span>
          <button class="text-button" onclick={onaddedge}>
            <Icon name="plus" size={13} />
            添加
          </button>
        </div>
        {#if outgoing.length === 0}
          <div class="inspector-empty">该包没有声明子依赖。</div>
        {:else}
          <div class="edge-list">
            {#each outgoing as edge (edge.id)}
              {@const target = nodeMap.get(edge.to)}
              <div class="edge-row">
                <button
                  class="edge-target"
                  onclick={() => target && onselect(target.id)}
                  title={target ? `${target.name}@${target.version}` : edge.to}
                >
                  <span class={`kind-dot kind-${edge.kind}`}></span>
                  <span>{target ? truncate(target.name, 19) : '未知节点'}</span>
                  <small>{target?.version ?? '—'}</small>
                </button>
                <div class="edge-constraint">
                  <span class="constraint-prefix">@</span>
                  <input
                    value={edge.constraint}
                    spellcheck="false"
                    aria-label={`${target?.name ?? '依赖'} 的版本约束`}
                    oninput={(event) => onupdateedge(edge.id, { constraint: fieldValue(event) })}
                  />
                  <button
                    class="icon-button tiny"
                    aria-label="删除约束"
                    onclick={() => ondeleteedge(edge.id)}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </section>

      <section class="inspector-section">
        <div class="section-heading">
          <span>被依赖</span>
          <span class="section-count">{incoming.length} 条</span>
        </div>
        {#if incoming.length === 0}
          <div class="inspector-empty">没有其他包依赖此版本。</div>
        {:else}
          <div class="incoming-list">
            {#each incoming as edge (edge.id)}
              {@const source = nodeMap.get(edge.from)}
              <button class="incoming-row" onclick={() => source && onselect(source.id)}>
                <Icon name="arrow-left" size={13} />
                <span>{source ? truncate(source.name, 20) : '未知节点'}</span>
                <small>{source?.version ?? '—'}</small>
              </button>
            {/each}
          </div>
        {/if}
      </section>

      <section class="inspector-section">
        <div class="section-heading">
          <span>折叠子依赖</span>
          <span class="section-count">{childCount} 个直接子项</span>
        </div>
        <button
          class="wide-action"
          class:active={collapsed}
          disabled={childCount === 0}
          onclick={() => ontoggle(node!.id)}
        >
          <Icon name={collapsed ? 'chevron-down' : 'chevron-right'} size={15} />
          {collapsed ? '展开此分支' : '折叠此分支'}
        </button>
      </section>

      <section class="inspector-section danger-zone">
        <div class="section-heading">
          <span>节点标识</span>
          <span class="section-count mono">{truncate(node.id, 16)}</span>
        </div>
        <button class="danger-button" onclick={() => ondelete(node!.id)}>
          <Icon name="trash" size={14} />
          删除此版本节点
        </button>
      </section>
    </div>
  {:else}
    <div class="inspector-placeholder">
      <div class="placeholder-orbit">
        <Icon name="package" size={28} />
      </div>
      <strong>选择一个依赖节点</strong>
      <span>查看版本、编辑约束，或折叠它的子依赖。</span>
      <div class="keyboard-hint">
        <kbd>滚轮</kbd> 缩放
        <kbd>拖拽</kbd> 平移
      </div>
    </div>
  {/if}
</aside>

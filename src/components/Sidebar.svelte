<script lang="ts">
  import type {
    ConflictGroup,
    CycleAnalysis,
    DependencyProject,
    GraphStats,
    ViewFilter,
  } from '../lib/types';
  import { FILTER_LABEL } from '../lib/types';
  import { formatNumber } from '../lib/utils';
  import Icon from './Icon.svelte';

  interface Props {
    project: DependencyProject;
    stats: GraphStats;
    conflicts: ConflictGroup[];
    cycles: CycleAnalysis;
    filter: ViewFilter;
    visibleCount: number;
    selectedId: string | null;
    onfilter: (filter: ViewFilter) => void;
    onselect: (id: string) => void;
    oncollapseall: () => void;
    onexpandall: () => void;
  }

  let {
    project,
    stats,
    conflicts,
    cycles,
    filter,
    visibleCount,
    selectedId,
    onfilter,
    onselect,
    oncollapseall,
    onexpandall,
  }: Props = $props();

  const filters: ViewFilter[] = ['all', 'conflicts', 'cycles'];

  function filterCount(item: ViewFilter): number {
    if (item === 'conflicts') {
      return conflicts.reduce((total, group) => total + group.nodes.length, 0);
    }
    if (item === 'cycles') return cycles.nodeIds.size;
    return stats.nodes;
  }

  function firstNodeForVersion(group: ConflictGroup, version: string): string {
    return group.nodes.find((node) => node.version === version)?.id ?? group.nodes[0].id;
  }
</script>

<aside class="sidebar">
  <div class="sidebar-scroll">
    <section class="project-summary">
      <div class="project-orb">
        <Icon name="package" size={22} strokeWidth={1.7} />
      </div>
      <div class="project-summary-text">
        <span class="eyebrow">当前依赖图</span>
        <strong>{project.name}</strong>
        <span class="project-version">v{project.version}</span>
      </div>
      <div class="source-chip" title={project.source}>
        <Icon name="file" size={12} />
        <span>{project.source}</span>
      </div>
    </section>

    <section class="side-section">
      <div class="section-heading">
        <span>图谱视图</span>
        <span class="section-count">{formatNumber(visibleCount)} 可见</span>
      </div>
      <div class="filter-stack">
        {#each filters as item (item)}
          <button
            class="filter-row"
            class:active={filter === item}
            onclick={() => onfilter(item)}
          >
            <span class:filter-icon={true} class:danger={item === 'conflicts'} class:warn={item === 'cycles'}>
              <Icon
                name={item === 'all' ? 'layers' : item === 'conflicts' ? 'warning' : 'cycle'}
                size={16}
              />
            </span>
            <span>{FILTER_LABEL[item]}</span>
            <span class="filter-number" class:danger={item === 'conflicts' && filterCount(item) > 0}>
              {formatNumber(filterCount(item))}
            </span>
          </button>
        {/each}
      </div>
    </section>

    <section class="side-section compact-section">
      <div class="section-heading">
        <span>折叠控制</span>
        <span class="section-count">{stats.collapsed} 已折叠</span>
      </div>
      <div class="collapse-actions">
        <button onclick={oncollapseall}>
          <Icon name="chevron-right" size={14} />
          折叠到一层
        </button>
        <button onclick={onexpandall}>
          <Icon name="chevron-down" size={14} />
          全部展开
        </button>
      </div>
    </section>

    <section class="side-section">
      <div class="section-heading">
        <span>版本冲突</span>
        <span class="section-count danger-text">{conflicts.length} 组</span>
      </div>
      {#if conflicts.length === 0}
        <div class="side-empty">
          <Icon name="check" size={15} />
          未发现同包多版本
        </div>
      {:else}
        <div class="issue-list">
          {#each conflicts.slice(0, 7) as group (group.name)}
            <div class="conflict-card">
              <div class="conflict-package" title={group.name}>{group.name}</div>
              <div class="version-chips">
                {#each group.versions as version (version)}
                  <button
                    class="version-chip"
                    class:selected={group.nodes.some(
                      (node) => node.version === version && node.id === selectedId,
                    )}
                    onclick={() => onselect(firstNodeForVersion(group, version))}
                  >
                    {version}
                    <span>{group.nodes.filter((node) => node.version === version).length}</span>
                  </button>
                {/each}
              </div>
            </div>
          {/each}
          {#if conflicts.length > 7}
            <div class="more-note">还有 {conflicts.length - 7} 组冲突，可在图谱中筛选查看</div>
          {/if}
        </div>
      {/if}
    </section>

    <section class="side-section">
      <div class="section-heading">
        <span>循环依赖</span>
        <span class="section-count warn-text">{cycles.groups.length} 个环</span>
      </div>
      {#if cycles.groups.length === 0}
        <div class="side-empty">
          <Icon name="check" size={15} />
          依赖方向无环
        </div>
      {:else}
        <div class="cycle-list">
          {#each cycles.groups.slice(0, 4) as group (group.id)}
            <button class="cycle-card" onclick={() => onselect(group.nodeIds[0])}>
              <span class="cycle-glyph"><Icon name="cycle" size={15} /></span>
              <span>{group.label}</span>
              <Icon name="chevron-right" size={14} />
            </button>
          {/each}
          {#if cycles.groups.length > 4}
            <div class="more-note">还有 {cycles.groups.length - 4} 个循环依赖</div>
          {/if}
        </div>
      {/if}
    </section>
  </div>

  <div class="local-note">
    <span class="local-icon"><Icon name="shield" size={17} /></span>
    <div>
      <strong>Local only</strong>
      <span>解析、编辑与持久化都留在本机浏览器</span>
    </div>
  </div>
</aside>

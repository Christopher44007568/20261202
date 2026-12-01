<script>
  import { studio } from '../lib/studio.svelte.js';
  import { branchFlags } from '../lib/validation.js';
  import { findField } from '../lib/model.js';

  const node = $derived(studio.selectedNode);

  const fieldOptions = $derived(studio.model.fields);
  const childOptions = $derived(
    Object.values(studio.model.nodes).filter((item) => item.id !== node?.id)
  );

  function currentField(nodeItem) {
    return findField(studio.model, nodeItem.fieldId);
  }

  function coveredCount(nodeItem) {
    const field = currentField(nodeItem);
    if (!field) return 0;
    const covered = new Set();
    nodeItem.branches.forEach((branch) =>
      branch.values.forEach((value) => {
        if (field.values.includes(value)) covered.add(value);
      })
    );
    return covered.size;
  }

  function optionLabel(item) {
    return item.type === 'leaf' ? `结果 · ${item.name}` : `条件 · ${item.name}`;
  }
</script>

<section class="panel block inspector">
  {#if !node}
    <div class="empty-inspect">
      <span>◇</span>
      <p>在拓扑图或字段库中选择一个对象开始编辑。</p>
    </div>
  {:else if node.type === 'condition'}
    <div class="head">
      <div>
        <div class="en">INSPECTOR</div>
        <h3>节点设置</h3>
      </div>
      <span class="badge badge-purple">条件节点</span>
    </div>

    <label class="field-block">
      <span>节点名称</span>
      <input value={node.name} oninput={(event) => studio.updateNode(node.id, { name: event.currentTarget.value })} />
    </label>

    <label class="field-block">
      <span>判断字段</span>
      <select
        value={node.fieldId ?? ''}
        onchange={(event) => studio.updateNode(node.id, { fieldId: event.currentTarget.value })}
      >
        {#each fieldOptions as field (field.id)}
          <option value={field.id}>{field.name}</option>
        {/each}
      </select>
    </label>

    {@const field = currentField(node)}
    <div class="coverage" class:ok={node.defaultChildId || coveredCount(node) === field?.values.length}>
      <span>
        <i class="dot"></i>
        取值覆盖 {coveredCount(node)}/{field?.values.length ?? 0}
      </span>
      <span class="muted">{node.defaultChildId ? '默认兜底已启用' : '未启用默认分支'}</span>
    </div>

    <div class="branch-head">
      <div>
        <strong>分支优先级</strong>
        <small>从上到下匹配 · P1 优先</small>
      </div>
      <button class="add" onclick={() => studio.addBranch(node.id)}>＋ 分支</button>
    </div>

    <div class="branch-list">
      {#each node.branches as branch, index (branch.id)}
        {@const flags = branchFlags(studio.validation, node.id, branch.id)}
        <div class="branch-card" class:dup={flags.duplicate} class:dead={flags.unreachable}>
          <div class="branch-top">
            <span class="p-badge">P{index + 1}</span>
            <input
              class="branch-name"
              value={branch.label}
              oninput={(event) =>
                studio.updateBranch(node.id, branch.id, { label: event.currentTarget.value })}
            />
            <button
              class="icon-btn tiny"
              disabled={index === 0}
              title="上移（提高优先级）"
              onclick={() => studio.moveBranch(node.id, branch.id, 'up')}
            >
              ⌃
            </button>
            <button
              class="icon-btn tiny"
              disabled={index === node.branches.length - 1}
              title="下移（降低优先级）"
              onclick={() => studio.moveBranch(node.id, branch.id, 'down')}
            >
              ⌄
            </button>
            <button
              class="icon-btn tiny danger"
              title="删除分支"
              onclick={() => studio.removeBranch(node.id, branch.id)}
            >
              🗑
            </button>
          </div>
          <div class="branch-mid">
            <label class="grow">
              <small>匹配取值</small>
              <select
                multiple
                size="3"
                onchange={(event) =>
                  studio.updateBranch(node.id, branch.id, {
                    values: [...event.currentTarget.selectedOptions].map((option) => option.value)
                  })}
              >
                {#each field?.values ?? [] as value (value)}
                  <option value={value} selected={branch.values.includes(value)}>{value}</option>
                {/each}
              </select>
            </label>
            <label class="grow">
              <small>流向</small>
              <select
                value={branch.childId ?? ''}
                onchange={(event) =>
                  studio.updateBranch(node.id, branch.id, {
                    childId: event.currentTarget.value || null
                  })}
              >
                <option value="">（未设置）</option>
                {#each childOptions as item (item.id)}
                  <option value={item.id}>{optionLabel(item)}</option>
                {/each}
              </select>
            </label>
          </div>
          <div class="branch-values">当前取值：{branch.values.join('、') || '—'}</div>
          {#if flags.duplicate}
            <div class="warn">⚠ 优先级与同组其他分支重复</div>
          {/if}
          {#if flags.unreachable}
            <div class="warn dead-warn">⚠ 该分支取值全部被上方分支覆盖，不可达</div>
          {/if}
        </div>
      {/each}
    </div>

    <div class="default-block">
      <div class="default-title">
        <strong>默认分支</strong>
        <small>未命中任何优先级时生效</small>
      </div>
      <div class="default-row">
        <span class="default-icon">✦</span>
        <select
          value={node.defaultChildId ?? ''}
          onchange={(event) => studio.setDefaultChild(node.id, event.currentTarget.value)}
        >
          <option value="">（不启用默认分支）</option>
          {#each childOptions as item (item.id)}
            <option value={item.id}>{optionLabel(item)}</option>
          {/each}
        </select>
      </div>
    </div>

    <button class="delete-node" onclick={() => studio.deleteNode(node.id)}>删除该节点及独占下游</button>
  {:else}
    <div class="head">
      <div>
        <div class="en">INSPECTOR</div>
        <h3>节点设置</h3>
      </div>
      <span class="badge badge-green">叶子结果</span>
    </div>

    <label class="field-block">
      <span>结果名称</span>
      <input value={node.name} oninput={(event) => studio.updateLeaf(node.id, { name: event.currentTarget.value })} />
    </label>
    <label class="field-block">
      <span>动作说明</span>
      <textarea
        rows="3"
        value={node.description}
        oninput={(event) => studio.updateLeaf(node.id, { description: event.currentTarget.value })}
      ></textarea>
    </label>
    <label class="field-block">
      <span>标签（逗号分隔）</span>
      <input
        value={node.tags.join('，')}
        onchange={(event) =>
          studio.updateLeaf(node.id, {
            tags: event.currentTarget.value
              .split(/[,，、\s]+/)
              .map((item) => item.trim())
              .filter(Boolean)
          })}
      />
    </label>

    <button class="delete-node" onclick={() => studio.deleteNode(node.id)}>删除该叶子节点</button>
  {/if}
</section>
<style>
  .inspector {
    padding: 16px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  .en {
    font-size: 10px;
    letter-spacing: 2px;
    color: var(--text-faint);
  }
  h3 {
    margin: 4px 0 0;
    font-size: 16px;
  }
  .empty-inspect {
    text-align: center;
    color: var(--text-faint);
    padding: 40px 10px;
  }
  .empty-inspect span {
    font-size: 26px;
  }
  .empty-inspect p {
    font-size: 12px;
    line-height: 1.6;
  }
  .field-block {
    display: block;
    margin-bottom: 12px;
  }
  .field-block > span {
    display: block;
    font-size: 11px;
    color: var(--text-dim);
    margin-bottom: 6px;
  }
  textarea {
    resize: vertical;
  }
  .coverage {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid rgba(239, 107, 107, 0.4);
    background: rgba(239, 107, 107, 0.07);
    font-size: 12px;
    margin-bottom: 16px;
  }
  .coverage.ok {
    border-color: rgba(70, 201, 143, 0.35);
    background: rgba(70, 201, 143, 0.07);
  }
  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--red);
    margin-right: 6px;
  }
  .coverage.ok .dot {
    background: var(--green);
  }
  .muted {
    color: var(--text-faint);
    font-size: 11px;
  }
  .branch-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .branch-head strong {
    display: block;
    font-size: 13px;
  }
  .branch-head small {
    color: var(--text-faint);
    font-size: 10px;
  }
  .add {
    padding: 7px 12px;
    border-radius: 8px;
    border: 1px solid rgba(240, 180, 90, 0.5);
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 11px;
    font-weight: 600;
  }
  .branch-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .branch-card {
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 10px;
    background: var(--bg-card);
  }
  .branch-card.dup {
    border-color: rgba(239, 107, 107, 0.5);
  }
  .branch-card.dead {
    opacity: 0.85;
  }
  .branch-top {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .p-badge {
    flex-shrink: 0;
    width: 38px;
    text-align: center;
    padding: 6px 0;
    border-radius: 8px;
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 700;
    font-size: 12px;
  }
  .branch-name {
    flex: 1;
    min-width: 0;
    padding: 7px 9px;
  }
  .icon-btn.tiny {
    width: 28px;
    height: 28px;
    font-size: 12px;
  }
  .icon-btn.danger:hover {
    border-color: rgba(239, 107, 107, 0.5);
    color: var(--red);
  }
  .branch-mid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 8px;
  }
  .grow small {
    display: block;
    font-size: 10px;
    color: var(--text-faint);
    margin-bottom: 4px;
  }
  select[multiple] {
    padding: 4px;
    min-height: 68px;
  }
  .branch-values {
    margin-top: 8px;
    font-size: 10px;
    color: var(--text-faint);
  }
  .warn {
    margin-top: 8px;
    font-size: 10px;
    color: var(--red);
  }
  .dead-warn {
    color: var(--orange);
  }
  .default-block {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px dashed var(--border-strong);
  }
  .default-title {
    margin-bottom: 8px;
  }
  .default-title strong {
    font-size: 13px;
  }
  .default-title small {
    display: block;
    color: var(--text-faint);
    font-size: 10px;
    margin-top: 2px;
  }
  .default-row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .default-icon {
    width: 34px;
    height: 34px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    border-radius: 9px;
    border: 1px dashed var(--border-strong);
    color: var(--text-faint);
  }
  .delete-node {
    margin-top: 16px;
    width: 100%;
    padding: 9px;
    border-radius: 10px;
    border: 1px solid rgba(239, 107, 107, 0.35);
    color: var(--red);
    background: rgba(239, 107, 107, 0.07);
    font-size: 12px;
  }
  .delete-node:hover {
    background: rgba(239, 107, 107, 0.15);
  }
</style>

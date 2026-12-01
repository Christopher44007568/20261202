<script lang="ts">
  import { OPERATOR_LABELS, describeCondition } from '../lib/conditions';
  import { OUTCOME_LABELS } from '../lib/graph';
  import { FIELDS } from '../lib/samples';
  import { uid } from '../lib/conditions';
  import type { Condition, Graph, GraphNode, Operator, OutcomeKind } from '../lib/types';

  let {
    node,
    graph,
    onreorder,
    onaddbranch,
    onsetroot,
    onrequestdelete
  }: {
    node: GraphNode;
    graph: Graph;
    onreorder: (nodeId: string, from: number, to: number) => void;
    onaddbranch: (nodeId: string) => void;
    onsetroot: (nodeId: string) => void;
    onrequestdelete: (nodeId: string) => void;
  } = $props();

  const operators = Object.entries(OPERATOR_LABELS) as [Operator, string][];
  const targetNodes = $derived(graph.nodes.filter((item) => item.id !== node.id));

  function addCondition(branchIndex: number): void {
    if (node.type !== 'condition') return;
    node.branches[branchIndex].conditions.push({
      id: uid('c'),
      field: FIELDS[0].name,
      operator: 'eq',
      value: ''
    });
  }

  function removeCondition(branchIndex: number, conditionId: string): void {
    if (node.type !== 'condition') return;
    const conditions = node.branches[branchIndex].conditions;
    node.branches[branchIndex].conditions = conditions.filter((item) => item.id !== conditionId);
  }

  function onValueInput(condition: Condition, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const field = FIELDS.find((item) => item.name === condition.field);
    if (field?.kind === 'number') {
      condition.value = raw === '' ? '' : Number(raw);
    } else if (field?.kind === 'boolean') {
      condition.value = raw;
    } else {
      condition.value = raw;
    }
  }

  function valueString(condition: Condition): string {
    return Array.isArray(condition.value) ? condition.value.join(',') : String(condition.value);
  }
</script>

<section class="inspector">
  <div class="header">
    <h3>节点配置</h3>
    <button class="danger small" onclick={() => onrequestdelete(node.id)}>删除节点</button>
  </div>
  {#if graph.rootId === node.id}
    <p class="root-tag">当前为入口节点（双击画布节点也可切换入口）</p>
  {:else}
    <button class="ghost small" onclick={() => onsetroot(node.id)}>设为入口节点</button>
  {/if}

  <label class="field">
    <span>节点名称</span>
    <input bind:value={node.title} />
  </label>

  {#if node.type === 'condition'}
    <div class="branches">
      <div class="section-title">
        <span>分支（自上而下优先匹配）</span>
        <button class="small" onclick={() => onaddbranch(node.id)}>+ 分支</button>
      </div>
      {#each node.branches as branch, index (branch.id)}
        <div class="branch">
          <div class="branch-head">
            <span class="order">{index + 1}</span>
            <input class="branch-name" bind:value={branch.label} />
            <span class="arrow-btns">
              <button
                class="icon"
                disabled={index === 0}
                title="上移"
                onclick={() => onreorder(node.id, index, index - 1)}
              >↑</button>
              <button
                class="icon"
                disabled={index === node.branches.length - 1}
                title="下移"
                onclick={() => onreorder(node.id, index, index + 1)}
              >↓</button>
            </span>
          </div>

          {#each branch.conditions as condition, condIndex (condition.id)}
            <div class="condition">
              <select bind:value={condition.field}>
                {#each FIELDS as field (field.name)}
                  <option value={field.name}>{field.label}</option>
                {/each}
              </select>
              <select bind:value={condition.operator}>
                {#each operators as [value, label] (value)}
                  <option {value}>{label}</option>
                {/each}
              </select>
              <input
                value={valueString(condition)}
                oninput={(event) => onValueInput(condition, event)}
                placeholder={condition.operator === 'in' || condition.operator === 'not_in' ? '逗号分隔' : '比较值'}
              />
              <button
                class="icon danger-text"
                disabled={branch.conditions.length === 1}
                title="删除条件"
                onclick={() => removeCondition(index, condition.id)}
              >✕</button>
            </div>
            {#if condIndex < branch.conditions.length - 1}
              <p class="and">且 (AND)</p>
            {/if}
          {/each}
          <button class="ghost small" onclick={() => addCondition(index)}>+ 条件</button>

          <label class="field tight">
            <span>命中后跳转</span>
            <select bind:value={branch.target}>
              <option value={null}>未连接</option>
              {#each targetNodes as target (target.id)}
                <option value={target.id}>{target.title}</option>
              {/each}
            </select>
          </label>
          <p class="expr">{branch.conditions.map(describeCondition).join(' 且 ') || '（无条件：不会命中）'}</p>
        </div>
      {/each}

      <label class="field tight">
        <span>默认路径（全部未命中时）</span>
        <select bind:value={node.fallback}>
          <option value={null}>未连接</option>
          {#each targetNodes as target (target.id)}
            <option value={target.id}>{target.title}</option>
          {/each}
        </select>
      </label>
    </div>
  {:else if node.type === 'role'}
    <label class="field">
      <span>审批角色 / 岗位</span>
      <input bind:value={node.approver} placeholder="例如：财务总监" />
    </label>
    {#if node.approver.trim() === ''}
      <p class="warn-text">尚未分配审批角色，追踪时会标注「未分配」。</p>
    {/if}
    <label class="field">
      <span>审批完成后跳转</span>
      <select bind:value={node.next}>
        <option value={null}>未连接</option>
        {#each targetNodes as target (target.id)}
          <option value={target.id}>{target.title}</option>
        {/each}
      </select>
    </label>
  {:else}
    <label class="field">
      <span>结果类型</span>
      <select bind:value={node.kind}>
        {#each Object.entries(OUTCOME_LABELS) as [value, label] (value)}
          <option value={value as OutcomeKind}>{label}</option>
        {/each}
      </select>
    </label>
    <label class="field">
      <span>备注</span>
      <textarea bind:value={node.note} rows="3"></textarea>
    </label>
  {/if}
</section>

<style>
  .inspector {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h3 {
    margin: 0;
    font-size: 15px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: #55607a;
  }
  .field.tight {
    margin-top: 8px;
  }
  .field input,
  .field select,
  .field textarea {
    padding: 6px 8px;
    border: 1px solid #cfd6e0;
    border-radius: 6px;
    font-size: 13px;
  }
  .section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 700;
    color: #38425a;
    margin-top: 6px;
  }
  .branch {
    border: 1px solid #e1e5ec;
    border-radius: 8px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: #fcfdff;
  }
  .branch-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .order {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #3b6fe0;
    color: #fff;
    font-size: 11px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .branch-name {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid #cfd6e0;
    border-radius: 6px;
    font-size: 12px;
  }
  .condition {
    display: grid;
    grid-template-columns: 1fr 1fr 1.2fr auto;
    gap: 4px;
  }
  .condition select,
  .condition input {
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid #cfd6e0;
    border-radius: 6px;
    font-size: 12px;
  }
  .and {
    margin: 0;
    font-size: 11px;
    color: #8a94a6;
    text-align: center;
  }
  .expr {
    margin: 0;
    font-size: 11px;
    color: #6b7488;
    background: #f2f4f8;
    border-radius: 6px;
    padding: 4px 6px;
    word-break: break-all;
  }
  .root-tag {
    margin: 0;
    font-size: 12px;
    color: #e0455a;
    font-weight: 600;
  }
  .warn-text {
    margin: 0;
    font-size: 12px;
    color: #d98a1f;
  }
  button {
    cursor: pointer;
  }
  button.small {
    padding: 4px 10px;
    font-size: 12px;
    border-radius: 6px;
    border: 1px solid #3b6fe0;
    background: #3b6fe0;
    color: #fff;
  }
  button.ghost {
    background: #fff;
    color: #3b6fe0;
  }
  button.danger {
    background: #e0455a;
    border-color: #e0455a;
    color: #fff;
  }
  button.icon {
    width: 24px;
    height: 24px;
    padding: 0;
    border-radius: 6px;
    border: 1px solid #cfd6e0;
    background: #fff;
    font-size: 12px;
  }
  button.icon:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .danger-text {
    color: #e0455a;
  }
</style>

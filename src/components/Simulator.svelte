<script>
  import { studio } from '../lib/studio.svelte.js';

  const trace = $derived(studio.trace);
  const pairs = $derived(chunk(studio.model.fields, 2));

  function chunk(array, size) {
    const result = [];
    for (let index = 0; index < array.length; index += size) {
      result.push(array.slice(index, index + size));
    }
    return result;
  }
</script>

<section class="panel block">
  <div class="head">
    <div>
      <div class="en">LOCAL SIMULATOR</div>
      <h3>样例运行</h3>
    </div>
    <button class="mini" onclick={() => studio.cycleSample()}>
      <span>⇄</span> 切换样例
    </button>
  </div>

  <div class="form">
    {#each pairs as row}
      <div class="form-row">
        {#each row as field (field.id)}
          <label class="field">
            <span class="label">
              <i class="dot" style={`background:${fieldColor(field.id)}`}></i>
              {field.name}
            </span>
            <select
              value={studio.sampleInput[field.id] ?? ''}
              onchange={(event) => studio.setSampleValue(field.id, event.currentTarget.value)}
            >
              {#each field.values as value (value)}
                <option value={value}>{value}</option>
              {/each}
            </select>
          </label>
        {/each}
      </div>
    {/each}
    {#if studio.model.fields.length === 0}
      <p class="no-field">字段库为空，请先在左侧添加字段与取值。</p>
    {/if}
  </div>

  <div class="trace-head">
    <span>路径追踪</span>
    {#if trace.ok}
      <span class="route ok">ROUTE FOUND</span>
    {:else}
      <span class="route fail">NO ROUTE</span>
    {/if}
  </div>

  <ol class="steps">
    {#each trace.steps as step, index (step.nodeId + index)}
      <li class="step">
        <span class="num">{index + 1}</span>
        <div class="step-body">
          <strong>{step.nodeName}</strong>
          <p>
            {step.fieldName} = {step.value}
          </p>
        </div>
        <div class="step-side">
          {#if step.matchType === 'default'}
            <span class="tag-default">默认</span>
          {:else if step.matchType === 'dead-end'}
            <span class="tag-fail">断流</span>
          {:else}
            <span class="tag-p">P{step.priority}</span>
            <span class="step-branch">{step.branchLabel}</span>
          {/if}
        </div>
      </li>
    {/each}
    {#if trace.steps.length === 0}
      <li class="empty-trace">暂无可追踪的路径，请先搭建条件节点。</li>
    {/if}
  </ol>

  {#if trace.leaf}
    <div class="result-card">
      <span class="play">▶</span>
      <div>
        <small>最终结果</small>
        <strong>{trace.leaf.name}</strong>
        <p>{trace.leaf.description}</p>
      </div>
    </div>
  {:else}
    <div class="result-card fail-card">
      <span class="play">✕</span>
      <div>
        <small>路径中断</small>
        <strong>{reasonText(trace.reason)}</strong>
        <p>请在配置诊断中修复对应问题后重新运行。</p>
      </div>
    </div>
  {/if}

  <p class="foot-note">修改输入或调整分支优先级顺序后，路径会即时重算。</p>
</section>

<script module>
  const palette = ['#9d7bd8', '#4ab8d5', '#e8a24a', '#e0679f', '#46c98f'];
  export function fieldColor(id) {
    let hash = 0;
    for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997;
    return palette[hash % palette.length];
  }

  export function reasonText(reason) {
    const map = {
      'no-route': '没有分支覆盖该取值，且未配置默认分支',
      'missing-target': '命中分支的流向为空',
      'missing-node': '指向的节点已被删除',
      cycle: '检测到循环引用',
      'no-root': '尚未设置根节点'
    };
    return map[reason] ?? '无法完成路径追踪';
  }
</script>
<style>
  .block {
    padding: 16px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 12px;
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
  .mini {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    background: var(--bg-card);
    color: var(--cyan);
    font-size: 11px;
  }
  .mini:hover {
    border-color: var(--cyan);
  }
  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 10px;
  }
  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--text-dim);
    margin-bottom: 5px;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }
  select {
    font-size: 12px;
  }
  .no-field {
    color: var(--text-faint);
    font-size: 11px;
  }
  .trace-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 14px 0 8px;
    font-size: 12px;
    color: var(--text-dim);
  }
  .route {
    font-size: 10px;
    letter-spacing: 1px;
    font-weight: 700;
  }
  .route.ok {
    color: var(--green);
  }
  .route.fail {
    color: var(--red);
  }
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .step {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 10px;
    border-radius: 10px;
    background: var(--bg-card);
    border: 1px solid var(--border);
  }
  .num {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    border-radius: 50%;
    border: 1px solid var(--border-strong);
    display: grid;
    place-items: center;
    font-size: 11px;
    color: var(--text-dim);
  }
  .step-body {
    flex: 1;
    min-width: 0;
  }
  .step-body strong {
    font-size: 12px;
  }
  .step-body p {
    margin: 3px 0 0;
    font-size: 11px;
    color: var(--text-faint);
  }
  .step-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }
  .tag-p {
    font-size: 10px;
    font-weight: 700;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 2px 6px;
    border-radius: 6px;
  }
  .tag-default {
    font-size: 10px;
    color: var(--text-dim);
    border: 1px dashed var(--border-strong);
    padding: 2px 6px;
    border-radius: 6px;
  }
  .tag-fail {
    font-size: 10px;
    color: var(--red);
    background: rgba(239, 107, 107, 0.14);
    padding: 2px 6px;
    border-radius: 6px;
  }
  .step-branch {
    font-size: 10px;
    color: var(--text-faint);
  }
  .empty-trace {
    list-style: none;
    color: var(--text-faint);
    font-size: 11px;
    padding: 8px 0;
  }
  .result-card {
    margin-top: 12px;
    display: flex;
    gap: 10px;
    padding: 12px;
    border-radius: 12px;
    border: 1px solid rgba(70, 201, 143, 0.4);
    background: rgba(70, 201, 143, 0.08);
  }
  .result-card.fail-card {
    border-color: rgba(239, 107, 107, 0.4);
    background: rgba(239, 107, 107, 0.08);
  }
  .play {
    color: var(--green);
  }
  .fail-card .play {
    color: var(--red);
  }
  .result-card small {
    color: var(--text-faint);
    font-size: 10px;
  }
  .result-card strong {
    display: block;
    margin: 3px 0;
    font-size: 14px;
  }
  .result-card p {
    margin: 0;
    font-size: 11px;
    color: var(--text-dim);
    line-height: 1.5;
  }
  .foot-note {
    margin: 12px 0 0;
    font-size: 10px;
    color: var(--text-faint);
    line-height: 1.6;
  }
</style>

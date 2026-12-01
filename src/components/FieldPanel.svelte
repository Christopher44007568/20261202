<script>
  import { studio } from '../lib/studio.svelte.js';
  import { canDeleteField } from '../lib/validation.js';

  const icons = ['🛡', '📍', '▤', '🖥', '◆'];
  const tints = ['#9d7bd8', '#4ab8d5', '#e8a24a', '#e0679f', '#46c98f'];

  const conditionCount = $derived(
    Object.values(studio.model.nodes).filter((node) => node.type === 'condition').length
  );
  const leafCount = $derived(
    Object.values(studio.model.nodes).filter((node) => node.type === 'leaf').length
  );

  function tint(index) {
    return tints[index % tints.length];
  }

  function valuesText(field) {
    return field.values.join('，');
  }

  function countRefs(id) {
    return Object.values(studio.model.nodes).filter(
      (node) => node.type === 'condition' && node.fieldId === id
    ).length;
  }

  function commitValues(field, event) {
    const values = event.currentTarget.value
      .split(/[,，、\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    studio.setFieldValues(field.id, [...new Set(values)]);
  }

  function tryDelete(field) {
    const decision = canDeleteField(studio.model, field.id);
    if (!decision.ok) {
      studio.toast(decision.reason, 'error');
    } else {
      studio.deleteField(field.id);
    }
  }
</script>

<aside class="left">
  <section class="panel block">
    <div class="head">
      <span class="count">{studio.model.fields.length}</span>
      <div>
        <div class="en">INPUT SCHEMA</div>
        <h2>字段库</h2>
        <p class="hint">条件节点从此处读取用户取值。</p>
      </div>
    </div>

    <div class="field-list">
      {#each studio.model.fields as field, index (field.id)}
        <div
          class="field-card"
          class:selected={studio.selectedId === field.id}
          onclick={() => studio.select(field.id)}
          onkeydown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') studio.select(field.id);
          }}
          role="button"
          tabindex="0"
        >
          <div class="field-top">
            <span class="field-icon" style={`--tint:${tint(index)}`}>{icons[index % icons.length]}</span>
            <div class="field-meta">
              <input
                class="field-name"
                value={field.name}
                oninput={(event) => studio.renameField(field.id, event.currentTarget.value)}
                onclick={(event) => event.stopPropagation()}
              />
              <div class="field-sub">
                {field.values.length} 个取值 ·
                {#if countRefs(field.id) > 0}
                  <span class="ref">{countRefs(field.id)} 处引用</span>
                {:else}
                  <span class="unused">未引用</span>
                {/if}
              </div>
            </div>
            <button
              class="del"
              class:locked={countRefs(field.id) > 0}
              title={countRefs(field.id) > 0 ? '字段仍被条件节点引用，禁止删除' : '删除字段'}
              onclick={(event) => {
                event.stopPropagation();
                tryDelete(field);
              }}
            >
              {countRefs(field.id) > 0 ? '🔒' : '✕'}
            </button>
          </div>
          <input
            class="values-input"
            value={valuesText(field)}
            placeholder="用逗号分隔取值"
            onchange={(event) => commitValues(field, event)}
            onclick={(event) => event.stopPropagation()}
          />
        </div>
      {/each}
    </div>

    <button class="add-field" onclick={() => studio.addField()}>
      <span>＋</span> 添加字段
    </button>
  </section>

  <section class="panel block nodes">
    <div class="head slim">
      <h3>结构节点</h3>
      <span class="muted">{conditionCount} 条件 · {leafCount} 结果</span>
    </div>
    <button class="node-add" onclick={() => studio.addCondition()}>
      <span class="node-icon purple">◇</span>
      <span class="node-text">
        <strong>条件节点</strong>
        <small>按字段取值分流</small>
      </span>
      <span class="plus">＋</span>
    </button>
    <button class="node-add" onclick={() => studio.addLeaf()}>
      <span class="node-icon green">▷</span>
      <span class="node-text">
        <strong>叶子结果</strong>
        <small>路径终点的动作</small>
      </span>
      <span class="plus">＋</span>
    </button>
  </section>

  <div class="local-note">
    <span class="lock">◉</span>
    <div>
      <strong>本地计算</strong>
      <p>样例输入、路径结果与诊断不会上传。</p>
    </div>
  </div>
</aside>
<style>
  .left {
    width: 286px;
    flex-shrink: 0;
    padding: 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    overflow-y: auto;
    border-right: 1px solid var(--border);
    background: rgba(12, 17, 31, 0.6);
  }
  .block {
    padding: 16px;
  }
  .head {
    margin-bottom: 14px;
    overflow: hidden;
  }
  .head.slim {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .en {
    font-size: 10px;
    letter-spacing: 2px;
    color: var(--text-faint);
  }
  h2,
  h3 {
    margin: 4px 0;
    font-size: 18px;
  }
  h3 {
    font-size: 14px;
  }
  .hint {
    margin: 2px 0 0;
    color: var(--text-faint);
    font-size: 11px;
  }
  .muted {
    color: var(--text-faint);
    font-size: 11px;
  }
  .count {
    float: right;
    min-width: 24px;
    height: 24px;
    border-radius: 8px;
    display: grid;
    place-items: center;
    background: var(--bg-card);
    border: 1px solid var(--border);
    color: var(--text-dim);
    font-size: 12px;
  }
  .field-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .field-card {
    border: 1px solid var(--border);
    background: var(--bg-card);
    border-radius: 12px;
    padding: 12px;
    transition: border-color 0.15s ease;
  }
  .field-card:hover,
  .field-card.selected {
    border-color: rgba(157, 123, 216, 0.55);
  }
  .field-top {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .field-icon {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--tint) 18%, transparent);
    border: 1px solid color-mix(in srgb, var(--tint) 40%, transparent);
  }
  .field-meta {
    flex: 1;
    min-width: 0;
  }
  .field-name {
    padding: 2px 4px;
    border: 1px solid transparent;
    background: transparent;
    font-weight: 600;
  }
  .field-name:focus {
    background: var(--bg-input);
    border-color: var(--border-strong);
  }
  .field-sub {
    font-size: 11px;
    color: var(--text-faint);
    padding: 2px 4px 0;
  }
  .ref {
    color: var(--purple);
  }
  .unused {
    color: var(--text-faint);
  }
  .del {
    color: var(--text-faint);
    font-size: 12px;
    padding: 4px;
  }
  .del.locked {
    cursor: not-allowed;
  }
  .values-input {
    margin-top: 8px;
    font-size: 11px;
    padding: 6px 8px;
    color: var(--text-dim);
  }
  .add-field {
    margin-top: 12px;
    width: 100%;
    padding: 10px;
    border-radius: 10px;
    border: 1px dashed var(--border-strong);
    color: var(--text-dim);
    font-size: 12px;
  }
  .add-field:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .nodes {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .node-add {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg-card);
    text-align: left;
  }
  .node-add:hover {
    border-color: var(--border-strong);
  }
  .node-icon {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    display: grid;
    place-items: center;
  }
  .node-icon.purple {
    background: rgba(157, 123, 216, 0.16);
    color: var(--purple);
  }
  .node-icon.green {
    background: rgba(70, 201, 143, 0.16);
    color: var(--green);
  }
  .node-text {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .node-text strong {
    font-size: 12px;
  }
  .node-text small {
    color: var(--text-faint);
    font-size: 10px;
    margin-top: 2px;
  }
  .plus {
    color: var(--text-faint);
  }
  .local-note {
    margin-top: auto;
    display: flex;
    gap: 10px;
    padding: 12px 6px 4px;
    color: var(--text-faint);
  }
  .local-note .lock {
    color: var(--green);
  }
  .local-note strong {
    color: var(--text-dim);
    font-size: 11px;
  }
  .local-note p {
    margin: 3px 0 0;
    font-size: 10px;
    line-height: 1.5;
  }
</style>

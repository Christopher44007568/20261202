<script lang="ts">
  import { store } from '../store';
  import { STATUS_LABELS, type ChecklistItem, type EvidenceRecord } from '../types';
  import ReopenDialog from './ReopenDialog.svelte';

  export let record: EvidenceRecord;

  let viewVersion: number = record.activeVersion;
  let observation = '';
  let checklist: ChecklistItem[] = [];
  let showReopen = false;
  let notice = '';
  let lastId = '';
  let lastActive = -1;

  $: if (record.id !== lastId || record.activeVersion !== lastActive) {
    lastId = record.id;
    lastActive = record.activeVersion;
    viewVersion = record.activeVersion;
    notice = '';
  }

  $: version =
    record.versions.find((v) => v.versionNo === viewVersion) ??
    record.versions.find((v) => v.versionNo === record.activeVersion)!;
  $: editable = version.status === 'draft';
  $: isActive = version.versionNo === record.activeVersion;
  $: loadFrom(version);

  function loadFrom(v: typeof version) {
    observation = v.observation;
    checklist = v.checklist.map((c) => ({ ...c }));
  }

  function selectVersion(no: number) {
    viewVersion = no;
    const v = record.versions.find((x) => x.versionNo === no);
    if (v) loadFrom(v);
    notice = '';
  }

  function uid(): string {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function addItem() {
    checklist = [...checklist, { id: uid(), label: '', checked: false, note: '' }];
  }

  function removeItem(id: string) {
    checklist = checklist.filter((c) => c.id !== id);
  }

  function save() {
    const cleaned = checklist
      .filter((c) => c.label.trim() !== '')
      .map((c) => ({ ...c, label: c.label.trim() }));
    if (store.saveDraft(record.id, observation, cleaned)) {
      notice = '草稿已保存到本地。';
    }
  }

  function confirm() {
    save();
    if (store.confirm(record.id)) {
      notice = '已确认，本版本在本地锁定。';
    }
  }

  function removeRecord() {
    if (window.confirm(`确定删除记录「${record.evidenceNo}」？删除操作会写入操作记录。`)) {
      store.deleteRecord(record.id);
    }
  }
</script>

<section class="panel detail-panel">
  <header class="detail-head">
    <div>
      <h2>{record.evidenceNo}</h2>
      <p class="created">记录创建于 {record.createdAt}（本地时间）</p>
    </div>
    <button class="danger-link" on:click={removeRecord}>删除记录</button>
  </header>

  <nav class="versions">
    {#each record.versions as v (v.versionNo)}
      <button
        class="vtab"
        class:active={v.versionNo === viewVersion}
        on:click={() => selectVersion(v.versionNo)}
      >
        第 {v.versionNo} 版
        <span class="vstatus status-{v.status}">{STATUS_LABELS[v.status]}</span>
      </button>
    {/each}
  </nav>

  <div class="version-meta">
    <span>版本创建：{version.createdAt}</span>
    {#if version.confirmedAt}
      <span>确认锁定：{version.confirmedAt}</span>
    {/if}
    {#if version.reopenedAt}
      <span>被撤销重开：{version.reopenedAt}</span>
    {/if}
    {#if !isActive}
      <span class="readonly-hint">历史版本，只读</span>
    {/if}
  </div>

  <label class="field">
    <span>观察结论</span>
    <textarea
      rows="5"
      bind:value={observation}
      readonly={!editable}
      placeholder="记录现场观察结论……"
    ></textarea>
  </label>

  <div class="field">
    <div class="checklist-head">
      <span>核对项</span>
      {#if editable}
        <button class="small" on:click={addItem}>+ 添加核对项</button>
      {/if}
    </div>
    {#if checklist.length === 0}
      <p class="empty">暂无核对项。</p>
    {:else}
      <ul class="checklist">
        {#each checklist as item (item.id)}
          <li>
            <input type="checkbox" bind:checked={item.checked} disabled={!editable} />
            <input
              class="label"
              bind:value={item.label}
              readonly={!editable}
              placeholder="核对项内容"
            />
            <input
              class="note"
              bind:value={item.note}
              readonly={!editable}
              placeholder="备注"
            />
            {#if editable}
              <button class="small danger-link" on:click={() => removeItem(item.id)}>
                移除
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <footer class="actions">
    {#if editable}
      <button on:click={save}>保存草稿</button>
      <button class="primary" on:click={confirm}>确认并锁定</button>
    {:else if isActive && version.status === 'confirmed'}
      <span class="locked-hint">本版本已锁定，不可直接修改。</span>
      <button class="warn" on:click={() => (showReopen = true)}>撤销锁定并重开新版本</button>
    {:else}
      <span class="locked-hint">历史版本仅供查看。</span>
    {/if}
    {#if notice}
      <span class="notice">{notice}</span>
    {/if}
  </footer>

  {#if showReopen}
    <ReopenDialog
      {record}
      on:close={() => (showReopen = false)}
      on:done={() => {
        showReopen = false;
        notice = '已撤销旧版锁定，并创建新版本草稿。';
      }}
    />
  {/if}
</section>

<style>
  .detail-panel {
    flex: 1;
    min-width: 0;
    overflow-y: auto;
  }
  .detail-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }
  .detail-head h2 {
    margin: 0;
  }
  .created {
    margin: 4px 0 0;
    font-size: 12px;
    color: #8a97a5;
  }
  .versions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 14px 0 8px;
  }
  .vtab {
    border: 1px solid #cdd6e0;
    background: #fff;
    border-radius: 6px;
    padding: 5px 10px;
    cursor: pointer;
    font-size: 13px;
  }
  .vtab.active {
    border-color: #2456a6;
    background: #e3edfb;
  }
  .vstatus {
    margin-left: 6px;
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 8px;
    background: #eef2f6;
  }
  .status-confirmed {
    background: #dcf2e3;
    color: #1c6b34;
  }
  .status-superseded {
    background: #fde8e8;
    color: #a02c2c;
  }
  .version-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 12px;
    color: #5a6b7d;
    margin-bottom: 12px;
  }
  .readonly-hint {
    color: #a02c2c;
  }
  .field {
    display: block;
    margin-bottom: 14px;
  }
  .field > span,
  .checklist-head > span {
    display: block;
    font-weight: 600;
    font-size: 13px;
    margin-bottom: 6px;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
  }
  .checklist-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .checklist {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .checklist li {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 6px;
  }
  .checklist .label {
    flex: 2;
  }
  .checklist .note {
    flex: 1;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    border-top: 1px solid #e3e8ee;
    padding-top: 12px;
  }
  .locked-hint {
    font-size: 13px;
    color: #5a6b7d;
  }
  .notice {
    font-size: 13px;
    color: #1c6b34;
  }
  .empty {
    color: #8a97a5;
    font-size: 13px;
  }
</style>

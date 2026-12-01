<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import { store } from '../store';
  import type { EvidenceRecord } from '../types';

  export let record: EvidenceRecord;

  const dispatch = createEventDispatcher<{ close: void; done: void }>();

  $: current = record.versions.find((v) => v.versionNo === record.activeVersion);
  $: usedNumbers = record.versions.map((v) => v.versionNo);
  $: suggested = Math.max(...usedNumbers) + 1;

  let input = '';
  let error = '';

  $: chosen = input.trim() === '' ? suggested : Number(input);
  $: valid =
    Number.isInteger(chosen) && chosen >= 1 && !usedNumbers.includes(chosen);

  function submit() {
    if (!valid) {
      error = `版本号须为未被使用的正整数（已使用：${usedNumbers.join('、')}）`;
      return;
    }
    if (store.reopen(record.id, chosen)) {
      dispatch('done');
    } else {
      error = '重开失败：当前版本未处于锁定状态。';
    }
  }
</script>

<svelte:window
  on:keydown={(e) => {
    if (e.key === 'Escape') dispatch('close');
  }}
/>

<div class="overlay">
  <div class="dialog" role="dialog" aria-modal="true" aria-label="撤销锁定并重开新版本">
    <h3>撤销锁定并重开新版本</h3>
    <p class="warn-text">
      当前第 {current?.versionNo} 版已于 {current?.confirmedAt} 确认锁定。
      撤销后旧版本及其确认状态、操作时间将全部保留，本次撤销会写入操作记录。
    </p>
    <label>
      <span>新版本号（建议 {suggested}）</span>
      <input
        type="number"
        min="1"
        step="1"
        bind:value={input}
        placeholder={String(suggested)}
      />
    </label>
    {#if input.trim() !== '' && !valid}
      <p class="error">版本号 {input} 不可用，已使用：{usedNumbers.join('、')}</p>
    {/if}
    {#if error}
      <p class="error">{error}</p>
    {/if}
    <div class="dialog-actions">
      <button on:click={() => dispatch('close')}>取消</button>
      <button class="warn" disabled={!valid} on:click={submit}>
        撤销并创建第 {valid ? chosen : '—'} 版
      </button>
    </div>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(20, 30, 40, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10;
  }
  .dialog {
    background: #fff;
    border-radius: 8px;
    padding: 20px 24px;
    width: 420px;
    max-width: 90vw;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.25);
  }
  .dialog h3 {
    margin-top: 0;
  }
  .warn-text {
    font-size: 13px;
    color: #7a3b3b;
    background: #fdf3f3;
    border: 1px solid #f0d5d5;
    border-radius: 6px;
    padding: 8px 10px;
  }
  label span {
    display: block;
    font-size: 13px;
    font-weight: 600;
    margin-bottom: 4px;
  }
  input {
    width: 100%;
    box-sizing: border-box;
  }
  .error {
    color: #a02c2c;
    font-size: 13px;
  }
  .dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 16px;
  }
</style>

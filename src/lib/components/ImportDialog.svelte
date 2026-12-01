<script>
  import { createEventDispatcher } from 'svelte';
  import Icon from './Icon.svelte';

  export let open = false;
  export let error = '';
  export let loading = false;

  const dispatch = createEventDispatcher();
  let fileInput;
  let dragging = false;
  let fileError = '';

  $: if (!open) fileError = '';

  function chooseFile() {
    fileInput?.click();
  }

  async function acceptFiles(files) {
    const file = files?.[0];
    if (!file) return;
    fileError = '';
    if (file.size > 25 * 1024 * 1024) {
      fileError = '文件超过 25 MB，请先精简书目后再导入。';
      return;
    }
    try {
      const text = await file.text();
      dispatch('file', { name: file.name, text, size: file.size });
    } catch {
      fileError = '无法读取这个文件，请确认文件未损坏。';
    }
  }

  function handleInput(event) {
    acceptFiles(event.currentTarget.files);
    event.currentTarget.value = '';
  }

  function handleDrop(event) {
    event.preventDefault();
    dragging = false;
    acceptFiles(event.dataTransfer.files);
  }

  function close() {
    if (!loading) dispatch('close');
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') close();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

{#if open}
  <div
    class="dialog-backdrop"
    role="presentation"
    on:click={(event) => event.target === event.currentTarget && close()}
  >
    <section
      class="import-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-title"
    >
      <header>
        <div>
          <span class="eyebrow">IMPORT BIBLIOGRAPHY</span>
          <h2 id="import-title">导入本地书目</h2>
        </div>
        <button class="close-button" aria-label="关闭导入窗口" on:click={close}>
          <Icon name="close" size={17} />
        </button>
      </header>

      <div
        class:dragging
        class="drop-zone"
        role="button"
        tabindex="0"
        aria-label="选择或拖入书目文件"
        on:click={chooseFile}
        on:keydown={(event) => (event.key === 'Enter' || event.key === ' ') && chooseFile()}
        on:dragenter|preventDefault={() => (dragging = true)}
        on:dragover|preventDefault={() => (dragging = true)}
        on:dragleave={() => (dragging = false)}
        on:drop={handleDrop}
      >
        <span class="upload-art">
          <span class="file-sheet"><Icon name="file" size={22} /></span>
          <span class="upload-badge"><Icon name="upload" size={13} /></span>
        </span>
        <strong>{dragging ? '松开即可导入' : '拖入书目文件，或点击选择'}</strong>
        <span>文件只会在此浏览器中解析与保存</span>
        <button type="button" tabindex="-1">选择文件</button>
        <input
          bind:this={fileInput}
          type="file"
          accept=".bib,.json,.csv,.tsv,.ris,.txt"
          aria-label="书目文件"
          on:change={handleInput}
        />
      </div>

      {#if error || fileError}
        <div class="import-error" role="alert">
          <Icon name="warning" size={15} />
          <span>{error || fileError}</span>
        </div>
      {/if}

      <div class="supported">
        <span>支持格式</span>
        <div>
          <span class="format bib">BIB</span>
          <span class="format json">JSON</span>
          <span class="format csv">CSV</span>
          <span class="format ris">RIS</span>
        </div>
      </div>

      <button class="demo-link" type="button" on:click={() => dispatch('demo')}>
        <Icon name="sparkle" size={13} />
        没有文件？载入内置示例书目
      </button>

      <div class="import-notes">
        <div>
          <span><Icon name="network" size={14} /></span>
          <p><strong>引用边自动识别</strong><small>读取 references、cites 字段或 JSON edges。</small></p>
        </div>
        <div>
          <span><Icon name="shield" size={14} /></span>
          <p><strong>只在本地处理</strong><small>原始书目、合并记录和分析结果保存在浏览器。</small></p>
        </div>
      </div>

      {#if loading}
        <div class="loading-bar"><span></span></div>
      {/if}
    </section>
  </div>
{/if}

<style>
  .dialog-backdrop {
    position: fixed;
    z-index: 50;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 22px;
    background: rgba(31, 38, 34, 0.42);
    backdrop-filter: blur(5px);
    animation: backdrop-in 160ms ease-out;
  }

  .import-dialog {
    width: min(500px, 100%);
    padding: 20px;
    border: 1px solid #ded7c8;
    border-radius: 16px;
    background: #fcfaf5;
    box-shadow: 0 22px 70px rgba(28, 36, 31, 0.22);
    animation: dialog-in 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    margin-bottom: 16px;
  }

  .eyebrow {
    display: block;
    margin-bottom: 4px;
    color: #9d988d;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 8px;
    font-weight: 650;
    letter-spacing: 0.15em;
  }

  h2 {
    margin: 0;
    color: #28302b;
    font-family: 'Fraunces', Georgia, serif;
    font-size: 24px;
    font-weight: 620;
    letter-spacing: -0.025em;
  }

  .close-button {
    display: grid;
    place-items: center;
    width: 29px;
    height: 29px;
    padding: 0;
    border: 1px solid #ddd7ca;
    border-radius: 8px;
    background: transparent;
    color: #777c74;
    cursor: pointer;
  }

  .close-button:hover {
    background: #f1ece2;
  }

  .drop-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 25px 20px 21px;
    border: 1.5px dashed #cfc8b9;
    border-radius: 12px;
    background:
      radial-gradient(circle at 50% 30%, rgba(230, 190, 102, 0.09), transparent 40%),
      #f8f5ed;
    outline: none;
    text-align: center;
    cursor: pointer;
    transition: border-color 150ms ease, background 150ms ease, transform 150ms ease;
  }

  .drop-zone:hover,
  .drop-zone:focus-visible,
  .drop-zone.dragging {
    border-color: #759183;
    background: #f3f6f0;
  }

  .drop-zone.dragging {
    transform: scale(1.008);
  }

  .upload-art {
    position: relative;
    width: 58px;
    height: 52px;
    margin-bottom: 12px;
  }

  .file-sheet {
    display: grid;
    position: absolute;
    top: 0;
    left: 6px;
    place-items: center;
    width: 45px;
    height: 47px;
    border: 1px solid #d9d0bf;
    border-radius: 9px;
    background: #fffdf7;
    color: #7f887f;
    box-shadow: 0 4px 10px rgba(42, 50, 45, 0.06);
  }

  .upload-badge {
    display: grid;
    position: absolute;
    right: 0;
    bottom: 0;
    place-items: center;
    width: 25px;
    height: 25px;
    border: 2px solid #f8f5ed;
    border-radius: 50%;
    background: #d96f43;
    color: white;
  }

  .drop-zone strong {
    color: #343d37;
    font-size: 12px;
    font-weight: 650;
  }

  .drop-zone > span:nth-of-type(2) {
    margin: 4px 0 12px;
    color: #969188;
    font-size: 9px;
  }

  .drop-zone > button {
    height: 30px;
    padding: 0 15px;
    border: 1px solid #cfc7b7;
    border-radius: 7px;
    background: #fffdf8;
    color: #4b554e;
    font: inherit;
    font-size: 9px;
    font-weight: 600;
    cursor: pointer;
  }

  .drop-zone input {
    display: none;
  }

  .import-error {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    margin-top: 11px;
    padding: 9px;
    border: 1px solid #e9c9b8;
    border-radius: 8px;
    background: #fbefea;
    color: #9b5436;
    font-size: 9px;
    line-height: 1.45;
  }

  .import-error :global(svg) {
    flex: 0 0 auto;
  }

  .supported {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 14px;
    color: #99958a;
    font-size: 8px;
  }

  .supported > div {
    display: flex;
    gap: 5px;
  }

  .demo-link {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 9px auto 0;
    padding: 2px 5px;
    border: 0;
    background: transparent;
    color: #8a765a;
    font: inherit;
    font-size: 8px;
    font-weight: 550;
    cursor: pointer;
  }

  .demo-link:hover {
    color: #a45c34;
  }

  .format {
    padding: 3px 6px;
    border-radius: 4px;
    font-family: 'DM Mono', 'SFMono-Regular', Consolas, monospace;
    font-size: 7px;
    font-weight: 700;
  }

  .format.bib {
    background: #eee4d4;
    color: #947041;
  }

  .format.json {
    background: #e6eee9;
    color: #477063;
  }

  .format.csv {
    background: #e8e9f0;
    color: #5f6a89;
  }

  .format.ris {
    background: #f0e4e6;
    color: #8c5f68;
  }

  .import-notes {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid #eae4d8;
  }

  .import-notes > div {
    display: flex;
    gap: 7px;
  }

  .import-notes > div > span {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 25px;
    height: 25px;
    border-radius: 7px;
    background: #edf1ed;
    color: #567368;
  }

  .import-notes p {
    display: flex;
    margin: 0;
    flex-direction: column;
    gap: 2px;
  }

  .import-notes strong {
    color: #5c625d;
    font-size: 8.5px;
    font-weight: 600;
  }

  .import-notes small {
    color: #9b978e;
    font-size: 7.5px;
    line-height: 1.45;
  }

  .loading-bar {
    height: 2px;
    margin: 14px -20px -20px;
    overflow: hidden;
    border-radius: 0 0 16px 16px;
    background: #e9e2d5;
  }

  .loading-bar span {
    display: block;
    width: 40%;
    height: 100%;
    border-radius: 2px;
    background: #d96f43;
    animation: loading 1.1s ease-in-out infinite;
  }

  @keyframes backdrop-in {
    from {
      opacity: 0;
    }
  }

  @keyframes dialog-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.98);
    }
  }

  @keyframes loading {
    from {
      transform: translateX(-110%);
    }
    to {
      transform: translateX(260%);
    }
  }
</style>

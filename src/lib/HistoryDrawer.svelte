<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import Icon from './Icon.svelte';
  import type { Note, Paragraph, WorkspaceVersion } from './types';

  interface Props {
    open: boolean;
    versions: WorkspaceVersion[];
    paragraphs: Paragraph[];
    notes: Note[];
    onClose: () => void;
    onRestore: (versionId: string) => void;
  }

  let { open, versions, paragraphs, notes, onClose, onRestore }: Props = $props();

  const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });

  function changedCount(version: WorkspaceVersion): number {
    return version.paragraphs.filter((paragraph) => {
      const current = paragraphs.find((item) => item.id === paragraph.id);
      return (
        !current ||
        current.source !== paragraph.source ||
        current.target !== paragraph.target
      );
    }).length;
  }

  function sourceLabel(version: WorkspaceVersion): string {
    if (version.source === 'manual') return '手动快照';
    if (version.source === 'restore') return '自动备份';
    if (version.source === 'import') return '原始导入';
    return '编辑版本';
  }
</script>

{#if open}
  <div
    class="drawer-layer"
    role="presentation"
    transition:fade={{ duration: 140 }}
    onclick={onClose}
  >
    <div
      class="drawer"
      transition:fly={{ x: 32, duration: 220, opacity: 0.4 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-title"
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => event.stopPropagation()}
    >
      <header class="drawer-head">
        <div>
          <div class="eyebrow">
            <Icon name="history" size={13} />
            VERSION LEDGER
          </div>
          <h2 id="history-title">版本记录</h2>
          <p>每次恢复都会先自动备份当前正文。</p>
        </div>
        <button class="close-button" type="button" onclick={onClose} aria-label="关闭">
          <Icon name="x" size={17} />
        </button>
      </header>

      <div class="anchor-notice">
        <span class="notice-icon"><Icon name="lock" size={15} /></span>
        <div>
          <strong>批注不随版本回滚</strong>
          <p>
            当前 {notes.length} 条批注会保留，并按引文重新定位到恢复后的段落。无法匹配的批注会标记为待复核。
          </p>
        </div>
      </div>

      <div class="version-list">
        <div class="current-strip">
          <span class="current-dot"></span>
          <div>
            <strong>当前工作区</strong>
            <span>{paragraphs.length} 段正文 · {notes.length} 条批注</span>
          </div>
        </div>

        {#each versions as version, index (version.id)}
          <article class="version-item">
            <div class="timeline">
              <span class="timeline-dot" class:manual={version.source === 'manual'}></span>
              {#if index < versions.length - 1}<span class="timeline-line"></span>{/if}
            </div>
            <div class="version-body">
              <div class="version-topline">
                <span class="version-tag">{sourceLabel(version)}</span>
                <time>{dateFormatter.format(new Date(version.createdAt))}</time>
              </div>
              <h3>{version.label}</h3>
              <p>{version.description}</p>
              <div class="version-meta">
                <span>{version.paragraphs.length} 段</span>
                {#if changedCount(version) > 0}
                  <span class="diff-count">{changedCount(version)} 段与当前不同</span>
                {:else}
                  <span class="same-count">与当前一致</span>
                {/if}
              </div>
              <button
                class="restore-button"
                type="button"
                onclick={() => onRestore(version.id)}
              >
                <Icon name="rotate" size={13} />
                恢复此版本
              </button>
            </div>
          </article>
        {/each}
      </div>

      <footer class="drawer-footer">
        <Icon name="wifiOff" size={13} />
        全部版本仅保存在此设备的浏览器中
      </footer>
    </div>
  </div>
{/if}

<style>
  .drawer-layer {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: flex;
    justify-content: flex-end;
    background: rgba(16, 32, 27, 0.42);
    backdrop-filter: blur(3px);
  }

  .drawer {
    display: flex;
    flex-direction: column;
    width: min(440px, 94vw);
    height: 100%;
    background: #f8f6ef;
    box-shadow: -30px 0 80px rgba(9, 24, 19, 0.24);
  }

  .drawer-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 26px 27px 19px;
    border-bottom: 1px solid var(--line);
  }

  .eyebrow {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 9px;
    color: var(--accent);
    font-family: var(--font-mono);
    font-size: 8px;
    letter-spacing: 0.16em;
    font-weight: 600;
  }

  .drawer-head h2 {
    margin: 0 0 5px;
    color: var(--ink);
    font-family: var(--font-serif);
    font-size: 26px;
    font-weight: 650;
    letter-spacing: -0.02em;
  }

  .drawer-head p {
    margin: 0;
    color: var(--ink-soft);
    font-size: 10px;
  }

  .close-button {
    display: grid;
    place-items: center;
    width: 31px;
    height: 31px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 50%;
    color: var(--ink-soft);
    background: #fffefa;
    cursor: pointer;
  }

  .close-button:hover {
    color: var(--ink);
    border-color: #c7c2b4;
  }

  .anchor-notice {
    display: flex;
    gap: 11px;
    margin: 16px 20px 0;
    padding: 13px;
    border: 1px solid #ddd5c5;
    border-radius: 11px;
    background: #f1eee5;
  }

  .notice-icon {
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    width: 29px;
    height: 29px;
    border-radius: 6px;
    color: #586b62;
    background: #e4e1d5;
  }

  .anchor-notice strong {
    display: block;
    margin: 1px 0 4px;
    color: var(--ink);
    font-family: var(--font-serif);
    font-size: 12px;
  }

  .anchor-notice p {
    margin: 0;
    color: var(--ink-soft);
    font-size: 9.5px;
    line-height: 1.65;
  }

  .version-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 19px 20px 30px;
    scrollbar-width: thin;
    scrollbar-color: #d2cdc0 transparent;
  }

  .current-strip {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 20px;
    padding: 10px 12px;
    border: 1px solid rgba(35, 92, 75, 0.18);
    border-radius: 9px;
    background: #edf2ed;
  }

  .current-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #3e856c;
    box-shadow: 0 0 0 4px rgba(62, 133, 108, 0.12);
  }

  .current-strip div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    width: 100%;
    gap: 10px;
  }

  .current-strip strong {
    color: var(--forest);
    font-size: 10px;
  }

  .current-strip span {
    color: #6e7c74;
    font-size: 8.5px;
  }

  .version-item {
    display: grid;
    grid-template-columns: 22px 1fr;
  }

  .timeline {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 7px;
  }

  .timeline-dot {
    position: relative;
    z-index: 1;
    width: 7px;
    height: 7px;
    border: 2px solid #f8f6ef;
    border-radius: 50%;
    background: #b4ad9e;
    box-shadow: 0 0 0 1px #c2bbab;
  }

  .timeline-dot.manual {
    background: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .timeline-line {
    flex: 1;
    width: 1px;
    margin: 3px 0 -2px;
    background: #dbd6c9;
  }

  .version-body {
    margin: 0 0 10px 5px;
    padding: 12px 13px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: #fffefa;
  }

  .version-topline {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 5px;
  }

  .version-tag {
    padding: 2px 5px;
    border-radius: 3px;
    color: #7d796e;
    background: #efede5;
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }

  time {
    color: #99968c;
    font-family: var(--font-mono);
    font-size: 7.5px;
  }

  .version-body h3 {
    margin: 0 0 4px;
    color: var(--ink);
    font-family: var(--font-serif);
    font-size: 14px;
    font-weight: 650;
  }

  .version-body p {
    margin: 0;
    color: var(--ink-soft);
    font-size: 9.5px;
    line-height: 1.6;
  }

  .version-meta {
    display: flex;
    align-items: center;
    gap: 9px;
    margin: 9px 0 0;
    color: #aaa69b;
    font-size: 8px;
  }

  .diff-count {
    color: #a35c42;
    font-weight: 600;
  }

  .same-count {
    color: #69907e;
  }

  .restore-button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-top: 10px;
    padding: 5px 8px;
    border: 1px solid #d7d2c5;
    border-radius: 5px;
    color: var(--ink-mid);
    background: #fbf9f3;
    font: inherit;
    font-size: 8.5px;
    cursor: pointer;
  }

  .restore-button:hover {
    color: var(--accent);
    border-color: rgba(200, 89, 58, 0.35);
    background: #fdf3ee;
  }

  .drawer-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 12px;
    border-top: 1px solid var(--line);
    color: #8a887e;
    font-size: 8.5px;
    letter-spacing: 0.04em;
    background: #f1eee6;
  }
</style>

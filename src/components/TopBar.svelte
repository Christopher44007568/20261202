<script>
  import { studio } from '../lib/studio.svelte.js';

  const hasErrors = $derived(studio.validation.counts.errors > 0);
  const issueTotal = $derived(studio.validation.counts.all);
</script>

<header class="topbar">
  <div class="brand">
    <div class="logo">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <circle cx="6" cy="6" r="2.5" stroke="#f0b45a" stroke-width="1.6" />
        <circle cx="18" cy="6" r="2.5" stroke="#46c98f" stroke-width="1.6" />
        <circle cx="12" cy="18" r="2.5" stroke="#9d7bd8" stroke-width="1.6" />
        <path d="M8 7.5 L11 16M16 7.5 L13 16M8.5 6h7" stroke="#8a97b3" stroke-width="1.4" />
      </svg>
    </div>
    <div>
      <div class="title">路径工作室</div>
      <div class="subtitle">DECISION PATH STUDIO</div>
    </div>
  </div>

  <div class="crumb">
    <span>工作区</span>
    <span class="sep">/</span>
    <span>会员权益路由</span>
    <span class="badge badge-green local">
      <span class="dot"></span>仅存于此浏览器
    </span>
  </div>

  <div class="actions">
    {#if hasErrors}
      <button class="pill danger" onclick={() => (studio.filter = 'all')}>
        <span class="warn-icon">⚠</span>
        {issueTotal} 项待处理
      </button>
    {:else}
      <span class="pill ok">
        <span class="check">✓</span>配置检查通过
      </span>
    {/if}
    <button class="pill ghost" onclick={() => studio.resetAll()}>
      <span>↺</span>重置示例
    </button>
    <button class="pill primary" onclick={() => studio.exportJson()}>
      <span>⇩</span>导出 JSON
    </button>
  </div>
</header>

<style>
  .topbar {
    height: 64px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 28px;
    padding: 0 22px;
    border-bottom: 1px solid var(--border);
    background: rgba(15, 21, 36, 0.9);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .logo {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: var(--accent-soft);
    border: 1px solid rgba(240, 180, 90, 0.35);
    display: grid;
    place-items: center;
  }
  .title {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 1px;
  }
  .subtitle {
    font-size: 9px;
    letter-spacing: 2px;
    color: var(--text-faint);
    margin-top: 2px;
  }
  .crumb {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--text-dim);
    font-size: 12px;
  }
  .sep {
    color: var(--text-faint);
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--green);
  }
  .local {
    margin-left: 6px;
  }
  .actions {
    margin-left: auto;
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--text-dim);
  }
  .pill:hover {
    border-color: var(--border-strong);
    color: var(--text);
  }
  .pill.primary {
    background: linear-gradient(135deg, #f5c271, #e8a24a);
    color: #241a08;
    border-color: transparent;
  }
  .pill.ok {
    color: var(--green);
    border-color: rgba(70, 201, 143, 0.4);
    background: rgba(70, 201, 143, 0.1);
  }
  .pill.danger {
    color: var(--accent);
    border-color: rgba(240, 180, 90, 0.4);
    background: var(--accent-soft);
  }
  .check,
  .warn-icon {
    font-size: 13px;
  }
</style>

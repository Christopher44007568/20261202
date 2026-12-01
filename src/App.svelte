<script>
  import TopBar from './components/TopBar.svelte';
  import FieldPanel from './components/FieldPanel.svelte';
  import TopologyCanvas from './components/TopologyCanvas.svelte';
  import Simulator from './components/Simulator.svelte';
  import ValidationPanel from './components/ValidationPanel.svelte';
  import Inspector from './components/Inspector.svelte';
  import Toasts from './components/Toasts.svelte';
</script>

<div class="app-shell">
  <TopBar />
  <div class="workspace">
    <FieldPanel />
    <TopologyCanvas />
    <aside class="right">
      <Simulator />
      <ValidationPanel />
      <Inspector />
    </aside>
  </div>
  <Toasts />
</div>

<style>
  .app-shell {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .workspace {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .right {
    width: 380px;
    flex-shrink: 0;
    overflow-y: auto;
    padding: 16px 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    border-left: 1px solid var(--border);
    background: rgba(12, 17, 31, 0.6);
  }
</style>

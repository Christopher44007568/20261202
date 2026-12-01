<script lang="ts">
  let {
    onadd,
    onexport,
    onimport,
    onexporttrace,
    onreset
  }: {
    onadd: (type: 'condition' | 'role' | 'outcome') => void;
    onexport: () => void;
    onimport: (file: File) => void;
    onexporttrace: () => void;
    onreset: () => void;
  } = $props();

  let fileInput: HTMLInputElement;
</script>

<header class="toolbar">
  <div class="brand">
    <span class="logo">⌘</span>
    <div>
      <h1>审批决策图设计器</h1>
      <p>条件 · 角色 · 结果 组合成可执行规则</p>
    </div>
  </div>

  <div class="group">
    <span class="group-label">添加节点</span>
    <button onclick={() => onadd('condition')}>+ 条件</button>
    <button onclick={() => onadd('role')}>+ 角色</button>
    <button onclick={() => onadd('outcome')}>+ 结果</button>
  </div>

  <div class="group">
    <button class="ghost" onclick={onexport}>导出规则</button>
    <button class="ghost" onclick={onexporttrace}>导出追踪</button>
    <button class="ghost" onclick={() => fileInput.click()}>导入规则</button>
    <button class="ghost danger-text" onclick={onreset}>重置示例</button>
    <input
      bind:this={fileInput}
      type="file"
      accept="application/json"
      hidden
      onchange={(event) => {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (file) onimport(file);
        event.currentTarget.value = '';
      }}
    />
  </div>
</header>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: 18px;
    flex-wrap: wrap;
    padding: 10px 16px;
    background: #fff;
    border-bottom: 1px solid #e6e9ef;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .logo {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: linear-gradient(135deg, #3b6fe0, #6a5af0);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
  }
  h1 {
    margin: 0;
    font-size: 16px;
    color: #1f2733;
  }
  p {
    margin: 2px 0 0;
    font-size: 11px;
    color: #8a94a6;
  }
  .group {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .group-label {
    font-size: 11px;
    color: #8a94a6;
    margin-right: 2px;
  }
  button {
    padding: 6px 12px;
    border-radius: 7px;
    border: 1px solid #3b6fe0;
    background: #3b6fe0;
    color: #fff;
    font-size: 12px;
    cursor: pointer;
  }
  button.ghost {
    background: #fff;
    color: #3b6fe0;
  }
  button.danger-text {
    color: #e0455a;
    border-color: #f0c4cb;
  }
</style>

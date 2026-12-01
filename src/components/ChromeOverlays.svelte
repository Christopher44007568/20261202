<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { formatDateTime } from '../lib/checklist-core';

  let modalDismissed = $state(false);

  $effect(() => {
    if (store.submission) modalDismissed = false;
  });

  function viewSummary(): void {
    modalDismissed = true;
    store.openSummary();
  }

  function closeModal(): void {
    modalDismissed = true;
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (store.photoPreview) store.closePhotoPreview();
      else if (store.submission && !modalDismissed) modalDismissed = true;
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#if store.toast}
  <div class={`toast tone-${store.toast.tone}`} role="status" data-testid="toast">
    <span>{store.toast.text}</span>
    <button type="button" class="toast-close" aria-label="关闭提示" onclick={() => store.dismissToast()}>×</button>
  </div>
{/if}

{#if store.photoPreview}
  <div class="overlay" role="dialog" aria-label="照片预览" data-testid="photo-lightbox"
    tabindex="-1"
    onclick={(event) => {
      if (event.target === event.currentTarget) store.closePhotoPreview();
    }}
    onkeydown={(event) => {
      if (event.key === 'Escape') store.closePhotoPreview();
    }}>
    <div style="display:flex;flex-direction:column;gap:10px;align-items:center;">
      {#if store.photoPreview.dataUrl}
        <img class="lightbox-img" src={store.photoPreview.dataUrl} alt={store.photoPreview.ref} />
      {/if}
      <div class="lightbox-caption">
        {store.photoPreview.ref} · {store.photoPreview.name}
      </div>
      <button type="button" class="btn btn-secondary btn-sm" onclick={() => store.closePhotoPreview()}>关闭预览</button>
    </div>
  </div>
{/if}

{#if store.submission && !modalDismissed}
  <div class="overlay" role="dialog" aria-modal="true" aria-label="提交成功" data-testid="submit-modal">
    <div class="modal-card">
      <div class="success-mark">✓</div>
      <h2 style="font-size:20px;">检查表提交成功</h2>
      <p style="margin:0;color:var(--text-2);font-size:13.5px;">
        记录 {store.submission.id} 已于 {formatDateTime(store.submission.submittedAt)} 本地封存。
        本应用不连接后端或模型接口，数据仅保存在当前浏览器。
      </p>
      <div class="modal-stats">
        <div class="modal-stat">
          <div class="num">{store.submission.totalItems}</div>
          <div class="label">检查项</div>
        </div>
        <div class="modal-stat">
          <div class="num" style="color:var(--danger)">{store.submission.abnormalItems}</div>
          <div class="label">异常项</div>
        </div>
        <div class="modal-stat">
          <div class="num" style="color:var(--primary)">{store.submission.photoCount}</div>
          <div class="label">照片引用</div>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-testid="modal-close" onclick={closeModal}>留在检查页</button>
        <button type="button" class="btn btn-primary" data-testid="modal-view-summary" onclick={viewSummary}>
          查看两区域汇总
        </button>
      </div>
    </div>
  </div>
{/if}

<script lang="ts">
  import { store } from '../lib/store.svelte.ts';
  import { LIBRARY_PHOTOS } from '../lib/catalog-zones';
  import { fieldFocusKey } from '../lib/focus';
  import type { CheckItemDef, ItemResponse } from '../lib/types';

  interface Props {
    zoneId: string;
    item: CheckItemDef;
    response: ItemResponse;
  }

  let { zoneId, item, response }: Props = $props();
  let fileInput = $state<HTMLInputElement | null>(null);
  let uploading = $state(false);

  const enough = $derived(response.photos.length >= item.requiredPhotos);

  function pickFiles(): void {
    fileInput?.click();
  }

  async function onFiles(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    uploading = true;
    try {
      await store.addUploadedPhotos(zoneId, item.id, files);
    } finally {
      uploading = false;
      input.value = '';
    }
  }

  function addLibrary(ref: string): void {
    store.addLibraryPhoto(zoneId, item.id, ref);
  }
</script>

<div class="photo-section" data-testid={`photo-field-${item.id}`}>
  <div class="photo-head">
    <span class="field-label">照片引用</span>
    <span class="photo-requirement {enough ? 'ok' : 'lack'}" data-testid={`photo-requirement-${item.id}`}>
      异常必需 {item.requiredPhotos} 张 · 已引用 {response.photos.length} 张{enough ? ' ✓' : ''}
    </span>
  </div>

  <div class="photo-actions">
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      data-testid={`photo-upload-${item.id}`}
      data-focus-key={fieldFocusKey(zoneId, item.id, 'photos')}
      onclick={pickFiles}
      disabled={uploading}
    >
      {uploading ? '处理中…' : '📷 上传照片并生成引用'}
    </button>
    <input
      bind:this={fileInput}
      type="file"
      accept="image/*"
      multiple
      hidden
      onchange={onFiles}
      data-testid={`photo-input-${item.id}`}
    />
  </div>

  <div class="library-picker">
    <span class="library-picker-label">或引用证据图库：</span>
    {#each LIBRARY_PHOTOS as photo (photo.ref)}
      <button
        type="button"
        class="library-chip"
        data-testid={`photo-library-${photo.ref}`}
        onclick={() => addLibrary(photo.ref)}
        title={`添加图库照片 ${photo.ref}`}
      >
        ＋ {photo.ref}
      </button>
    {/each}
  </div>

  {#if response.photos.length > 0}
    <div class="photo-grid">
      {#each response.photos as photo (photo.id)}
        <div class="photo-thumb" role="button" tabindex="0" onclick={() => store.openPhotoPreview(photo)}
          onkeydown={(e) => { if (e.key === 'Enter') store.openPhotoPreview(photo); }}
          title="点击预览 {photo.ref}">
          {#if photo.dataUrl}
            <img src={photo.dataUrl} alt={`${photo.ref} ${photo.name}`} loading="lazy" />
          {:else}
            <div style="height:96px;display:grid;place-items:center;color:#94a3b8;font-size:12px;">无缩略图</div>
          {/if}
          <button
            type="button"
            class="photo-remove"
            aria-label={`移除照片 ${photo.ref}`}
            data-testid={`photo-remove-${photo.id}`}
            onclick={(e) => {
              e.stopPropagation();
              store.removePhoto(zoneId, item.id, photo.id);
            }}
          >×</button>
          <div class="photo-thumb-meta">
            <span class="photo-ref-code" data-testid={`photo-ref-${photo.id}`}>{photo.ref}</span>
            <span class="photo-name">{photo.name}</span>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { HandoverPackage } from '../types'
import { parseHandoverPackage } from '../utils/package'
import AppIcon from './AppIcon.vue'
import ModalShell from './ModalShell.vue'

const emit = defineEmits<{
  close: []
  import: [handover: HandoverPackage]
}>()

const mode = ref<'file' | 'paste'>('file')
const rawJson = ref('')
const parsed = ref<HandoverPackage | null>(null)
const error = ref('')
const fileName = ref('')
const dragging = ref(false)

const details = computed(() => {
  if (!parsed.value) return ''
  return `${parsed.value.exporter.roleName} · ${parsed.value.stats.total} 个未完成事项 · ${parsed.value.stats.notes} 条备注 · ${parsed.value.stats.attachments} 个附件引用`
})

function useRawJson(value: string, sourceName = ''): void {
  rawJson.value = value
  parsed.value = null
  error.value = ''
  fileName.value = sourceName
  try {
    parsed.value = parseHandoverPackage(value)
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '交接包读取失败。'
  }
}

async function readFile(file: File | undefined): Promise<void> {
  if (!file) return
  if (file.size > 8 * 1024 * 1024) {
    error.value = '交接包不能超过 8 MB。'
    return
  }
  useRawJson(await file.text(), file.name)
}

function onFileChange(event: Event): void {
  void readFile((event.target as HTMLInputElement).files?.[0])
}

function onDrop(event: DragEvent): void {
  dragging.value = false
  void readFile(event.dataTransfer?.files?.[0])
}

function submit(): void {
  if (!parsed.value) return
  emit('import', parsed.value)
}
</script>

<template>
  <ModalShell
    title="导入班次交接包"
    subtitle="读取 .shift-handover.json；事项、备注、附件引用和视图状态只保存在当前浏览器。"
    width="700px"
    @close="emit('close')"
  >
    <div class="import-dialog" data-testid="import-dialog">
      <div class="mode-tabs">
        <button
          type="button"
          :class="{ active: mode === 'file' }"
          @click="mode = 'file'"
        >
          <AppIcon name="upload" :size="14" />
          选择交接包文件
        </button>
        <button
          type="button"
          :class="{ active: mode === 'paste' }"
          @click="mode = 'paste'"
        >
          <AppIcon name="file" :size="14" />
          粘贴 JSON
        </button>
      </div>

      <template v-if="mode === 'file'">
        <label
          class="drop-zone"
          :class="{ dragging, selected: parsed }"
          @dragenter.prevent="dragging = true"
          @dragover.prevent
          @dragleave.prevent="dragging = false"
          @drop.prevent="onDrop"
        >
          <input
            class="sr-only"
            type="file"
            accept=".json,.shift-handover.json,application/json"
            data-testid="package-file-input"
            @change="onFileChange"
          />
          <span class="drop-icon">
            <AppIcon :name="parsed ? 'check' : 'package'" :size="24" />
          </span>
          <strong>{{ parsed ? '交接包校验通过' : '点击选择，或拖入交接包' }}</strong>
          <span>{{ parsed ? details : '只读取本机文件，不会上传到任何服务器' }}</span>
          <small v-if="fileName">{{ fileName }}</small>
        </label>
      </template>

      <template v-else>
        <label class="field">
          <span class="field-label">交接包 JSON</span>
          <textarea
            class="textarea-input json-input"
            :value="rawJson"
            placeholder='粘贴包含 "kind": "shift-handover-package" 的 JSON'
            data-testid="package-json-input"
            @input="useRawJson(($event.target as HTMLTextAreaElement).value)"
          />
        </label>
      </template>

      <p v-if="error" class="import-error" data-testid="import-error">
        <AppIcon name="warning" :size="14" />
        {{ error }}
      </p>

      <div v-if="parsed" class="package-preview" data-testid="package-preview">
        <div class="preview-head">
          <span class="preview-icon"><AppIcon name="swap" :size="18" /></span>
          <div>
            <strong>{{ parsed.handoverTitle }}</strong>
            <p>来自 {{ parsed.exporter.roleName }} · {{ parsed.packageId }}</p>
          </div>
          <span class="verified"><AppIcon name="shield" :size="11" /> 已校验</span>
        </div>
        <div class="preview-stats">
          <span><strong>{{ parsed.stats.total }}</strong> 未完成事项</span>
          <span><strong>{{ parsed.stats.notes }}</strong> 备注</span>
          <span><strong>{{ parsed.stats.attachments }}</strong> 附件引用</span>
          <span><strong>{{ parsed.viewState.viewMode === 'board' ? '看板' : '列表' }}</strong> 视图</span>
        </div>
        <p v-if="parsed.handoverMessage" class="handover-message">
          <AppIcon name="note" :size="12" />
          {{ parsed.handoverMessage }}
        </p>
      </div>

      <div class="privacy-note">
        <AppIcon name="shield" :size="15" />
        <p>
          重复导入同一交接包时只更新允许接管的事项；接收方已改写的字段会被保护，
          “仅同步”事项不会覆盖本地内容。
        </p>
      </div>
    </div>

    <template #footer>
      <span class="foot-hint">导入后可在合并报告中逐项查看决策</span>
      <button class="btn btn-secondary" type="button" @click="emit('close')">取消</button>
      <button
        class="btn btn-primary"
        type="button"
        data-testid="confirm-import"
        :disabled="!parsed"
        @click="submit"
      >
        <AppIcon name="upload" :size="14" />
        导入并合并
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.import-dialog {
  display: grid;
  gap: 15px;
}

.mode-tabs {
  display: flex;
  gap: 4px;
  padding: 3px;
  border-radius: 8px;
  background: #f1f4fa;
}

.mode-tabs button {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 33px;
  gap: 6px;
  border: 0;
  border-radius: 6px;
  color: #7a8499;
  background: transparent;
  font-size: 10px;
  font-weight: 600;
}

.mode-tabs button.active {
  color: #5142d8;
  background: #fff;
  box-shadow: 0 2px 8px rgba(40, 47, 79, 0.09);
}

.drop-zone {
  display: grid;
  min-height: 170px;
  padding: 26px;
  place-items: center;
  align-content: center;
  gap: 7px;
  border: 1px dashed #cfd6e5;
  border-radius: 12px;
  background:
    radial-gradient(circle at 50% 0%, rgba(105, 90, 235, 0.08), transparent 65%),
    #fafbfe;
  cursor: pointer;
  text-align: center;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}

.drop-zone.dragging,
.drop-zone:hover {
  border-color: #8e82ea;
  background: #f7f5ff;
}

.drop-zone.selected {
  border-color: #86cdb8;
  background: #f1fbf7;
}

.drop-icon {
  display: grid;
  width: 50px;
  height: 50px;
  margin-bottom: 4px;
  place-items: center;
  border-radius: 13px;
  color: #6555e5;
  background: #eeeaff;
}

.drop-zone.selected .drop-icon {
  color: #118d70;
  background: #e4f8f1;
}

.drop-zone strong {
  color: #434b65;
  font-size: 12px;
}

.drop-zone span {
  color: #939cad;
  font-size: 10px;
}

.drop-zone small {
  margin-top: 4px;
  padding: 2px 7px;
  border-radius: 5px;
  color: #6e7892;
  background: #eef1f6;
  font-size: 9px;
}

.json-input {
  min-height: 190px;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 10px;
}

.import-error {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 8px;
  color: #c13f50;
  background: #fff0f2;
  font-size: 10px;
}

.package-preview {
  padding: 12px 13px;
  border: 1px solid #dcebe5;
  border-radius: 10px;
  background: #f7fcfa;
}

.preview-head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.preview-icon {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 9px;
  color: #fff;
  background: linear-gradient(145deg, #1bb395, #08816e);
}

.preview-head div {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.preview-head strong {
  color: #2d5049;
  font-size: 11px;
}

.preview-head p {
  color: #7b9a92;
  font-size: 9px;
}

.verified {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 3px 6px;
  border-radius: 5px;
  color: #1e8f73;
  background: #e4f7f0;
  font-size: 9px;
}

.preview-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
  margin-top: 11px;
}

.preview-stats span {
  display: grid;
  gap: 2px;
  padding: 7px 8px;
  border-radius: 6px;
  color: #80958f;
  background: rgba(255, 255, 255, 0.72);
  font-size: 8.5px;
}

.preview-stats strong {
  color: #3b6058;
  font-size: 12px;
}

.handover-message {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  color: #688079;
  font-size: 9px;
  line-height: 1.5;
}

.privacy-note {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  color: #68738b;
  background: #f2f5fa;
}

.privacy-note p {
  font-size: 9.5px;
  line-height: 1.55;
}

:deep(.modal-foot) {
  justify-content: flex-end;
}

.foot-hint {
  margin-right: auto;
  color: #98a0b1;
  font-size: 9px;
}

@media (max-width: 600px) {
  .preview-stats {
    grid-template-columns: repeat(2, 1fr);
  }

  .foot-hint {
    display: none;
  }
}
</style>

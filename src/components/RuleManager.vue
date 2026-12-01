<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ScoreDimension, ScoringRule } from '../types'
import { publishRule, pushToast, state } from '../store/store'
import { diffRules, latestRule } from '../domain/rules'
import { formatTime } from '../domain/review'
import Modal from './Modal.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (event: 'close'): void }>()

const batch = computed(() => state.batches.find((item) => item.id === state.ui.selectedBatchId))
const currentRule = computed<ScoringRule | undefined>(() =>
  (() => {
    const currentBatch = batch.value
    return currentBatch ? latestRule(state.rules, currentBatch.ruleId) : undefined
  })()
)
const ruleHistory = computed<ScoringRule[]>(() =>
  (() => {
    const currentBatch = batch.value
    return currentBatch
      ? state.rules.filter((rule) => rule.id === currentBatch.ruleId).sort((a, b) => b.version - a.version)
      : []
  })()
)

const draftDimensions = ref<ScoreDimension[]>([])
const changeNote = ref('')
const formError = ref('')
let newDimSeq = 0

function cloneDimensions(rule: ScoringRule): ScoreDimension[] {
  return JSON.parse(JSON.stringify(rule.dimensions)) as ScoreDimension[]
}

watch(
  () => props.open,
  (open) => {
    if (open && currentRule.value) {
      draftDimensions.value = cloneDimensions(currentRule.value)
      changeNote.value = ''
      formError.value = ''
      newDimSeq = 0
    }
  }
)

const previewRule = computed<ScoringRule | null>(() => {
  if (!currentRule.value) return null
  return {
    ...currentRule.value,
    version: currentRule.value.version + 1,
    dimensions: draftDimensions.value
  }
})

const previewDiff = computed(() => {
  if (!currentRule.value || !previewRule.value) return null
  return diffRules(currentRule.value, previewRule.value)
})

function addDimension(): void {
  newDimSeq += 1
  draftDimensions.value.push({
    key: `custom-${Date.now().toString(36)}-${newDimSeq}`,
    name: `新增维度 ${newDimSeq}`,
    guidance: '请填写该维度的评分要点与档次说明。',
    min: 0,
    max: 10,
    step: 1,
    weight: 1
  })
}

function removeDimension(index: number): void {
  if (draftDimensions.value.length <= 1) {
    formError.value = '至少保留一个评分维度'
    return
  }
  draftDimensions.value.splice(index, 1)
}

function validateForm(): string {
  const keys = new Set<string>()
  for (const dim of draftDimensions.value) {
    if (!dim.name.trim()) return '存在未命名的评分维度'
    if (keys.has(dim.key)) return `维度标识重复：${dim.key}`
    keys.add(dim.key)
    if (!(dim.max > dim.min)) return `「${dim.name}」最高分必须大于最低分`
    if (dim.step <= 0) return `「${dim.name}」步长必须大于 0`
    if (dim.weight <= 0) return `「${dim.name}」权重系数必须大于 0`
  }
  return ''
}

function publish(): void {
  formError.value = validateForm()
  if (formError.value || !batch.value) return
  const result = publishRule(batch.value.ruleId, draftDimensions.value, changeNote.value)
  pushToast(
    result.affectedIds.length > 0
      ? `受影响申请：${result.affectedIds.join('、')}`
      : '没有已有评审数据的申请受到影响',
    result.affectedIds.length > 0 ? 'warning' : 'info',
    5200
  )
  emit('close')
}
</script>

<template>
  <Modal :open="open" title="评分规则管理（组织者）" width="920px" @close="emit('close')">
    <div v-if="!batch || !currentRule" class="no-batch">当前批次缺少评分规则</div>
    <div v-else class="rule-manager">
      <div class="rule-context">
        <div>
          <strong>{{ batch.name }}</strong>
          <span class="tiny muted">{{ batch.code }} · 当前生效：{{ currentRule.label }} v{{ currentRule.version }}</span>
        </div>
        <span class="badge badge-blue">发布新版本后旧版本快照永久保留</span>
      </div>

      <div class="diff-preview">
        <h4>本次修订影响预览</h4>
        <ul v-if="previewDiff && previewDiff.summary.length">
          <li v-for="(item, index) in previewDiff.summary" :key="index">
            <span class="diff-dot" :class="previewDiff.material ? 'dot-material' : 'dot-text'"></span>{{ item }}
          </li>
        </ul>
        <p class="diff-hint">
          发布后，仅“已有草稿或提交记录且基于旧规则”的申请会被标记为需重新确认；无评审数据的申请直接使用新规则；纯说明文案调整不触发再确认。
        </p>
      </div>

      <div class="dim-editor-list">
        <div v-for="(dim, index) in draftDimensions" :key="dim.key" class="dim-editor card">
          <div class="dim-editor-head">
            <span class="dim-editor-no">{{ index + 1 }}</span>
            <input v-model="dim.name" class="input dim-name-input" aria-label="维度名称" placeholder="维度名称" />
            <span class="dim-key">key: {{ dim.key }}</span>
            <button type="button" class="btn btn-sm btn-ghost remove-btn" @click="removeDimension(index)">删除</button>
          </div>
          <textarea v-model="dim.guidance" class="textarea dim-guidance-input" rows="2" aria-label="评分说明" placeholder="评分说明 / 档次描述"></textarea>
          <div class="number-grid">
            <label>最低分
              <input v-model.number="dim.min" type="number" class="input" />
            </label>
            <label>最高分
              <input v-model.number="dim.max" type="number" class="input" />
            </label>
            <label>步长
              <input v-model.number="dim.step" type="number" step="0.5" class="input" />
            </label>
            <label>权重系数
              <input v-model.number="dim.weight" type="number" step="0.5" class="input" />
            </label>
          </div>
        </div>
      </div>

      <button type="button" class="btn add-dim-btn" @click="addDimension">+ 新增评分维度</button>

      <label class="note-label" for="change-note">版本变更说明</label>
      <input id="change-note" v-model="changeNote" class="input" placeholder="例如：将「创新性」满分由 25 调整为 20，新增「数据合规」维度" />

      <p v-if="formError" class="form-error">{{ formError }}</p>

      <div class="rule-history">
        <h4>规则版本记录</h4>
        <ul>
          <li v-for="rule in ruleHistory" :key="rule.version">
            <span class="history-ver">v{{ rule.version }}</span>
            <span class="history-note">{{ rule.changeNote }}</span>
            <span class="history-time">{{ formatTime(rule.publishedAt) }}</span>
          </li>
        </ul>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn" @click="emit('close')">取消</button>
      <button type="button" class="btn btn-primary" @click="publish">发布新规则版本并评估影响</button>
    </template>
  </Modal>
</template>

<style scoped>
.rule-manager { display: flex; flex-direction: column; gap: 14px; }
.rule-context {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f6f8fd;
  border: 1px solid var(--line);
}
.rule-context > div { display: flex; flex-direction: column; gap: 3px; }
.rule-context strong { font-size: 14px; }
.diff-preview {
  border: 1px solid #f0d9b8;
  background: var(--amber-soft);
  border-radius: 10px;
  padding: 12px 14px;
}
.diff-preview h4 { font-size: 13px; color: var(--amber); margin-bottom: 8px; }
.diff-preview ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.diff-preview li { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; color: #7c4a12; line-height: 1.55; }
.diff-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; flex: none; }
.dot-material { background: var(--amber); }
.dot-text { background: var(--teal); }
.diff-hint { font-size: 11.5px; color: #9a6b2f; line-height: 1.6; margin-top: 9px; }
.dim-editor-list { display: flex; flex-direction: column; gap: 10px; }
.dim-editor { padding: 13px 15px; display: flex; flex-direction: column; gap: 9px; }
.dim-editor-head { display: flex; align-items: center; gap: 10px; }
.dim-editor-no {
  width: 24px; height: 24px; border-radius: 7px; background: var(--brand-soft); color: var(--brand-deep);
  font-weight: 800; display: inline-flex; align-items: center; justify-content: center; font-size: 12.5px; flex: none;
}
.dim-name-input { font-weight: 700; flex: 1; }
.dim-key { font-size: 11px; color: var(--ink-400); font-family: ui-monospace, monospace; flex: none; }
.remove-btn { color: var(--red); }
.dim-guidance-input { min-height: 52px; }
.number-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.number-grid label { font-size: 12px; font-weight: 600; color: var(--ink-500); display: flex; flex-direction: column; gap: 4px; }
.add-dim-btn { align-self: flex-start; border-style: dashed; }
.note-label { font-size: 13px; font-weight: 700; color: var(--ink-700); }
.form-error { color: var(--red); font-size: 13px; font-weight: 700; background: var(--red-soft); padding: 8px 12px; border-radius: 8px; }
.rule-history h4 { font-size: 13px; margin-bottom: 8px; color: var(--ink-700); }
.rule-history ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.rule-history li {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #f6f8fd;
  border: 1px solid var(--line);
}
.history-ver { font-weight: 800; color: var(--brand-deep); flex: none; }
.history-note { flex: 1; color: var(--ink-700); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-time { color: var(--ink-400); font-size: 11.5px; flex: none; }
.no-batch { padding: 30px; text-align: center; color: var(--ink-400); }
@media (max-width: 640px) {
  .number-grid { grid-template-columns: repeat(2, 1fr); }
  .dim-key { display: none; }
}
</style>

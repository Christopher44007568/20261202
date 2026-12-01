<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Application, ConflictHit, ConflictType, ReviewDraft, ValidationIssue } from '../types'
import { patchCoi, recordRecusal } from '../store/store'
import { conflictLabel } from '../domain/conflict'

const props = defineProps<{
  app: Application
  draft: ReviewDraft
  hits: ConflictHit[]
  issues: ValidationIssue[]
}>()

const recuseError = ref('')
const recuseDone = ref(false)

const typeOptions: ConflictType[] = [
  'same_affiliation',
  'co_author',
  'former_student',
  'relative',
  'financial',
  'other'
]

const coiIssues = computed(() =>
  props.issues.filter((issue) => issue.code.startsWith('coi'))
)

const contradiction = computed(() =>
  props.issues.some((issue) => issue.code === 'coi_contradiction')
)

function chooseStatus(status: 'no_conflict' | 'conflict'): void {
  recuseError.value = ''
  if (status === 'conflict') {
    const suggested = props.hits.filter((hit) => hit.severity === 'hard').map((hit) => hit.type)
    patchCoi(props.app.id, {
      status,
      conflictTypes: props.draft.coi.conflictTypes.length > 0
        ? props.draft.coi.conflictTypes
        : suggested
    })
  } else {
    patchCoi(props.app.id, { status })
  }
}

function toggleType(type: ConflictType): void {
  const current = props.draft.coi.conflictTypes
  const next = current.includes(type) ? current.filter((item) => item !== type) : [...current, type]
  patchCoi(props.app.id, { conflictTypes: next })
}

function chooseHandling(handling: 'recuse' | 'waiver'): void {
  patchCoi(props.app.id, { handling })
}

function confirmRecusal(): void {
  recuseError.value = ''
  const result = recordRecusal(props.app.id)
  if (result.ok) {
    recuseDone.value = true
  } else {
    recuseError.value = result.message ?? '回避登记失败'
  }
}
</script>

<template>
  <section class="card coi-panel" :class="{ 'coi-contradiction': contradiction }">
    <header class="coi-header">
      <h2 class="section-title"><span class="index">冲</span>利益冲突声明（COI）</h2>
      <span class="badge" :class="draft.coi.status === 'undeclared' ? 'badge-gray' : draft.coi.status === 'no_conflict' ? 'badge-green' : 'badge-amber'">
        {{ draft.coi.status === 'undeclared' ? '未声明' : draft.coi.status === 'no_conflict' ? '声明无冲突' : '声明存在冲突' }}
      </span>
    </header>

    <div class="check-box" :class="hits.length > 0 ? 'check-hit' : 'check-clear'">
      <div class="check-title">
        <svg v-if="hits.length === 0" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path fill="currentColor" d="M10 1 8 3H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-4l-2-2zm-1.2 12.4-2.7-2.7 1.4-1.4 1.3 1.3 3.9-3.9 1.4 1.4-5.3 5.3z"/>
        </svg>
        <svg v-else viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path fill="currentColor" d="M10 2 1.5 17h17L10 2zm0 5c.5 0 .9.4.9.9v4.2a.9.9 0 1 1-1.8 0V7.9c0-.5.4-.9.9-.9zm0 8.2a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z"/>
        </svg>
        本机冲突自动核查（基于评审人档案与封存身份）
      </div>
      <ul v-if="hits.length > 0" class="hit-list">
        <li v-for="(hit, index) in hits" :key="index" class="hit-item">
          <span class="hit-label">{{ hit.label }}</span>
          <span class="hit-detail">{{ hit.detail }}</span>
        </li>
      </ul>
      <p v-else class="check-clear-text">
        未发现同单位、合作发表或师生关系等硬性关联。声明仍需评审人本人确认。
      </p>
    </div>

    <div class="declaration-options" role="radiogroup" aria-label="利益冲突声明">
      <label class="decl-option" :class="{ active: draft.coi.status === 'no_conflict' }">
        <input
          type="radio"
          name="coi-status"
          :checked="draft.coi.status === 'no_conflict'"
          @change="chooseStatus('no_conflict')"
        />
        <span class="decl-body">
          <strong>我声明不存在利益冲突</strong>
          <small>与该申请负责人、团队成员无同单位归属、近年合作、师生、亲属或经济利益关系</small>
        </span>
      </label>
      <label class="decl-option decl-conflict" :class="{ active: draft.coi.status === 'conflict' }">
        <input
          type="radio"
          name="coi-status"
          :checked="draft.coi.status === 'conflict'"
          @change="chooseStatus('conflict')"
        />
        <span class="decl-body">
          <strong>我声明存在利益冲突</strong>
          <small>存在上述任一关联，需如实选择冲突类型并登记处理方式</small>
        </span>
      </label>
    </div>

    <div v-if="draft.coi.status === 'conflict'" class="conflict-detail fade-up">
      <div class="type-grid">
        <label
          v-for="type in typeOptions"
          :key="type"
          class="type-check"
          :class="{ checked: draft.coi.conflictTypes.includes(type) }"
        >
          <input
            type="checkbox"
            :checked="draft.coi.conflictTypes.includes(type)"
            @change="toggleType(type)"
          />
          <span>{{ conflictLabel(type) }}</span>
        </label>
      </div>

      <label class="field-label" for="coi-detail">冲突情况说明 <span class="required">*</span></label>
      <textarea
        id="coi-detail"
        class="textarea"
        rows="3"
        placeholder="请说明关联对象、关系性质与时间（≥10 字），该说明将随评审版本归档"
        :value="draft.coi.detail"
        @input="patchCoi(app.id, { detail: ($event.target as HTMLTextAreaElement).value })"
      ></textarea>

      <div class="handling-row">
        <button
          type="button"
          class="handling-card"
          :class="{ active: draft.coi.handling === 'recuse' }"
          @click="chooseHandling('recuse')"
        >
          <strong>申请回避</strong>
          <small>登记后不再对该申请评分，申请标记为“已回避”</small>
        </button>
        <button
          type="button"
          class="handling-card"
          :class="{ active: draft.coi.handling === 'waiver' }"
          @click="chooseHandling('waiver')"
        >
          <strong>豁免后继续评审</strong>
          <small>经组织方豁免，可继续评分，但须登记豁免依据</small>
        </button>
      </div>

      <div v-if="draft.coi.handling === 'waiver'" class="waiver-row fade-up">
        <label class="field-label" for="waiver-ref">豁免批准编号 / 批准人 <span class="required">*</span></label>
        <input
          id="waiver-ref"
          class="input"
          type="text"
          placeholder="例如：JJ-COI-2026-031 / 组织组 周主任"
          :value="draft.coi.waiverRef"
          @input="patchCoi(app.id, { waiverRef: ($event.target as HTMLInputElement).value })"
        />
      </div>

      <div v-if="draft.coi.handling === 'recuse'" class="recuse-action fade-up">
        <p class="recuse-note">回避为终态登记：评分提交入口将关闭；如需恢复可在回避记录中撤销。</p>
        <button type="button" class="btn btn-danger" @click="confirmRecusal">
          <svg class="icon" viewBox="0 0 20 20" aria-hidden="true">
            <path fill="currentColor" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 12H9v-2h2v2zm0-4H9V6h2v4z"/>
          </svg>
          确认回避登记
        </button>
        <p v-if="recuseError" class="inline-error">{{ recuseError }}</p>
        <p v-if="recuseDone" class="inline-ok">回避已登记，面板将切换为回避记录视图。</p>
      </div>
    </div>

    <ul v-if="coiIssues.length > 0" class="coi-errors">
      <li v-for="(issue, index) in coiIssues" :key="index">{{ issue.message }}</li>
    </ul>
  </section>
</template>

<style scoped>
.coi-panel { padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; }
.coi-contradiction { border-color: #e6a3a7; box-shadow: 0 0 0 2px rgba(180, 35, 42, 0.1); }
.coi-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.check-box {
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  border: 1px solid var(--line);
}
.check-hit { background: var(--red-soft); border-color: #f0c4c6; }
.check-clear { background: var(--green-soft); border-color: #bfe3d0; }
.check-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-700);
  margin-bottom: 8px;
}
.check-hit .check-title { color: var(--red); }
.check-clear .check-title { color: var(--green); }
.hit-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
.hit-item {
  background: rgba(255, 255, 255, 0.7);
  border-radius: 8px;
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.hit-label { font-size: 12.5px; font-weight: 800; color: var(--red); }
.hit-detail { font-size: 12.5px; color: #6b3a3d; line-height: 1.6; }
.check-clear-text { font-size: 12.5px; color: #2f6b4f; line-height: 1.6; margin: 0; }
.declaration-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.decl-option {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  border: 1.5px solid var(--line-strong);
  border-radius: var(--radius-sm);
  padding: 12px 13px;
  cursor: pointer;
  transition: all 0.15s ease;
  background: #fbfcfe;
}
.decl-option:hover { border-color: var(--brand); }
.decl-option.active { border-color: var(--brand); background: var(--brand-soft); box-shadow: 0 0 0 2px rgba(47, 75, 179, 0.12); }
.decl-conflict.active { border-color: var(--amber); background: var(--amber-soft); box-shadow: 0 0 0 2px rgba(180, 83, 9, 0.12); }
.decl-option input { margin-top: 3px; accent-color: var(--brand); }
.decl-conflict input { accent-color: var(--amber); }
.decl-body { display: flex; flex-direction: column; gap: 3px; }
.decl-body strong { font-size: 13.5px; }
.decl-body small { font-size: 11.5px; color: var(--ink-500); line-height: 1.55; }
.conflict-detail { display: flex; flex-direction: column; gap: 10px; }
.type-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.type-check {
  display: flex;
  align-items: center;
  gap: 7px;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  background: #fff;
  transition: all 0.12s ease;
}
.type-check.checked { border-color: var(--amber); background: var(--amber-soft); color: var(--amber); }
.type-check input { accent-color: var(--amber); }
.field-label { font-size: 13px; font-weight: 700; color: var(--ink-700); }
.required { color: var(--red); }
.handling-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.handling-card {
  text-align: left;
  border: 1.5px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: #fbfcfe;
  padding: 11px 13px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: all 0.15s ease;
}
.handling-card:hover { border-color: var(--brand); }
.handling-card.active { border-color: var(--brand); background: var(--brand-soft); }
.handling-card strong { font-size: 13.5px; color: var(--ink-900); }
.handling-card small { font-size: 11.5px; color: var(--ink-500); line-height: 1.5; }
.waiver-row { display: flex; flex-direction: column; gap: 6px; }
.recuse-action {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--violet-soft);
  border: 1px solid #d9ccf4;
}
.recuse-note { font-size: 12px; color: #5b3a96; line-height: 1.6; }
.inline-error { font-size: 12.5px; color: var(--red); font-weight: 700; }
.inline-ok { font-size: 12.5px; color: var(--green); font-weight: 700; }
.coi-errors { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.coi-errors li {
  font-size: 12.5px;
  color: var(--red);
  background: var(--red-soft);
  border-radius: 7px;
  padding: 7px 11px;
  line-height: 1.55;
}
@media (max-width: 760px) {
  .declaration-options, .handling-row { grid-template-columns: 1fr; }
  .type-grid { grid-template-columns: repeat(2, 1fr); }
}
</style>

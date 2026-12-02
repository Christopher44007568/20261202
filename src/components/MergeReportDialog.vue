<script setup lang="ts">
import type { ItemDecision, MergeReport, TaskField } from '../types'
import AppIcon from './AppIcon.vue'
import ModalShell from './ModalShell.vue'

defineProps<{
  report: MergeReport
}>()

const emit = defineEmits<{
  close: []
}>()

const decisionMeta: Record<
  ItemDecision['kind'],
  { label: string; className: string }
> = {
  created: { label: '已新建', className: 'decision-created' },
  updated: { label: '已更新', className: 'decision-updated' },
  unchanged: { label: '无变化', className: 'decision-unchanged' },
  protected: { label: '保留本机改写', className: 'decision-protected' },
  skipped: { label: '未授权跳过', className: 'decision-skipped' },
}

const fieldLabels: Record<TaskField, string> = {
  title: '标题',
  detail: '详情',
  status: '状态',
  priority: '优先级',
  tags: '标签',
  dueAt: '截止时间',
  takeoverAllowed: '接管权限',
}
</script>

<template>
  <ModalShell
    title="交接包合并报告"
    :subtitle="`来自 ${report.sourceRoleName} 的交接内容已处理，工作集与视图状态已更新。`"
    width="760px"
    @close="emit('close')"
  >
    <div class="report-dialog" data-testid="merge-report">
      <div class="report-hero">
        <span class="report-check"><AppIcon name="check" :size="22" /></span>
        <div>
          <h3>导入完成</h3>
          <p>{{ report.targetRoleName }} 的工作集已合并交接内容</p>
        </div>
        <span class="report-role">来自 {{ report.sourceRoleName }}</span>
      </div>

      <div class="report-stats">
        <div><strong data-testid="report-created">{{ report.created }}</strong><span>新建事项</span></div>
        <div><strong data-testid="report-updated">{{ report.updated }}</strong><span>更新事项</span></div>
        <div><strong data-testid="report-protected">{{ report.protectedFields }}</strong><span>保护改写字段</span></div>
        <div><strong data-testid="report-skipped">{{ report.skipped }}</strong><span>未授权跳过</span></div>
        <div><strong>{{ report.notesMerged }}</strong><span>并入备注</span></div>
        <div><strong>{{ report.attachmentsMerged }}</strong><span>并入附件引用</span></div>
      </div>

      <p v-if="report.unchanged" class="unchanged-note">
        <AppIcon name="refresh" :size="12" />
        {{ report.unchanged }} 个可接管事项与交接包一致，无需更新。
      </p>

      <section class="decision-section">
        <header>
          <h3>逐项决策</h3>
          <span>{{ report.decisions.length }} 个事项</span>
        </header>
        <div class="decision-list">
          <article
            v-for="decision in report.decisions"
            :key="decision.itemId"
            class="decision-row"
            :data-item-id="decision.itemId"
            :data-decision="decision.kind"
          >
            <span class="decision-mark" :class="decisionMeta[decision.kind].className">
              <AppIcon
                :name="
                  decision.kind === 'skipped'
                    ? 'eye'
                    : decision.kind === 'protected'
                      ? 'shield'
                      : decision.kind === 'created'
                        ? 'plus'
                        : decision.kind === 'updated'
                          ? 'refresh'
                          : 'check'
                "
                :size="12"
              />
            </span>
            <div class="decision-copy">
              <strong>{{ decision.title }}</strong>
              <p v-if="decision.protectedFields.length" class="protected-detail">
                保留本机值：
                <span
                  v-for="field in decision.protectedFields"
                  :key="field"
                  class="protected-pill"
                  :data-protected-field="field"
                >
                  {{ fieldLabels[field] }}「{{ decision.protectedValues?.[field] }}」
                </span>
              </p>
              <p v-else-if="decision.syncedOnly" class="sync-detail">
                该事项未授权接管，只保留情况同步，不覆盖本地字段。
              </p>
              <p v-else-if="decision.kind === 'created'" class="plain-detail">
                已作为交接事项加入当前工作集。
              </p>
            </div>
            <span class="decision-label" :class="decisionMeta[decision.kind].className">
              {{ decisionMeta[decision.kind].label }}
            </span>
          </article>
        </div>
      </section>

      <p class="report-note">
        <AppIcon name="shield" :size="13" />
        已由接收方改写的字段继续受保护；再次导入同一交接包时不会覆盖这些本地值。
      </p>
    </div>

    <template #footer>
      <span class="foot-note">报告只保留在本次浏览器会话中</span>
      <button class="btn btn-primary" type="button" data-testid="close-report" @click="emit('close')">
        <AppIcon name="check" :size="14" />
        完成
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.report-dialog {
  display: grid;
  gap: 16px;
}

.report-hero {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 13px;
  border: 1px solid #d9ebe5;
  border-radius: 10px;
  background: linear-gradient(100deg, #eefaf6, #f8fcfb);
}

.report-check {
  display: grid;
  width: 39px;
  height: 39px;
  flex: 0 0 39px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #1cae90, #07806d);
  box-shadow: 0 5px 14px rgba(12, 141, 118, 0.23);
}

.report-hero div {
  display: grid;
  gap: 3px;
}

.report-hero h3 {
  color: #205d52;
  font-size: 13px;
}

.report-hero p {
  color: #71958c;
  font-size: 9px;
}

.report-role {
  margin-left: auto;
  padding: 4px 8px;
  border-radius: 5px;
  color: #34806f;
  background: #ddf5ed;
  font-size: 9px;
}

.report-stats {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 5px;
}

.report-stats div {
  display: grid;
  gap: 3px;
  padding: 10px 4px;
  border: 1px solid #e7eaf1;
  border-radius: 8px;
  background: #fff;
  place-items: center;
}

.report-stats strong {
  color: #333b55;
  font-size: 19px;
  line-height: 1;
}

.report-stats span {
  color: #929bad;
  font-size: 8px;
  text-align: center;
}

.unchanged-note {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 7px;
  color: #748096;
  background: #f2f5fa;
  font-size: 9px;
}

.decision-section {
  display: grid;
  gap: 7px;
}

.decision-section > header {
  display: flex;
  align-items: center;
}

.decision-section h3 {
  color: #40485f;
  font-size: 11px;
}

.decision-section header span {
  margin-left: auto;
  color: #949daf;
  font-size: 9px;
}

.decision-list {
  overflow: hidden;
  border: 1px solid #e4e8f0;
  border-radius: 9px;
}

.decision-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 10px;
  background: #fff;
}

.decision-row + .decision-row {
  border-top: 1px solid #edf0f5;
}

.decision-mark {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  margin-top: 1px;
  place-items: center;
  border-radius: 7px;
  color: #66738b;
  background: #f0f3f8;
}

.decision-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.decision-copy strong {
  overflow: hidden;
  color: #525b71;
  font-size: 10px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.decision-copy p {
  color: #939bab;
  font-size: 8.5px;
  line-height: 1.5;
}

.protected-detail {
  color: #9d6c23 !important;
}

.protected-pill {
  display: inline-block;
  margin-right: 4px;
  padding: 1px 4px;
  border-radius: 4px;
  background: #fff7e9;
}

.decision-label {
  margin-left: auto;
  padding: 3px 6px;
  border-radius: 5px;
  color: #758097;
  background: #f1f3f8;
  font-size: 8.5px;
  font-weight: 650;
  white-space: nowrap;
}

.decision-created {
  color: #168c71;
  background: #e7f8f2;
}

.decision-updated {
  color: #4f70c9;
  background: #eaf0ff;
}

.decision-unchanged {
  color: #7b859a;
  background: #f0f3f8;
}

.decision-protected {
  color: #b17623;
  background: #fff5e3;
}

.decision-skipped {
  color: #7a8497;
  background: #eef1f6;
}

.report-note {
  display: flex;
  gap: 6px;
  color: #8b94a6;
  font-size: 8.5px;
  line-height: 1.5;
}

:deep(.modal-foot) {
  justify-content: flex-end;
}

.foot-note {
  margin-right: auto;
  color: #9ba3b3;
  font-size: 9px;
}

@media (max-width: 700px) {
  .report-stats {
    grid-template-columns: repeat(3, 1fr);
  }

  .report-role,
  .foot-note {
    display: none;
  }
}
</style>

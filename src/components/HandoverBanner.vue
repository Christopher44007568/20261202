<script setup lang="ts">
import { computed } from 'vue'
import type { LastHandover } from '../types'
import { formatRelativeTime } from '../utils/date'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  handover: LastHandover
}>()

const emit = defineEmits<{
  reapplyView: []
  showRecord: []
}>()

const importedAt = computed(() => formatRelativeTime(props.handover.importedAt))
</script>

<template>
  <section class="handover-banner" data-testid="handover-banner">
    <div class="banner-icon">
      <AppIcon name="swap" :size="17" />
    </div>
    <div class="banner-copy">
      <strong>
        当前工作集已接管来自「{{ handover.sourceRoleName }}」的交接内容
      </strong>
      <span>已恢复其视图状态（最近导入 {{ importedAt }}）</span>
    </div>
    <div class="banner-actions">
      <button
        class="btn btn-success banner-button"
        type="button"
        data-testid="reapply-view"
        @click="emit('reapplyView')"
      >
        <AppIcon name="refresh" :size="14" />
        重新应用交接视图
      </button>
      <button
        class="btn banner-record"
        type="button"
        data-testid="show-import-record"
        @click="emit('showRecord')"
      >
        <AppIcon name="eye" :size="14" />
        导入记录
      </button>
    </div>
  </section>
</template>

<style scoped>
.handover-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 54px;
  padding: 7px 10px 7px 14px;
  border: 1px solid #cfeae3;
  border-radius: 12px;
  background:
    linear-gradient(90deg, rgba(228, 247, 241, 0.94), rgba(242, 251, 248, 0.9));
  box-shadow: 0 4px 14px rgba(19, 120, 99, 0.05);
}

.banner-icon {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border-radius: 9px;
  color: #fff;
  background: linear-gradient(145deg, #22b092, #0a836f);
  box-shadow: 0 5px 14px rgba(13, 144, 121, 0.22);
}

.banner-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.banner-copy strong {
  overflow: hidden;
  color: #155c50;
  font-size: 12px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.banner-copy span {
  color: #608980;
  font-size: 10px;
}

.banner-actions {
  display: flex;
  gap: 7px;
  margin-left: auto;
}

.banner-button {
  min-height: 34px;
  padding: 0 13px;
  font-size: 11px;
}

.banner-record {
  min-height: 34px;
  padding: 0 12px;
  border-color: #d7e7e2;
  color: #42675f;
  background: rgba(255, 255, 255, 0.8);
  font-size: 11px;
}

@media (max-width: 700px) {
  .handover-banner {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .banner-copy {
    flex: 1;
  }

  .banner-actions {
    flex: 1 0 100%;
    margin-left: 44px;
  }
}
</style>

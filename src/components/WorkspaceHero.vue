<script setup lang="ts">
import { computed } from 'vue'
import type { Role, ShiftTask, TaskStatus } from '../types'

const props = defineProps<{
  role: Role
  tasks: ShiftTask[]
  summary: { unfinished: number; notes: number; attachments: number }
}>()

const emit = defineEmits<{
  filterStatus: [status: TaskStatus]
}>()

const shiftLabel = computed(() => {
  if (props.role.shift === 'morning') return '早班'
  if (props.role.shift === 'evening') return '夜班'
  return '自定义工位'
})

const statuses: {
  key: TaskStatus
  label: string
}[] = [
  { key: 'pending', label: '待处理' },
  { key: 'in_progress', label: '进行中' },
  { key: 'blocked', label: '受阻' },
  { key: 'done', label: '已完成' },
]

function statusCount(status: TaskStatus): number {
  return props.tasks.filter((task) => task.status === status).length
}
</script>

<template>
  <section class="workspace-hero panel" :class="`hero-${role.color}`">
    <div class="role-avatar-xl">{{ role.shortName }}</div>
    <div class="role-meta">
      <div class="title-row">
        <h2 data-testid="active-role-name">{{ role.name }}</h2>
        <span class="shift-chip">{{ shiftLabel }}</span>
        <span class="workspace-label">本地角色工作集</span>
      </div>
      <div class="status-row">
        <button
          v-for="status in statuses"
          :key="status.key"
          type="button"
          class="status-chip"
          :class="`chip-${status.key}`"
          @click="emit('filterStatus', status.key)"
        >
          <i></i>
          {{ status.label }}
          <strong>{{ statusCount(status.key) }}</strong>
        </button>
      </div>
    </div>
    <div class="hero-stats">
      <div class="hero-stat">
        <strong data-testid="unfinished-count">{{ summary.unfinished }}</strong>
        <span>未完成事项</span>
      </div>
      <div class="hero-stat">
        <strong data-testid="note-count">{{ summary.notes }}</strong>
        <span>备注</span>
      </div>
      <div class="hero-stat">
        <strong data-testid="attachment-count">{{ summary.attachments }}</strong>
        <span>附件引用</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.workspace-hero {
  display: flex;
  align-items: center;
  gap: 17px;
  min-height: 104px;
  padding: 17px 22px;
  background:
    radial-gradient(circle at 94% 0%, rgba(100, 88, 230, 0.055), transparent 36%),
    rgba(255, 255, 255, 0.94);
}

.role-avatar-xl {
  display: grid;
  width: 60px;
  height: 60px;
  flex: 0 0 60px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #ffc45b, #eda025);
  font-size: 24px;
  font-weight: 750;
  box-shadow:
    0 8px 22px rgba(234, 163, 39, 0.2),
    0 0 0 6px rgba(245, 184, 61, 0.09);
}

.hero-orange .role-avatar-xl {
  background: linear-gradient(145deg, #ffae52, #e87918);
  box-shadow:
    0 8px 22px rgba(232, 121, 24, 0.2),
    0 0 0 6px rgba(240, 139, 38, 0.09);
}

.hero-green .role-avatar-xl {
  background: linear-gradient(145deg, #55ca9f, #15946d);
}

.hero-blue .role-avatar-xl {
  background: linear-gradient(145deg, #6fa9f6, #316ac8);
}

.hero-purple .role-avatar-xl {
  background: linear-gradient(145deg, #ae8df5, #7251d0);
}

.role-meta {
  min-width: 0;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 9px;
}

.title-row h2 {
  color: #262b40;
  font-size: 21px;
  font-weight: 750;
  letter-spacing: 0.01em;
}

.shift-chip {
  padding: 2px 7px;
  border-radius: 5px;
  color: #ed9319;
  background: #fff4df;
  font-size: 10px;
  font-weight: 700;
}

.workspace-label {
  color: #9aa2b6;
  font-size: 11px;
}

.status-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 11px;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 23px;
  padding: 2px 9px;
  border: 0;
  border-radius: 999px;
  color: #707b94;
  background: #f0f4fa;
  font-size: 10px;
  transition: background 0.15s ease;
}

.status-chip:hover {
  background: #e9eef7;
}

.status-chip i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #8e98ad;
}

.status-chip strong {
  color: #525d77;
  font-weight: 700;
}

.chip-pending {
  color: #66728b;
  background: #eef2f8;
}

.chip-in_progress {
  color: #4776c6;
  background: #eaf1ff;
}

.chip-in_progress i {
  background: #4d7edb;
}

.chip-blocked {
  color: #ce5665;
  background: #fff0f2;
}

.chip-blocked i {
  background: #e75768;
}

.chip-done {
  color: #329471;
  background: #e9f8f1;
}

.chip-done i {
  background: #2cad80;
}

.hero-stats {
  display: flex;
  align-self: stretch;
  margin-left: auto;
}

.hero-stat {
  display: grid;
  min-width: 105px;
  padding: 4px 20px;
  place-items: center;
  align-content: center;
  border-left: 1px solid #e7ebf3;
}

.hero-stat strong {
  color: #23283e;
  font-size: 26px;
  font-weight: 650;
  line-height: 1.15;
}

.hero-stat span {
  margin-top: 4px;
  color: #959db0;
  font-size: 10px;
}

@media (max-width: 820px) {
  .workspace-hero {
    flex-wrap: wrap;
  }

  .hero-stats {
    flex: 1 0 100%;
    order: 3;
    margin-left: 0;
    border-top: 1px solid #edf0f5;
  }

  .hero-stat {
    flex: 1;
    min-width: 0;
    padding: 11px 8px 3px;
    border-left: 0;
  }

  .hero-stat + .hero-stat {
    border-left: 1px solid #edf0f5;
  }
}

@media (max-width: 550px) {
  .workspace-label {
    display: none;
  }

  .workspace-hero {
    padding: 14px;
  }

  .role-avatar-xl {
    width: 48px;
    height: 48px;
    flex-basis: 48px;
    font-size: 19px;
  }
}
</style>

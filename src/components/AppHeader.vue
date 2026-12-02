<script setup lang="ts">
import type { Role } from '../types'
import AppIcon from './AppIcon.vue'

defineProps<{
  activeRole: Role
  roles: Role[]
}>()

const emit = defineEmits<{
  switchRole: [roleId: string]
  newRole: []
  demo: []
  import: []
  export: []
}>()

function onRoleChange(event: Event): void {
  emit('switchRole', (event.target as HTMLSelectElement).value)
}
</script>

<template>
  <header class="app-header">
    <div class="brand">
      <div class="brand-mark">
        <AppIcon name="swap" :size="22" />
      </div>
      <div>
        <h1>班次任务交接台</h1>
        <p>SHIFT HANDOVER DESK · 本地交接工作集</p>
      </div>
    </div>

    <div class="role-control" :class="`role-${activeRole.color}`">
      <div class="role-avatar">{{ activeRole.shortName }}</div>
      <div class="role-select-wrap">
        <select
          class="role-select"
          :value="activeRole.id"
          aria-label="切换角色"
          data-testid="role-switcher"
          @change="onRoleChange"
        >
          <option v-for="role in roles" :key="role.id" :value="role.id">
            {{ role.name }}
          </option>
        </select>
        <span class="role-caption">{{ activeRole.name }} · 本地工作集</span>
      </div>
      <AppIcon name="chevron-down" :size="15" class="role-chevron" />
    </div>

    <button
      class="new-role-btn"
      type="button"
      title="新建角色"
      data-testid="new-role"
      @click="emit('newRole')"
    >
      <AppIcon name="plus" :size="14" />
      <span>新建角色</span>
    </button>

    <div class="header-actions">
      <span class="local-badge">
        <i></i>
        数据仅存本机浏览器
      </span>
      <button
        class="btn btn-ghost"
        type="button"
        data-testid="demo-button"
        @click="emit('demo')"
      >
        <AppIcon name="sparkles" :size="15" />
        一键演示
      </button>
      <button
        class="btn btn-ghost"
        type="button"
        data-testid="import-button"
        @click="emit('import')"
      >
        <AppIcon name="upload" :size="15" />
        导入交接包
      </button>
      <button
        class="btn btn-primary export-btn"
        type="button"
        data-testid="export-button"
        @click="emit('export')"
      >
        <AppIcon name="download" :size="15" />
        导出交接包
      </button>
    </div>
  </header>
</template>

<style scoped>
.app-header {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 18px;
  min-height: 65px;
  padding: 10px clamp(18px, 4vw, 58px);
  color: #f2f3ff;
  background:
    radial-gradient(circle at 24% -100%, rgba(116, 100, 238, 0.55), transparent 48%),
    linear-gradient(108deg, #292f74, #1d2359 58%, #181c4b);
  box-shadow: 0 5px 22px rgba(20, 24, 70, 0.22);
}

.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 290px;
}

.brand-mark {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #5d8ef5, #6c5bea);
  box-shadow: 0 6px 20px rgba(84, 120, 239, 0.38);
}

.brand h1 {
  font-size: 19px;
  font-weight: 750;
  letter-spacing: 0.03em;
}

.brand p {
  margin-top: 3px;
  color: rgba(222, 226, 255, 0.6);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.18em;
}

.role-control {
  display: flex;
  align-items: center;
  width: 212px;
  height: 46px;
  padding: 5px 11px 5px 7px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.105);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.role-avatar {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #f7be58, #e99416);
  font-size: 14px;
  font-weight: 750;
  box-shadow: 0 3px 12px rgba(230, 150, 28, 0.3);
}

.role-orange .role-avatar {
  background: linear-gradient(145deg, #ffab50, #e67313);
}

.role-green .role-avatar {
  background: linear-gradient(145deg, #54c99d, #14946c);
}

.role-blue .role-avatar {
  background: linear-gradient(145deg, #6ca7f5, #316bc9);
}

.role-purple .role-avatar {
  background: linear-gradient(145deg, #ab89f5, #7352d1);
}

.role-select-wrap {
  position: relative;
  display: grid;
  width: 140px;
  min-width: 0;
  margin-left: 9px;
}

.role-select {
  width: 100%;
  padding: 0 18px 0 0;
  border: 0;
  outline: none;
  color: #f7f7ff;
  background: transparent;
  font-size: 12px;
  font-weight: 700;
  appearance: none;
  cursor: pointer;
}

.role-select option {
  color: #25294e;
  background: #fff;
}

.role-caption {
  margin-top: 2px;
  overflow: hidden;
  color: rgba(226, 230, 255, 0.58);
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.role-chevron {
  color: rgba(255, 255, 255, 0.62);
}

.new-role-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: -10px;
  padding: 6px;
  border: 0;
  border-radius: 6px;
  color: rgba(235, 236, 255, 0.62);
  background: transparent;
  font-size: 10px;
}

.new-role-btn:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-left: auto;
}

.local-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 30px;
  padding: 0 11px;
  border: 1px solid rgba(137, 206, 193, 0.2);
  border-radius: 999px;
  color: #a8e2d7;
  background: rgba(69, 169, 149, 0.12);
  font-size: 11px;
  white-space: nowrap;
}

.local-badge i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #3fd2af;
  box-shadow: 0 0 0 3px rgba(63, 210, 175, 0.14);
}

.export-btn {
  color: #fff;
  background: linear-gradient(135deg, #7767f2, #624fe0);
}

@media (max-width: 1120px) {
  .brand {
    min-width: 245px;
  }

  .local-badge,
  .new-role-btn {
    display: none;
  }

  .app-header {
    gap: 10px;
  }
}

@media (max-width: 900px) {
  .app-header {
    flex-wrap: wrap;
    min-height: auto;
    padding: 12px 18px;
  }

  .brand {
    min-width: 0;
  }

  .brand p {
    display: none;
  }

  .header-actions {
    flex: 1 0 100%;
    justify-content: flex-end;
  }

  .role-control {
    width: 195px;
  }
}

@media (max-width: 620px) {
  .brand h1 {
    font-size: 16px;
  }

  .brand-mark {
    width: 36px;
    height: 36px;
  }

  .role-control {
    flex: 1;
    width: auto;
  }

  .header-actions {
    gap: 6px;
    overflow-x: auto;
    justify-content: flex-start;
  }

  .header-actions .btn {
    font-size: 11px;
  }
}
</style>

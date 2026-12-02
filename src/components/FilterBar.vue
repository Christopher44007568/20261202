<script setup lang="ts">
import type {
  SortMode,
  StatusFilter,
  TaskPriority,
  ViewMode,
  ViewState,
} from '../types'
import AppIcon from './AppIcon.vue'

defineProps<{
  view: ViewState
  tags: string[]
}>()

const emit = defineEmits<{
  updateView: [patch: Partial<ViewState>]
  newTask: []
}>()

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'unfinished', label: '未完成' },
  { value: 'pending', label: '待处理' },
  { value: 'in_progress', label: '进行中' },
  { value: 'blocked', label: '受阻' },
  { value: 'done', label: '已完成' },
]

const priorityOptions: { value: TaskPriority | 'all'; label: string }[] = [
  { value: 'all', label: '全部优先级' },
  { value: 'urgent', label: '紧急' },
  { value: 'high', label: '高' },
  { value: 'normal', label: '普通' },
  { value: 'low', label: '低' },
]

const sortOptions: { value: SortMode; label: string }[] = [
  { value: 'dueAsc', label: '截止时间优先' },
  { value: 'dueDesc', label: '截止时间倒序' },
  { value: 'updatedDesc', label: '最近更新' },
  { value: 'priorityDesc', label: '优先级优先' },
]

function onSearch(event: Event): void {
  emit('updateView', { query: (event.target as HTMLInputElement).value })
}

function onPriority(event: Event): void {
  emit('updateView', {
    priorityFilter: (event.target as HTMLSelectElement)
      .value as TaskPriority | 'all',
  })
}

function onTag(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  emit('updateView', { tagFilter: value || null })
}

function onSort(event: Event): void {
  emit('updateView', {
    sort: (event.target as HTMLSelectElement).value as SortMode,
  })
}

function setViewMode(viewMode: ViewMode): void {
  emit('updateView', { viewMode })
}
</script>

<template>
  <section class="filter-bar panel" aria-label="工作集筛选">
    <label class="search-wrap">
      <AppIcon name="search" :size="15" />
      <input
        class="search-input"
        type="search"
        :value="view.query"
        placeholder="搜索事项、备注、标签或附件名..."
        aria-label="搜索事项"
        data-testid="search-input"
        @input="onSearch"
      />
    </label>

    <div class="status-tabs" role="group" aria-label="状态筛选">
      <button
        v-for="option in statusOptions"
        :key="option.value"
        type="button"
        class="status-tab"
        :class="{ active: view.statusFilter === option.value }"
        :data-status-filter="option.value"
        @click="emit('updateView', { statusFilter: option.value })"
      >
        {{ option.label }}
      </button>
    </div>

    <select
      class="compact-select"
      :value="view.priorityFilter"
      aria-label="优先级筛选"
      data-testid="priority-filter"
      @change="onPriority"
    >
      <option
        v-for="option in priorityOptions"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </select>

    <select
      class="compact-select tag-select"
      :value="view.tagFilter ?? ''"
      aria-label="标签筛选"
      data-testid="tag-filter"
      @change="onTag"
    >
      <option value="">全部标签</option>
      <option v-for="tag in tags" :key="tag" :value="tag"># {{ tag }}</option>
    </select>

    <select
      class="compact-select sort-select"
      :value="view.sort"
      aria-label="排序方式"
      data-testid="sort-select"
      @change="onSort"
    >
      <option
        v-for="option in sortOptions"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </select>

    <div class="view-switch" role="group" aria-label="视图模式">
      <button
        type="button"
        :class="{ active: view.viewMode === 'board' }"
        title="看板视图"
        aria-label="看板视图"
        data-testid="board-view"
        @click="setViewMode('board')"
      >
        <AppIcon name="list" :size="15" />
      </button>
      <button
        type="button"
        :class="{ active: view.viewMode === 'list' }"
        title="列表视图"
        aria-label="列表视图"
        data-testid="list-view"
        @click="setViewMode('list')"
      >
        <AppIcon name="board" :size="15" />
      </button>
    </div>

    <button
      class="btn btn-primary new-task-btn"
      type="button"
      data-testid="new-task"
      @click="emit('newTask')"
    >
      <AppIcon name="plus" :size="16" />
      新建事项
    </button>
  </section>
</template>

<style scoped>
.filter-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 56px;
  padding: 7px 10px;
}

.search-wrap {
  display: flex;
  align-items: center;
  width: clamp(190px, 23vw, 390px);
  height: 39px;
  gap: 8px;
  padding: 0 11px;
  border: 1px solid #e0e5ef;
  border-radius: 8px;
  color: #9ca5b9;
  background: #fff;
}

.search-wrap:focus-within {
  border-color: #8e83eb;
  box-shadow: 0 0 0 3px rgba(91, 76, 230, 0.1);
}

.search-input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  color: #30364d;
  background: transparent;
  font-size: 11px;
}

.search-input::placeholder {
  color: #aab2c4;
}

.status-tabs {
  display: flex;
  align-items: center;
  padding: 3px;
  border-radius: 8px;
  background: #f2f5fa;
}

.status-tab {
  min-height: 31px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  color: #778198;
  background: transparent;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.status-tab:hover {
  color: #4f5a73;
}

.status-tab.active {
  color: #5545d9;
  background: #fff;
  box-shadow: 0 2px 8px rgba(41, 48, 81, 0.09);
}

.compact-select {
  height: 35px;
  max-width: 100px;
  padding: 0 25px 0 10px;
  border: 1px solid #e2e7ef;
  border-radius: 7px;
  color: #606b83;
  background: #fff;
  font-size: 10px;
  outline: none;
}

.compact-select:focus {
  border-color: #8d82e9;
}

.tag-select,
.sort-select {
  max-width: 106px;
}

.view-switch {
  display: flex;
  height: 35px;
  padding: 3px;
  border-radius: 7px;
  background: #f2f4fa;
}

.view-switch button {
  display: grid;
  width: 28px;
  border: 0;
  border-radius: 5px;
  color: #8a94a9;
  background: transparent;
  place-items: center;
}

.view-switch button.active {
  color: #fff;
  background: linear-gradient(145deg, #6959ed, #4d3dd1);
  box-shadow: 0 3px 8px rgba(87, 72, 224, 0.2);
}

.new-task-btn {
  min-height: 37px;
  margin-left: auto;
  padding: 0 14px;
  font-size: 11px;
}

@media (max-width: 1180px) {
  .filter-bar {
    flex-wrap: wrap;
  }

  .search-wrap {
    flex: 1;
  }

  .new-task-btn {
    margin-left: 0;
  }
}

@media (max-width: 760px) {
  .status-tabs {
    order: 3;
    width: 100%;
    overflow-x: auto;
  }

  .compact-select {
    flex: 1;
    max-width: none;
    min-width: 85px;
  }

  .sort-select {
    display: none;
  }
}
</style>

<script setup lang="ts">
import { ref } from 'vue'
import { store } from '../composables/storeInstance'
import type { Task } from '../types'

const newName = ref('')
const importText = ref('')
const error = ref('')

function isTask(value: unknown): value is Task {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.assignee === 'string' &&
    typeof candidate.resource === 'string' &&
    typeof candidate.start === 'string' &&
    typeof candidate.end === 'string' &&
    Array.isArray(candidate.dependsOn) &&
    candidate.dependsOn.every((item) => typeof item === 'string')
  )
}

function createEmpty(): void {
  const name = newName.value.trim() || `手动版本 ${new Date().toLocaleString('zh-CN')}`
  store.addNewVersion(name, [])
  newName.value = ''
}

function importVersion(): void {
  error.value = ''
  try {
    const parsed = JSON.parse(importText.value) as { name?: unknown; tasks?: unknown }
    const tasks = Array.isArray(parsed.tasks) ? parsed.tasks : []
    if (!tasks.every(isTask)) {
      error.value = '任务字段不完整，需要 id/title/assignee/resource/start/end/dependsOn。'
      return
    }
    const ids = new Set(tasks.map((task) => task.id))
    if (ids.size !== tasks.length) {
      error.value = '任务 id 存在重复。'
      return
    }
    const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : '导入的版本'
    store.addNewVersion(name, tasks)
    importText.value = ''
  } catch {
    error.value = 'JSON 解析失败，请检查格式。'
  }
}

function exportVersion(versionId: string): void {
  const version = store.versions.find((item) => item.id === versionId)
  if (!version) return
  const blob = new Blob([JSON.stringify(version, null, 2)], {
    type: 'application/json'
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${version.name}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

function startRename(versionId: string, current: string): void {
  const name = window.prompt('新版本名称', current)
  if (name && name.trim()) store.renameVersion(versionId, name.trim())
}
</script>

<template>
  <section class="panel">
    <div class="manager-grid">
      <div class="manager-col">
        <h3>已有版本（localStorage）</h3>
        <ul class="version-list">
          <li v-for="version in store.versions" :key="version.id" class="version-item">
            <div>
              <strong>{{ version.name }}</strong>
              <p>{{ version.tasks.length }} 个任务 · {{ version.id }}</p>
            </div>
            <div class="version-actions">
              <button type="button" class="btn btn-small" @click="startRename(version.id, version.name)">
                重命名
              </button>
              <button type="button" class="btn btn-small" @click="exportVersion(version.id)">
                导出
              </button>
              <button
                type="button"
                class="btn btn-small btn-danger"
                @click="store.removeVersion(version.id)"
              >
                删除
              </button>
            </div>
          </li>
        </ul>
        <p v-if="store.versions.length === 0" class="empty">暂无版本，请先新增或导入。</p>

        <div class="inline-form">
          <input v-model="newName" placeholder="新版本名称" />
          <button type="button" class="btn" @click="createEmpty">新增空版本</button>
        </div>
      </div>

      <div class="manager-col">
        <h3>从 JSON 导入</h3>
        <textarea
          v-model="importText"
          rows="14"
          placeholder='{"name":"临时排期","tasks":[{"id":"T-1","title":"任务","assignee":"张三","resource":"设备","start":"2026-12-01","end":"2026-12-02","dependsOn":[]}]}'
        />
        <p v-if="error" class="error-text">{{ error }}</p>
        <button type="button" class="btn btn-accept" @click="importVersion">导入为新版本</button>
      </div>
    </div>
  </section>
</template>

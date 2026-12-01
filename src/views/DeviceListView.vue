<script setup lang="ts">
import { computed, ref } from 'vue'
import DeviceFormModal from '@/components/DeviceFormModal.vue'
import { useInspectionStore } from '@/stores/inspection'
import type { Device } from '@/types'

const store = useInspectionStore()
const showForm = ref(false)
const editing = ref<Device | null>(null)
const keyword = ref('')

const filteredDevices = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  if (!word) {
    return store.devices
  }
  return store.devices.filter((device) =>
    [device.code, device.name, device.location, device.remark]
      .join(' ')
      .toLowerCase()
      .includes(word),
  )
})

function openCreate() {
  editing.value = null
  showForm.value = true
}

function openEdit(device: Device) {
  editing.value = device
  showForm.value = true
}

function onSubmit(payload: {
  id?: string
  code: string
  name: string
  location: string
  remark: string
}) {
  store.saveDevice(payload)
  showForm.value = false
}

function onRemove(device: Device) {
  const childCount = store.stepsOfDevice(device.id).length
  const confirmed = window.confirm(
    `删除设备「${device.name}」将同时删除其 ${childCount} 个检查步骤及关联异常，是否继续？`,
  )
  if (confirmed) {
    store.deleteDevice(device.id)
  }
}

function abnormalCount(deviceId: string): number {
  return store.notes.filter((note) => note.deviceId === deviceId).length
}
</script>

<template>
  <section>
    <div class="kpi">
      <div class="card"><span class="muted">设备总数</span><strong>{{ store.devices.length }}</strong></div>
      <div class="card"><span class="muted">检查步骤</span><strong>{{ store.steps.length }}</strong></div>
      <div class="card"><span class="muted">异常说明</span><strong>{{ store.notes.length }}</strong></div>
      <div class="card"><span class="muted">待同步</span><strong>{{ store.pendingCountQueue }}</strong></div>
    </div>

    <div class="card">
      <div class="row" style="justify-content: space-between; margin-bottom: 12px">
        <h2 style="margin: 0; font-size: 18px">设备清单</h2>
        <div class="row">
          <input
            v-model="keyword"
            placeholder="搜索编号 / 名称 / 位置"
            style="width: 240px"
          />
          <button class="primary" @click="openCreate">新增设备</button>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>编号</th>
            <th>名称 / 位置</th>
            <th>步骤</th>
            <th>异常</th>
            <th style="width: 200px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="device in filteredDevices" :key="device.id">
            <td>{{ device.code }}</td>
            <td>
              <strong>{{ device.name }}</strong>
              <div class="muted" style="font-size: 13px">{{ device.location }}</div>
            </td>
            <td>{{ store.stepsOfDevice(device.id).length }}</td>
            <td>
              <span class="badge" :class="abnormalCount(device.id) ? 'abnormal' : 'normal'">
                {{ abnormalCount(device.id) }} 条
              </span>
            </td>
            <td>
              <div class="row">
                <RouterLink :to="`/devices/${device.id}`">巡检</RouterLink>
                <button @click="openEdit(device)">编辑</button>
                <button class="danger" @click="onRemove(device)">删除</button>
              </div>
            </td>
          </tr>
          <tr v-if="filteredDevices.length === 0">
            <td colspan="5" class="muted" style="text-align: center; padding: 24px">
              暂无设备，点击“新增设备”开始建档。
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <DeviceFormModal
      v-if="showForm"
      :device="editing"
      @submit="onSubmit"
      @close="showForm = false"
    />
  </section>
</template>

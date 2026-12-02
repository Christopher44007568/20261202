<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import ModalShell from './ModalShell.vue'

const emit = defineEmits<{
  close: []
  create: [name: string]
}>()

const name = ref('')
const error = ref('')

function submit(): void {
  if (!name.value.trim()) {
    error.value = '请填写角色名称。'
    return
  }
  emit('create', name.value.trim())
}
</script>

<template>
  <ModalShell
    title="新建本地角色"
    subtitle="每个角色拥有独立工作集与视图状态，数据仍只保存在当前浏览器。"
    width="460px"
    @close="emit('close')"
  >
    <form class="role-form" @submit.prevent="submit">
      <div class="role-illustration">
        <span><AppIcon name="user" :size="24" /></span>
        <div><strong>独立工作集</strong><small>新角色从空白事项开始，可导入交接包恢复工作集</small></div>
      </div>
      <label class="field">
        <span class="field-label">角色名称</span>
        <input
          v-model="name"
          class="text-input"
          type="text"
          maxlength="30"
          placeholder="例如：夜班 · 李宁"
          data-testid="role-name-input"
          autofocus
          @input="error = ''"
        />
      </label>
      <p v-if="error" class="role-error">{{ error }}</p>
    </form>
    <template #footer>
      <button class="btn btn-secondary" type="button" @click="emit('close')">取消</button>
      <button class="btn btn-primary" type="button" data-testid="confirm-create-role" @click="submit">
        <AppIcon name="plus" :size="14" />
        创建角色
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.role-form {
  display: grid;
  gap: 15px;
}

.role-illustration {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px;
  border-radius: 9px;
  background: #f5f6fc;
}

.role-illustration > span {
  display: grid;
  width: 43px;
  height: 43px;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(145deg, #7869ed, #5242d6);
}

.role-illustration div {
  display: grid;
  gap: 3px;
}

.role-illustration strong {
  color: #505971;
  font-size: 11px;
}

.role-illustration small {
  color: #929bad;
  font-size: 9px;
  line-height: 1.45;
}

.role-error {
  color: #c33f50;
  font-size: 9.5px;
}

:deep(.modal-foot) {
  justify-content: flex-end;
}
</style>

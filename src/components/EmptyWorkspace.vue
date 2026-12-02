<script setup lang="ts">
import AppIcon from './AppIcon.vue'

const emit = defineEmits<{
  newTask: []
  import: []
  demo: []
}>()
</script>

<template>
  <section class="empty-workspace" data-testid="empty-workspace">
    <span class="empty-icon"><AppIcon name="package" :size="28" /></span>
    <h2>这个角色的工作集还是空的</h2>
    <p>
      你可以直接新建班次事项，或切换到另一角色导出的
      <code>.json</code> 交接包进行导入；<br />
      交接包会带回未完成事项、备注、附件引用与视图状态，重复导入时保护你已改写的字段。
    </p>
    <div class="empty-actions">
      <button class="btn btn-primary" type="button" data-testid="empty-new-task" @click="emit('newTask')">
        <AppIcon name="plus" :size="15" />
        新建第一个事项
      </button>
      <button class="btn btn-success" type="button" data-testid="empty-import" @click="emit('import')">
        <AppIcon name="upload" :size="15" />
        导入交接包
      </button>
      <button class="btn btn-secondary" type="button" @click="emit('demo')">
        <AppIcon name="sparkles" :size="15" />
        一键体验演示场景
      </button>
    </div>
  </section>
</template>

<style scoped>
.empty-workspace {
  display: grid;
  min-height: 420px;
  padding: 38px 24px;
  place-items: center;
  align-content: center;
  border: 1px dashed #d7deea;
  border-radius: 14px;
  background:
    radial-gradient(circle at 50% 24%, rgba(102, 88, 230, 0.055), transparent 34%),
    rgba(249, 251, 254, 0.82);
  text-align: center;
}

.empty-icon {
  display: grid;
  width: 62px;
  height: 62px;
  margin-bottom: 15px;
  place-items: center;
  border-radius: 16px;
  color: #6554e5;
  background: #eeebff;
  box-shadow: 0 8px 24px rgba(94, 77, 225, 0.1);
}

.empty-workspace h2 {
  color: #333a53;
  font-size: 18px;
  font-weight: 700;
}

.empty-workspace p {
  max-width: 610px;
  margin-top: 10px;
  color: #858fa5;
  font-size: 11px;
  line-height: 1.85;
}

.empty-workspace code {
  padding: 1px 5px;
  border-radius: 4px;
  color: #6055c7;
  background: #eeecfc;
  font-family: "SFMono-Regular", Consolas, monospace;
  font-size: 10px;
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 9px;
  margin-top: 24px;
}

.empty-actions .btn {
  min-height: 41px;
  padding: 0 17px;
}

.empty-actions .btn-success {
  color: #fff;
}

@media (max-width: 600px) {
  .empty-workspace {
    min-height: 390px;
    padding: 28px 16px;
  }

  .empty-workspace p br {
    display: none;
  }
}
</style>

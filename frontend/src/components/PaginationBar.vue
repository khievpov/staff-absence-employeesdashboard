<script setup>
import { computed } from 'vue';

const props = defineProps({ pagination: Object });
const emit = defineEmits(['page', 'limit']);

const range = computed(() => {
  const p = props.pagination;
  if (!p || !p.total) return '0 results';
  const from = (p.page - 1) * p.limit + 1;
  return `${from}–${Math.min(p.page * p.limit, p.total)} of ${p.total}`;
});
</script>

<template>
  <div v-if="pagination" class="pager">
    <span class="sub">{{ range }}</span>
    <div class="controls">
      <select class="input" :value="pagination.limit" @change="emit('limit', Number($event.target.value))">
        <option v-for="n in [10, 25, 50]" :key="n" :value="n">{{ n }} / page</option>
      </select>
      <button class="btn btn-sm" :disabled="pagination.page <= 1" @click="emit('page', pagination.page - 1)">Previous</button>
      <span class="sub">Page {{ pagination.page }} of {{ pagination.pages }}</span>
      <button class="btn btn-sm" :disabled="pagination.page >= pagination.pages" @click="emit('page', pagination.page + 1)">Next</button>
    </div>
  </div>
</template>

<style scoped>
.pager { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--border); flex-wrap: wrap; }
.controls { display: flex; align-items: center; gap: 8px; }
select.input { width: auto; padding: 5px 8px; font-size: 13px; }
</style>

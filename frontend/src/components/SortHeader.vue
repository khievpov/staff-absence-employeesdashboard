<script setup>
const props = defineProps({ field: String, sortBy: String, order: String, numeric: Boolean });
const emit = defineEmits(['sort']);
const toggle = () => emit('sort', props.field, props.sortBy === props.field && props.order === 'asc' ? 'desc' : 'asc');
</script>

<template>
  <th class="sortable" :class="{ num: numeric }" @click="toggle">
    <slot />
    <span v-if="sortBy === field">{{ order === 'asc' ? ' ▲' : ' ▼' }}</span>
  </th>
</template>

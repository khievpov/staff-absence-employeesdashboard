<script setup>
defineProps({ status: String });
</script>

<template>
  <span class="badge" :class="status?.toLowerCase()">{{ status }}</span>
</template>

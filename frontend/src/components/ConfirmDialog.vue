<script setup>
import AppModal from './AppModal.vue';

defineProps({
  title: { type: String, default: 'Are you sure?' },
  message: String,
  confirmText: { type: String, default: 'Delete' },
  busy: Boolean,
});
const emit = defineEmits(['confirm', 'close']);
</script>

<template>
  <AppModal :title="title" width="420px" @close="emit('close')">
    <p style="margin:0">{{ message }}</p>
    <template #footer>
      <button class="btn" @click="emit('close')">Cancel</button>
      <button class="btn btn-danger" :disabled="busy" @click="emit('confirm')">{{ busy ? 'Working…' : confirmText }}</button>
    </template>
  </AppModal>
</template>

<script setup>
import { ref, computed } from 'vue';
import AppModal from './AppModal.vue';
import { api } from '../api/client';
import { formatRange } from '../composables/format';

const props = defineProps({ absence: Object, status: String });
const emit = defineEmits(['close', 'saved']);

const comment = ref('');
const error = ref('');
const saving = ref(false);
const needsComment = computed(() => props.status === 'Rejected');
const label = { Approved: 'Approve', Rejected: 'Reject', Cancelled: 'Cancel request' };

async function submit() {
  error.value = '';
  if (needsComment.value && !comment.value.trim()) {
    error.value = 'Please give a reason for rejecting.';
    return;
  }
  saving.value = true;
  try {
    emit('saved', await api.setAbsenceStatus(props.absence.id, props.status, comment.value));
  } catch (err) {
    error.value = err.details?.comment || err.message;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal :title="`${label[status]}: ${absence.employeeName}`" width="460px" @close="emit('close')">
    <p style="margin-top:0">
      {{ absence.type }} · {{ formatRange(absence.startDate, absence.endDate) }} · {{ absence.days }} day(s)
    </p>
    <div class="field">
      <label>Comment <span v-if="needsComment" class="req">*</span><span v-else class="sub">(optional)</span></label>
      <textarea v-model="comment" rows="3" maxlength="300" class="input" :class="{ invalid: error }" />
      <span v-if="error" class="field-error">{{ error }}</span>
    </div>
    <template #footer>
      <button class="btn" @click="emit('close')">Back</button>
      <button class="btn" :class="status === 'Approved' ? 'btn-primary' : 'btn-danger'" :disabled="saving" @click="submit">
        {{ saving ? 'Saving…' : label[status] }}
      </button>
    </template>
  </AppModal>
</template>

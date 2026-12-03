<script setup>
import { reactive, ref, computed, watch, onMounted } from 'vue';
import AppModal from './AppModal.vue';
import { api } from '../api/client';
import { useMeta } from '../composables/useMeta';
import { todayISO, workingDays } from '../composables/format';

const props = defineProps({ absence: { type: Object, default: null } });
const emit = defineEmits(['close', 'saved']);
const meta = useMeta();

const isEdit = !!props.absence;
const form = reactive({
  employeeId: '', type: '', startDate: todayISO(), endDate: todayISO(),
  halfDay: false, reason: '', medicalCertificate: false,
  ...(props.absence || {}),
});
const employees = ref([]);
const balance = ref(null);
const errors = ref({});
const formError = ref('');
const saving = ref(false);

onMounted(async () => {
  const res = await api.listEmployees({ status: 'Active', limit: 100, sortBy: 'fullName' });
  employees.value = res.data;
});

// Keep end date valid and show the leave balance for the chosen employee.
watch(() => form.startDate, (s) => { if (form.endDate < s) form.endDate = s; });
watch(() => [form.employeeId, form.startDate], async ([id, start]) => {
  balance.value = null;
  if (!id) return;
  try { balance.value = await api.employeeBalance(id, (start || todayISO()).slice(0, 4)); } catch { /* ignore */ }
}, { immediate: true });

const singleDay = computed(() => form.startDate && form.startDate === form.endDate);
watch(singleDay, (v) => { if (!v) form.halfDay = false; });

const days = computed(() => (form.halfDay ? 0.5 : workingDays(form.startDate, form.endDate)));
const certThreshold = computed(() => meta.value?.rules.SICK_CERTIFICATE_AFTER_DAYS ?? 2);
const needsCert = computed(() => form.type === 'Sick Leave' && days.value > certThreshold.value);

// When editing, this request's own days are already counted in the balance.
const remainingAfter = computed(() => {
  if (!balance.value || form.type !== 'Annual Leave') return null;
  const own = isEdit && props.absence.type === 'Annual Leave' ? props.absence.days : 0;
  return balance.value.remaining + own - days.value;
});

function validateClient() {
  const e = {};
  if (!form.employeeId) e.employeeId = 'Select an employee';
  if (!form.type) e.type = 'Select an absence type';
  if (!form.startDate) e.startDate = 'Start date is required';
  if (!form.endDate) e.endDate = 'End date is required';
  else if (form.endDate < form.startDate) e.endDate = 'End date must be on or after the start date';
  if (form.startDate && form.endDate && days.value === 0) e.startDate = 'The selected dates are all weekend days';
  if (form.reason.trim().length < 5) e.reason = 'Reason must be at least 5 characters';
  if (needsCert.value && !form.medicalCertificate) e.medicalCertificate = `Sick leave over ${certThreshold.value} days requires a medical certificate`;
  if (remainingAfter.value !== null && remainingAfter.value < 0) e.type = 'Not enough annual leave balance for these dates';
  errors.value = e;
  return !Object.keys(e).length;
}

async function submit() {
  formError.value = '';
  if (!validateClient()) return;
  saving.value = true;
  const payload = {
    employeeId: Number(form.employeeId), type: form.type, startDate: form.startDate, endDate: form.endDate,
    halfDay: form.halfDay, reason: form.reason, medicalCertificate: form.medicalCertificate,
  };
  try {
    const saved = isEdit ? await api.updateAbsence(props.absence.id, payload) : await api.createAbsence(payload);
    emit('saved', saved);
  } catch (err) {
    errors.value = err.status === 422 ? err.details : {};
    formError.value = err.status === 422 ? 'Please fix the highlighted fields.' : err.message;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal :title="isEdit ? 'Edit absence request' : 'New absence request'" width="640px" @close="emit('close')">
    <form id="absence-form" novalidate @submit.prevent="submit">
      <div v-if="formError" class="alert alert-error" style="margin-bottom:14px">{{ formError }}</div>
      <div class="form-grid">
        <div class="field full">
          <label>Employee <span class="req">*</span></label>
          <select v-model="form.employeeId" class="input" :class="{ invalid: errors.employeeId }" :disabled="isEdit">
            <option value="" disabled>Select employee…</option>
            <option v-for="e in employees" :key="e.id" :value="e.id">{{ e.fullName }} — {{ e.code }} · {{ e.department }}</option>
          </select>
          <span v-if="errors.employeeId" class="field-error">{{ errors.employeeId }}</span>
        </div>
        <div class="field full">
          <label>Absence type <span class="req">*</span></label>
          <select v-model="form.type" class="input" :class="{ invalid: errors.type }">
            <option value="" disabled>Select type…</option>
            <option v-for="t in meta?.absenceTypes" :key="t">{{ t }}</option>
          </select>
          <span v-if="errors.type" class="field-error">{{ errors.type }}</span>
        </div>
        <div class="field">
          <label>Start date <span class="req">*</span></label>
          <input v-model="form.startDate" type="date" class="input" :class="{ invalid: errors.startDate }" />
          <span v-if="errors.startDate" class="field-error">{{ errors.startDate }}</span>
        </div>
        <div class="field">
          <label>End date <span class="req">*</span></label>
          <input v-model="form.endDate" type="date" class="input" :min="form.startDate" :class="{ invalid: errors.endDate }" />
          <span v-if="errors.endDate" class="field-error">{{ errors.endDate }}</span>
        </div>
        <div class="field full">
          <label class="checkbox" :style="{ opacity: singleDay ? 1 : .5 }">
            <input v-model="form.halfDay" type="checkbox" :disabled="!singleDay" /> Half day only
          </label>
          <span v-if="errors.halfDay" class="field-error">{{ errors.halfDay }}</span>
        </div>
        <div class="full summary">
          <span><strong>{{ days }}</strong> working day{{ days === 1 ? '' : 's' }} (weekends excluded)</span>
          <span v-if="balance && form.type === 'Annual Leave'" :class="{ bad: remainingAfter < 0 }">
            Annual leave {{ balance.year }}: {{ balance.used }} used · {{ balance.pending }} pending · quota {{ balance.quota }}
            → <strong>{{ remainingAfter }}</strong> left after this request
          </span>
        </div>
        <div class="field full">
          <label>Reason <span class="req">*</span></label>
          <textarea v-model="form.reason" rows="3" maxlength="500" class="input" :class="{ invalid: errors.reason }" />
          <span v-if="errors.reason" class="field-error">{{ errors.reason }}</span>
        </div>
        <div v-if="form.type === 'Sick Leave'" class="field full">
          <label class="checkbox">
            <input v-model="form.medicalCertificate" type="checkbox" /> Medical certificate provided
          </label>
          <span v-if="errors.medicalCertificate" class="field-error">{{ errors.medicalCertificate }}</span>
          <span v-else-if="needsCert" class="field-hint">Required for sick leave over {{ certThreshold }} working days.</span>
        </div>
      </div>
    </form>
    <template #footer>
      <button class="btn" type="button" @click="emit('close')">Cancel</button>
      <button class="btn btn-primary" type="submit" form="absence-form" :disabled="saving">
        {{ saving ? 'Saving…' : isEdit ? 'Save changes' : 'Submit request' }}
      </button>
    </template>
  </AppModal>
</template>

<style scoped>
.summary { display: flex; flex-direction: column; gap: 4px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; font-size: 13px; }
.summary .bad { color: var(--danger); }
</style>

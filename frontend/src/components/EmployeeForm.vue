<script setup>
import { reactive, ref, onMounted } from 'vue';
import AppModal from './AppModal.vue';
import { api } from '../api/client';
import { useMeta } from '../composables/useMeta';
import { todayISO } from '../composables/format';

const props = defineProps({ employee: { type: Object, default: null } });
const emit = defineEmits(['close', 'saved']);
const meta = useMeta();

const isEdit = !!props.employee;
const form = reactive({
  code: '', fullName: '', email: '', phone: '', department: '', position: '',
  hireDate: todayISO(), annualLeaveQuota: 18, status: 'Active',
  ...(props.employee || {}),
});
const errors = ref({});
const formError = ref('');
const saving = ref(false);

onMounted(async () => {
  if (!isEdit) {
    try { form.code = (await api.nextEmployeeCode()).code; } catch { /* user can type it */ }
  }
});

function validateClient() {
  const e = {};
  if (!/^[A-Za-z]{2,5}-\d{3,6}$/.test(form.code.trim())) e.code = 'Employee code must look like EMP-001';
  if (form.fullName.trim().length < 2) e.fullName = 'Full name must be at least 2 characters';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) e.email = 'Enter a valid email';
  if (form.phone.trim() && !/^[+\d][\d\s-]{5,19}$/.test(form.phone.trim())) e.phone = 'Enter a valid phone number';
  if (!form.department) e.department = 'Department is required';
  if (form.position.trim().length < 2) e.position = 'Position is required';
  if (!form.hireDate) e.hireDate = 'Hire date is required';
  else if (form.hireDate > todayISO()) e.hireDate = 'Hire date cannot be in the future';
  const q = Number(form.annualLeaveQuota);
  if (!Number.isInteger(q) || q < 0 || q > (meta.value?.rules.MAX_ANNUAL_QUOTA ?? 40)) e.annualLeaveQuota = 'Quota must be a whole number from 0 to 40';
  errors.value = e;
  return !Object.keys(e).length;
}

async function submit() {
  formError.value = '';
  if (!validateClient()) return;
  saving.value = true;
  const payload = {
    code: form.code, fullName: form.fullName, email: form.email, phone: form.phone,
    department: form.department, position: form.position, hireDate: form.hireDate,
    annualLeaveQuota: Number(form.annualLeaveQuota), status: form.status,
  };
  try {
    const saved = isEdit ? await api.updateEmployee(props.employee.id, payload) : await api.createEmployee(payload);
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
  <AppModal :title="isEdit ? 'Edit employee' : 'Add employee'" width="640px" @close="emit('close')">
    <form id="employee-form" novalidate @submit.prevent="submit">
      <div v-if="formError" class="alert alert-error" style="margin-bottom:14px">{{ formError }}</div>
      <div class="form-grid">
        <div class="field">
          <label>Employee code <span class="req">*</span></label>
          <input v-model="form.code" class="input" :class="{ invalid: errors.code }" placeholder="EMP-013" />
          <span v-if="errors.code" class="field-error">{{ errors.code }}</span>
        </div>
        <div class="field">
          <label>Full name <span class="req">*</span></label>
          <input v-model="form.fullName" class="input" :class="{ invalid: errors.fullName }" />
          <span v-if="errors.fullName" class="field-error">{{ errors.fullName }}</span>
        </div>
        <div class="field">
          <label>Email <span class="req">*</span></label>
          <input v-model="form.email" type="email" class="input" :class="{ invalid: errors.email }" />
          <span v-if="errors.email" class="field-error">{{ errors.email }}</span>
        </div>
        <div class="field">
          <label>Phone</label>
          <input v-model="form.phone" class="input" :class="{ invalid: errors.phone }" placeholder="+855 12 345 678" />
          <span v-if="errors.phone" class="field-error">{{ errors.phone }}</span>
        </div>
        <div class="field">
          <label>Department <span class="req">*</span></label>
          <select v-model="form.department" class="input" :class="{ invalid: errors.department }">
            <option value="" disabled>Select…</option>
            <option v-for="d in meta?.departments" :key="d">{{ d }}</option>
          </select>
          <span v-if="errors.department" class="field-error">{{ errors.department }}</span>
        </div>
        <div class="field">
          <label>Position <span class="req">*</span></label>
          <input v-model="form.position" class="input" :class="{ invalid: errors.position }" />
          <span v-if="errors.position" class="field-error">{{ errors.position }}</span>
        </div>
        <div class="field">
          <label>Hire date <span class="req">*</span></label>
          <input v-model="form.hireDate" type="date" class="input" :max="todayISO()" :class="{ invalid: errors.hireDate }" />
          <span v-if="errors.hireDate" class="field-error">{{ errors.hireDate }}</span>
        </div>
        <div class="field">
          <label>Annual leave quota (days / year)</label>
          <input v-model="form.annualLeaveQuota" type="number" min="0" max="40" class="input" :class="{ invalid: errors.annualLeaveQuota }" />
          <span v-if="errors.annualLeaveQuota" class="field-error">{{ errors.annualLeaveQuota }}</span>
        </div>
        <div class="field">
          <label>Status</label>
          <select v-model="form.status" class="input">
            <option v-for="s in meta?.employeeStatuses" :key="s">{{ s }}</option>
          </select>
          <span class="field-hint">Inactive employees can't request absences.</span>
        </div>
      </div>
    </form>
    <template #footer>
      <button class="btn" type="button" @click="emit('close')">Cancel</button>
      <button class="btn btn-primary" type="submit" form="employee-form" :disabled="saving">
        {{ saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add employee' }}
      </button>
    </template>
  </AppModal>
</template>

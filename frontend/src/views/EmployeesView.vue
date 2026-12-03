<script setup>
import { reactive, ref, onMounted, watch } from 'vue';
import { api } from '../api/client';
import { useMeta } from '../composables/useMeta';
import { toast } from '../composables/useToast';
import { formatDate, initials, debounce } from '../composables/format';
import StatusBadge from '../components/StatusBadge.vue';
import PaginationBar from '../components/PaginationBar.vue';
import SortHeader from '../components/SortHeader.vue';
import EmployeeForm from '../components/EmployeeForm.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';

const meta = useMeta();
const filters = reactive({ search: '', department: '', status: '', sortBy: 'code', order: 'asc', page: 1, limit: 10 });
const rows = ref([]);
const pagination = ref(null);
const loading = ref(false);
const loadError = ref('');

const editing = ref(undefined);
const deleting = ref(null);
const deleteBusy = ref(false);

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const res = await api.listEmployees(filters);
    rows.value = res.data;
    pagination.value = res.pagination;
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}

const reloadFromFirstPage = () => { filters.page = 1; load(); };
watch(() => filters.search, debounce(reloadFromFirstPage, 300));
watch(() => [filters.department, filters.status], reloadFromFirstPage);

function sort(field, order) { Object.assign(filters, { sortBy: field, order }); load(); }
function setPage(p) { filters.page = p; load(); }
function setLimit(l) { Object.assign(filters, { limit: l, page: 1 }); load(); }

function onSaved(emp) {
  toast(editing.value ? `${emp.fullName} updated` : `${emp.fullName} added`);
  editing.value = undefined;
  load();
}

async function confirmDelete() {
  deleteBusy.value = true;
  try {
    await api.deleteEmployee(deleting.value.id);
    toast(`${deleting.value.fullName} deleted`);
    deleting.value = null;
    if (rows.value.length === 1 && filters.page > 1) filters.page -= 1;
    load();
  } catch (err) {
    toast(err.message, 'error');
    deleting.value = null;
  } finally {
    deleteBusy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1>Employees</h1>
        <p>Staff records and their yearly annual leave quota.</p>
      </div>
      <button class="btn btn-primary" @click="editing = null">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
        Add employee
      </button>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
          <input v-model="filters.search" class="input" placeholder="Search name, code, email, position…" />
        </div>
        <select v-model="filters.department" class="input">
          <option value="">All departments</option>
          <option v-for="d in meta?.departments" :key="d">{{ d }}</option>
        </select>
        <select v-model="filters.status" class="input">
          <option value="">All statuses</option>
          <option v-for="s in meta?.employeeStatuses" :key="s">{{ s }}</option>
        </select>
      </div>

      <div v-if="loadError" class="alert alert-error" style="margin:16px">{{ loadError }}</div>

      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <SortHeader field="code" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Code</SortHeader>
              <SortHeader field="fullName" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Name</SortHeader>
              <SortHeader field="department" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Department</SortHeader>
              <SortHeader field="position" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Position</SortHeader>
              <SortHeader field="hireDate" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Hired</SortHeader>
              <SortHeader field="annualLeaveQuota" numeric :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Leave quota</SortHeader>
              <SortHeader field="status" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Status</SortHeader>
              <th class="num">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in rows" :key="e.id">
              <td class="sub" style="font-weight:500; white-space:nowrap">{{ e.code }}</td>
              <td>
                <div class="person">
                  <span class="avatar">{{ initials(e.fullName) }}</span>
                  <div>
                    <div>{{ e.fullName }}</div>
                    <div class="sub">{{ e.email }}</div>
                  </div>
                </div>
              </td>
              <td>{{ e.department }}</td>
              <td>{{ e.position }}</td>
              <td style="white-space:nowrap">{{ formatDate(e.hireDate) }}</td>
              <td class="num">{{ e.annualLeaveQuota }} days</td>
              <td><StatusBadge :status="e.status" /></td>
              <td class="actions">
                <button class="icon-btn" title="Edit" @click="editing = e">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
                <button class="icon-btn danger" title="Delete" @click="deleting = e">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!loading && !rows.length" class="empty">No employees match your search.</div>
      </div>
      <PaginationBar :pagination="pagination" @page="setPage" @limit="setLimit" />
    </div>

    <EmployeeForm v-if="editing !== undefined" :employee="editing" @close="editing = undefined" @saved="onSaved" />
    <ConfirmDialog v-if="deleting" title="Delete employee?" :busy="deleteBusy"
                   :message="`Delete ${deleting.fullName} (${deleting.code})? Employees with absence history can't be deleted — set them to Inactive instead.`"
                   @close="deleting = null" @confirm="confirmDelete" />
  </div>
</template>

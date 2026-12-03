<script setup>
import { reactive, ref, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api/client';
import { useMeta } from '../composables/useMeta';
import { toast } from '../composables/useToast';
import { formatRange, initials, debounce } from '../composables/format';
import StatusBadge from '../components/StatusBadge.vue';
import PaginationBar from '../components/PaginationBar.vue';
import SortHeader from '../components/SortHeader.vue';
import AbsenceForm from '../components/AbsenceForm.vue';
import StatusDialog from '../components/StatusDialog.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';

const meta = useMeta();
const route = useRoute();

const filters = reactive({
  search: '', type: '', status: route.query.status || '', department: '', from: '', to: '',
  sortBy: 'startDate', order: 'desc', page: 1, limit: 10,
});
const rows = ref([]);
const pagination = ref(null);
const loading = ref(false);
const loadError = ref('');

const editing = ref(undefined); // undefined = closed, null = new, object = edit
const statusChange = ref(null); // { absence, status }
const deleting = ref(null);
const deleteBusy = ref(false);

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const res = await api.listAbsences(filters);
    rows.value = res.data;
    pagination.value = res.pagination;
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}

const reloadFromFirstPage = () => { filters.page = 1; load(); };
const debouncedSearch = debounce(reloadFromFirstPage, 300);
watch(() => filters.search, debouncedSearch);
watch(() => [filters.type, filters.status, filters.department, filters.from, filters.to], reloadFromFirstPage);

function sort(field, order) { Object.assign(filters, { sortBy: field, order }); load(); }
function setPage(p) { filters.page = p; load(); }
function setLimit(l) { Object.assign(filters, { limit: l, page: 1 }); load(); }
function clearFilters() {
  Object.assign(filters, { search: '', type: '', status: '', department: '', from: '', to: '' });
}

function onSaved(row) {
  toast(editing.value ? 'Absence request updated' : `Absence request submitted for ${row.employeeName}`);
  editing.value = undefined;
  load();
}
function onStatusSaved(row) {
  toast(`Request ${row.status.toLowerCase()}`);
  statusChange.value = null;
  load();
}
async function confirmDelete() {
  deleteBusy.value = true;
  try {
    await api.deleteAbsence(deleting.value.id);
    toast('Absence record deleted');
    deleting.value = null;
    if (rows.value.length === 1 && filters.page > 1) filters.page -= 1;
    load();
  } catch (err) {
    toast(err.message, 'error');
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
        <h1>Absences</h1>
        <p>Track, review and approve staff absence requests.</p>
      </div>
      <button class="btn btn-primary" @click="editing = null">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>
        New request
      </button>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
          <input v-model="filters.search" class="input" placeholder="Search name, code, reason…" />
        </div>
        <select v-model="filters.type" class="input">
          <option value="">All types</option>
          <option v-for="t in meta?.absenceTypes" :key="t">{{ t }}</option>
        </select>
        <select v-model="filters.status" class="input">
          <option value="">All statuses</option>
          <option v-for="s in meta?.absenceStatuses" :key="s">{{ s }}</option>
        </select>
        <select v-model="filters.department" class="input">
          <option value="">All departments</option>
          <option v-for="d in meta?.departments" :key="d">{{ d }}</option>
        </select>
        <input v-model="filters.from" type="date" class="input" style="width:auto" title="From" />
        <input v-model="filters.to" type="date" class="input" style="width:auto" title="To" />
        <button class="btn btn-sm" @click="clearFilters">Clear</button>
      </div>

      <div v-if="loadError" class="alert alert-error" style="margin:16px">{{ loadError }}</div>

      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              <SortHeader field="employeeName" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Employee</SortHeader>
              <SortHeader field="type" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Type</SortHeader>
              <SortHeader field="startDate" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Dates</SortHeader>
              <SortHeader field="days" numeric :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Days</SortHeader>
              <th>Reason</th>
              <SortHeader field="status" :sort-by="filters.sortBy" :order="filters.order" @sort="sort">Status</SortHeader>
              <th class="num">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in rows" :key="a.id">
              <td>
                <div class="person">
                  <span class="avatar">{{ initials(a.employeeName) }}</span>
                  <div>
                    <div>{{ a.employeeName }}</div>
                    <div class="sub">{{ a.employeeCode }} · {{ a.department }}</div>
                  </div>
                </div>
              </td>
              <td>
                {{ a.type }}
                <div v-if="a.medicalCertificate" class="sub">Certificate ✓</div>
              </td>
              <td style="white-space:nowrap">{{ formatRange(a.startDate, a.endDate) }}</td>
              <td class="num">{{ a.days }}</td>
              <td class="reason">
                {{ a.reason }}
                <div v-if="a.reviewComment" class="sub">Note: {{ a.reviewComment }}</div>
              </td>
              <td><StatusBadge :status="a.status" /></td>
              <td class="actions">
                <template v-if="a.status === 'Pending'">
                  <button class="icon-btn" title="Approve" @click="statusChange = { absence: a, status: 'Approved' }">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6 9 17l-5-5"/></svg>
                  </button>
                  <button class="icon-btn danger" title="Reject" @click="statusChange = { absence: a, status: 'Rejected' }">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
                  </button>
                </template>
                <button v-if="a.status === 'Pending' || a.status === 'Approved'" class="icon-btn" title="Cancel request"
                        @click="statusChange = { absence: a, status: 'Cancelled' }">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                </button>
                <button class="icon-btn" title="Edit" :disabled="a.status !== 'Pending'" @click="editing = a">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
                <button class="icon-btn danger" :title="a.status === 'Approved' ? 'Cancel it first to delete' : 'Delete'"
                        :disabled="a.status === 'Approved'" @click="deleting = a">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!loading && !rows.length" class="empty">No absences match your filters.</div>
        <div v-if="loading && !rows.length" class="empty">Loading…</div>
      </div>
      <PaginationBar :pagination="pagination" @page="setPage" @limit="setLimit" />
    </div>

    <AbsenceForm v-if="editing !== undefined" :absence="editing" @close="editing = undefined" @saved="onSaved" />
    <StatusDialog v-if="statusChange" :absence="statusChange.absence" :status="statusChange.status"
                  @close="statusChange = null" @saved="onStatusSaved" />
    <ConfirmDialog v-if="deleting" title="Delete absence record?" :busy="deleteBusy"
                   :message="`This permanently removes ${deleting.employeeName}'s ${deleting.type.toLowerCase()} (${formatRange(deleting.startDate, deleting.endDate)}).`"
                   @close="deleting = null" @confirm="confirmDelete" />
  </div>
</template>

<style scoped>
.reason { max-width: 280px; }
</style>

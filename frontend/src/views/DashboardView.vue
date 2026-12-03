<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../api/client';
import { formatDate, formatRange, initials } from '../composables/format';

const stats = ref(null);
const error = ref('');

onMounted(async () => {
  try { stats.value = await api.dashboard(); } catch (err) { error.value = err.message; }
});

const maxMonthly = computed(() => Math.max(1, ...(stats.value?.monthly.map((m) => m.days) || [])));
const maxType = computed(() => Math.max(1, ...(stats.value?.byType.map((t) => t.days) || [])));
const maxDept = computed(() => Math.max(1, ...(stats.value?.byDepartment.map((d) => d.days) || [])));
</script>

<template>
  <div>
    <div class="page-header">
      <div>
        <h1>Dashboard</h1>
        <p v-if="stats">Overview for {{ formatDate(stats.today) }}</p>
      </div>
      <RouterLink to="/absences" class="btn btn-primary" style="text-decoration:none">Manage absences</RouterLink>
    </div>

    <div v-if="error" class="alert alert-error">{{ error }}</div>

    <template v-if="stats">
      <section class="kpis">
        <div class="card kpi">
          <span class="label">Active employees</span>
          <strong>{{ stats.totals.activeEmployees }}</strong>
          <span class="sub">of {{ stats.totals.employees }} total</span>
        </div>
        <div class="card kpi">
          <span class="label">Out today</span>
          <strong>{{ stats.totals.outToday }}</strong>
          <span class="sub">{{ stats.totals.absenceRateToday }}% of active staff</span>
        </div>
        <RouterLink :to="{ path: '/absences', query: { status: 'Pending' } }" class="card kpi link">
          <span class="label">Pending requests</span>
          <strong :class="{ warn: stats.totals.pendingRequests }">{{ stats.totals.pendingRequests }}</strong>
          <span class="sub">Awaiting review →</span>
        </RouterLink>
        <div class="card kpi">
          <span class="label">Approved days this year</span>
          <strong>{{ stats.totals.approvedDaysThisYear }}</strong>
          <span class="sub">working days</span>
        </div>
      </section>

      <section class="grid">
        <div class="card panel">
          <h2>Out of office today</h2>
          <ul v-if="stats.outToday.length" class="people">
            <li v-for="a in stats.outToday" :key="a.id">
              <span class="avatar">{{ initials(a.employeeName) }}</span>
              <div class="grow">
                <div>{{ a.employeeName }}</div>
                <div class="sub">{{ a.department }} · {{ a.type }}</div>
              </div>
              <span class="sub">until {{ formatDate(a.endDate) }}</span>
            </li>
          </ul>
          <p v-else class="sub">Everyone is in today.</p>
        </div>

        <div class="card panel">
          <h2>Starting in the next 7 days</h2>
          <ul v-if="stats.upcoming.length" class="people">
            <li v-for="a in stats.upcoming" :key="a.id">
              <span class="avatar">{{ initials(a.employeeName) }}</span>
              <div class="grow">
                <div>{{ a.employeeName }}</div>
                <div class="sub">{{ a.type }}</div>
              </div>
              <span class="sub">{{ formatRange(a.startDate, a.endDate) }}</span>
            </li>
          </ul>
          <p v-else class="sub">No approved absences coming up.</p>
        </div>

        <div class="card panel">
          <h2>Approved absence days · last 6 months</h2>
          <div class="columns">
            <div v-for="m in stats.monthly" :key="m.month" class="col">
              <span class="val">{{ m.days }}</span>
              <div class="bar-v" :style="{ height: `${(m.days / maxMonthly) * 120}px` }" />
              <span class="sub">{{ m.label }}</span>
            </div>
          </div>
        </div>

        <div class="card panel">
          <h2>By absence type · this year</h2>
          <div v-if="stats.byType.length" class="hbars">
            <div v-for="t in stats.byType" :key="t.type" class="hrow">
              <span class="name">{{ t.type }}</span>
              <div class="track"><div class="fill" :style="{ width: `${(t.days / maxType) * 100}%` }" /></div>
              <span class="val">{{ t.days }}</span>
            </div>
          </div>
          <p v-else class="sub">No approved absences yet this year.</p>
        </div>

        <div class="card panel wide">
          <h2>By department · this year</h2>
          <div class="hbars">
            <div v-for="d in stats.byDepartment" :key="d.department" class="hrow">
              <span class="name">{{ d.department }}</span>
              <div class="track"><div class="fill" :style="{ width: `${(d.days / maxDept) * 100}%` }" /></div>
              <span class="val">{{ d.days }}</span>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin-bottom: 16px; }
.kpi { padding: 18px 20px; display: flex; flex-direction: column; gap: 4px; text-decoration: none; }
.kpi.link:hover { border-color: var(--accent); }
.kpi .label { color: var(--muted); font-size: 13px; font-weight: 500; }
.kpi strong { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi strong.warn { color: var(--warn); }

.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.panel { padding: 18px 20px; }
.panel.wide { grid-column: 1 / -1; }
.panel h2 { font-size: 14px; margin-bottom: 14px; }

.people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.people li { display: flex; align-items: center; gap: 10px; }
.grow { flex: 1; min-width: 0; }

.columns { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; height: 170px; }
.col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.bar-v { width: 100%; max-width: 42px; min-height: 2px; background: var(--accent); border-radius: 4px 4px 0 0; }
.col .val { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }

.hbars { display: flex; flex-direction: column; gap: 10px; }
.hrow { display: grid; grid-template-columns: 150px 1fr 36px; align-items: center; gap: 10px; font-size: 13px; }
.track { height: 10px; background: var(--neutral-soft); border-radius: 999px; overflow: hidden; }
.fill { height: 100%; background: var(--accent); border-radius: 999px; }
.hrow .val { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }

@media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
@media (max-width: 480px) { .hrow { grid-template-columns: 110px 1fr 30px; } }
</style>

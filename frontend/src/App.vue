<script setup>
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import ToastHost from './components/ToastHost.vue';

const route = useRoute();
const navOpen = ref(false);
watch(() => route.fullPath, () => { navOpen.value = false; });
</script>

<template>
  <div class="layout">
    <aside class="sidebar" :class="{ open: navOpen }">
      <div class="brand">
        <span class="logo">SA</span>
        <div>
          <strong>Staff Absence</strong>
          <small>Management</small>
        </div>
      </div>
      <nav>
        <RouterLink to="/" class="nav-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
          Dashboard
        </RouterLink>
        <RouterLink to="/absences" class="nav-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          Absences
        </RouterLink>
        <RouterLink to="/employees" class="nav-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          Employees
        </RouterLink>
      </nav>
    </aside>

    <div class="main">
      <header class="topbar">
        <button class="icon-btn menu" aria-label="Menu" @click="navOpen = !navOpen">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>
        <span class="crumb">{{ route.meta.title }}</span>
      </header>
      <main class="content">
        <RouterView />
      </main>
    </div>
    <ToastHost />
  </div>
</template>

<style scoped>
.layout { display: flex; min-height: 100vh; }
.sidebar {
  width: 232px; background: var(--sidebar); color: var(--sidebar-text);
  padding: 20px 14px; position: sticky; top: 0; height: 100vh; flex-shrink: 0;
}
.brand { display: flex; align-items: center; gap: 10px; padding: 0 8px 24px; }
.brand strong { color: #fff; display: block; font-size: 15px; }
.brand small { font-size: 12px; }
.logo {
  width: 34px; height: 34px; border-radius: 8px; background: var(--accent); color: #fff;
  display: grid; place-items: center; font-weight: 700; font-size: 13px;
}
nav { display: flex; flex-direction: column; gap: 2px; }
.nav-link {
  display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 8px;
  text-decoration: none; font-weight: 500; transition: background .15s, color .15s;
}
.nav-link:hover { background: rgba(255, 255, 255, .06); color: #fff; }
.nav-link.router-link-exact-active { background: rgba(255, 255, 255, .1); color: #fff; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topbar {
  height: 56px; display: flex; align-items: center; gap: 10px; padding: 0 28px;
  background: var(--surface); border-bottom: 1px solid var(--border);
}
.crumb { font-weight: 600; }
.menu { display: none; }
.content { padding: 28px; max-width: 1320px; width: 100%; }

@media (max-width: 860px) {
  .sidebar { position: fixed; z-index: 40; transform: translateX(-100%); transition: transform .2s; }
  .sidebar.open { transform: none; box-shadow: 4px 0 24px rgba(0, 0, 0, .2); }
  .menu { display: inline-flex; }
  .topbar, .content { padding-left: 16px; padding-right: 16px; }
}
</style>

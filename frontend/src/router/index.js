import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from '../views/DashboardView.vue';
import AbsencesView from '../views/AbsencesView.vue';
import EmployeesView from '../views/EmployeesView.vue';

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: DashboardView, meta: { title: 'Dashboard' } },
    { path: '/absences', name: 'absences', component: AbsencesView, meta: { title: 'Absences' } },
    { path: '/employees', name: 'employees', component: EmployeesView, meta: { title: 'Employees' } },
  ],
});

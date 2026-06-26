import { createRouter, createWebHashHistory } from 'vue-router';

// Hash history: extension pages are served from a static file, so there is no
// server to handle history-mode deep links.
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'status', component: () => import('./pages/StatusPage.vue') },
    { path: '/settings', name: 'settings', component: () => import('./pages/SettingsPage.vue') },
    { path: '/cache', name: 'cache', component: () => import('./pages/CachePage.vue') },
    { path: '/log', name: 'log', component: () => import('./pages/LogPage.vue') },
  ],
});

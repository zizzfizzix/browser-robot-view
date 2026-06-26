<script setup lang="ts">
import { useRoute } from 'vue-router';

const route = useRoute();

const tabs = [
  { label: 'Status', icon: 'i-lucide-radar', to: '/' },
  { label: 'Settings', icon: 'i-lucide-settings', to: '/settings' },
  { label: 'Cache', icon: 'i-lucide-database', to: '/cache' },
  { label: 'Log', icon: 'i-lucide-list', to: '/log' },
];
</script>

<template>
  <UApp>
    <div class="flex h-screen flex-col bg-default text-default">
      <header class="border-b border-default px-3 py-2">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-bot" class="size-5 text-primary" />
          <span class="font-semibold">Robot View</span>
        </div>
      </header>

      <nav class="flex border-b border-default text-sm">
        <RouterLink
          v-for="tab in tabs"
          :key="tab.to"
          :to="tab.to"
          class="flex-1 px-2 py-2 text-center transition-colors"
          :class="
            route.path === tab.to
              ? 'border-b-2 border-primary text-primary'
              : 'text-muted hover:text-default'
          "
        >
          <UIcon :name="tab.icon" class="mr-1 inline size-4 align-text-bottom" />
          {{ tab.label }}
        </RouterLink>
      </nav>

      <main class="flex-1 overflow-y-auto p-3">
        <RouterView />
      </main>
    </div>
  </UApp>
</template>

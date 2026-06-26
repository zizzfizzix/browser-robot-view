<script setup lang="ts">
import { usePanel } from '@/composables/usePanel';

const { blockLog, clearLog } = usePanel();

function download() {
  const blob = new Blob([JSON.stringify(blockLog.value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `robot-view-blocklog-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

const time = (ts: number) => new Date(ts).toLocaleTimeString();
const path = (url: string) => {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
};
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h2 class="text-sm font-medium">Blocked ({{ blockLog.length }})</h2>
      <div class="flex gap-1">
        <UButton
          size="xs"
          variant="ghost"
          icon="i-lucide-download"
          :disabled="blockLog.length === 0"
          @click="download"
        >
          Export
        </UButton>
        <UButton
          size="xs"
          variant="ghost"
          color="error"
          icon="i-lucide-trash-2"
          :disabled="blockLog.length === 0"
          @click="clearLog"
        >
          Clear
        </UButton>
      </div>
    </div>

    <p v-if="blockLog.length === 0" class="text-sm text-muted">
      Nothing blocked yet. Reload an inspected page to see disallowed requests here.
    </p>

    <ul class="space-y-1.5">
      <li v-for="e in blockLog" :key="e.id" class="rounded-md border border-default p-2 text-xs">
        <div class="flex items-center gap-1.5">
          <UBadge size="sm" variant="subtle" color="neutral">{{ e.resourceType }}</UBadge>
          <span class="text-muted">{{ e.method }}</span>
          <span class="ml-auto tabular-nums text-muted">{{ time(e.ts) }}</span>
        </div>
        <p class="mt-1 truncate font-mono" :title="e.url">{{ path(e.url) }}</p>
        <p class="mt-0.5 text-muted">
          <span class="text-muted">{{ e.origin }}</span>
          · {{ e.reason }}<template v-if="e.line"> · line {{ e.line }}</template>
        </p>
      </li>
    </ul>
  </div>
</template>

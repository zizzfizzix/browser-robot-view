<script setup lang="ts">
import { ref } from 'vue';
import { usePanel } from '@/composables/usePanel';

const { cache, refreshCache, removeCache, overrideCache } = usePanel();

const showOverride = ref(false);
const overrideOrigin = ref('');
const overrideBody = ref('User-agent: *\nDisallow: /');

function submitOverride() {
  const origin = overrideOrigin.value.trim();
  if (!origin) return;
  try {
    overrideCache(new URL(origin).origin, overrideBody.value);
    showOverride.value = false;
    overrideOrigin.value = '';
  } catch {
    /* invalid origin */
  }
}

const policyColor = (p: string) =>
  p === 'block' ? 'error' : p === 'allow' ? 'success' : 'info';

function remaining(ms: number): string {
  if (ms <= 0) return 'expired';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex items-center justify-between">
      <h2 class="text-sm font-medium">Cached origins ({{ cache.length }})</h2>
      <UButton size="xs" icon="i-lucide-plus" variant="soft" @click="showOverride = true">
        Override
      </UButton>
    </div>

    <p v-if="cache.length === 0" class="text-sm text-muted">
      No robots.txt fetched yet. Inspect a page to populate the cache.
    </p>

    <div v-for="e in cache" :key="e.origin" class="rounded-lg border border-default p-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="truncate text-sm font-medium">{{ e.origin }}</span>
        <div class="flex shrink-0 items-center gap-1">
          <UButton
            size="xs"
            variant="ghost"
            icon="i-lucide-refresh-cw"
            title="Re-fetch"
            @click="refreshCache(e.origin)"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            icon="i-lucide-trash-2"
            title="Remove"
            @click="removeCache(e.origin)"
          />
        </div>
      </div>
      <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        <UBadge size="sm" :color="policyColor(e.policy)" variant="subtle">{{ e.policy }}</UBadge>
        <UBadge v-if="e.isOverride" size="sm" color="warning" variant="subtle">override</UBadge>
        <span v-if="e.status" class="text-muted">HTTP {{ e.status }}</span>
        <span class="text-muted">· expires in {{ remaining(e.remainingMs) }}</span>
      </div>
    </div>

    <UModal v-model:open="showOverride" title="Pin a robots.txt body">
      <template #body>
        <div class="space-y-3">
          <UFormField label="Origin">
            <UInput v-model="overrideOrigin" placeholder="https://example.com" class="w-full" />
          </UFormField>
          <UFormField label="robots.txt body">
            <UTextarea v-model="overrideBody" :rows="8" class="w-full font-mono text-xs" />
          </UFormField>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="showOverride = false">Cancel</UButton>
            <UButton @click="submitOverride">Save override</UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { usePanel } from '@/composables/usePanel';
import { useSettings } from '@/composables/useSettings';
import { CRAWLERS, CUSTOM_CRAWLER_ID } from '@/utils/crawlers';

const { activeTab, blockLog, connected, reload } = usePanel();
const settings = useSettings();

const crawlerOptions = [
  ...CRAWLERS.map((c) => ({ label: `${c.label}`, value: c.id })),
  { label: 'Custom…', value: CUSTOM_CRAWLER_ID },
];

const isInspectable = computed(() => /^https?:\/\//.test(activeTab.value?.url ?? ''));
const uniqueOrigins = computed(() => new Set(blockLog.value.map((e) => e.origin)).size);
</script>

<template>
  <div class="space-y-4">
    <!-- Connection / enabled -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2 text-xs">
        <span
          class="size-2 rounded-full"
          :class="connected ? 'bg-green-500' : 'bg-amber-500'"
        />
        <span class="text-muted">{{ connected ? 'Inspecting' : 'Reconnecting…' }}</span>
      </div>
      <USwitch v-model="settings.enabled" label="Enabled" />
    </div>

    <!-- Active tab -->
    <UCard v-if="isInspectable" :ui="{ body: 'p-3' }">
      <div class="flex items-start gap-2">
        <img
          v-if="activeTab?.favIconUrl"
          :src="activeTab.favIconUrl"
          alt=""
          class="mt-0.5 size-4 shrink-0"
        />
        <div class="min-w-0">
          <p class="truncate text-sm font-medium">{{ activeTab?.title || 'Untitled' }}</p>
          <p class="truncate text-xs text-muted">{{ activeTab?.url }}</p>
        </div>
      </div>
    </UCard>
    <UAlert
      v-else
      icon="i-lucide-info"
      color="neutral"
      variant="subtle"
      title="No page to inspect"
      description="Navigate the current tab to an http(s) page to enforce robots.txt."
    />

    <!-- Crawler -->
    <UFormField label="Crawl as" help="The user-agent robots.txt rules are matched against.">
      <USelect v-model="settings.crawlerId" :items="crawlerOptions" class="w-full" />
    </UFormField>

    <!-- Reload -->
    <UButton
      block
      icon="i-lucide-rotate-cw"
      :disabled="!isInspectable || !settings.enabled"
      @click="reload"
    >
      Reload with constraints
    </UButton>

    <!-- Summary -->
    <div class="grid grid-cols-2 gap-2">
      <div class="rounded-lg border border-default p-3 text-center">
        <p class="text-2xl font-semibold">{{ blockLog.length }}</p>
        <p class="text-xs text-muted">blocked requests</p>
      </div>
      <div class="rounded-lg border border-default p-3 text-center">
        <p class="text-2xl font-semibold">{{ uniqueOrigins }}</p>
        <p class="text-xs text-muted">origins affected</p>
      </div>
    </div>

    <p v-if="!settings.enabled" class="text-center text-xs text-muted">
      Robot View is disabled — nothing is being blocked.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSettings } from '@/composables/useSettings';
import { CRAWLERS, CUSTOM_CRAWLER_ID } from '@/utils/crawlers';

const settings = useSettings();

const crawlerOptions = [
  ...CRAWLERS.map((c) => ({ label: `${c.label} · ${c.category}`, value: c.id })),
  { label: 'Custom…', value: CUSTOM_CRAWLER_ID },
];

const blockModeOptions = [
  { label: 'Smart (type-appropriate stand-ins)', value: 'smart' },
  { label: 'Block page (403) for everything', value: '403' },
  { label: 'No content (204) — cancel', value: '204' },
  { label: 'Hard block — cancel', value: 'block' },
];

const isCustom = computed(() => settings.value.crawlerId === CUSTOM_CRAWLER_ID);

const ttlHours = computed({
  get: () => Math.round(settings.value.cacheTtlMs / 3_600_000),
  set: (h: number) => (settings.value.cacheTtlMs = Math.max(1, h || 1) * 3_600_000),
});
</script>

<template>
  <div class="space-y-5">
    <UFormField label="Enabled" help="Master switch; when off nothing is blocked.">
      <USwitch v-model="settings.enabled" />
    </UFormField>

    <UFormField label="Crawler" help="Which crawler's view of robots.txt to simulate.">
      <USelect v-model="settings.crawlerId" :items="crawlerOptions" class="w-full" />
    </UFormField>

    <template v-if="isCustom">
      <UFormField label="Custom token" help="Product token matched against robots.txt groups.">
        <UInput v-model="settings.customToken" placeholder="MyBot" class="w-full" />
      </UFormField>
      <UFormField label="Custom User-Agent" help="Sent only if UA spoofing is on.">
        <UInput v-model="settings.customUa" placeholder="MyBot/1.0" class="w-full" />
      </UFormField>
    </template>

    <UFormField label="Block mode" help="How disallowed requests are enforced.">
      <USelect v-model="settings.blockMode" :items="blockModeOptions" class="w-full" />
    </UFormField>

    <div class="space-y-2">
      <UFormField label="Spoof User-Agent header">
        <USwitch v-model="settings.spoofUaHeader" />
      </UFormField>
      <UAlert
        v-if="settings.spoofUaHeader"
        icon="i-lucide-triangle-alert"
        color="warning"
        variant="subtle"
        title="May trigger bot protection"
        description="Some WAFs block requests carrying a spoofed crawler UA, which can invalidate the test. Matching always uses the crawler token regardless of this toggle."
      />
    </div>

    <UFormField
      label="Auto-reload once"
      help="Reload the tab a single time when rules for a freshly-seen origin are installed."
    >
      <USwitch v-model="settings.autoReload" />
    </UFormField>

    <UFormField label="Cache TTL (hours)" help="How long a fetched robots.txt is reused.">
      <UInput v-model.number="ttlHours" type="number" min="1" class="w-full" />
    </UFormField>
  </div>
</template>

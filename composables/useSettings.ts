import { ref, toRaw, watch } from 'vue';
import { DEFAULT_SETTINGS, settingsItem, type Settings } from '@/utils/settings';

// Two-way reactive binding to the persisted settings, shared across pages.
const settings = ref<Settings>({ ...DEFAULT_SETTINGS });
let started = false;
let applyingExternal = false;

function start() {
  if (started) return;
  started = true;

  void settingsItem.getValue().then((v) => {
    applyingExternal = true;
    settings.value = v;
  });
  settingsItem.watch((v) => {
    applyingExternal = true;
    settings.value = v ?? DEFAULT_SETTINGS;
  });

  watch(
    settings,
    (v) => {
      // Skip persisting changes that originated from storage itself.
      if (applyingExternal) {
        applyingExternal = false;
        return;
      }
      void settingsItem.setValue(structuredClone(toRaw(v)));
    },
    { deep: true },
  );
}

export function useSettings() {
  start();
  return settings;
}

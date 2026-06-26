import { defineConfig } from 'wxt';
import ui from '@nuxt/ui/vite';

// See https://wxt.dev/api/config
export default defineConfig({
  modules: ['@wxt-dev/module-vue'],

  manifest: ({ browser }) => ({
    name: 'Robot View',
    description:
      'Browse a site the way a crawler sees it — enforce and inspect robots.txt as Googlebot, Bingbot, GPTBot and more.',
    // Permissions: storage (settings/cache/log), tabs + webNavigation (follow the
    // inspected tab and warm robots before paint), DNR (the only MV3-legal block
    // mechanism on Chrome) + feedback (matched-rule debugging), webRequest
    // (non-blocking observation to recompute decisions and discover origins).
    permissions: [
      'storage',
      'tabs',
      'webNavigation',
      'declarativeNetRequest',
      'declarativeNetRequestFeedback',
      'webRequest',
    ],
    // Needed to fetch cross-origin robots.txt and to use DNR `redirect`.
    host_permissions: ['<all_urls>'],
    // Empty action so the toolbar icon exists; opening the side panel on click is
    // wired in the background. A side panel and default_popup are mutually exclusive.
    action: {},
    // Stand-in bodies the DNR `redirect` smart-block points at.
    web_accessible_resources: [
      { resources: ['blocked/*'], matches: ['<all_urls>'] },
    ],
    // Firefox uses sidebar_action (not chrome.sidePanel) and needs an explicit id.
    ...(browser === 'firefox'
      ? {
          sidebar_action: {
            default_title: 'Robot View',
            default_panel: 'sidepanel.html',
          },
          browser_specific_settings: {
            gecko: {
              id: 'robot-view@zizzfizzix.dev',
              // The extension sends no data anywhere; required for new AMO listings.
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : {}),
  }),

  vite: () => ({
    plugins: [ui()],
  }),
});

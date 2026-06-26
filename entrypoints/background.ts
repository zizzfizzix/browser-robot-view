export default defineBackground(() => {
  // Toolbar icon toggles the side panel.
  if (import.meta.env.FIREFOX) {
    // Firefox: the action click toggles the sidebar.
    browser.browserAction?.onClicked.addListener(() => {
      browser.sidebarAction.toggle();
    });
  } else {
    // Chromium: open the side panel when the action icon is clicked.
    browser.sidePanel
      ?.setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err) => console.error('[robot-view] setPanelBehavior failed', err));
  }

  // Full inspection-session orchestration (port gate, webRequest observation,
  // webNavigation warming, DNR rule compilation) is added in a later step.
});

export default defineAppConfig({
  ui: {
    colors: {
      primary: 'indigo',
      neutral: 'slate',
    },
  },
  // Icons we use are registered offline into Iconify's store in sidepanel/main.ts
  // (addCollection of the generated Lucide subset), so nothing hits the Iconify API.
});

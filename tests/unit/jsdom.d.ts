// jsdom has no types of its own here, and only tests/unit/narrowScreen.test.ts uses it (item 2f3).
// Without this, `tsc --noEmit` (npm run build, and so the browser tests) failed since that item.
declare module 'jsdom';

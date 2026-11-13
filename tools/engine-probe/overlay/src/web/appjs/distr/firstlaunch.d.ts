// parity overlay: types for firstlaunch.js, for the unit tests (tests/unit/firstLaunch.test.ts)
export function firstLaunchSetupSkipped(options?: { requested?: string | null; webdriver?: boolean }): boolean;
export function firstLaunchSetupSkippedOf(win: any): boolean;
export function firstLaunchEnvironment(skipped: boolean): Record<string, string>;

// SPDX-License-Identifier: GPL-3.0-only
// parity overlay (item 7d of docs/PARIDADE.md): "Getting started", the dialog the desktop app shows at its first start
// (FirstLaunchSetupDialog: the theme, then the Learn section behind the dialog), shown by the web at the first visit.
// The app decides, as the desktop does, by [application] hasCompletedFirstLaunchSetup in its MuseScore4.ini, kept in
// the browser. The page can leave it out of one visit, without writing anything, so that a real first visit still
// shows it:
//   ?firstlaunch=0  leaves it out (the scripts that drive a browser without automation, as the Android emulator's)
//   ?firstlaunch=1  shows it, also in a browser driven by a script (tools/engine-probe/keys/firstlaunch-check.mjs)
//   neither         shows it, except in a browser driven by a script (navigator.webdriver): the many scripts of
//                   tools/engine-probe/keys start with a new profile, and a dialog over the page would stop them
export function firstLaunchSetupSkipped({ requested = null, webdriver = false } = {}) {
  if (requested === '0') return true;
  if (requested === '1') return false;
  return webdriver === true;
}

export function firstLaunchSetupSkippedOf(win) {
  let requested = null;
  try {
    requested = new URLSearchParams(win.location?.search ?? '').get('firstlaunch');
  } catch {
    requested = null;
  }
  return firstLaunchSetupSkipped({ requested, webdriver: win.navigator?.webdriver === true });
}

// The environment variable the app reads (AppShellConfiguration::hasCompletedFirstLaunchSetup)
export function firstLaunchEnvironment(skipped) {
  return skipped ? { NOTAVIA_FIRST_LAUNCH_SETUP: 'skip' } : {};
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  firstLaunchEnvironment,
  firstLaunchSetupSkipped,
  firstLaunchSetupSkippedOf,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/firstlaunch.js';

// Item 7d: "Getting started", the desktop's dialog of the first start (FirstLaunchSetupDialog), at the first visit.
// In the browser, against the real app: tools/engine-probe/keys/firstlaunch-check.mjs.
const APPSHELL = 'tools/engine-probe/overlay/src/web/appshell';
const read = (path: string) => readFileSync(path, 'utf8');
const win = (search: string, webdriver = false) => ({ location: { search }, navigator: { webdriver } });

describe('"Getting started" at the first visit (item 7d)', () => {
  it('is shown to a person, and left out of a browser driven by a script unless the address asks for it', () => {
    expect(firstLaunchSetupSkipped({})).toBe(false);
    expect(firstLaunchSetupSkipped({ webdriver: true })).toBe(true);
    expect(firstLaunchSetupSkipped({ requested: '1', webdriver: true })).toBe(false);
    expect(firstLaunchSetupSkipped({ requested: '0' })).toBe(true);
    expect(firstLaunchSetupSkippedOf(win(''))).toBe(false);
    expect(firstLaunchSetupSkippedOf(win('', true))).toBe(true);
    expect(firstLaunchSetupSkippedOf(win('?scale=1.5&firstlaunch=1', true))).toBe(false);
    expect(firstLaunchSetupSkippedOf(win('?firstlaunch=0'))).toBe(true);
    expect(firstLaunchSetupSkippedOf({})).toBe(false);
  });

  it('tells the app only when it is left out', () => {
    expect(firstLaunchEnvironment(true)).toEqual({ NOTAVIA_FIRST_LAUNCH_SETUP: 'skip' });
    expect(firstLaunchEnvironment(false)).toEqual({});
    const page = read('tools/engine-probe/site/index.html');
    expect(page).toContain('...firstLaunchEnvironment(firstLaunchSetupSkippedOf(window))');
    expect(read('tools/engine-probe/overlay/src/web/appjs/install.js')).toContain('/distr/firstlaunch.js');
  });

  it('reads the desktop\'s setting, which the dialog sets when it is finished or closed', () => {
    const config = read(`${APPSHELL}/internal/appshellconfiguration.cpp`);
    expect(config).toContain('qgetenv("NOTAVIA_FIRST_LAUNCH_SETUP") == "skip"');
    expect(config).toContain('return settings()->value(HAS_COMPLETED_FIRST_LAUNCH_SETUP).toBool();');
    const model = read(`${APPSHELL}/view/firstlaunchsetupmodel.cpp`);
    expect(model).toContain('configuration()->setHasCompletedFirstLaunchSetup(true);');
  });

  it('is opened after the startup page, as the desktop\'s StartupScenario does', () => {
    const scenario = read(`${APPSHELL}/internal/startupscenario.cpp`);
    expect(scenario).toContain('"musescore://firstLaunchSetup?floating=true"');
    expect(scenario).toMatch(/if \(!configuration\(\)->hasCompletedFirstLaunchSetup\(\)\) \{[\s\S]*?interactive\(\)->open\(FIRST_LAUNCH_SETUP_URI\);/);
    const module = read(`${APPSHELL}/appshellmodule.cpp`);
    expect(module).toContain('registerQmlUri(Uri("musescore://firstLaunchSetup"), "FirstLaunchSetup/FirstLaunchSetupDialog.qml")');
    const qrc = read(`${APPSHELL}/appshell.qrc`);
    for (const file of ['FirstLaunchSetupDialog.qml', 'Page.qml', 'ThemesPage.qml', 'TutorialsPage.qml', 'resources/VideoTutorials.png']) {
      expect(qrc).toContain(`qml/FirstLaunchSetup/${file}`);
    }
  });

  it('has the desktop\'s pages but the one about MuseHub, while the user decides', () => {
    const model = read(`${APPSHELL}/view/firstlaunchsetupmodel.cpp`);
    expect(model).toContain('static constexpr bool WEB_SHOWS_MUSEHUB = false;');
    expect(model).toContain('Page { "ThemesPage.qml", "musescore://notation" }');
    expect(model).toContain('Page { "TutorialsPage.qml", "musescore://home?section=learn" }');
    expect(read(`${APPSHELL}/qml/FirstLaunchSetup/TutorialsPage.qml`)).not.toContain('privacyInfo');
  });

  it('keeps the desktop\'s width on a desktop screen, and fits the room a tablet upright leaves', () => {
    const dialog = read(`${APPSHELL}/qml/FirstLaunchSetup/FirstLaunchSetupDialog.qml`);
    const width = (screen: number, margins = 20) => Math.max(400, Math.min(576, Math.floor(screen) - 2 * 20 - 2 * margins - 40));
    expect(dialog).toContain('Math.max(400, Math.min(576, Math.floor(');
    expect(dialog).toContain('- 2 * 20 - 2 * margins - 40))');
    expect(width(1050)).toBe(576);
    expect(width(1600)).toBe(576);
    // The iPad upright at the touch scale 1.5: 820 / 1.5 logical px; the window (content and margins) inside the room
    expect(width(820 / 1.5)).toBe(426);
    expect(width(820 / 1.5) + 2 * 20 + 20).toBeLessThanOrEqual(820 / 1.5 - 2 * 20);
  });
});

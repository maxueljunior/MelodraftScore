import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Item 7e (an exception the user accepted): adding an instrument, made clearer on a narrow or a touch screen. The
// drawer of item 2f3 shows a button for each of its tabs (Palettes, Layout, Properties), as the desktop shows the
// frame's tabs, and on a touch screen "Add/remove instruments", the desktop's action "instruments" (the I key).
// In the browser: tools/engine-probe/keys/instruments-check.mjs.
const APPSHELL = 'tools/engine-probe/overlay/src/web/appshell';
const read = (path: string) => readFileSync(path, 'utf8');
const frame = () => read(`${APPSHELL}/qml/NotationFrame.qml`);

describe('adding an instrument on a tablet (item 7e)', () => {
  it('shows a button for each of the drawer\'s tabs, only on a narrow screen with the drawer closed', () => {
    const qml = frame();
    expect(qml).toMatch(/Flow \{\s*id: drawerButtons/);
    // Since the tablet layout of 2026-11-14 (docs/TABLET.md, commit 3478126) a touch screen has the side tabs instead
    expect(qml).toMatch(/visible: root\.narrow && !root\.sideTabs && !leftPanel\.visible/);
    expect(qml).toMatch(/model: panelsModel\.drawerTabs/);
    expect(qml).toContain('panelsModel.reopenLeftPanelsAsDrawerOn(modelData)');
    // The current one keeps the arrow of the one button there was before
    expect(qml).toContain('icon: modelData === panelsModel.drawerCurrent ? IconCode.SMALL_ARROW_RIGHT : IconCode.NONE');
  });

  it('offers "Add/remove instruments" on a touch screen with a score, with the desktop action\'s own title', () => {
    const qml = frame();
    expect(qml).toMatch(/visible: touchBar\.isOpen && panelsModel\.hasNotation/);
    expect(qml).toContain('text: qsTrc("action", "Add/remove instruments")');
    expect(read(`${APPSHELL}/view/webpanelsmodel.cpp`)).toMatch(/void WebPanelsModel::addInstruments\(\)[\s\S]*?dispatcher\(\)->dispatch\("instruments"\);/);
  });

  it('opens the drawer on the tapped tab, with the default tabs before the drawer was ever closed', () => {
    const state = read(`${APPSHELL}/internal/webpanelsstate.h`);
    expect(state).toContain('QStringList drawerTabs() const { return m_drawerTabs.isEmpty() ? defaultLeftTabs() : m_drawerTabs; }');
    expect(state).toMatch(/void reopenLeftPanelsAsDrawerOn\(const QString& name\)[\s\S]*?m_drawerCurrent = name;[\s\S]*?reopenLeftPanelsAsDrawer\(\);/);
  });
});

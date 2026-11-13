import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { touchBarShown, touchScale } from '../../tools/engine-probe/overlay/src/web/appjs/distr/touchinput.js';

// Item 7c: a pen (Apple Pencil, S Pen) is the mouse, as in the desktop app on Windows, also at the touch scale
// (WebPenInput). In the browser, against the real app: tools/engine-probe/keys/pen-check.mjs.
const APPSHELL = 'tools/engine-probe/overlay/src/web/appshell';
const read = (path: string) => readFileSync(path, 'utf8');

describe('a pen on a tablet (item 7c)', () => {
  it('keeps the touch screen\'s interface: a pen alone is a fine pointer without hover (item 4d)', () => {
    const tablet = { coarse: true, finePointer: false, screenWidth: 820, screenHeight: 1180 };
    expect(touchScale(tablet)).toBe(1.5);
    expect(touchBarShown(tablet)).toBe(true);
  });

  it('gives the app its pen events as the mouse, at the right place, only with a scale factor', () => {
    const source = read(`${APPSHELL}/internal/webpeninput.cpp`);
    for (const type of ['TabletPress', 'TabletMove', 'TabletRelease']) expect(source).toContain(`QEvent::${type}`);
    expect(source).toMatch(/if \(!QHighDpiScaling::isActive\(\)\) \{\s*return false;/);
    expect(source).toContain('window->mapFromGlobal(global)');
    expect(source).toContain('tablet->pointingDevice()');
    expect(source).toContain('QHighDpi::toNativeLocalPosition(local, window)');
  });

  it('is built and installed for the whole app', () => {
    expect(read(`${APPSHELL}/CMakeLists.txt`)).toContain('internal/webpeninput.cpp');
    expect(read(`${APPSHELL}/appshellmodule.cpp`)).toContain('qApp->installEventFilter(m_webPenInput.get());');
  });
});

// Item 7c: a pen (an Apple Pencil, an S Pen) in Chrome, through DevTools: Input.dispatchMouseEvent with pointerType
// "pen", which the page gets as pointer events of a pen (pointerType "pen", pressure, tilt), as a tablet's browser sends
// them. The pen hovers before it touches (pointermove with no buttons), touches with its tip (the left button,
// buttons 1) and, with its side button held (an S Pen's; Apple Pencil has none), touches as a right button (buttons 2).
// Places are CSS pixels of the page.
export function penInput(cdp, page) {
  let at = null;
  const send = (type, [x, y], { button = 'none', buttons = 0, clickCount = 0, force = 0 } = {}) => cdp.send('Input.dispatchMouseEvent', {
    type, x, y, button, buttons, clickCount, pointerType: 'pen', force, tiltX: 10, tiltY: -15,
  });
  const pen = {
    // The pen held over the screen, not touching it, moved there from where it was
    async hover([x, y], steps = 6) {
      const from = at ?? [x, y];
      for (let i = 1; i <= steps; i++) {
        await send('mouseMoved', [from[0] + ((x - from[0]) * i) / steps, from[1] + ((y - from[1]) * i) / steps]);
        await page.waitForTimeout(16);
      }
      at = [x, y];
    },
    // The tip down there, held for ms, and up; with the side button held, a right button
    async tap(point, ms = 60, side = 'left') {
      await pen.hover(point, 3);
      const buttons = side === 'right' ? 2 : 1;
      await send('mousePressed', point, { button: side, buttons, clickCount: 1, force: 0.5 });
      await page.waitForTimeout(ms);
      await send('mouseReleased', point, { button: side, buttons: 0, clickCount: 1 });
    },
    // The tip down at a, moved to b, and up
    async drag(a, b, steps = 12) {
      await pen.hover(a, 3);
      await send('mousePressed', a, { button: 'left', buttons: 1, clickCount: 1, force: 0.5 });
      for (let i = 1; i <= steps; i++) {
        await send('mouseMoved', [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps], { buttons: 1, force: 0.5 });
        await page.waitForTimeout(16);
      }
      await send('mouseReleased', b, { button: 'left', buttons: 0, clickCount: 1 });
      at = b;
    },
  };
  return pen;
}

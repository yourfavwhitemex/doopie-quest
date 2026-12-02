// Keyboard + touch input. Movement is read as a vector; actions are edge-triggered.
export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.stick = { x: 0, y: 0, active: false };
    this.enabled = true;
    addEventListener('keydown', e => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => { this.keys.clear(); this.stick.x = this.stick.y = 0; });
  }
  consume(...ks) { for (const k of ks) if (this.pressed.has(k)) { this.pressed.delete(k); return true; } return false; }
  endFrame() { this.pressed.clear(); }
  move() {
    let x = 0, z = 0;
    const K = k => this.keys.has(k);
    if (K('a') || K('arrowleft')) x -= 1;
    if (K('d') || K('arrowright')) x += 1;
    if (K('w') || K('arrowup')) z -= 1;
    if (K('s') || K('arrowdown')) z += 1;
    let run = K('shift');
    if (this.stick.active) { x = this.stick.x; z = this.stick.y; run = run || Math.hypot(x, z) > 0.92; }
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    return { x, z, run, mag: Math.min(1, l) };
  }
  // Virtual joystick bound to a DOM element.
  bindStick(zone, knob) {
    let id = null, cx = 0, cy = 0;
    const R = 46;
    const start = e => {
      const t = e.changedTouches ? e.changedTouches[0] : e;
      id = t.identifier ?? 'm';
      const r = zone.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      move(e); e.preventDefault();
    };
    const move = e => {
      if (id === null) return;
      const list = e.changedTouches ? [...e.changedTouches] : [e];
      const t = list.find(tt => (tt.identifier ?? 'm') === id); if (!t) return;
      let dx = t.clientX - cx, dy = t.clientY - cy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.stick.x = dx / R; this.stick.y = dy / R; this.stick.active = true;
      e.preventDefault();
    };
    const end = e => {
      const list = e.changedTouches ? [...e.changedTouches] : [e];
      if (!list.some(t => (t.identifier ?? 'm') === id)) return;
      id = null; this.stick.x = this.stick.y = 0; this.stick.active = false; knob.style.transform = '';
    };
    zone.addEventListener('touchstart', start, { passive: false });
    zone.addEventListener('touchmove', move, { passive: false });
    zone.addEventListener('touchend', end); zone.addEventListener('touchcancel', end);
    zone.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { start(e); const mm = ev => move(ev), mu = ev => { end(ev); removeEventListener('pointermove', mm); removeEventListener('pointerup', mu); }; addEventListener('pointermove', mm); addEventListener('pointerup', mu); } });
  }
}

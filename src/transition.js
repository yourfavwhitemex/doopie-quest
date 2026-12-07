// Battle-encounter transition: two quick flashes, then a grid of diamonds grows across the screen in game pixels, with a
// diagonal stagger. Reversed to reveal the battle.
// After the "Shape" mode of Universal Transition Shader by cashew-olddew (CC0,
// github.com/cashew-olddew/Universal-Transition-Shader), rebuilt for a 2D canvas.
export class PixelWipe {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.id = 'wipe';
    Object.assign(this.c.style, { position: 'fixed', left: '0', top: '0', width: '100vw', height: '100vh', zIndex: '70', pointerEvents: 'none', imageRendering: 'pixelated', display: 'none' });
    document.body.appendChild(this.c);
    this.g = this.c.getContext('2d');
    this.color = '#211829';
  }
  size(scale) {
    this.c.width = Math.ceil(innerWidth / scale); this.c.height = Math.ceil(innerHeight / scale);
    this.c.style.width = this.c.width * scale + 'px'; this.c.style.height = this.c.height * scale + 'px';
  }
  draw(p) {
    const { g } = this, W = this.c.width, H = this.c.height, cell = 16, half = cell / 2;
    g.clearRect(0, 0, W, H); g.fillStyle = this.color;
    const cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1, span = cols + rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const delay = ((i + j) / span) * 0.6;                     // diagonal sweep, top-left first
      const t = Math.min(1, Math.max(0, (p - delay) / 0.4));
      const r = Math.round(t * (half + 1) * 1.42);
      if (r <= 0) continue;
      const cx = i * cell + ((j % 2) ? half : 0), cy = j * cell;
      for (let y = -r; y <= r; y++) { const w = r - Math.abs(y); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); }
    }
  }
  run(dur, from, to) {
    return new Promise(res => {
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
        this.draw(from + (to - from) * k);
        if (k < 1) requestAnimationFrame(step); else res();
      };
      step();
    });
  }
  async flash(times = 2) {
    for (let i = 0; i < times; i++) {
      this.g.fillStyle = '#FFF7EF'; this.g.fillRect(0, 0, this.c.width, this.c.height);
      await new Promise(r => setTimeout(r, 70));
      this.g.clearRect(0, 0, this.c.width, this.c.height);
      await new Promise(r => setTimeout(r, 70));
    }
  }
  async cover(scale = 3) {
    this.size(scale); this.c.style.display = 'block';
    await this.flash(2);
    await this.run(0.55, 0, 1);
  }
  async reveal() {
    await this.run(0.45, 1, 0);
    this.c.style.display = 'none';
  }
}

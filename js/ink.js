// Zeichenfläche für Stift (und Finger/Maus als Ersatz).
// Sobald einmal ein Stift benutzt wurde, werden Berührungen mit der Hand ignoriert
// (Handballen-Schutz), sofern "Nur Stift schreibt" eingeschaltet ist.
import { state } from './store.js';

let penSeen = false;
try { penSeen = localStorage.getItem('lernwelt.pen') === '1'; } catch { /* egal */ }

export class InkPad {
  constructor(canvas, { color = '#2b3a67', width = 6, onStroke = () => {} } = {}) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.color = color;
    this.lw = width;
    this.onStroke = onStroke;
    this.strokes = [];
    this.cur = null;
    this.pid = null;
    this.enabled = true;
    this.fit();
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.cancel(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  fit() {
    const r = this.c.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.c.width = Math.max(1, Math.round(r.width * this.dpr));
    this.c.height = Math.max(1, Math.round(r.height * this.dpr));
    this.redraw();
  }

  down(e) {
    if (!this.enabled || this.pid !== null) return;
    if (e.pointerType === 'pen' && !penSeen) {
      penSeen = true;
      try { localStorage.setItem('lernwelt.pen', '1'); } catch { /* egal */ }
    }
    if (e.pointerType === 'touch' && penSeen && state.settings.penOnly) return;
    e.preventDefault();
    this.pid = e.pointerId;
    try { this.c.setPointerCapture(e.pointerId); } catch { /* egal */ }
    this.rect = this.c.getBoundingClientRect();
    this.cur = { pts: [this.pos(e)], color: this.color, w: this.lw };
    this.drawStroke(this.cur);
  }

  pos(e) {
    return [e.clientX - this.rect.left, e.clientY - this.rect.top];
  }

  move(e) {
    if (e.pointerId !== this.pid || !this.cur) return;
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    for (const ev of evs.length ? evs : [e]) {
      const p = this.pos(ev);
      const q = this.cur.pts[this.cur.pts.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8) continue;
      this.cur.pts.push(p);
      this.seg(q, p, this.cur);
    }
  }

  up(e) {
    if (e.pointerId !== this.pid) return;
    const s = this.cur;
    this.cur = null;
    this.pid = null;
    if (!s) return;
    this.strokes.push(s);
    this.onStroke(s);
  }

  cancel(e) {
    if (e.pointerId !== this.pid) return;
    this.cur = null;
    this.pid = null;
    this.redraw();
  }

  style(s) {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.strokeStyle = s.color;
    g.fillStyle = s.color;
    g.lineWidth = s.w;
    g.lineCap = 'round';
    g.lineJoin = 'round';
  }

  seg(a, b, s) {
    this.style(s);
    this.g.beginPath();
    this.g.moveTo(a[0], a[1]);
    this.g.lineTo(b[0], b[1]);
    this.g.stroke();
  }

  drawStroke(s) {
    this.style(s);
    const g = this.g;
    g.beginPath();
    if (s.pts.length === 1) {
      g.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, Math.PI * 2);
      g.fill();
      return;
    }
    g.moveTo(s.pts[0][0], s.pts[0][1]);
    for (let i = 1; i < s.pts.length; i++) g.lineTo(s.pts[i][0], s.pts[i][1]);
    g.stroke();
  }

  redraw() {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.c.width, this.c.height);
    for (const s of this.strokes) this.drawStroke(s);
  }

  clear() {
    this.strokes = [];
    this.redraw();
  }

  /** Striche entfernen, für die pred(stroke) wahr ist. */
  remove(pred) {
    this.strokes = this.strokes.filter((s) => !pred(s));
    this.redraw();
  }
}

// Minikarte im Battle Royale: Straßen um den Startkreis, Zone (außen lila), nächster Kreis weiß, Flugbahn, eigene Position als Pfeil.
// M oder Antippen schaltet groß. Anders als die Raid-Karte (ganzes Spielgebiet, zwei Kilometer) nur der Ausschnitt um die Runde —
// sonst wäre die Zone ein Fleck von zwanzig Pixeln.
import type { Strasse } from '../../../raid-kern/src/wegnetz.ts';
import type { AblaufInfo, ZonenStand } from '../../../royale-kern/src/ablauf.ts';

export class Karte {
  private c: CanvasRenderingContext2D;
  private strassen = document.createElement('canvas');
  private gross = false;
  private box = { x0: 0, y0: 0, s: 1 };

  constructor(private el: HTMLCanvasElement, private wege: Strasse[]) {
    this.c = el.getContext('2d')!;
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) this.umschalten(); });
    el.addEventListener('click', () => this.umschalten());
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.umschalten(); }, { passive: false });
  }
  private umschalten() { this.gross = !this.gross; this.el.classList.toggle('gross', this.gross); }

  /** Neue Runde: Ausschnitt um den Startkreis, Straßen einmal vorzeichnen */
  runde(a: AblaufInfo) {
    const k = a.kreise[0], rand = 40, s = (k.r + rand) * 2;
    this.box = { x0: k.x - k.r - rand, y0: k.y + k.r + rand, s };
    const g = 800;
    this.strassen.width = this.strassen.height = g;
    const c = this.strassen.getContext('2d')!;
    c.fillStyle = '#1c2228'; c.fillRect(0, 0, g, g);
    const f = g / s;
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const w of this.wege) {
      const breit = /primary|secondary|tertiary/.test(w.k) ? 3.2 : /residential|living|unclassified|pedestrian/.test(w.k) ? 2 : 1;
      c.strokeStyle = breit > 2 ? '#8a939c' : breit > 1 ? '#5f6870' : '#3c444b';
      c.lineWidth = breit;
      c.beginPath();
      w.p.forEach(([x, y], i) => { const px = (x - this.box.x0) * f, py = (this.box.y0 - y) * f; if (i) c.lineTo(px, py); else c.moveTo(px, py); });
      c.stroke();
    }
  }

  zeichnen(a: AblaufInfo, z: ZonenStand, ix: number, iy: number, gier: number, flugAnteil: number | null, andere: { x: number; y: number }[]) {
    const g = this.gross ? Math.min(600, Math.round(innerHeight * 0.8)) : 200;
    if (this.el.width !== g) { this.el.width = g; this.el.height = g; }
    const c = this.c, f = g / this.box.s;
    const X = (x: number) => (x - this.box.x0) * f, Y = (y: number) => (this.box.y0 - y) * f;
    c.drawImage(this.strassen, 0, 0, g, g);
    // außerhalb der Zone lila (Kreis ausgespart)
    c.save();
    c.beginPath(); c.rect(0, 0, g, g); c.arc(X(z.x), Y(z.y), Math.max(0, z.r * f), 0, Math.PI * 2, true);
    c.fillStyle = 'rgba(140,50,230,0.42)'; c.fill('evenodd');
    c.restore();
    c.strokeStyle = '#c890ff'; c.lineWidth = 2;
    c.beginPath(); c.arc(X(z.x), Y(z.y), Math.max(0, z.r * f), 0, Math.PI * 2); c.stroke();
    if (z.naechster) {
      c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.setLineDash([5, 4]);
      c.beginPath(); c.arc(X(z.naechster.x), Y(z.naechster.y), Math.max(1, z.naechster.r * f), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    }
    if (flugAnteil !== null && flugAnteil < 1) {
      const fl = a.flug;
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2; c.setLineDash([8, 6]);
      c.beginPath(); c.moveTo(X(fl.ax), Y(fl.ay)); c.lineTo(X(fl.bx), Y(fl.by)); c.stroke(); c.setLineDash([]);
    }
    // Gegner nur auf der großen Karte nicht – Battle Royale lebt davon, dass man sie suchen muss. Nur im Flugzeug sieht man,
    // wer noch drin sitzt (andere = Flugzeugposition).
    c.fillStyle = '#ffd36a';
    for (const o of andere) { c.beginPath(); c.arc(X(o.x), Y(o.y), 3, 0, 7); c.fill(); }
    // Wer weit draußen gelandet ist, läge sonst außerhalb des Ausschnitts und sähe sich gar nicht: Pfeil an den Rand
    // klemmen und eine Linie zur nächsten Zone ziehen, damit klar ist, wohin man laufen muss (Probe 19.12.).
    const px = Math.min(g - 8, Math.max(8, X(ix))), py = Math.min(g - 8, Math.max(8, Y(iy)));
    const ziel = z.naechster ?? z;
    if (Math.hypot(ix - z.x, iy - z.y) > z.r) {
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5; c.setLineDash([3, 4]);
      c.beginPath(); c.moveTo(px, py); c.lineTo(X(ziel.x), Y(ziel.y)); c.stroke(); c.setLineDash([]);
    }
    c.save(); c.translate(px, py); c.rotate(gier);
    const s = this.gross ? 1.5 : 1;
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -7 * s); c.lineTo(5 * s, 5 * s); c.lineTo(0, 2 * s); c.lineTo(-5 * s, 5 * s); c.closePath(); c.stroke(); c.fill();
    c.restore();
  }
}

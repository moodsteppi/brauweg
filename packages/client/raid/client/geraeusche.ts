// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/geraeusche.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 20.12. (Battle-Royale-Gefühl wie Fortnite, Zombies kreisen jetzt ein): Geräusch-Anzeige – Bögen um das Fadenkreuz in der Richtung,
// aus der etwas kommt. Rot: jagende Zombies bis 22 m, die man nicht im Blick hat (Stereo kann vorn/hinten nicht unterscheiden).
// Hell: fremde Schüsse bis 70 m, 1,5 s lang. Abschaltbar mit ?ohnegeraeusche.
export class Geraeusche {
  private c = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private schuesse: { x: number; y: number; t: number }[] = [];
  private gross = 0;
  constructor(private klein: boolean) {
    this.c.id = 'geraeusche';
    Object.assign(this.c.style, { position: 'fixed', left: '50%', top: '50%', pointerEvents: 'none', zIndex: '5', transform: 'translate(-50%, -50%)' });
    document.body.appendChild(this.c);
    this.g = this.c.getContext('2d')!;
    this.groesse();
    addEventListener('resize', () => this.groesse());
  }
  private groesse() {
    const r = Math.round(Math.min(innerWidth, innerHeight) * (this.klein ? 0.42 : 0.34)), d = devicePixelRatio || 1;
    this.gross = r; this.c.width = r * d; this.c.height = r * d; this.c.style.width = this.c.style.height = r + 'px';
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }
  schuss(x: number, y: number) { this.schuesse.push({ x, y, t: performance.now() }); if (this.schuesse.length > 12) this.schuesse.shift(); }
  private an = true;
  sichtbar(an: boolean) { if (an !== this.an) { this.an = an; this.c.style.display = an ? '' : 'none'; } }
  /** gier = Blickrichtung (wie pan in haupt.ts: Winkel atan2(dx, dy) − gier, 0 = vorn, + = rechts) */
  zeichnen(ichX: number, ichY: number, gier: number, jaeger: Iterable<{ x: number; y: number; d: number; stark?: number }>) {
    const g = this.g, r = this.gross, m = r / 2;
    g.clearRect(0, 0, r, r);
    const bogen = (w: number, breite: number, farbe: string, a: number, rad: number, dick: number) => {
      if (a <= 0.02) return;
      g.beginPath(); g.arc(m, m, rad, w - Math.PI / 2 - breite / 2, w - Math.PI / 2 + breite / 2);
      g.globalAlpha = Math.min(1, a); g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = dick + 4; g.stroke(); // dunkler Rand: auf hellem Pflaster/Himmel lesbar
      g.strokeStyle = farbe; g.lineWidth = dick; g.stroke();
    };
    // Zombies außerhalb des Blickfelds (±40°): je Richtung zusammenfassen (12 Sektoren), stärkster zählt
    // 20.12. abends: Bogen zeigt auf die echte Richtung (gewichteter Mittelwert je Sektor statt Sektormitte)
    const sek = new Float32Array(12), sx = new Float32Array(12), sy = new Float32Array(12);
    for (const z of jaeger) {
      let w = Math.atan2(z.x - ichX, z.y - ichY) - gier;
      w = Math.atan2(Math.sin(w), Math.cos(w));
      if (Math.abs(w) < 0.7 || z.d > 22) continue;
      const i = ((Math.round(w / (Math.PI / 6)) % 12) + 12) % 12, st = (1 - z.d / 22) * (z.stark ?? 1);
      sek[i] = Math.max(sek[i], st); sx[i] += Math.sin(w) * st; sy[i] += Math.cos(w) * st;
    }
    for (let i = 0; i < 12; i++) if (sek[i] > 0) bogen(Math.atan2(sx[i], sy[i]), 0.42, '#ff3b2f', 0.45 + sek[i] * 0.55, m - 8, 5 + sek[i] * 4);
    const jetzt = performance.now();
    this.schuesse = this.schuesse.filter((s) => jetzt - s.t < 1500);
    for (const s of this.schuesse) {
      const d = Math.hypot(s.x - ichX, s.y - ichY); if (d > 70 || d < 2) continue;
      const w = Math.atan2(s.x - ichX, s.y - ichY) - gier, alter = jetzt - s.t;
      // 0,5 s voll, dann 1 s ausblenden; Entfernung dämpft nur bis auf 45 %
      bogen(w, 0.3, '#fff3c4', (alter < 500 ? 1 : 1 - (alter - 500) / 1000) * (1 - (d / 70) * 0.55), m - 22, 4);
    }
    g.globalAlpha = 1;
  }
}

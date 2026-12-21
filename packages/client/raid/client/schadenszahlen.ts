// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/schadenszahlen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Schadenszahlen (19.12., Battle-Royale-Gefühl): beim eigenen Treffer steigt über dem Ziel eine Zahl auf – weiß normal, gelb bei
// Kopftreffer, rot und größer beim tödlichen Treffer. Schrotkugeln auf dasselbe Ziel innerhalb von 0,12 s werden zu einer Zahl
// zusammengezählt. DOM-Elemente (höchstens 24), jedes Bild aus der Weltlage projiziert.
import * as THREE from 'three';

interface Zahl { d: HTMLDivElement; ziel: string; x: number; y: number; z: number; wert: number; kopf: boolean; tot: boolean; alter: number; sx: number; weste?: boolean; schild?: boolean }

export class Schadenszahlen {
  private zahlen: Zahl[] = [];
  private v = new THREE.Vector3();
  constructor(private ebene: HTMLElement) {}

  /** Weltlage in Daten-Koordinaten (x, y, Höhe z); ziel = Kennung zum Zusammenzählen (z. B. 'z12') */
  /** weste: Kugel von der Schutzweste abgefangen (19.12. Abend) – Zahl blaugrau */
  /** schild: Treffer auf den Schild eines Spielers (20.12.) – Zahl blau wie im Battle Royale */
  zeigen(ziel: string, x: number, y: number, z: number, wert: number, kopf: boolean, tot: boolean, weste = false, schild = false) {
    if (!(wert > 0)) return;
    const alt = this.zahlen.find((q) => q.ziel === ziel && q.alter < 0.12);
    if (alt) { alt.wert += wert; alt.kopf ||= kopf; alt.tot ||= tot; alt.weste &&= weste; alt.schild ||= schild; this.stil(alt); return; }
    if (this.zahlen.length >= 24) { const q = this.zahlen.shift()!; q.d.remove(); }
    const d = document.createElement('div');
    d.className = 'schadenszahl';
    d.style.opacity = '0'; // bis aktualisieren() sie ausrichtet – sonst blitzte sie ein Bild lang oben links auf (19.12. Abend)
    const q: Zahl = { d, ziel, x, y, z, wert, kopf, tot, alter: 0, sx: (Math.random() - 0.5) * 0.5, weste, schild };
    this.stil(q);
    this.ebene.appendChild(d);
    this.zahlen.push(q);
  }

  private stil(q: Zahl) {
    q.d.textContent = String(Math.round(q.wert));
    q.d.classList.toggle('kopf', q.kopf);
    q.d.classList.toggle('tot', q.tot);
    q.d.style.color = q.tot ? '' : q.schild ? '#5fb6ff' : q.weste && !q.kopf ? '#9fb4cc' : '';
  }

  aktualisieren(dt: number, kamera: THREE.Camera, breite: number, hoehe: number) {
    for (let i = this.zahlen.length - 1; i >= 0; i--) {
      const q = this.zahlen[i];
      q.alter += dt;
      const dauer = q.tot ? 1.1 : 0.8;
      if (q.alter > dauer) { q.d.remove(); this.zahlen.splice(i, 1); continue; }
      // steigt 0,9 m und driftet leicht seitlich; ploppt am Anfang auf (Skalierung 1,5 → 1)
      const t = q.alter / dauer;
      this.v.set(q.x + q.sx * t, q.z + 0.25 + 0.9 * (1 - (1 - t) * (1 - t)), -q.y).project(kamera);
      if (this.v.z > 1) { q.d.style.opacity = '0'; continue; }
      const s = (q.tot ? 1.35 : q.kopf ? 1.15 : 1) * (1 + 0.5 * Math.max(0, 1 - q.alter / 0.12));
      q.d.style.opacity = String(Math.min(1, (1 - t) * 3));
      q.d.style.transform = `translate(${((this.v.x + 1) / 2) * breite}px, ${((1 - this.v.y) / 2) * hoehe}px) translate(-50%, -50%) scale(${s.toFixed(2)})`;
    }
  }
}

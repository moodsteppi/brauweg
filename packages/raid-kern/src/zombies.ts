// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/zombies.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Zombie-Horde: schläft weit weg von Spielern, wird wach durch Sicht oder Lärm, jagt über Sichtlinie
// oder die Spur des Opfers, greift im Nahbereich an. Läuft auf dem Server (und offline im Client).
import type { Grundrisse } from './kollision.js';
import type { ZombieZeile } from './protokoll.js';
import type { Wegenetz } from './wegnetz.js';

export const Z = { DOESEN: 0, SUCHEN: 1, JAGEN: 2, ANGRIFF: 3, TOT: 4 } as const;
const RADIUS = 0.36;
const TEMPO = { schlurfen: 0.7, suchen: 1.9, jagen: 3.7 };
// Angriffsweite und Halteabstand passend zur breiten Spielfigur (Kampfschau 11.12.: bei 0,85 m steckten Zombies im Kopf)
const KOERPER = 0.95;
// BISS_LUECKE: Umzingelt von 12 war man nach 2,8 s tot (Probe werkzeug/proben/umzingelt.ts) – jetzt beißen sie abwechselnd
const BISS_LUECKE = 0.55;
const SICHT = 22, ANGRIFF_WEITE = 1.3, SCHADEN = 10, ANGRIFF_PAUSE = 1.25; // 14 war zu hart: drei Zombies töteten in ~4 s
/** Ausholen vor dem ersten Schlag: passt zum Schlag-Clip (Arme hoch ab 1,2 s, Treffer bei 2,05 s, im Client 1,28-fach) */
export const AUSHOLEN = 0.6;
/** Mindestabstand lebender Zombies untereinander (zwei Schlurfer; größere halten mehr) */
const ABSTAND = 0.62;

/** 12.12. (Robin: „verschiedene Zombies, vielleicht einen sehr viel stärkeren, selteneren, größeren oder einen mit Axt“):
 *  Arten mit eigenen Werten; tempo/groesse sind Faktoren, stossFest 0…1 schluckt Rückstoß, anteil = Wahrscheinlichkeit beim Erscheinen */
export interface ZombieArt { name: string; anteil: number; leben: number; tempo: number; schaden: number; weite: number; pause: number; ausholen: number; groesse: number; radius: number; stossFest: number; stoss: number }
export const ZOMBIE_ARTEN: readonly ZombieArt[] = [
  { name: 'schlurfer', anteil: 0.75, leben: 60, tempo: 1, schaden: SCHADEN, weite: ANGRIFF_WEITE, pause: ANGRIFF_PAUSE, ausholen: AUSHOLEN, groesse: 1, radius: RADIUS, stossFest: 0, stoss: 0 },
  // Läufer: rennt los, sobald er etwas sieht, hält aber wenig aus
  { name: 'laeufer', anteil: 0.12, leben: 40, tempo: 1.32, schaden: 8, weite: 1.3, pause: 1.0, ausholen: 0.5, groesse: 0.96, radius: 0.34, stossFest: 0, stoss: 0 },
  // Axtmann: langsamer, holt weit aus, trifft hart und von weiter weg
  { name: 'axt', anteil: 0.1, leben: 95, tempo: 0.9, schaden: 22, weite: 1.65, pause: 1.7, ausholen: 0.85, groesse: 1.04, radius: 0.38, stossFest: 0.3, stoss: 0.4 },
  // Koloss: selten, ~2,5 m, steckt sehr viel ein, kaum Rückstoß, sein Schlag wirft die Figur zurück
  { name: 'koloss', anteil: 0.03, leben: 450, tempo: 0.78, schaden: 30, weite: 1.85, pause: 2.0, ausholen: 1.0, groesse: 1.4, radius: 0.55, stossFest: 0.85, stoss: 1.6 },
];
export const artVon = (z: { art?: number }) => ZOMBIE_ARTEN[z.art ?? 0] ?? ZOMBIE_ARTEN[0];

export interface Zombie {
  id: number; x: number; y: number; z: number; vx: number; vy: number; blick: number;
  zustand: number; leben: number;
  /** Index in ZOMBIE_ARTEN (fehlt = Schlurfer) */
  art?: number;
  opfer: number; zielX: number; zielY: number; zuletztGesehen: number;
  denken: number; angriff: number; wachZeit: number; totZeit: number;
}

/** Was die Horde von einem Spieler wissen muss */
export interface Beute { id: number; x: number; y: number; z: number; tempo: number; lebt: boolean; spur: { x: number; y: number }[] }
export interface Treffer { opfer: number; schaden: number; von: number; stoss?: number; vonX?: number; vonY?: number }

export class Horde {
  readonly zombies: Zombie[] = [];
  private raster = new Map<number, Zombie[]>();
  private laermQuellen: { x: number; y: number; r: number }[] = [];
  /** Zeit des letzten Bisses je Opfer: höchstens alle BISS_LUECKE s ein Biss, egal wie viele drumherum stehen */
  private letzterBiss = new Map<number, number>();
  /** Nacht: 0 … 1, Zombies sehen weiter und rennen schneller */
  wut = 0;
  private zeit = 0;

  constructor(private welt: Grundrisse, private hoehe: (x: number, y: number) => number, private wege: Wegenetz,
    private zufall: () => number, anzahl: number, private gebiet: readonly [number, number, number, number], private innen: { x: number; y: number }[] = []) {
    for (let i = 0; i < anzahl; i++) this.zombies.push(this.neu(i + 1));
  }

  private artWaehlen() {
    let w = this.zufall();
    for (let i = 0; i < ZOMBIE_ARTEN.length; i++) { w -= ZOMBIE_ARTEN[i].anteil; if (w < 0) return i; }
    return 0;
  }

  private neu(id: number, fern?: { x: number; y: number }[]): Zombie {
    const z = this.neuOrt(id, fern), art = this.artWaehlen();
    z.art = art; z.leben = ZOMBIE_ARTEN[art].leben;
    return z;
  }

  private neuOrt(id: number, fern?: { x: number; y: number }[]): Zombie {
    // auf einem zufälligen Wegknoten, nicht in der Nähe von Spielern
    let x = 0, y = 0;
    // jeder sechste wartet in einem Haus
    if (this.innen.length && this.zufall() < 0.17) {
      for (let v = 0; v < 10; v++) {
        const p = this.innen[Math.floor(this.zufall() * this.innen.length)];
        if (!fern || fern.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 50)) { x = p.x; y = p.y; break; }
      }
      if (x || y) return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60,
        opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
    }
    for (let v = 0; v < 30; v++) {
      const k = Math.floor(this.zufall() * this.wege.anzahl);
      x = this.wege.x[k] + (this.zufall() - 0.5) * 3; y = this.wege.y[k] + (this.zufall() - 0.5) * 3;
      const [x0, y0, x1, y1] = this.gebiet;
      if (x < x0 || x > x1 || y < y0 || y > y1 || !this.wege.nachbarn[k].length) continue;
      if (!fern || fern.every((p) => Math.hypot(p.x - x, p.y - y) > 70)) break;
    }
    return { id, x, y, z: this.hoehe(x, y), vx: 0, vy: 0, blick: this.zufall() * 6.28, zustand: Z.DOESEN, leben: 60,
      opfer: -1, zielX: x, zielY: y, zuletztGesehen: -99, denken: this.zufall() * 0.5, angriff: 0, wachZeit: 0, totZeit: 0 };
  }

  /** Test/Aufnahme: n Zombies im Ring um einen Punkt aufstellen */
  /** n ruhende Zombies (weit weg) in den Ring rMin…rMax um (x, y) holen; mit ziel laufen sie suchend dorthin */
  herholen(x: number, y: number, n: number, rMin = 8, rMax = 30, ziel?: { x: number; y: number }) {
    let k = 0, versuche = 0;
    const anz = this.zombies.length, start = Math.floor(this.zufall() * anz);
    for (let q = 0; q < anz && versuche < 120; q++) {
      if (k >= n) break;
      const z = this.zombies[(start + q) % anz];
      if (z.zustand !== Z.DOESEN && z.zustand !== Z.TOT) continue;
      for (let v = 0; v < 6 && versuche < 120; v++, versuche++) {
        const w = this.zufall() * Math.PI * 2, r = rMin + this.zufall() * (rMax - rMin);
        let px = x + Math.sin(w) * r, py = y + Math.cos(w) * r;
        if (ziel) {
          // mit Ziel: auf die nächste Straße setzen, von dort laufen sie suchend hin
          const kn = this.wege.naechster(px, py);
          if (kn < 0) continue;
          px = this.wege.x[kn]; py = this.wege.y[kn];
          const d = Math.hypot(px - x, py - y);
          if (d < rMin * 0.6 || d > rMax * 1.6) continue;
        } else if (this.welt.strahl(x, y, px, py, this.hoehe(x, y) + 1) < 1) continue;
        Object.assign(z, { x: px, y: py, z: this.hoehe(px, py), vx: 0, vy: 0, zustand: ziel ? Z.SUCHEN : Z.DOESEN, leben: artVon(z).leben, opfer: -1, zielX: ziel?.x ?? px, zielY: ziel?.y ?? py, blick: this.zufall() * 6.28, wachZeit: this.zeit });
        k++; break;
      }
    }
    return k;
  }

  laerm(x: number, y: number, r: number) { this.laermQuellen.push({ x, y, r }); }

  /** Schaden an einem Zombie; true, wenn er umfällt */
  verletzen(z: Zombie, schaden: number, vonX: number, vonY: number, von = -1): boolean {
    if (z.zustand === Z.TOT) return false;
    z.leben -= schaden;
    // wer schlägt oder schießt, wird gejagt
    if (von >= 0) { z.opfer = von; z.zuletztGesehen = this.zeit; z.zielX = vonX; z.zielY = vonY; if (z.zustand !== Z.ANGRIFF) z.zustand = Z.JAGEN; z.denken = 0.15; }
    // Rückstoß
    const d = Math.hypot(z.x - vonX, z.y - vonY) || 1, fest = 1 - artVon(z).stossFest;
    z.vx += ((z.x - vonX) / d) * 3 * fest; z.vy += ((z.y - vonY) / d) * 3 * fest;
    if (z.leben <= 0) { z.zustand = Z.TOT; z.totZeit = this.zeit; return true; }
    return false;
  }

  private sieht(z: Zombie, b: Beute) {
    const d = Math.hypot(b.x - z.x, b.y - z.y);
    if (d > SICHT * (1 + 0.4 * this.wut)) return false;
    // Blickfeld 220°, ganz nah spürt er immer
    if (d > 3) {
      let w = Math.atan2(b.x - z.x, b.y - z.y) - z.blick;
      w = Math.atan2(Math.sin(w), Math.cos(w));
      if (Math.abs(w) > 1.92) return false;
    }
    return this.welt.strahl(z.x, z.y, b.x, b.y, z.z + 1.5) >= 1;
  }

  schritt(dt: number, beute: Beute[]): Treffer[] {
    this.zeit += dt;
    const treffer: Treffer[] = [];
    const lebende = beute.filter((b) => b.lebt);
    // Raster für Abstand untereinander
    this.raster.clear();
    for (const z of this.zombies) {
      if (z.zustand === Z.TOT) continue;
      const k = rk(z.x, z.y);
      (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push(z);
    }
    for (const z of this.zombies) {
      if (z.zustand === Z.TOT) {
        // Leichen verschwinden nach 20 s, ein neuer Zombie kommt woanders dazu
        if (this.zeit - z.totZeit > 20) Object.assign(z, this.neu(z.id, lebende));
        continue;
      }
      let naechste = Infinity;
      for (const b of lebende) naechste = Math.min(naechste, Math.hypot(b.x - z.x, b.y - z.y));
      // weit weg von allen: nur selten und grob rechnen
      const wach = naechste < 90 || z.zustand !== Z.DOESEN;
      if (!wach && (this.zeit * 30 + z.id) % 15 > 1) continue;
      const zdt = wach ? dt : dt * 15;

      z.denken -= zdt;
      if (z.denken <= 0) {
        z.denken = 0.25 + this.zufall() * 0.15;
        this.denken(z, lebende);
      }
      const A = artVon(z);
      // Ziel ansteuern
      let soll = 0;
      if (z.zustand === Z.JAGEN) soll = TEMPO.jagen * (1 + 0.22 * this.wut);
      else if (z.zustand === Z.SUCHEN) soll = TEMPO.suchen;
      else if (z.zustand === Z.DOESEN) soll = Math.hypot(z.zielX - z.x, z.zielY - z.y) > 1 ? TEMPO.schlurfen : 0;
      soll *= A.tempo;
      const dx = z.zielX - z.x, dy = z.zielY - z.y, d = Math.hypot(dx, dy);
      // nicht in das Opfer hineinlaufen
      if (z.zustand === Z.ANGRIFF || (z.zustand === Z.JAGEN && d < 1.05 + A.radius - RADIUS)) soll = 0;
      if (d > 0.3 && soll > 0) {
        const w = Math.atan2(dx, dy);
        let dw = w - z.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
        z.blick += Math.max(-4 * zdt, Math.min(4 * zdt, dw));
      }
      const tvx = d > 0.3 ? Math.sin(z.blick) * soll : 0, tvy = d > 0.3 ? Math.cos(z.blick) * soll : 0;
      z.vx += (tvx - z.vx) * Math.min(1, zdt * 6); z.vy += (tvy - z.vy) * Math.min(1, zdt * 6);
      // Abstand zu Nachbarn
      for (const n of this.nachbarn(z)) {
        const ax = z.x - n.x, ay = z.y - n.y, a = Math.hypot(ax, ay);
        const ab = 0.75 + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a > 0 && a < ab) { z.vx += (ax / a) * (ab - a) * 8 * zdt * 10; z.vy += (ay / a) * (ab - a) * 8 * zdt * 10; }
      }
      this.welt.schieben(z, z.vx * zdt, z.vy * zdt, A.radius, z.z);
      // Lebende Zombies hart auseinander (beim Angriff steht die Geschwindigkeit auf null, dann reichte das Abstoßen oben nicht)
      for (const n of this.nachbarn(z)) {
        if (n.zustand === Z.TOT) continue;
        const ax = z.x - n.x, ay = z.y - n.y, a = Math.hypot(ax, ay);
        const ab = ABSTAND + A.radius + artVon(n).radius - 2 * RADIUS;
        if (a > 0.01 && a < ab && Math.abs(n.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (ab - a) * 0.5, (ay / a) * (ab - a) * 0.5, A.radius, z.z);
      }
      // nicht in Spieler hineinstehen
      for (const b of lebende) {
        const ax = z.x - b.x, ay = z.y - b.y, a = Math.hypot(ax, ay);
        const kp = KOERPER + A.radius - RADIUS;
        if (a > 0.01 && a < kp && Math.abs(b.z - z.z) < 1.5) this.welt.schieben(z, (ax / a) * (kp - a), (ay / a) * (kp - a), A.radius, z.z);
      }
      z.z = this.hoehe(z.x, z.y);

      // Angriff
      if (z.opfer >= 0) {
        const b = lebende.find((x) => x.id === z.opfer);
        if (b && Math.hypot(b.x - z.x, b.y - z.y) < A.weite && Math.abs(b.z - z.z) < 1.5) {
          if (z.zustand !== Z.ANGRIFF) z.angriff = Math.max(z.angriff, A.ausholen);
          z.zustand = Z.ANGRIFF;
          z.blick = Math.atan2(b.x - z.x, b.y - z.y);
          z.angriff -= zdt;
          if (z.angriff <= 0) {
            if (this.zeit - (this.letzterBiss.get(b.id) ?? -99) < BISS_LUECKE) z.angriff = 0.15 + this.zufall() * 0.25; // ein anderer hat gerade gebissen: kurz warten
            else { z.angriff = A.pause; this.letzterBiss.set(b.id, this.zeit); treffer.push({ opfer: b.id, schaden: A.schaden, von: z.id, stoss: A.stoss, vonX: z.x, vonY: z.y }); }
          }
        } else if (z.zustand === Z.ANGRIFF) { z.zustand = Z.JAGEN; z.angriff = 0.35; }
      }
    }
    this.laermQuellen.length = 0;
    return treffer;
  }

  private denken(z: Zombie, beute: Beute[]) {
    // 1. Sieht er jemanden?
    let bester: Beute | null = null, bd = Infinity;
    for (const b of beute) {
      const d = Math.hypot(b.x - z.x, b.y - z.y);
      // Rennen und Springen hört man
      const hoert = d < (b.tempo > 5 ? 16 : b.tempo > 0.5 ? 6 : 2.5);
      if (d < bd && (hoert || this.sieht(z, b))) { bd = d; bester = b; }
    }
    if (bester) {
      z.opfer = bester.id; z.zuletztGesehen = this.zeit; z.zielX = bester.x; z.zielY = bester.y;
      if (z.zustand !== Z.ANGRIFF) z.zustand = Z.JAGEN;
      return;
    }
    // 2. Opfer aus den Augen: der Spur folgen, solange sie frisch ist
    if (z.opfer >= 0) {
      const b = beute.find((x) => x.id === z.opfer);
      if (b && this.zeit - z.zuletztGesehen < 12) {
        for (let i = b.spur.length - 1, n = 0; i >= 0 && n < 12; i -= 2, n++) {
          const p = b.spur[i];
          if (this.welt.strahl(z.x, z.y, p.x, p.y, z.z + 1.2) >= 1) { z.zielX = p.x; z.zielY = p.y; break; }
        }
        z.zustand = Z.SUCHEN;
        return;
      }
      z.opfer = -1;
    }
    // 3. Lärm
    for (const l of this.laermQuellen) {
      if (Math.hypot(l.x - z.x, l.y - z.y) < l.r) { z.zielX = l.x + (this.zufall() - 0.5) * 6; z.zielY = l.y + (this.zufall() - 0.5) * 6; z.zustand = Z.SUCHEN; z.wachZeit = this.zeit; return; }
    }
    if (z.zustand === Z.SUCHEN && (this.zeit - z.wachZeit > 15 && Math.hypot(z.zielX - z.x, z.zielY - z.y) < 2)) z.zustand = Z.DOESEN;
    // 4. Dösen: ab und zu ein paar Schritte
    if (z.zustand === Z.DOESEN && this.zufall() < 0.08) {
      z.zielX = z.x + (this.zufall() - 0.5) * 8; z.zielY = z.y + (this.zufall() - 0.5) * 8;
    }
  }

  private *nachbarn(z: Zombie) {
    const cx = Math.floor(z.x / 2), cy = Math.floor(z.y / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of this.raster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) if (n !== z) yield n;
  }

  /** Zombies im Umkreis für einen Spieler (Sichtbereich) */
  zeilenUm(x: number, y: number, r = 140): ZombieZeile[] {
    const aus: ZombieZeile[] = [];
    for (const z of this.zombies) {
      if (Math.abs(z.x - x) > r || Math.abs(z.y - y) > r) continue;
      if (z.zustand === Z.TOT && this.zeit - z.totZeit > 15) continue;
      aus.push([z.id, Math.round(z.x * 100) / 100, Math.round(z.y * 100) / 100, Math.round(z.z * 100) / 100, Math.round(z.blick * 100) / 100,
        Math.round(Math.hypot(z.vx, z.vy) * 10) / 10, z.zustand, z.art ?? 0]);
    }
    return aus;
  }
}
const rk = (x: number, y: number) => (Math.floor(x / 2) + 4096) * 8192 + Math.floor(y / 2) + 4096;

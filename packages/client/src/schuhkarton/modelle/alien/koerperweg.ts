/**
 * Wo das Alien steht und wohin es läuft. Der Server kennt nur seine Hand; der Körper ist Zierde und folgt ihr hier, auf jedem Gerät für sich.
 *
 * Er sucht sich einen freien Platz gut fünf Meter von der Hand, von dem aus keine Mauer dazwischen ist, und geht außen um die eigenen Möbel und
 * durch die Türen dorthin, auch durch Haustür und Balkontür in den Garten. Wäre das ein Umweg, wird es zum Geist und schwebt geradeaus durch die Wand und alles,
 * was sonst noch dazwischen steht. Gesucht wird auf einem Raster von einem Meter; gelaufen wird geradeaus zum fernsten Punkt des Wegs, der frei zu sehen
 * ist. Zeichnet nichts.
 */
import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { GLASHAUS } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { freieSicht, HOCHPLATTEN, INNEN, KARTON, MAUERN, MOEBEL, PAPPE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, BADTUER, HEIZRAUM, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, GARAGE, GARAGENTOR, GARAGENTREPPE, GARTENTUEREN, GRIFFIG, GRUND, HANDWAENDE, HINDERNISSE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { WILDTEILE } from '@brauweg/schuhkarton-kern/jagd/wildflaechen';
import { imWildgarten, imWildgartenMit, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';

import { bodenhoehe } from '../../jagd/ebene';
import { klemme, stufe, zieh } from './netz';
import { BADTEILE } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

/** So viel Platz braucht es ringsum. Schmaler als der Bauch: Zwischen Esstisch und Küchenzeile sind nur gut vier Meter. */
const LEIBRADIUS = 1.6;
/** Niedrigeres überschreitet es, ohne hinzusehen. */
const SCHRITTHOCH = 1.5;
/** Durch schmalere Türen passt sein Kopf nicht. */
const KOPFBREIT = 6;
/** So weit reicht die Treppe in die Garage, an der es seitlich nicht hinunterkann. */
const SEITLICH = GARAGENTREPPE.podest + (GARAGENTREPPE.stufen - 1) * GARAGENTREPPE.tritt;
/** Zwischen den Tischen bei den Terrarien ist es eng. Die Platten reichen ihm nur ans Schienbein, sein Bauch ragt darüber hinweg: So nah darf es an ihre Kanten. */
const AN_TISCHEN = 1.1;
const RAUMTISCHE: ReadonlySet<string> = new Set(['momotisch', 'futtertisch', 'planettisch', 'beckentisch']);
/** Vom Schuhkarton bleibt es weiter weg als von Möbeln: Dort sitzt jemand darin und sähe seine Schuhspitze durch die Pappe kommen. */
const KARTONRAND = PAPPE.dicke + 0.7;
/**
 * Woran es außen herumgeht: Mauern, seine großen Möbel, die Tische und der Schuhkarton. Woran die Menschen im Garten hochklettern müssen,
 * das reicht ihm nur bis ans Knie: Darüber steigt es weg, sonst bliebe es an der ersten Hecke stehen, und nur sein Arm liefe weiter.
 */
const IM_WEG: readonly (Rechteck & { knapp?: true })[] = [
  ...MAUERN, ...HOCHPLATTEN.map((f) => (RAUMTISCHE.has(f.art) ? { ...f, knapp: true as const } : f)), ...MOEBEL.filter((m) => m.y > SCHRITTHOCH && m.art !== 'lampenstange' && m.art !== 'saeule' && m.art !== 'stuhlbein'),
  { x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2, b: KARTON.x1 - KARTON.x0 + 2 * KARTONRAND, t: KARTON.z1 - KARTON.z0 + 2 * KARTONRAND },
  ...MOEBEL.filter((m) => m.art === 'lampenstange'),
  // Das Terrarium ist innen begehbar, aber nicht für das Alien.
  { x: (GLASHAUS.x0 + GLASHAUS.x1) / 2, z: (GLASHAUS.z0 + GLASHAUS.z1) / 2, b: GLASHAUS.x1 - GLASHAUS.x0, t: GLASHAUS.z1 - GLASHAUS.z0 },
  // Ins Aquarium langt es nur hinein. Ohne Höhe, denn davor stellen darf es sich: Durch Glas sieht es hindurch.
  { x: (BECKEN.x0 + BECKEN.x1) / 2, z: (BECKEN.z0 + BECKEN.z1) / 2, b: BECKEN.x1 - BECKEN.x0, t: BECKEN.z1 - BECKEN.z0 },
  // Von der Treppe in die Garage steigt es nicht zur Seite hinunter, solange die noch höher ist als eine Stufe.
  ...[GARAGENTOR.von, GARAGENTOR.bis].map((z): Rechteck => ({ x: GARAGE.x0 + SEITLICH / 2, z, b: SEITLICH, t: 0.1 })),
  ...BADTEILE.filter((f) => f.y - (f.dicke ?? f.y) < SCHRITTHOCH && f.y > SCHRITTHOCH && !f.griffig),
  // Am Riesenbaum geht es außen herum. Unter Ast und Pilzen hindurch, über Stamm und Mäher steigt es hinweg.
  ...WILDTEILE.filter((f) => f.art === 'baumwand'),
  ...HANDWAENDE, ...HINDERNISSE.filter((h) => h.y > SCHRITTHOCH && !GRIFFIG.has(h.art)),
  ...GARTENTUEREN.filter((t) => t.bis - t.von < KOPFBREIT).map((t) => { const quer = t.bei + (t.seite * AUSSENWAND) / 2, m = (t.von + t.bis) / 2, l = t.bis - t.von; return t.achse === 'x' ? { x: quer, z: m, b: AUSSENWAND, t: l } : { x: m, z: quer, b: l, t: AUSSENWAND }; }),
];

const imAnbau = (r: typeof BAD | typeof HEIZRAUM | typeof TERRARIENRAUM, t: { von: number; bis: number }, x: number, z: number, radius: number): boolean => (z < r.z0 + radius ? x > t.von + radius && x < t.bis - radius : x > r.x0 + radius && x < r.x1 - radius);
/** Steht es hier nirgends drin? */
export function platzDa(x: number, z: number, radius = LEIBRADIUS): boolean {
  // Die Garage reicht rechts weiter hinaus als der Garten.
  const inGarage = x > GARAGE.x0 - radius && z > GARAGE.z0 + radius && z < GARAGE.z1 - radius;
  if (x < GRUND.x0 + radius || x > (inGarage ? GARAGE.x1 : GRUND.x1) - radius || z < GRUND.z0 + radius || z > WILDGARTEN.z1 - radius) return false;
  // Hinter dem Haus geht es zu Fuß nur durch seine drei Türen weiter, und dort sind nur Bad, Heizraum und Terrarien. Die Garage daneben ragt ein Stück weiter nach hinten; ihre Wände halten HANDWAENDE. Den Spinnentunnel dazwischen halten die Wände frei von ihm.
  // Hinein in den Wildgarten kommt es nur als Geist, denn zwischen ihm und dem Bad ist überall Wand.
  if (imWildgarten({ x, z })) { if (!imWildgartenMit({ x, z }, radius)) return false; }
  else if (z > INNEN.z1 - radius && !inGarage && !imAnbau(BAD, BADTUER, x, z, radius) && !imAnbau(HEIZRAUM, HEIZTUER, x, z, radius) && !imAnbau(TERRARIENRAUM, TERRARIENTUER, x, z, radius)) return false;
  return IM_WEG.every((f) => {
    const dx = Math.max(0, Math.abs(x - f.x) - f.b / 2), dz = Math.max(0, Math.abs(z - f.z) - f.t / 2);
    // Ein Haar Luft: Wer genau eine Leibesbreite davor steht, soll nicht am letzten Rechenrest scheitern.
    const r = f.knapp ? Math.min(radius, AN_TISCHEN) : radius;
    return dx * dx + dz * dz >= r * r - 1e-9;
  });
}

const BREIT = Math.round(Math.max(GRUND.x1, GARAGE.x1) - GRUND.x0), TIEF = Math.round(WILDGARTEN.z1 - GRUND.z0), ZAHL = BREIT * TIEF;
const mitteX = (n: number): number => GRUND.x0 + (n % BREIT) + 0.5, mitteZ = (n: number): number => GRUND.z0 + Math.floor(n / BREIT) + 0.5;
const zelle = (x: number, z: number): number =>
  klemme(Math.floor(z - GRUND.z0), 0, TIEF - 1) * BREIT + klemme(Math.floor(x - GRUND.x0), 0, BREIT - 1);
const FREI = Uint8Array.from({ length: ZAHL }, (_, n) => (platzDa(mitteX(n), mitteZ(n)) ? 1 : 0));
/** Reichen Möbel höher als sein Arm, stellt es sich nicht dahinter. */
const HOCH = IM_WEG.filter((f) => 'y' in f && (f as { y: number }).y > 4.4 && (f as Rechteck).b > 1);

/** Geradeaus von a nach b, ohne irgendwo anzustoßen? */
function gerade(ax: number, az: number, bx: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  for (let i = 1; i <= n; i++) if (!platzDa(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}
function hinterMoebel(a: Punkt, b: Punkt): boolean {
  for (let i = 1; i < 8; i++) {
    const x = a.x + ((b.x - a.x) * i) / 8, z = a.z + ((b.z - a.z) * i) / 8;
    if (HOCH.some((f) => Math.abs(x - f.x) < f.b / 2 && Math.abs(z - f.z) < f.t / 2)) return true;
  }
  return false;
}

/** Am liebsten so weit von der Hand weg; näher als `NAH` und weiter als `FERN` wird es unbequem. */
const ABSTAND = 5.4, NAH = 4.2, FERN = 7;
/** So viel besser muss ein anderer Platz sein, damit es sich dafür in Bewegung setzt. */
const TREUE = 1.2;
const NEU_SUCHEN = 0.2;
/**
 * Geradeaus durch die Wand. `umweg`: So viel kürzer als der Fußweg muss es sein. Dabei schwebt es `hoch` über dem Boden, und zwar langsamer, als es rennt: Wer es
 * aus der Wand kommen sieht, hat noch einen Augenblick. In `blende` Sekunden löst es sich auf und wird am Ende wieder fest; danach sammelt es sich kurz.
 */
export const GEISTERWEG = { umweg: 5, tempo: 13, dauer: { von: 0.7, bis: 2.6 }, hoch: 0.7, blende: 0.22, pause: 0.25 } as const;
/** Meter je Sekunde. Seine Hand ist schneller, dafür ist der Arm lang. */
const TEMPO = { schlendern: 4, rennen: 17, kraft: 30 } as const;
const DREHEN = 5.5;
/** So straff (je Sekunde) folgt der Körper dem Boden, wenn der ansteigt. */
const STEIGT = 7;

export interface Laufziel {
  /** Wonach es greift; steht es an einer Station, deren Ort. */
  ort: Punkt;
  /** Hier will es genau stehen und dorthin schauen, statt sich einen Platz bei der Hand zu suchen. */
  winkel?: number;
}

export class Koerperweg {
  x = 27;
  z = 30;
  /** Wie bei den Figuren: 0 schaut nach +z, positiv nach +x. */
  winkel = 0;
  vx = 0;
  vz = 0;
  /** Wie sehr es gerade ein Geist ist, 0 bis 1. Nur dann geht es durch Wände. */
  geist = 0;
  /** So hoch liegt im Bild der Boden unter ihm (ebene.ts), geglättet: Auf der Treppe zur Garage steigt der Körper gleichmäßig, nur die Füße gehen Stufe für Stufe. */
  boden = 0;
  /** So hoch schweben seine Füße gerade über dem Boden; nur als Geist mehr als 0. */
  get hoehe(): number { return GEISTERWEG.hoch * this.geist; }
  private durch: { von: Punkt; nach: Punkt; t: number; dauer: number } | null = null;
  private ruhe = 0;
  private gestellt = false;
  private platz = -1;
  private seit = Infinity;
  private letztes: Punkt = { x: NaN, z: NaN };
  private readonly weit = new Float32Array(ZAHL);
  private readonly vor = new Int32Array(ZAHL);
  private readonly schlange = new Int32Array(ZAHL * 8);

  get tempo(): number { return Math.hypot(this.vx, this.vz); }
  /** Der nächste Schritt stellt es sofort an seinen Platz. */
  neu(): void { this.gestellt = false; this.durch = null; this.geist = this.ruhe = 0; }

  schritt(dt: number, ziel: Laufziel | null): void {
    const war = this.gestellt;
    this.gehe(dt, ziel);
    if (!this.durch) this.boden = war ? zieh(this.boden, bodenhoehe(this), STEIGT, dt) : bodenhoehe(this);
  }
  private gehe(dt: number, ziel: Laufziel | null): void {
    this.ruhe = Math.max(0, this.ruhe - dt);
    if (this.durch) { this.geistere(dt, this.durch, ziel?.ort ?? null); return; }
    if (!ziel) { this.bremse(dt); return; }
    const { ort } = ziel, fest = ziel.winkel !== undefined;
    this.seit += dt;
    if (!this.gestellt || this.seit > NEU_SUCHEN || Math.hypot(ort.x - this.letztes.x, ort.z - this.letztes.z) > 3) {
      this.seit = 0;
      this.letztes = { x: ort.x, z: ort.z };
      this.miss(this.gestellt ? zelle(this.x, this.z) : -1);
      this.platz = fest ? this.naechsteZelle(ort) : this.besterPlatz(ort);
    }
    let hx = mitteX(this.platz), hz = mitteZ(this.platz);
    if (fest && platzDa(ort.x, ort.z)) { hx = ort.x; hz = ort.z; }
    if (!this.gestellt) {
      this.gestellt = true;
      Object.assign(this, { x: hx, z: hz, vx: 0, vz: 0, winkel: ziel.winkel ?? Math.atan2(ort.x - hx, ort.z - hz) });
      return;
    }
    const luft = Math.hypot(hx - this.x, hz - this.z);
    if (luft > 1 && this.weit[this.platz]! > luft + GEISTERWEG.umweg) {
      if (this.ruhe > 0) this.bremse(dt);
      else this.durch = { von: { x: this.x, z: this.z }, nach: { x: hx, z: hz }, t: 0, dauer: klemme(luft / GEISTERWEG.tempo, GEISTERWEG.dauer.von, GEISTERWEG.dauer.bis) };
      return;
    }
    this.laufe(dt, hx, hz);
    const rest = Math.hypot(hx - this.x, hz - this.z), hin = Math.atan2(ort.x - this.x, ort.z - this.z);
    // Unterwegs schaut es, wohin es läuft; nahe am Ziel zu seiner Hand. Rückwärts weicht es, ohne sich umzudrehen.
    let soll = fest && rest < 2.5 ? ziel.winkel! : hin;
    if (this.tempo > 4 && rest > 3) soll = Math.atan2(this.vx, this.vz);
    else if (!fest && Math.hypot(ort.x - this.x, ort.z - this.z) < 1.5) soll = this.winkel;
    this.drehe(dt, soll);
  }
  private drehe(dt: number, soll: number): void {
    const d = Math.atan2(Math.sin(soll - this.winkel), Math.cos(soll - this.winkel));
    this.winkel += klemme(d * 6, -DREHEN, DREHEN) * dt;
  }

  /** Schwebt los, wird unterwegs durchscheinend und am Ziel wieder fest. Keine Wand hält es auf und kein Tisch. */
  private geistere(dt: number, d: NonNullable<Koerperweg['durch']>, hand: Punkt | null): void {
    d.t = Math.min(d.dauer, d.t + dt);
    const u = d.t / d.dauer, dx = d.nach.x - d.von.x, dz = d.nach.z - d.von.z;
    this.x = d.von.x + dx * u;
    this.z = d.von.z + dz * u;
    this.vx = dx / d.dauer;
    this.vz = dz / d.dauer;
    this.geist = klemme(Math.min(d.t, d.dauer - d.t) / GEISTERWEG.blende, 0, 1);
    this.boden = bodenhoehe(d.von) + (bodenhoehe(d.nach) - bodenhoehe(d.von)) * stufe(0, 1, u);
    if (hand) this.drehe(dt, Math.atan2(hand.x - this.x, hand.z - this.z));
    if (d.t < d.dauer) return;
    this.durch = null;
    this.vx = this.vz = this.geist = 0;
    this.ruhe = GEISTERWEG.pause;
    this.seit = Infinity;
  }

  private bremse(dt: number): void { const f = Math.exp(-6 * dt); this.vx *= f; this.vz *= f; }

  private laufe(dt: number, hx: number, hz: number): void {
    // Bis zum fernsten Punkt des Wegs, der geradeaus zu erreichen ist.
    let zx = hx, zz = hz, weg = Math.hypot(hx - this.x, hz - this.z);
    if (weg > 0.6 && !gerade(this.x, this.z, hx, hz)) {
      for (let n = this.platz, i = 0; n >= 0 && i < ZAHL; n = this.vor[n]!, i++) {
        if (this.vor[n]! < 0 || gerade(this.x, this.z, mitteX(n), mitteZ(n))) { zx = mitteX(n); zz = mitteZ(n); break; }
      }
      weg = Math.max(weg, this.weit[this.platz]!);
    }
    const dx = zx - this.x, dz = zz - this.z, l = Math.hypot(dx, dz);
    const tempo = l < 0.04 ? 0 : Math.min(klemme(TEMPO.schlendern + 1.5 * (weg - 1), 1.5, TEMPO.rennen), Math.sqrt(2 * TEMPO.kraft * 0.5 * weg));
    const f = l > 1e-6 ? tempo / l : 0, ax = dx * f - this.vx, az = dz * f - this.vz, a = Math.hypot(ax, az), g = a > TEMPO.kraft * dt ? (TEMPO.kraft * dt) / a : 1;
    this.vx += ax * g;
    this.vz += az * g;
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    // Gleitet an der Kante entlang. Steht es ausnahmsweise zu eng, darf es sich nur befreien.
    if (platzDa(nx, nz) || !platzDa(this.x, this.z)) { this.x = nx; this.z = nz; }
    else if (platzDa(nx, this.z)) { this.x = nx; this.vz = 0; }
    else if (platzDa(this.x, nz)) { this.z = nz; this.vx = 0; }
    else this.vx = this.vz = 0;
  }

  /** Wie weit ist es zu jeder freien Zelle? `von` = −1: überall gleich weit, für den ersten Platz. */
  private miss(von: number): void {
    const { weit, vor, schlange } = this;
    weit.fill(von < 0 ? 0 : Infinity);
    vor.fill(-1);
    if (von < 0) return;
    let start = von;
    if (!FREI[start]) start = this.naechsteZelle({ x: this.x, z: this.z });
    weit[start] = 0;
    let a = 0, b = 0;
    schlange[b++] = start;
    while (a < b) {
      const n = schlange[a++]!, x = n % BREIT, z = (n - x) / BREIT, w = weit[n]!;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, nz = z + dz, m = nz * BREIT + nx;
        if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= BREIT || nz >= TIEF || !FREI[m]) continue;
        // Über Eck nur, wo beide Nachbarn frei sind, sonst schnitte es die Kante.
        if (dx !== 0 && dz !== 0 && !(FREI[n + dx] && FREI[n + dz * BREIT])) continue;
        const neu = w + (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
        if (neu >= weit[m]! - 1e-3 || b >= schlange.length) continue;
        weit[m] = neu;
        vor[m] = n;
        schlange[b++] = m;
      }
    }
  }

  private naechsteZelle(p: Punkt): number {
    let bester = -1, d = Infinity;
    for (let n = 0; n < ZAHL; n++) {
      if (!FREI[n]) continue;
      const e = Math.hypot(mitteX(n) - p.x, mitteZ(n) - p.z);
      if (e < d) { d = e; bester = n; }
    }
    return bester;
  }

  private besterPlatz(hand: Punkt): number {
    let bester = this.platz < 0 ? 0 : this.platz, preis = this.platz < 0 ? Infinity : this.preis(this.platz, hand) - TREUE;
    for (let n = 0; n < ZAHL; n++) {
      if (!FREI[n]) continue;
      const p = this.preis(n, hand, preis);
      if (p < preis) { preis = p; bester = n; }
    }
    return bester;
  }
  /** Weite Wege, unbequeme Abstände und eine Mauer dazwischen kosten. Ab `genug` rechnet es nicht zu Ende. */
  private preis(n: number, hand: Punkt, genug = Infinity): number {
    const ort = { x: mitteX(n), z: mitteZ(n) }, d = Math.hypot(ort.x - hand.x, ort.z - hand.z);
    // Zu Fuß oder als Geist geradeaus, was kürzer ist.
    const weg = Math.min(this.weit[n]!, this.gestellt ? Math.hypot(ort.x - this.x, ort.z - this.z) + GEISTERWEG.umweg : 0);
    const p = 0.45 * weg + 0.3 * Math.abs(d - ABSTAND) + 3 * Math.max(0, d - FERN) + 2.5 * Math.max(0, NAH - d);
    if (!(p < genug)) return Infinity;
    return p + (freieSicht(ort, hand, 0.5) ? 0 : 40) + (hinterMoebel(ort, hand) ? 12 : 0);
  }
}

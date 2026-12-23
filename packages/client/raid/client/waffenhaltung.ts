// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/waffenhaltung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12. (Niklas: „Halteanimationen deutlich epischer, 5 % Pinguine aus Madagascar“): Haltung je Waffe in Ruhe, beim Laufen und Rennen,
// eigenes Ziehen, Rückstoß mit dem ganzen Körper, Trägheit, Kleinigkeiten im Stand, kurzes Nicken nach dem Nachladen und Heldenpose.
// Nur Werte und Kurven, ohne three – figur.ts wendet sie an. Alles im Körperraum der Figur (m, rad; vorn = +z, rechte Hand bei −x).
// Grenzen (Auftrag): Ziehen 0,32 s, Zielen, Schuss und Nachladen zeitlich wie vorher; beim Zielen (zt = 1) und im Schussbild bleibt alles
// wie vorher (Mündung ±3 cm, Probe waffenhaltung.cjs); Schuss und Zielen brechen jede Zusatzbewegung im selben Bild ab.
import { DINGE, type Art } from '../../../raid-kern/src/kampf.ts';

export interface Lage { x: number; y: number; z: number; rx: number; ry: number; rz: number }
const L = (x: number, y: number, z: number, rx: number, ry = 0, rz = 0): Lage => ({ x, y, z, rx, ry, rz });

/** Ziehen dauert wie vorher 0,32 s (figur.ts zählt zieh 1 → 0) */
export const ZIEH_DAUER = 0.32;
/** Schulter des Waffenarms und Spitze der hängenden Flosse (= alte Ruhelage der Hand, Messung flossen.cjs) */
export const SCHULTER = L(-0.3, 0.9, 0.04, 0), SCHULTER2 = L(0.3, 0.9, 0.04, 0), FLOSSE_SPITZE = L(-0.56, 0.44, 0.1, 0);
/** Lauf- und Renntempo (gemeinsam/bewegung.ts LAUF, RENNEN) */
const LAUF = 4.2, RENNEN = 6.8;

export const LANG: ReadonlySet<Art> = new Set<Art>(['schrot', 'gewehr', 'sturm', 'mp', 'werfer']);

interface Haltung {
  /** Hand im Stand, beim Laufen und Rennen */
  stand: Lage; lauf: Lage; renn: Lage;
  /** Ziehen: Ausgang (Holster, Rücken, Hüfte) und Schwung (Überschlag nach oben), dazu Drehung um den Abzugsfinger (rad) */
  von: Lage; schwung: Lage; dreh: number;
  /** Rückstoß-Wucht 0 … 1,2 (Oberkörper, Kopf, Füße) und Masse für die Trägheit */
  wucht: number; masse: number;
  /** Körper im Stand etwas tiefer (breiter Stand), m */
  tief: number;
  /** beim Ziehen kurz durchladen: Ruck nach hinten in diesem Abschnitt des Ziehens [von, bis, Weg m] */
  durch?: [number, number, number];
}
/** Werte je Waffe. Hand im Bereich des Arms (Schulter–Hand ≤ 0,52 m, Test) und außerhalb des Rumpfs */
export const HALTUNG: Partial<Record<Art, Haltung>> = {
  // Ruhe und Rennen von Pistole, MP, Sturmgewehr und Werfer: rechts außen und tief, damit aus der Spielkamera mindestens so viel Waffe frei ist wie auf 629f3c1 (Pixel gemessen, 3 Skins)
  // tief und bereit: rechts neben der Hüfte, Mündung schräg nach außen zum Boden
  pistole: { stand: L(-0.57, 0.53, 0.25, 0.95, -0.62, 0.42), lauf: L(-0.56, 0.49, 0.11, 0.52, -0.21, 0.3), renn: L(-0.56, 0.49, 0.11, 0.52, -0.21, 0.3),
    von: L(-0.56, 0.47, -0.1, 1.6, 0, 0.3), schwung: L(-0.5, 0.72, 0.3, -0.35), dreh: 0, wucht: 0.35, masse: 0.6, tief: 0 },
  // lässig aus der Hüfte, etwas gekantet; beim Ziehen einmal um den Finger
  revolver: { stand: L(-0.6, 0.5, 0.14, 0.3, -0.2, -0.3), lauf: L(-0.6, 0.51, 0.16, 0.35, -0.2, -0.3), renn: L(-0.56, 0.55, 0.18, 0.9, 0, -0.2),
    von: L(-0.58, 0.48, -0.05, 1.4), schwung: L(-0.6, 0.7, 0.25, -0.4, 0, -0.5), dreh: -Math.PI * 2, wucht: 0.65, masse: 0.6, tief: 0 },
  // Langwaffen in Ruhe nach außen gedreht (ry < 0): genau nach vorn zeigend sah man aus der Spielkamera nur das Kolbenende
  // eng an der rechten Seite, Lauf fast waagerecht nach außen; beim Rennen etwas höher
  mp: { stand: L(-0.6, 0.66, 0.09, -0.08, -0.78, -0.26), lauf: L(-0.6, 0.65, 0.09, -0.12, -0.78, -0.26), renn: L(-0.63, 0.62, 0.1, -0.26, -0.8, -0.28),
    von: L(-0.5, 0.5, -0.12, 1.2, 0, 0.8), schwung: L(-0.45, 0.85, 0.3, -0.5, 0.3, -0.4), dreh: 0, wucht: 0.22, masse: 0.9, tief: 0.01, durch: [0.66, 0.84, 0.05] },
  // breit im Stand, an der rechten Seite, Lauf nach rechts vorn und leicht hoch (vor dem Körper verdeckte sie aus der Spielkamera der Kopf); beim Ziehen durchladen
  schrot: { stand: L(-0.6, 0.62, 0.1, -0.22, -0.8, -0.26), lauf: L(-0.6, 0.62, 0.1, -0.18, -0.8, -0.24), renn: L(-0.62, 0.62, 0.1, -0.08, -0.84, -0.14),
    von: L(-0.56, 0.5, -0.1, 0.9, -0.3), schwung: L(-0.48, 0.8, 0.32, -0.3, 0.2, 0.1), dreh: 0, wucht: 1, masse: 1.3, tief: 0.035, durch: [0.6, 0.84, 0.09] },
  // bereit an der rechten Seite, Mündung leicht hoch; beim Rennen höher und weiter außen
  sturm: { stand: L(-0.57, 0.59, 0.07, -0.22, -0.67, -0.26), lauf: L(-0.58, 0.6, 0.07, -0.26, -0.69, -0.25), renn: L(-0.68, 0.68, 0.1, -0.4, -0.8, -0.2),
    von: L(-0.52, 0.52, -0.14, 1.1, 0, 0.9), schwung: L(-0.46, 0.9, 0.3, -0.35, 0.2, -0.3), dreh: 0, wucht: 0.45, masse: 1.1, tief: 0.015, durch: [0.68, 0.84, 0.05] },
  // ruhig: lang an der Seite, Lauf waagerecht nach rechts vorn, auch beim Rennen (vor dem Körper verdeckte es der Kopf)
  gewehr: { stand: L(-0.64, 0.6, 0.1, 0, -0.75), lauf: L(-0.64, 0.6, 0.1, 0.02, -0.75), renn: L(-0.64, 0.6, 0.1, -0.04, -0.76, -0.04),
    von: L(-0.56, 0.5, -0.12, 1.0, -0.2, 0.6), schwung: L(-0.5, 0.85, 0.3, -0.3, 0, -0.2), dreh: 0, wucht: 0.85, masse: 1.3, tief: 0.01, durch: [0.66, 0.84, 0.06] },
  // schwer in der Armbeuge, Rohr an der Schulter vorbei schräg hoch; beim Ziehen hochgewuchtet und abgesetzt
  werfer: { stand: L(-0.58, 0.68, 0.09, -0.72, -0.84, -0.1), lauf: L(-0.58, 0.68, 0.09, -0.7, -0.84, -0.1), renn: L(-0.58, 0.68, 0.09, -0.69, -0.84, -0.1),
    von: L(-0.55, 0.5, -0.05, 0.8, 0, 0.4), schwung: L(-0.45, 1.02, 0.15, -0.5), dreh: 0, wucht: 1.2, masse: 2, tief: 0.04 },
  // kampfbereit: Klinge schräg hoch vor der Schulter; gezogen über die Schulter vom Rücken
  machete: { stand: L(-0.52, 0.68, 0.3, -0.5, 0.1, 0.25), lauf: L(-0.54, 0.62, 0.24, -0.2, 0.1, 0.2), renn: L(-0.55, 0.62, 0.12, 0.35, 0, 0.25),
    von: L(-0.4, 1.02, -0.12, -2.4), schwung: L(-0.55, 0.95, 0.3, -0.9, 0, 0.3), dreh: 0, wucht: 0, masse: 0.7, tief: 0.01 },
  // kampfbereit neben der Hüfte, Haken schräg nach rechts außen (auf der Schulter ragte es bis ans Fadenkreuz); beim Ziehen hinter der Schulter hervorgerissen (kein Überschlag: das lange Eisen fuhr dabei in den Boden)
  brecheisen: { stand: L(-0.6, 0.62, 0.12, -0.9, -1.2), lauf: L(-0.6, 0.62, 0.12, -0.85, -1.2), renn: L(-0.6, 0.6, 0.12, -0.75, -1.2),
    von: L(-0.62, 0.95, -0.2, -2.2, 0, -0.6), schwung: L(-0.58, 0.72, 0.36, -1.45, 0, 0), dreh: 0, wucht: 0, masse: 1, tief: 0.01 },
};

const klemm = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const glatt = (u: number) => { u = klemm(u); return u * u * (3 - 2 * u); };
const mischen = (a: Lage, b: Lage, t: number, z: Lage) => {
  z.x = a.x + (b.x - a.x) * t; z.y = a.y + (b.y - a.y) * t; z.z = a.z + (b.z - a.z) * t;
  z.rx = a.rx + (b.rx - a.rx) * t; z.ry = a.ry + (b.ry - a.ry) * t; z.rz = a.rz + (b.rz - a.rz) * t; return z;
};
const kopie = (a: Lage, z: Lage) => mischen(a, a, 0, z);

/** Ruhelage bis 22.12.: Griff an der Flossenspitze; weiter für Heilzeug, Granaten, Faust und beim Rutschen (rutschbild.ts rechnet darauf) */
function alteRuhe(art: Art, z: Lage): Lage {
  const lang = LANG.has(art), fern = DINGE[art]?.typ === 'fern';
  z.x = -0.56; z.y = 0.44; z.z = 0.1; z.rx = lang ? -0.38 : fern ? 1.05 : 0.95; z.ry = lang ? -0.55 : 0; z.rz = 0; return z;
}
const _alt = L(0, 0, 0, 0);

/** Hand ohne Zielen: Stand → Laufen → Rennen nach Tempo, beim Laufen leichtes Wippen. Waffen ohne Eintrag (Heilzeug, Granaten, Faust) wie vorher */
export function ruheLage(art: Art, tempo: number, phase: number, z: Lage, rutscht = 0): Lage {
  const h = HALTUNG[art];
  if (!h || rutscht >= 1) return alteRuhe(art, z);
  const a = klemm(tempo / LAUF), r = glatt((tempo - LAUF) / (RENNEN - LAUF));
  mischen(h.stand, h.lauf, a, z);
  if (r > 0) { const x = z.x, y = z.y, zz = z.z, rx = z.rx, ry = z.ry, rz = z.rz; mischen({ x, y, z: zz, rx, ry, rz }, h.renn, r, z); }
  const w = Math.min(1, tempo / LAUF) * Math.min(1, h.masse);
  z.y += Math.abs(Math.sin(phase)) * 0.025 * w; z.rz += Math.sin(phase) * 0.05 * w; z.rx += Math.cos(phase * 2) * 0.03 * w;
  return rutscht > 0 ? mischen(z, alteRuhe(art, _alt), rutscht, z) : z;
}

/** Ziehen: p = 0 (Anfang) … 1 (fertig, = ende). Ausholen aus dem Holster, Schwung über die Endlage hinaus, hartes Einrasten.
 *  Ohne Eintrag die alte Bewegung (von unten rechts hoch). Gibt zusätzlich die Körperdrehung zurück. */
export function ziehLage(art: Art, p: number, ende: Lage, z: Lage): { dreh: number; nick: number } {
  p = klemm(p);
  const h = HALTUNG[art];
  if (!h) { // alte Bewegung (figur.ts bis 22.12.)
    const k = (1 - p) * (1 - p);
    kopie(ende, z); z.y -= 0.34 * k; z.x -= 0.08 * k; z.z -= 0.12 * k; z.rx += 1.1 * k; z.rz += 0.35 * k; return { dreh: 0, nick: 0 };
  }
  // Überschuss kurz vor dem Einrasten: Mündung etwas hoch, Hand 3 cm darüber
  const ueber = { x: ende.x, y: ende.y + 0.03, z: ende.z + 0.02, rx: ende.rx - 0.16, ry: ende.ry, rz: ende.rz };
  if (p < 0.42) { const u = p / 0.42; mischen(h.von, h.schwung, u * u * (3 - 2 * u), z); }
  else if (p < 0.84) { const u = (p - 0.42) / 0.42; mischen(h.schwung, ueber, 1 - (1 - u) ** 3, z); }
  else { const u = (p - 0.84) / 0.16; mischen(ueber, ende, u ** 2, z); } // hart: wird zum Ende schneller
  if (h.dreh) z.rx += h.dreh * (1 - glatt(p / 0.8));
  if (h.durch) { const [a, b, weg] = h.durch, u = (p - a) / (b - a); if (u > 0 && u < 1) { const s = Math.sin(u * Math.PI); z.z -= weg * s; z.rx -= 0.1 * s; } }
  // Werfer: schweres Absetzen auf der Schulter (Körper sackt mit); alle: Oberkörper holt zur Waffenseite aus und dreht zurück
  return { dreh: -0.22 * Math.sin(Math.PI * Math.min(1, p / 0.6)) * Math.min(1, h.masse), nick: p > 0.8 ? 0.06 * Math.sin(((p - 0.8) / 0.2) * Math.PI) * Math.min(1.5, h.masse) : 0 };
}

/** Rückstoßkurve des Körpers: 0 im Schussbild (Mündung bleibt, wo sie war), schnell auf 1, federt mit kleinem Überschwingen zurück */
export function rueckKurve(t: number): number {
  if (t <= 0 || t > 0.7) return 0;
  const H = 0.05;
  return t < H ? Math.sin((t / H) * Math.PI / 2) : Math.exp(-(t - H) * 7.5) * Math.cos((t - H) * 10);
}
export const wucht = (art: Art) => HALTUNG[art]?.wucht ?? (DINGE[art]?.typ === 'fern' ? 0.3 : 0);

/** Was die Haltung in diesem Bild dazugibt (alles 0 = wie vorher) */
export interface Zusatz {
  /** Hand: Ziel-Lage (Stand-Kleinigkeit, Heldenpose) mit Anteil */
  hand: Lage; handAnteil: number;
  /** Hand: Versatz durch Trägheit */
  traegZ: number; traegRx: number;
  /** Körper: Neigung vor (+) / zurück, Drehung, Seitkippen, Weg nach hinten (Füße), Höhe */
  rx: number; ry: number; rz: number; z: number; y: number;
  /** linke Hand an die Waffe (Körperraum), Anteil */
  links: Lage; linksAnteil: number;
}
export type StandArt = 'magazin' | 'schulter' | 'ruck';
/** Kleinigkeiten im Stand: erst nach STAND_AB s, dann alle STAND_TAKT s eine für STAND_DAUER s */
export const STAND_AB = 3.5, STAND_TAKT = 4.2, STAND_DAUER = 1.4;
const NICK_DAUER = 0.34, HELD_DAUER = 1.0;

export interface Eingang {
  art: Art; tempo: number; dt: number;
  /** Zielanteil 0..1 (auch Anschlag nach dem Schuss) */
  zt: number;
  /** nichts anderes läuft (kein Schlag, Laden, Heilen, Ziehen, nicht am Boden, nicht in der Luft oder im Auto) */
  frei: boolean;
}

/** Zustand je Figur. schuss() und Zielen brechen Stand, Nicken und Heldenpose im selben Bild ab. */
export class Haltungslauf {
  readonly zusatz: Zusatz = { hand: L(0, 0, 0, 0), handAnteil: 0, traegZ: 0, traegRx: 0, rx: 0, ry: 0, rz: 0, z: 0, y: 0, links: L(0, 0, 0, 0), linksAnteil: 0 };
  /** Sekunden seit dem letzten Schuss (groß = keiner) und dessen Wucht */
  schussZeit = 9; private schussWucht = 0;
  standZeit = 0; nickZeit = 9; heldZeit = 9;
  private heldPause = 0; private ladungen = 0; private zufall = 1;
  private tempoAlt = 0; private beschl = 0; private traeg = 0; private traegV = 0;
  /** gerade laufende Stand-Kleinigkeit (null = keine) – für Proben und Tests */
  standJetzt: StandArt | null = null;

  schuss(art: Art) { this.schussZeit = 0; this.schussWucht = wucht(art); this.abbrechen(); this.traeg = this.traegV = 0; }
  abbrechen() { this.standZeit = 0; this.nickZeit = 9; this.heldZeit = 9; this.standJetzt = null; }
  /** Nachladen fertig: jedes dritte Mal ein kurzes, zackiges Nicken (selten) */
  ladeEnde() { if (++this.ladungen % 3 === 1) this.nickZeit = 0; }
  /** nach einem Kill: Heldenpose, höchstens alle 12 s und nur jedes zweite Mal (erzwingen für Proben) */
  heldenpose(erzwingen = false) {
    if (!erzwingen && (this.heldPause > 0 || this.wuerfel() < 0.5)) return false;
    this.heldZeit = 0; this.heldPause = 12; this.standZeit = 0; this.standJetzt = null; return true;
  }
  private wuerfel() { this.zufall = (this.zufall * 16807) % 2147483647; return this.zufall / 2147483647; }

  schritt(e: Eingang): Zusatz {
    const z = this.zusatz, h = HALTUNG[e.art];
    z.handAnteil = 0; z.linksAnteil = 0; z.rx = z.ry = z.rz = z.z = z.y = 0;
    this.heldPause = Math.max(0, this.heldPause - e.dt);
    // Zielen bricht alles ab (Mündung wie vorher); Laufen beendet Stand und Heldenpose
    if (e.zt > 0) this.abbrechen();
    if (e.tempo > 0.4 || !e.frei) { this.standZeit = 0; this.standJetzt = null; }
    if (e.tempo > 0.8 || !e.frei) this.heldZeit = 9;
    // Rückstoß (Wert zu Beginn des Bildes: im Schussbild 0)
    const f = rueckKurve(this.schussZeit) * this.schussWucht;
    this.schussZeit += e.dt;
    if (f) { z.rx -= 0.11 * f; z.z -= 0.06 * f; z.ry += 0.05 * f; z.y -= 0.012 * Math.abs(f); }
    // Trägheit: Beschleunigen kippt die Waffe zurück, Anhalten schwingt sie nach vorn und federt aus
    const dt = Math.max(1e-4, e.dt), a = (e.tempo - this.tempoAlt) / dt; this.tempoAlt = e.tempo;
    this.beschl += (klemm(a, -40, 40) - this.beschl) * Math.min(1, dt * 20);
    const m = h?.masse ?? 0.5;
    this.traegV += (-90 * this.traeg - 9 * this.traegV - this.beschl * 0.012 * m) * dt;
    this.traeg = klemm(this.traeg + this.traegV * dt, -0.07, 0.07);
    const frei = 1 - klemm(e.zt);
    z.traegZ = this.traeg * frei; z.traegRx = -this.traeg * 2.2 * frei;
    if (h) z.y -= h.tief * frei * (1 - klemm(e.tempo / LAUF));
    // Nicken nach dem Nachladen
    if (this.nickZeit < NICK_DAUER) { const u = this.nickZeit / NICK_DAUER; z.rx += 0.15 * (u < 0.3 ? Math.sin((u / 0.3) * Math.PI / 2) : 1 - glatt((u - 0.3) / 0.7)); this.nickZeit += dt; }
    // Heldenpose: Waffe senkrecht neben den Kopf, Brust raus, zur Seite gedreht
    if (this.heldZeit < HELD_DAUER) {
      const u = this.heldZeit, k = u < 0.1 ? glatt(u / 0.1) : u > HELD_DAUER - 0.2 ? 1 - glatt((u - HELD_DAUER + 0.2) / 0.2) : 1;
      z.hand.x = -0.46; z.hand.y = 1.04; z.hand.z = 0.16; z.hand.rx = -1.35; z.hand.ry = -0.1; z.hand.rz = 0.15; z.handAnteil = k;
      z.rx -= 0.07 * k; z.ry += 0.3 * k; this.heldZeit += dt;
    }
    // Kleinigkeiten im Stand
    if (h && e.frei && e.tempo <= 0.4 && e.zt === 0 && this.heldZeit >= HELD_DAUER) {
      this.standZeit += dt;
      const t = this.standZeit - STAND_AB;
      if (t > 0) {
        const nr = Math.floor(t / STAND_TAKT), u = t - nr * STAND_TAKT;
        if (u < STAND_DAUER) {
          const arten: StandArt[] = ['magazin', 'schulter', 'ruck'], was = arten[(nr + (e.art.length % 3)) % 3];
          this.standJetzt = was;
          // zackig: 0,12 s hin, halten, 0,15 s zurück
          const k = u < 0.12 ? glatt(u / 0.12) : u > STAND_DAUER - 0.15 ? 1 - glatt((u - STAND_DAUER + 0.15) / 0.15) : 1;
          if (was === 'magazin') { // Waffe auf die Seite vor die Brust, Blick runter; Fernwaffe: linke Hand ans Magazin
            const fern = DINGE[e.art]?.typ === 'fern';
            if (fern) { z.hand.x = -0.2; z.hand.y = 0.74; z.hand.z = 0.42; z.hand.rx = 0.2; z.hand.ry = 0.5; z.hand.rz = 1.1; z.links.x = 0.06; z.links.y = 0.68; z.links.z = 0.44; z.linksAnteil = k; }
            else { z.hand.x = -0.28; z.hand.y = 0.86; z.hand.z = 0.4; z.hand.rx = -1.2; z.hand.ry = 0.6; z.hand.rz = 0.9; } // Klinge prüfen
            z.handAnteil = k * (u > 0.5 && u < 0.62 ? 0.92 : 1); z.rx += 0.08 * k;
          } else if (was === 'schulter') { // über die rechte Schulter sichern: Ruck rum, kurz halten, Ruck zurück
            z.ry -= 0.75 * k; z.rz += 0.04 * k;
          } else { // Waffe zurechtrücken: zwei kurze Hüpfer
            const hupf = Math.max(0, Math.sin(klemm((u - 0.1) / 0.25) * Math.PI)) + 0.6 * Math.max(0, Math.sin(klemm((u - 0.5) / 0.22) * Math.PI));
            z.traegZ += 0.02 * hupf; z.traegRx -= 0.12 * hupf; z.y += 0.012 * hupf; z.rz -= 0.03 * hupf;
          }
        } else this.standJetzt = null;
      }
    } else if (!(h && e.frei)) this.standJetzt = null;
    return z;
  }
}

/** Stand der bewegten Teile beim Laden (23.12.). p = Anteil der Ladedauer (< 0 = lädt nicht), rucke = Zeitpunkte aus ladeStart, fehlt = Schuss, die fehlten */
export interface LadeBild {
  /** Trommel ausgeklappt bzw. Verschluss zurück, 0 … 1 */
  offen: number;
  /** Patronen in der Trommel */
  patronen: number;
  /** Rakete im Rohr: 0 = keine, bis 1 = sitzt; null = nicht am Laden */
  rakete: number | null;
}
export function ladeBild(art: Art, p: number, rucke: readonly number[], fehlt: number): LadeBild {
  const b: LadeBild = { offen: 0, patronen: 0, rakete: null };
  if (p < 0) return b;
  const ende = rucke[rucke.length - 1] ?? 0.92;
  if (art === 'revolver' || art === 'gewehr') b.offen = glatt((p - 0.02) / 0.07) * (1 - glatt((p - ende + 0.05) / 0.05)); // zu genau beim letzten Ruck (Geräusch)
  if (art === 'revolver') b.patronen = Math.min(6, Math.max(0, 6 - fehlt) + rucke.slice(1, -1).filter((r) => p >= r).length);
  if (art === 'werfer') { const rein = rucke[0] ?? 0.55; b.rakete = p < rein ? 0 : Math.max(0.01, glatt((p - rein) / 0.08)); }
  return b;
}

/**
 * Deko am Burghof-Ring (Strecke 2.0), seit G5 aus eigenen Tripo-Modellen im
 * Stil des Karts (`/kart/modelle`, Vorlagen `entwuerfe/kartrennen/roh/z4–z6`).
 *
 * Gestaffelt in drei Tiefen (Grafik-Plan G5):
 * - **Vorn:** In der Gasse stehen hohe, schmale Häuser Wand an Wand mit der Front
 *   an der Fahrbahn, jedes anders (Fachwerk, blau, Taverne, Bäckerei, Gildehaus).
 *   Am Rand Heu, Blumenbüsche, Laternen, auf dem Markt Stände und Pavillons,
 *   am Start Zuschauer und Tribünen.
 * - **Mitte:** kleinere Häuser, Bäume, Karren, Brunnen, Kisten, Banner;
 *   hinter der Gassenwand ragen Kapelle und Türme über die Dächer.
 * - **Hinten:** große Häuser, Türme und Mühlen weit draußen, die im Dunst nur
 *   noch als Silhouette stehen.
 *
 * Alles instanziert (CLAUDE.md „Context Lost“), seit G6 als `Kachelschar`: je Modell und Kachel
 * eine Schar, damit three ganze Kacheln außer Sicht wegwirft. Dazu
 * `boden`, denn die Fahrbahn liegt nicht überall auf 0. Der Plan entsteht
 * erst, wenn die Modelle geladen sind: Breite und Tiefe jedes Hauses werden am
 * Modell gemessen, damit die Häuserzeile ohne Lücken und ohne Überlappung steht
 * und eine nachgelieferte Datei keine Zahlentabelle veralten lässt.
 */

import { useMemo } from 'react';
import { Box3, type Object3D, Vector3 } from 'three';

import { type Scharteil, useModelle } from '../../golf/neu/stoffe';
import { WAND } from '../physik';
import { abtastungBei, imWasser, ortAufWeg, randVon, type Strecke } from '../strecke';
import { gelaendeVon } from './Gelaende';
import type { Rennen } from '../rennen';
import { Laternenlicht } from './Abendlicht';
import { Kachelschar } from './Kachelschar';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { QUALITAET } from './qualitaet';
import { STROH_ABSTAND, blumenLuecke, freiVonStrecke, gradAus, zufall } from './gemeinsam';

/** Eigene Modelle unter `public/kart/modelle/<name>.glb`. */
const KART_ORDNER = '/kart';
const KART_MODELLE = [
  'haus_hoch',
  'haus_blau',
  'taverne',
  'baeckerei',
  'gildehaus',
  'haus_klein',
  'turm',
  'kapelle',
  'muehle',
  'tribuene',
  'stand',
  'pavillon',
  'laterne',
  'heu',
  'blumen',
  'fass',
  'kisten',
  'karren',
  'wegweiser',
  'banner',
  'brunnen',
  'ziehbrunnen',
  'eiche',
  'tanne',
  // Für Baumwände und Hänge: dieselben Bäume mit 1000 statt 4000–6000 Dreiecken, sonst
  // kosteten die paar hundert Stück mehr als die ganze Stadt.
  'eiche_fern',
  'tanne_fern',
  // Ebenso die Häuser der zweiten Reihe und des Hintergrunds (2500 statt 8000–9000, G6).
  'haus_hoch_fern',
  'haus_blau_fern',
  'gildehaus_fern',
  'taverne_fern',
  // Leichte Fassungen (2.000 Dreiecke), die Kachelschar ab 140 Einheiten statt des vollen Modells zeigt.
  'haus_klein_fern',
  'baeckerei_fern',
  'kapelle_fern',
  'turm_fern',
  'stand_fern',
  'tribuene_fern',
  // Zuschauer und Mauerstücke aus dem Golf-Burghof, auf 1.400/1.200 statt 6.000/4.000 Dreiecke
  // verkleinert (G6): Am Start stehen fast hundert Zuschauer, das waren über eine halbe Million.
  'zuschauer',
  'mauerstueck',
  'sonnenblumen',
  'vogelscheuche',
  'faesser',
  'wachturm',
  'bergfried',
  'torhaus',
  'boot',
  'ballon',
] as const;
type KartModell = (typeof KART_MODELLE)[number];

/** Was es (noch) nicht im Kart-Stil gibt, kommt weiter aus dem Golf-Burghof. */
const GOLF_MODELLE = ['turm', 'zelt', 'strohballen', 'laterne', 'marktstand'] as const;
type GolfModell = (typeof GOLF_MODELLE)[number];

/** Grundriss bei Höhe 1: Breite entlang der Front (lokal X), Tiefe (lokal Z). */
interface Fuss {
  breite: number;
  tiefe: number;
}

interface Dekoplan {
  kart: Partial<Record<KartModell, Scharteil[]>>;
  golf: Partial<Record<GolfModell, Scharteil[]>>;
}

/** Ab dieser Höhe gilt ein Platz als erhöht (Burghof): Dort steht Mauer statt Heu. */
const ERHOEHT = 1;
/** Die Hausfronten der Gasse stehen so weit hinter dem Fahrbahnrand (Gehsteig). */
const GASSE_FRONT = 1.8;

/** Häuser der Gassenwand und ihre Höhen. Die schmalen hohen tragen die Wand, die breiten lockern sie auf. */
// Seit Robins Vergleichsvideos (06.12.) ein Viertel höher: Neben einem Kart von gut 1,5 muss
// ein Stadthaus drei, vier Geschosse haben, sonst wirkt die Gasse wie eine Spielzeugstadt.
type Wandhaus = { modell: KartModell; hoehe: readonly [number, number]; anteil: number };
const WANDHAEUSER: readonly Wandhaus[] = [
  { modell: 'haus_hoch', hoehe: [9, 10.8], anteil: 3 },
  { modell: 'haus_blau', hoehe: [9.2, 11], anteil: 3 },
  { modell: 'taverne', hoehe: [7.8, 8.8], anteil: 2 },
  { modell: 'baeckerei', hoehe: [7.5, 8.5], anteil: 2 },
  { modell: 'gildehaus', hoehe: [8.2, 9.2], anteil: 1 },
];
/** Die zweite Reihe der Gasse: höher, damit sie über die erste schaut (Häuserschlucht statt Häuserzeile). */
const ZWEITE_REIHE: readonly Wandhaus[] = [
  { modell: 'haus_hoch_fern', hoehe: [12, 14.5], anteil: 3 },
  { modell: 'haus_blau_fern', hoehe: [12, 14.5], anteil: 3 },
  { modell: 'gildehaus_fern', hoehe: [10.5, 12], anteil: 2 },
  { modell: 'taverne_fern', hoehe: [10, 11.5], anteil: 1 },
];
/** Hinter den Marktständen: niedriger als in der Gasse, der Platz soll offen bleiben. */
const MARKTHAEUSER: readonly Wandhaus[] = [
  { modell: 'taverne', hoehe: [7.4, 8.4], anteil: 2 },
  { modell: 'baeckerei', hoehe: [7, 8], anteil: 2 },
  { modell: 'gildehaus', hoehe: [7.8, 8.8], anteil: 1 },
  { modell: 'haus_hoch', hoehe: [8.4, 9.6], anteil: 1 },
  { modell: 'haus_blau', hoehe: [8.4, 9.6], anteil: 1 },
];

interface Vorratsteil {
  modell: KartModell;
  hoehe: readonly [number, number];
  /** Abstand hinter der Wand, von bis. */
  ring: readonly [number, number];
  rad: number;
  /** Rundum gleich (Baum): beliebig gedreht statt mit der Front zur Strecke. */
  rund?: boolean;
  anteil: number;
}

// Die Häuser im Dorf vor der Burg waren 4,6–6,4 hoch, die der Gasse 7,5–11: Im Rundgang (07.12.)
// wirkten sie neben dem Kart wie Spielzeug (Robin: „kleiner als das Auto"). Jetzt ein, zwei
// Geschosse unter der Gasse, mit entsprechend größerem Platzbedarf.
const MITTE: readonly Vorratsteil[] = [
  { modell: 'haus_klein', hoehe: [7, 8.4], ring: [13, 26], rad: 4.8, anteil: 4 },
  { modell: 'baeckerei', hoehe: [7.2, 8.2], ring: [14, 28], rad: 4.8, anteil: 1 },
  { modell: 'taverne', hoehe: [7.4, 8.4], ring: [14, 28], rad: 4.8, anteil: 1 },
  { modell: 'eiche', hoehe: [6, 8.5], ring: [10, 28], rad: 3, rund: true, anteil: 4 },
  { modell: 'tanne', hoehe: [7, 10], ring: [10, 30], rad: 2.4, rund: true, anteil: 3 },
  { modell: 'karren', hoehe: [1.7, 2.1], ring: [6, 12], rad: 1.8, anteil: 2 },
  { modell: 'kisten', hoehe: [1.4, 1.8], ring: [5, 10], rad: 1.3, anteil: 2 },
  { modell: 'fass', hoehe: [1.1, 1.3], ring: [5, 10], rad: 0.9, anteil: 2 },
  { modell: 'wegweiser', hoehe: [2.1, 2.5], ring: [4, 7], rad: 1, anteil: 1 },
  { modell: 'banner', hoehe: [3.6, 4.2], ring: [4, 8], rad: 0.9, anteil: 1 },
  { modell: 'ziehbrunnen', hoehe: [2.5, 2.9], ring: [8, 14], rad: 1.8, anteil: 1 },
  { modell: 'brunnen', hoehe: [2.2, 2.6], ring: [9, 16], rad: 2.6, anteil: 1 },
];

/** Auf der Weide nur Ländliches und lockerer: Häuser zwischen den Kühen sahen falsch aus, und die Herde braucht Platz. */
const LAND: readonly Vorratsteil[] = [
  { modell: 'eiche', hoehe: [6, 8.5], ring: [10, 28], rad: 3, rund: true, anteil: 3 },
  { modell: 'tanne', hoehe: [7, 10], ring: [10, 30], rad: 2.4, rund: true, anteil: 3 },
  { modell: 'heu', hoehe: [1, 1.2], ring: [6, 16], rad: 1.2, anteil: 2 },
  { modell: 'karren', hoehe: [1.7, 2.1], ring: [6, 14], rad: 1.8, anteil: 1 },
];

/** Hinten: groß und weit weg, im Dunst nur noch Umriss. */
const HINTEN: readonly Vorratsteil[] = [
  { modell: 'haus_hoch_fern', hoehe: [11, 15], ring: [34, 60], rad: 5, anteil: 2 },
  { modell: 'haus_blau_fern', hoehe: [11, 15], ring: [34, 60], rad: 5, anteil: 2 },
  { modell: 'gildehaus_fern', hoehe: [9, 12], ring: [34, 60], rad: 6, anteil: 1 },
  { modell: 'kapelle', hoehe: [13, 17], ring: [38, 64], rad: 5, anteil: 1 },
  { modell: 'turm', hoehe: [10, 14], ring: [38, 64], rad: 6, anteil: 1 },
  { modell: 'tanne_fern', hoehe: [10, 15], ring: [30, 60], rad: 3.5, rund: true, anteil: 3 },
  { modell: 'eiche_fern', hoehe: [9, 13], ring: [30, 60], rad: 4.5, rund: true, anteil: 2 },
];

/** Zieht gewichtet aus den Teilen, die wirklich geladen sind. */
function waehler<T extends { modell: KartModell; anteil: number }>(liste: readonly T[], da: (m: KartModell) => boolean) {
  const vorrat = liste.filter((v) => da(v.modell));
  const summe = vorrat.reduce((a, v) => a + v.anteil, 0);
  return (r: number): T | null => {
    let x = r * summe;
    for (const v of vorrat) {
      x -= v.anteil;
      if (x < 0) return v;
    }
    return vorrat[vorrat.length - 1] ?? null;
  };
}

/** Waldanteil 0…1 aus grobem Rauschen: zusammenhängende Wäldchen mit Lichtungen dazwischen. */
function waldDichte(x: number, z: number): number {
  const w = Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2.1) * Math.cos(z * 0.017 - Math.sin(x * 0.011) * 1.7);
  return Math.max(0, Math.min(0.85, (w + 0.15) * 1.1));
}

function dekoplan(strecke: Strecke, fuss: Partial<Record<KartModell, Fuss>>, abend = false): Dekoplan {
  const r = zufall(2026);
  const kart: Dekoplan['kart'] = {};
  const golf: Dekoplan['golf'] = {};
  const da = (m: KartModell) => fuss[m] !== undefined;
  // Seit G5 steht hinter der Fahrbahn Gelände: Jedes Teil bekommt die Bodenhöhe dazu, und zwar die
  // tiefste unter seinem Fuß – sonst hinge es am Hang auf der Talseite in der Luft.
  const gel = gelaendeVon(strecke);
  const amHang = (t: Scharteil): Scharteil => {
    const rad = t.mass * 0.35;
    const h = Math.min(gel.hoehe(t.x, t.y), gel.hoehe(t.x + rad, t.y), gel.hoehe(t.x - rad, t.y), gel.hoehe(t.x, t.y + rad), gel.hoehe(t.x, t.y - rad));
    return h > 0.02 ? { ...t, boden: (t.boden ?? 0) + h - 0.05 } : t;
  };
  const k = (modell: KartModell, t: Scharteil) => (kart[modell] ??= []).push(amHang(t));
  const g = (modell: GolfModell, t: Scharteil) => (golf[modell] ??= []).push(amHang(t));
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number): boolean => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const zwischen = (a: readonly [number, number]) => a[0] + r() * (a[1] - a[0]);
  const L = strecke.laenge;

  // Häuserreihen Wand an Wand, Front zur Fahrbahn. Gereiht wird nach gemessener Breite,
  // damit Nachbarn sich berühren statt im festen Raster zu stehen.
  const hausreihe = (liste: readonly Wandhaus[], gilt: (art: string, y: number) => boolean, front: (halb: number) => number, versenkt: number): void => {
    const wahl = waehler(liste, da);
    for (const seite of [-1, 1]) {
      let vorher: KartModell | null = null;
      for (let s = 0; s < L; ) {
        const q0 = abtastungBei(strecke, s);
        if (!gilt(q0.art, q0.y)) {
          s += 1;
          continue;
        }
        let w = wahl(r());
        // Nie zweimal dasselbe Haus nebeneinander, sonst liest man die Kopie sofort.
        for (let i = 0; i < 3 && w && w.modell === vorher; i += 1) w = wahl(r());
        if (!w) break;
        const f = fuss[w.modell]!;
        const m = zwischen(w.hoehe);
        const breite = f.breite * m;
        const mitte = s + breite / 2;
        const q = abtastungBei(strecke, mitte);
        const vorn = front(q.halb);
        const o = ortAufWeg(strecke, mitte, seite * (vorn + (f.tiefe * m) / 2 + r() * 0.25));
        if (gilt(q.art, q.y) && freiVonStrecke(strecke, o.x, o.z, vorn - 0.3) && frei(o.x, o.z, breite * 0.42) && !imWasser(strecke, o.x, o.z)) {
          merke(o.x, o.z, breite * 0.42);
          k(w.modell, { x: o.x, y: o.z, boden: q.y - versenkt, mass: m, dreh: gradAus(o.tx, o.tz) - seite * 90 });
          vorher = w.modell;
        }
        // Ab und zu ein schmaler Durchgang: eine lückenlose Wand wirkt wie Kulisse.
        s += breite + 0.1 + (r() < 0.12 ? 1.4 : 0);
      }
    }
  };
  hausreihe(WANDHAEUSER, (art) => art === 'gasse', (halb) => halb + GASSE_FRONT, 0.3);

  // Mitte, Gasse: Kapelle und Türme hinter der Wand, so hoch, dass sie über die Dächer ragen.
  for (let s = 9; s < L; s += 26) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'gasse') continue;
    const seite = Math.round(s / 26) % 2 === 0 ? -1 : 1;
    const modell: KartModell | null = da('kapelle') && r() < 0.6 ? 'kapelle' : da('turm') ? 'turm' : null;
    if (!modell) continue;
    const m = modell === 'kapelle' ? 15.5 + r() * 2 : 13 + r() * 2;
    const f = fuss[modell]!;
    const o = ortAufWeg(strecke, s, seite * (q.halb + GASSE_FRONT + 10.5 + (f.tiefe * m) / 2));
    if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 6) || !frei(o.x, o.z, (f.breite * m) / 2)) continue;
    merke(o.x, o.z, (f.breite * m) / 2);
    k(modell, { x: o.x, y: o.z, boden: q.y - 0.3, mass: m, dreh: gradAus(o.tx, o.tz) - seite * 90 });
  }

  // Die zweite Reihe steht hinter der tiefsten Hausfront der ersten (Häuser sind bis gut 9 tief);
  // nach Kapelle und Türmen gesetzt, damit die zuerst ihren Platz bekommen.
  hausreihe(ZWEITE_REIHE, (art) => art === 'gasse', (halb) => halb + GASSE_FRONT + 10.5, 0.3);
  // Markt: Häuser gleich hinter den Ständen (die stehen bei Wand + 3,2 und sind gut 3 tief).
  hausreihe(MARKTHAEUSER, (art, y) => art === 'platz' && y <= ERHOEHT, (halb) => halb + WAND + 0.6 + 6.4, 0.3);

  // Ränder: Heu, wo man ins Gras rutschen kann, in jeder dritten Lücke ein Blumenbusch;
  // auf dem erhöhten Hof Burgmauer.
  for (let s = 0; s < L; s += STROH_ABSTAND) {
    const q = abtastungBei(strecke, s);
    // Auf der Weide steht statt Heu ein Holzzaun (Weide.tsx).
    if (!randVon(q.art).gras || q.art === 'weide') continue;
    const mauer = q.art === 'platz' && q.y > ERHOEHT;
    const blume = blumenLuecke(s, L, q.art, q.y);
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * wand);
      if (!freiVonStrecke(strecke, o.x, o.z, wand - 0.5)) continue;
      if (mauer) {
        // Mauerstücke sind breiter: nur jedes zweite Mal.
        if (Math.round(s / 2.4) % 2 !== 0 || !frei(o.x, o.z, 1.4)) continue;
        merke(o.x, o.z, 1.4);
        // Das Kart-Mauerstück ist auf Höhe 1 genormt, das Golf-Original auf Breite 1 (Höhe 0,61): 2,6 breit wie zuvor.
        k('mauerstueck', { x: o.x, y: o.z, boden: o.y - 0.2, mass: 2.6 * 0.61, dreh: gradAus(o.tx, o.tz) });
        continue;
      }
      if (!frei(o.x, o.z, 0.9)) continue;
      if (blume) {
        if (imWasser(strecke, o.x, o.z) || !da('blumen')) continue;
        merke(o.x, o.z, 0.8);
        k('blumen', { x: o.x, y: o.z, boden: o.y, mass: 0.85 + r() * 0.3, dreh: r() * 360 });
        continue;
      }
      merke(o.x, o.z, 0.9);
      // Lange Seite entlang der Fahrbahn, leicht verdreht, damit die Reihe nicht gestanzt aussieht.
      if (da('heu')) k('heu', { x: o.x, y: o.z, boden: o.y, mass: 1 + r() * 0.12, dreh: gradAus(o.tx, o.tz) + (r() - 0.5) * 10 });
      else g('strohballen', { x: o.x, y: o.z, boden: o.y, mass: 1.15, dreh: gradAus(o.tx, o.tz) + 90 });
    }
  }

  // Laternen alle 22 Einheiten gleich hinter der Wand (nur, wo Gras ist), der Arm zur Fahrbahn.
  for (let s = 5; s < L; s += 22) {
    const q = abtastungBei(strecke, s);
    if (!randVon(q.art).gras) continue;
    const seite = Math.floor(s / 22) % 2 === 0 ? -1 : 1;
    const wand = q.halb + WAND + 0.6;
    const o = ortAufWeg(strecke, s, seite * (wand + 1.3));
    if (!freiVonStrecke(strecke, o.x, o.z, wand + 0.8) || !frei(o.x, o.z, 0.6)) continue;
    merke(o.x, o.z, 0.6);
    // + seite·90: Der Arm liegt im Modell auf +x. Mit − zeigte er von der Fahrbahn weg (nachgemessen 07.12.).
    const t = { x: o.x, y: o.z, boden: q.y > 0.3 ? -0.2 : 0, mass: 3.1 + Math.max(0, q.y), dreh: gradAus(o.tx, o.tz) + seite * 90 };
    if (da('laterne')) k('laterne', t);
    else g('laterne', t);
  }

  // Zuschauer rund um Start und Ziel, dahinter Tribünen.
  for (let s = -40; s < 40; s += 1.6) {
    const q = abtastungBei(strecke, s);
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 2.2 + r() * 1.6));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 1.5) || !frei(o.x, o.z, 0.55)) continue;
      merke(o.x, o.z, 0.55);
      k('zuschauer', { x: o.x, y: o.z, boden: 0, mass: 1.2 + r() * 0.12, dreh: gradAus(o.tx, o.tz) - seite * 90 });
    }
  }
  if (da('tribuene')) {
    const f = fuss.tribuene!;
    const m = 3.4;
    for (const seite of [-1, 1]) {
      for (let s = -34; s < 34; s += f.breite * m + 0.6) {
        const q = abtastungBei(strecke, s);
        const wand = q.halb + WAND + 0.6;
        const o = ortAufWeg(strecke, s, seite * (wand + 4.6 + (f.tiefe * m) / 2));
        if (!freiVonStrecke(strecke, o.x, o.z, wand + 3.5) || !frei(o.x, o.z, (f.breite * m) / 2.2)) continue;
        merke(o.x, o.z, (f.breite * m) / 2.2);
        k('tribuene', { x: o.x, y: o.z, boden: 0, mass: m, dreh: gradAus(o.tx, o.tz) - seite * 90 });
      }
    }
  }

  // Markt: Stände und Pavillons gleich hinter der Wand, die Front zur Fahrbahn —
  // im Konzeptbild ist der Platz von Markisen gesäumt, nicht von Wiese. Zwischen
  // den Ständen Fässer und Kisten.
  for (let s = 0; s < L; s += 7.5) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz' || q.y > ERHOEHT) continue;
    for (const seite of [-1, 1]) {
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 3.2));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 2) || !frei(o.x, o.z, 2.2) || imWasser(strecke, o.x, o.z)) continue;
      merke(o.x, o.z, 2.2);
      const dreh = gradAus(o.tx, o.tz) - seite * 90;
      const zelt = Math.round(s / 7.5) % 3 === 2;
      if (zelt) {
        if (da('pavillon')) k('pavillon', { x: o.x, y: o.z, boden: 0, mass: 3.8, dreh: r() * 360 });
        else g('zelt', { x: o.x, y: o.z, boden: 0, mass: 3.8, dreh });
      } else if (da('stand')) k('stand', { x: o.x, y: o.z, boden: 0, mass: 3.1, dreh });
      else g('marktstand', { x: o.x, y: o.z, boden: 0, mass: 3.2, dreh });
      // Ein Fass oder ein Kistenstapel in die Lücke zum nächsten Stand.
      const wurf = r();
      const klein: KartModell | null = wurf < 0.35 ? (da('fass') ? 'fass' : null) : wurf < 0.6 && da('faesser') ? 'faesser' : da('kisten') ? 'kisten' : null;
      const z = ortAufWeg(strecke, s + 3.7, seite * (wand + 1.9));
      if (klein && freiVonStrecke(strecke, z.x, z.z, wand + 1) && frei(z.x, z.z, 0.7)) {
        merke(z.x, z.z, 0.7);
        k(klein, { x: z.x, y: z.z, boden: 0, mass: klein === 'fass' ? 1.15 : klein === 'faesser' ? 1.9 : 1.5, dreh: gradAus(z.tx, z.tz) + r() * 40 });
      }
    }
  }

  // Felder: hinter dem Zaun (Wand + 2,3) ein Streifen Sonnenblumen, ab und zu eine
  // Vogelscheuche. Robin wollte Felder statt Wiese, nicht Wiese mit Heu davor.
  if (da('sonnenblumen')) {
    for (let s = 0; s < L; s += 2.3) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'feld') continue;
      for (const seite of [-1, 1]) {
        const wand = q.halb + WAND + 0.6;
        const o = ortAufWeg(strecke, s, seite * (wand + 3.6 + r() * 1.6));
        if (!freiVonStrecke(strecke, o.x, o.z, wand + 2.8) || !frei(o.x, o.z, 1) || imWasser(strecke, o.x, o.z)) continue;
        merke(o.x, o.z, 1);
        k('sonnenblumen', { x: o.x, y: o.z, boden: 0, mass: 2.3 + r() * 0.6, dreh: gradAus(o.tx, o.tz) - seite * 90 + (r() - 0.5) * 50 });
      }
    }
  }
  if (da('vogelscheuche')) {
    for (let s = 20; s < L; s += 47) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'feld') continue;
      const seite = r() < 0.5 ? -1 : 1;
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 7 + r() * 3));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 5) || !frei(o.x, o.z, 1)) continue;
      merke(o.x, o.z, 1);
      k('vogelscheuche', { x: o.x, y: o.z, boden: 0, mass: 2.8 + r() * 0.4, dreh: gradAus(o.tx, o.tz) - seite * 90 + (r() - 0.5) * 30 });
    }
  }

  // Land (Feld, Weg, Weide): eine Baumwand hinter dem Rand, statt den Blick bis zum Horizont
  // über Wiese laufen zu lassen. Im Vergleichsvideo fährt man durch Baumreihen, nicht über eine Ebene.
  const baumWand = da('eiche_fern') && da('tanne_fern');
  if (baumWand) {
    for (let s = 0; s < L; s += 3.4) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'feld' && q.art !== 'weg' && q.art !== 'weide') continue;
      const wand = q.halb + WAND + 0.6;
      for (const seite of [-1, 1]) {
        // Auf der Weide weiter weg: Dort steht die Herde (bis Wand + 18).
        const ab = q.art === 'weide' ? 21 : q.art === 'feld' ? 9 : 6;
        for (const reihe of [0, 1]) {
          // Die zweite Reihe dünnt die Qualitätsstufe aus (G6): Sie liegt meist schon im Dunst.
          if (r() < (reihe === 0 ? 0.2 : 1 - 0.65 * QUALITAET.dichte)) continue;
          const o = ortAufWeg(strecke, s + (r() - 0.5) * 2, seite * (wand + ab + reihe * 6.5 + r() * 3));
          const rad = 2.2 + reihe * 0.5;
          if (!freiVonStrecke(strecke, o.x, o.z, wand + ab - 1) || !frei(o.x, o.z, rad) || imWasser(strecke, o.x, o.z)) continue;
          merke(o.x, o.z, rad);
          const tanne = r() < 0.45;
          k(tanne ? 'tanne_fern' : 'eiche_fern', { x: o.x, y: o.z, boden: 0, mass: (tanne ? 8 : 6.5) + r() * 3 + reihe * 1.5, dreh: r() * 360 });
        }
      }
    }
  }

  // Mitte und hinten: Häuser, Bäume, Karren, Brunnen … Nicht ins Wasser.
  const setze = (v: Vorratsteil, s: number, seite: number, wand: number): void => {
    const quer = seite * (wand + zwischen(v.ring));
    const o = ortAufWeg(strecke, s, quer);
    if (!freiVonStrecke(strecke, o.x, o.z, wand + v.rad + 1) || !frei(o.x, o.z, v.rad)) return;
    if (imWasser(strecke, o.x, o.z) || imWasser(strecke, o.x + v.rad, o.z) || imWasser(strecke, o.x - v.rad, o.z)) return;
    merke(o.x, o.z, v.rad);
    const zurStrecke = gradAus(o.tx, o.tz) - seite * 90;
    k(v.modell, { x: o.x, y: o.z, boden: 0, mass: zwischen(v.hoehe), dreh: v.rund ? r() * 360 : zurStrecke + (r() - 0.5) * 24 });
  };
  const mitte = waehler(MITTE, da);
  const land = waehler(LAND, da);
  const hinten = waehler(HINTEN, da);
  for (let s = 0; s < L; s += 4.2) {
    const q = abtastungBei(strecke, s);
    const weide = q.art === 'weide';
    const wand = q.halb + WAND + 0.6;
    for (const seite of [-1, 1]) {
      if (weide && r() < 0.5) continue;
      const v = (weide ? land : mitte)(r());
      if (v) setze(v, s, seite, wand);
    }
    // Hinten seltener: Jede Silhouette kostet Dreiecke, und im Dunst reichen wenige.
    if (Math.round(s / 4.2) % 4 === 0) {
      const seite = r() < 0.5 ? -1 : 1;
      const v = weide ? land(r()) : hinten(r());
      if (v) setze(weide ? { ...v, ring: [30, 55], hoehe: [v.hoehe[0] * 1.3, v.hoehe[1] * 1.4], rad: v.rad * 1.4 } : v, s, seite, wand);
    }
  }

  // Mühlen auf Feld und Weide: wenige, weit draußen, damit sie als Wahrzeichen wirken.
  if (da('muehle')) {
    let zuletzt = -999;
    for (let s = 0; s < L; s += 6) {
      const q = abtastungBei(strecke, s);
      if ((q.art !== 'feld' && q.art !== 'weide') || s - zuletzt < 140) continue;
      const seite = r() < 0.5 ? -1 : 1;
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 22 + r() * 12));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 14) || !frei(o.x, o.z, 6) || imWasser(strecke, o.x, o.z)) continue;
      merke(o.x, o.z, 6);
      k('muehle', { x: o.x, y: o.z, boden: 0, mass: 11 + r() * 2, dreh: gradAus(o.tx, o.tz) - seite * 90 + (r() - 0.5) * 30 });
      zuletzt = s;
    }
  }

  // Hänge: Wäldchen in Gruppen, damit das Gelände nicht als kahle Kuppe dasteht. Weit draußen
  // genügen die leichten Bäume; im Dunst sieht man nur noch Umriss.
  const feldBreite = (gel.n - 1) * 4;
  if (baumWand) {
    for (let gx = gel.x0; gx < gel.x0 + feldBreite; gx += 10.5) {
      for (let gz = gel.z0; gz < gel.z0 + feldBreite; gz += 10.5) {
        const x = gx + (r() - 0.5) * 9;
        const z = gz + (r() - 0.5) * 9;
        const ab = gel.abstand(x, z);
        if (ab < 26 || ab > 240) continue;
        // Wald dort, wo das Rauschen hoch ist: Gruppen und Lichtungen statt gleichmäßiger Streuung.
        const dichte = waldDichte(x, z) * Math.min(1, (ab - 26) / 30) * QUALITAET.dichte;
        if (r() > dichte || imWasser(strecke, x, z) || !frei(x, z, 2.5)) continue;
        merke(x, z, 2.5);
        const tanne = r() < 0.5;
        k(tanne ? 'tanne_fern' : 'eiche_fern', { x, y: z, boden: 0, mass: (tanne ? 10 : 8) + r() * 5, dreh: r() * 360 });
      }
    }
  }
  // Wachtürme auf ein paar Kuppen: Blickfang auf den Hügeln.
  if (da('wachturm')) {
    let gesetzt = 0;
    for (let i = 0; i < 400 && gesetzt < 5; i += 1) {
      const x = gel.x0 + 60 + r() * (feldBreite - 120);
      const z = gel.z0 + 60 + r() * (feldBreite - 120);
      const ab = gel.abstand(x, z);
      if (ab < 45 || ab > 150 || gel.hoehe(x, z) < 9 || !frei(x, z, 12)) continue;
      merke(x, z, 12);
      k('wachturm', { x, y: z, boden: -0.3, mass: 9 + r() * 2, dreh: r() * 360 });
      gesetzt += 1;
    }
  }
  // Boote auf dem Wasser, abseits der Fahrbahn.
  if (da('boot')) {
    let gesetzt = 0;
    for (let i = 0; i < 3000 && gesetzt < 7; i += 1) {
      const x = gel.x0 + r() * feldBreite;
      const z = gel.z0 + r() * feldBreite;
      if (!imWasser(strecke, x, z) || !imWasser(strecke, x + 3, z) || !imWasser(strecke, x - 3, z) || gel.abstand(x, z) < 5 || !frei(x, z, 4)) continue;
      merke(x, z, 4);
      k('boot', { x, y: z, boden: -0.35, mass: 1.5, dreh: r() * 360 });
      gesetzt += 1;
    }
  }
  // Ballons am Himmel: fern, hoch, bunt. Sie füllen den leeren Himmel über den Hügeln.
  // Direkt in den Plan, nicht über k(): Sie schweben und sollen nicht auf den Hang gestellt werden.
  if (da('ballon')) {
    const mx = gel.x0 + feldBreite / 2;
    const mz = gel.z0 + feldBreite / 2;
    for (let i = 0; i < 5; i += 1) {
      const w = (i / 5) * Math.PI * 2 + r();
      const rad = 140 + r() * 110;
      (kart.ballon ??= []).push({ x: mx + Math.cos(w) * rad, y: mz + Math.sin(w) * rad, boden: 38 + r() * 30, mass: 9 + r() * 4, dreh: r() * 360 });
    }
  }

  // Blickfänge: das Torhaus über der Tunneleinfahrt, der Bergfried mitten in der Wendel.
  const sTor = torS(strecke);
  if (sTor !== null) {
    const q = abtastungBei(strecke, sTor);
    const f = fuss.torhaus;
    if (f) {
      // Der Torbogen nimmt gut ein Drittel der Breite ein: so groß, dass die Einfahrt hindurchpasst.
      const m = Math.max(16, (2 * q.halb + 3) / (f.breite * 0.36));
      const o = ortAufWeg(strecke, sTor + (f.tiefe * m) / 2 - 1, 0);
      // gradAus legt lokal X an die Fahrbahn; der Durchgang läuft lokal entlang Z, also eine Vierteldrehung dazu.
      k('torhaus', { x: o.x, y: o.z, boden: q.y - 0.3, mass: m, dreh: gradAus(o.tx, o.tz) + 90 });
    } else {
      for (const seite of [-1, 1]) {
        const o = ortAufWeg(strecke, sTor - 1.5, seite * (q.halb + 3.2));
        g('turm', { x: o.x, y: o.z, boden: 0, mass: q.y + 9, dreh: 0 });
      }
    }
  }
  const wendel = wendelMitte(strecke);
  if (wendel) {
    if (da('bergfried')) k('bergfried', { x: wendel.x, y: wendel.z, boden: 0, mass: wendel.oben + 14, dreh: 15 });
    else g('turm', { x: wendel.x, y: wendel.z, boden: 0, mass: wendel.oben + 12, dreh: 15 });
  }
  // Abend (Versuch `?abend`): Mit Laternen nur alle 22 auf Grasstücken blieben lange Stücke dunkel, und im Dorf
  // stand keine einzige. Ganz zum Schluss gesetzt, damit der Tag-Plan davor unverändert bleibt.
  if (abend && da('laterne')) {
    for (let s = 12; s < L; s += 15) {
      const q = abtastungBei(strecke, s);
      // Auch nicht neben erhöhter Fahrbahn: Dort hinge das Glas unter dem Belag.
      if (q.art === 'tunnel' || q.art === 'scheune' || q.y > 0.3) continue;
      const seite = Math.floor(s / 15) % 2 === 0 ? 1 : -1;
      const wand = q.halb + WAND + 0.6;
      const o = ortAufWeg(strecke, s, seite * (wand + 1.1));
      if (!freiVonStrecke(strecke, o.x, o.z, wand + 0.6) || !frei(o.x, o.z, 0.6)) continue;
      merke(o.x, o.z, 0.6);
      k('laterne', { x: o.x, y: o.z, boden: q.y > 0.3 ? -0.2 : 0, mass: 3.1 + Math.max(0, q.y), dreh: gradAus(o.tx, o.tz) + seite * 90 });
    }
  }
  return { kart, golf };
}

/** Wo der erste Tunnel der Runde beginnt — das Torhaus (seit dem 06.12. gleich hinter dem Start). */
function torS(strecke: Strecke): number | null {
  const p = strecke.proben;
  for (let i = 1; i < p.length; i += 1) {
    if (p[i]!.art === 'tunnel' && p[i - 1]!.art !== 'tunnel') return p[i]!.s;
  }
  return null;
}

/** Mitte der Brücken-Wendel: Schwerpunkt aller Brückenstücke, die höher als 5 liegen. */
function wendelMitte(strecke: Strecke): { x: number; z: number; oben: number } | null {
  let x = 0;
  let z = 0;
  let n = 0;
  let oben = 0;
  for (const q of strecke.proben) {
    if (q.art !== 'bruecke' || q.y < 5) continue;
    x += q.x;
    z += q.z;
    n += 1;
    oben = Math.max(oben, q.y);
  }
  return n > 10 ? { x: x / n, z: z / n, oben } : null;
}

/**
 * Kleinkram (unter Hüfthöhe bis Mannshöhe) sieht man jenseits von ~150 nur noch als Krümel,
 * er kostet dort aber je Kachel einen Zeichenaufruf (G6). Darum endet seine Sicht früher.
 */
const KLEINKRAM = new Set(['heu', 'blumen', 'fass', 'kisten', 'karren', 'wegweiser', 'banner', 'laterne', 'faesser', 'sonnenblumen', 'vogelscheuche', 'zuschauer', 'strohballen', 'zelt', 'marktstand']);
const KLEIN_SICHT = 150;
const sichtFuer = (name: string): number => (KLEINKRAM.has(name) ? Math.min(QUALITAET.sicht, KLEIN_SICHT) : QUALITAET.sicht);

const KART_WUENSCHE = hdWuensche(KART_MODELLE, HD_BURGHOF);
const GOLF_WUENSCHE = GOLF_MODELLE.map((modell) => ({ modell }));
const HUELLE = new Box3();
const GROESSE = new Vector3();

function miss(m: Object3D): Fuss {
  HUELLE.setFromObject(m).getSize(GROESSE);
  // Auf Höhe 1 genormt (deko.py); falls nicht, rechnen wir es hier heraus.
  return { breite: GROESSE.x / GROESSE.y, tiefe: GROESSE.z / GROESSE.y };
}

export function Deko({ strecke, rennen, abend = false }: { strecke: Strecke; rennen?: React.RefObject<Rennen>; abend?: boolean }): React.JSX.Element | null {
  // `ersatz: ''` hält useModelle davon ab, für eine fehlende Kart-Datei ein Golfmodell gleichen Namens zu nehmen.
  const kartGeladen = useModelle(KART_WUENSCHE, KART_ORDNER);
  const kart = useMemo(() => ({ fertig: kartGeladen.fertig, modelle: ohneHd(kartGeladen.modelle) }), [kartGeladen.fertig, kartGeladen.modelle]);
  const golf = useModelle(GOLF_WUENSCHE, '');
  const fuss = useMemo(() => {
    if (!kart.fertig) return null;
    const out: Partial<Record<KartModell, Fuss>> = {};
    for (const [name, m] of Object.entries(kart.modelle)) out[name as KartModell] = miss(m);
    return out;
  }, [kart.fertig, kart.modelle]);
  const plan = useMemo(() => (fuss ? dekoplan(strecke, fuss, abend) : null), [strecke, fuss, abend]);
  if (!plan) return null;
  return (
    <group>
      {Object.entries(plan.kart).map(([name, teile]) => {
        const m = kart.modelle[name];
        return m && teile.length > 0 ? <Kachelschar key={`k-${name}`} name={name} modell={m} fern={kart.modelle[`${name}_fern`]} teile={teile} sicht={sichtFuer(name)} schatten={!name.endsWith('_fern')} /> : null;
      })}
      {Object.entries(plan.golf).map(([name, teile]) => {
        const m = golf.modelle[name];
        return m && teile.length > 0 ? <Kachelschar key={`g-${name}`} name={name} modell={m} teile={teile} sicht={sichtFuer(name)} /> : null;
      })}
      {abend && rennen && <Laternenlicht teile={plan.kart.laterne ?? plan.golf.laterne ?? []} strecke={strecke} rennen={rennen} />}
    </group>
  );
}

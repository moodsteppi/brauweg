/**
 * Die Welt des Bergwerks (Kartrennen, 07.12.2026): Bergdorf im Tal, Serpentine am
 * Kehrenberg, Holzbrücke über eine Schlucht, Stollen in den Berg, eine Kaverne mit
 * Glutgrube und Steilkurve, Passstraße mit zwei Kehren über die Waldgrenze (Bergkapelle
 * auf der Passhöhe), Abfahrt an der Ostflanke zurück ins Dorf.
 *
 * Wie die Bucht ersetzt sie Deko, Weide, Festschmuck und Rand (`eigeneWelt`):
 * - **Höhenfeld** (`bergbodenVon`): Tal, Massiv im Norden, Ränder rundum hoch; an der
 *   Fahrbahn flach, über den Stollen geschlossener Fels, eine Schlucht unter der Brücke
 *   und ein Krater für die Kaverne.
 * - **Kaverne**: eine Felskuppel (innen sichtbar) über dem Krater, Glutgrube in der Mitte,
 *   leuchtende Kristalle. Drinnen und in den Stollen dimmt `Hoehlenlicht` die Sonne.
 * - **Stollen**: Holzausbau (Stempel und Kappen), Mundlöcher mit Felsfront und Türstock.
 * - **Lorenbahn** neben Serpentine und Abfahrt, ein Förderturm über der Kehre.
 * - **Dorf**: Burghof-Häuser Wand an Wand, Tannen am Hang, Felsen aus der Bucht.
 *
 * Modelle: Häuser, Tannen und Kleinkram aus `/kart/modelle` (Burghof), die reduzierte
 * Felswand aus `/kart/bucht`. Neu modelliert ist nichts — das Tripo-Guthaben war aufgebraucht;
 * was Linie und Kasten ist (Ausbau, Gleise, Förderturm, Kuppel), baut der Code.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  type InstancedMesh,
  type Light,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';

import { kursVon } from '../../golf/neu/kurse3d';
import { type Scharteil, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, ortAufWeg } from '../strecke';
import { KAVERNE } from '../strecken';
import { KURS, freiVonStrecke, zufall } from './gemeinsam';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { Kachelschar } from './Kachelschar';
import { type Aufstellung, Aufsteller, fussAmHang } from './Aufsteller';
import { BERG_ATLAS } from './atlas';
import { QUALITAET } from './qualitaet';
import { type Fuss, Pfosten, fbm, glatt, innenTest, miss, naechsteSucher, zu } from './welthelfer';

/** Dunkler Boden und Basalt der Golf-Vulkanwelt: Höhlenfels statt Burghof-Mauer. */
const VULKAN = kursVon('vulkangipfel');

/**
 * Bis wohin ein Stollen von innen frei bleibt: Darüber liegen Felsdeckel und Grat des Höhenfelds.
 * Seit den Stollenmodellen (07.12.2026) deutlich über der Kappe des Stollenstücks (5,3), sonst
 * schnitte der Deckel durch dessen Gewölbe; vorher 5,2 für die Steinkästen.
 */
const STOLLEN_HOCH = 9;
/** Kuppel der Kaverne: Rand etwas außerhalb der Steilkurve, Höhe über dem Boden. */
const KUPPEL_R = KAVERNE.r + 13;
const KUPPEL_H = 30;
/** Kavernenboden; der Krater im Höhenfeld reicht bis KUPPEL_R + 5, damit der Hang hinter der Kuppel liegt. */
const HOEHLE_BODEN = 2.3;
const KRATER_R = KUPPEL_R + 5;
const GRUBE_R = 13;

/** Höhe der Kuppeldecke im Abstand r von der Kavernenmitte (Superellipse, Exponent 4: steile Wand, flaches Dach). */
const kuppelHoehe = (r: number): number => HOEHLE_BODEN - 2 + (KUPPEL_H + 2) * Math.max(0, 1 - Math.min(1, r / KUPPEL_R) ** 4) ** 0.25;

/* --------------------------------------------------------------------------
 * Modelle
 * ------------------------------------------------------------------------ */

const KART = ['haus_hoch', 'haus_blau', 'taverne', 'baeckerei', 'gildehaus', 'haus_klein', 'kapelle', 'tanne', 'karren', 'kisten', 'fass', 'laterne', 'wegweiser', 'brunnen', 'heu', 'faesser'] as const;
const KART_FERN = ['haus_hoch', 'haus_blau', 'taverne', 'baeckerei', 'gildehaus', 'haus_klein', 'kapelle', 'tanne'] as const;
/**
 * Stollen aus Modellen (Robin, 07.12.2026: integrierte Portale statt Steinkästen, wie Schädel und
 * Höhlengang in der Bucht): ein gerades Stollenstück, das hintereinander gereiht wird, und ein
 * Stolleneingang an jedem Mundloch. Liegen in `/kart/berg`.
 */
const BERG = ['stollenstueck', 'stolleneingang'] as const;
/**
 * Fels-Bausatz (Probestück 07.12.2026): Robin verglich das Bergwerk mit den Mottobildern — „ein riesiger grauer
 * Strich mit darunter einem grünen Fleck“. Die Hänge waren nacktes Höhenfeld mit gestreckter Wiesenkachel. Diese
 * Tripo-Modelle (Vorlagen im Stil des gemalten Rings: warmer Sandstein, Moos oben, Blumen, kleine Tannen) verkleiden
 * die Hänge. Liegen in `/kart/berg`; fehlt eins, bleibt der Hang wie vorher.
 */
const FELSBAU = ['felswand_breit', 'felswand_hoch', 'felsnadel', 'felsgruppe', 'felskuppe', 'buschrand'] as const;
/*
 * Nach dem Probestück Brücke–Stollen (#732) wollte Robin den Bausatz aufs ganze Bergwerk. Damit stehen neunmal so
 * viele Felsen: Das Handy lädt deshalb gekürzte Fassungen (~8k Dreiecke, 1024 px), ab `nahBis` die fernen (~1,5k,
 * 512 px), und nur die PC-Stufe ultra die Tripo-Fassungen mit 40k (`<name>_hd`).
 */
const HD_FELSBAU: ReadonlySet<string> = new Set(FELSBAU);
type Modell = (typeof KART)[number] | (typeof BERG)[number] | (typeof FELSBAU)[number] | 'felswand';
type Leicht = `${(typeof KART_FERN)[number] | (typeof FELSBAU)[number]}_fern`;
/** Modelle mit ferner Fassung (`<name>_fern`), die Kachelschar ab `nahBis` zeichnet. */
const MIT_FERN: ReadonlySet<string> = new Set<string>([...KART_FERN, ...FELSBAU]);
type Plan = Partial<Record<Modell | Leicht, Scharteil[]>>;

const WUENSCHE_KART = [...hdWuensche(KART, HD_BURGHOF), ...KART_FERN.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
const WUENSCHE_FELS = [{ modell: 'felswand', ersatz: '' }];
const WUENSCHE_BERG = [...BERG.map((m) => ({ modell: m, ersatz: '' })), ...hdWuensche(FELSBAU, HD_FELSBAU), ...FELSBAU.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Aus jeder Entfernung zu sehen: Die Stollen sind lang, ihre Stücke stünden sonst nur in der Nähe. */
const IMMER: ReadonlySet<string> = new Set(BERG);

/**
 * Maße der Stollenmodelle, gemessen in der Werkstatt (Höhe 1 genormt, Werkstatt berg/):
 * Das Stollenstück ist gerade gebogen (Tripo hatte die Perspektive der Vorlage mitgebaut, hinten
 * enger und niedriger); innen an den Stützrahmen 0,70 breit, Kappe bei 0,41, Mitte bei x = −0,015.
 * Beim Stolleneingang ist der Rachen hinter der Mitte abgeschnitten (er wurde ebenso enger); seine
 * Öffnung ist an der Vorderkante 0,45 breit, die Decke bei 0,30. Er beginnt am Ursprung und
 * reicht nach vorn (+Z).
 */
const STUECK = { innen: 0.7, decke: 0.41, mitte: -0.015 };
const EINGANG = { innen: 0.45, breit: 1.2 };
/** Stollenstück: Höhe und Querdehnung. Innen 0,70 · 13 · 1,62 = 14,7 für 13 Fahrbahn plus Wände, Kappe bei 5,3. */
const STUECK_H = 13;
const STUECK_BREIT = 1.62;

/** Werfen keinen Schatten: Kleinkram am Boden und der ferne Wald (der Schattendurchgang zeichnet sonst alles doppelt). */
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['kisten', 'fass', 'laterne', 'wegweiser', 'karren', 'tanne_fern']);

/* --------------------------------------------------------------------------
 * Stollen: wie tief eine Probe im Berg liegt
 * ------------------------------------------------------------------------ */

/**
 * Je Tunnelprobe der Weg bis zum näheren Mundloch und in welche Richtung es dort in den Berg geht
 * (+1: Fahrtrichtung, an der Einfahrt; −1 an der Ausfahrt). Proben außerhalb fehlen.
 */
function stollenTiefe(strecke: Strecke): Map<Abtastung, { d: number; rein: number }> {
  const p = strecke.proben;
  const tiefe = new Map<Abtastung, { d: number; rein: number }>();
  for (let i = 0; i < p.length; ) {
    if (p[i]!.art !== 'tunnel') {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < p.length && p[j + 1]!.art === 'tunnel') j += 1;
    for (let k = i; k <= j; k += 1) {
      const vorn = p[k]!.s - p[i]!.s;
      const hinten = p[j]!.s - p[k]!.s;
      tiefe.set(p[k]!, vorn <= hinten ? { d: vorn, rein: 1 } : { d: hinten, rein: -1 });
    }
    i = j + 1;
  }
  return tiefe;
}

/** Die Stollen als Stücke [Einfahrt, Ausfahrt] im Streckenweg. */
function stollenStuecke(strecke: Strecke): { von: number; bis: number }[] {
  const p = strecke.proben;
  const out: { von: number; bis: number }[] = [];
  for (let i = 0; i < p.length; i += 1) {
    if (p[i]!.art !== 'tunnel') continue;
    let j = i;
    while (j + 1 < p.length && p[j + 1]!.art === 'tunnel') j += 1;
    out.push({ von: p[i]!.s, bis: p[j]!.s });
    i = j;
  }
  return out;
}

/* --------------------------------------------------------------------------
 * Höhenfeld
 * ------------------------------------------------------------------------ */

export interface Bergboden {
  hoehe(x: number, z: number): number;
  /** Steigung (Höhe je Längeneinheit) an der Stelle: für Bäume, die nicht an Felswänden kleben sollen. */
  steil(x: number, z: number): number;
  geo: BufferGeometry;
  /** Felsdeckel über den Stollen: Das Höhenfeld hat dort ein Loch (siehe `bergbodenVon`). */
  deckel: BufferGeometry;
  /**
   * 0–1: wie nah die Stelle an der Passstraße oberhalb der Waldgrenze liegt. Dort liegen Baum-,
   * Fels- und Schneegrenze tiefer — sonst sähe die Passhöhe aus wie die Serpentine im Tal.
   */
  lage(x: number, z: number): number;
}

const LAGER = new WeakMap<Strecke, Bergboden>();

/** Mitte der Schlucht unter der Holzbrücke: leicht geschwungen, damit sie nicht wie ein Graben aussieht. */
const schluchtX = (z: number): number => 9 + Math.sin(z / 40) * 6;
/** Wie stark die Schlucht an dieser Stelle eingeschnitten ist (läuft nach Süden und Norden aus). */
const schluchtAnteil = (z: number): number => glatt(140, 175, -z) * (1 - glatt(320, 350, -z));

/**
 * Das Höhenfeld des Tals. Je Gitterpunkt das nächste Fahrbahnstück:
 * - an der Fahrbahn flach auf Fahrbahnhöhe, weiter weg das natürliche Gelände;
 * - über einem Stollen geschlossener Fels (mindestens Decke + 2), nur an den Mundlöchern
 *   nicht — dort trägt die Felsfront (`Mundloch`) den Übergang;
 * - in der Kaverne ein ebener Kraterboden mit der Glutgrube;
 * - unter der Brücke die Schlucht.
 * Danach begrenzt ein Hangbegrenzer die Steigung (wie in der Bucht), außer an Fels über
 * Stollen und am Kraterrand: Die sollen steil bleiben.
 */
export function bergbodenVon(strecke: Strecke): Bergboden {
  const da = LAGER.get(strecke);
  if (da) return da;
  const naechste = naechsteSucher(strecke);
  const tiefe = stollenTiefe(strecke);
  const ZELLE = 4;
  const p = strecke.proben;
  let tx0 = Infinity;
  let tx1 = -Infinity;
  let tz0 = Infinity;
  let tz1 = -Infinity;
  for (const q of p) {
    tx0 = Math.min(tx0, q.x);
    tx1 = Math.max(tx1, q.x);
    tz0 = Math.min(tz0, q.z);
    tz1 = Math.max(tz1, q.z);
  }
  const RAND = 170;
  const x0 = Math.floor((tx0 - RAND) / ZELLE) * ZELLE;
  const z0 = Math.floor((tz0 - RAND) / ZELLE) * ZELLE;
  const nx = Math.ceil((tx1 + RAND - x0) / ZELLE) + 1;
  const nz = Math.ceil((tz1 + RAND - z0) / ZELLE) + 1;
  const h = new Float32Array(nx * nz);
  /** 0 Wiese, 1 Erde (Wegrand), 2 Pflaster (Dorf), 3 Höhlenboden, 4 Geröll (Schluchtgrund). */
  const art = new Uint8Array(nx * nz);
  /** 1 = darf der Hangbegrenzer nicht absenken. */
  const fest = new Uint8Array(nx * nz);
  /** 1 = zählt für den Hangbegrenzer nicht als Nachbar (Kraterboden, Mundloch): Sonst fräste er Trichter in den Berg. */
  const kein = new Uint8Array(nx * nz);
  /**
   * 1 = Gitterpunkt über einem Stollen: Alle Dreiecke daran fallen weg, ein eigener Deckel schließt das Loch.
   * Ein Höhenfeld kann keinen Überhang: Zwischen Fahrbahnhöhe vor dem Mundloch und Fels über der Decke
   * spannte sich sonst immer eine Dreiecksfläche schräg durch die Röhre (07.12.2026, Bild am Stolleneingang).
   */
  const loch = new Uint8Array(nx * nz);
  // Grob abgetastete Strecke für den Talrand: Das Tal folgt der Strecke, statt ein Rechteck zu sein.
  const grob = p.filter((_, i) => i % 10 === 0);
  // Nur die Passstraße liegt über 16 (der höchste Stollenmund liegt bei 16): Daran hängt die Hochlage.
  const hochGrob = grob.filter((q) => q.art === 'weg' && q.y > 16);
  const lage = new Float32Array(nx * nz);
  const natur = (x: number, z: number): number => {
    const nord = glatt(150, 330, -z);
    // Ränder rundum: Das Tal ist ringsum von Bergen umschlossen, die Kante des Höhenfelds sieht man nie.
    let weit = Infinity;
    for (const q of grob) weit = Math.min(weit, (q.x - x) ** 2 + (q.z - z) ** 2);
    const aus = glatt(50, 150, Math.sqrt(weit) + (fbm(x / 50 - 7, z / 50 + 3) - 0.5) * 40);
    const massiv = Math.max(nord, aus) * (34 + fbm(x / 70 + 3, z / 70 - 2) * 46) + nord * fbm(x / 18, z / 18) * 6;
    // Der Kehrenberg: Um ihn windet sich die Serpentine.
    const kehre = 18 * Math.exp(-((x + 151) ** 2 + (z + 162) ** 2) / (2 * 34 * 34));
    return 0.6 + fbm(x / 38, z / 38) * 3 + massiv + kehre;
  };
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const n = naechste(x, z, 60);
      let wert = natur(x, z);
      // Schlucht: ein V mit flachem Geröllgrund, ausgeblendet an den Enden.
      const sa = schluchtAnteil(z);
      if (sa > 0) {
        const schlucht = -6 + Math.max(0, Math.abs(x - schluchtX(z)) - 7) * 1.0;
        wert = wert * (1 - sa) + Math.min(wert, schlucht) * sa;
      }
      let a = 0;
      if (wert < -3) a = 4;
      const dk = Math.hypot(x - KAVERNE.x, z - KAVERNE.z);
      const t = n && n.q.art === 'tunnel' ? (tiefe.get(n.q) ?? { d: 0, rein: 1 }) : null;
      // Wie weit die Stelle schon im Berg liegt: vor dem Mundloch negativ.
      const im = n && t ? t.d + ((x - n.q.x) * n.q.tx + (z - n.q.z) * n.q.tz) * t.rein : 0;
      if (dk < KRATER_R) {
        // Über der Kaverne liegt Fels: das Höhenfeld als Dach knapp über der Kuppel. Den Boden der Kaverne
        // zeichnet `Hoehlenboden` eigens. Gemessen wird die Kuppel 6 weiter innen — dort ist sie höher, und
        // weil sie sich nach oben wölbt, läge eine Dreiecksfläche zwischen zwei Gitterpunkten sonst darunter.
        wert = Math.max(wert, kuppelHoehe(Math.max(0, dk - 6)) + 3);
        a = 0;
        fest[k] = 1;
        if (n && t && n.rand < 6.5) loch[k] = 1;
      } else if (n) {
        const { q, rand } = n;
        if (q.art === 'tunnel' && im < 2) {
          // Vor dem Mundloch ein Hohlweg: bis 7 neben der Fahrbahn eben, sonst lehnte sich der Hang
          // in die ersten Meter der Röhre (ein Nachbarpunkt liegt bis 5,7 entfernt).
          const w = glatt(7, 23, rand);
          wert = (q.y - 0.12) * (1 - w) + wert * w;
          if (rand < 9) fest[k] = 1;
          a = 1;
        } else if (q.art === 'tunnel') {
          // Über dem Stollen ein Grat, der seitlich abfällt — das Massiv darf höher sein. Mit Hangneigung 0,85 war er
          // so schmal, dass er von der Zufahrt aus als dünne Felsnadel über dem Mundloch stand („komische Spitze am
          // Eingang“, Robin, 07.12.2026). Halb so steil wird daraus ein breiter Rücken. Oben eben bis 9 neben der
          // Mitte: Dort liegen die Felsen über dem Mundloch (Aufstellung) auf, ohne an den Flanken zu schweben.
          wert = Math.max(wert, q.y + STOLLEN_HOCH + 3 - Math.max(0, rand - 9) * 0.45);
          if (rand < 6.5) loch[k] = 1;
          if (rand < 12) fest[k] = 1;
          a = 0;
        } else if (q.art === 'bruecke') {
          // Unter der Brücke nie Gelände über dem Belag: An den Enden lag der Hang sonst auf der Fahrbahn.
          const w = glatt(4, 20, rand);
          wert = Math.min(wert, (q.y - 1.4) * (1 - w) + wert * w);
        } else {
          const flach = q.art === 'stadt' ? 14 : q.art === 'platz' ? 12 : q.art === 'mauer' ? 2 : 7;
          const w = glatt(flach, flach + 16, rand);
          wert = (q.y - 0.12) * (1 - w) + wert * w;
          if (rand < flach + 2) {
            fest[k] = 1;
            // Am Weg nur eine schmale Bankette aus Erde: Ein 9 breiter Erdstreifen färbte im Rundgang (07.12.)
            // die ganze Passstraße in einem Ton mit der Fahrbahn — eben bleibt der Rand trotzdem.
            a = q.art === 'stadt' || q.art === 'platz' ? 2 : q.art === 'weg' && rand > 3.5 ? 0 : 1;
          }
        }
      }
      h[k] = wert;
      art[k] = a;
      let l = 0;
      for (const q of hochGrob) l = Math.max(l, glatt(16, 21, q.y) * (1 - glatt(30, 90, Math.hypot(q.x - x, q.z - z))));
      lage[k] = l;
    }
  }
  // Hangbegrenzer wie in der Bucht: kein Feld mehr als STUFE über einem Nachbarn — nur absenken.
  const STUFE = ZELLE * 0.85;
  const SCHRAEG = STUFE * Math.SQRT2;
  for (let lauf = 0; lauf < 2; lauf += 1) {
    for (const vor of [true, false]) {
      for (let jj = 0; jj < nz; jj += 1) {
        const j = vor ? jj : nz - 1 - jj;
        for (let ii = 0; ii < nx; ii += 1) {
          const i = vor ? ii : nx - 1 - ii;
          const k = j * nx + i;
          if (fest[k]) continue;
          let tief = h[k]!;
          for (let dj = -1; dj <= 1; dj += 1) {
            for (let di = -1; di <= 1; di += 1) {
              if ((di === 0 && dj === 0) || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
              const nk = (j + dj) * nx + i + di;
              if (kein[nk]) continue;
              tief = Math.min(tief, h[nk]! + (di !== 0 && dj !== 0 ? SCHRAEG : STUFE));
            }
          }
          h[k] = tief;
        }
      }
    }
  }
  // Der Begrenzer hinterlässt gleichmäßige 40°-Flächen; ein feines Rauschen an steilen Hängen bricht sie zu Fels.
  {
    const roh = Float32Array.from(h);
    for (let j = 1; j < nz - 1; j += 1) {
      for (let i = 1; i < nx - 1; i += 1) {
        const k = j * nx + i;
        if (fest[k]) continue;
        const st = Math.hypot(roh[k + 1]! - roh[k - 1]!, roh[k + nx]! - roh[k - nx]!) / (2 * ZELLE);
        // Gröber und flacher als zuerst (Maßstab 9, Höhe 7): Die schmalen Rippen streckten die Wiesenkachel zu
        // senkrechten Zacken, von der Brücke aus „etwas komisch“ (Robin, 07.12.2026).
        h[k] = roh[k]! + (fbm((x0 + i * ZELLE) / 16 + 5, (z0 + j * ZELLE) / 16) - 0.5) * 5 * glatt(0.35, 0.8, st);
      }
    }
  }
  const steilBei = (i: number, j: number): number => {
    const hx = h[j * nx + Math.min(nx - 1, i + 1)]! - h[j * nx + Math.max(0, i - 1)]!;
    const hz = h[Math.min(nz - 1, j + 1) * nx + i]! - h[Math.max(0, j - 1) * nx + i]!;
    return Math.hypot(hx, hz) / (2 * ZELLE);
  };
  // Eckfarben: Wiese (getönt), Erde, Pflaster, dunkler Höhlenboden, Geröll; Fels an steilen Hängen, Schnee oben.
  const ort = new Float32Array(nx * nz * 3);
  const farbe = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  const WIESE = new Color('#77a24a');
  const ALM = new Color('#a3a35a');
  const WALD = new Color('#4d7a34');
  const ERDE = new Color('#9a7a54');
  const PFLASTER = new Color('#bfae92');
  const HOEHLE = new Color('#4a4038');
  const GEROELL = new Color('#8d8780');
  // Warmer Fels wie auf dem gemalten Ring dahinter; das kalte Grau wirkte neben ihm wie unbemalt. Seit dem
  // Fels-Bausatz (#733) Sandstein wie die Modelle: Mit dem Graubraun stand die Flanke über dem Stolleneingang als
  // blasser Keil hinter den orangen Felsen (Robin, 08.12.2026: „immer noch Wand-Problem“).
  const FELS = new Color('#9a5634');
  const SCHNEE = new Color('#f1f4f8');
  const c = new Color();
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const y = h[k]!;
      ort.set([x, y, z], k * 3);
      uv.set([x / 9, z / 9], k * 2);
      const a = art[k]!;
      const steil = steilBei(i, j);
      // An der Passstraße zählt die Stelle 18 höher: Alm, Fels und Schnee rücken dort bis an die Kehren.
      const yl = y + lage[k]! * 18;
      if (a === 1) c.copy(ERDE);
      else if (a === 2) c.copy(PFLASTER);
      else if (a === 3) c.copy(HOEHLE);
      else if (a === 4) c.copy(GEROELL);
      // Unten Wald und Wiese, darüber eine gelbliche Alm, dann Fels — das liest man als Höhenstufen.
      else c.copy(WIESE).lerp(WALD, fbm(x / 23, z / 23) * 0.9).lerp(ALM, glatt(18, 32, yl) * 0.7);
      // Über der Waldgrenze Flecken: mal Fels, mal Almwiese. Gleichmäßig 85 % Fels war im Rundgang (07.12.) der
      // kahle braune Hang, an dem die Passstraße eintönig wurde.
      const flecken = 0.45 + 0.75 * fbm(x / 31 + 4, z / 31 - 7);
      if (a !== 2 && a !== 3) c.lerp(FELS, Math.max(glatt(0.75, 1.3, steil), Math.min(0.9, glatt(28, 44, yl) * 0.85 * flecken)));
      // Schnee liegt oben, aber nicht an steilen Wänden (und nie auf der Fahrbahn). Mit 30 % Rest an den Wänden
      // stand über der Brücke eine blasse Wand (Robin, 07.12.2026): Steile Flächen bleiben jetzt ganz Fels.
      // Ab 48 lagen die flachen Kuppen hinter dem Felskranz weiß im Dunst und sahen zwischen den Wänden wie
      // Löcher aus (Robin, 08.12.: „das weiße“). Schnee tragen jetzt nur noch die fernen Gipfel ab 74.
      if (a !== 1) c.lerp(SCHNEE, glatt(74, 90, yl + fbm(x / 15, z / 15) * 8) * (1 - glatt(0.8, 1.4, steil)));
      farbe.set([c.r, c.g, c.b], k * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      if (loch[a] || loch[a + 1] || loch[a + nx] || loch[a + nx + 1]) continue;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('color', new BufferAttribute(farbe, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const zelle = (x: number, z: number) => {
    const fi = (x - x0) / ZELLE;
    const fj = (z - z0) / ZELLE;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
    const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
    return { i, j, u: Math.min(1, Math.max(0, fi - i)), v: Math.min(1, Math.max(0, fj - j)) };
  };
  const hoehe = (x: number, z: number): number => {
    const { i, j, u, v } = zelle(x, z);
    const a = h[j * nx + i]! * (1 - u) + h[j * nx + i + 1]! * u;
    const b = h[(j + 1) * nx + i]! * (1 - u) + h[(j + 1) * nx + i + 1]! * u;
    return a * (1 - v) + b * v;
  };
  const steil = (x: number, z: number): number => {
    const { i, j, u, v } = zelle(x, z);
    return steilBei(i + Math.round(u), j + Math.round(v));
  };
  // Deckel: je Stollen ein Band (Fahrbahn + 2 × 12, so deckt es das Loch samt angrenzender Zellen)
  // auf Geländehöhe, mindestens aber eine Einheit über der Stollendecke. Farbe vom nächsten Gitterpunkt.
  const dOrt: number[] = [];
  const dFarbe: number[] = [];
  const dUv: number[] = [];
  const dIndex: number[] = [];
  const QUER = [-1, -0.6, -0.3, 0, 0.3, 0.6, 1];
  for (const st of stollenStuecke(strecke)) {
    const anfang = dOrt.length / 3;
    let reihen = 0;
    for (let s = st.von - 2; s <= st.bis + 2.01; s += 2) {
      const q = abtastungBei(strecke, Math.min(s, st.bis + 2));
      const breit = q.halb + 12;
      for (const f of QUER) {
        const o = ortAufWeg(strecke, s, f * breit);
        const y = Math.max(hoehe(o.x, o.z) + 0.15, q.y + STOLLEN_HOCH + 1);
        dOrt.push(o.x, y, o.z);
        dUv.push(o.x / 9, o.z / 9);
        const { i, j, u, v } = zelle(o.x, o.z);
        const kk = (j + Math.round(v)) * nx + i + Math.round(u);
        dFarbe.push(farbe[kk * 3]!, farbe[kk * 3 + 1]!, farbe[kk * 3 + 2]!);
      }
      reihen += 1;
    }
    const n = QUER.length;
    for (let r = 0; r < reihen - 1; r += 1) {
      for (let c2 = 0; c2 < n - 1; c2 += 1) {
        const a = anfang + r * n + c2;
        dIndex.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    }
  }
  const deckel = new BufferGeometry();
  deckel.setAttribute('position', new BufferAttribute(new Float32Array(dOrt), 3));
  deckel.setAttribute('color', new BufferAttribute(new Float32Array(dFarbe), 3));
  deckel.setAttribute('uv', new BufferAttribute(new Float32Array(dUv), 2));
  deckel.setIndex(dIndex);
  deckel.computeVertexNormals();
  const lageBei = (x: number, z: number): number => {
    const { i, j, u, v } = zelle(x, z);
    const a = lage[j * nx + i]! * (1 - u) + lage[j * nx + i + 1]! * u;
    const b = lage[(j + 1) * nx + i]! * (1 - u) + lage[(j + 1) * nx + i + 1]! * u;
    return a * (1 - v) + b * v;
  };
  const boden = { hoehe, steil, geo, deckel, lage: lageBei };
  LAGER.set(strecke, boden);
  return boden;
}

function Boden({ boden }: { boden: Bergboden }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland']);
  return (
    <>
      <mesh geometry={boden.geo} receiveShadow>
        <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.95} />
      </mesh>
      {/* Beidseitig: Ob das Band nach oben oder unten gewickelt ist, hängt an der Fahrtrichtung. */}
      <mesh geometry={boden.deckel} receiveShadow castShadow>
        <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.95} side={DoubleSide} />
      </mesh>
    </>
  );
}

/** Der Bach im Schluchtgrund: ein schmales Band, das der Schlucht folgt. */
function Bach(): React.JSX.Element {
  const geo = useMemo(() => {
    const ort: number[] = [];
    const index: number[] = [];
    let n = 0;
    for (let z = -160; z >= -335; z -= 5) {
      const breit = 3.2 * Math.min(1, schluchtAnteil(z) * 1.5);
      const x = schluchtX(z);
      ort.push(x - breit, -5.25, z, x + breit, -5.25, z);
      if (n > 0) index.push((n - 1) * 2, n * 2, (n - 1) * 2 + 1, (n - 1) * 2 + 1, n * 2, n * 2 + 1);
      n += 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#4f93c4" roughness={0.25} metalness={0.1} side={DoubleSide} />
    </mesh>
  );
}

/* --------------------------------------------------------------------------
 * Kaverne: Kuppel, Glutgrube, Kristalle
 * ------------------------------------------------------------------------ */

/**
 * Die Felskuppel über dem Krater (Superellipse: steile Wand, flaches Dach). Wo ein Stollen
 * durch die Wand geht, fehlen ihre Flächen — die Felsfront am Mundloch deckt die Kante.
 * Beide Seiten gezeichnet: Von außen ist sie die Bergkuppe, falls das Massiv dort niedriger ist.
 */
function Kuppel({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(VULKAN, ['mauer']);
  const geo = useMemo(() => {
    const STUFEN = 16;
    const RUND = 72;
    const tunnel = strecke.proben.filter((q, i) => q.art === 'tunnel' && i % 2 === 0 && Math.hypot(q.x - KAVERNE.x, q.z - KAVERNE.z) < KUPPEL_R + 12);
    const punkt = (t: number, w: number): Vector3 => {
      // t = 0 am Fuß der Wand, 1 im Scheitel. Unter dem Boden beginnt die Wand ein Stück tiefer, damit nichts klafft.
      const tt = (t * Math.PI) / 2;
      const r = KUPPEL_R * Math.sqrt(Math.cos(tt));
      const y = HOEHLE_BODEN - 2 + (KUPPEL_H + 2) * Math.sqrt(Math.sin(tt));
      // Höchstens ±5 %: Das Dach im Höhenfeld liegt nur 3 über der glatten Kuppel.
      const rau = 1 + (fbm(w * 1.7 + 4, t * 3.1) - 0.5) * 0.1;
      return new Vector3(KAVERNE.x + Math.cos(w) * r * rau, y * (t > 0.05 ? rau : 1), KAVERNE.z + Math.sin(w) * r * rau);
    };
    const ort: number[] = [];
    const uv: number[] = [];
    const loch = (v: Vector3) =>
      tunnel.some((q) => v.y < q.y + STOLLEN_HOCH + 1.6 && Math.hypot(v.x - q.x, v.z - q.z) - q.halb < 2.4);
    for (let s = 0; s < STUFEN; s += 1) {
      for (let k = 0; k < RUND; k += 1) {
        const w0 = (k / RUND) * Math.PI * 2;
        const w1 = ((k + 1) / RUND) * Math.PI * 2;
        const a = punkt(s / STUFEN, w0);
        const b = punkt(s / STUFEN, w1);
        const c2 = punkt((s + 1) / STUFEN, w0);
        const d = punkt((s + 1) / STUFEN, w1);
        const mitte = a.clone().add(b).add(c2).add(d).multiplyScalar(0.25);
        if (loch(mitte)) continue;
        for (const v of [a, c2, b, b, c2, d]) {
          ort.push(v.x, v.y, v.z);
          uv.push((Math.atan2(v.z - KAVERNE.z, v.x - KAVERNE.x) * KUPPEL_R) / 7, v.y / 7 + Math.hypot(v.x - KAVERNE.x, v.z - KAVERNE.z) / 7);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    // Ohne Index: harte Kanten zwischen den Flächen — die Kuppel soll wie gebrochener Fels aussehen.
    g.computeVertexNormals();
    return g;
  }, [strecke]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial map={kacheln.mauer.bild ?? undefined} color="#b4a89e" roughness={0.95} side={DoubleSide} />
    </mesh>
  );
}

/**
 * Boden der Kaverne: ein Ring um die Grube, darin die Grubenwand. Eigenes Netz, weil das Höhenfeld
 * über der Kaverne das Felsdach trägt (`bergbodenVon`).
 */
function Hoehlenboden({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(VULKAN, ['umland']);
  /* Wo die Fahrbahn in der Kaverne tiefer liegt als ihr Boden, stand der Boden als flache Platte mit dunkler
   * Unterkante in Dachhöhe neben dem Kart (Robin, 08.12.2026: „was hängt da“). Der Boden senkt sich deshalb zur
   * Fahrbahn hin bis knapp unter ihren Belag und erreicht seine Höhe erst 10 neben dem Rand. */
  const geo = useMemo(() => {
    const g = new RingGeometry(GRUBE_R, KUPPEL_R + 2, 128, 14);
    const naechste = naechsteSucher(strecke);
    const pos = g.attributes.position!;
    for (let i = 0; i < pos.count; i += 1) {
      // Gedreht um −90° um x: lokales y ist Welt −z, lokales z die Höhe über HOEHLE_BODEN.
      const n = naechste(KAVERNE.x + pos.getX(i), KAVERNE.z - pos.getY(i), 24);
      if (!n || n.q.y >= HOEHLE_BODEN) continue;
      const w = glatt(1, 10, Math.max(0, n.rand));
      pos.setZ(i, Math.min(0, (n.q.y - 0.15 - HOEHLE_BODEN) * (1 - w)));
    }
    g.computeVertexNormals();
    return g;
  }, [strecke]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group position={[KAVERNE.x, 0, KAVERNE.z]}>
      <mesh position-y={HOEHLE_BODEN} rotation-x={-Math.PI / 2} geometry={geo} receiveShadow>
        <meshStandardMaterial map={kacheln.umland.bild ?? undefined} color="#b8aca0" roughness={0.95} />
      </mesh>
      <mesh position-y={HOEHLE_BODEN - 1}>
        <cylinderGeometry args={[GRUBE_R, GRUBE_R - 0.6, 2, 40, 1, true]} />
        <meshStandardMaterial color="#3a2a22" emissive="#ff5a10" emissiveIntensity={0.25} roughness={0.9} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Glutgrube in der Mitte der Steilkurve: pulsierende Glut, warmes Punktlicht, ein Kranz aus Felsen (Aufstellung). */
function Glutgrube(): React.JSX.Element {
  const stoff = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const m = stoff.current;
    if (m) m.emissiveIntensity = 2.2 + Math.sin(clock.elapsedTime * 1.7) * 0.5 + Math.sin(clock.elapsedTime * 4.3) * 0.25;
  });
  return (
    <group position={[KAVERNE.x, HOEHLE_BODEN - 1.2, KAVERNE.z]}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[GRUBE_R - 1, 40]} />
        <meshStandardMaterial ref={stoff} color="#ff7a1a" emissive="#ff5a10" emissiveIntensity={2.2} roughness={0.6} />
      </mesh>
      <pointLight position={[0, 7, 0]} color="#ff8a3a" intensity={900} distance={95} decay={1.6} />
    </group>
  );
}

/** Leuchtende Kristalle als eine Schar (gestreckte Achtflache). */
function Kristalle({ orte, farbe }: { orte: readonly { x: number; y: number; z: number; s: number; dreh: number; kipp: number }[]; farbe: string }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new OctahedronGeometry(1, 0), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    orte.forEach((o, i) => {
      q.setFromAxisAngle(new Vector3(Math.cos(o.dreh), 0, Math.sin(o.dreh)), o.kipp);
      mat.compose(new Vector3(o.x, o.y, o.z), q, new Vector3(o.s * 0.35, o.s, o.s * 0.35));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]}>
      <meshStandardMaterial color={farbe} emissive={farbe} emissiveIntensity={1.8} roughness={0.25} metalness={0.1} flatShading />
    </instancedMesh>
  );
}

/** Kleine leuchtende Kästen (Grubenlampen) als eine Schar. */
function Lampen({ orte }: { orte: readonly { x: number; y: number; z: number }[] }): React.JSX.Element | null {
  const klotz = useMemo(() => orte.map((o) => ({ ...o, sx: 0.32, sy: 0.42, sz: 0.32, dreh: 0 })), [orte]);
  const ref = useRef<InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    klotz.forEach((o, i) => {
      mat.compose(new Vector3(o.x, o.y, o.z), new Quaternion(), new Vector3(o.sx, o.sy, o.sz));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [klotz]);
  if (klotz.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, klotz.length]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#ffd27a" emissive="#ffb347" emissiveIntensity={2.4} />
    </instancedMesh>
  );
}

/* --------------------------------------------------------------------------
 * Höhlenlicht
 * ------------------------------------------------------------------------ */

/**
 * In Kaverne und Stollen scheint keine Sonne: Sonne, Füll- und Himmelslicht werden dort auf ein
 * Viertel gedimmt (weich über ~0,5 s). Ohne das sah man durch die Stollenwände die Abendsonne
 * auf der Fahrbahn, und die Kaverne war so hell wie das Tal. Maßgeblich ist die Kamera, nicht
 * das Kart: Es geht darum, was man sieht.
 */
function Hoehlenlicht({ strecke }: { strecke: Strecke }): null {
  const scene = useThree((s) => s.scene);
  const naechste = useMemo(() => naechsteSucher(strecke), [strecke]);
  const tiefe = useMemo(() => stollenTiefe(strecke), [strecke]);
  const lichter = useRef<{ l: Light; basis: number }[] | null>(null);
  const stand = useRef(1);
  useFrame(({ camera }, dt) => {
    if (!lichter.current) {
      const l: { l: Light; basis: number }[] = [];
      scene.traverse((o) => {
        if (o instanceof DirectionalLight || o instanceof AmbientLight || o instanceof HemisphereLight) l.push({ l: o, basis: o.intensity });
      });
      if (l.length === 0) return;
      lichter.current = l;
    }
    const c = camera.position;
    let drinnen = Math.hypot(c.x - KAVERNE.x, c.z - KAVERNE.z) < KUPPEL_R - 1 && c.y < HOEHLE_BODEN + KUPPEL_H - 2;
    if (!drinnen) {
      const n = naechste(c.x, c.z, 3);
      drinnen = !!n && n.q.art === 'tunnel' && n.rand < 0.6 && (tiefe.get(n.q)?.d ?? 0) > 2.5 && c.y < n.q.y + STOLLEN_HOCH;
    }
    const ziel = drinnen ? 0.32 : 1;
    stand.current += (ziel - stand.current) * Math.min(1, dt * 4);
    for (const { l, basis } of lichter.current) l.intensity = basis * stand.current;
  });
  useEffect(
    () => () => {
      for (const { l, basis } of lichter.current ?? []) l.intensity = basis;
    },
    [],
  );
  return null;
}

/* --------------------------------------------------------------------------
 * Förderturm
 * ------------------------------------------------------------------------ */

/** Ein Förderturm aus Balken mit zwei drehenden Seilscheiben. Steht über der Kehre und ist von weit zu sehen. */
function Foerderturm({ x, z, boden, dreh }: { x: number; z: number; boden: number; dreh: number }): React.JSX.Element {
  const scheiben = useRef<(Mesh | null)[]>([]);
  useFrame((_, dt) => {
    for (const s of scheiben.current) if (s) s.rotation.z += dt * 0.9;
  });
  const H = 17;
  const balken = useMemo(() => {
    const out: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ x: sx * 2.6, y: H / 2, z: sz * 2.6, sx: 0.7, sy: H, sz: 0.7 });
    for (const y of [4, 8.5, 13]) {
      for (const s of [-1, 1]) {
        out.push({ x: 0, y, z: s * 2.6, sx: 5.9, sy: 0.45, sz: 0.45 });
        out.push({ x: s * 2.6, y, z: 0, sx: 0.45, sy: 0.45, sz: 5.9 });
      }
    }
    // Schräge Strebe zur Fördermaschine hinüber.
    out.push({ x: -6.5, y: 7, z: 0, sx: 0.6, sy: 0.6, sz: 0.6 });
    return out;
  }, []);
  return (
    <group position={[x, boden, z]} rotation-y={dreh}>
      {balken.map((b, i) => (
        <mesh key={i} position={[b.x, b.y, b.z]} castShadow>
          <boxGeometry args={[b.sx, b.sy, b.sz]} />
          <meshStandardMaterial color="#6b4a2c" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, H + 0.4, 0]} castShadow>
        <boxGeometry args={[6.6, 0.6, 6.6]} />
        <meshStandardMaterial color="#5a3d24" roughness={0.9} />
      </mesh>
      {[-1.4, 1.4].map((zz, i) => (
        <mesh key={zz} ref={(m) => void (scheiben.current[i] = m)} position={[0, H + 3, zz]} castShadow>
          <torusGeometry args={[2.4, 0.2, 6, 24]} />
          <meshStandardMaterial color="#3a3a40" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
      {[-1.4, 1.4].map((zz) => (
        <mesh key={`a${zz}`} position={[0, H + 1.5, zz]}>
          <boxGeometry args={[0.35, 3.2, 0.35]} />
          <meshStandardMaterial color="#3a3a40" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
      {/* Fördermaschinenhaus daneben, mit Dach. */}
      <mesh position={[-8.5, 2.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[6, 5.2, 7]} />
        <meshStandardMaterial color="#8a6a48" roughness={0.9} />
      </mesh>
      <mesh position={[-8.5, 5.9, 0]} rotation-x={Math.PI / 4} castShadow>
        <boxGeometry args={[6.6, 5.4, 5.4]} />
        <meshStandardMaterial color="#5b3a2a" roughness={0.85} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Aufstellung
 * ------------------------------------------------------------------------ */

type Klotz = { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number };
type Kristall = { x: number; y: number; z: number; s: number; dreh: number; kipp: number };

interface Aufbau {
  plan: Plan;
  holz: Klotz[];
  eisen: Klotz[];
  erz: Klotz[];
  fels: Klotz[];
  lampen: { x: number; y: number; z: number }[];
  blau: Kristall[];
  lila: Kristall[];
  turm: { x: number; z: number; boden: number; dreh: number } | null;
  aufsteller: Aufstellung[];
}

/** Drehwinkel (Bogenmaß, um die Hochachse) für einen Kasten, dessen x-Achse längs der Fahrbahn liegen soll. */
const laengsDreh = (q: { tx: number; tz: number }) => -Math.atan2(q.tz, q.tx);

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>, boden: Bergboden): Aufbau {
  const plan: Plan = {};
  const holz: Klotz[] = [];
  const eisen: Klotz[] = [];
  const erz: Klotz[] = [];
  const fels: Klotz[] = [];
  const lampen: { x: number; y: number; z: number }[] = [];
  const blau: Kristall[] = [];
  const lila: Kristall[] = [];
  const r = zufall(1907);
  const innen = innenTest(strecke);
  const da = (m: Modell) => fuss[m] !== undefined;
  // Am Hang auf den tiefsten Punkt unter dem Umriss setzen, nicht auf die Mitte: Felsen und Heuballen hingen sonst
  // talseitig in der Luft — „die Steine schweben einfach“, auf der Passstraße besonders (Robin, 07.12.2026).
  const amHang = (x: number, z: number, rad: number, tiefer: number) => fussAmHang((a, b) => boden.hoehe(a, b), x, z, rad) - tiefer;
  const felsRad = (mass: number) => (fuss.felswand ? Math.max(fuss.felswand.breite, fuss.felswand.tiefe) : 0.6) * mass * 0.4;
  const setze = (m: Modell | Leicht, t: Scharteil) => {
    if (da(m.replace('_fern', '') as Modell)) (plan[m] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const L = strecke.laenge;
  const zurStrasse = (o: { tx: number; tz: number }, seite: number) => zu(seite * o.tz, -seite * o.tx);
  const imKrater = (x: number, z: number, rand = 0) => Math.hypot(x - KAVERNE.x, z - KAVERNE.z) < KRATER_R + rand;
  const stollen = stollenStuecke(strecke);
  const imStollen = (s: number) => stollen.some((t) => s >= t.von - 2 && s <= t.bis + 2);

  /* Dorf: Häuser Wand an Wand an den Gassen, Höhen wie im Burghof. */
  const HAEUSER: readonly { m: Modell; hoch: [number, number]; gewicht: number }[] = [
    { m: 'haus_hoch', hoch: [9, 10.8], gewicht: 3 },
    { m: 'haus_blau', hoch: [9.2, 11], gewicht: 3 },
    { m: 'taverne', hoch: [7.8, 8.8], gewicht: 2 },
    { m: 'baeckerei', hoch: [7.5, 8.5], gewicht: 2 },
    { m: 'gildehaus', hoch: [8.2, 9.2], gewicht: 1 },
    { m: 'haus_klein', hoch: [6.5, 7.5], gewicht: 1 },
  ];
  const summe = HAEUSER.filter((x) => da(x.m)).reduce((a, x) => a + x.gewicht, 0);
  const waehle = () => {
    let x = r() * summe;
    for (const hs of HAEUSER) {
      if (!da(hs.m)) continue;
      x -= hs.gewicht;
      if (x <= 0) return hs;
    }
    return null;
  };
  for (const seite of [-1, 1]) {
    let vorher: Modell | null = null;
    for (let s = 0; s < L; ) {
      const q0 = abtastungBei(strecke, s);
      if (q0.art !== 'stadt') {
        s += 1;
        continue;
      }
      let hs = waehle();
      for (let i = 0; i < 3 && hs && hs.m === vorher; i += 1) hs = waehle();
      if (!hs) break;
      const f = fuss[hs.m]!;
      const m = hs.hoch[0] + r() * (hs.hoch[1] - hs.hoch[0]);
      const breite = f.breite * m;
      const mitte = s + breite / 2;
      const q = abtastungBei(strecke, mitte);
      const vorn = q.halb + 1.3;
      const o = ortAufWeg(strecke, mitte, seite * (vorn + (f.tiefe * m) / 2));
      if (q.art === 'stadt' && freiVonStrecke(strecke, o.x, o.z, vorn - 0.2) && frei(o.x, o.z, breite * 0.4)) {
        merke(o.x, o.z, breite * 0.4);
        setze(hs.m, { x: o.x, y: o.z, boden: q.y - 0.2, mass: m, dreh: zurStrasse(o, seite) });
        vorher = hs.m;
        // Zweite Reihe dahinter, höher und leicht: Das Dorf soll dicht wirken, nicht wie eine Kulisse.
        const zweit = ortAufWeg(strecke, mitte, seite * (vorn + f.tiefe * m + 4 + (f.tiefe * m) / 2));
        if (freiVonStrecke(strecke, zweit.x, zweit.z, vorn + 2) && frei(zweit.x, zweit.z, breite * 0.4)) {
          merke(zweit.x, zweit.z, breite * 0.4);
          setze(`${hs.m}_fern` as Leicht, { x: zweit.x, y: zweit.z, boden: boden.hoehe(zweit.x, zweit.z) - 0.3, mass: m * 1.25, dreh: zurStrasse(zweit, seite) });
        }
      }
      s += breite + 0.05;
    }
  }

  /* Dorfplatz: Laternen, Kisten, Fässer, Karren; Brunnen und Kapelle am Rand. */
  for (let s = 3, n = 0; s < L; s += 8, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz') continue;
    for (const seite of [-1, 1]) {
      const wahl: Modell = (['laterne', 'fass', 'kisten', 'laterne', 'karren'] as const)[(n + (seite > 0 ? 2 : 0)) % 5]!;
      const o = ortAufWeg(strecke, s, seite * (q.halb + 2.6));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 2.2) || !frei(o.x, o.z, 1.4)) continue;
      merke(o.x, o.z, 1.4);
      const mass = wahl === 'laterne' ? 4.2 : wahl === 'karren' ? 1.9 : wahl === 'kisten' ? 1.6 : 1.4;
      setze(wahl, { x: o.x, y: o.z, boden: q.y - 0.05, mass, dreh: zurStrasse(o, seite) });
    }
  }
  {
    const q = abtastungBei(strecke, 20);
    const b = ortAufWeg(strecke, 20, -(q.halb + 9));
    if (frei(b.x, b.z, 3)) {
      merke(b.x, b.z, 3);
      setze('brunnen', { x: b.x, y: b.z, boden: q.y - 0.05, mass: 2.6, dreh: 15 });
    }
    // Die Kapelle steht innen neben dem Platz und schaut auf die Startgerade.
    for (const quer of [-24, 24, -34, 34]) {
      const o = ortAufWeg(strecke, 34, quer);
      if (!freiVonStrecke(strecke, o.x, o.z, 14) || !frei(o.x, o.z, 7)) continue;
      merke(o.x, o.z, 7);
      setze('kapelle', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.2, mass: 15, dreh: zurStrasse(o, Math.sign(quer)) });
      break;
    }
  }
  {
    // Passhöhe: eine kleine Bergkapelle und ein Wegweiser an der höchsten Stelle der Passstraße —
    // ein Ziel, auf das man die Kehren hinauf zufährt.
    let oben = { s: -1, y: -Infinity };
    for (let s = 0; s < L; s += 4) {
      const q = abtastungBei(strecke, s);
      if (q.art === 'weg' && q.y > oben.y) oben = { s, y: q.y };
    }
    if (oben.y > 16) {
      const q = abtastungBei(strecke, oben.s);
      for (const quer of [17, -17, 24, -24]) {
        const o = ortAufWeg(strecke, oben.s, Math.sign(quer) * q.halb + quer);
        if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 9) || !frei(o.x, o.z, 6)) continue;
        merke(o.x, o.z, 6);
        setze('kapelle', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.3, mass: 10, dreh: zurStrasse(o, Math.sign(quer)) });
        const w = ortAufWeg(strecke, oben.s + 14, Math.sign(quer) * (q.halb + 2.4));
        if (frei(w.x, w.z, 1.4)) {
          merke(w.x, w.z, 1.4);
          setze('wegweiser', { x: w.x, y: w.z, boden: abtastungBei(strecke, oben.s + 14).y - 0.05, mass: 1.6, dreh: zurStrasse(w, Math.sign(quer)) });
        }
        break;
      }
    }
  }

  /* Förderturm: an der Kehre der Serpentine auf der Bergseite, gut sichtbar von der Brücke.
   * Vor Gleisen und Tannen gesetzt: Die belegten sonst jeden Platz, und der Turm fehlte. */
  let turm: Aufbau['turm'] = null;
  {
    // Kandidaten an der Serpentine von oben nach unten; der erste Platz, der frei ist und nicht am Steilhang liegt.
    const kandidaten: number[] = [];
    for (let s = 0; s < L; s += 6) {
      const q = abtastungBei(strecke, s);
      if (q.art === 'weg' && q.y > 4 && q.y < 12.5 && s < L / 2) kandidaten.push(s);
    }
    kandidaten.sort((a, b) => abtastungBei(strecke, b).y - abtastungBei(strecke, a).y);
    suche: for (const s of kandidaten) {
      const q = abtastungBei(strecke, s);
      for (const ab of [18, 24, 30]) {
        for (const seite of [1, -1]) {
          const o = ortAufWeg(strecke, s, seite * (q.halb + ab));
          if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 12) || !frei(o.x, o.z, 9) || boden.steil(o.x, o.z) > 0.6) continue;
          merke(o.x, o.z, 12);
          turm = { x: o.x, z: o.z, boden: boden.hoehe(o.x, o.z) - 0.3, dreh: Math.atan2(q.tx, q.tz) };
          break suche;
        }
      }
    }
  }

  /* Passstraße in Zonen (Robin, 07.12.: Im Rundgang war der Pass 45 Sekunden lang nur Tannen und brauner
   * Hang). Aufstieg: Holzplatz → Felsschlucht mit Lawinengalerie → Passhöhe mit Berggasthof und Gipfelkreuz;
   * Abfahrt: Almen hinter Zäunen → Ortseingang mit Höfen und Laternen. Vor Gleis und Tannen gesetzt, damit
   * die Zonen ihren Platz bekommen; Tannen und Felsen füllen danach, was frei bleibt. */
  {
    let oben = { s: -1, y: -Infinity };
    for (let s = 0; s < L; s += 4) {
      const q = abtastungBei(strecke, s);
      if (q.art === 'weg' && q.y > oben.y) oben = { s, y: q.y };
    }
    // Der Pass beginnt am Ausgang des letzten Stollens vor der Höhe; die Serpentine am Start bleibt, wie sie ist.
    const passStart = Math.max(-1, ...stollen.filter((t) => t.bis < oben.s).map((t) => t.bis));
    type Zone = 'holz' | 'schlucht' | 'galerie' | 'hoehe' | 'alm' | 'ort';
    const zone = (s: number): Zone | null => {
      const q = abtastungBei(strecke, s);
      if (oben.y < 16 || s < passStart || q.art !== 'weg' || imStollen(s)) return null;
      if (Math.abs(s - oben.s) < 60) return 'hoehe';
      if (s < oben.s) {
        if (q.y >= 5.5 && q.y < 9) return 'holz';
        if (q.y >= 15.5 && q.y < 18) return 'galerie';
        if (q.y >= 12 && q.y < 20) return 'schlucht';
        return null;
      }
      if (q.y > 12 && q.y <= 19.5) return 'alm';
      if (q.y < 4) return 'ort';
      return null;
    };
    // Das Lorengleis liegt außen (nicht in der Schleife): Zonen-Bauten an den Rand gehören auf die andere Seite.
    const gleisSeite = (s: number) => {
      const q = abtastungBei(strecke, s);
      const p = ortAufWeg(strecke, s, q.halb + 12);
      return innen(p.x, p.z) ? -1 : 1;
    };
    const felsFuss = fuss.felswand;
    /** Seite, auf der der Hang ansteigt. */
    const bergSeite = (s: number) => {
      const q = abtastungBei(strecke, s);
      const a = ortAufWeg(strecke, s, q.halb + 14);
      const b = ortAufWeg(strecke, s, -(q.halb + 14));
      return boden.hoehe(a.x, a.z) >= boden.hoehe(b.x, b.z) ? 1 : -1;
    };
    /** Holzgeländer am Rand (Pfosten alle 2, ein Holm): nur wo der Hang neben der Straße wirklich abfällt. */
    const gelaender = (s: number, seite: number) => {
      const q = abtastungBei(strecke, s);
      const o = ortAufWeg(strecke, s, seite * (q.halb + 1.1));
      const tal = ortAufWeg(strecke, s, seite * (q.halb + 10));
      if (boden.hoehe(tal.x, tal.z) > q.y - 1.5 || !freiVonStrecke(strecke, o.x, o.z, q.halb + 0.8)) return;
      const d = laengsDreh(q);
      holz.push({ x: o.x, y: q.y + 0.55, z: o.z, sx: 0.3, sy: 1.2, sz: 0.3, dreh: d });
      holz.push({ x: o.x, y: q.y + 1.05, z: o.z, sx: 2.1, sy: 0.22, sz: 0.2, dreh: d });
    };
    const stelle = (m: Modell, s: number, quer: number, mass: number, rad: number, dreh?: number, tiefer = 0.3) => {
      const o = ortAufWeg(strecke, s, quer);
      const q = abtastungBei(strecke, s);
      if (!freiVonStrecke(strecke, o.x, o.z, Math.max(q.halb + 0.6, Math.abs(quer) - rad - 0.4)) || !frei(o.x, o.z, rad)) return false;
      merke(o.x, o.z, rad);
      setze(m, { x: o.x, y: o.z, boden: amHang(o.x, o.z, rad, tiefer), mass, dreh: dreh ?? zurStrasse(o, Math.sign(quer)) });
      return true;
    };

    for (let s = Math.max(0, passStart); s < L; s += 2) {
      const z = zone(s);
      if (!z) continue;
      const q = abtastungBei(strecke, s);
      const d = laengsDreh(q);
      const aussen = gleisSeite(s);
      const innenSeite = -aussen;
      const i = Math.round(s / 2);
      if (z !== 'ort' && z !== 'hoehe') gelaender(s, -bergSeite(s));

      if (z === 'holz') {
        // Holzplatz: Stammstapel (3-2-1) längs der Straße an der Innenseite, dazwischen Karren und Kisten.
        if (i % 13 === 0) {
          const o = ortAufWeg(strecke, s, innenSeite * (q.halb + 4));
          if (freiVonStrecke(strecke, o.x, o.z, q.halb + 2) && frei(o.x, o.z, 3)) {
            merke(o.x, o.z, 3);
            const y = boden.hoehe(o.x, o.z);
            for (const [lage, quer] of [[0, -1], [0, 0], [0, 1], [1, -0.5], [1, 0.5], [2, 0]] as const) {
              holz.push({ x: o.x - q.tz * quer * innenSeite, y: y + 0.48 + lage * 0.85, z: o.z + q.tx * quer * innenSeite, sx: 6.5, sy: 0.95, sz: 0.95, dreh: d });
            }
          }
        } else if (i % 13 === 6) {
          stelle(r() < 0.5 ? 'karren' : 'kisten', s, innenSeite * (q.halb + 3.2), r() < 0.5 ? 2 : 1.7, 1.6);
        }
        // Sägehütte etwas abseits, alle ~70.
        if (i % 35 === 17) stelle('haus_klein', s, innenSeite * (q.halb + 13), 7.4, 5.5, undefined, 0.4);
      }

      if (z === 'schlucht' || z === 'galerie') {
        // Felsschlucht: An der Bergseite Fels dicht an dicht bis an den Fahrbahnrand, an der Talseite ein
        // Holzgeländer. Erst stand der Fels „innen" — das war oft der Talhang, und er verschwand unter der Straße.
        const berg = bergSeite(s);
        if (felsFuss && i % 2 === 0) {
          const mass = 9 + r() * 8;
          const rad = (felsFuss.breite * mass) / 2;
          stelle('felswand', s + r() * 2, berg * (q.halb + 0.6 + rad * 0.75), mass, rad * 0.6, r() * 360, 0.6);
          if (i % 4 === 0) {
            const m2 = 12 + r() * 10;
            const r2 = (felsFuss.breite * m2) / 2;
            stelle('felswand', s + r() * 3, berg * (q.halb + 6 + r2), m2, r2 * 0.6, r() * 360, 0.6);
          }
        }
      }

      if (z === 'galerie' && i % 2 === 0) {
        // Lawinengalerie: Stützen beidseits, Querbalken und Bretterdach über der Fahrbahn, darunter Lampen.
        // 7,4 hoch: Die Kamera hängt 3,4 über dem Kart und bleibt darunter.
        const H = 7.4;
        const breit = q.halb + 1.3;
        for (const seite of [-1, 1]) {
          const o = ortAufWeg(strecke, s, seite * breit);
          holz.push({ x: o.x, y: q.y + H / 2, z: o.z, sx: 0.7, sy: H, sz: 0.7, dreh: d });
          if (i % 4 === 0) {
            // Kopfband zwischen Stütze und Balken.
            const k = ortAufWeg(strecke, s, seite * (breit - 0.9));
            holz.push({ x: k.x, y: q.y + H - 0.9, z: k.z, sx: 0.4, sy: 1.8, sz: 0.4, dreh: d });
          }
        }
        const m = ortAufWeg(strecke, s, 0);
        holz.push({ x: m.x, y: q.y + H + 0.2, z: m.z, sx: 0.8, sy: 0.6, sz: 2 * breit + 1.2, dreh: d });
        holz.push({ x: m.x, y: q.y + H + 0.75, z: m.z, sx: 4.3, sy: 0.4, sz: 2 * breit + 2.4, dreh: d });
        if (i % 4 === 2) lampen.push({ x: m.x, y: q.y + H - 0.5, z: m.z });
      }

      if (z === 'hoehe' && Math.abs(s - oben.s) < 1) {
        // Berggasthof gegenüber der Kapelle: Haus, Fässer, Kisten, zwei Laternen, ein Karren.
        for (const seite of [innenSeite, aussen]) {
          if (!stelle('taverne', s + 6, seite * (q.halb + 11), 8.6, 6.5, undefined, 0.4)) continue;
          stelle('faesser', s - 3, seite * (q.halb + 4.2), 1.9, 1.5);
          stelle('kisten', s + 1, seite * (q.halb + 3.8), 1.7, 1.4);
          stelle('karren', s + 16, seite * (q.halb + 4.5), 2, 1.8);
          for (const l of [-14, 22]) stelle('laterne', s + l, seite * (q.halb + 2.4), 4.2, 1);
          break;
        }
        // Gipfelkreuz auf einem Felskopf, weit sichtbar von beiden Seiten des Passes.
        for (const seite of [aussen, innenSeite]) {
          const o = ortAufWeg(strecke, s - 30, seite * (q.halb + 26));
          if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 16) || !frei(o.x, o.z, 6)) continue;
          merke(o.x, o.z, 6);
          const y = boden.hoehe(o.x, o.z);
          if (felsFuss) setze('felswand', { x: o.x, y: o.z, boden: y - 1, mass: 9, dreh: 40 });
          const fuss0 = y + 9 * 0.8;
          holz.push({ x: o.x, y: fuss0 + 4, z: o.z, sx: 0.7, sy: 8, sz: 0.7, dreh: d });
          holz.push({ x: o.x, y: fuss0 + 6, z: o.z, sx: 0.6, sy: 0.6, sz: 4.4, dreh: d });
          break;
        }
      }

      if (z === 'alm') {
        // Almzaun an der Innenseite: Pfosten alle 3, zwei Latten; dahinter Heu, ab und zu ein Karren.
        const o = ortAufWeg(strecke, s, innenSeite * (q.halb + 4.2));
        if (freiVonStrecke(strecke, o.x, o.z, q.halb + 3)) {
          const y = boden.hoehe(o.x, o.z);
          if (i % 3 === 0) holz.push({ x: o.x, y: y + 0.7, z: o.z, sx: 0.32, sy: 1.5, sz: 0.32, dreh: d });
          for (const h of [0.65, 1.15]) holz.push({ x: o.x, y: y + h, z: o.z, sx: 2.15, sy: 0.14, sz: 0.12, dreh: d });
        }
        if (i % 5 === 0) stelle('heu', s + r() * 2, innenSeite * (q.halb + 8 + r() * 12), 1.3 + r() * 0.4, 1.3, r() * 360);
        if (i % 37 === 11) stelle('karren', s, innenSeite * (q.halb + 9), 2, 1.8);
      }

      if (z === 'ort') {
        // Ortseingang: Höfe im Wechsel links und rechts, Laternen an beiden Rändern — das Dorf kündigt sich an.
        if (i % 11 === 0) {
          const seite = Math.floor(s / 22) % 2 === 0 ? 1 : -1;
          const m = fuss.haus_klein ? 7 + r() * 1.4 : 0;
          if (m) stelle('haus_klein', s, seite * (q.halb + 3.2 + (fuss.haus_klein!.tiefe * m) / 2), m, (fuss.haus_klein!.breite * m) / 2.2, undefined, 0.4);
        }
        if (i % 8 === 4) for (const seite of [-1, 1]) stelle('laterne', s, seite * (q.halb + 1.8), 4.2, 0.9);
      }
    }
  }

  /* Stollen: gerade Stollenstücke hintereinander, je etwa 12 lang und der Kurve nach gedreht. Kürzer als das
   * Modell (gestaucht): In den Kurven klafften lange Stücke an den Stößen außen auf. */
  if (da('stollenstueck')) {
    const f = fuss.stollenstueck!;
    for (const t of stollen) {
      const laenge = t.bis - t.von + 3;
      const n = Math.max(1, Math.round(laenge / 12));
      const stueck = laenge / n;
      for (let i = 0; i < n; i += 1) {
        const s = t.von - 1.5 + (i + 0.5) * stueck;
        const q = abtastungBei(strecke, s);
        const versatz = -STUECK.mitte * STUECK_H * STUECK_BREIT;
        // Der Boden des Stücks ist flach, die Fahrbahn steigt im Stollen: unter den tiefsten Punkt des
        // Stücks, sonst stach seine Erdplatte als orange Flecken durch den Belag.
        let tief = q.y;
        for (let k = -0.6; k <= 0.6; k += 0.2) tief = Math.min(tief, abtastungBei(strecke, s + k * stueck).y);
        setze('stollenstueck', {
          x: q.x + q.tz * versatz,
          y: q.z - q.tx * versatz,
          boden: tief - 0.8,
          mass: STUECK_H,
          breit: STUECK_BREIT,
          // Leicht überlappend, damit sich die Stöße in Kurven nicht öffnen.
          lang: (stueck * 1.15) / (f.tiefe * STUECK_H),
          dreh: zu(q.tx, q.tz),
        });
      }
    }
  }
  /* Ohne Modell: Holzausbau alle 6 (zwei Stempel, eine Kappe), unter jeder zweiten Kappe eine Grubenlampe. */
  for (const t of da('stollenstueck') ? [] : stollen) {
    for (let s = t.von + 3, n = 0; s < t.bis - 1; s += 6, n += 1) {
      const q = abtastungBei(strecke, s);
      const d = laengsDreh(q);
      for (const seite of [-1, 1]) {
        const o = ortAufWeg(strecke, s, seite * (q.halb + 0.22));
        holz.push({ x: o.x, y: q.y + (STOLLEN_HOCH - 0.3) / 2, z: o.z, sx: 0.5, sy: STOLLEN_HOCH - 0.3, sz: 0.5, dreh: d });
      }
      holz.push({ x: q.x, y: q.y + STOLLEN_HOCH - 0.5, z: q.z, sx: 0.55, sy: 0.55, sz: 2 * (q.halb + 0.5), dreh: d });
      if (n % 2 === 1) lampen.push({ x: q.x, y: q.y + STOLLEN_HOCH - 1.05, z: q.z });
      // Ab und zu ein Kristall am Stollenfuß: Man fährt durch ein Bergwerk, nicht durch einen Straßentunnel.
      if (n % 3 === 2) {
        const seite = n % 2 === 0 ? 1 : -1;
        const o = ortAufWeg(strecke, s + 3, seite * (q.halb + 0.3));
        for (let k = 0; k < 3; k += 1) (k % 2 ? lila : blau).push({ x: o.x + (r() - 0.5) * 0.8, y: q.y + 0.2, z: o.z + (r() - 0.5) * 0.8, s: 0.5 + r() * 0.6, dreh: r() * 6.3, kipp: (r() - 0.5) * 0.9 });
      }
    }
  }

  /* Kaverne: Die Stollenstummel ragen in die Halle; darunter ein Felssockel bis zum Boden, sonst schwebten sie. */
  for (let s = 0; s < L; s += 2) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'tunnel' || Math.hypot(q.x - KAVERNE.x, q.z - KAVERNE.z) > KUPPEL_R + 1) continue;
    const hoch = q.y - 0.1 - (HOEHLE_BODEN - 0.5);
    if (hoch > 0.4) fels.push({ x: q.x, y: HOEHLE_BODEN - 0.5 + hoch / 2, z: q.z, sx: 2.3, sy: hoch, sz: 2 * (q.halb + 1), dreh: laengsDreh(q) });
  }

  /* Steilkurve: Laternenpfosten außen auf der Mauer, alle 11 — die Halle soll man lesen, nicht nur ahnen. */
  for (let s = 0, n = 0; s < L; s += 11, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'mauer') continue;
    const innenSeite = Math.hypot(ortAufWeg(strecke, s, 3).x - KAVERNE.x, ortAufWeg(strecke, s, 3).z - KAVERNE.z) < Math.hypot(q.x - KAVERNE.x, q.z - KAVERNE.z) ? 1 : -1;
    const o = ortAufWeg(strecke, s, -innenSeite * (q.halb + 0.4));
    holz.push({ x: o.x, y: q.y + 1.6, z: o.z, sx: 0.3, sy: 3.2, sz: 0.3, dreh: laengsDreh(q) });
    lampen.push({ x: o.x, y: q.y + 3.4, z: o.z });
  }

  /* Felsen auf dem Grat über den Mundlöchern (Robin, 08.12.2026: „immer noch Wand-Problem“): Von der Brücke aus
   * sah man über dem Stolleneingang den nackten Grat des Höhenfelds als blasse Dreiecksfläche. Der Kranz aus dem
   * Fels-Bausatz sucht nur seitlich der Strecke und ließ genau diese Stelle aus. Direkt hinter dem Eingang eine
   * Felswand mit der Front nach außen, dahinter Kuppen. Sie stehen auf dem Grat (Fahrbahn + STOLLEN_HOCH + 1),
   * also über der Röhre und nie in ihr. */
  if (da('felswand_hoch') && da('felskuppe')) {
    for (const t of stollen) {
      for (const ende of [t.von, t.bis]) {
        const rein = ende === t.von ? 1 : -1;
        // Über die ganze Länge: Der Grat läuft bis zum anderen Mundloch, und hinter drei Kuppen sah man ihn weiter.
        for (let k = 0; 6 + k * 13 < (t.bis - t.von) / 2; k += 1) {
          const s = ende + rein * (6 + k * 13);
          const q = abtastungBei(strecke, s);
          const o = ortAufWeg(strecke, s, (r() - 0.5) * 3);
          const wand = k === 0;
          setze(wand ? 'felswand_hoch' : 'felskuppe', {
            x: o.x,
            y: o.z,
            boden: q.y + STOLLEN_HOCH + 1,
            mass: wand ? 15 + r() * 4 : 13 + r() * 5,
            dreh: wand ? zu(-q.tx * rein, -q.tz * rein) + (r() - 0.5) * 12 : r() * 360,
          });
          merke(o.x, o.z, 8);
        }
      }
    }
  }

  /* Mundlöcher: Felsfront mit Öffnung, davor ein Türstock aus Balken mit zwei Lampen. */
  // Boden unter einem Punkt: in der Kaverne ihr Boden (das Höhenfeld trägt dort das Felsdach), sonst das Höhenfeld.
  const grundBei = (x: number, z: number): number => (Math.hypot(x - KAVERNE.x, z - KAVERNE.z) < KUPPEL_R * 1.06 ? HOEHLE_BODEN : boden.hoehe(x, z));
  for (const t of stollen) {
    for (const ende of [t.von, t.bis]) {
      const q = abtastungBei(strecke, ende);
      const raus = ende === t.von ? -1 : 1;
      const d = laengsDreh(q);
      const weit = q.halb + 0.9;
      const vor = (quer: number, laengs: number) => {
        const o = ortAufWeg(strecke, ende, quer);
        return { x: o.x + q.tx * laengs * raus, z: o.z + q.tz * laengs * raus };
      };
      if (da('stolleneingang')) {
        // Ein Stolleneingang mit Türstock, Schild und Laternen statt Felskästen und Balken; er schaut
        // aus dem Berg heraus (Front nach außen).
        const mass = (2 * q.halb + 2.2) / (EINGANG.innen * EINGANG.breit);
        const o = vor(0, -0.5);
        // Sein Erdboden steigt nach hinten bis 0,047 der Höhe an: so tief, dass er nirgends durch den Belag sticht.
        setze('stolleneingang', { x: o.x, y: o.z, boden: Math.min(q.y, abtastungBei(strecke, ende + raus * 10).y) - 0.05 * mass - 0.15, mass, breit: EINGANG.breit, dreh: zu(q.tx * raus, q.tz * raus) });
        merke(o.x, o.z, q.halb + 8);
        continue;
      }
      for (const seite of [-1, 1]) {
        const o = vor(seite * (weit + 4.2), 1.0);
        // Bis auf den Grund: Liegt die Fahrbahn am Mundloch höher als der Boden daneben (in der Kaverne
        // auf dem Damm der Steilkurve), schwebte der Block sonst mit einer Lücke darunter.
        const fuss = Math.min(q.y - 2.5, grundBei(o.x, o.z) - 1);
        fels.push({ x: o.x, y: (fuss + q.y + 11.5) / 2, z: o.z, sx: 4.5, sy: q.y + 11.5 - fuss, sz: 9.6, dreh: d });
        const p = vor(seite * (q.halb + 0.55), 1.2);
        holz.push({ x: p.x, y: q.y + (STOLLEN_HOCH + 0.6) / 2, z: p.z, sx: 0.85, sy: STOLLEN_HOCH + 0.6, sz: 0.85, dreh: d });
        const lp = vor(seite * (q.halb + 0.55), 1.75);
        lampen.push({ x: lp.x, y: q.y + 3.2, z: lp.z });
      }
      const oben = vor(0, 1.0);
      fels.push({ x: oben.x, y: q.y + STOLLEN_HOCH + 0.3 + 3.5, z: oben.z, sx: 4.5, sy: 7, sz: 2 * weit + 1, dreh: d });
      // Mündet der Stollen mitten in der Kaverne, stand die Felsfront frei im Raum — eine Steinwand,
      // die neben der Fahrbahn schwebt (Robin, 07.12.2026). Dann füllt Fels den Stollen bis an die
      // Kuppelwand (Rauheit ±5 % plus Luft), bis unter die Decke: Der Stollen kommt aus dem Fels.
      if (Math.hypot(q.x - KAVERNE.x, q.z - KAVERNE.z) < KUPPEL_R * 1.06) {
        const hinein = -raus;
        for (let tief = 2.5; tief < 60; tief += 2.5) {
          const sq = abtastungBei(strecke, ende + hinein * tief);
          const r = Math.hypot(sq.x - KAVERNE.x, sq.z - KAVERNE.z);
          if (r > KUPPEL_R * 1.06 + 2) break;
          const sd = laengsDreh(sq);
          const decke = Math.max(sq.y + 14, kuppelHoehe(Math.min(r, KUPPEL_R * 0.98)) + 2);
          for (const seite of [-1, 1]) {
            const o = ortAufWeg(strecke, ende + hinein * tief, seite * (sq.halb + 0.9 + 4.2));
            const fuss = Math.min(sq.y - 2.5, grundBei(o.x, o.z) - 1);
            fels.push({ x: o.x, y: (fuss + decke) / 2, z: o.z, sx: 3.2, sy: decke - fuss, sz: 9.6, dreh: sd });
          }
          const unten = sq.y + STOLLEN_HOCH + 0.3;
          fels.push({ x: sq.x, y: (unten + decke) / 2, z: sq.z, sx: 3.2, sy: decke - unten, sz: 2 * (sq.halb + 0.9) + 1, dreh: sd });
        }
      }
      const kappe = vor(0, 1.2);
      holz.push({ x: kappe.x, y: q.y + STOLLEN_HOCH + 0.75, z: kappe.z, sx: 1.0, sy: 0.9, sz: 2 * (q.halb + 1.3), dreh: d });
      merke(kappe.x, kappe.z, q.halb + 6);
    }
  }

  /* Lorenbahn: Gleis neben Serpentine und Abfahrt (außen, gleich hinter dem befahrbaren Streifen), hin und wieder eine Lore. */
  {
    const GLEIS = 6.2;
    let vorher: { x: number; y: number; z: number } | null = null;
    let lore = 0;
    for (let s = 0; s < L; s += 1.4) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'weg' || imStollen(s)) {
        vorher = null;
        continue;
      }
      // Außen: auf der Seite, die nicht in der Schleife liegt — dort ist Platz, innen stehen die Tannen.
      const probe = ortAufWeg(strecke, s, q.halb + 12);
      const seite = innen(probe.x, probe.z) ? -1 : 1;
      const o = ortAufWeg(strecke, s, seite * (q.halb + GLEIS));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + GLEIS - 1.5) || imKrater(o.x, o.z, 4)) {
        vorher = null;
        continue;
      }
      const y = boden.hoehe(o.x, o.z);
      const d = laengsDreh(q);
      holz.push({ x: o.x, y: y + 0.09, z: o.z, sx: 0.32, sy: 0.18, sz: 2.3, dreh: d });
      if (vorher) {
        const dx = o.x - vorher.x;
        const dz = o.z - vorher.z;
        const lang = Math.hypot(dx, dz);
        // Nach einem Seitenwechsel springt das Gleis über die Fahrbahn: dann kein Schienenstück dazwischen.
        if (lang < 3) {
          const dd = -Math.atan2(dz, dx);
          for (const sp of [-0.72, 0.72]) {
            eisen.push({ x: (o.x + vorher.x) / 2 - (dz / lang) * sp, y: (y + vorher.y) / 2 + 0.26, z: (o.z + vorher.z) / 2 + (dx / lang) * sp, sx: lang + 0.05, sy: 0.14, sz: 0.12, dreh: dd });
          }
        }
      }
      vorher = { x: o.x, y, z: o.z };
      lore += 1;
      if (lore % 46 === 23) {
        // Lore: Kasten, Erzhaufen, vier Räder.
        holz.push({ x: o.x, y: y + 0.95, z: o.z, sx: 2.1, sy: 1.0, sz: 1.4, dreh: d });
        erz.push({ x: o.x, y: y + 1.55, z: o.z, sx: 1.7, sy: 0.5, sz: 1.1, dreh: d + 0.3 });
        for (const a of [-0.7, 0.7]) {
          for (const b of [-0.72, 0.72]) {
            eisen.push({ x: o.x + q.tx * a - q.tz * b * seite, y: y + 0.42, z: o.z + q.tz * a + q.tx * b * seite, sx: 0.5, sy: 0.5, sz: 0.16, dreh: d });
          }
        }
      }
    }
  }

  /* Tannen: zwei, drei Reihen an Serpentine und Abfahrt, außerhalb der Gleise; am Dorf lockerer. */
  for (let s = 0, n = 0; s < L; s += 5, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'weg' && q.art !== 'stadt' && q.art !== 'platz') continue;
    if (imStollen(s)) continue;
    const reihen = q.art === 'weg' ? 3 : 1;
    for (const seite of [-1, 1]) {
      for (let reihe = 0; reihe < reihen; reihe += 1) {
        if (reihe === 2 && r() < 0.5) continue;
        const ab = q.art === 'weg' ? 9 : q.art === 'stadt' ? 26 : 22;
        const o = ortAufWeg(strecke, s + r() * 3, seite * (q.halb + ab + reihe * 5 + r() * 3));
        if (!freiVonStrecke(strecke, o.x, o.z, q.halb + ab - 1) || !frei(o.x, o.z, 2) || imKrater(o.x, o.z, 6)) continue;
        const y = boden.hoehe(o.x, o.z);
        if (y > 34 || y < -2 || boden.steil(o.x, o.z) > 1.1) continue;
        // Am Pass über der Waldgrenze: nur noch vereinzelte Tannen, dazwischen Fels.
        const kahl = boden.lage(o.x, o.z);
        if (kahl > 0 && r() < kahl * 0.8) {
          if (r() < 0.3 && da('felswand') && frei(o.x, o.z, 3)) {
            merke(o.x, o.z, 3);
            const m = 3 + r() * 5;
            setze('felswand', { x: o.x, y: o.z, boden: Math.min(y - 0.5, amHang(o.x, o.z, felsRad(m), 0.5)), mass: m, dreh: r() * 360 });
          }
          continue;
        }
        merke(o.x, o.z, 2);
        if ((n + reihe) % 7 === 3 && da('felswand')) {
          const m = 3 + r() * 4;
          setze('felswand', { x: o.x, y: o.z, boden: Math.min(y - 0.3, amHang(o.x, o.z, felsRad(m), 0.3)), mass: m, dreh: r() * 360 });
        }
        // Die hinteren Reihen als leichte Tanne (1000 statt 2500 Dreiecke): Man sieht sie nur durch die vorderste.
        // Seit der Passstraße auch die zweite — mit 900 Einheiten mehr Waldweg kam der Start sonst auf 5,7 Mio. Dreiecke.
        else setze(reihe >= 1 ? 'tanne_fern' : 'tanne', { x: o.x, y: o.z, boden: y - 0.15, mass: 7.5 + r() * 4 + (reihe === 2 ? 1.5 : 0), dreh: r() * 360 });
      }
    }
  }

  /* Bergwald: leichte Tannen verstreut an den Hängen bis zur Baumgrenze, dichter in Mulden (Rauschen). */
  {
    const p = strecke.proben;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const q of p) {
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      z0 = Math.min(z0, q.z);
      z1 = Math.max(z1, q.z);
    }
    const zahl = Math.round(1400 * QUALITAET.dichte);
    for (let k = 0; k < zahl; k += 1) {
      const x = x0 - 120 + r() * (x1 - x0 + 240);
      const z = z0 - 120 + r() * (z1 - z0 + 240);
      if (fbm(x / 60 + 9, z / 60) < 0.42) continue;
      const y = boden.hoehe(x, z);
      if (y < 1.5 || y > 36 - fbm(x / 20, z / 20) * 8 - boden.lage(x, z) * 16 || boden.steil(x, z) > 0.95 || imKrater(x, z, 8)) continue;
      if (!freiVonStrecke(strecke, x, z, 30) || !frei(x, z, 2.5)) continue;
      merke(x, z, 2.5);
      setze('tanne_fern', { x, y: z, boden: y - 0.2, mass: 9 + r() * 6, dreh: r() * 360 });
    }
  }

  /* Almen am Pass: eine Hütte mit Heu und Fässern etwa alle 110 Einheiten, abwechselnd links und rechts.
   * Der Pass war über weite Strecken nur Wiese mit ein paar Steinen (Robin, 07.12.: kein leeres Grün). */
  for (let s = 0, n = 0; s < L; s += 4) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'weg' || q.y < 9 || imStollen(s) || s < n) continue;
    const seite = Math.floor(s / 110) % 2 === 0 ? 1 : -1;
    let gesetzt = false;
    for (const ab of [12, 16, 21]) {
      const o = ortAufWeg(strecke, s, seite * (q.halb + ab));
      const y = boden.hoehe(o.x, o.z);
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + ab - 4) || !frei(o.x, o.z, 6) || boden.steil(o.x, o.z) > 0.5 || imKrater(o.x, o.z, 6) || Math.abs(y - q.y) > 6) continue;
      merke(o.x, o.z, 6);
      setze('haus_klein', { x: o.x, y: o.z, boden: y - 0.4, mass: 6.5 + r() * 1.2, dreh: zurStrasse(o, seite) });
      // Davor, zur Straße hin: Heuballen und ein Fässerstapel.
      for (const [m, laengs, mass] of [
        ['heu', -5, 1.6],
        ['faesser', 5, 1.9],
      ] as const) {
        const b = ortAufWeg(strecke, s + laengs, seite * (q.halb + ab - 5));
        if (!freiVonStrecke(strecke, b.x, b.z, q.halb + 3) || !frei(b.x, b.z, 1.5)) continue;
        merke(b.x, b.z, 1.5);
        setze(m, { x: b.x, y: b.z, boden: amHang(b.x, b.z, mass * 0.6, 0.1), mass, dreh: r() * 360 });
      }
      gesetzt = true;
      break;
    }
    n = gesetzt ? s + 110 : s + 12;
  }

  /* Felsen an den Hängen der Abfahrt und am Schluchtrand — am Pass dichter, damit die Hänge nicht leer sind. */
  for (let s = 0; s < L; s += 7) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'weg' && q.art !== 'bruecke') continue;
    for (const seite of [-1, 1]) {
      if (r() < 0.35) continue;
      const o = ortAufWeg(strecke, s + r() * 4, seite * (q.halb + 7 + r() * 16));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 6) || !frei(o.x, o.z, 3) || imKrater(o.x, o.z, 4)) continue;
      merke(o.x, o.z, 3);
      const m = 4 + r() * 6;
      // Am Weg die warme Felsgruppe aus dem Bausatz statt des grauen Bucht-Felsens: Er passte nicht zu den Wänden
      // dahinter. Am Schluchtrand der Brücke bleibt der graue, dort ist Fels ohne Moos richtig.
      if (q.art === 'weg' && da('felsgruppe')) {
        const mg = m * 0.6;
        setze('felsgruppe', { x: o.x, y: o.z, boden: amHang(o.x, o.z, fuss.felsgruppe!.breite * mg * 0.45, 0.3), mass: mg, dreh: r() * 360 });
      } else setze('felswand', { x: o.x, y: o.z, boden: amHang(o.x, o.z, felsRad(m), 0.6), mass: m, dreh: r() * 360 });
    }
  }

  /* Kaverne: Felsenkranz um die Grube, Kristallgruppen an der Wand, Felsbrocken auf dem Boden. */
  for (let k = 0; k < 14; k += 1) {
    const w = (k / 14) * Math.PI * 2 + r() * 0.2;
    const rr = GRUBE_R + 0.5 + r() * 1.5;
    setze('felswand', { x: KAVERNE.x + Math.cos(w) * rr, y: KAVERNE.z + Math.sin(w) * rr, boden: HOEHLE_BODEN - 0.8, mass: 2.4 + r() * 2.2, dreh: r() * 360 });
  }
  for (let k = 0; k < 46; k += 1) {
    const w = r() * Math.PI * 2;
    const rr = KUPPEL_R - 2.5 - r() * 3;
    const x = KAVERNE.x + Math.cos(w) * rr;
    const z = KAVERNE.z + Math.sin(w) * rr;
    if (!freiVonStrecke(strecke, x, z, abtastungBei(strecke, 0).halb + 1.5)) continue;
    const y = HOEHLE_BODEN;
    const ziel = k % 3 === 0 ? lila : blau;
    for (let m = 0; m < 5; m += 1) ziel.push({ x: x + (r() - 0.5) * 2.4, y: y + 0.3, z: z + (r() - 0.5) * 2.4, s: 0.9 + r() * 1.9, dreh: r() * 6.3, kipp: (r() - 0.5) * 1.1 });
  }
  // Auch auf der Innenseite der Steilkurve, zwischen Fahrbahn und Grube: Dort schaut man beim Fahren hin.
  for (let k = 0; k < 18; k += 1) {
    const w = r() * Math.PI * 2;
    const rr = GRUBE_R + 4 + r() * 10;
    const x = KAVERNE.x + Math.cos(w) * rr;
    const z = KAVERNE.z + Math.sin(w) * rr;
    if (!freiVonStrecke(strecke, x, z, 9.5)) continue;
    const ziel = k % 2 === 0 ? lila : blau;
    for (let m = 0; m < 4; m += 1) ziel.push({ x: x + (r() - 0.5) * 2, y: HOEHLE_BODEN + 0.3, z: z + (r() - 0.5) * 2, s: 0.8 + r() * 1.5, dreh: r() * 6.3, kipp: (r() - 0.5) * 1.1 });
  }
  // Robin (07.12.): Die Halle war leerer Fels mit Kristallen — ein Bergwerk hat ein Lager. Rund um die
  // Grube und an der Wand stehen deshalb Förderkarren, Kistenstapel und Fässer in kleinen
  // Gruppen; nie auf der Fahrbahn (freiVonStrecke), nie ineinander (frei/merke).
  for (let k = 0, n = 0; k < 60 && n < 26; k += 1) {
    const w = r() * Math.PI * 2;
    const rr = r() < 0.5 ? GRUBE_R + 3 + r() * 6 : KUPPEL_R - 6 - r() * 5;
    const x = KAVERNE.x + Math.cos(w) * rr;
    const z = KAVERNE.z + Math.sin(w) * rr;
    if (!freiVonStrecke(strecke, x, z, abtastungBei(strecke, 0).halb + 4) || !frei(x, z, 5)) continue;
    merke(x, z, 5);
    n += 1;
    const blick = (Math.atan2(KAVERNE.x - x, KAVERNE.z - z) * 180) / Math.PI;
    const gruppe: readonly (readonly [Modell, number, number, number])[] = (
      [
        [['karren', 2.2, 0, 0], ['kisten', 1.7, 2.2, 0.6], ['fass', 1.4, -1.8, 0.8]],
        [['kisten', 2.0, 0, 0], ['kisten', 1.5, 1.8, -0.5], ['faesser', 1.9, -1.9, 0.4]],
        [['faesser', 2.1, 0, 0], ['fass', 1.4, 1.6, 0.9], ['karren', 2.0, -2.4, -0.3]],
      ] as const
    )[n % 3]!;
    for (const [modell, mass, quer, laengs] of gruppe) {
      const c = Math.cos((blick * Math.PI) / 180);
      const sn = Math.sin((blick * Math.PI) / 180);
      // Groß genug, dass man sie von der Steilkurve aus (5–7 über dem Boden) noch als Lager liest.
      const g = 1.6;
      setze(modell, { x: x + (c * quer + sn * laengs) * g, y: z + (-sn * quer + c * laengs) * g, boden: HOEHLE_BODEN - 0.05, mass: mass * g, dreh: blick + (r() - 0.5) * 40 });
    }
  }
  // Ausbau an der Hallenwand: Stempel mit umlaufendem Kappholz und Laternen. Von der Steilkurve sieht man
  // vor allem die Außenwand — leerer Fels ließ die Halle verschwommen und kahl wirken. Wo ein Stollen
  // mündet, bleibt die Wand frei (sonst stünde ein Stempel im Mundloch).
  {
    const RIB_R = KUPPEL_R * 0.925;
    const tunnelNah = (x: number, z: number) =>
      strecke.proben.some((q) => q.art === 'tunnel' && Math.hypot(q.x - x, q.z - z) < q.halb + 5);
    const N = 40;
    let vorher: { x: number; z: number; h: number } | null = null;
    for (let i = 0; i <= N; i += 1) {
      const w = (i / N) * Math.PI * 2;
      const x = KAVERNE.x + Math.cos(w) * RIB_R;
      const z = KAVERNE.z + Math.sin(w) * RIB_R;
      // Nur gegen die Fahrbahn an genau dieser Stelle prüfen: Die Steilkurve ist 16 breit und liegt 9 vor der
      // Wand — mit der Breite vom Start (`abtastungBei(…, 0)`) fiel die ganze Außenwand weg.
      const aufFahrbahn = strecke.proben.some((q) => Math.hypot(q.x - x, q.z - z) < q.halb + 0.5);
      if (tunnelNah(x, z) || aufFahrbahn) {
        vorher = null;
        continue;
      }
      const h = Math.min(14, kuppelHoehe(RIB_R + 1.5) - HOEHLE_BODEN - 1);
      if (i < N) holz.push({ x, y: HOEHLE_BODEN + h / 2, z, sx: 0.8, sy: h, sz: 0.8, dreh: -w });
      if (vorher) {
        const dx = x - vorher.x;
        const dz = z - vorher.z;
        holz.push({ x: (x + vorher.x) / 2, y: HOEHLE_BODEN + h - 0.35, z: (z + vorher.z) / 2, sx: Math.hypot(dx, dz) + 0.8, sy: 0.7, sz: 0.9, dreh: -Math.atan2(dz, dx) });
      }
      if (i % 2 === 0 && i < N) lampen.push({ x: KAVERNE.x + Math.cos(w) * (RIB_R - 0.7), y: HOEHLE_BODEN + h - 1.6, z: KAVERNE.z + Math.sin(w) * (RIB_R - 0.7) });
      vorher = { x, z, h };
    }
  }

  /* Fels-Bausatz an allen Wegen und Brücken (siehe FELSBAU). Wände stehen am Hangfuß mit der Front zur Fahrbahn: Dort
   * war der Übergang vom ebenen Rand zum 40°-Hang die gestreckte graue Fläche. Nadeln und Kuppen weiter oben geben
   * dem Hang eine Silhouette, Felsgruppen und Buschrand füllen die Kante — im Mottobild ist kein Meter leer. */
  const imFels = (s: number) => {
    const a = abtastungBei(strecke, s).art;
    return (a === 'weg' || a === 'bruecke') && !imStollen(s);
  };
  // Der Kranz steht weit draußen: auch über den Stollen (dort ist der Berg), nur nicht im Dorf und nicht in der Kaverne.
  const imKranz = (s: number) => {
    const q = abtastungBei(strecke, s);
    return q.art !== 'stadt' && q.art !== 'platz' && q.art !== 'mauer' && Math.hypot(q.x - KAVERNE.x, q.z - KAVERNE.z) > KUPPEL_R + 40;
  };
  if (da('felswand_breit') || da('felswand_hoch')) {
    for (const seite of [-1, 1]) {
      for (let s = 0; s < L; ) {
        const q = abtastungBei(strecke, s);
        if (!imFels(s)) {
          s += 4;
          continue;
        }
        // Wo der Hang neben der Fahrbahn 2,5 über ihr liegt, beginnt die Wand; wie hoch er 24 weiter ist, sagt, wie hoch sie wird.
        let quer = -1;
        for (let d = q.halb + 4; d < q.halb + 50; d += 1.5) {
          const o = ortAufWeg(strecke, s, seite * d);
          if (boden.hoehe(o.x, o.z) - q.y > 2.5) {
            quer = d;
            break;
          }
        }
        if (quer < 0) {
          s += 6;
          continue;
        }
        const hinten = ortAufWeg(strecke, s, seite * (quer + 24));
        const anstieg = boden.hoehe(hinten.x, hinten.z) - q.y;
        const wahl: Modell = anstieg > 16 && da('felswand_hoch') && r() < 0.55 ? 'felswand_hoch' : da('felswand_breit') ? 'felswand_breit' : 'felswand_hoch';
        const f = fuss[wahl]!;
        const mass = wahl === 'felswand_hoch' ? Math.min(26, 12 + anstieg * 0.4 + r() * 4) : Math.min(14, 7 + anstieg * 0.2 + r() * 3);
        const breite = f.breite * mass;
        // Halb in den Hang geschoben: Die Rückseite verschwindet im Gelände, die Front steht frei vor der Fahrbahn.
        const mitte = s + breite * 0.4;
        const qm = abtastungBei(strecke, mitte);
        const o = ortAufWeg(strecke, mitte, seite * (quer + f.tiefe * mass * 0.15));
        if (freiVonStrecke(strecke, o.x, o.z, quer - 1) && !imKrater(o.x, o.z, 4)) {
          setze(wahl, { x: o.x, y: o.z, boden: Math.min(qm.y - 0.3, amHang(o.x, o.z, breite * 0.45, 0.8)), mass, dreh: zurStrasse(qm, seite) + (r() - 0.5) * 16 });
          merke(o.x, o.z, breite * 0.45);
        }
        s += breite * 0.8;
      }
    }
  }
  // Kranz vor dem Massiv (Steilheit über 0,6; der Hangbegrenzer lässt höchstens 0,85 zu): Weiter draußen steigt das Höhenfeld zur 40°-Wand an, die man von der Brücke aus als blasse
  // Zackenfläche sah. Große Felswände an ihrem Fuß, mit der Front zur Strecke, machen daraus eine Felskulisse.
  if (da('felswand_hoch') && da('felswand_breit')) {
    for (const seite of [-1, 1]) {
      for (let s = 0, n = 0; s < L; n += 1) {
        const q = abtastungBei(strecke, s);
        if (!imKranz(s)) {
          s += 6;
          continue;
        }
        let fuss2: { x: number; z: number; d: number } | null = null;
        for (let d = q.halb + 36; d < q.halb + 190; d += 3) {
          const o = ortAufWeg(strecke, s, seite * d);
          if (boden.hoehe(o.x, o.z) - q.y > 12 && boden.steil(o.x, o.z) > 0.6) {
            fuss2 = { x: o.x, z: o.z, d };
            break;
          }
        }
        const hoch = n % 3 !== 1;
        const m: Modell = hoch ? 'felswand_hoch' : 'felswand_breit';
        const f = fuss[m]!;
        const mass = hoch ? 30 + r() * 16 : 20 + r() * 8;
        const breite = f.breite * mass;
        if (fuss2 && freiVonStrecke(strecke, fuss2.x, fuss2.z, 28) && !imKrater(fuss2.x, fuss2.z, 6)) {
          setze(m, { x: fuss2.x, y: fuss2.z, boden: amHang(fuss2.x, fuss2.z, breite * 0.4, 3), mass, dreh: zurStrasse(q, seite) + (r() - 0.5) * 30 });
          merke(fuss2.x, fuss2.z, breite * 0.4);
          // Zweite Reihe weiter oben: Das Massiv steigt bis 60 über die Fahrbahn, eine Reihe deckte nur seinen Fuß.
          const oben = ortAufWeg(strecke, s + breite * 0.25, seite * (fuss2.d + 34 + r() * 10));
          if (boden.hoehe(oben.x, oben.z) - q.y > 24 && freiVonStrecke(strecke, oben.x, oben.z, 50)) {
            setze('felswand_hoch', { x: oben.x, y: oben.z, boden: amHang(oben.x, oben.z, 14, 4), mass: 34 + r() * 14, dreh: zurStrasse(q, seite) + (r() - 0.5) * 40 });
          }
        }
        s += Math.max(10, breite * 0.45);
      }
    }
  }
  for (let s = 0, n = 0; s < L; s += 9, n += 1) {
    const q = abtastungBei(strecke, s);
    if (!imFels(s)) continue;
    const seite = n % 2 === 0 ? 1 : -1;
    // Oben am Hang: Nadeln (schmal, hoch) und Kuppen mit Tannen, abwechselnd und nicht zu regelmäßig.
    if (n % 3 !== 1) {
      const kuppe = (n % 4 === 0 && da('felskuppe')) || !da('felsnadel');
      const m: Modell = kuppe ? 'felskuppe' : 'felsnadel';
      const f = fuss[m];
      if (f) {
        const mass = kuppe ? 12 + r() * 10 : 18 + r() * 14;
        const o = ortAufWeg(strecke, s + r() * 6, seite * (q.halb + 34 + r() * 40));
        const rad = Math.max(f.breite, f.tiefe) * mass * 0.45;
        if (freiVonStrecke(strecke, o.x, o.z, 18 + rad * 0.5) && !imKrater(o.x, o.z, 8) && frei(o.x, o.z, rad * 0.7)) {
          setze(m, { x: o.x, y: o.z, boden: amHang(o.x, o.z, rad, 1), mass, dreh: r() * 360 });
          merke(o.x, o.z, rad * 0.7);
        }
      }
    }
    // An der Kante: Buschrand längs, dazwischen Felsgruppen — nicht auf der Brücke (darunter liegt die Schlucht).
    if (q.art === 'bruecke') continue;
    for (const kante of [-1, 1]) {
      const busch = (n + (kante > 0 ? 1 : 0)) % 3 !== 0 && da('buschrand');
      const m: Modell = busch ? 'buschrand' : 'felsgruppe';
      const f = fuss[m];
      if (!f) continue;
      const mass = busch ? 1.8 + r() * 0.8 : 3 + r() * 2.5;
      const o = ortAufWeg(strecke, s + r() * 4, kante * (q.halb + 1.6 + f.tiefe * mass * 0.5 + r() * 1.5));
      const y = boden.hoehe(o.x, o.z);
      if (Math.abs(y - q.y) > 2 || !freiVonStrecke(strecke, o.x, o.z, q.halb + 0.8) || !frei(o.x, o.z, 1)) continue;
      setze(m, { x: o.x, y: o.z, boden: amHang(o.x, o.z, f.breite * mass * 0.45, 0.15), mass, dreh: zurStrasse(q, kante) + (r() - 0.5) * 30 });
    }
  }

  /* Gemalte Aufsteller an den Hängen: ab 36 Einheiten neben der Fahrbahn bis weit hinaus, am kahlen Pass am
   * dichtesten. Robin (07.12.): Die Hänge am Pass waren leere, einfarbige Flächen mit vereinzelten Felsbüschen —
   * gemalte Felsnadeln und Tannengruppen füllen sie, ohne tausende Dreiecke. Die Teile 0, 2, 4 sind Fels (auch
   * über der Waldgrenze), 1 und 3 Tannen (nur darunter), 5 ein Karren zwischen Felsen (nur in Wegnähe). */
  const aufsteller: Aufstellung[] = [];
  for (let s = 0; s < L; s += 6) {
    const q = abtastungBei(strecke, s);
    // Echte Felsen stehen jetzt an allen Wegen: Gemalte Flächen davor wirkten dort wie Pappe. Weit draußen
    // (ab 92) füllen die Aufsteller weiter die Hänge, wo der Bausatz nicht hinreicht.
    if (q.art !== 'weg' || imStollen(s)) continue;
    const pass = q.y > 9;
    for (const seite of [-1, 1]) {
      for (const [ab, chance] of [
        [36, pass ? 0.7 : 0.3],
        [52, pass ? 0.8 : 0.4],
        [70, pass ? 0.8 : 0.5],
        [92, 0.6],
        [120, 0.55],
        [150, 0.45],
      ] as const) {
        if (ab < 92 || r() > chance) continue;
        const o = ortAufWeg(strecke, s + r() * 5, seite * (q.halb + ab + r() * 14));
        // 24 von jeder Fahrbahn: In den Kehren liegt die Strecke auf beiden Seiten, mit 30 blieb der Hang dazwischen leer.
        if (!freiVonStrecke(strecke, o.x, o.z, 24) || imKrater(o.x, o.z, 10) || !frei(o.x, o.z, 3)) continue;
        const y = boden.hoehe(o.x, o.z);
        // Auch an steilen Hängen (die steilen sind die leersten); der Fuß sinkt dafür tiefer ein.
        if (y < -3 || boden.steil(o.x, o.z) > 2.2) continue;
        const kahl = boden.lage(o.x, o.z) > 0.3 || y > 34;
        const wahl = r();
        const teil = kahl ? [0, 2, 4][Math.floor(wahl * 3)]! : ab < 60 && wahl < 0.12 ? 5 : [0, 1, 2, 3, 1, 3, 4][Math.floor(wahl * 7)]!;
        // Tannengruppen so hoch wie die 3D-Tannen davor (~10–16), Felsen deutlich größer: Sie sind die Landmarken am Hang.
        // Weiter draußen etwas größer (sonst wirken die Hänge wie Modellbahn), aber nie breiter als 34: Ein 100 breiter
        // Felskopf stand 40 neben einer Kurve und sah aus wie eine dunkle Wand über der Straße.
        const roh = (teil === 1 || teil === 3 ? 12 + r() * 6 : teil === 5 ? 8 + r() * 2 : 12 + r() * 10) * (1 + Math.max(0, ab - 70) / 200);
        const hoehe = Math.min(roh, 34 / BERG_ATLAS[teil]!.seiten);
        merke(o.x, o.z, 4);
        // Fuß unter das Gelände: Am Hang steht das flache Bild sonst mit einer Ecke in der Luft.
        const fuss = fussAmHang((a, b) => boden.hoehe(a, b), o.x, o.z, (hoehe * BERG_ATLAS[teil]!.seiten) / 2) - 0.8;
        aufsteller.push({ x: o.x, z: o.z, y: Math.min(y - 1.2 - boden.steil(o.x, o.z) * 3, fuss), teil, hoehe, spiegel: r() < 0.5 });
      }
    }
  }

  return { plan, holz, eisen, erz, fels, lampen, blau, lila, turm, aufsteller };
}

/** Felsblöcke der Mundlöcher: Kästen mit der dunklen Vulkanerde als Fels, eine Schar. */
function Felsfront({ orte }: { orte: readonly Klotz[] }): React.JSX.Element | null {
  const kacheln = useKacheln(VULKAN, ['umland']);
  const ref = useRef<InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const achse = new Vector3(0, 1, 0);
    orte.forEach((o, i) => {
      q.setFromAxisAngle(achse, o.dreh);
      mat.compose(new Vector3(o.x, o.y, o.z), q, new Vector3(o.sx, o.sy, o.sz));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, orte.length]} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial map={kacheln.umland.bild ?? undefined} color="#a39a92" roughness={0.95} />
    </instancedMesh>
  );
}

/* --------------------------------------------------------------------------
 * Die Welt
 * ------------------------------------------------------------------------ */

export function Bergwelt({ strecke }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const kart = useModelle(WUENSCHE_KART, '/kart');
  const fels = useModelle(WUENSCHE_FELS, '/kart/bucht');
  const berg = useModelle(WUENSCHE_BERG, '/kart/berg');
  const fertig = kart.fertig && fels.fertig && berg.fertig;
  const modelle = useMemo((): Record<string, Object3D> => {
    const m: Record<string, Object3D> = { ...ohneHd(kart.modelle), ...fels.modelle, ...ohneHd(berg.modelle) };
    // Die Stollen sieht man von innen: beidseitig zeichnen, sonst wären Tripo-Flächen, die nach außen zeigen, Löcher.
    for (const name of BERG) {
      m[name]?.traverse((o) => {
        const mat = (o as Mesh).material;
        for (const s of Array.isArray(mat) ? mat : mat ? [mat] : []) s.side = DoubleSide;
      });
    }
    return m;
  }, [kart.modelle, fels.modelle, berg.modelle]);
  const boden = useMemo(() => bergbodenVon(strecke), [strecke]);
  const aufbau = useMemo(() => {
    if (!fertig) return null;
    const fuss: Partial<Record<Modell, Fuss>> = {};
    for (const m of [...KART, ...BERG, ...FELSBAU, 'felswand'] as Modell[]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss, boden);
  }, [fertig, modelle, strecke, boden]);
  return (
    <group>
      <Boden boden={boden} />
      <Bach />
      <Kuppel strecke={strecke} />
      <Hoehlenboden strecke={strecke} />
      <Glutgrube />
      <Hoehlenlicht strecke={strecke} />
      {aufbau && (
        <>
          <Pfosten orte={aufbau.holz} farbe="#7a5532" />
          <Pfosten orte={aufbau.eisen} farbe="#4a4a52" />
          <Pfosten orte={aufbau.erz} farbe="#c99a45" />
          <Felsfront orte={aufbau.fels} />
          <Lampen orte={aufbau.lampen} />
          <Kristalle orte={aufbau.blau} farbe="#5fe3ff" />
          <Kristalle orte={aufbau.lila} farbe="#c27bff" />
          {aufbau.turm && <Foerderturm {...aufbau.turm} />}
          <Aufsteller bild="/kart/berg/kulisse/aufsteller.webp" atlas={BERG_ATLAS} orte={aufbau.aufsteller} />
          {(Object.entries(aufbau.plan) as [Modell | Leicht, Scharteil[]][]).map(([name, teile]) => {
            const modell = modelle[name];
            if (!modell || teile.length === 0) return null;
            const fern = MIT_FERN.has(name) ? modelle[`${name}_fern`] : undefined;
            return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={IMMER.has(name) ? 2000 : QUALITAET.sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} />;
          })}
        </>
      )}
    </group>
  );
}

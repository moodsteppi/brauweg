/**
 * Die Welt von Sofies Bauernhof (Kartrennen, 08.12.2026, Bauplan docs/KART-SOFIE.md).
 *
 * Wie Bucht und Bergwerk ersetzt sie Deko, Weide, Festschmuck und Rand (`eigeneWelt`):
 * - **Höhenfeld** (`hofbodenVon`): Hofebene auf 8, im Südwesten das Bachtal (~1) mit Teich, Bach und
 *   Fußballplatz, rundum Hügel gegen den Horizont. An der Fahrbahn folgt es der Straße — aber nicht unter der
 *   Bergscheune: Dort liegen Heuboden (14) und Remise (8) übereinander, der Boden bleibt die Remise.
 * - **Bergscheune und Kuhstall** baut der Code selbst aus Kästen (Wände, Giebel mit Toröffnungen, Satteldach,
 *   Heubodendeck mit Luke, Stützen in der Remise, Heustapel als Bande oben, Fressgitter im Stall). Robin
 *   (08.12.2026) wollte keine verbuggten Durchfahrten wie beim ersten Totenkopf der Bucht: Tripo-Modelle sind
 *   geschlossene Hüllen, durch die man nicht fahren kann — sie kommen nur als Ausstattung dazu.
 * - **Silos** in der Mitte der Wendel, eine Natursteinmauer an der Rampe zur Remise hin.
 *
 * Modelle vorerst aus `/kart/modelle` (Burghof); die Hof-Modelle von Tripo folgen in `/kart/hof`.
 */

import { useEffect, useMemo, useState } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, type Object3D, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { type Scharteil, Stoff, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, imWasser, ortAufWeg } from '../strecke';
import { BERGSCHEUNE, FUSSBALLPLATZ, HOFEBENE, KUHSTALL, SILO } from '../strecken';
import { KURS, freiVonStrecke, zufall } from './gemeinsam';
import { band, wand } from './geometrie';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { Kachelschar, type Lebendig } from './Kachelschar';
import { QUALITAET } from './qualitaet';
import { type Fuss, Pfosten, fbm, glatt, miss, zu } from './welthelfer';

/* --------------------------------------------------------------------------
 * Maße der Gebäude
 * ------------------------------------------------------------------------ */

/** Traufe der Bergscheune über dem Heuboden, First darüber: innen hoch genug für den Gleitblick der Kamera. */
const SCHEUNE_TRAUFE = BERGSCHEUNE.boden + 7.5;
const SCHEUNE_FIRST = SCHEUNE_TRAUFE + 7;
/** Der Heuboden endet vor der Luke; dahinter fällt man in den Stall. */
const LUKE_X = BERGSCHEUNE.x1 - 3.2;
/** Stall: Traufe und First. Hoch genug, dass man aus der Luke nicht durchs Dach fliegt (Absprung bei 14). */
const STALL_TRAUFE = HOFEBENE + 10;
const STALL_FIRST = STALL_TRAUFE + 5.5;
/** Unterkante des Heubodendecks: Die Remise darunter muss für Kamera und Kart frei bleiben. */
const DECK_UNTEN = BERGSCHEUNE.boden - 0.6;
/** Dicke aller Wände (die Wandfläche liegt eine halbe Dicke neben der Achse); daran hängt auch der Wandschmuck. */
const WAND_DICKE = 0.5;

/* --------------------------------------------------------------------------
 * Höhenfeld
 * ------------------------------------------------------------------------ */

export interface Hofboden {
  hoehe(x: number, z: number): number;
  geo: BufferGeometry;
}

const LAGER = new WeakMap<Strecke, Hofboden>();

/** Liegt (x, z) im Grundriss von Bergscheune oder Stall (mit Rand)? */
function imGebaeude(x: number, z: number, rand = 0): boolean {
  const scheune = x > BERGSCHEUNE.x0 - rand && x < BERGSCHEUNE.x1 + rand && Math.abs(z - BERGSCHEUNE.z) < BERGSCHEUNE.breit / 2 + rand;
  const stall = x > KUHSTALL.x0 - rand && x < KUHSTALL.x1 + rand && Math.abs(z - KUHSTALL.z) < KUHSTALL.breit / 2 + rand;
  return scheune || stall;
}

/** Liegt (x, z) auf dem Fußballplatz (mit Rand)? */
/**
 * Reitbahn innen in der Koppelkurve (09.12.2026): Robin fand die Koppel „gelblich und leer“ — der Sandweg lief in
 * 9 breite Sandstreifen aus, daneben nur Wiese. Jetzt liegt hier ein eingezäuntes Sandviereck mit Hindernissen und
 * Pferden; die Ostseite schließt der Weidezaun am Weg (halb+5), darum hat die Bahn dort keinen eigenen Zaun.
 */
const REITBAHN = { x0: 256, x1: 302, z0: 2, z1: 60 } as const;
function inReitbahn(x: number, z: number, rand = 0): boolean {
  return x > REITBAHN.x0 - rand && x < REITBAHN.x1 + rand && z > REITBAHN.z0 - rand && z < REITBAHN.z1 + rand;
}

function aufPlatz(x: number, z: number, rand = 0): boolean {
  return Math.abs(x - FUSSBALLPLATZ.x) < FUSSBALLPLATZ.breite / 2 + rand && Math.abs(z - FUSSBALLPLATZ.z) < FUSSBALLPLATZ.laenge / 2 + rand;
}

/** Nächste Abtastung zu (x, z) über Haupt- und Nebenweg, nur die Abschnitte, für die `nimm` ja sagt. */
export function naechsteAller(strecke: Strecke, nimm: (q: Abtastung) => boolean): (x: number, z: number, weit: number) => { q: Abtastung; rand: number } | null {
  const FACH = 16;
  const faecher = new Map<string, Abtastung[]>();
  const rein = (q: Abtastung) => {
    if (!nimm(q)) return;
    const k = `${Math.floor(q.x / FACH)},${Math.floor(q.z / FACH)}`;
    (faecher.get(k) ?? faecher.set(k, []).get(k)!).push(q);
  };
  strecke.proben.forEach((q, i) => i % 3 === 0 && rein(q));
  for (const nw of strecke.nebenwege) nw.proben.forEach((q, i) => i % 3 === 0 && rein(q));
  return (x, z, weit) => {
    const r = Math.ceil(weit / FACH);
    const fx = Math.floor(x / FACH);
    const fz = Math.floor(z / FACH);
    let best: Abtastung | null = null;
    let bestD = Infinity;
    for (let i = -r; i <= r; i += 1) {
      for (let j = -r; j <= r; j += 1) {
        for (const q of faecher.get(`${fx + i},${fz + j}`) ?? []) {
          const d = Math.hypot(q.x - x, q.z - z) - q.halb;
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
      }
    }
    return best && bestD < weit ? { q: best, rand: bestD } : null;
  };
}

/**
 * Das Höhenfeld. Je Gitterpunkt:
 * - Natur: Hofebene 8, nach Südwesten ins Bachtal (~1), außen Hügel, die den Horizont verdecken.
 * - An der Fahrbahn flach auf Fahrbahnhöhe; an der Erdrampe nur schmal, damit die Rampe als Damm mit Mauer
 *   steht und die Remise-Zufahrt daneben eben bleibt.
 * - In Scheune und Stall eben auf der Hofebene (Remise, Stallboden).
 * - Teich und Bach als Mulden unter dem Wasser, der Fußballplatz eben.
 * Danach ein Hangbegrenzer wie im Bergwerk (nur absenken).
 */
export function hofbodenVon(strecke: Strecke): Hofboden {
  const da = LAGER.get(strecke);
  if (da) return da;
  // Unter Gleitflug und Brücken liegt Gelände, das ihnen nicht folgt: Mit der Förderband-Brücke (26) als nächster
  // Fahrbahn hob sich der Boden an Allee und Obstgarten zu braunen Wänden (erster Rundgang, 08.12.2026).
  // Brücken deckeln das Gelände nur (es bleibt darunter).
  const naechste = naechsteAller(strecke, (q) => q.art !== 'gleiter' && q.art !== 'bruecke');
  const bruecke = naechsteAller(strecke, (q) => q.art === 'bruecke');
  const ZELLE = 4;
  let tx0 = Infinity;
  let tx1 = -Infinity;
  let tz0 = Infinity;
  let tz1 = -Infinity;
  for (const q of strecke.proben) {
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
  /** 0 Wiese, 1 Erde, 2 Pflaster, 3 Sand, 4 Rasen (Fußballplatz), 5 Ufer/Schlamm, 6 Maisacker. */
  const art = new Uint8Array(nx * nz);
  const fest = new Uint8Array(nx * nz);
  const grob = strecke.proben.filter((_, i) => i % 10 === 0);
  // Die Erdrampe (zwischen Hofplatz und Heuboden, steigend): Dort ist der flache Streifen schmal.
  const rampe = (q: Abtastung) => q.art === 'weg' && q.y > HOFEBENE + 0.2 && q.y < BERGSCHEUNE.boden - 0.05 && q.x > 40 && q.x < BERGSCHEUNE.x0 + 2 && q.z < -150;
  const natur = (x: number, z: number): number => {
    // Bachtal im Südwesten: westlich der Hofebene und südlich des Schafhangs.
    const tal = glatt(-95, -150, x) * glatt(-95, -35, z);
    let weit = Infinity;
    for (const q of grob) weit = Math.min(weit, (q.x - x) ** 2 + (q.z - z) ** 2);
    // Rundum Hügel: ab 50 von der Strecke steigt es, die Kante des Felds sieht man nie.
    const aus = glatt(45, 150, Math.sqrt(weit) + (fbm(x / 50 - 7, z / 50 + 3) - 0.5) * 40);
    const huegel = aus * (14 + fbm(x / 70 + 3, z / 70 - 2) * 30);
    return HOFEBENE - 7 * tal + (fbm(x / 38, z / 38) - 0.5) * 1.6 + huegel;
  };
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      let wert = natur(x, z);
      let a = 0;
      if (imWasser(strecke, x, z)) {
        // Mulde unter Teich und Bach: tief genug, dass am Ufer kein Gras durchs Wasser sticht.
        wert = Math.min(wert, strecke.wasser - 1.4);
        a = 5;
      }
      const n = naechste(x, z, 60);
      if (imGebaeude(x, z, 1)) {
        wert = HOFEBENE - 0.12;
        fest[k] = 1;
        a = 2;
      } else if (aufPlatz(x, z, 4)) {
        wert = FUSSBALLPLATZ.y - 0.1;
        fest[k] = 1;
        a = aufPlatz(x, z) ? 4 : 0;
      } else if (n) {
        const { q, rand } = n;
        // Rampendamm: Zur Remise hin (rechts der Fahrt, wo die Natursteinmauer steht) fällt er senkrecht ab. Zog
        // das Gelände dort trotzdem zur Rampe hoch, standen am Nebenweg braune Erdspitzen und ein Grashügel
        // zwischen beiden Wegen (Robin, 08.12.2026: „wo sich die Wege trennen … ganz viel komisch“).
        // Ebenso neben dem Heuboden: Dessen Fahrbahn liegt auf 14 im Gebäude; draußen zog sie das Gelände am
        // Remisentor zu spitzen Hügeln hoch.
        const obenInScheune = q.art === 'scheune' && q.y > HOFEBENE + 1;
        // `damm` statt `rampe`: Die letzten Proben vor dem Giebel liegen schon auf Heubodenhöhe (14) und fielen aus
        // `rampe` heraus — genau dort standen die Spitzen.
        const damm = q.art === 'weg' && q.y > HOFEBENE + 0.2 && q.x > 40 && q.x < BERGSCHEUNE.x0 + 3 && q.z < -150;
        // Auch direkt an der Mauer (nicht erst ab 1,2): Das Gelände ist ein 4er-Raster; ein hoher Punkt innen und ein
        // tiefer außen ergaben eine Schräge, die als braunes Dreieck durch die Mauer zum Nebenweg ragte. Den Streifen
        // zwischen Fahrbahn und Mauer deckt jetzt ein eigenes Band (`bauten`).
        if ((damm && -(x - q.x) * q.tz + (z - q.z) * q.tx > 0) || obenInScheune) {
          const w2 = glatt(4, 24, rand);
          h[k] = (HOFEBENE - 0.12) * (1 - w2) + Math.min(wert, HOFEBENE + 2) * w2;
          art[k] = rand < 3 ? 1 : 0;
          if (rand < 8) fest[k] = 1;
          continue;
        }
        const flach = rampe(q) ? 1.6 : q.art === 'platz' ? 12 : q.art === 'scheune' ? 3 : 7;
        const w = glatt(flach, flach + 16, rand);
        if (!imWasser(strecke, x, z) || q.y > strecke.wasser) wert = (q.y - 0.12) * (1 - w) + wert * w;
        if (rand < flach + 2) {
          fest[k] = 1;
          // Am Sandweg der Koppel nur ein schmaler Sandsaum: Über die ganzen 9 zum Wiesenrand lag dort eine breite
          // gelbe Fläche ohne alles (Robin, 09.12.2026).
          a = q.art === 'platz' ? 2 : q.art === 'strand' ? (rand > 3.5 ? 0 : 3) : q.art === 'feld' ? 6 : rand > 3.5 ? 0 : 1;
        }
        // Der Mais steht beidseits des Maiswegs auf dem Acker.
        if (q.art === 'feld' && rand < 30) a = 6;
      }
      const b = bruecke(x, z, 14);
      if (b && !fest[k]) wert = Math.min(wert, b.q.y - 1 + Math.max(0, b.rand) * 0.8);
      if (inReitbahn(x, z, 3)) {
        wert = HOFEBENE - 0.1;
        fest[k] = 1;
        if (inReitbahn(x, z)) a = 3;
      }
      h[k] = wert;
      art[k] = a;
    }
  }
  // Hangbegrenzer: kein Feld mehr als STUFE über einem Nachbarn — nur absenken.
  const STUFE = ZELLE * 0.8;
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
              tief = Math.min(tief, h[(j + dj) * nx + i + di]! + (di !== 0 && dj !== 0 ? SCHRAEG : STUFE));
            }
          }
          h[k] = tief;
        }
      }
    }
  }
  const ort = new Float32Array(nx * nz * 3);
  const farbe = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  // Spätsommer: sattes, leicht gelbliches Grün; dazu Erde, Pflaster, Reitsand, Rasen, Ufer und Maisacker.
  const WIESE = new Color('#86ad4c');
  const TROCKEN = new Color('#b7b35a');
  const DUNKEL = new Color('#5f8a38');
  const ERDE = new Color('#9a7a54');
  const PFLASTER = new Color('#bfae92');
  const SAND = new Color('#d8c08a');
  const RASEN = new Color('#5fae47');
  const UFER = new Color('#6f6448');
  const ACKER = new Color('#8c8a3c');
  const c = new Color();
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      ort.set([x, h[k]!, z], k * 3);
      uv.set([x / 9, z / 9], k * 2);
      const a = art[k]!;
      if (a === 1) c.copy(ERDE);
      else if (a === 2) c.copy(PFLASTER);
      else if (a === 3) c.copy(SAND);
      else if (a === 4) c.copy(RASEN).lerp(new Color('#7cc45c'), Math.floor((z - FUSSBALLPLATZ.z) / 6) % 2 === 0 ? 0.35 : 0);
      else if (a === 5) c.copy(UFER);
      else if (a === 6) c.copy(ACKER);
      // Wiese mit Flecken: trockener auf den Hügeln, satter unten am Bach.
      else c.copy(WIESE).lerp(DUNKEL, fbm(x / 23, z / 23) * 0.7).lerp(TROCKEN, glatt(10, 26, h[k]!) * 0.5 * fbm(x / 41 + 2, z / 41));
      farbe.set([c.r, c.g, c.b], k * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('color', new BufferAttribute(farbe, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const hoehe = (x: number, z: number): number => {
    const fi = (x - x0) / ZELLE;
    const fj = (z - z0) / ZELLE;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
    const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
    const u = Math.min(1, Math.max(0, fi - i));
    const v = Math.min(1, Math.max(0, fj - j));
    const a = h[j * nx + i]! * (1 - u) + h[j * nx + i + 1]! * u;
    const b = h[(j + 1) * nx + i]! * (1 - u) + h[(j + 1) * nx + i + 1]! * u;
    return a * (1 - v) + b * v;
  };
  const boden = { hoehe, geo };
  LAGER.set(strecke, boden);
  return boden;
}

function Boden({ boden }: { boden: Hofboden }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland']);
  return (
    <mesh geometry={boden.geo} receiveShadow>
      <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.95} />
    </mesh>
  );
}

/* --------------------------------------------------------------------------
 * Gebäude aus Kästen
 * ------------------------------------------------------------------------ */

/** Ein achsparalleler Kasten von (x0, y0, z0) bis (x1, y1, z1), UV in Welteinheiten (Kachel `uv` breit). */
function kasten(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, uvMass = 4): BufferGeometry {
  const g = new BoxGeometry(Math.max(0.01, x1 - x0), Math.max(0.01, y1 - y0), Math.max(0.01, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  // Welt-UV je Fläche: Die Fläche liegt quer zur Achse mit der größten Normalenkomponente.
  const p = g.getAttribute('position');
  const nrm = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i += 1) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const [u, v] = ax > 0.5 ? [p.getZ(i), p.getY(i)] : ay > 0.5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, u / uvMass, v / uvMass);
  }
  return g;
}

/**
 * Eine Giebelwand quer zur x-Achse bei `x` (Dicke `dicke`), von z0 bis z1 und y0 bis y1, mit rechteckigen Toren.
 * Gebaut aus senkrechten Streifen: An jeder Torkante wird geteilt, je Streifen bleibt, was über und unter den Toren liegt.
 */
function torwand(x: number, dicke: number, z0: number, z1: number, y0: number, y1: number, tore: readonly { z0: number; z1: number; y0: number; y1: number }[]): BufferGeometry[] {
  const schnitte = [...new Set([z0, z1, ...tore.flatMap((t) => [t.z0, t.z1])])].filter((z) => z >= z0 && z <= z1).sort((a, b) => a - b);
  const out: BufferGeometry[] = [];
  for (let i = 0; i < schnitte.length - 1; i += 1) {
    const a = schnitte[i]!;
    const b = schnitte[i + 1]!;
    const m = (a + b) / 2;
    const offen = tore.filter((t) => m > t.z0 && m < t.z1).sort((p, q) => p.y0 - q.y0);
    let unten = y0;
    for (const t of offen) {
      if (t.y0 > unten) out.push(kasten(x - dicke / 2, x + dicke / 2, unten, t.y0, a, b));
      unten = Math.max(unten, t.y1);
    }
    if (unten < y1) out.push(kasten(x - dicke / 2, x + dicke / 2, unten, y1, a, b));
  }
  return out;
}

/** Giebeldreieck über der Traufe bei `x` (zwischen z0 und z1, Spitze bei `first`). */
function giebel(x: number, dicke: number, z0: number, z1: number, traufe: number, first: number): BufferGeometry {
  const zm = (z0 + z1) / 2;
  const ort: number[] = [];
  const uv: number[] = [];
  for (const dx of [-dicke / 2, dicke / 2]) {
    ort.push(x + dx, traufe, z0, x + dx, traufe, z1, x + dx, first, zm);
    uv.push(z0 / 4, traufe / 4, z1 / 4, traufe / 4, zm / 4, first / 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 3, 5, 4]);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Satteldach längs der x-Achse: Traufe bei z0/z1 auf `traufe`, First in der Mitte, mit Überstand. */
function dach(x0: number, x1: number, z0: number, z1: number, traufe: number, first: number): BufferGeometry[] {
  const zm = (z0 + z1) / 2;
  const halb = (z1 - z0) / 2 + 1.2;
  const fall = first - traufe;
  const schraeg = Math.hypot(halb, fall * (halb / ((z1 - z0) / 2)));
  const winkel = Math.atan2(fall, (z1 - z0) / 2);
  const out: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const g = new BoxGeometry(x1 - x0 + 2.4, 0.35, schraeg);
    g.rotateX(s * winkel);
    g.translate((x0 + x1) / 2, first - (Math.sin(winkel) * schraeg) / 2 + 0.15, zm + (s * Math.cos(winkel) * schraeg) / 2);
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i += 1) uv.setXY(i, p.getX(i) / 4, (p.getY(i) + p.getZ(i) * s) / 4);
    out.push(g);
  }
  return out;
}

interface Bauten {
  holz: BufferGeometry;
  dunkel: BufferGeometry;
  stein: BufferGeometry;
  dach: BufferGeometry;
  /** Heustapel oben und Fressgitter, als Pfosten-Scharen. */
  heu: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[];
  /** Einstreu im Kuhstall: flache Strohlagen zwischen Fressgitter und Wand (dort schien vorher Gras durch). */
  stroh: Bauten['heu'];
  gitter: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[];
  balken: { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[];
}

/** Wo die Fahrbahn bei x quer liegt (z-Mitte und halbe Breite) — für die Toröffnungen in den Giebeln. */
function querschnitt(proben: readonly Abtastung[], x: number, yUm: number): { z: number; halb: number } {
  let best = proben[0]!;
  let d = Infinity;
  for (const q of proben) {
    const dd = Math.abs(q.x - x) + Math.abs(q.y - yUm) * 4;
    if (dd < d) {
      d = dd;
      best = q;
    }
  }
  return { z: best.z, halb: best.halb };
}

function bauten(strecke: Strecke): Bauten {
  const holz: BufferGeometry[] = [];
  const dunkel: BufferGeometry[] = [];
  const stein: BufferGeometry[] = [];
  const daecher: BufferGeometry[] = [];
  const heu: Bauten['heu'] = [];
  const stroh: Bauten['heu'] = [];
  const gitter: Bauten['gitter'] = [];
  const balken: Bauten['balken'] = [];
  const S = BERGSCHEUNE;
  const K = KUHSTALL;
  const sz0 = S.z - S.breit / 2;
  const sz1 = S.z + S.breit / 2;
  const kz0 = K.z - K.breit / 2;
  const kz1 = K.z + K.breit / 2;
  const D = WAND_DICKE;
  const unten = strecke.nebenwege[0]?.proben ?? [];
  const oben = strecke.proben;

  /* Bergscheune: Steinsockel bis zum Heuboden, darüber Holz. */
  for (const z of [sz0, sz1]) {
    stein.push(kasten(S.x0, S.x1, HOFEBENE - 1, S.boden, z - D / 2, z + D / 2));
    holz.push(kasten(S.x0, S.x1, S.boden, SCHEUNE_TRAUFE, z - D / 2, z + D / 2));
  }
  // Westgiebel: unten das Remisentor, oben die Hocheinfahrt.
  const rem = querschnitt(unten, S.x0, HOFEBENE);
  const hoch = querschnitt(oben, S.x0 + 6, S.boden);
  const torRemise = { z0: rem.z - rem.halb - 1.2, z1: rem.z + rem.halb + 1.2, y0: HOFEBENE - 1, y1: DECK_UNTEN };
  // Die Rampe kommt leicht schräg herein: Das Tor muss die Fahrbahn vor UND hinter dem Giebel umfassen, sonst
  // bleibt an der Nordseite ein Wandstück in der Spur stehen (Strahltest 08.12.).
  const hochVor = querschnitt(oben, S.x0 - 3, S.boden - 0.6);
  const torHoch = {
    z0: Math.min(hoch.z - hoch.halb, hochVor.z - hochVor.halb) - 1.6,
    z1: Math.max(hoch.z + hoch.halb, hochVor.z + hochVor.halb) + 1.6,
    y0: S.boden - 0.6,
    y1: SCHEUNE_TRAUFE - 1,
  };
  for (const g of torwand(S.x0, D, sz0, sz1, HOFEBENE - 1, S.boden, [torRemise])) stein.push(g);
  for (const g of torwand(S.x0, D, sz0, sz1, S.boden, SCHEUNE_TRAUFE, [torHoch])) holz.push(g);
  holz.push(giebel(S.x0, D, sz0, sz1, SCHEUNE_TRAUFE, SCHEUNE_FIRST));
  // Ostgiebel: offen zum Stall hin (dort springt man aus der Luke, unten rollt die Remise in den Stall).
  const torOst = { z0: kz0 + 0.6, z1: kz1 - 0.6, y0: HOFEBENE - 1, y1: STALL_TRAUFE - 0.3 };
  holz.push(...torwand(S.x1, D, sz0, sz1, HOFEBENE - 1, SCHEUNE_TRAUFE, [torOst]));
  holz.push(giebel(S.x1, D, sz0, sz1, SCHEUNE_TRAUFE, SCHEUNE_FIRST));
  daecher.push(...dach(S.x0, S.x1, sz0, sz1, SCHEUNE_TRAUFE, SCHEUNE_FIRST));
  // Heubodendeck mit Luke: Bohlen von der Westwand bis zur Lukenkante.
  dunkel.push(kasten(S.x0 + D / 2, LUKE_X, DECK_UNTEN, S.boden - 0.02, sz0 + D / 2, sz1 - D / 2));
  // Unterzüge unter dem Deck und Stützen in der Remise (beidseits der Durchfahrt).
  for (let x = S.x0 + 8; x < LUKE_X - 2; x += 10) {
    balken.push({ x, y: DECK_UNTEN - 0.35, z: S.z, sx: 0.6, sy: 0.7, sz: S.breit - 1, dreh: 0 });
    const q = querschnitt(unten, x, HOFEBENE);
    for (const s of [-1, 1]) balken.push({ x, y: (HOFEBENE + DECK_UNTEN) / 2, z: q.z + s * (q.halb + 1.4), sx: 0.6, sy: DECK_UNTEN - HOFEBENE, sz: 0.6, dreh: 0 });
  }
  // Lukenkante: ein Balken quer, damit man den Absprung sieht.
  balken.push({ x: LUKE_X - 0.3, y: S.boden + 0.15, z: S.z, sx: 0.6, sy: 0.3, sz: S.breit - 1, dreh: 0 });
  // Dachstuhl: Querbalken unter der Traufe und Mittelpfette.
  for (let x = S.x0 + 6; x < S.x1 - 2; x += 9) balken.push({ x, y: SCHEUNE_TRAUFE - 0.3, z: S.z, sx: 0.5, sy: 0.5, sz: S.breit - 0.6, dreh: 0 });
  balken.push({ x: (S.x0 + S.x1) / 2, y: SCHEUNE_FIRST - 1.3, z: S.z, sx: S.x1 - S.x0, sy: 0.5, sz: 0.5, dreh: 0 });
  // Heustapel oben als Bande: Ballen beidseits der Fahrbahn, wo der Heuboden ist (hinter der physischen Wand).
  for (let i = 0; i < oben.length; i += 6) {
    const q = oben[i]!;
    if (q.art !== 'scheune' || q.y < S.boden - 0.5 || q.x > LUKE_X - 2) continue;
    const dreh = -Math.atan2(q.tz, q.tx);
    for (const s of [-1, 1]) {
      const quer = s * (q.halb + 1.3);
      const x = q.x - q.tz * quer;
      const z = q.z + q.tx * quer;
      if (Math.abs(z - S.z) > S.breit / 2 - 1.2) continue;
      // Zwei Lagen, die obere etwas zurück und versetzt: sieht nach gestapelten Ballen aus, nicht nach Mauer.
      heu.push({ x, y: q.y + 0.9, z, sx: 2.6, sy: 1.8, sz: 1.6, dreh });
      if (i % 12 === 0) heu.push({ x: x - q.tz * s * 0.6, y: q.y + 2.7, z: z + q.tx * s * 0.6, sx: 2.4, sy: 1.8, sz: 1.5, dreh: dreh + 0.08 });
    }
  }

  /* Kuhstall: Steinsockel, Holz darüber, Satteldach; Westseite ist der offene Ostgiebel der Scheune. */
  for (const z of [kz0, kz1]) {
    stein.push(kasten(K.x0, K.x1, HOFEBENE - 1, HOFEBENE + 2.2, z - D / 2, z + D / 2));
    holz.push(kasten(K.x0, K.x1, HOFEBENE + 2.2, STALL_TRAUFE, z - D / 2, z + D / 2));
  }
  const raus = querschnitt(oben, K.x1, HOFEBENE);
  const torStall = { z0: raus.z - raus.halb - 1.4, z1: raus.z + raus.halb + 1.4, y0: HOFEBENE - 1, y1: HOFEBENE + 7 };
  for (const g of torwand(K.x1, D, kz0, kz1, HOFEBENE - 1, STALL_TRAUFE, [torStall])) holz.push(g);
  holz.push(giebel(K.x1, D, kz0, kz1, STALL_TRAUFE, STALL_FIRST));
  daecher.push(...dach(K.x0 - 0.6, K.x1, kz0, kz1, STALL_TRAUFE, STALL_FIRST));
  for (let x = K.x0 + 6; x < K.x1 - 2; x += 8) balken.push({ x, y: STALL_TRAUFE - 0.3, z: K.z, sx: 0.5, sy: 0.5, sz: K.breit - 0.6, dreh: 0 });
  // Fressgitter beidseits des Futtergangs: senkrechte Rohre und ein Holm, dahinter stehen die Kühe.
  for (let i = 0; i < oben.length; i += 2) {
    const q = oben[i]!;
    if (q.art !== 'scheune' || q.y > HOFEBENE + 0.5 || q.x < K.x0 + 2 || q.x > K.x1 - 2) continue;
    const dreh = -Math.atan2(q.tz, q.tx);
    for (const s of [-1, 1]) {
      const quer = s * (q.halb + 0.6);
      gitter.push({ x: q.x - q.tz * quer, y: q.y + 0.75, z: q.z + q.tx * quer, sx: 0.1, sy: 1.5, sz: 0.1, dreh });
      if (i % 4 === 0) gitter.push({ x: q.x - q.tz * quer, y: q.y + 1.5, z: q.z + q.tx * quer, sx: 1.05, sy: 0.12, sz: 0.12, dreh });
      // Einstreu hinter dem Gitter bis zur Wand; Lagen leicht überlappend, damit keine Fuge Gras zeigt.
      if (i % 4 === 0) {
        const qs = s * (q.halb + 0.6 + 1.2);
        stroh.push({ x: q.x - q.tz * qs, y: q.y + 0.05, z: q.z + q.tx * qs, sx: 2.6, sy: 0.1, sz: 2.6, dreh });
      }
    }
  }

  /* Natursteinmauer an der Erdrampe: zur Remise hin (rechts der Fahrt) fällt der Damm senkrecht ab. */
  const linie = { proben: oben, ring: true, laenge: strecke.laenge };
  const amDamm = (q: Abtastung) => q.art === 'weg' && q.y > HOFEBENE + 0.15 && q.x > 40 && q.x < S.x0 + 1 && q.z < -150;
  stein.push(wand(linie, { quer: (q) => q.halb + 1.4, unten: () => HOFEBENE - 1, oben: (q) => q.y + 0.9, nimm: amDamm, uvLaengs: 4, uvHoch: 4 }));
  stein.push(wand(linie, { quer: (q) => q.halb + 1.9, unten: () => HOFEBENE - 1, oben: (q) => q.y + 0.9, nimm: amDamm, uvLaengs: 4, uvHoch: 4, nachInnen: true }));
  // Dammkrone bis zur Mauer und die Mauerkrone: Das Gelände liegt auf dieser Seite jetzt unten (siehe hofbodenVon),
  // ohne Deckel sähe man zwischen Fahrbahnrand und Mauer in die Tiefe.
  stein.push(band(linie, { von: (q) => q.halb - 0.05, bis: (q) => q.halb + 1.45, heben: 0.01, nimm: amDamm, uvQuer: 4, uvLaengs: 4 }));
  stein.push(band(linie, { von: (q) => q.halb + 1.4, bis: (q) => q.halb + 1.9, heben: 0.9, nimm: amDamm, uvQuer: 4, uvLaengs: 4 }));

  const zusammen = (gs: BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    return g;
  }));
  return { holz: zusammen(holz), dunkel: zusammen(dunkel), stein: zusammen(stein), dach: zusammen(daecher), heu, stroh, gitter, balken };
}

/** `ballen`: Die Heuballen auf dem Heuboden kommen als Modell (Aufstellung); dann keine gelben Kästen mehr. */
function Gebaeude({ strecke, ballen }: { strecke: Strecke; ballen: boolean }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['bande', 'mauer', 'dach']);
  const b = useMemo(() => bauten(strecke), [strecke]);
  useEffect(() => () => [b.holz, b.dunkel, b.stein, b.dach].forEach((g) => g.dispose()), [b]);
  return (
    <group>
      <mesh geometry={b.holz} castShadow receiveShadow>
        <Stoff kachel={kacheln.bande} rau={0.85} ton="#c98c58" beidseitig />
      </mesh>
      <mesh geometry={b.dunkel} castShadow receiveShadow>
        <Stoff kachel={kacheln.bande} rau={0.9} ton="#8a6040" beidseitig />
      </mesh>
      <mesh geometry={b.stein} castShadow receiveShadow>
        <Stoff kachel={kacheln.mauer} rau={0.9} ton="#d8c8b0" beidseitig />
      </mesh>
      <mesh geometry={b.dach} castShadow receiveShadow>
        <Stoff kachel={kacheln.dach} rau={0.8} ton="#c0604a" beidseitig />
      </mesh>
      {!ballen && <Pfosten orte={b.heu} farbe="#d9b860" />}
      <Pfosten orte={b.stroh} farbe="#cfae5c" />
      <Pfosten orte={b.gitter} farbe="#8d949c" />
      <Pfosten orte={b.balken} farbe="#6e4a2c" />
    </group>
  );
}

/** Zwei Silos in der Wendel, mit Kegeldach; dazu ein Steg zum Förderband (die Fahrbahn selbst ist die Brücke). */
function Silos(): React.JSX.Element {
  const geo = useMemo(() => {
    const teile: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const x = SILO.x + s * 5.6;
      teile.push(new CylinderGeometry(5, 5, 30, 28, 1, true).translate(x, HOFEBENE + 15, SILO.z));
      teile.push(new CylinderGeometry(0.4, 5.4, 3.2, 28).translate(x, HOFEBENE + 31.6, SILO.z));
    }
    return mergeGeometries(teile.map((g) => g.toNonIndexed()));
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color="#d9dde2" metalness={0.35} roughness={0.45} side={DoubleSide} />
    </mesh>
  );
}

/**
 * Rasen und Linien des Fußballplatzes als eigene Fläche über dem Gelände (Robin, 08.12.2026: „man landet
 * wirklich auf dem Grün … auch noch eine Linie von der Außenlinie“). Das Gelände ist ein Raster aus 4er-Zellen —
 * eine 15 cm breite Linie oder ein Mähstreifen lässt sich darin nicht malen, die Farben verlaufen über die Zelle.
 * Darum eine Leinwand: Mähstreifen, Grasflecken, abgespielte Torräume und alle Linien im Maßstab des kleinen
 * Platzes (40 × 62 statt 68 × 105, Faktor ~0,59). Sie liegt knapp über dem Gelände; wo die Fahrbahn den Platz
 * quert, ist die Leinwand ausgeschnitten (Alpha 0 + alphaTest) — mit Polygon-Versatz lag sie sonst über der
 * Fahrbahn und verdeckte sie (erstes Bild 08.12.2026: nur ein orangener Strich blieb übrig).
 */
const PLATZ_PX = 26;
function Fussballrasen({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const P = FUSSBALLPLATZ;
  const tex = useMemo(() => {
    const W = Math.round(P.breite * PLATZ_PX);
    const H = Math.round(P.laenge * PLATZ_PX);
    const leinwand = document.createElement('canvas');
    leinwand.width = W;
    leinwand.height = H;
    const g = leinwand.getContext('2d')!;
    const m = (v: number) => v * PLATZ_PX;
    // Mähstreifen quer zur Spielrichtung, zwölf Bahnen.
    const bahnen = 12;
    for (let i = 0; i < bahnen; i += 1) {
      g.fillStyle = i % 2 === 0 ? '#5fa83f' : '#4f9634';
      g.fillRect(0, (i * H) / bahnen, W, H / bahnen + 1);
    }
    // Grasdetail: viele kleine Halmflecken heller und dunkler, fest aus einer Saat (gleiches Bild auf jedem Gerät).
    let saat = 1234567;
    const zz = () => ((saat = (saat * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 9000; n += 1) {
      g.fillStyle = zz() < 0.5 ? 'rgba(140,200,90,0.28)' : 'rgba(30,70,20,0.22)';
      g.fillRect(zz() * W, zz() * H, 1 + zz() * 3, 2 + zz() * 5);
    }
    // Klee- und Moosinseln: größere weiche Flecken, damit die Fläche von oben nicht wie Teppich aussieht.
    for (let n = 0; n < 40; n += 1) {
      const x = zz() * W;
      const y = zz() * H;
      const r = m(0.8 + zz() * 2);
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, zz() < 0.5 ? 'rgba(120,170,60,0.35)' : 'rgba(40,90,30,0.3)');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    // Abgespielt: Torräume und Anstoßpunkt braun durchgetreten.
    const kahl = (x: number, y: number, rx: number, ry: number) => {
      const f = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      f.addColorStop(0, 'rgba(140,110,70,0.75)');
      f.addColorStop(0.6, 'rgba(120,110,60,0.35)');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.save();
      g.translate(x, y);
      g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      g.translate(-x, -y);
      g.fillStyle = f;
      g.fillRect(x - Math.max(rx, ry), y - Math.max(rx, ry), 2 * Math.max(rx, ry), 2 * Math.max(rx, ry));
      g.restore();
    };
    kahl(W / 2, m(1.6), m(4), m(2.2));
    kahl(W / 2, H - m(1.6), m(4), m(2.2));
    kahl(W / 2, H / 2, m(1.6), m(1.6));
    // Linien (Kreide), Maße wie echt mal 0,59.
    const k = 0.59;
    const rand = m(0.6);
    g.strokeStyle = 'rgba(250,250,245,0.92)';
    g.fillStyle = 'rgba(250,250,245,0.92)';
    g.lineWidth = m(0.16);
    g.strokeRect(rand, rand, W - 2 * rand, H - 2 * rand);
    g.beginPath();
    g.moveTo(rand, H / 2);
    g.lineTo(W - rand, H / 2);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, m(9.15 * k), 0, Math.PI * 2);
    g.stroke();
    for (const seite of [0, 1]) {
      const y0 = seite === 0 ? rand : H - rand;
      const v = seite === 0 ? 1 : -1;
      const sB = m(40.3 * k);
      const sT = m(16.5 * k);
      const tB = m(18.3 * k);
      const tT = m(5.5 * k);
      g.strokeRect(W / 2 - sB / 2, v > 0 ? y0 : y0 - sT, sB, sT);
      g.strokeRect(W / 2 - tB / 2, v > 0 ? y0 : y0 - tT, tB, tT);
      const elf = y0 + v * m(11 * k);
      g.beginPath();
      g.arc(W / 2, elf, m(0.18), 0, Math.PI * 2);
      g.fill();
      // Strafraumbogen: nur der Teil außerhalb des Strafraums.
      const r = m(9.15 * k);
      const d = sT - m(11 * k);
      const w = Math.acos(Math.min(1, d / r));
      g.beginPath();
      if (v > 0) g.arc(W / 2, elf, r, Math.PI / 2 - w, Math.PI / 2 + w);
      else g.arc(W / 2, elf, r, -Math.PI / 2 - w, -Math.PI / 2 + w);
      g.stroke();
    }
    g.beginPath();
    g.arc(W / 2, H / 2, m(0.2), 0, Math.PI * 2);
    g.fill();
    // Eckviertelkreise.
    for (const [x, y, a] of [[rand, rand, 0], [W - rand, rand, Math.PI / 2], [W - rand, H - rand, Math.PI], [rand, H - rand, Math.PI * 1.5]] as const) {
      g.beginPath();
      g.arc(x, y, m(0.6), a, a + Math.PI / 2);
      g.stroke();
    }
    // Fahrbahn ausschneiden: jede Probe von Haupt- und Nebenwegen über dem Platz als Kreis ihrer Breite.
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (const proben of [strecke.proben, ...strecke.nebenwege.map((n) => n.proben)]) {
      for (const q of proben) {
        const cx = (q.x - (P.x - P.breite / 2)) * PLATZ_PX;
        const cy = (q.z - (P.z - P.laenge / 2)) * PLATZ_PX;
        const r = (q.halb + 0.3) * PLATZ_PX;
        if (cx < -r || cy < -r || cx > W + r || cy > H + r) continue;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
    const t = new CanvasTexture(leinwand);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [P.breite, P.laenge, P.x, P.z, strecke]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[P.x, P.y - 0.06, P.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[P.breite, P.laenge]} />
      <meshStandardMaterial map={tex} roughness={0.95} alphaTest={0.5} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
    </mesh>
  );
}

/**
 * Gemalte Holzschilder an den Wänden (Robin, 08.12.2026: „irgendwie ein Schild oder noch irgendwas, was da
 * hängt“). Schrift gehört nicht in ein Tripo-Modell — dort wird sie zu Krakeln —, darum ein gemaltes Bild auf
 * einer Fläche dicht vor der Wand. Der graue Malgrund ist durchsichtig, die Schildform kommt aus dem Bild.
 * `x/y/z` ist die Mitte, `nx/nz` die Wandnormale; die Seitenverhältnisse sind die der Bilder.
 */
interface Schild {
  bild: string;
  x: number;
  y: number;
  z: number;
  breit: number;
  hoch: number;
  nx: number;
  nz: number;
}
const SCHILDER = new WeakMap<Strecke, Schild[]>();
function schilder(strecke: Strecke): Schild[] {
  const da = SCHILDER.get(strecke);
  if (da) return da;
  const S = BERGSCHEUNE;
  const K = KUHSTALL;
  const vor = WAND_DICKE / 2 + 0.06;
  const rem = querschnitt(strecke.nebenwege[0]?.proben ?? [], S.x0, HOFEBENE);
  const liste: Schild[] = [
    // Im Giebeldreieck über der Hocheinfahrt: Das sieht man die ganze Rampe hinauf.
    { bild: 'sofies-hof', x: S.x0 - vor, y: SCHEUNE_TRAUFE + 1.7, z: S.z, breit: 12.5, hoch: 12.5 / SCHILD_SEITE['sofies-hof'], nx: -1, nz: 0 },
    // Über dem Remisentor: Wer unten durchfährt, fährt direkt darauf zu. (Neben dem Tor zur Rampe hin verdeckte
    // es die Dammmauer, erstes Bild 08.12.)
    { bild: 'frische-milch', x: S.x0 - vor, y: DECK_UNTEN + 0.85, z: rem.z, breit: 5.4, hoch: 5.4 / SCHILD_SEITE['frische-milch'], nx: -1, nz: 0 },
    // In der Stallgasse, je eins an jeder Wand.
    { bild: 'frische-milch', x: K.x0 + 22, y: HOFEBENE + 3.9, z: K.z - K.breit / 2 + vor, breit: 5.6, hoch: 5.6 / SCHILD_SEITE['frische-milch'], nx: 0, nz: 1 },
    { bild: 'tierarztpraxis', x: K.x0 + 58, y: HOFEBENE + 3.9, z: K.z + K.breit / 2 - vor, breit: 5.8, hoch: 5.8 / SCHILD_SEITE.tierarztpraxis, nx: 0, nz: -1 },
  ];
  SCHILDER.set(strecke, liste);
  return liste;
}
/** Breite durch Höhe der Schildbilder (`public/kart/hof/schilder`). */
const SCHILD_SEITE = { 'sofies-hof': 4.41, 'frische-milch': 4.17, tierarztpraxis: 4.6 } as const;

function Schilder({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const liste = schilder(strecke);
  const [bilder, setBilder] = useState<Partial<Record<string, Texture>>>({});
  useEffect(() => {
    // TextureLoader im Effekt statt useTexture: In der Leinwand darf nichts anhalten (CLAUDE.md).
    let weg = false;
    const geladen: Texture[] = [];
    for (const name of Object.keys(SCHILD_SEITE)) {
      new TextureLoader().load(`/kart/hof/schilder/${name}.webp`, (t) => {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        geladen.push(t);
        if (weg) t.dispose();
        else setBilder((b) => ({ ...b, [name]: t }));
      });
    }
    return () => {
      weg = true;
      geladen.forEach((t) => t.dispose());
    };
  }, []);
  return (
    <group>
      {liste.map((s, i) => {
        const bild = bilder[s.bild];
        if (!bild) return null;
        return (
          <mesh key={i} position={[s.x, s.y, s.z]} rotation={[0, Math.atan2(s.nx, s.nz), 0]} receiveShadow>
            <planeGeometry args={[s.breit, s.hoch]} />
            <meshStandardMaterial map={bild} roughness={0.85} alphaTest={0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Modelle und Aufstellung (vorerst Burghof-Modelle; Hof-Modelle folgen)
 * ------------------------------------------------------------------------ */

/**
 * Hof-Modelle von Tripo (`public/kart/hof/modelle`, 08.12.2026), je in drei Fassungen: Handy, `_fern`, `_hd`.
 * Front bei +Z wie die Burghof-Modelle. Scheunentor und Stalltor fehlen hier mit Absicht: Ihre Toröffnung ist
 * nur ein Drittel so breit wie das Modell — für eine 15 breite Fahrbahn wären sie fast 50 breit und höher als
 * die Scheune. Die Durchfahrten baut der Code selbst (`bauten`).
 */
const HOF = [
  'bauernhaus', 'hofladen', 'hoftorbogen', 'backhaus', 'wassermuehle', 'hufschmied', 'silos', 'huehnermobil', 'kaelberiglu', 'kaninchenstall', 'pferdeunterstand', 'bienenstoecke',
  'mais', 'heuballen_stapel', 'traktor', 'tierarzt_pickup', 'klauenstand', 'apfelbaum', 'linde',
  'heuschober', 'kuerbisse', 'holzstapel', 'misthaufen', 'gemuesebeet', 'maehdrescher', 'maschinenhalle', 'trauerweide', 'fussballtor', 'eckfahne',
  'fussball', 'ersatzbank', 'flutlicht', 'anzeigetafel', 'heuballen_rund', 'hecke', 'holzzaun', 'gatter', 'traenke', 'storchennest',
  'kuh_liegend', 'kalb', 'schaf', 'huhn', 'gans', 'pferd', 'pony', 'esel', 'ziege', 'sau', 'hund', 'katze', 'ente',
  'ferkel', 'lamm', 'kueken', 'hahn', 'kaninchen', 'alpaka', 'storch', 'heuanhaenger', 'hofscheuche', 'milchkannen',
  'hofbrunnen', 'futtertrog', 'kreidetafel', 'melkschemel', 'obstkisten', 'schilf', 'schubkarre', 'wasserpumpe', 'cavaletti', 'blumenbusch',
  'wagenrad', 'wandlaterne', 'werkzeugbrett', 'kummet', 'blumenkasten', 'kranz',
] as const;
type HofModell = (typeof HOF)[number];
const HD_HOF: ReadonlySet<string> = new Set<string>(HOF);
const WUENSCHE_HOF = [...hdWuensche(HOF, HD_HOF), ...HOF.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];

const KART = ['eiche', 'tanne', 'heu', 'karren', 'kisten', 'faesser', 'fass', 'sonnenblumen', 'vogelscheuche', 'brunnen', 'blumen', 'haus_klein', 'wegweiser', 'laterne', 'tribuene'] as const;
type Modell = (typeof KART)[number];
const KART_FERN = ['eiche', 'tanne', 'haus_klein', 'tribuene'] as const;
const MIT_FERN: ReadonlySet<string> = new Set<string>([...KART_FERN, ...HOF]);
const WUENSCHE_KART = [...hdWuensche(KART, HD_BURGHOF), ...KART_FERN.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
// Mais steht hundertfach: Seine Schatten kosteten mehr als alle Gebäude zusammen und fallen ohnehin in den Nachbarblock.
// Zäune und Hecken stehen ebenfalls zu Dutzenden am Weg; ihr Schatten wäre nur ein Strich, kostet aber jeden Block noch einmal.
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['kisten', 'fass', 'laterne', 'wegweiser', 'blumen', 'tanne_fern', 'eiche_fern', 'mais', 'mais_fern', 'eckfahne', 'kuerbisse', 'gemuesebeet', 'fussball', 'holzzaun', 'hecke', 'ente', 'huhn', 'kueken', 'schilf', 'blumenbusch', 'melkschemel', 'wandlaterne', 'kranz', 'blumenkasten']);
type Plan = Partial<Record<string, Scharteil[]>>;
/** Wie sich ein Tier bewegt (siehe `Lebendig` in der Kachelschar). Was hier fehlt, steht still. */
const LEBENDIG: Partial<Record<string, Lebendig>> = {
  kuh_liegend: 'grasen', kalb: 'grasen', schaf: 'grasen', lamm: 'grasen', pferd: 'grasen', pony: 'grasen', esel: 'grasen',
  ziege: 'grasen', alpaka: 'grasen', sau: 'grasen', hund: 'grasen', katze: 'grasen',
  huhn: 'picken', hahn: 'picken', kueken: 'picken', gans: 'picken', ente: 'picken', storch: 'picken',
  ferkel: 'huepfen', kaninchen: 'huepfen',
};

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell | HofModell, Fuss>>, boden: Hofboden): Plan {
  const plan: Plan = {};
  const r = zufall(2208);
  const da = (m: Modell | HofModell) => fuss[m] !== undefined;
  const setze = (m: Modell | HofModell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const L = strecke.laenge;
  // Abstand zum Fahrbahnrand über Haupt- und Nebenweg (freiVonStrecke misst von der Mitte, und nur zum nächsten
  // Stück: Requisiten fielen sonst auf eine kreuzende Fahrbahn). Brücken zählen mit — ein Baum durchs Förderband.
  const rand = naechsteAller(strecke, () => true);
  const stelle = (m: Modell | HofModell, x: number, z: number, hoch: number, rad: number, dreh = r() * 360, abstand = rad + 2) => {
    if (!da(m) || imGebaeude(x, z, rad + 1) || aufPlatz(x, z, rad) || imWasser(strecke, x, z)) return false;
    if (!freiVonStrecke(strecke, x, z, abstand) || !frei(x, z, rad)) return false;
    if (rand(x, z, rad + 1.5) !== null) return false;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: boden.hoehe(x, z) - 0.15, mass: hoch, dreh });
    return true;
  };

  /* Hof-Bauten zuerst, sie haben Vorrang vor Bäumen und Kram. Höhen in Einheiten (Kart ~1,5, Scheune ~28). */
  // Hoftorbogen über der Allee: Die Pfosten stehen außen neben der Fahrbahn, Front zur Anfahrt (Fahrt nach -z).
  // Gemessen an der Frontansicht: unten (Strohballen an den Pfosten) lichte Weite 0,54 der Breite; die Laternen
  // hängen ab 0,4 der Höhe nach innen. Bei ~34 Höhe hängen sie über 13 — weit über Kart und Kamera.
  if (fuss.hoftorbogen) {
    const o = ortAufWeg(strecke, 92, 0);
    const q = abtastungBei(strecke, 92);
    const hoch = (q.halb * 2 + 1.5) / (0.54 * fuss.hoftorbogen.breite);
    setze('hoftorbogen', { x: o.x, y: o.z, boden: o.y - 0.1, mass: hoch, dreh: zu(-o.tx, -o.tz) });
    merke(o.x, o.z, q.halb + 2);
  }
  // Wohnhaus und Hofladen am Hofplatz, Front zum Platz; Backhaus, Schmiede und Kaninchenstall daneben.
  stelle('bauernhaus', -32, -186, 17, 9, zu(1, 0.45), 3);
  stelle('kaninchenstall', -48, -165, 3.6, 2, zu(1, 0), 2);
  stelle('backhaus', 8, -218, 8, 4.5, zu(0, 1), 3);
  stelle('hofladen', -21, -100, 10, 5.5, zu(1, 0), 3);
  stelle('hufschmied', -22, -140, 9, 5, zu(1, 0), 3);
  stelle('bienenstoecke', -62, -196, 2.6, 2.5, zu(1, 0.3), 3);
  // Silos mitten in der Wendel (statt der früheren Zylinder): lichter Kreis ~13,7, das Modell ist 0,85 so breit wie hoch.
  if (fuss.silos) setze('silos', { x: SILO.x, y: SILO.z, boden: HOFEBENE - 0.1, mass: Math.min(30, 25 / Math.max(fuss.silos.breite, fuss.silos.tiefe)), dreh: 0 });
  // Wassermühle an der Bachfurt, Front zur Fahrbahn.
  stelle('wassermuehle', -262, 50, 13, 7, zu(-0.4, -1), 3);
  // Kälberiglus in einer Reihe an der Kälberwiese, Öffnung zur Strecke (Westen).
  for (let i = 0; i < 6; i += 1) stelle('kaelberiglu', 346, -150 + i * 7, 3, 2.6, zu(-1, 0), 3);
  stelle('pferdeunterstand', 356, -50, 6.5, 7, zu(-1, 0), 3);
  stelle('huehnermobil', 250, -140, 5, 3.5, zu(-0.6, 1), 3);
  stelle('huehnermobil', 120, -40, 5, 3.5, zu(0.4, 1), 3);

  /* Hofallee: Linden in Reihe beidseits (Eichen, falls das Lindenmodell fehlt). */
  const allee: Modell | HofModell = da('linde') ? 'linde' : 'eiche';
  for (let s = 6; s < 150; s += 11) {
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s, seite * (abtastungBei(strecke, s).halb + 4.5));
      stelle(allee, o.x, o.z, 11 + r() * 2.5, 2.5, r() * 360, 3);
    }
  }
  /* Die alte Linde am Hofplatz-Innenrand und ein Brunnen. */
  stelle(allee, 30, -166, 17, 4, 0, 6);
  /* Tierarzt bei der Arbeit: Pickup und Klauenstand vor dem Stallausgang, der Traktor an der Remise. */
  stelle('tierarzt_pickup', 322, -208, 3.4, 3.5, zu(-1, 0.3), 2.5);
  stelle('klauenstand', 334, -198, 3.2, 2, zu(-1, 0), 2.5);
  stelle('traktor', 50, -170, 3.6, 3, zu(0.3, -1), 2.5);
  stelle('traktor', 214, 62, 3.6, 3, zu(1, 0.2), 3);
  for (const [x, z] of [[96, -170], [104, -172], [100, -163]] as const) stelle('heuballen_stapel', x, z, 3, 2.4, r() * 360, 2);
  /* Rund ums Wohnhaus: Gemüsebeete, Holzstapel am Backhaus, Kürbisse vor dem Hofladen, Maschinenhalle am Hofplatz. */
  for (let i = 0; i < 3; i += 1) stelle('gemuesebeet', -56 - i * 7, -200, 1.4, 3, zu(1, 0), 2);
  stelle('holzstapel', 18, -222, 3, 1.8, zu(0, 1), 2);
  stelle('holzstapel', -44, -176, 3, 1.8, zu(1, 0), 2);
  stelle('kuerbisse', -13, -92, 1.6, 1.8, zu(1, 0), 1.5);
  stelle('kuerbisse', -13, -108, 1.5, 1.8, zu(1, 0), 1.5);
  stelle('maschinenhalle', 58, -238, 9, 6, zu(0, 1), 3);
  stelle('misthaufen', 340, -214, 3.2, 3, zu(-1, 0), 2.5);
  /* Am Maisfeld der Mähdrescher, auf den Feldern Heuschober. */
  stelle('maehdrescher', 236, 118, 6, 5, zu(-1, 0), 3);
  for (const [x, z] of [[150, 30], [175, 15], [200, 40], [120, 5], [-120, -110], [-90, 120], [60, 120]] as const) stelle('heuschober', x, z, 4.5, 2.2, r() * 360, 3);
  /* Trauerweiden am Ententeich und am Bach. */
  for (const [x, z] of [[-96, -40], [-176, -42], [-188, 40], [-104, 30], [-262, -60], [-288, 90], [-262, 140]] as const) stelle('trauerweide', x, z, 10 + r() * 3, 3.5, r() * 360, 3);
  /* Fußballplatz: Tore an den Stirnseiten (Öffnung zur Platzmitte), Eckfahnen. Direkt gesetzt — `stelle` hält
     sich vom Platz fern. Die Fahrbahn quert den Platz in der Mitte, die Tore stehen 31 weit weg. */
  {
    const P = FUSSBALLPLATZ;
    for (const v of [-1, 1]) {
      setze('fussballtor', { x: P.x, y: P.z + v * (P.laenge / 2 - 0.6), boden: P.y - 0.05, mass: 2.6, dreh: zu(0, -v) });
      for (const u of [-1, 1]) setze('eckfahne', { x: P.x + u * (P.breite / 2 - 0.3), y: P.z + v * (P.laenge / 2 - 0.3), boden: P.y - 0.05, mass: 1.9, dreh: zu(-u, -v) });
    }
  }
  // Der Hof-Brunnen (Tripo) statt des Burghof-Brunnens, wenn er da ist.
  if (!stelle('hofbrunnen', -22, -150, 4, 2.5, 90, 3)) stelle('brunnen', -22, -150, 3.2, 2.5, 90, 3);
  /* Rund um den Platz: Flutlicht an den Ecken (außerhalb, die Landung kommt mittig), Ersatzbänke an der
     Westseite, Anzeigetafel hinter dem Nordtor. Bälle nur abseits der Fahrlinie — durch einen Ball fährt man
     sonst hindurch, er ist nur Kulisse. */
  {
    const P = FUSSBALLPLATZ;
    for (const v of [-1, 1]) for (const u of [-1, 1]) stelle('flutlicht', P.x + u * (P.breite / 2 + 5), P.z + v * (P.laenge / 2 + 4), 16, 1.5, zu(-u, -v), 3);
    stelle('ersatzbank', P.x - P.breite / 2 - 3.5, P.z - 17, 2.4, 2.5, zu(1, 0), 2);
    stelle('ersatzbank', P.x - P.breite / 2 - 3.5, P.z + 19, 2.4, 2.5, zu(1, 0), 2);
    stelle('anzeigetafel', P.x + 11, P.z + P.laenge / 2 + 7, 6, 3, zu(0, -1), 3);
    for (const [x, z] of [[-210, -14], [-228, 27], [-204, 29]] as const) setze('fussball', { x, y: z, boden: P.y - 0.02, mass: 0.55, dreh: r() * 360 });
  }

  /* Reitbahn (siehe REITBAHN): Zaun an drei Seiten, Hindernisse in einer Reihe, Pferde, Fahnen, Richterstand.
     Zuerst gesetzt und danach als belegt gemerkt, damit Herden, Ballen und Lückenfüller nicht in die Bahn streuen. */
  {
    const R = REITBAHN;
    const zaun = fuss.holzzaun;
    if (zaun) {
      const lang = Math.max(0.8, zaun.breite * 1.5 * 0.97);
      // [Anfang, Ende, Blickrichtung nach innen]
      const seiten: [number, number, number, number, number, number][] = [
        [R.x0, R.z0, R.x0, R.z1, 1, 0],
        [R.x0, R.z0, R.x1, R.z0, 0, 1],
        [R.x0, R.z1, R.x1, R.z1, 0, -1],
        [R.x1, R.z0, R.x1, R.z1, -1, 0],
      ];
      for (const [ax, az, bx, bz, fx, fz] of seiten) {
        const d = Math.hypot(bx - ax, bz - az);
        for (let t = lang / 2, n = 0; t < d; t += lang, n += 1) {
          const x = ax + ((bx - ax) * t) / d;
          const z = az + ((bz - az) * t) / d;
          if (rand(x, z, 2) !== null) continue;
          setze(n % 7 === 3 && da('gatter') ? 'gatter' : 'holzzaun', { x, y: z, boden: HOFEBENE - 0.1, mass: 1.5, dreh: zu(fx, fz) });
        }
      }
    }
    const mx = (R.x0 + R.x1) / 2;
    const mz = (R.z0 + R.z1) / 2;
    // Hindernisparcours in zwei Reihen, versetzt — groß genug, dass man sie aus dem Kart als Parcours liest.
    for (let i = 0; i < 8; i += 1) setze('cavaletti', { x: mx - 9 + (i % 2) * 15, y: R.z0 + 7 + i * 6.3, boden: HOFEBENE - 0.12, mass: 2.4, dreh: zu(0, 1) });
    for (const [x, z, m, hoch] of [
      [mx - 15, R.z0 + 12, 'pferd', 4],
      [mx + 3, R.z0 + 24, 'pferd', 4],
      [mx - 3, R.z0 + 40, 'pferd', 4],
      [mx + 14, R.z1 - 8, 'pony', 3],
      [mx - 14, R.z1 - 6, 'pony', 3],
    ] as const) {
      setze(m, { x, y: z, boden: HOFEBENE - 0.12, mass: hoch, dreh: r() * 360 });
    }
    setze('traenke', { x: R.x0 + 3, y: mz + 6, boden: HOFEBENE - 0.12, mass: 1.1, dreh: zu(1, 0) });
    setze('futtertrog', { x: R.x0 + 3, y: mz - 6, boden: HOFEBENE - 0.12, mass: 1.1, dreh: zu(1, 0) });
    // Fahnen an den Ecken, Richterstand (Tribüne) außen an der Westseite, Heu an den Außenecken.
    for (const [x, z] of [[R.x0, R.z0], [R.x0, R.z1], [R.x1, R.z0], [R.x1, R.z1]] as const) if (rand(x, z, 2) === null) setze('eckfahne', { x, y: z, boden: HOFEBENE - 0.1, mass: 2.8, dreh: r() * 360 });
    if (da('tribuene')) setze('tribuene', { x: R.x0 - 7, y: mz, boden: HOFEBENE - 0.1, mass: 6, dreh: zu(1, 0) });
    for (const [x, z] of [[R.x0 - 5, R.z0 - 4], [R.x0 - 5, R.z1 + 4]] as const) setze('heuballen_stapel', { x, y: z, boden: HOFEBENE - 0.1, mass: 2.6, dreh: r() * 360 });
    for (let x = R.x0; x <= R.x1; x += 8) for (let z = R.z0; z <= R.z1; z += 8) merke(x, z, 6);
    merke(R.x0 - 7, mz, 8);
  }
  /* Tiere. Höhen etwas über echt (das Kart ist 1,5 hoch, die Scheune 28), damit man sie im Vorbeifahren erkennt. */
  // Streut n Stück in ein Rechteck; `stelle` sortiert aus, was auf Wegen, im Wasser oder in Gebäuden läge.
  const streue = (m: HofModell, n: number, x0: number, x1: number, z0: number, z1: number, hoch: number, rad: number, abstand = rad + 2.5) => {
    for (let i = 0, gesetzt = 0; i < n * 6 && gesetzt < n; i += 1) {
      if (stelle(m, x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), hoch * (0.9 + r() * 0.2), rad, r() * 360, abstand)) gesetzt += 1;
    }
  };
  // Pferdekoppel am Unterstand, Kälber bei den Iglus, Kühe liegend auf der großen Wiese innen im Ring.
  streue('pferd', 3, 344, 380, -85, -20, 2.5, 1.6);
  streue('pony', 2, 344, 380, -85, -20, 1.8, 1.2);
  streue('esel', 2, 344, 380, -85, -20, 1.8, 1.2);
  for (let i = 0; i < 4; i += 1) stelle('kalb', 354 + r() * 4, -148 + i * 9 + r() * 3, 1.5, 1, zu(-1, (r() - 0.5) * 0.6), 2.5);
  streue('kuh_liegend', 14, 170, 295, -150, -40, 1.7, 1.6);
  stelle('traenke', 240, -100, 1.1, 1.8, zu(1, 0.2), 2.5);
  stelle('traenke', 362, -40, 1.1, 1.8, zu(-1, 0), 2.5);
  // Schafe und Ziegen am Hang zwischen den Serpentinen.
  streue('schaf', 14, -310, -205, -165, -25, 1.6, 1.1);
  // Die Ziegen stehen im Modell auf einem Strohballen — die Höhe zählt ihn mit.
  streue('ziege', 4, -230, -195, -170, -120, 2.1, 1.1);
  // Schweine am Misthaufen hinter dem Stall, Hühner um die Hühnermobile.
  streue('sau', 2, 342, 362, -232, -212, 1.2, 1.4);
  for (const [hx, hz] of [[250, -140], [120, -40]] as const) streue('huhn', 6, hx - 9, hx + 9, hz - 9, hz + 9, 0.75, 0.5, 2);
  // Hofhund am Platz, die Katze auf der Holzbank vorm Haus (nur am Boden — es gibt keine Bank).
  stelle('hund', 22, -178, 0.95, 0.8, zu(-1, 0.4), 2.5);
  stelle('katze', -20, -172, 0.55, 0.5, zu(1, 0), 2);
  // Gänse am Teichufer; Enten schwimmen — direkt gesetzt auf die Wasserlinie (`stelle` meidet Wasser).
  for (const [x, z] of [[-94, -12], [-97, -4], [-112, 41], [-150, 43], [-156, 45], [-189, 2]] as const) stelle('gans', x, z, 0.95, 0.6, r() * 360, 2.5);
  for (const [x, z] of [[-122, 2], [-138, 12], [-150, -14], [-160, 20], [-131, -16], [-166, -4], [-145, 26]] as const) {
    if (imWasser(strecke, x, z)) setze('ente', { x, y: z, boden: (strecke.plan.wasser ?? 0) - 0.12, mass: 0.6, dreh: r() * 360 });
  }
  /* Herden direkt hinter den Weidezäunen (Robin, 08.12.2026: Aus dem Kart sah man kaum ein Tier — sie standen
     mitten auf großen Wiesen, 30 und mehr vom Weg). Der Zaun steht bei halb+5, die Tiere ab halb+8: nah genug, um
     sie im Vorbeifahren zu erkennen, weit genug, dass niemand beim Rausrutschen in eine Kuh fährt (Kulisse hat
     keine Wand). Je Gruppe eine Tierart, wie auf einer echten Weide; die Herden stehen vor den Zäunen im Plan,
     damit sie Vorrang haben — die Zaunreihe verliert dadurch nichts, sie liegt 3 davor. Die Höhen liegen rund
     ein Drittel über den Tieren weiter draußen: Beim ersten Bildblatt waren Pferde aus dem Kart 20 Pixel hoch. */
  const herde = (s0: number, s1: number, tiere: readonly (readonly [HofModell, number, number])[], art: Abtastung['art'] = 'weide', weit = 8) => {
    for (let s = s0; s < s1; s += 10 + r() * 6) {
      const q = abtastungBei(strecke, s);
      if (q.art !== art) continue;
      const seite = r() < 0.5 ? -1 : 1;
      const [m, hoch, rad] = tiere[Math.floor(r() * tiere.length)]!;
      for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i += 1) {
        const o = ortAufWeg(strecke, s + (r() - 0.5) * 10, seite * (q.halb + weit + r() * 5));
        stelle(m, o.x, o.z, hoch * (0.9 + r() * 0.2), rad, r() * 360, rad + 2.5);
      }
    }
  };
  // Ostweide: erst Kühe und Kälber (Kälberwiese an den Iglus), dann Pferde, Ponys und Alpakas an der Koppel.
  herde(505, 600, [['kuh_liegend', 2.4, 2], ['kalb', 2.2, 1.3]]);
  herde(600, 685, [['pferd', 3.6, 2], ['pony', 2.6, 1.5], ['esel', 2.6, 1.5], ['alpaka', 3, 1.4]]);
  // Koppelweg (Sand): Pferde, Ponys und Esel hinter den Zäunen — auf der Bahnseite steht schon die Reitbahn.
  herde(680, 830, [['pferd', 3.6, 2], ['pony', 2.6, 1.5], ['esel', 2.6, 1.5]], 'strand');
  // Westweide am Bach: Schafe mit Lämmern, Ziegen, Gänse.
  herde(1600, 1925, [['schaf', 2.1, 1.4], ['schaf', 2.1, 1.4], ['lamm', 1.5, 1], ['ziege', 3, 1.4], ['gans', 1.35, 0.8]]);
  // Hofallee ab dem Start: Hühner hinter den Linden — das Erste, was man sieht, während die Ampel zählt.
  herde(10, 150, [['huhn', 1.15, 0.6], ['huhn', 1.15, 0.6], ['gans', 1.35, 0.8]], 'weg', 8.5);
  /* Rundballen auf den Wiesen innen im Ring. */
  streue('heuballen_rund', 14, 40, 295, -150, 60, 1.9, 1.3, 4);
  /* Zäune an den Weiden: eine Reihe Holzzaun neben dem Weg (Front zur Fahrbahn), alle paar Felder ein Gatter.
     Mit Abstand zum Rand, damit niemand beim Rausrutschen hindurchfährt — Kulisse hat keine Wand. */
  {
    const zaun = fuss.holzzaun;
    if (zaun) {
      const hoch = 1.5;
      // Untergrenze: Ein entartetes Modell (Breite fast 0) hielte sonst den Aufbau in der Schleife fest.
      const lang = Math.max(0.8, zaun.breite * hoch * 0.97);
      let n = 0;
      for (let s = 0; s < L; s += lang) {
        const q = abtastungBei(strecke, s);
        if (q.art !== 'weide' && q.art !== 'strand') continue;
        for (const seite of [-1, 1]) {
          const quer = seite * (q.halb + 5);
          const o = ortAufWeg(strecke, s, quer);
          if (imWasser(strecke, o.x, o.z) || imGebaeude(o.x, o.z, 1) || rand(o.x, o.z, 2) !== null || !frei(o.x, o.z, 0.6)) continue;
          const m: HofModell = n % 9 === 4 && da('gatter') ? 'gatter' : 'holzzaun';
          merke(o.x, o.z, 0.6);
          setze(m, { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.1, mass: hoch, dreh: zu(seite * o.tz, -seite * o.tx) });
          n += 1;
        }
      }
    }
  }
  /* Hecken am Obstgarten-Rückweg, außen am Weg. */
  {
    const hecke = fuss.hecke;
    if (hecke) {
      const hoch = 2.4;
      const lang = Math.max(0.8, hecke.breite * hoch * 0.95);
      for (let s = 0; s < L; s += lang) {
        const o0 = ortAufWeg(strecke, s, 0);
        if (o0.x > -40 || o0.x < -200 || o0.z > -60 || o0.z < -170) continue;
        const q = abtastungBei(strecke, s);
        if (q.art !== 'weg') continue;
        for (const seite of [-1, 1]) {
          const o = ortAufWeg(strecke, s, seite * (q.halb + 4));
          if (rand(o.x, o.z, 2) !== null || !frei(o.x, o.z, 1)) continue;
          merke(o.x, o.z, 1);
          setze('hecke', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.15, mass: hoch, dreh: zu(seite * o.tz, -seite * o.tx) });
        }
      }
    }
  }
  /* Storchennest auf dem Wohnhaus: Das Modell bringt seinen Backsteinschornstein mit, der Fuß versinkt im Dach. */
  if (fuss.storchennest && fuss.bauernhaus) setze('storchennest', { x: -32, y: -186, boden: boden.hoehe(-32, -186) + 12.5, mass: 4, dreh: 30 });

  /* Zweite Runde Tiere und Hofkram (Welle 8/9). Jungtiere neben ihren Alten, Kleinkram dort, wo gearbeitet wird. */
  streue('ferkel', 2, 340, 364, -234, -210, 0.9, 1.2, 2);
  streue('lamm', 5, -310, -205, -165, -25, 1, 0.8);
  for (const [hx, hz] of [[250, -140], [120, -40]] as const) {
    streue('kueken', 2, hx - 7, hx + 7, hz - 7, hz + 7, 0.5, 0.6, 2);
    streue('hahn', 1, hx - 6, hx + 6, hz - 6, hz + 6, 1.05, 0.5, 2);
  }
  streue('kaninchen', 2, -56, -40, -172, -158, 0.7, 0.6, 2);
  streue('alpaka', 3, 60, 130, -150, -100, 2.1, 1.1);
  for (const [x, z] of [[-252, 72], [-288, -40], [-262, 120]] as const) stelle('storch', x, z, 1.8, 0.6, r() * 360, 2.5);
  for (const [x, z] of [[150, 30], [60, -100], [230, 20]] as const) stelle('heuanhaenger', x, z, 3.6, 3.5, r() * 360, 3);
  stelle('milchkannen', 318, -202, 1.6, 1.2, zu(-1, 0), 2);
  stelle('melkschemel', 318, -196, 0.9, 0.6, zu(-1, 0.3), 2);
  stelle('milchkannen', -12, -116, 1.6, 1.2, zu(1, 0), 1.5);
  stelle('kreidetafel', -12, -100, 1.7, 0.8, zu(1, 0), 1.5);
  for (const [x, z] of [[-11, -86], [-11, -112]] as const) stelle('obstkisten', x, z, 1.4, 0.8, zu(1, 0), 1.5);
  streue('obstkisten', 8, -230, -50, -170, -45, 1.3, 0.8, 3);
  stelle('futtertrog', 362, -62, 1.1, 1.5, zu(-1, 0.2), 2.5);
  stelle('futtertrog', 226, -82, 1.1, 1.5, zu(1, 0.4), 2.5);
  streue('cavaletti', 3, 346, 378, -80, -22, 1, 1.4);
  stelle('schubkarre', -50, -210, 1.5, 1.2, zu(1, -0.3), 2);
  stelle('schubkarre', 332, -222, 1.5, 1.2, zu(-1, 0.5), 2);
  stelle('wasserpumpe', -6, -160, 2.4, 1, zu(1, 0), 2);
  streue('blumenbusch', 14, -75, 15, -235, -90, 1.2, 0.9, 2);
  /* Die großen Wiesen innen im Ring und am Westhang waren zwischen Ballen und Kühen leeres Grün (Robin,
     08.12.2026: „Wiesen stellenweise leer“). Blumenbüsche und weitere Rundballen in die Lücken; `stelle` hält
     Abstand zu allem, was schon steht, also füllt das nur, was noch frei ist. */
  streue('blumenbusch', 34, 40, 300, -150, 70, 1.3, 0.9, 3);
  streue('blumenbusch', 14, -310, -205, -165, -25, 1.2, 0.9, 3);
  streue('heuballen_rund', 10, 40, 300, -150, 70, 1.9, 1.3, 4);
  streue('heuballen_rund', 6, -310, -205, -165, -25, 1.8, 1.3, 4);
  // Die Innenwiese von oben (Gleiter, Förderband) blieb trotzdem eine grüne Fläche: Baumgruppen wie Feldgehölze
  // und Rundballen in Reihen, so wie sie nach dem Mähen liegen — eine Reihe liest man von weitem, Streugut nicht.
  for (let g = 0; g < 9; g += 1) {
    const gx = 50 + r() * 240;
    const gz = -140 + r() * 200;
    for (let i = 0, n = 3 + Math.floor(r() * 3); i < n; i += 1) {
      stelle(r() < 0.3 && da('linde') ? 'linde' : 'eiche', gx + (r() - 0.5) * 14, gz + (r() - 0.5) * 14, 8 + r() * 4, 2.6, r() * 360, 4);
    }
  }
  for (let reihe = 0; reihe < 5; reihe += 1) {
    const rx = 60 + r() * 200;
    const rz = -130 + r() * 170;
    const w = r() * Math.PI;
    for (let i = 0; i < 7; i += 1) stelle('heuballen_rund', rx + Math.cos(w) * i * 5, rz + Math.sin(w) * i * 5, 1.9, 1.2, (w * 180) / Math.PI + 90, 3);
  }
  /* Schilf am Ufer von Teich und Bach: entlang jeder Uferkante, ein Stück nach außen gerückt (`stelle` meidet Wasser). */
  if (da('schilf')) {
    for (const see of strecke.seen) {
      const mx = see.reduce((a, p) => a + p.x, 0) / see.length;
      const mz = see.reduce((a, p) => a + p.z, 0) / see.length;
      for (let i = 0; i < see.length; i += 1) {
        const a = see[i]!;
        const b = see[(i + 1) % see.length]!;
        const lang = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = 0; t < lang; t += 4.5) {
          const x = a.x + ((b.x - a.x) * t) / lang;
          const z = a.z + ((b.z - a.z) * t) / lang;
          // Nach außen: weg vom Schwerpunkt. Beim langen, schmalen Bach zeigt das quer zum Lauf — genau richtig.
          const d = Math.hypot(x - mx, z - mz) || 1;
          stelle('schilf', x + ((x - mx) / d) * 1.4, z + ((z - mz) / d) * 1.4, 1.8 + r() * 0.6, 0.7, r() * 360, 2);
        }
      }
    }
  }

  /* Obstgarten: Reihen von Bäumen beidseits des Wegs im Westen. */
  for (let x = -230; x < -40; x += 12) {
    for (let z = -170; z < -40; z += 12) {
      stelle(da('apfelbaum') ? 'apfelbaum' : 'eiche', x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, 6.5 + r() * 2, 2.4, r() * 360, 4);
    }
  }
  /* Maisfeld: dichte Maiswand beidseits des Maiswegs — Blöcke aus dem Mais-Modell, in Reihen leicht versetzt,
     damit keine Kante durchläuft. Ohne das Modell Sonnenblumen wie vorher. */
  const maisBreit = fuss.mais ? fuss.mais.breite : 0;
  for (let s = 0; s < L; s += maisBreit ? 3.4 * maisBreit : 2.6) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'feld') continue;
    for (const seite of [-1, 1]) {
      // Vier Reihen genügen: Dahinter sieht man aus dem Kart nur noch Kolben, und jede Reihe kostet ~180 Blöcke.
      for (let reihe = 0; reihe < 4; reihe += 1) {
        const o = ortAufWeg(strecke, s + (reihe % 2) * 1.6, seite * (q.halb + 2.6 + reihe * (maisBreit ? 3.2 : 2.4)));
        if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 2)) continue;
        if (maisBreit) setze('mais', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.15, mass: 3.6 + r() * 0.6, dreh: zu(o.tx, o.tz) + (r() - 0.5) * 16 });
        else setze('sonnenblumen', { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.1, mass: 3.4 + r() * 0.8, dreh: r() * 360 });
      }
    }
  }
  /* Heuballen und Wagen rund um Hof und Weiden. */
  // 380 Versuche statt 260: Am Wegrand blieb sonst über weite Strecken nur Gras (Wiesen-Nachzug 08.12.2026).
  for (let n = 0; n < 380; n += 1) {
    const s = r() * L;
    const q = abtastungBei(strecke, s);
    if (q.art === 'gleiter' || q.art === 'bruecke' || q.art === 'scheune' || q.art === 'kante') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 5 + r() * 14));
    const wahl = r();
    const m: Modell = wahl < 0.35 ? 'heu' : wahl < 0.45 ? 'karren' : wahl < 0.55 ? 'kisten' : wahl < 0.62 ? 'faesser' : wahl < 0.72 ? 'blumen' : wahl < 0.8 ? 'tanne' : 'eiche';
    const hoch = m === 'heu' ? 2.2 : m === 'eiche' ? 9 + r() * 3 : m === 'tanne' ? 10 + r() * 4 : m === 'blumen' ? 1.4 : 2.4;
    // Blumen vom Hof-Satz, sobald der Blumenbusch da ist — die Burghof-Blumen wirken daneben flach.
    const wahlM: Modell | HofModell = m === 'blumen' && da('blumenbusch') ? 'blumenbusch' : m;
    stelle(wahlM, o.x, o.z, wahlM === 'blumenbusch' ? 1.2 : hoch, m === 'eiche' || m === 'tanne' ? 2.6 : 1.6, zu(-seite * o.tz, seite * o.tx));
  }
  /* Lückenfüller: Zufällige Gruppen landen gern dort, wo ohnehin schon etwas steht, und lassen sichtbare Flächen
     leer (Bildblatt 08.12.2026: die Wiese am Strandweg). Hier wird entlang der Strecke gesucht, wo im Umkreis von 7
     noch gar nichts steht, und genau dort eine Gruppe gesetzt — Feldgehölz, Ballenreihe, Blumeninsel oder Schober.
     Vor dem Wald, damit der die Lücken nicht schon besetzt; in Gebäuden, auf Wasser und auf Plätzen sortiert
     `stelle` weiter selbst aus. */
  const gruppe = (x: number, z: number, weide = false) => {
    const wahl = r();
    if (weide && wahl < 0.35) {
      const [m, hoch, rad] = r() < 0.65 ? (['kuh_liegend', 2.2, 1.8] as const) : (['pferd', 3.2, 1.8] as const);
      for (let i = 0, k = 2 + Math.floor(r() * 3); i < k; i += 1) stelle(m, x + (r() - 0.5) * 9, z + (r() - 0.5) * 9, hoch * (0.9 + r() * 0.2), rad, r() * 360, 3);
    } else if (wahl < (weide ? 0.6 : 0.4)) {
      for (let i = 0, k = 2 + Math.floor(r() * 3); i < k; i += 1) stelle(r() < 0.3 && da('linde') ? 'linde' : 'eiche', x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 8 + r() * 4, 2.6, r() * 360, 4);
    } else if (wahl < (weide ? 0.78 : 0.65)) {
      const w = r() * Math.PI;
      for (let i = 0; i < 4; i += 1) stelle('heuballen_rund', x + Math.cos(w) * i * 4.5, z + Math.sin(w) * i * 4.5, 1.9, 1.2, (w * 180) / Math.PI + 90, 3);
    } else if (wahl < (weide ? 0.92 : 0.85)) {
      for (let i = 0; i < 4; i += 1) stelle('blumenbusch', x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 1.3 + r() * 0.3, 0.9, r() * 360, 3);
    } else {
      stelle('heuschober', x, z, 4.5, 2.2, r() * 360, 3);
    }
  };
  /* Hinterland hinter Stall und Koppeln (Robin, 08.12.2026: „aus der Scheune raus … nach hinten raus zu leer …
     wenigstens einen Grenzzaun“). Ein Holzzaun mit Gattern markiert die Hofgrenze im Osten und hinter dem Stall;
     dahinter Nachbarweiden mit Kühen und Pferden, Feldgehölze, Ballenreihen. Die Flächen liegen über 45 von der
     Strecke — der Lückenfüller darunter erreicht sie nicht. */
  {
    const zaunReihe = (ax: number, az: number, bx: number, bz: number, fx: number, fz: number) => {
      if (!fuss.holzzaun) return;
      const lang = Math.max(0.8, fuss.holzzaun.breite * 1.5 * 0.97);
      const d = Math.hypot(bx - ax, bz - az);
      let n = 0;
      for (let t = 0; t < d; t += lang) {
        const x = ax + ((bx - ax) * t) / d;
        const z = az + ((bz - az) * t) / d;
        if (imWasser(strecke, x, z) || imGebaeude(x, z, 1) || rand(x, z, 3) !== null || !frei(x, z, 0.6)) continue;
        merke(x, z, 0.6);
        setze(n % 11 === 5 && da('gatter') ? 'gatter' : 'holzzaun', { x, y: z, boden: boden.hoehe(x, z) - 0.1, mass: 1.5, dreh: zu(fx, fz) });
        n += 1;
      }
    };
    zaunReihe(392, -250, 392, 110, -1, 0);
    zaunReihe(170, -250, 392, -250, 0, 1);
    for (let x = 402; x < 480; x += 13) for (let z = -300; z < 110; z += 13) gruppe(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, true);
    for (let x = 170; x < 392; x += 13) for (let z = -320; z < -258; z += 13) gruppe(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, true);
  }
  for (let n = 0; n < 700; n += 1) {
    const s = r() * L;
    const q = abtastungBei(strecke, s);
    if (q.art === 'gleiter' || q.art === 'bruecke' || q.art === 'scheune' || q.art === 'kante') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 12 + r() * 33));
    if (!frei(o.x, o.z, 7) || imWasser(strecke, o.x, o.z)) continue;
    gruppe(o.x, o.z);
  }
  /* Rundum Wald auf den Hügeln: verdeckt den Horizont. */
  for (let n = 0; n < 900; n += 1) {
    const s = r() * L;
    const q = abtastungBei(strecke, s);
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 45 + r() * 80));
    stelle(r() < 0.6 ? 'tanne' : 'eiche', o.x, o.z, 11 + r() * 6, 2.8, r() * 360, 30);
  }
  /* Fußballplatz: Tribüne an der Längsseite (Osten), Zuschauer kommen später. */
  stelle('tribuene', FUSSBALLPLATZ.x + FUSSBALLPLATZ.breite / 2 + 7, FUSSBALLPLATZ.z - 18, 6, 6, 270, 8);
  stelle('tribuene', FUSSBALLPLATZ.x + FUSSBALLPLATZ.breite / 2 + 7, FUSSBALLPLATZ.z + 18, 6, 6, 270, 8);
  /* Scheune und Stall innen (Robin, 08.12.2026: „nur so ein bisschen Wände und … innen keine Einrichtung“).
     `stelle` meidet Gebäude, darum hier direkt gesetzt. Der Abstand zur Fahrbahn wird je Stockwerk gemessen:
     Unter dem ganzen Heuboden läuft die Remise (Nebenweg), ein Abstand in der Fläche hielte oben alles fern. */
  {
    const S = BERGSCHEUNE;
    const K = KUHSTALL;
    const randOben = naechsteAller(strecke, (q) => q.y > S.boden - 1);
    const randUnten = naechsteAller(strecke, (q) => q.y < HOFEBENE + 1);
    // Eigene Belegung je Stockwerk: Mit der gemeinsamen (flächigen) Liste blockierten die Ballen oben die Remise
    // darunter, und sie blieb leer.
    const stock = { oben: [] as { x: number; z: number; r: number }[], unten: [] as { x: number; z: number; r: number }[] };
    const innen = (m: Modell | HofModell, x: number, z: number, y: number, hoch: number, rad: number, dreh: number) => {
      const liste = y > HOFEBENE + 2 ? stock.oben : stock.unten;
      if (!da(m) || !liste.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2)) return false;
      liste.push({ x, z, r: rad });
      setze(m, { x, y: z, boden: y, mass: hoch, dreh });
      return true;
    };
    const inScheune = (x: number, z: number, rad: number) => x > S.x0 + 1.5 + rad && x < LUKE_X - 2 - rad && Math.abs(z - S.z) < S.breit / 2 - 1 - rad;
    // Heuboden: echte Ballen statt der gelben Kästen als Bande (gleiche Lage: halb+1,3, zwei Lagen im Wechsel).
    const ballen = fuss.heu;
    if (ballen) {
      for (let i = 0; i < strecke.proben.length; i += 5) {
        const q = strecke.proben[i]!;
        if (q.art !== 'scheune' || q.y < S.boden - 0.5 || q.x > LUKE_X - 2) continue;
        for (const sg of [-1, 1]) {
          const quer = sg * (q.halb + 1.4);
          const x = q.x - q.tz * quer;
          const z = q.z + q.tx * quer;
          if (Math.abs(z - S.z) > S.breit / 2 - 1.2) continue;
          setze('heu', { x, y: z, boden: q.y - 0.05, mass: 1.7, dreh: zu(q.tx, q.tz) + 90 + (r() - 0.5) * 10 });
          if (i % 10 === 0) setze('heu', { x: x - q.tz * sg * 0.5, y: z + q.tx * sg * 0.5, boden: q.y + 1.5, mass: 1.6, dreh: zu(q.tx, q.tz) + 90 + (r() - 0.5) * 16 });
          stock.oben.push({ x, z, r: 1.2 });
        }
      }
    }
    // Dahinter, was auf einem Heuboden steht: Ballenstapel, ein alter Traktor, Wagen, Fässer, Kisten, Holz.
    const oben: readonly (readonly [Modell | HofModell, number, number])[] = [
      ['heuballen_stapel', 3.2, 2.3], ['heuballen_stapel', 3.2, 2.3], ['heuballen_rund', 1.9, 1.3], ['karren', 2.4, 1.6],
      ['faesser', 2.2, 1.5], ['kisten', 2.2, 1.5], ['holzstapel', 2.6, 1.7], ['schubkarre', 1.5, 1.1], ['milchkannen', 1.5, 1.1],
    ];
    let traktorOben = false;
    for (let i = 0; i < strecke.proben.length; i += 4) {
      const q = strecke.proben[i]!;
      if (q.art !== 'scheune' || q.y < S.boden - 0.5 || q.x > LUKE_X - 3) continue;
      for (const sg of [-1, 1]) {
        const quer = sg * (q.halb + 3.6 + r() * 3.5);
        const x = q.x - q.tz * quer;
        const z = q.z + q.tx * quer;
        const [m, hoch, rad] = !traktorOben && q.x > S.x0 + 30 ? (['traktor', 3.4, 2.8] as const) : oben[Math.floor(r() * oben.length)]!;
        if (!inScheune(x, z, rad) || randOben(x, z, rad + 1.8) !== null) continue;
        if (innen(m, x, z, S.boden - 0.05, hoch, rad, zu(q.tx, q.tz) + (r() - 0.5) * 70) && m === 'traktor') traktorOben = true;
      }
    }
    // Remise unter dem Heuboden: Maschinen und Gerät, niedrig genug für die Decke (Unterkante DECK_UNTEN).
    const unten: readonly (readonly [Modell | HofModell, number, number])[] = [
      ['traktor', 3.6, 3], ['heuanhaenger', 3.6, 3.5], ['karren', 2.4, 1.6], ['faesser', 2.2, 1.5], ['kisten', 2.2, 1.5],
      ['holzstapel', 2.6, 1.7], ['schubkarre', 1.5, 1.1], ['heuballen_stapel', 3.2, 2.3], ['milchkannen', 1.5, 1.1],
    ];
    for (let x = S.x0 + 5; x < LUKE_X - 4; x += 6.5) {
      for (let z = S.z - S.breit / 2 + 2.5; z < S.z + S.breit / 2 - 2.5; z += 5.5) {
        const [m, hoch, rad] = unten[Math.floor(r() * unten.length)]!;
        const px = x + (r() - 0.5) * 2;
        const pz = z + (r() - 0.5) * 2;
        if (!inScheune(px, pz, rad) || randUnten(px, pz, rad + 2.2) !== null || r() < 0.25) continue;
        innen(m, px, pz, HOFEBENE - 0.08, hoch, rad, r() < 0.5 ? 0 : 180);
      }
    }
    // Kuhstall: Kühe liegen hinter dem Fressgitter, schräg zum Futtergang (die Bucht ist nur ~2,3 tief, quer passt
    // keine Kuh hinein). Dazwischen ab und zu ein Kalb und eine Lücke.
    for (let i = 0; i < strecke.proben.length; i += 4) {
      const q = strecke.proben[i]!;
      if (q.art !== 'scheune' || q.y > HOFEBENE + 0.5 || q.x < K.x0 + 3 || q.x > K.x1 - 3) continue;
      for (const sg of [-1, 1]) {
        if (r() < 0.22) continue;
        const quer = sg * (q.halb + 0.6 + 1.15);
        const x = q.x - q.tz * quer;
        const z = q.z + q.tx * quer;
        if (Math.abs(z - K.z) > K.breit / 2 - 0.9) continue;
        const laengs = r() < 0.5 ? -1 : 1;
        const fx = sg * q.tz * 0.85 + q.tx * 0.55 * laengs;
        const fz = -sg * q.tx * 0.85 + q.tz * 0.55 * laengs;
        const kalb = r() < 0.2;
        innen(kalb ? 'kalb' : 'kuh_liegend', x, z, q.y - 0.02, kalb ? 1.3 : 1.35, 1.1, zu(fx, fz));
      }
    }
  }
  /* Wandschmuck (Robin, 08.12.2026: „Dekorationen an der Scheunenwand … irgendwas, was da hängt, dass da noch ein
     bisschen Leben reinkommt“). Die Teile sind flach gebaut und hängen mit der Rückseite an der Wand: Front zeigt
     in die Wandnormale, der Mittelpunkt sitzt eine halbe Modelltiefe davor. Am meisten sieht man beim Fahren die
     Heubodenwände (über den Ballen), die lange Stallgasse und den Westgiebel an Rampe und Remise. */
  {
    const S = BERGSCHEUNE;
    const K = KUHSTALL;
    const W = WAND_DICKE / 2 + 0.04;
    const haenge = (m: HofModell, x: number, z: number, y: number, hoch: number, nx: number, nz: number) => {
      const f = fuss[m];
      if (!f) return;
      const ab = W + (f.tiefe * hoch) / 2;
      setze(m, { x: x + nx * ab, y: z + nz * ab, boden: y, mass: hoch, dreh: zu(nx, nz) });
    };
    // Reihum, damit nebeneinander nie zweimal dasselbe hängt; Höhe = Modellhöhe in Einheiten (Kuh liegend ~1,35).
    // Erstes Bild (08.12.): in Wagenradgröße wirkten sie aus dem Kart wie Briefmarken — darum gut anderthalbfach.
    const reihe: readonly (readonly [HofModell, number])[] = [['wagenrad', 3.2], ['wandlaterne', 2.2], ['werkzeugbrett', 3.4], ['kranz', 2.2], ['kummet', 2.8], ['wandlaterne', 2.2]];
    let n = 0;
    const naechstes = () => reihe[n++ % reihe.length]!;
    const frei = (x: number, liste: readonly number[]) => liste.every((v) => Math.abs(v - x) > 4.5);
    // Heuboden innen, beide Längswände: über der Ballenbande (zwei Lagen enden bei ~3,3 über dem Boden).
    for (const [z, nz] of [[S.z - S.breit / 2, 1], [S.z + S.breit / 2, -1]] as const) {
      for (let x = S.x0 + 5 + (nz > 0 ? 0 : 3); x < LUKE_X - 3; x += 6.5) {
        const [m, hoch] = naechstes();
        haenge(m, x, z, S.boden + 3.6, Math.min(hoch, 3.4), 0, nz);
      }
    }
    // Remise darunter: Laternen und Werkzeug an den Steinwänden (Decke bei DECK_UNTEN, also niedriger hängen).
    for (const [z, nz] of [[S.z - S.breit / 2, 1], [S.z + S.breit / 2, -1]] as const) {
      for (let i = 0, x = S.x0 + 9; x < LUKE_X - 6; i += 1, x += 13) {
        if (i % 2 === 0) haenge('wandlaterne', x, z, HOFEBENE + 2.4, 2, 0, nz);
        else haenge('werkzeugbrett', x, z, HOFEBENE + 1.4, 3, 0, nz);
      }
    }
    // Kuhstall innen: Holz beginnt bei HOFEBENE + 2,2 — der Schmuck hängt darüber, über den liegenden Kühen.
    // Die beiden Schilder (siehe `schilder`) bekommen ihren Platz frei.
    const schildX = schilder(strecke).filter((s) => s.x > K.x0 && s.x < K.x1).map((s) => s.x);
    for (const [z, nz] of [[K.z - K.breit / 2, 1], [K.z + K.breit / 2, -1]] as const) {
      for (let x = K.x0 + 4 + (nz > 0 ? 0 : 3.2); x < K.x1 - 3; x += 6.5) {
        if (!frei(x, schildX)) continue;
        const [m, hoch] = naechstes();
        haenge(m, x, z, HOFEBENE + 2.6, Math.min(hoch, 3), 0, nz);
      }
    }
    // Westgiebel außen: Laternen neben dem Remisentor (darüber hängt das Milchschild), Blumenkästen und Räder an
    // der Südwand zum Hofplatz.
    const rem = querschnitt(strecke.nebenwege[0]?.proben ?? [], S.x0, HOFEBENE);
    for (const sg of [-1, 1]) {
      const z = rem.z + sg * (rem.halb + 2.6);
      if (Math.abs(z - S.z) < S.breit / 2 - 1.2) haenge('wandlaterne', S.x0, z, HOFEBENE + 3, 2.2, -1, 0);
    }
    for (let i = 0, x = S.x0 + 5; x < K.x1 - 3; i += 1, x += 8) {
      const z = x < S.x1 ? S.z + S.breit / 2 : K.z + K.breit / 2;
      if (x > S.x1 - 3 && x < S.x1 + 3) continue;
      if (i % 3 === 1) haenge('wagenrad', x, z, HOFEBENE + 0.6, 3.2, 0, 1);
      else haenge('blumenkasten', x, z, HOFEBENE + 3.2, 1.5, 0, 1);
    }
  }
  /* Vogelscheuche an der Maisgabelung, Wegweiser an den Abschnitten. */
  if (!stelle('hofscheuche', 260, 72, 3.8, 1.5, 180, 3)) stelle('vogelscheuche', 260, 72, 3.5, 1.5, 180, 3);
  stelle('hofscheuche', 160, 74, 3.8, 1.5, 200, 3);
  return plan;
}

export function Hofwelt({ strecke }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const kart = useModelle(WUENSCHE_KART, '/kart');
  const hof = useModelle(WUENSCHE_HOF, '/kart/hof');
  const boden = useMemo(() => hofbodenVon(strecke), [strecke]);
  const modelle = useMemo((): Record<string, Object3D> => ({ ...ohneHd(kart.modelle), ...ohneHd(hof.modelle) }), [kart.modelle, hof.modelle]);
  const plan = useMemo(() => {
    if (!kart.fertig || !hof.fertig) return null;
    const fuss: Partial<Record<Modell | HofModell, Fuss>> = {};
    for (const m of [...KART, ...HOF]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss, boden);
  }, [kart.fertig, hof.fertig, modelle, strecke, boden]);
  return (
    <group>
      <Boden boden={boden} />
      <Gebaeude strecke={strecke} ballen={!!plan?.heu?.length} />
      <Fussballrasen strecke={strecke} />
      <Schilder strecke={strecke} />
      {/* Die gebauten Zylinder nur, bis das Silo-Modell geladen ist (oder wenn es fehlt). */}
      {!modelle.silos && <Silos />}
      {plan &&
        Object.entries(plan).map(([name, teile]) => {
          const modell = modelle[name];
          if (!modell || !teile || teile.length === 0) return null;
          const fern = MIT_FERN.has(name) ? modelle[`${name}_fern`] : undefined;
          return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={QUALITAET.sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} lebendig={LEBENDIG[name]} />;
        })}
    </group>
  );
}

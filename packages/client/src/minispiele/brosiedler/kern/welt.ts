/**
 * Brosiedler-Kern: der Archipel aus einer Saat.
 *
 * Die Karte ist 256 × 256 Felder groß (Robin, 29.11.2026: Auf den Inseln
 * sollen später große Siedlungen stehen). Die vier Startinseln liegen als
 * Raute fest — links (Spieler), rechts, oben, unten —, jede mit rund 80
 * Feldern Durchmesser (gut 70 × 70 Bauland), flach, mit Obst, Lehm und Wald.
 * So beginnt niemand mit einer schlechteren Insel, und die Startinseln liegen
 * so weit wie möglich auseinander. Ohne Bots bleiben die drei anderen als
 * freie große Inseln.
 *
 * Die übrigen 6–10 Inseln (insgesamt 10–14) werden in die Lücken gewürfelt:
 * groß 50–80, mittel 30–45, klein 15–25 Felder Durchmesser, mit mindestens
 * sechs Feldern Fahrwasser zu jeder Nachbarinsel. Passt eine nicht mehr,
 * wird sie eine Klasse kleiner versucht — eine feste Zellenaufteilung wie in
 * der ersten Fassung hätte die großen Inseln nicht untergebracht.
 *
 * Klima nach der Lage: oberes Drittel Nord, Mitte, unteres Drittel Süd.
 * Gelände wie in der Insel-Probe: Wertrauschen minus Abstand zur Mitte, die
 * Schwellen für Strand, Wiese, Hügel und Berg sind dieselben.
 */

import type { Fruchtbarkeit, Inselgroesse, Klima } from './katalog';
import { BERG, HUEGEL, STRAND, WAREN, WASSER, WIESE } from './katalog';
import { zufallsquelle } from './raster';
import type { Insel, Karte, Lager } from './typen';

export const BREITE = 256;
export const HOEHE = 256;
/** Fahrwasser zwischen zwei Inseln mindestens. */
const ABSTAND = 6;
/** Bis zu diesem Vielfachen des Radius kann Land liegen (Rauschen am Ufer). */
const RANDFAKTOR = 1.1;

const NAMEN = [
  'Brauland',
  'Hopfenau',
  'Nebelholm',
  'Sonnwend',
  'Eichwall',
  'Möwenstein',
  'Rabenfels',
  'Lindenhof',
  'Krähenwiek',
  'Silberwatt',
  'Bernsteinau',
  'Sturmeck',
  'Kieselbucht',
  'Tannenrück',
  'Muschelkamp',
  'Fuchsgrund',
];

/** Durchmesser in Feldern (von–bis) je Größe. */
const DURCHMESSER: Record<Inselgroesse, [number, number]> = {
  klein: [15, 25],
  mittel: [30, 45],
  gross: [50, 80],
};
const START_DURCHMESSER = 80;

export function leeresLager(): Lager {
  const l = {} as Lager;
  for (const w of WAREN) l[w] = 0;
  return l;
}

function wertRauschen(zufall: () => number, zelle: number): (x: number, y: number) => number {
  const n = Math.ceil(BREITE / zelle) + 2;
  const gitter = Array.from({ length: n * n }, () => zufall());
  const glatt = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = x / zelle;
    const gy = y / zelle;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = glatt(gx - x0);
    const ty = glatt(gy - y0);
    const w = (a: number, b: number) => gitter[(b % n) * n + (a % n)];
    const oben = w(x0, y0) * (1 - tx) + w(x0 + 1, y0) * tx;
    const unten = w(x0, y0 + 1) * (1 - tx) + w(x0 + 1, y0 + 1) * tx;
    return oben * (1 - ty) + unten * ty;
  };
}

function mische<T>(liste: T[], zufall: () => number): T[] {
  const r = liste.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

interface Plan {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  klima: Klima;
  groesse: Inselgroesse;
  start: boolean;
  bergig: boolean;
}

export interface Welt {
  karte: Karte;
  inseln: Insel[];
  /** Insel-Ids der Startinseln: [Spieler, Bot 1, Bot 2, Bot 3]. */
  startinseln: number[];
}

function klimaVon(y: number): Klima {
  return y < HOEHE / 3 ? 'nord' : y < (HOEHE * 2) / 3 ? 'mitte' : 'sued';
}

export function erzeugeWelt(saat: number): Welt {
  const z = zufallsquelle(saat);
  const grob = wertRauschen(z, 16);
  const fein = wertRauschen(z, 6);
  const wald = wertRauschen(z, 7);

  // --- Wo liegen die Inseln? -----------------------------------------------
  const plaene: Plan[] = [];
  const reichweite = (p: Plan) => Math.max(p.rx, p.ry) * RANDFAKTOR;
  const passt = (p: Plan) => {
    const r = reichweite(p);
    if (p.cx - r < 3 || p.cy - r < 3 || p.cx + r > BREITE - 3 || p.cy + r > HOEHE - 3) return false;
    return plaene.every((q) => Math.hypot(p.cx - q.cx, p.cy - q.cy) >= r + reichweite(q) + ABSTAND);
  };
  const startorte: [number, number][] = [
    [48, 128],
    [208, 128],
    [128, 48],
    [128, 208],
  ];
  for (const [x, y] of startorte) {
    const r = START_DURCHMESSER / 2;
    plaene.push({
      cx: x + (z() * 2 - 1) * 2,
      cy: y + (z() * 2 - 1) * 2,
      rx: r * (0.95 + z() * 0.05),
      ry: r * (0.95 + z() * 0.05),
      klima: klimaVon(y),
      groesse: 'gross',
      start: true,
      bergig: false,
    });
  }
  const andere = 6 + Math.floor(z() * 5); // 6–10, zusammen 10–14
  const klassen: Inselgroesse[] = ['klein', 'mittel', 'gross'];
  for (let nr = 0; nr < andere; nr++) {
    const w = z();
    let klasse = w < 0.3 ? 2 : w < 0.7 ? 1 : 0;
    // Die ersten beiden gehen in den Süden und den Norden: Wein wächst nur im
    // Süden, und eine Karte ohne Nordinsel wirkt einseitig.
    const band: [number, number] = nr === 0 ? [(HOEHE * 2) / 3, HOEHE] : nr === 1 ? [0, HOEHE / 3] : [0, HOEHE];
    let gesetzt = false;
    while (!gesetzt && klasse >= 0) {
      const [dmin, dmax] = DURCHMESSER[klassen[klasse]];
      for (let versuch = 0; versuch < 250 && !gesetzt; versuch++) {
        const r = (dmin + z() * (dmax - dmin)) / 2;
        const p: Plan = {
          cx: z() * BREITE,
          cy: band[0] + z() * (band[1] - band[0]),
          rx: r * (0.9 + z() * 0.2),
          ry: r * (0.9 + z() * 0.2),
          klima: 'mitte',
          groesse: klassen[klasse],
          start: false,
          bergig: z() < 0.55,
        };
        if (!passt(p)) continue;
        p.klima = klimaVon(p.cy);
        plaene.push(p);
        gesetzt = true;
      }
      klasse -= 1;
    }
  }
  // Mindestens zwei Berginseln für Erz und Gold.
  let bergige = plaene.filter((p) => p.bergig).length;
  for (const p of plaene) {
    if (bergige >= 2) break;
    if (!p.start && !p.bergig) {
      p.bergig = true;
      bergige += 1;
    }
  }

  // --- Gelände --------------------------------------------------------------
  const n = BREITE * HOEHE;
  const boden = new Uint8Array(n); // alles Wasser
  const stufe = new Uint8Array(n);
  const inselNr = new Int16Array(n).fill(-1);

  plaene.forEach((p, id) => {
    const r = Math.min(p.rx, p.ry);
    const kuppen: { x: number; y: number; r: number }[] = [];
    if (p.bergig) {
      const zahl = p.groesse === 'gross' ? 3 : p.groesse === 'mittel' ? 2 : 1;
      for (let b = 0; b < zahl; b++) {
        const winkel = z() * Math.PI * 2;
        const abstand = z() * 0.45;
        kuppen.push({
          x: p.cx + Math.cos(winkel) * p.rx * abstand,
          y: p.cy + Math.sin(winkel) * p.ry * abstand,
          r: Math.max(3, r * (0.22 + z() * 0.1)),
        });
      }
    }
    const rr = reichweite(p);
    const xa = Math.max(1, Math.floor(p.cx - rr));
    const xb = Math.min(BREITE - 2, Math.ceil(p.cx + rr));
    const ya = Math.max(1, Math.floor(p.cy - rr));
    const yb = Math.min(HOEHE - 2, Math.ceil(p.cy + rr));
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const dx = (x + 0.5 - p.cx) / p.rx;
        const dy = (y + 0.5 - p.cy) / p.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > RANDFAKTOR * RANDFAKTOR) continue;
        let h = 0.38 + (grob(x, y) - 0.5) * 0.3 + (fein(x, y) - 0.5) * 0.15 - d2 * 0.26;
        if (p.bergig) {
          for (const b of kuppen) {
            const db = Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) / b.r;
            h += 0.42 * Math.exp(-db * db);
          }
        } else {
          // Startinseln bleiben flach, damit der Anfang nicht am Gelände hängt.
          h = Math.min(h, p.start ? 0.49 : 0.58);
        }
        const i = y * BREITE + x;
        const b = h < 0.12 ? WASSER : h < 0.19 ? STRAND : h < 0.5 ? WIESE : h < 0.6 ? HUEGEL : BERG;
        boden[i] = b;
        if (b !== WASSER) inselNr[i] = id;
        stufe[i] = b === BERG ? Math.min(4, Math.floor((h - 0.6) * 22)) : 0;
      }
    }
  });

  // Je Insel nur das größte zusammenhängende Landstück — abgerissene
  // Inselchen wären Land ohne Kontor-Zugang und verwirrten den Spieler.
  const teilNr = new Int32Array(n).fill(-1);
  const groessen: number[] = [];
  const besterTeil = new Map<number, number>();
  const stapel: number[] = [];
  for (let i = 0; i < n; i++) {
    if (inselNr[i] < 0 || teilNr[i] >= 0) continue;
    const id = inselNr[i];
    const nr = groessen.length;
    let zahl = 0;
    stapel.length = 0;
    stapel.push(i);
    teilNr[i] = nr;
    while (stapel.length) {
      const j = stapel.pop()!;
      zahl += 1;
      const x = j % BREITE;
      const nb = [x > 0 ? j - 1 : -1, x < BREITE - 1 ? j + 1 : -1, j - BREITE, j + BREITE];
      for (const m of nb) {
        if (m < 0 || m >= n || inselNr[m] !== id || teilNr[m] >= 0) continue;
        teilNr[m] = nr;
        stapel.push(m);
      }
    }
    groessen.push(zahl);
    const alt = besterTeil.get(id);
    if (alt === undefined || groessen[alt] < zahl) besterTeil.set(id, nr);
  }
  for (let i = 0; i < n; i++) {
    if (inselNr[i] >= 0 && besterTeil.get(inselNr[i]) !== teilNr[i]) {
      inselNr[i] = -1;
      boden[i] = WASSER;
      stufe[i] = 0;
    }
  }

  // Binnenseen werden Wiese: Alles Wasser soll vom Meer aus erreichbar sein,
  // sonst gäbe es Ufer, an denen ein Kontor stünde, das kein Schiff erreicht.
  const meer = new Uint8Array(n);
  stapel.length = 0;
  for (let x = 0; x < BREITE; x++) stapel.push(x, (HOEHE - 1) * BREITE + x);
  for (let y = 0; y < HOEHE; y++) stapel.push(y * BREITE, y * BREITE + BREITE - 1);
  while (stapel.length) {
    const i = stapel.pop()!;
    if (meer[i] || boden[i] !== WASSER) continue;
    meer[i] = 1;
    const x = i % BREITE;
    if (x > 0) stapel.push(i - 1);
    if (x < BREITE - 1) stapel.push(i + 1);
    if (i >= BREITE) stapel.push(i - BREITE);
    if (i < n - BREITE) stapel.push(i + BREITE);
  }
  for (let i = 0; i < n; i++) {
    if (boden[i] !== WASSER || meer[i]) continue;
    // Ein See liegt ganz in einer Insel: Die nächste Landzelle links davon gehört dazu.
    let j = i;
    while (j % BREITE > 0 && inselNr[j] < 0) j -= 1;
    boden[i] = WIESE;
    inselNr[i] = Math.max(0, inselNr[j]);
  }

  // Bäume auf Wiese und Hügel, wo das Waldrauschen hoch ist (wie in der Probe).
  const baum = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (boden[i] !== WIESE && boden[i] !== HUEGEL) continue;
    const x = i % BREITE;
    const y = (i - x) / BREITE;
    if (wald(x, y) > 0.56 && z() < 0.75) baum[i] = 1;
  }

  // --- Inseln ---------------------------------------------------------------
  const namen = mische(NAMEN, z);
  const kennzahlen = plaene.map(() => ({ x0: BREITE, y0: HOEHE, x1: -1, y1: -1, felder: 0, sx: 0, sy: 0, berg: 0 }));
  for (let i = 0; i < n; i++) {
    const id = inselNr[i];
    if (id < 0) continue;
    const kz = kennzahlen[id];
    const x = i % BREITE;
    const y = (i - x) / BREITE;
    kz.felder += 1;
    kz.sx += x;
    kz.sy += y;
    if (boden[i] === BERG) kz.berg += 1;
    if (x < kz.x0) kz.x0 = x;
    if (y < kz.y0) kz.y0 = y;
    if (x > kz.x1) kz.x1 = x;
    if (y > kz.y1) kz.y1 = y;
  }
  const inseln: Insel[] = plaene.map((p, id) => {
    const kz = kennzahlen[id];
    return {
      id,
      name: namen[id % namen.length],
      klima: p.klima,
      groesse: p.groesse,
      fruchtbarkeiten: [],
      x0: kz.x0,
      y0: kz.y0,
      x1: kz.x1,
      y1: kz.y1,
      mitteX: kz.felder ? kz.sx / kz.felder : p.cx,
      mitteY: kz.felder ? kz.sy / kz.felder : p.cy,
      felder: kz.felder,
      startinsel: p.start,
      besitzer: -1,
      lager: leeresLager(),
      mangelSeit: {},
      erobertAm: -1,
    };
  });

  // --- Fruchtbarkeiten --------------------------------------------------------
  const mitBerg = (id: number) => kennzahlen[id].berg >= 6;
  for (const insel of inseln) if (insel.startinsel) insel.fruchtbarkeiten = ['lehm', 'obst'];
  const fremde = inseln.filter((i) => !i.startinsel);
  const gib = (insel: Insel, f: Fruchtbarkeit) => {
    if (!insel.fruchtbarkeiten.includes(f)) insel.fruchtbarkeiten.push(f);
  };
  // Pflichtverteilung zuerst, damit jede Kette irgendwo auf der Karte möglich ist.
  mische(
    fremde.filter((i) => i.klima === 'sued'),
    z,
  ).forEach((insel, idx) => {
    if (idx === 0 || z() < 0.6) gib(insel, 'wein');
  });
  const berge = mische(
    fremde.filter((i) => mitBerg(i.id)),
    z,
  );
  berge.forEach((insel, idx) => {
    if (idx < 2 || z() < 0.5) gib(insel, 'erz');
  });
  if (berge.length) gib(berge[berge.length - 1], 'gold');
  const hopfenKandidaten = mische(
    fremde.filter((i) => i.fruchtbarkeiten.length < 2),
    z,
  ).sort((a, b) => (a.klima === 'nord' ? 0 : 1) - (b.klima === 'nord' ? 0 : 1));
  for (const insel of hopfenKandidaten.slice(0, 2)) gib(insel, 'hopfen');
  // Auffüllen auf zwei bis drei.
  for (const insel of fremde) {
    const ziel = z() < 0.4 ? 3 : 2;
    const moeglich: Fruchtbarkeit[] = ['obst', 'hopfen', 'lehm'];
    if (insel.klima === 'sued') moeglich.push('wein');
    if (mitBerg(insel.id)) moeglich.push('erz', 'gold');
    let versuche = 0;
    while (insel.fruchtbarkeiten.length < ziel && versuche++ < 20) {
      gib(insel, moeglich[Math.floor(z() * moeglich.length)]);
    }
    insel.fruchtbarkeiten.sort();
  }

  const karte: Karte = {
    breite: BREITE,
    hoehe: HOEHE,
    boden,
    stufe,
    insel: inselNr,
    baum,
    strasse: new Uint8Array(n),
    belegt: new Int32Array(n),
  };
  // Startreihenfolge: Spieler links, der erste Bot rechts — so weit weg wie möglich.
  return { karte, inseln, startinseln: [0, 1, 2, 3] };
}

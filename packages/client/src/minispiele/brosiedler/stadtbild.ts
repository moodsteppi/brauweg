/**
 * Brosiedler: das Stadtbild (Robin, 05.12.2026, „Städte schöner“).
 *
 * Bis hierher standen die Häuser einzeln auf grüner Wiese, alle mit der
 * Tür nach Süden, und eine Stadt mit tausend Einwohnern sah aus wie ein
 * Raster voller Spielsteine. Gute Städte wirken durch Straßenfronten,
 * einen gepflasterten Kern, Höfe und Gärten zwischen den Häusern, eine
 * Mauer, einen Hafen mit Stegen und Felder rundherum.
 *
 * Das alles ist hier reine Optik. Der Kern weiß nichts davon, keine Regel
 * hängt daran: Ein Hof ist kein Gebäude, ein Acker bringt keinen Weizen,
 * und wer auf einen Gartenplatz baut, baut einfach — beim nächsten Plan ist
 * der Garten weg. Darum steht die Rechnung neben dem Adapter und nicht im
 * Kern (CLAUDE.md: Der Kern ist eine reine Logikbibliothek, die Optik
 * gehört der Bühne).
 *
 * Eingabe sind Karte und Gebäude, Ausgabe ein `Stadtplan`: Belag je Feld
 * (Platz, Hof, Garten, Acker), Höhe und Blickrichtung je Haus und eine
 * Liste von Dingen, die die Bühne zeichnet (`buehne/stadtdeko.ts`). Gleiche
 * Eingabe ergibt denselben Plan — ein Spielstand sieht nach dem Laden genau
 * so aus wie vorher.
 */

/** Häuser und ihre Stufe (0 Bauern … 3 Adel). */
export const HAUS_STUFE: Readonly<Record<string, number>> = { huette: 0, fachwerkhaus: 1, buergerhaus: 2, stadtpalais: 3 };
/** Dienste gehören zur Siedlung wie Häuser: Um sie herum ist Stadt. */
const DIENSTE = new Set(['marktplatz', 'kapelle', 'wirtshaus', 'badehaus']);
/** Gebäude am Ufer, die einen Steg ins Wasser bekommen. */
const UFERBAU: Readonly<Record<string, { laenge: number; boote: number }>> = {
  kontor: { laenge: 4, boote: 2 },
  werft: { laenge: 4, boote: 1 },
  fischer: { laenge: 3, boote: 1 },
};

import { GEBAEUDE } from './kern';

/** Bodenarten des Kerns (wie `BOEDEN`): 0 Wasser, 1 Strand, 2 Wiese, 3 Hügel, 4 Berg. */
const WASSER = 0;
const WIESE = 2;
const HUEGEL = 3;
const BERG = 4;

export const BELAG = { keiner: 0, platz: 1, hof: 2, garten: 3, acker: 4 } as const;
export type Belag = (typeof BELAG)[keyof typeof BELAG];

/** Ab so vielen Häusern bekommt eine Siedlung einen gepflasterten Platz am Markt. */
export const PLATZ_AB = 6;
/** Ab so vielen Häusern liegen Felder als Ring um die Stadt. */
export const FELDRING_AB = 10;
/** Ab so vielen Häusern bekommt eine Siedlung eine Mauer („sobald die Siedlung groß wird“). */
export const MAUER_AB = 30;
/** Abstand der Mauer zum äußersten Gebäude (Felder, Chebyshev). */
const MAUER_ABSTAND = 2;
/** Zwei Gebäude mit höchstens so vielen freien Feldern dazwischen gehören zur selben Siedlung. */
const LUECKE = 3;
/** Was höchstens so weit von einem Haus steht (Chebyshev), gehört mit in die Stadt (Werkstätten, Lager …). */
const STADT_REICHWEITE = 6;
/** Halbe Lücke, die beim Schließen des Mauergebiets zuwächst (Felder). */
const SCHLIESSEN = 3;

export interface StadtGebaeude {
  id: number;
  art: string;
  x: number;
  y: number;
  groesse: number;
  besitzer: number;
}

export interface StadtKarte {
  breite: number;
  hoehe: number;
  /** Bodenart des Kerns je Feld (0–4). */
  boden: ArrayLike<number>;
  /** ≠ 0 = Straße. */
  strasse: ArrayLike<number>;
  /** ≠ 0 = Baum. */
  baum: ArrayLike<number>;
  /** Inselnummer je Feld, -1 = Wasser. */
  insel: ArrayLike<number>;
}

export type DingArt =
  | 'beet'
  | 'zaun'
  | 'kisten'
  | 'fass'
  | 'brunnen'
  | 'stadtbrunnen'
  | 'bank'
  | 'heu'
  | 'karren'
  | 'waesche'
  | 'stand'
  | 'laterne';

/** Ein Ding auf der Karte. Weltkoordinaten (Feldmitte = x + 0,5); `dreh` in Vierteldrehungen. */
export interface Ding {
  art: DingArt;
  x: number;
  z: number;
  dreh: number;
}

/** Ein gerades Mauerstück auf Feldkanten, Weltkoordinaten (ganze Zahlen). */
export interface Mauerstueck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Steg {
  /** Anfang am Ufer (Weltkoordinaten). */
  x: number;
  z: number;
  /** Richtung ins Wasser: 0 = +Z, 1 = +X, 2 = −Z, 3 = −X (wie `drehung`). */
  dreh: number;
  laenge: number;
}

export interface Stadtdeko {
  mauern: Mauerstueck[];
  /** Turm an einer Feldecke. */
  tuerme: { x: number; z: number }[];
  /** Tor in der Mitte einer Feldkante; `dreh` 0 = Mauer längs X, 1 = längs Z. */
  tore: { x: number; z: number; dreh: number }[];
  stege: Steg[];
  boote: { x: number; z: number; dreh: number }[];
  dinge: Ding[];
}

export interface Stadtplan {
  /** Belag je Feld (`BELAG`). */
  belag: Uint8Array;
  /** Gebäude-Id → Höhenfaktor (nur Häuser; 1 = wie das Modell). */
  hoehe: Map<number, number>;
  /** Haus-Id → Vierteldrehung, mit der die Tür zur Straße zeigt. Fehlt sie, bleibt die Drehung des Kerns. */
  drehung: Map<number, number>;
  deko: Stadtdeko;
  /**
   * 1, wo nur ein Baum über Acker oder Wiese im Feldring entscheidet. Fällt
   * oder wächst dort ein Baum, muss der Plan neu — sonst stünde nach einer
   * Teilaktualisierung Wiese, wo der Vollaufbau Acker legt.
   */
  feldring: Uint8Array;
  /** Zahl der Siedlungen mit mindestens `PLATZ_AB` Häusern (für Tests und Messung). */
  staedte: number;
}

/** Fester Zufall 0..1 aus zwei ganzen Zahlen. */
export function zufall(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Richtung je Vierteldrehung: 0 = +Z (y + 1), 1 = +X, 2 = −Z, 3 = −X (wie `eingangsRichtung`). */
const RICHTUNG: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

interface Siedlung {
  glieder: number[];
  haeuser: number;
  insel: number;
  besitzer: number;
  /** Mittelpunkt der Häuser. */
  mx: number;
  my: number;
  /** Stadtkern: Mitte des Marktes (sonst Kapelle, sonst Häuser). */
  kx: number;
  ky: number;
  /** Index des Kernmarktes in `gebaeude`, oder -1. */
  markt: number;
  /** Maßstab der Stadt in Feldern (Radius). */
  r: number;
}

function luecke(a: StadtGebaeude, b: StadtGebaeude): number {
  const dx = Math.max(a.x - (b.x + b.groesse), b.x - (a.x + a.groesse), 0);
  const dy = Math.max(a.y - (b.y + b.groesse), b.y - (a.y + a.groesse), 0);
  return Math.max(dx, dy);
}

/** Siedlungen: Häuser und Dienste desselben Besitzers, die höchstens `LUECKE` Felder auseinanderstehen. */
function siedlungen(k: StadtKarte, geb: readonly StadtGebaeude[]): Siedlung[] {
  const stadt: number[] = [];
  for (let j = 0; j < geb.length; j++) if (HAUS_STUFE[geb[j].art] !== undefined || DIENSTE.has(geb[j].art)) stadt.push(j);
  const vater = new Int32Array(geb.length).map((_, i) => i);
  const wurzel = (i: number): number => {
    while (vater[i] !== i) {
      vater[i] = vater[vater[i]];
      i = vater[i];
    }
    return i;
  };
  // Eimer je 8 × 8 Felder statt jeder gegen jeden: Bei 1500 Häusern auf der Karte wären das 2 Mio. Vergleiche.
  const ZELLE = 8;
  const eimer = new Map<number, number[]>();
  const zellen = Math.ceil(k.breite / ZELLE) + 1;
  for (const j of stadt) {
    const g = geb[j];
    const x0 = Math.floor((g.x - LUECKE) / ZELLE);
    const x1 = Math.floor((g.x + g.groesse + LUECKE) / ZELLE);
    const y0 = Math.floor((g.y - LUECKE) / ZELLE);
    const y1 = Math.floor((g.y + g.groesse + LUECKE) / ZELLE);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const key = (cy + 1) * zellen + cx + 1;
        const liste = eimer.get(key);
        if (!liste) {
          eimer.set(key, [j]);
          continue;
        }
        for (const o of liste) {
          if (geb[o].besitzer === g.besitzer && luecke(geb[o], g) <= LUECKE) {
            const a = wurzel(o);
            const b = wurzel(j);
            if (a !== b) vater[Math.max(a, b)] = Math.min(a, b);
          }
        }
        liste.push(j);
      }
    }
  }
  const nachWurzel = new Map<number, number[]>();
  for (const j of stadt) {
    const w = wurzel(j);
    const l = nachWurzel.get(w);
    if (l) l.push(j);
    else nachWurzel.set(w, [j]);
  }
  const out: Siedlung[] = [];
  for (const glieder of nachWurzel.values()) {
    let haeuser = 0;
    let sx = 0;
    let sy = 0;
    for (const j of glieder) {
      const g = geb[j];
      if (HAUS_STUFE[g.art] === undefined) continue;
      haeuser++;
      sx += g.x + g.groesse / 2;
      sy += g.y + g.groesse / 2;
    }
    if (!haeuser) continue;
    const mx = sx / haeuser;
    const my = sy / haeuser;
    let markt = -1;
    let kapelle = -1;
    let dm = Infinity;
    let dk = Infinity;
    for (const j of glieder) {
      const g = geb[j];
      const d = Math.hypot(g.x + g.groesse / 2 - mx, g.y + g.groesse / 2 - my);
      if (g.art === 'marktplatz' && d < dm) {
        dm = d;
        markt = j;
      } else if (g.art === 'kapelle' && d < dk) {
        dk = d;
        kapelle = j;
      }
    }
    const kern = markt >= 0 ? geb[markt] : kapelle >= 0 ? geb[kapelle] : null;
    const g0 = geb[glieder[0]];
    out.push({
      glieder,
      haeuser,
      insel: k.insel[g0.y * k.breite + g0.x] ?? -1,
      besitzer: g0.besitzer,
      mx,
      my,
      kx: kern ? kern.x + kern.groesse / 2 : mx,
      ky: kern ? kern.y + kern.groesse / 2 : my,
      markt,
      r: Math.max(5, Math.sqrt(haeuser) * 1.7),
    });
  }
  // Feste Reihenfolge (nach dem kleinsten Gebäudeindex), damit der Plan nicht von der Map abhängt.
  out.sort((a, b) => a.glieder[0] - b.glieder[0]);
  return out;
}

/**
 * Abstand in Feldern zu den Quellfeldern, über Land derselben Insel, bis
 * `grenze` (darüber 255). `acht`: Schritte auch schräg (Chebyshev) — für die
 * Mauer, damit ihr Umriss aus geraden Stücken besteht statt aus Treppen.
 */
function abstandVon(k: StadtKarte, quellen: number[], insel: number, grenze: number, acht: boolean, d: Uint8Array, schlange: Int32Array, besucht: number[]): void {
  let kopf = 0;
  let ende = 0;
  for (const q of quellen) {
    if (d[q] === 0) continue;
    d[q] = 0;
    besucht.push(q);
    schlange[ende++] = q;
  }
  const B = k.breite;
  const H = k.hoehe;
  while (kopf < ende) {
    const i = schlange[kopf++];
    const weiter = d[i] + 1;
    if (weiter > grenze) continue;
    const x = i % B;
    const y = (i - x) / B;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!acht && dx && dy)) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= B || yy >= H) continue;
        const j = yy * B + xx;
        if (d[j] <= weiter || k.boden[j] === WASSER || k.insel[j] !== insel) continue;
        if (d[j] === 255) besucht.push(j);
        d[j] = weiter;
        schlange[ende++] = j;
      }
    }
  }
}

export function stadtplan(k: StadtKarte, geb: readonly StadtGebaeude[]): Stadtplan {
  const B = k.breite;
  const H = k.hoehe;
  const n = B * H;
  const belag = new Uint8Array(n);
  const feldring = new Uint8Array(n);
  const hoehe = new Map<number, number>();
  const drehung = new Map<number, number>();
  const deko: Stadtdeko = { mauern: [], tuerme: [], tore: [], stege: [], boote: [], dinge: [] };

  const belegt = new Int32Array(n).fill(-1);
  for (let j = 0; j < geb.length; j++) {
    const g = geb[j];
    for (let y = g.y; y < g.y + g.groesse; y++) {
      for (let x = g.x; x < g.x + g.groesse; x++) if (x >= 0 && y >= 0 && x < B && y < H) belegt[y * B + x] = j;
    }
  }
  const imFeld = (x: number, y: number) => x >= 0 && y >= 0 && x < B && y < H;
  /** Frei für Belag: Land ohne Gebäude und Straße, nicht im Fels. */
  const frei = (i: number) => belegt[i] < 0 && !k.strasse[i] && k.boden[i] !== WASSER && k.boden[i] !== BERG;
  const ding = (art: DingArt, x: number, z: number, dreh: number) => deko.dinge.push({ art, x, z, dreh });

  const alle = siedlungen(k, geb);
  const siedlungVon = new Int32Array(geb.length).fill(-1);
  alle.forEach((s, si) => {
    for (const j of s.glieder) siedlungVon[j] = si;
  });

  // -- Häuser: Höhe nach Stufe und Kernnähe, Tür zur Straße ---------------------------------
  for (let j = 0; j < geb.length; j++) {
    const g = geb[j];
    const stufe = HAUS_STUFE[g.art];
    if (stufe === undefined) continue;
    const s = alle[siedlungVon[j]];
    let faktor = [0.9, 1, 1.05, 1.08][stufe];
    if (s && s.haeuser >= 8) {
      // Je näher am Markt, desto höher: Die Bürgerhäuser am Platz überragen die am Rand,
      // die Bauernhütten bleiben flach. So bekommt die Stadt eine Silhouette.
      const kern = Math.max(0, 1 - Math.hypot(g.x + g.groesse / 2 - s.kx, g.y + g.groesse / 2 - s.ky) / (s.r * 1.3));
      faktor += kern * [0, 0.12, 0.2, 0.26][stufe];
    }
    hoehe.set(g.id, Math.round(faktor * 1000) / 1000);
    // Tür zur Straße. Mehrere Straßenseiten: die mit den meisten Straßenfeldern, bei Gleichstand der Zufall des Hauses.
    let beste = -1;
    let besteZahl = 0;
    const start = Math.floor(zufall(g.id, 3) * 4);
    for (let t = 0; t < 4; t++) {
      const d = (start + t) % 4;
      const [dx, dy] = RICHTUNG[d];
      let zahl = 0;
      for (let a = 0; a < g.groesse; a++) {
        const x = dx === 0 ? g.x + a : dx > 0 ? g.x + g.groesse : g.x - 1;
        const y = dy === 0 ? g.y + a : dy > 0 ? g.y + g.groesse : g.y - 1;
        if (imFeld(x, y) && k.strasse[y * B + x]) zahl++;
      }
      if (zahl > besteZahl) {
        besteZahl = zahl;
        beste = d;
      }
    }
    if (beste >= 0) drehung.set(g.id, beste);
  }

  // -- Stadtkern: gepflasterter Platz um den Markt, um Kapelle und Kontor -------------------
  const ring = (g: StadtGebaeude, breite: number, f: (x: number, y: number, i: number) => void) => {
    for (let y = g.y - breite; y < g.y + g.groesse + breite; y++) {
      for (let x = g.x - breite; x < g.x + g.groesse + breite; x++) {
        if (!imFeld(x, y) || (x >= g.x && x < g.x + g.groesse && y >= g.y && y < g.y + g.groesse)) continue;
        f(x, y, y * B + x);
      }
    }
  };
  const platzInseln = new Set<string>();
  for (const s of alle) {
    if (s.haeuser < PLATZ_AB) continue;
    platzInseln.add(`${s.besitzer}|${s.insel}`);
    for (const j of s.glieder) {
      const g = geb[j];
      const breite = g.art === 'marktplatz' ? (j === s.markt ? 2 : 1) : g.art === 'kapelle' && s.haeuser >= 12 ? 1 : 0;
      if (!breite) continue;
      ring(g, breite, (_x, _y, i) => {
        if (frei(i)) belag[i] = BELAG.platz;
      });
    }
    // Der Stadtbrunnen auf dem Kernplatz: ein Platzfeld, an dem außer dem Markt kein Gebäude grenzt.
    if (s.markt >= 0) {
      const m = geb[s.markt];
      const kandidaten: number[] = [];
      ring(m, 2, (x, y, i) => {
        if (belag[i] !== BELAG.platz) return;
        for (const [dx, dy] of RICHTUNG) {
          const xx = x + dx;
          const yy = y + dy;
          if (!imFeld(xx, yy)) return;
          const b = belegt[yy * B + xx];
          if (b >= 0 && b !== s.markt) return;
        }
        kandidaten.push(i);
      });
      if (kandidaten.length) {
        const i = kandidaten[Math.floor(zufall(geb[s.markt].id, 11) * kandidaten.length)];
        ding('stadtbrunnen', (i % B) + 0.5, Math.floor(i / B) + 0.5, 0);
      }
      // Ein paar Marktstände und Bänke auf dem inneren Ring, Laternen an den Ecken.
      let staende = 0;
      ring(m, 1, (x, y, i) => {
        if (belag[i] !== BELAG.platz) return;
        const z = zufall(i, 5);
        const ecke = (x === m.x - 1 || x === m.x + m.groesse) && (y === m.y - 1 || y === m.y + m.groesse);
        const dreh = y === m.y - 1 ? 0 : y === m.y + m.groesse ? 2 : x === m.x - 1 ? 1 : 3;
        if (ecke) ding('laterne', x + 0.5, y + 0.5, 0);
        else if (z < 0.4 && staende < 3) {
          staende++;
          ding('stand', x + 0.5, y + 0.5, dreh);
        } else if (z < 0.6) ding('bank', x + 0.5, y + 0.5, dreh);
      });
    }
  }
  for (const g of geb) {
    if (g.art !== 'kontor') continue;
    if (!platzInseln.has(`${g.besitzer}|${k.insel[g.y * B + g.x] ?? -1}`)) continue;
    ring(g, 1, (_x, _y, i) => {
      if (frei(i) && k.boden[i] !== WASSER) belag[i] = BELAG.platz;
    });
  }

  // -- Höfe und Gärten zwischen den Häusern ------------------------------------------------
  for (const s of alle) {
    if (s.haeuser < 3) continue;
    for (const j of s.glieder) {
      const g = geb[j];
      if (HAUS_STUFE[g.art] === undefined) continue;
      ring(g, 1, (x, y, i) => {
        if (belag[i] || !frei(i)) return;
        // Zum Haus gehört ein Feld, das an seiner Seite liegt, oder eines zwischen zwei Häusern.
        let seite = false;
        let haeuser = 0;
        let stufe = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx;
            const yy = y + dy;
            if (!imFeld(xx, yy)) continue;
            const b = belegt[yy * B + xx];
            if (b < 0 || siedlungVon[b] !== siedlungVon[j] || HAUS_STUFE[geb[b].art] === undefined) continue;
            haeuser++;
            stufe = Math.max(stufe, HAUS_STUFE[geb[b].art]);
            if (!dx || !dy) seite = true;
          }
        }
        if (!seite && haeuser < 2) return;
        const kern = Math.hypot(x + 0.5 - s.kx, y + 0.5 - s.ky) < s.r * 0.8;
        belag[i] = stufe >= 2 && kern ? BELAG.hof : BELAG.garten;
      });
    }
  }
  // Dinge auf Höfen und in Gärten, Zäune an der Straße.
  const brunnenJe = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const b = belag[i];
    if (b !== BELAG.hof && b !== BELAG.garten) continue;
    const x = i % B;
    const y = (i - x) / B;
    const z = zufall(i, 7);
    const dreh = Math.floor(zufall(i, 9) * 4);
    if (b === BELAG.hof) {
      if (z < 0.22) ding('kisten', x + 0.5, y + 0.5, dreh);
      else if (z < 0.4) ding('fass', x + 0.5, y + 0.5, dreh);
      else if (z < 0.52) ding('bank', x + 0.5, y + 0.5, dreh);
      else if (z < 0.62) ding('karren', x + 0.5, y + 0.5, dreh);
      else if (z < 0.7) {
        // Höchstens ein Hofbrunnen je zehn Häuser einer Siedlung — sonst stand an jeder Ecke einer.
        const nb = belegtNachbar(i);
        const si = nb >= 0 ? siedlungVon[nb] : -1;
        const zahl = brunnenJe.get(si) ?? 0;
        if (si >= 0 && zahl < Math.max(1, alle[si].haeuser / 10)) {
          brunnenJe.set(si, zahl + 1);
          ding('brunnen', x + 0.5, y + 0.5, 0);
        }
      }
    } else {
      if (z < 0.5) ding('beet', x + 0.5, y + 0.5, dreh % 2);
      else if (z < 0.64) ding('waesche', x + 0.5, y + 0.5, dreh % 2);
      else if (z < 0.74) ding('fass', x + 0.5, y + 0.5, dreh);
      // Zaun auf den Kanten zur Straße und zur offenen Wiese.
      for (let d = 0; d < 4; d++) {
        const [dx, dy] = RICHTUNG[d];
        const xx = x + dx;
        const yy = y + dy;
        if (!imFeld(xx, yy)) continue;
        const j = yy * B + xx;
        if (belegt[j] >= 0 || belag[j] === BELAG.garten || belag[j] === BELAG.hof || k.boden[j] === WASSER) continue;
        ding('zaun', x + 0.5 + dx * 0.46, y + 0.5 + dy * 0.46, dx ? 1 : 0);
      }
    }
  }

  function belegtNachbar(i: number): number {
    const x = i % B;
    const y = (i - x) / B;
    for (const [dx, dy] of RICHTUNG) {
      const xx = x + dx;
      const yy = y + dy;
      if (imFeld(xx, yy) && belegt[yy * B + xx] >= 0) return belegt[yy * B + xx];
    }
    return -1;
  }

  // -- Mauer und Feldring je großer Siedlung ------------------------------------------------
  const d = new Uint8Array(n).fill(255);
  const schlange = new Int32Array(n);
  const besucht: number[] = [];
  const zuruecksetzen = () => {
    for (const i of besucht) d[i] = 255;
    besucht.length = 0;
  };
  const turmSchon = new Set<number>();
  const turm = (x: number, z: number) => {
    const key = z * (B + 1) + x;
    if (turmSchon.has(key)) return;
    turmSchon.add(key);
    deko.tuerme.push({ x, z });
  };
  const innen = new Uint8Array(n);
  // Städte für Mauer und Feldring: je Besitzer und Insel alle Häuser und Dienste, dazu alles, was
  // nahe bei ihnen steht und kein Rohstoffbetrieb ist. Die Bots mischen Wohnblöcke und Werkstätten
  // im selben Raster; eine Mauer nur um die Wohnviertel zog sich mitten durch die Stadt.
  const staedte = new Map<string, { insel: number; besitzer: number; haeuser: number; kern: number[] }>();
  for (const s of alle) {
    if (s.insel < 0) continue;
    const key = `${s.besitzer}|${s.insel}`;
    const st = staedte.get(key) ?? { insel: s.insel, besitzer: s.besitzer, haeuser: 0, kern: [] };
    st.haeuser += s.haeuser;
    st.kern.push(...s.glieder);
    staedte.set(key, st);
  }
  const kacheln = (liste: Iterable<number>): number[] => {
    const out: number[] = [];
    for (const j of liste) {
      const g = geb[j];
      for (let y = g.y; y < g.y + g.groesse; y++) for (let x = g.x; x < g.x + g.groesse; x++) if (imFeld(x, y)) out.push(y * B + x);
    }
    return out;
  };
  for (const s of [...staedte.values()].sort((a, b) => a.kern[0] - b.kern[0])) {
    if (s.haeuser < FELDRING_AB) continue;
    // Schrittweise wachsen: Was nahe an einem schon dazugehörigen Gebäude steht, gehört auch dazu.
    // Ein Gewerbeviertel weiter weg von den Häusern blieb sonst draußen, und die Mauer lief
    // zwischen Wohn- und Gewerbeblöcken mitten durch die Stadt (Beispielstand, 05.12.2026).
    const glieder = new Set(s.kern);
    for (let runde = 0; runde < 40; runde++) {
      abstandVon(k, kacheln([...glieder].sort((a, b) => a - b)), s.insel, STADT_REICHWEITE, true, d, schlange, besucht);
      let neu = 0;
      for (const i of besucht) {
        const j = belegt[i];
        if (j < 0 || glieder.has(j) || geb[j].besitzer !== s.besitzer) continue;
        if (GEBAEUDE[geb[j].art as keyof typeof GEBAEUDE]?.gruppe === 'rohstoff') continue;
        glieder.add(j);
        neu++;
      }
      zuruecksetzen();
      if (!neu) break;
    }
    const mauer = s.haeuser >= MAUER_AB;
    // Der Feldring liegt außerhalb der Mauer (Chebyshev-Abstand, wie die Mauer selbst).
    const ringBreite = Math.min(5, 2 + Math.floor(s.haeuser / 20));
    const innenGrenze = MAUER_ABSTAND + 2;
    abstandVon(k, kacheln([...glieder].sort((a, b) => a - b)), s.insel, Math.max(innenGrenze + ringBreite, MAUER_ABSTAND + SCHLIESSEN), true, d, schlange, besucht);

    if (mauer) mauerUm();

    for (const i of besucht) {
      const di = d[i];
      if (di < innenGrenze || di > innenGrenze + ringBreite || !frei(i) || belag[i] || innen[i]) continue;
      feldring[i] = 1;
      if (k.baum[i]) continue;
      if (k.boden[i] !== WIESE && k.boden[i] !== HUEGEL) continue;
      const x = i % B;
      const y = (i - x) / B;
      // Kein Acker dicht an einer Werkstatt oder einem Betrieb: Dort ist Hofraum, kein Feld.
      let nah = false;
      for (let dy = -1; dy <= 1 && !nah; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (imFeld(x + dx, y + dy) && belegt[(y + dy) * B + x + dx] >= 0) {
            nah = true;
            break;
          }
        }
      }
      if (nah) continue;
      // Feldraine: jede vierte Spalte und fünfte Zeile bleibt Gras, sonst wäre der Ring eine Fläche.
      if (x % 4 === 0 || y % 5 === 0) continue;
      const art = zufall(Math.floor(x / 4) * 131 + s.insel, Math.floor(y / 5) * 71 + s.besitzer);
      if (art < 0.62) {
        belag[i] = BELAG.acker;
        if (zufall(i, 13) < 0.07) ding('heu', x + 0.5, y + 0.5, Math.floor(zufall(i, 15) * 4));
      } else if (art < 0.8 && zufall(i, 17) < 0.18) ding('heu', x + 0.5, y + 0.5, Math.floor(zufall(i, 19) * 4));
    }
    for (const i of besucht) innen[i] = 0;
    zuruecksetzen();
  }

  /** Mauer auf den Kanten des Gebiets „Abstand ≤ MAUER_ABSTAND“, mit Löchern gefüllt. */
  function mauerUm(): void {
    let x0 = B;
    let y0 = H;
    let x1 = -1;
    let y1 = -1;
    // Schließen statt nur Weiten: erst um MAUER_ABSTAND + SCHLIESSEN weiten, dann um SCHLIESSEN
    // schrumpfen. So läuft die Mauer weiter um die Stadt, aber Lücken bis zu doppelt SCHLIESSEN
    // zwischen zwei Vierteln wachsen zu — vorher zog sich dort eine Mauer mitten durch die Stadt.
    const weit = (i: number) => d[i] <= MAUER_ABSTAND + SCHLIESSEN;
    for (const i of besucht) {
      if (!weit(i)) continue;
      const x = i % B;
      const y = (i - x) / B;
      let bleibt = true;
      for (let dy = -SCHLIESSEN; dy <= SCHLIESSEN && bleibt; dy++) {
        for (let dx = -SCHLIESSEN; dx <= SCHLIESSEN; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (!imFeld(xx, yy)) continue;
          const j = yy * B + xx;
          // Wasser und fremde Inseln zählen als innen: Sonst wiche die Mauer vor jeder Küste zurück.
          if (k.boden[j] === WASSER || weit(j)) continue;
          bleibt = false;
          break;
        }
      }
      if (bleibt) innen[i] = 1;
    }
    for (const i of besucht) {
      if (!innen[i]) continue;
      const x = i % B;
      const y = (i - x) / B;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    if (x1 < 0) return;
    // Löcher füllen: Was vom Rand des Rahmens aus nicht erreichbar ist, liegt innen.
    const rx0 = Math.max(0, x0 - 1);
    const ry0 = Math.max(0, y0 - 1);
    const rx1 = Math.min(B - 1, x1 + 1);
    const ry1 = Math.min(H - 1, y1 + 1);
    const bw = rx1 - rx0 + 1;
    const bh = ry1 - ry0 + 1;
    const draussen = new Uint8Array(bw * bh);
    const q: number[] = [];
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        if (x !== rx0 && x !== rx1 && y !== ry0 && y !== ry1) continue;
        const i = y * B + x;
        if (innen[i]) continue;
        draussen[(y - ry0) * bw + (x - rx0)] = 1;
        q.push(i);
      }
    }
    for (let kopf = 0; kopf < q.length; kopf++) {
      const i = q[kopf];
      const x = i % B;
      const y = (i - x) / B;
      for (const [dx, dy] of RICHTUNG) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < rx0 || yy < ry0 || xx > rx1 || yy > ry1) continue;
        const j = yy * B + xx;
        const r = (yy - ry0) * bw + (xx - rx0);
        if (draussen[r] || innen[j]) continue;
        draussen[r] = 1;
        q.push(j);
      }
    }
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const i = y * B + x;
        if (!draussen[(y - ry0) * bw + (x - rx0)] && k.boden[i] !== WASSER) {
          if (!innen[i] && d[i] === 255) besucht.push(i);
          innen[i] = 1;
        }
      }
    }
    // Kanten sammeln: waagrechte je Zeilenlinie z, senkrechte je Spaltenlinie x.
    const waag = new Map<number, number[]>();
    const senk = new Map<number, number[]>();
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const i = y * B + x;
        if (!innen[i]) continue;
        for (let r = 0; r < 4; r++) {
          const [dx, dy] = RICHTUNG[r];
          const xx = x + dx;
          const yy = y + dy;
          if (!imFeld(xx, yy)) continue;
          const j = yy * B + xx;
          // Zum Wasser hin keine Mauer, an einem Gebäude eine Lücke (die Mauer endet an einem Turm).
          if (innen[j] || k.boden[j] === WASSER || belegt[i] >= 0 || belegt[j] >= 0) continue;
          // Tor nur, wo eine Straße die Mauer kreuzt; eine Straße längs der Mauer bekommt keins.
          if (k.strasse[i] && k.strasse[j]) {
            deko.tore.push(dx ? { x: x + (dx > 0 ? 1 : 0), z: y + 0.5, dreh: 1 } : { x: x + 0.5, z: y + (dy > 0 ? 1 : 0), dreh: 0 });
            continue;
          }
          if (dy) {
            const z = y + (dy > 0 ? 1 : 0);
            const l = waag.get(z) ?? [];
            l.push(x);
            waag.set(z, l);
          } else {
            const xl = x + (dx > 0 ? 1 : 0);
            const l = senk.get(xl) ?? [];
            l.push(y);
            senk.set(xl, l);
          }
        }
      }
    }
    const laeufe = (m: Map<number, number[]>, waagrecht: boolean) => {
      for (const [linie, werte] of [...m.entries()].sort((a, b) => a[0] - b[0])) {
        const v = [...new Set(werte)].sort((a, b) => a - b);
        let anfang = v[0];
        for (let t = 1; t <= v.length; t++) {
          if (t < v.length && v[t] === v[t - 1] + 1) continue;
          const ende = v[t - 1] + 1;
          if (waagrecht) deko.mauern.push({ x0: anfang, z0: linie, x1: ende, z1: linie });
          else deko.mauern.push({ x0: linie, z0: anfang, x1: linie, z1: ende });
          // Türme an den Enden langer Stücke und alle sechs Felder; Treppenstufen bleiben ohne.
          if (ende - anfang >= 2) {
            if (waagrecht) {
              turm(anfang, linie);
              turm(ende, linie);
              for (let a = anfang + 6; a < ende - 2; a += 6) turm(a, linie);
            } else {
              turm(linie, anfang);
              turm(linie, ende);
              for (let a = anfang + 6; a < ende - 2; a += 6) turm(linie, a);
            }
          }
          if (t < v.length) anfang = v[t];
        }
      }
    };
    laeufe(waag, true);
    laeufe(senk, false);
  }

  // -- Hafen: Stege und Boote an Kontor, Werft und Fischer -----------------------------------
  for (const g of geb) {
    const u = UFERBAU[g.art];
    if (!u) continue;
    let beste = -1;
    let besteZahl = 0;
    for (let r = 0; r < 4; r++) {
      const [dx, dy] = RICHTUNG[r];
      let zahl = 0;
      for (let a = 0; a < g.groesse; a++) {
        const x = dx === 0 ? g.x + a : dx > 0 ? g.x + g.groesse : g.x - 1;
        const y = dy === 0 ? g.y + a : dy > 0 ? g.y + g.groesse : g.y - 1;
        if (imFeld(x, y) && k.boden[y * B + x] === WASSER) zahl++;
      }
      if (zahl > besteZahl) {
        besteZahl = zahl;
        beste = r;
      }
    }
    if (beste < 0) continue;
    const [dx, dy] = RICHTUNG[beste];
    // Steg aus der Mitte der Wasserseite; so lang, wie Wasser da ist.
    const mitte = Math.floor(g.groesse / 2);
    const sx = dx === 0 ? g.x + mitte : dx > 0 ? g.x + g.groesse : g.x - 1;
    const sy = dy === 0 ? g.y + mitte : dy > 0 ? g.y + g.groesse : g.y - 1;
    let laenge = 0;
    while (laenge < u.laenge && imFeld(sx + dx * laenge, sy + dy * laenge) && k.boden[(sy + dy * laenge) * B + sx + dx * laenge] === WASSER) laenge++;
    if (laenge < 2) continue;
    const ax = dx === 0 ? sx + 0.5 : dx > 0 ? sx : sx + 1;
    const az = dy === 0 ? sy + 0.5 : dy > 0 ? sy : sy + 1;
    deko.stege.push({ x: ax, z: az, dreh: beste, laenge });
    for (let b = 0; b < u.boote; b++) {
      const seite = b % 2 ? -1 : 1;
      const t = laenge - 0.7 - Math.floor(b / 2) * 1.2;
      // Seitlich neben dem Steg, längs zu ihm.
      deko.boote.push({ x: ax + dx * t + dy * seite * 0.55, z: az + dy * t + dx * seite * 0.55, dreh: beste });
    }
    ding('laterne', ax + dx * (laenge - 0.15), az + dy * (laenge - 0.15), 0);
  }

  return { belag, hoehe, drehung, deko, feldring, staedte: alle.filter((s) => s.haeuser >= PLATZ_AB).length };
}

/**
 * BroLegends: die Wirkarten (Tom, 19.12.2026: „Es ist zu viel Text, den ich im Kampf lesen muss … Icons für die
 * Arten, also Stun, Schwächen, damit man es leichter erkennt").
 *
 * Jede Fähigkeit und jede Wirkung eines Meisterstücks (passiv und zum Auslösen) bekommt eine kurze Liste von
 * Wirkarten: betäubt, hält fest, macht langsam, heilt, springt … Jede Wirkart hat ein festes Zeichen (`Zeichen.tsx`,
 * `wa-<kennung>`), eine feste Farbe und ein Wort. Die Oberfläche zeigt sie als kleine Marken überall, wo eine
 * Fähigkeit oder ein Gegenstand steht — Draft, Händler, Übersicht, Hinweise am Knopf.
 *
 * So viel wie möglich kommt aus den Daten, die es schon gibt: die Zustände einer Fähigkeit (`setzt`) und ihr
 * Wirkfeld (`radius` mit Schaden = Flächenschaden). Was sich daraus nicht ablesen lässt (heilt, springt, zieht
 * heran, stößt weg …), steht in `ZUSATZ`; die Wirkungen der Gegenstände stehen nach ihrer Art in `PASSIV_ARTEN`
 * und `AKTIV_ARTEN`.
 *
 * **Wer eine Fähigkeit oder eine Gegenstandswirkung ergänzt:** `wirkarten.test.ts` schlägt fehl, solange sie keine
 * Wirkart hat. Dann hier eine Zeile in `ZUSATZ`, `PASSIV_ARTEN` oder `AKTIV_ARTEN` ergänzen. Die Tabellen sind mit
 * Absicht locker getypt (`string` als Schlüssel): Eine neue Fähigkeit soll den Test rot machen, nicht den Bau.
 */

import { t } from '../../../i18n';
import { FAEHIGKEITEN, type Faehigkeit, ZUSTAENDE, type Zustand } from './faehigkeiten';
import type { Gegenstand } from './laden';

/** Die Reihenfolge ist die der Anzeige: harte Kontrolle zuerst, dann Schwächen, Treffer, Bewegung, Schutz. */
export const WIRKART_REIHE = [
  'betaeubt',
  'wurzel',
  'stumm',
  'langsam',
  'schwach',
  'wund',
  'brennt',
  'flaeche',
  'zug',
  'stoss',
  'kombo',
  'sperre',
  'ruf',
  'sprung',
  'tempo',
  'unsichtbar',
  'schild',
  'heilung',
  'rettung',
  'standfest',
  'dornen',
  'staerke',
  'last',
] as const;
export type Wirkart = (typeof WIRKART_REIHE)[number];

export interface Wirkartinfo {
  /** Ein Wort für die Marke. Wo es den Zustand über dem Pinguin gibt, dasselbe Wort wie dort. */
  readonly wort: string;
  readonly farbe: string;
  /** Ein Satz für den Hinweis. */
  readonly text: string;
}

/** Wort und Satz stehen im Wörterbuch (`brolegends-kern`). Mit `zustand` ist der Satz der dieses Zustands. */
const DATEN: Readonly<Record<Wirkart, { farbe: string; zustand?: Zustand }>> = {
  betaeubt: { farbe: '#ffe94d', zustand: 'betaeubt' },
  wurzel: { farbe: '#62e0c8', zustand: 'wurzel' },
  stumm: { farbe: '#d59bff', zustand: 'stumm' },
  langsam: { farbe: '#8ec5ff' },
  schwach: { farbe: '#c9a27a', zustand: 'schwach' },
  wund: { farbe: '#ff7a9a', zustand: 'wund' },
  brennt: { farbe: '#ff8a3d' },
  flaeche: { farbe: '#ff6657' },
  zug: { farbe: '#9aa5ff' },
  stoss: { farbe: '#ffb05c' },
  kombo: { farbe: '#ffe9a8' },
  sperre: { farbe: '#c9e9ff' },
  ruf: { farbe: '#f2a6ff' },
  sprung: { farbe: '#7cf0ff' },
  tempo: { farbe: '#b6f08a' },
  unsichtbar: { farbe: '#b99cff', zustand: 'unsichtbar' },
  schild: { farbe: '#e8f7ff' },
  heilung: { farbe: '#7dff9c' },
  rettung: { farbe: '#fff1b8' },
  standfest: { farbe: '#d6b48a' },
  dornen: { farbe: '#a9d86a' },
  staerke: { farbe: '#ff9d6b' },
  last: { farbe: '#c08aa0' },
};

function info(w: Wirkart): Wirkartinfo {
  const { farbe, zustand } = DATEN[w];
  return {
    farbe,
    get wort() {
      return t(`brolegends.kern.wirkart.${w}.wort`);
    },
    get text() {
      return zustand ? ZUSTAENDE[zustand].text : t(`brolegends.kern.wirkart.${w}.text`);
    },
  };
}
export const WIRKARTEN = Object.fromEntries(WIRKART_REIHE.map((w) => [w, info(w)])) as Readonly<Record<Wirkart, Wirkartinfo>>;

/** Der Name der Zeichnung einer Wirkart in `Zeichen.tsx`. */
export const wirkartZeichen = (w: Wirkart): string => `wa-${w}`;

/**
 * Welche Wirkart ein Zustand bedeutet, den eine Fähigkeit setzt. Geladen und gefroren sind Marken für eine Kombo;
 * Zauberschild und Steinform schützen.
 */
export const ZUSTAND_ART: Partial<Record<Zustand, Wirkart>> = {
  schutzengel: 'rettung',
  betaeubt: 'betaeubt',
  stumm: 'stumm',
  wurzel: 'wurzel',
  langsam: 'langsam',
  unterkuehlt: 'langsam',
  schwach: 'schwach',
  wund: 'wund',
  brennt: 'brennt',
  geladen: 'kombo',
  gefroren: 'kombo',
  bann: 'schild',
  frosthand: 'kombo',
  unsichtbar: 'unsichtbar',
  steinform: 'schild',
};

/**
 * Was sich aus `setzt` und `radius` nicht ablesen lässt, je Fähigkeit. Kommt zu dem dazu, was die Daten hergeben.
 * Kennungen aus `faehigkeiten.ts`; der Test prüft, dass es jede gibt.
 */
export const ZUSATZ: Readonly<Record<string, readonly Wirkart[]>> = {
  feuerfeld: ['heilung'],
  eisloch: ['sprung', 'heilung'],
  blitzsprung: ['sprung'],
  // Der Blitz trifft die ganze Bahn und Aufgeladene härter.
  blitz: ['flaeche', 'kombo'],
  eiswand: ['sperre'],
  spiegeleis: ['heilung'],
  rutscher: ['sprung'],
  // Meteor und Lawine treffen Gefrorene härter.
  meteor: ['kombo'],
  lawine: ['flaeche', 'stoss', 'kombo'],
  kaiser: ['schild', 'staerke'],
  halsschwung: ['flaeche', 'stoss'],
  galopp: ['tempo', 'staerke'],
  stampfer: ['stoss'],
  felsspalt: ['flaeche'],
  flammensprung: ['sprung'],
  bambussnack: ['heilung', 'schild'],
  riesenpanda: ['schild', 'staerke'],
  haken: ['zug'],
  wirbelsturm: ['zug'],
  steinhaut: ['heilung'],
  treibsand: ['zug'],
  seelenstrahl: ['heilung'],
  schattenschritt: ['tempo'],
  seelenernte: ['heilung'],
  // Begleiter (kern/begleiter.ts).
  wurzelbrut: ['flaeche', 'ruf'],
  moewen: ['ruf'],
  schneemann: ['ruf'],
  irrlichter: ['ruf'],
  fledermaeuse: ['flaeche', 'heilung', 'ruf'],
};

/** Die Wirkarten der passiven Wirkungen, nach `Passiv` aus `laden.ts`. */
export const PASSIV_ARTEN: Readonly<Record<string, readonly Wirkart[]>> = {
  flaechenschlag: ['flaeche'],
  zweitesLeben: ['rettung'],
  eiseshauch: ['langsam'],
  glut: ['staerke'],
  entladung: ['staerke', 'kombo'],
  blutrausch: ['tempo'],
  dornen: ['dornen'],
  ultTempo: ['tempo'],
  standfest: ['standfest'],
  last: ['last'],
};

/** Die Wirkarten der Wirkungen zum Auslösen, nach `Aktiv` aus `laden.ts`. */
export const AKTIV_ARTEN: Readonly<Record<string, readonly Wirkart[]>> = {
  engel: ['rettung', 'heilung'],
  heilung: ['heilung', 'tempo'],
  unsichtbar: ['unsichtbar'],
  beben: ['betaeubt', 'flaeche', 'stoss'],
  frost: ['betaeubt', 'kombo'],
  fels: ['schild', 'standfest'],
  sprung: ['sprung'],
  brut: ['ruf'],
};

/** Ohne Doppelte, in der Reihenfolge der Anzeige. */
function geordnet(arten: Iterable<Wirkart>): Wirkart[] {
  const da = new Set(arten);
  return WIRKART_REIHE.filter((w) => da.has(w));
}

/**
 * Die Wirkarten einer Fähigkeit: aus ihren Zuständen, aus ihrem Wirkfeld (Schaden in einem Umkreis = Fläche) und aus
 * `ZUSATZ`. Leer, wenn nichts davon etwas hergibt — dann fehlt eine Zeile in `ZUSATZ` (der Test meldet es), und die
 * Oberfläche zeigt einfach keine Marken.
 */
export function faehigkeitWirkarten(f: Pick<Faehigkeit, 'id' | 'setzt' | 'radius' | 'schaden'>): Wirkart[] {
  const arten: Wirkart[] = [];
  for (const z of f.setzt) {
    const art = ZUSTAND_ART[z];
    if (art) arten.push(art);
  }
  // Beim Möwenschwarm ist `radius` der Umkreis, in dem die Möwen Gegner bemerken; jede trifft genau einen.
  if (f.radius > 0 && f.schaden[0] > 0 && f.id !== 'moewen') arten.push('flaeche');
  arten.push(...(ZUSATZ[f.id] ?? []));
  return geordnet(arten);
}

export const passivWirkarten = (art: string | undefined): Wirkart[] => geordnet(PASSIV_ARTEN[art ?? ''] ?? []);
export const aktivWirkarten = (art: string | undefined): Wirkart[] => geordnet(AKTIV_ARTEN[art ?? ''] ?? []);

/** Alles, was ein Gegenstand kann — passiv und zum Auslösen zusammen, für die Karte im Händler. */
export function gegenstandWirkarten(g: Pick<Gegenstand, 'passiv' | 'aktiv'>): Wirkart[] {
  return geordnet([...(PASSIV_ARTEN[g.passiv?.art ?? ''] ?? []), ...(AKTIV_ARTEN[g.aktiv?.art ?? ''] ?? [])]);
}

/**
 * Was die Zahl `schaden` einer Fähigkeit bedeutet — für die Wertmarke auf der Karte. Meist Schaden; bei Feldern
 * Schaden je Sekunde; bei Eisloch, Steinhaut und Bambussnack ist es die Heilung (der Katalog hat dafür kein eigenes
 * Feld). Bis zu den Sprachen war das am deutschen Satz abgelesen; auf Englisch ginge das schief. Der Test vergleicht
 * die Listen mit dem deutschen Satz, damit eine neue Fähigkeit nicht vergessen wird.
 */
export type Zahlart = 'schaden' | 'jeSekunde' | 'heilung' | 'keine';
const HEILT: readonly string[] = ['eisloch', 'spiegeleis', 'bambussnack', 'steinhaut'];
const JE_SEKUNDE: readonly string[] = ['feuerfeld', 'wirbel', 'treibsand'];
export function zahlart(f: Pick<Faehigkeit, 'id' | 'schaden'>): Zahlart {
  if (f.schaden[0] <= 0) return 'keine';
  if (HEILT.includes(f.id)) return 'heilung';
  return JE_SEKUNDE.includes(f.id) ? 'jeSekunde' : 'schaden';
}

/** Alle Fähigkeiten ohne Wirkart — für den Test und für eine Warnung beim Entwickeln. */
export const ohneWirkart = (): string[] => FAEHIGKEITEN.filter((f) => faehigkeitWirkarten(f).length === 0).map((f) => f.id);

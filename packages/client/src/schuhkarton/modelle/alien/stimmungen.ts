/**
 * Die Stimmungen als reine Zahlen. Jede Stimmung ist ein Ziel, auf das alle
 * Werte weich zulaufen — deshalb darf jederzeit von jeder in jede gewechselt
 * werden, auch mitten in der Bewegung.
 */
import { FARBE } from './farben';

export const STIMMUNGEN = [
  'ruhig',
  'froh',
  'verliebt',
  'neugierig',
  'misstrauisch',
  'beleidigt',
  'müde',
  'schlafend',
  'erschrocken',
  'stolz',
  'traurig',
  // Fangjagd
  'jagt',
  'triumphiert',
  'veraergert',
] as const;

export type Stimmung = (typeof STIMMUNGEN)[number];

/** Was die freie linke Hand tut. */
export type Nebenhand =
  | 'tisch' | 'wand' | 'winken' | 'wange' | 'mund' | 'schlaf' | 'lampe' | 'jubel' | 'trommeln' | 'augen';

export interface Haltung {
  /** Lidkanten in Grad über bzw. unter der Augenmitte. */
  lidOben: number;
  lidUnten: number;
  /** Lidneigung in Grad: + böse (innen tief), - sanft (außen tief). */
  lidNeigung: number;
  pupille: number;
  mundBreite: number;
  /** + lächelt, - Mundwinkel nach unten. */
  mundBogen: number;
  mundOffen: number;
  mundSchief: number;
  /** Fühler: Winkel nach außen, nach vorn, Krümmung je Länge (Bogenmaß). */
  fuehlerAussen: number;
  fuehlerVor: number;
  fuehlerKringel: number;
  fuehlerWippen: number;
  fuehlerTakt: number;
  /** Kopf: Verschiebung zum Haus hin, Höhe, Neigung, Nicken, Wegdrehen. */
  naehe: number;
  hoehe: number;
  neigung: number;
  nicken: number;
  wegdrehen: number;
  wangen: number;
  atemTakt: number;
  atemTiefe: number;
  /** 0 = wach, 1 = Kopf liegt auf dem Tisch. */
  liegen: number;
}

export interface Stimmungsbild {
  haltung: Haltung;
  farbe: string;
  nebenhand: Nebenhand;
}

const RUHIG: Haltung = {
  lidOben: 20,
  lidUnten: -46,
  lidNeigung: -5,
  pupille: 1,
  mundBreite: 0.8,
  mundBogen: 0.14,
  mundOffen: 0,
  mundSchief: 0,
  fuehlerAussen: 0.45,
  fuehlerVor: 0.15,
  fuehlerKringel: 0.6,
  fuehlerWippen: 0.05,
  fuehlerTakt: 1.4,
  naehe: 0,
  hoehe: 0,
  neigung: 0,
  nicken: 0,
  wegdrehen: 0,
  wangen: 0.25,
  atemTakt: 1.5,
  atemTiefe: 0.07,
  liegen: 0,
};

const bild = (farbe: string, nebenhand: Nebenhand, h: Partial<Haltung>): Stimmungsbild => ({
  farbe,
  nebenhand,
  haltung: { ...RUHIG, ...h },
});

export const BILDER: Record<Stimmung, Stimmungsbild> = {
  ruhig: bild(FARBE.senf, 'tisch', {}),
  froh: bild(FARBE.senf, 'winken', {
    lidOben: 34,
    lidUnten: -20,
    lidNeigung: -9,
    pupille: 1.12,
    mundBreite: 1.3,
    mundBogen: 0.42,
    mundOffen: 0.62,
    fuehlerAussen: 0.6,
    fuehlerKringel: 0.35,
    fuehlerWippen: 0.24,
    fuehlerTakt: 7,
    hoehe: 0.3,
    neigung: 0.09,
    wangen: 0.7,
    atemTakt: 2.4,
  }),
  // Die Fühler biegen sich zueinander und bilden zusammen ein Herz.
  verliebt: bild('#e2707c', 'wange', {
    lidOben: 24,
    lidUnten: -28,
    lidNeigung: -14,
    pupille: 1.34,
    mundBreite: 0.95,
    mundBogen: 0.4,
    fuehlerAussen: 0.95,
    fuehlerVor: 0.1,
    fuehlerKringel: -2.9,
    fuehlerWippen: 0.05,
    fuehlerTakt: 2,
    naehe: 1.2,
    neigung: 0.24,
    wangen: 1,
  }),
  // Beide Hände liegen mit den Fingern auf der Hauswand, der Kopf darüber.
  neugierig: bild(FARBE.blattgruen, 'wand', {
    lidOben: 52,
    lidUnten: -56,
    lidNeigung: 0,
    pupille: 1.16,
    mundBreite: 0.42,
    mundBogen: 0.1,
    mundOffen: 0.28,
    fuehlerAussen: 0.3,
    fuehlerVor: 1.05,
    fuehlerKringel: 0.15,
    fuehlerWippen: 0.1,
    fuehlerTakt: 4,
    naehe: 2.5,
    hoehe: -0.4,
    neigung: -0.2,
  }),
  misstrauisch: bild('#d2783c', 'tisch', {
    lidOben: 9,
    lidUnten: -15,
    lidNeigung: 13,
    pupille: 0.86,
    mundBreite: 0.85,
    mundBogen: -0.1,
    mundSchief: 0.16,
    fuehlerAussen: 0.75,
    fuehlerVor: -1.0,
    fuehlerKringel: 0.1,
    fuehlerWippen: 0.02,
    naehe: 1.8,
    hoehe: -0.5,
    neigung: 0.1,
    wangen: 0,
  }),
  beleidigt: bild(FARBE.blaugrau, 'tisch', {
    lidOben: 6,
    lidUnten: -40,
    lidNeigung: 9,
    mundBreite: 0.6,
    mundBogen: -0.32,
    fuehlerAussen: 1.35,
    fuehlerVor: -0.2,
    fuehlerKringel: 1.1,
    fuehlerWippen: 0.02,
    hoehe: 0.35,
    nicken: -0.2,
    wegdrehen: 0.62,
    wangen: 0.45,
  }),
  müde: bild('#a98aa6', 'tisch', {
    lidOben: -4,
    lidUnten: -36,
    lidNeigung: -10,
    pupille: 0.95,
    mundBreite: 0.6,
    mundBogen: -0.05,
    fuehlerAussen: 1.05,
    fuehlerVor: 0.35,
    fuehlerKringel: 1.5,
    fuehlerWippen: 0.03,
    fuehlerTakt: 0.8,
    naehe: 0.6,
    hoehe: -1.2,
    neigung: 0.13,
    nicken: 0.08,
    wangen: 0.1,
    atemTakt: 1,
    atemTiefe: 0.14,
  }),
  schlafend: bild('#7f9fc4', 'schlaf', {
    lidOben: -16,
    lidUnten: -16,
    lidNeigung: -8,
    mundBreite: 0.55,
    mundBogen: 0.1,
    // Die Knospen stehen im Schlaf über der Hauswand: So sehen die Menschen
    // von innen am Wippen, dass es schläft.
    fuehlerAussen: 0.35,
    fuehlerVor: 0.1,
    fuehlerKringel: 0.55,
    fuehlerWippen: 0.05,
    fuehlerTakt: 0.9,
    neigung: 0.16,
    wangen: 0.35,
    atemTakt: 0.9,
    atemTiefe: 0.17,
    liegen: 1,
  }),
  erschrocken: bild(FARBE.creme, 'mund', {
    lidOben: 80,
    lidUnten: -80,
    lidNeigung: 0,
    pupille: 0.56,
    mundBreite: 0.36,
    mundBogen: -0.14,
    mundOffen: 1,
    fuehlerAussen: 0.1,
    fuehlerVor: -0.12,
    fuehlerKringel: 0,
    fuehlerWippen: 0.05,
    fuehlerTakt: 30,
    naehe: -1.6,
    hoehe: 0.9,
    wangen: 0,
    atemTakt: 5,
  }),
  stolz: bild('#f0c04c', 'tisch', {
    lidOben: 10,
    lidUnten: -24,
    lidNeigung: -5,
    mundBreite: 1.15,
    mundBogen: 0.34,
    fuehlerAussen: 0.12,
    fuehlerVor: -0.15,
    fuehlerKringel: 2.3,
    fuehlerWippen: 0.03,
    hoehe: 1,
    nicken: -0.3,
    wangen: 0.55,
    atemTiefe: 0.12,
  }),
  // Anders als beleidigt wendet es sich nicht ab: Es schaut hin und lässt alles hängen.
  traurig: bild('#8aa9cf', 'tisch', {
    lidOben: 17,
    lidUnten: -34,
    lidNeigung: -20,
    pupille: 1.2,
    mundBreite: 0.7,
    mundBogen: -0.3,
    fuehlerAussen: 1.2,
    fuehlerVor: 0.5,
    fuehlerKringel: 1.7,
    fuehlerWippen: 0.02,
    fuehlerTakt: 0.8,
    naehe: 0.4,
    hoehe: -0.7,
    neigung: 0.08,
    nicken: 0.06,
    wangen: 0.1,
    atemTakt: 1.1,
    atemTiefe: 0.12,
  }),
  // Konzentriert wie eine Katze vor dem Wollknäuel: große Pupillen, Fühler nach vorn, ein kleines Lächeln.
  jagt: bild(FARBE.terrakotta, 'tisch', {
    lidOben: 36,
    lidUnten: -34,
    lidNeigung: 5,
    pupille: 1.22,
    mundBreite: 0.72,
    mundBogen: 0.26,
    mundSchief: 0.1,
    fuehlerAussen: 0.35,
    fuehlerVor: 0.95,
    fuehlerKringel: 0.2,
    fuehlerWippen: 0.14,
    fuehlerTakt: 6,
    naehe: 1.2,
    hoehe: -0.5,
    neigung: 0.05,
    wangen: 0.45,
    atemTakt: 2.2,
  }),
  // Offener Lachmund und zugekniffene Augen, eine Faust in der Luft: Es freut sich, es höhnt nicht.
  triumphiert: bild('#f0c04c', 'jubel', {
    lidOben: 22,
    lidUnten: -6,
    lidNeigung: -10,
    pupille: 1.15,
    mundBreite: 1.2,
    mundBogen: 0.42,
    // Weiter auf geht nicht: Die Mundfläche ist flach und verschwindet dann in der Mitte unter der gewölbten Haut.
    mundOffen: 0.5,
    fuehlerAussen: 0.75,
    fuehlerVor: 0,
    fuehlerKringel: 0.7,
    fuehlerWippen: 0.34,
    fuehlerTakt: 10,
    hoehe: 0.9,
    neigung: -0.1,
    nicken: -0.16,
    wangen: 1,
    atemTakt: 3.2,
    atemTiefe: 0.1,
  }),
  // Schmollen statt Wut: aufgeblasene Backen, Mundwinkel unten, trommelnde Finger. Die Lider stehen
  // schräg, aber die Pupillen bleiben groß; eng und schräg zugleich sähe böse aus.
  veraergert: bild('#d2783c', 'trommeln', {
    lidOben: 13,
    lidUnten: -36,
    lidNeigung: 15,
    pupille: 1.05,
    mundBreite: 0.46,
    mundBogen: -0.3,
    mundSchief: 0.1,
    fuehlerAussen: 0.95,
    fuehlerVor: -0.5,
    fuehlerKringel: 0.9,
    fuehlerWippen: 0.08,
    fuehlerTakt: 12,
    hoehe: 0.15,
    neigung: -0.09,
    wangen: 1,
    atemTakt: 3,
    atemTiefe: 0.13,
  }),
};

/** Von der Blinklampe erwischt. Keine Stimmung: Es legt sich über jede und geht von selbst vorbei. */
export const GEBLENDET: Stimmungsbild = bild(FARBE.creme, 'augen', {
  lidOben: -12,
  lidUnten: -18,
  lidNeigung: 6,
  pupille: 0.6,
  mundBreite: 0.6,
  mundBogen: -0.2,
  mundOffen: 0.45,
  mundSchief: 0.12,
  fuehlerAussen: 0.9,
  fuehlerVor: -0.9,
  fuehlerKringel: 0.6,
  fuehlerWippen: 0.12,
  fuehlerTakt: 14,
  naehe: -1.4,
  hoehe: 0.5,
  neigung: 0.16,
  nicken: -0.12,
  wegdrehen: 0.28,
  atemTakt: 4,
});

/** So heißen einige Stimmungen in den Spielregeln (AlienStimmung in schuhkarton-kern). */
const ANDERER_NAME = new Map<string, Stimmung>([
  ['schlaeft', 'schlafend'],
  ['suchend', 'neugierig'],
  ['muede', 'müde'],
]);

/**
 * Name aus Netz oder Oberfläche in eine Stimmung übersetzen. Unbekanntes wird
 * ruhig statt zum Absturz — ein neuer Servername darf kein Alien ohne Gesicht
 * erzeugen.
 */
export function stimmungAus(name: string): Stimmung {
  const n = name.trim().toLowerCase();
  return ANDERER_NAME.get(n) ?? ((STIMMUNGEN as readonly string[]).includes(n) ? (n as Stimmung) : 'ruhig');
}

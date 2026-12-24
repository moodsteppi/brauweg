/**
 * Die Stimmungen als reine Zahlen. Jede Stimmung ist ein Ziel, auf das alle
 * Werte weich zulaufen — deshalb darf jederzeit von jeder in jede gewechselt
 * werden, auch mitten in der Bewegung.
 */
import { FARBE } from './farben';

export const STIMMUNGEN = [
  'ruhig',
  'jagt',
  'triumphiert',
  'veraergert',
] as const;

export type Stimmung = (typeof STIMMUNGEN)[number];

/** Was die freie linke Hand tut. */
export type Nebenhand = 'tisch' | 'jubel' | 'trommeln' | 'augen';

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
  /** Kopf: Verschiebung zum Karton hin, Höhe, Neigung, Nicken, Wegdrehen. */
  naehe: number;
  hoehe: number;
  neigung: number;
  nicken: number;
  wegdrehen: number;
  wangen: number;
  atemTakt: number;
  atemTiefe: number;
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
};

const bild = (farbe: string, nebenhand: Nebenhand, h: Partial<Haltung>): Stimmungsbild => ({
  farbe,
  nebenhand,
  haltung: { ...RUHIG, ...h },
});

export const BILDER: Record<Stimmung, Stimmungsbild> = {
  ruhig: bild(FARBE.senf, 'tisch', {}),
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

/**
 * Name aus Netz oder Oberfläche in eine Stimmung übersetzen. Unbekanntes wird
 * ruhig statt zum Absturz — ein neuer Servername darf kein Alien ohne Gesicht
 * erzeugen.
 */
export function stimmungAus(name: string): Stimmung {
  const n = name.trim().toLowerCase();
  return (STIMMUNGEN as readonly string[]).includes(n) ? (n as Stimmung) : 'ruhig';
}

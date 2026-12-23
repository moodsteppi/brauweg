/**
 * Klettern an Leiter, Netz und Seil. Wo Hände und Füße gerade sind, folgt allein aus der Höhe der Figur:
 * Eine Hand, die greift, bleibt an ihrer Stelle im Raum, bis sie weit genug unten ist, dann holt sie aus und
 * greift zwei Sprossen höher. Deshalb rutscht nichts, bei keinem Tempo, auch nicht beim Absteigen, und wer
 * anhält, hängt still.
 */
import { beinlaenge, knoechel, type Koerperbau } from './figuren';
import { fuss, hand, lege, type Pose, type Seite } from './pose';
import { bruch, klemme, mische, stufe } from './rechnen';

/**
 * Abstand der Sprossen in Metern: acht je Ebene von 2,5 m. Wer Leitern und Netze mit diesem Maß baut und sie
 * auf ein Vielfaches davon stellt (jede Ebene ist eines), bei dem treffen die Hände die Sprossen.
 */
export const SPROSSE = 0.3125;
/** So weit vor dem Ursprung der Figur liegen Sprossen, Netz oder Seil. Gilt für alle drei Körper. */
export const KLETTERABSTAND = 0.3;

export interface Kletterart {
  /** Seitlicher Abstand der Hände und Füße von der Mitte, in Metern. */
  haende: number;
  fuesse: number;
  /** Beide Füße klemmen zugleich, wie am Seil. */
  zugleich?: boolean;
}
export const KLETTERARTEN = {
  leiter: { haende: 0.15, fuesse: 0.1 },
  netz: { haende: 0.24, fuesse: 0.19 },
  seil: { haende: 0.012, fuesse: 0.045, zugleich: true },
} as const satisfies Record<string, Kletterart>;

export interface Griff {
  /** Höhe über dem Ursprung der Figur, in Metern. */
  y: number;
  /** 0 = hält fest, bis 1 = mitten im Umgreifen. */
  los: number;
}

/** `oben`: Höhe über dem Ursprung, in der gegriffen wird; `haelt`: Anteil der Zeit am Holz; `versatz` 0 oder 1 Sprosse. */
function griff(hoehe: number, oben: number, haelt: number, versatz: 0 | 1): Griff {
  const runde = 2 * SPROSSE, ph = bruch((hoehe + oben) / runde + versatz / 2);
  if (ph < haelt) return { y: oben - ph * runde, los: 0 };
  const u = (ph - haelt) / (1 - haelt);
  return { y: mische(oben - haelt * runde, oben, stufe(0, 1, u)), los: Math.sin(Math.PI * u) };
}

export interface Kletterlage { haende: Record<Seite, Griff>; fuesse: Record<Seite, Griff>; beckenZ: number }

/** Lage aller vier Griffe in der Höhe `hoehe`. Kurze Glieder halten kürzer fest, statt sich zu überdehnen. */
export function kletterlage(bau: Koerperbau, art: Kletterart, hoehe: number): Kletterlage {
  const bauch = Math.max(...bau.profil.map(([, r]) => r)) * bau.tiefe;
  // So nah wie der Bauch es zulässt, höchstens aber einen Unterarm entfernt.
  const beckenZ = Math.min(0.11, KLETTERABSTAND - bauch - 0.03);
  const schulterY = bau.bein + bau.rumpf * 0.86, vor = KLETTERABSTAND - 0.03 - beckenZ - 0.02;
  const quer = art.haende - bau.schulter, reich = Math.sqrt(Math.max(0.01, (bau.arm * 1.02) ** 2 - vor * vor - quer * quer));
  const oben = schulterY + Math.min(reich, 0.27), haelt = klemme((Math.min(reich, 0.27) + reich) / (2 * SPROSSE), 0.25, 0.54);

  const zehen = KLETTERABSTAND - bau.schuh[2] * 1.3 - beckenZ, lang = Math.sqrt(Math.max(0.0025, (beinlaenge(bau) * 1.12) ** 2 - zehen * zehen));
  const unten = bau.bein - knoechel(bau) - lang, hub = Math.min(0.3, bau.bein * 0.75), fussOben = unten + hub;
  return {
    haende: { L: griff(hoehe, oben, haelt, 0), R: griff(hoehe, oben, haelt, 1) },
    fuesse: { L: griff(hoehe, fussOben, hub / (2 * SPROSSE), art.zugleich ? 0 : 1), R: griff(hoehe, fussOben, hub / (2 * SPROSSE), 0) },
    beckenZ,
  };
}

/** Legt die Haltung an. `hoehe` ist die gekletterte Höhe in Metern. */
export function klettere(p: Pose, bau: Koerperbau, art: Kletterart, hoehe: number): void {
  const B = bau.bein, k = kletterlage(bau, art, hoehe);
  const zug = klemme((k.haende.L.y - k.haende.R.y) / SPROSSE, -1, 1), seil = art.zugleich ? 1 : 0;
  lege(p, { beckenY: 1, beckenZ: k.beckenZ / B, beckenRoll: zug * 0.12, neige: -zug * 0.13, beuge: 0.06, kopfNick: -0.36 });
  p.beckenX -= zug * 0.05 * (1 - seil);
  p.brustGier -= zug * 0.16;
  p.kopfGier += zug * 0.12;
  for (const s of ['L', 'R'] as const) {
    const h = k.haende[s], f = k.fuesse[s];
    // Die Hand zählt ab dem Handgelenk; die Finger liegen eine halbe Hand höher auf der Sprosse.
    hand(p, s, { raum: 1, rx: (art.haende + h.los * 0.03) / B, ry: h.y / B, rz: (KLETTERABSTAND - 0.03 - h.los * 0.07) / B, ell: 0.7 - seil * 0.4 });
    fuss(p, s, {
      x: (art.fuesse + f.los * 0.03) / bau.huefte, y: f.y / B, z: (KLETTERABSTAND - bau.schuh[2] * 1.3 - f.los * 0.05) / B,
      kipp: f.los * 0.35, dreh: mische(0.25, 0.1, seil), knie: mische(0.9, 1.4, seil),
    });
  }
  lege(p, { blickY: 0.7, auge: 1.08, zorn: 0.45, braue: 0.1, mundBreit: 0.7, mundBogen: 0.15, mundAuf: 0.14 });
}

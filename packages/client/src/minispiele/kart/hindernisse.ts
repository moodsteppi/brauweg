/**
 * Hindernisse mit festem Takt (Strecke 2.0, 06.12.2026).
 *
 * Alles hier hängt nur an der Rennuhr. Online sehen dadurch alle Geräte
 * dasselbe Fallgitter zur selben Zeit, ohne dass jemand etwas funkt.
 * Jedes Hindernis kündigt sich an (Recherche: faire Hindernisse sieht man
 * früh): Das Fallgitter zittert vor dem Fallen, die Fässer poltern oben los,
 * der Heuwagen rollt langsam.
 *
 * Ein Treffer kostet Zeit, wirft aber nie ganz raus.
 */

import type { Hindernis, Strecke } from './strecke';

export interface Hindernisstand {
  /** Weltlage des Hindernisses (Mitte). */
  x: number;
  y: number;
  z: number;
  /** Ausrichtung in Bogenmaß (wie `rich` beim Kart). */
  rich: number;
  /** Fallgitter: 0 = oben, 1 = ganz unten. Fass: Drehwinkel. Heuwagen: unbenutzt. Kuh: 1 = läuft, 0 = grast. */
  wert: number;
  /** Fallgitter: Zittern vor dem Fallen (0–1). */
  warnung: number;
  /** Trifft es gerade? (Fallgitter unten, Fass rollt, Wagen fährt.) */
  scharf: boolean;
  /** Halbe Ausdehnung längs und quer zur Strecke (für den Treffer). */
  laengs: number;
  quer: number;
  /** Lage auf der Strecke: Weg und Abstand zur Mitte. */
  s: number;
  q: number;
}

function phase(h: Hindernis, zeit: number): number {
  const t = (zeit + h.plan.versatz) % h.plan.takt;
  return (t + h.plan.takt) % h.plan.takt;
}

/** Fallgitter: 5 s Takt — offen, zittern, fallen, unten, hochziehen. */
const GITTER = { zittern: 0.4, fallen: 0.52, unten: 0.56, hoch: 0.86, oben: 0.92 } as const;
/** Fässer rollen 40 Einheiten bergab, mit 10 Einheiten je Sekunde. */
const FASS_WEG = 40;
const FASS_TEMPO = 10;
/** Heuwagen kreuzen mit 4,5 Einheiten je Sekunde. */
const WAGEN_TEMPO = 4.5;
/**
 * Kühe trotten mit 2,6 Einheiten je Sekunde über den Weg, bleiben an ihrem
 * Halteplatz `KUH_GRASEN` Sekunden stehen und trotten weiter. Langsam genug,
 * dass man sie früh sieht und vorbeikommt; im Weg stehen sie trotzdem.
 */
const KUH_TEMPO = 2.6;
const KUH_GRASEN = 3.2;

export function hindernisStand(h: Hindernis, strecke: Strecke, zeit: number): Hindernisstand {
  const p = phase(h, zeit) / h.plan.takt;
  const nx = -h.tz;
  const nz = h.tx;
  const rich = Math.atan2(h.tz, h.tx);
  switch (h.plan.art) {
    case 'fallgitter': {
      let unten = 0;
      if (p >= GITTER.fallen && p < GITTER.unten) unten = (p - GITTER.fallen) / (GITTER.unten - GITTER.fallen);
      else if (p >= GITTER.unten && p < GITTER.hoch) unten = 1;
      else if (p >= GITTER.hoch && p < GITTER.oben) unten = 1 - (p - GITTER.hoch) / (GITTER.oben - GITTER.hoch);
      const warnung = p >= GITTER.zittern && p < GITTER.fallen ? (p - GITTER.zittern) / (GITTER.fallen - GITTER.zittern) : 0;
      const q = (h.plan.quer * h.halb) / 2;
      return { x: h.x + nx * q, y: h.y, z: h.z + nz * q, rich, wert: unten, warnung, scharf: unten > 0.6, laengs: 0.9, quer: h.halb / 2 + 0.2, s: h.s, q };
    }
    case 'fass': {
      const t = phase(h, zeit);
      const weg = t * FASS_TEMPO;
      const rollt = weg < FASS_WEG;
      // Oben am Hang starten, gegen die Fahrtrichtung hinunter.
      const s = h.s + FASS_WEG / 2 - Math.min(weg, FASS_WEG);
      const o = ortAufHaupt(strecke, s, h.plan.quer);
      return { x: o.x, y: o.y + 0.75, z: o.z, rich, wert: weg / 0.75, warnung: 0, scharf: rollt, laengs: 0.9, quer: 0.9, s, q: h.plan.quer };
    }
    case 'heuwagen': {
      const t = phase(h, zeit);
      const spanne = h.halb + 7;
      const fahrzeit = (2 * spanne) / WAGEN_TEMPO;
      // Hin und her: in geraden Takten von links nach rechts, in ungeraden zurück.
      const runde = Math.floor((zeit + h.plan.versatz) / h.plan.takt);
      const hin = runde % 2 === 0;
      const weg = Math.min(t, fahrzeit) * WAGEN_TEMPO;
      const q = hin ? -spanne + weg : spanne - weg;
      const fahrt = t < fahrzeit;
      return {
        x: h.x + nx * q,
        y: h.y,
        z: h.z + nz * q,
        rich: rich + (hin ? Math.PI / 2 : -Math.PI / 2),
        wert: 0,
        warnung: 0,
        scharf: fahrt || Math.abs(q) < h.halb + 1,
        laengs: 1.4,
        quer: 2.6,
        s: h.s,
        q,
      };
    }
    case 'kuh': {
      const t = phase(h, zeit);
      const spanne = h.halb + 6;
      const halt = h.plan.quer * h.halb;
      // Wie der Heuwagen hin und her, damit nicht immer dieselbe Seite frei ist.
      const runde = Math.floor((zeit + h.plan.versatz) / h.plan.takt);
      const hin = runde % 2 === 0;
      const ziel = hin ? halt : -halt;
      const anfang = hin ? -spanne : spanne;
      const ende = -anfang;
      const t1 = Math.abs(ziel - anfang) / KUH_TEMPO;
      const t2 = t1 + KUH_GRASEN;
      const t3 = t2 + Math.abs(ende - ziel) / KUH_TEMPO;
      let q: number;
      let laeuft = 1;
      if (t < t1) q = anfang + Math.sign(ziel - anfang) * t * KUH_TEMPO;
      else if (t < t2) {
        q = ziel;
        laeuft = 0;
      } else if (t < t3) q = ziel + Math.sign(ende - ziel) * (t - t2) * KUH_TEMPO;
      else {
        // Drüben angekommen: grasen neben dem Weg bis zum nächsten Takt.
        q = ende;
        laeuft = 0;
      }
      const o = ortAufHaupt(strecke, h.s, q);
      return {
        x: o.x,
        y: o.y,
        z: o.z,
        rich: rich + (hin ? Math.PI / 2 : -Math.PI / 2),
        wert: laeuft,
        warnung: 0,
        scharf: Math.abs(q) < h.halb + 1.2,
        laengs: 0.8,
        quer: 1.5,
        s: h.s,
        q,
      };
    }
  }
}

/** Kleiner Helfer ohne Zyklus: Ort auf der Hauptstrecke. */
function ortAufHaupt(strecke: Strecke, s: number, quer: number) {
  const L = strecke.laenge;
  const ziel = ((s % L) + L) % L;
  const p = strecke.proben;
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (p[m]!.s <= ziel) lo = m;
    else hi = m - 1;
  }
  const a = p[lo]!;
  const r = ziel - a.s;
  return { x: a.x + a.tx * r - a.tz * quer, y: a.y - a.neigung * quer, z: a.z + a.tz * r + a.tx * quer };
}

export type Treffer = 'gitter' | 'fass' | 'wagen' | 'kuh' | null;

/**
 * Trifft das Hindernis ein Kart an Lage (s, quer, y)? Gerechnet in
 * Streckenkoordinaten — das Fallgitter steht quer, der Wagen fährt quer.
 */
export function trifft(h: Hindernis, st: Hindernisstand, strecke: Strecke, s: number, quer: number, y: number): Treffer {
  if (!st.scharf) return null;
  if (Math.abs(y - st.y) > (h.plan.art === 'fass' ? 2 : 3)) return null;
  let ds = s - st.s;
  if (ds > strecke.laenge / 2) ds -= strecke.laenge;
  if (ds < -strecke.laenge / 2) ds += strecke.laenge;
  const dq = quer - st.q;
  switch (h.plan.art) {
    case 'fallgitter':
      return Math.abs(ds) < st.laengs && Math.abs(dq) < st.quer ? 'gitter' : null;
    case 'fass':
      return ds * ds + dq * dq < 1.4 * 1.4 ? 'fass' : null;
    case 'heuwagen':
      // Der Wagen fährt quer: seine Länge liegt quer zur Strecke.
      return Math.abs(ds) < st.laengs + 0.8 && Math.abs(dq) < st.quer + 0.8 ? 'wagen' : null;
    case 'kuh':
      // Die Kuh steht quer zur Fahrt: ihre Länge liegt quer zur Strecke.
      return Math.abs(ds) < st.laengs + 0.8 && Math.abs(dq) < st.quer + 0.7 ? 'kuh' : null;
  }
}

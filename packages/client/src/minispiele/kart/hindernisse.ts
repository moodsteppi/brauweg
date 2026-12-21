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

import type { Hindernis, Parkmodell, Strecke } from './strecke';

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
  /** Sichtbare Größe 0–1 (Fass: wächst aus dem Stapel, zerbricht unten). Fehlt = 1. */
  gross?: number;
}

function phase(h: Hindernis, zeit: number): number {
  const t = (zeit + h.plan.versatz) % h.plan.takt;
  return (t + h.plan.takt) % h.plan.takt;
}

/** Fallgitter: 5 s Takt — offen, zittern, fallen, unten, hochziehen. */
const GITTER = { zittern: 0.4, fallen: 0.52, unten: 0.56, hoch: 0.86, oben: 0.92 } as const;
/**
 * Fässer rollen aus einem Stapel am Bahnrand auf ihre Spur (`FASS_EIN` s), dann
 * `FASS_WEG` Einheiten bergab mit 10 Einheiten je Sekunde, unten wieder seitlich
 * hinaus (`FASS_AUS` s) und zerbrechen dort. Zusammen 4,8 s — der Takt ist 5 s.
 */
const FASS_WEG = 36;
const FASS_TEMPO = 10;
const FASS_EIN = 0.7;
const FASS_AUS = 0.5;
const FASS_WEGBRECHEN = 0.15;
/**
 * Der Stapel steht innen am Bahnrand (Mitte so weit vom Rand), nicht daneben: Auf Stegen und
 * Brücken stünde er sonst im Wasser, und die Fässer rollten durchs Geländer. Er ist selbst ein
 * festes Hindernis (Radius `STAPEL_R`), um das man herumfährt.
 */
const STAPEL_INNEN = 1.5;
const STAPEL_R = 1.5;
/** So weit oberhalb der Losrollstelle steht der Stapel. */
const STAPEL_VOR = 1.8;
/** Liegt die Rollstrecke so nah an der Startlinie, ruhen die Fässer bis zu dieser Rennzeit. */
const FASS_START_ABSTAND = 70;
const FASS_START_RUHE = 12;

function abstandZurLinie(s: number, L: number): number {
  const m = ((s % L) + L) % L;
  return Math.min(m, L - m);
}
/** Heuwagen kreuzen mit 4,5 Einheiten je Sekunde. */
const WAGEN_TEMPO = 4.5;
/**
 * Kühe trotten mit 2,6 Einheiten je Sekunde über den Weg, bleiben an ihrem
 * Halteplatz `KUH_GRASEN` Sekunden stehen und trotten weiter. Langsam genug,
 * dass man sie früh sieht und vorbeikommt; im Weg stehen sie trotzdem.
 */
const KUH_TEMPO = 2.6;
const KUH_GRASEN = 3.2;

/**
 * Stehende Hindernisse (Robin, 07.12.2026: „einfach einen parkenden Heuwagen, und dann musst du
 * vorbeifahren“): halbe Ausdehnung längs und quer zur Strecke, dazu die Modellgröße.
 */
export const PARKMASS: Record<Parkmodell, { laengs: number; quer: number; mass: number }> = {
  heuwagen: { laengs: 2.6, quer: 1.4, mass: 2.4 },
  kisten: { laengs: 1.4, quer: 1.4, mass: 2.6 },
  karren: { laengs: 1.9, quer: 1.1, mass: 2.4 },
  // Derselbe Stapel wie bei den rollenden Fässern, etwas größer: In einer Sperre wirkte er sonst niedrig.
  faesser: { laengs: 1.5, quer: 1.5, mass: 2.9 },
};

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
      const L = strecke.laenge;
      const seite = h.plan.quer >= 0 ? 1 : -1;
      const rand = seite * (h.halb - STAPEL_INNEN);
      const s0 = h.s + FASS_WEG / 2;
      const s1 = s0 - FASS_WEG;
      // Nahe der Startlinie ruht der Stapel in der ersten Runde (Robin, 07.12.: „beim Start
      // beschleunigen direkt treffen“) — sonst rollt das erste Fass mitten ins Startfeld.
      const amStart = Math.min(abstandZurLinie(s0, L), abstandZurLinie(s1, L)) < FASS_START_ABSTAND;
      if (amStart && zeit < FASS_START_RUHE) {
        const o = ortAufHaupt(strecke, s0, rand);
        return { x: o.x, y: o.y + 0.75, z: o.z, rich, wert: 0, warnung: 0, scharf: false, laengs: 0.9, quer: 0.9, s: s0, q: rand, gross: 0 };
      }
      const t = phase(h, zeit);
      const tEin = FASS_EIN;
      const tRoll = tEin + FASS_WEG / FASS_TEMPO;
      const tAus = tRoll + FASS_AUS;
      let s: number;
      let q: number;
      // Seitwärts rollt das Fass mit der Achse längs der Strecke, bergab mit der Achse quer.
      let dreh: number;
      let weg: number;
      let gross = 1;
      if (t < tEin) {
        // Aus dem Stapel am Rand auf die Bahn — man sieht es kommen (Robin, 07.12.: „spawnen
        // einfach so aus dem Nichts“).
        const u = t / tEin;
        s = s0;
        q = rand + (h.plan.quer - rand) * Math.min(1, u / 0.75);
        dreh = u < 0.75 ? seite * (Math.PI / 2) : seite * (Math.PI / 2) * (1 - (u - 0.75) / 0.25);
        weg = Math.abs(q - rand);
        gross = Math.min(1, t / 0.15);
      } else if (t < tRoll) {
        weg = (t - tEin) * FASS_TEMPO;
        s = s0 - weg;
        q = h.plan.quer;
        dreh = 0;
        weg += Math.abs(h.plan.quer - rand);
      } else if (t < tAus) {
        // Unten rollt es zur Seite von der Bahn ...
        const u = (t - tRoll) / FASS_AUS;
        s = s1;
        q = h.plan.quer + (rand - h.plan.quer) * u;
        dreh = -seite * (Math.PI / 2) * Math.min(1, u / 0.3);
        weg = FASS_WEG + Math.abs(h.plan.quer - rand) * (1 + u);
      } else {
        // ... und zerbricht dort, statt einfach zu verschwinden.
        s = s1;
        q = rand;
        dreh = -seite * (Math.PI / 2);
        weg = FASS_WEG + 2 * Math.abs(h.plan.quer - rand);
        gross = Math.max(0, 1 - (t - tAus) / FASS_WEGBRECHEN);
      }
      const o = ortAufHaupt(strecke, s, q);
      // Scharf nur, wo es sichtbar auf der Bahn rollt — nie im Moment des Erscheinens.
      const scharf = gross > 0.9 && t < tAus;
      return { x: o.x, y: o.y + 0.75, z: o.z, rich: rich + dreh, wert: weg / 0.75, warnung: 0, scharf, laengs: 0.9, quer: 0.9, s, q, gross };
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
    case 'parkt': {
      // Steht, längs zur Fahrt, und hängt an keiner Uhr — man sieht es von Weitem.
      const m = PARKMASS[h.plan.modell ?? 'heuwagen'];
      const q = h.plan.quer * h.halb;
      const o = ortAufHaupt(strecke, h.s, q);
      // Eine Sperre ist so breit, wie der Plan sagt, nicht wie das Modell.
      const quer = h.plan.sperre !== undefined ? h.plan.sperre * h.halb : m.quer;
      return { x: o.x, y: o.y, z: o.z, rich, wert: 0, warnung: 0, scharf: true, laengs: m.laengs, quer, s: h.s, q };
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

/**
 * Wo der Fassstapel steht, aus dem ein Fass auf die Bahn rollt: am Rand, knapp
 * oberhalb der Stelle, an der es losrollt. Fest — er hängt nicht an der Uhr.
 */
export function fassStapel(h: Hindernis, strecke: Strecke): { x: number; y: number; z: number; rich: number; s: number; q: number; r: number } {
  const seite = h.plan.quer >= 0 ? 1 : -1;
  const s = h.s + FASS_WEG / 2 + STAPEL_VOR;
  const q = seite * (h.halb - STAPEL_INNEN);
  const o = ortAufHaupt(strecke, s, q);
  return { x: o.x, y: o.y, z: o.z, rich: Math.atan2(h.tz, h.tx), s, q, r: STAPEL_R };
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

export type Treffer = 'gitter' | 'fass' | 'wagen' | 'kuh' | 'parkt' | null;

/**
 * Trifft das Hindernis ein Kart an Lage (s, quer, y)? Gerechnet in
 * Streckenkoordinaten — das Fallgitter steht quer, der Wagen fährt quer.
 */
export function trifft(h: Hindernis, st: Hindernisstand, strecke: Strecke, s: number, quer: number, y: number): Treffer {
  if (h.plan.art === 'fass') {
    // Der Stapel steht immer, auch wenn gerade kein Fass rollt.
    const p = fassStapel(h, strecke);
    let ds = s - p.s;
    if (ds > strecke.laenge / 2) ds -= strecke.laenge;
    if (ds < -strecke.laenge / 2) ds += strecke.laenge;
    if (Math.abs(y - p.y) < 2 && ds * ds + (quer - p.q) ** 2 < (p.r + 0.6) ** 2) return 'fass';
  }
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
    case 'parkt':
      // Kart-Halbbreite dazu (wie beim Wagen), damit Streifen schon zählt.
      return Math.abs(ds) < st.laengs + 0.7 && Math.abs(dq) < st.quer + 0.7 ? 'parkt' : null;
    case 'kuh':
      // Die Kuh steht quer zur Fahrt: ihre Länge liegt quer zur Strecke.
      return Math.abs(ds) < st.laengs + 0.8 && Math.abs(dq) < st.quer + 0.7 ? 'kuh' : null;
  }
}

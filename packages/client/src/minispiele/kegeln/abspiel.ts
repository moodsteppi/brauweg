/**
 * Abspielen eines Wurfs: welches Physikbild zu welcher Bühnenzeit gehört.
 *
 * Die Physik (game-kegeln/physik.ts) rechnet in festen Schritten und zeichnet
 * 60 Bilder je Sekunde auf. Die Bühne spielt sie nicht stur ab, sondern
 * erzählt: kurzes Ausholen, die Kugel rollt in Echtzeit, beim Einschlag
 * Zeitlupe, danach ein Moment zum Staunen und das Abräumen. Diese Datei ist
 * die reine Zeitrechnung dazu, ohne three und ohne React, damit sie sich
 * prüfen lässt.
 */
import { t } from '../../i18n';
import { tn } from '../../i18n/einsetzen';
import { AUFNAHME_JEDER, BILD_LAENGE } from '@brauweg/game-kegeln/physik';
import { DT } from '@brauweg/game-kegeln/bahn';

export const BILD_DAUER = DT * AUFNAHME_JEDER;
/** Kurzes Ausholen der Kugel bis zum Start der Physik (s); seit dem 02.12.2026 ohne Werfer. */
export const ANLAUF = 0.32;
/** Zeitlupe: Faktor und wie lange (in Physikzeit) um die Ankunft herum. */
export const ZEITLUPE = 0.3;
const LUPE_VOR = 0.1;
const LUPE_NACH = 0.32;
/** Danach läuft das Liegenbleiben etwas schneller ab. */
const NACHLAUF_TEMPO = 1.6;
/** Stehenlassen des Ergebnisses und Abräumen (s, Bühnenzeit). */
export const STAUNEN = 1.5;
export const ABRAEUMEN = 1.7;

export type Phase = 'anlauf' | 'rollen' | 'einschlag' | 'nachlauf' | 'staunen' | 'abraeumen' | 'fertig';

export interface Zeitplan {
  /** Bühnenzeit, zu der die Physik bei Bild 0 beginnt. */
  readonly start: number;
  /** Physikzeit der Ankunft an den Kegeln. */
  readonly ankunft: number;
}

/**
 * Physikzeit zu einer Bühnenzeit (s seit Wurfbeginn). Abschnittsweise
 * linear: 1 bis kurz vor der Ankunft, dann Zeitlupe, dann zügig.
 */
export function physikZeit(buehne: number, plan: Zeitplan, tempo = 1): number {
  const t = (buehne - plan.start) * tempo;
  if (t <= 0) return 0;
  const a = Math.max(0, plan.ankunft - LUPE_VOR);
  if (t <= a) return t;
  const lupeEnde = a + (LUPE_VOR + LUPE_NACH) / ZEITLUPE;
  if (t <= lupeEnde) return a + (t - a) * ZEITLUPE;
  return a + LUPE_VOR + LUPE_NACH + (t - lupeEnde) * NACHLAUF_TEMPO;
}

/** Bühnenzeit, zu der die Physikzeit `p` erreicht ist (Umkehrung von physikZeit). */
export function buehnenZeit(p: number, plan: Zeitplan, tempo = 1): number {
  const a = Math.max(0, plan.ankunft - LUPE_VOR);
  let t: number;
  if (p <= a) t = p;
  else if (p <= a + LUPE_VOR + LUPE_NACH) t = a + (p - a) / ZEITLUPE;
  else t = a + (LUPE_VOR + LUPE_NACH) / ZEITLUPE + (p - a - LUPE_VOR - LUPE_NACH) / NACHLAUF_TEMPO;
  return plan.start + t / tempo;
}

export function phaseZu(buehne: number, plan: Zeitplan, physikEnde: number, tempo = 1): Phase {
  if (buehne < plan.start) return 'anlauf';
  const p = physikZeit(buehne, plan, tempo);
  if (p < plan.ankunft - LUPE_VOR) return 'rollen';
  if (p < plan.ankunft + LUPE_NACH) return 'einschlag';
  if (p < physikEnde) return 'nachlauf';
  const ende = buehnenZeit(physikEnde, plan, tempo);
  if (buehne < ende + STAUNEN) return 'staunen';
  if (buehne < ende + STAUNEN + ABRAEUMEN) return 'abraeumen';
  return 'fertig';
}

/**
 * Liest ein Zwischenbild: Kugel und zehn Kegel, linear bzw. für die Drehung
 * normiert-linear zwischen zwei Aufnahmebildern. `aus` hat BILD_LAENGE Werte
 * und wird wiederverwendet (kein Müll im Bildtakt).
 */
export function zwischenbild(bilder: ArrayLike<number>, anzahl: number, physik: number, aus: Float32Array): void {
  const f = Math.max(0, physik / BILD_DAUER);
  const i = Math.min(anzahl - 1, Math.floor(f));
  const j = Math.min(anzahl - 1, i + 1);
  const w = i === j ? 0 : f - i;
  const a = i * BILD_LAENGE, b = j * BILD_LAENGE;
  for (let k = 0; k < 3; k++) aus[k] = bilder[a + k]! + (bilder[b + k]! - bilder[a + k]!) * w;
  for (let n = 0; n < 10; n++) {
    const o = 3 + n * 7;
    for (let k = 0; k < 3; k++) aus[o + k] = bilder[a + o + k]! + (bilder[b + o + k]! - bilder[a + o + k]!) * w;
    // Quaternionen: kürzester Weg, dann normieren (nlerp reicht bei 60 Bildern je Sekunde).
    let dot = 0;
    for (let k = 3; k < 7; k++) dot += bilder[a + o + k]! * bilder[b + o + k]!;
    const s = dot < 0 ? -1 : 1;
    let len = 0;
    for (let k = 3; k < 7; k++) {
      const v = bilder[a + o + k]! + (s * bilder[b + o + k]! - bilder[a + o + k]!) * w;
      aus[o + k] = v; len += v * v;
    }
    len = Math.sqrt(len) || 1;
    for (let k = 3; k < 7; k++) aus[o + k]! /= len;
  }
}

/** Was ein Wurf zählt, für die große Ansage. */
export function ansage(vorher: number, gefallen: number, ersterWurf: boolean, rinne: boolean): { text: string; art: 'strike' | 'spare' | 'zahl' | 'pech' } {
  let v = 0, g = 0;
  for (let i = 0; i < 10; i++) { if (vorher & (1 << i)) v++; if (gefallen & (1 << i)) g++; }
  if (g === v && v === 10 && ersterWurf) return { text: 'STRIKE!', art: 'strike' };
  if (g === v && v > 0) return { text: 'SPARE!', art: 'spare' };
  if (rinne && g === 0) return { text: t('kegeln.ansage.rinne'), art: 'pech' };
  if (g === 0) return { text: t('kegeln.ansage.daneben'), art: 'pech' };
  if (ersterWurf && v === 10 && istSplit(vorher & ~gefallen)) return { text: `${g} · Split!`, art: 'zahl' };
  return { text: tn('kegeln.ansage.kegel', g), art: 'zahl' };
}

/**
 * Split: Kegel 1 ist gefallen, und unter den stehenden gibt es zwei, zwischen
 * denen in derselben oder der Reihe davor kein Kegel mehr steht.
 */
export function istSplit(stehend: number): boolean {
  if (stehend & 1) return false;
  const reihe = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3];
  const spalte = [0, -1, 1, -2, 0, 2, -3, -1, 1, 3];
  const st = [...Array(10).keys()].filter(i => stehend & (1 << i));
  if (st.length < 2) return false;
  st.sort((a, b) => spalte[a]! - spalte[b]!);
  for (let k = 1; k < st.length; k++) {
    const l = spalte[st[k - 1]!]!, r = spalte[st[k]!]!;
    // Eine Lücke von mehr als einem Platz, die kein anderer (auch gefallener weiter vorn) überbrückt.
    if (r - l > 2 && ![...Array(10).keys()].some(i => (stehend & (1 << i)) && spalte[i]! > l && spalte[i]! < r && reihe[i]! >= 0)) return true;
  }
  return false;
}

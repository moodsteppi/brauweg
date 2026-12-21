/**
 * BroLegends: der Elementstand eines Pinguins, wie ihn die Oberfläche zeigt (Tom, 19.12.2026: „dass ich immer
 * sehe, wie viele Elemente ich habe, welche Stufe ich gerade habe, was die nächste Stufe ist, was die höchste
 * Stufe ist, also alle Stufen").
 *
 * **Hier und nur hier zählt die Oberfläche Elemente.** Übersicht, Händler, Draft und Elementzähler rufen
 * `elementStand` — niemand ruft `zaehle` aus `kern/elemente.ts` direkt. Zählt künftig noch etwas mit (der
 * Grundangriff mit eigenem Element), wird es in `elementStand` und `elementQuellen` ergänzt, und jede Anzeige stimmt.
 *
 * Nichts hier kennt eine feste Zahl: Wie viele Steine es höchstens gibt (`HOECHSTENS`) und bei welchen es eine
 * Stufe gibt (`STUFEN`), kommt aus `kern/elemente.ts`; den Text je Stufe schreibt `bonusText`.
 */

import { AUTOANGRIFFE } from './kern/autoangriff';
import { ELEMENT_REIHE, type Element, HOECHSTENS, STUFEN, bonusText, elementVon, vorschau, zaehle } from './kern/elemente';
import { faehigkeitPer } from './kern/faehigkeiten';
import { GEGENSTAENDE } from './kern/laden';

/** Alles, was Elemente tragen kann: ein Pinguin, oder ein gedachter (Kit und Tasche nach einem Kauf). */
export interface Elementtraeger {
  readonly kit: readonly string[];
  readonly tasche: readonly number[];
  /** Das Element des Auto-Angriffs (`null` oder weggelassen: keiner gewählt). */
  readonly auto?: Element | null;
}

/**
 * >>> DIE EINE ZÄHLSTELLE <<< Wie viele Steine je Element ein Pinguin hat.
 * Fähigkeiten im Kit, das erste Meisterstück je Element in der Tasche und der Auto-Angriff — gezählt wird im Kern
 * (`zaehle`), damit Anzeige und Regeln nie auseinanderlaufen.
 */
export function elementStand(h: Elementtraeger): Record<Element, number> {
  return zaehle(h.kit, h.tasche, h.auto ?? null);
}

/** Der Stand, wenn auf `platz` die Fähigkeit `id` käme — für die Draft-Karte. */
export function elementVorschau(h: Elementtraeger, platz: number, id: string): { element: Element; vorher: number; nachher: number; text: string } | null {
  return vorschau(h.kit, platz, id, h.tasche, h.auto ?? null);
}

/** So viele Steine eines Elements zählen höchstens. */
export const STEINE_HOECHSTENS: number = HOECHSTENS;
/** Bei so vielen Steinen gibt es je eine Stufe, aufsteigend. */
export const STUFEN_REIHE: readonly number[] = [...STUFEN].sort((a, b) => a - b);
/** Die höchste Stufe. */
export const HOECHSTSTUFE: number = STUFEN_REIHE[STUFEN_REIHE.length - 1] ?? 0;

/** Die erreichte Stufe bei so vielen Steinen (0 = noch keine). */
export const stufeBei = (anzahl: number): number => STUFEN_REIHE.filter((s) => s <= anzahl).pop() ?? 0;
/** Die nächste Stufe über so vielen Steinen, `null` = schon die höchste. */
export const naechsteStufe = (anzahl: number): number | null => STUFEN_REIHE.find((s) => s > anzahl) ?? null;
/** Was ein Element bei dieser Stufe bringt — der ganze Satz. */
export const stufenText = (e: Element, stufe: number): string => bonusText(e, stufe);

export interface Elementquelle {
  /** Woher der Stein kommt: eine Fähigkeit, ein Meisterstück oder der Auto-Angriff. */
  art: 'faehigkeit' | 'gegenstand' | 'angriff';
  id: string;
  name: string;
}

/**
 * Der Auto-Angriff eines Pinguins mit seinem Element (kern/autoangriff.ts): Name, Kennung für Bild und Zeichen
 * (`auto-<element>`) und Element. `null`, solange keiner gewählt ist (nur in der Startwahl und in Proben).
 */
export function grundangriff(h: Elementtraeger): { name: string; zeichen: string; element: Element } | null {
  const a = h.auto ? AUTOANGRIFFE[h.auto] : null;
  return a ? { name: a.name, zeichen: a.id, element: a.element } : null;
}

/** Woher die Steine eines Elements kommen: Fähigkeiten im Kit, das Meisterstück in der Tasche (nur eines je Element zählt). */
export function elementQuellen(h: Elementtraeger, e: Element): Elementquelle[] {
  const quellen: Elementquelle[] = [];
  const angriff = grundangriff(h);
  if (angriff?.element === e) quellen.push({ art: 'angriff', id: angriff.zeichen, name: angriff.name });
  for (const id of h.kit) if (id && elementVon(id) === e) quellen.push({ art: 'faehigkeit', id, name: faehigkeitPer(id)?.name ?? id });
  for (const nr of h.tasche) {
    const g = GEGENSTAENDE[nr];
    if (g?.element === e) {
      quellen.push({ art: 'gegenstand', id: g.id, name: g.name });
      break;
    }
  }
  return quellen;
}

/** Das Element, von dem ein Pinguin am meisten hat (bei Gleichstand das erste in der Reihe); `null` ohne Steine. */
export function hauptelement(h: Elementtraeger): Element | null {
  const z = elementStand(h);
  let bestes: Element | null = null;
  for (const e of ELEMENT_REIHE) if (z[e] > 0 && (bestes === null || z[e] > z[bestes])) bestes = e;
  return bestes;
}

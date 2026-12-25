/**
 * Alles, was der Kern von BroLegends an Texten hergibt, als eine flache Liste „Stelle → Text" in der Sprache, die
 * gerade gilt. Grundlage von `sprache.test.ts`: Dort steht der deutsche Wortlaut fest (`deutsch.json`), und das
 * Englische wird nach deutschen Resten abgesucht — über jede Fähigkeit auf jedem Rang, jedes Element auf jeder
 * Stufe, jeden Gegenstand.
 */

import * as kern from '../kern/faehigkeiten';
import { AUTOANGRIFFE, taktWort, weiteWort } from '../kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, bonusText } from '../kern/elemente';
import * as laden from '../kern/laden';
import { WIRKARTEN, WIRKART_REIHE, zahlart } from '../kern/wirkarten';
import { type Markenwert, faehigkeitTipp, faehigkeitWerte, gegenstandMarken, gegenstandTipp } from '../karteninfo';

const marken = (liste: readonly Markenwert[]): string => liste.map((m) => `${m.wert} | ${m.name} | ${m.text}`).join(' || ');

export function bestand(): Record<string, string> {
  const b: Record<string, string> = {};
  for (const z of kern.ZUSTAND_REIHE) {
    b[`zustand.${z}.wort`] = kern.ZUSTAENDE[z].wort;
    b[`zustand.${z}.text`] = kern.ZUSTAENDE[z].text;
  }
  for (const p of [0, 1, 2, 3]) b[`platz.${p}`] = kern.PLATZ_NAMEN[p]!;
  for (const f of kern.FAEHIGKEITEN) {
    b[`faehigkeit.${f.id}.name`] = f.name;
    b[`faehigkeit.${f.id}.zahlart`] = zahlart(f);
    b[`faehigkeit.${f.id}.reichweite`] = kern.reichweiteWort(f);
    b[`faehigkeit.${f.id}.wirkzeit`] = kern.wirkzeitWort(f);
    for (const rang of [1, 2, 3]) {
      // Die erste Zeile ist `beschreibe`.
      b[`faehigkeit.${f.id}.tipp.${rang}`] = faehigkeitTipp(f, rang);
      b[`faehigkeit.${f.id}.marken.${rang}`] = marken(faehigkeitWerte(f, rang));
    }
    b[`faehigkeit.${f.id}.markenTempo`] = marken(faehigkeitWerte(f, 1, 7.46));
  }
  for (const e of ELEMENT_REIHE) {
    b[`element.${e}.name`] = ELEMENTE[e].name;
    b[`element.${e}.kurz`] = ELEMENTE[e].kurz;
    for (let n = 0; n <= 6; n += 1) b[`element.${e}.bonus.${n}`] = bonusText(e, n);
    const a = AUTOANGRIFFE[e];
    b[`auto.${e}`] = [a.name, a.kurz, a.text, taktWort(a), weiteWort(a)].join(' | ');
  }
  for (const w of WIRKART_REIHE) b[`wirkart.${w}`] = `${WIRKARTEN[w].wort} | ${WIRKARTEN[w].text}`;
  for (const k of laden.WERT_REIHE) b[`wert.${k}`] = `${laden.WERT_INFO[k].name} | ${laden.WERT_INFO[k].text} | ${laden.wertText(k, 12.5)}`;
  for (const g of laden.GEGENSTAENDE) {
    b[`ware.${g.id}`] = [g.name, g.wozu, g.passiv?.name ?? '', g.passiv?.text ?? '', g.aktiv?.name ?? '', g.aktiv?.text ?? ''].join(' | ');
    b[`ware.${g.id}.werte`] = laden.gegenstandWerte(g).join(' | ');
    b[`ware.${g.id}.marken`] = marken(gegenstandMarken(g));
    b[`ware.${g.id}.tipp`] = gegenstandTipp(g);
  }
  b['posten.wozu'] = laden.postenWozu();
  return b;
}

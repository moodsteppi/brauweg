/**
 * BroLegends: was auf einer Karte steht (Tom, 19.12.2026: „Es soll cleaner sein … zu viel Text, den ich im Kampf
 * lesen muss"). Eine Fähigkeit oder ein Gegenstand zeigt auf den ersten Blick nur Marken — Zeichen und Zahl —, den
 * ganzen Satz erst beim Draufzeigen oder Antippen. Hier steht, welche Marken das sind und was der Hinweis sagt;
 * Draft, Händler, Übersicht und die Knöpfe im Spiel nehmen dasselbe.
 */

import { type Faehigkeit, RANG_MAX, beschreibe, reichweiteWort, wirkzeitWort } from './kern/faehigkeiten';
import { type Gegenstand, WERT_INFO, WERT_REIHE } from './kern/laden';
import { zahlart } from './kern/wirkarten';

export interface Markenwert {
  zeichen: string;
  wert: string;
  name: string;
  text: string;
  farbe?: string;
}

const zahl = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');
const reihe = (werte: readonly number[], einheit = ''): string => werte.map((x) => zahl(x)).join(' / ') + einheit;

const ZAHL = {
  schaden: { zeichen: 'funken', name: 'Schaden', farbe: '#ffb37a', nach: '' },
  jeSekunde: { zeichen: 'funken', name: 'Schaden je Sekunde', farbe: '#ffb37a', nach: '/s' },
  heilung: { zeichen: 'wa-heilung', name: 'Heilung', farbe: '#7dff9c', nach: '' },
} as const;

/**
 * Die Wertmarken einer Fähigkeit auf `rang`: Schaden (oder Heilung), Abklingzeit, Wirkzeit, Reichweite.
 * `abkling` ist die Abklingzeit, wie sie für diesen Pinguin gilt (mit Fähigkeitstempo); ohne sie der Grundwert.
 */
export function faehigkeitWerte(f: Faehigkeit, rang: number, abkling?: number): Markenwert[] {
  const i = Math.min(RANG_MAX, Math.max(1, rang)) - 1;
  const marken: Markenwert[] = [];
  const art = zahlart(f);
  if (art !== 'keine') {
    const z = ZAHL[art];
    marken.push({ zeichen: z.zeichen, wert: `${zahl(f.schaden[i]!)}${z.nach}`, name: z.name, text: `Je Rang: ${reihe(f.schaden)}`, farbe: z.farbe });
  }
  marken.push({ zeichen: 'sanduhr', wert: `${zahl(abkling ?? f.abkling[i]!)} s`, name: 'Abklingzeit', text: `Je Rang: ${reihe(f.abkling, ' s')}${abkling !== undefined ? '\nMit deinem Fähigkeitstempo gerechnet.' : ''}`, farbe: '#9fd0ff' });
  marken.push({ zeichen: 'uhr', wert: f.wirkzeit <= 0 ? 'sofort' : `${zahl(f.wirkzeit)} s`, name: 'Wirkzeit', text: f.wirkzeit <= 0 ? 'Wirkt sofort.' : `So lange holst du aus, bevor sie wirkt${f.imLauf ? ' — du läufst dabei weiter' : ' — du stehst dabei'}.`, farbe: '#d9c7ff' });
  const r = f.zielart === 'sofort' ? f.radius : f.reichweite;
  marken.push({ zeichen: 'weite', wert: r <= 0 ? 'selbst' : `${zahl(r)} m`, name: 'Reichweite', text: reichweiteWort(f), farbe: '#b6f08a' });
  return marken;
}

/** Der Hinweis einer Fähigkeit: der ganze Satz auf `rang`, darunter die Zahlen je Rang. */
export function faehigkeitTipp(f: Faehigkeit, rang: number): string {
  const zeilen = [beschreibe(f, Math.max(1, rang)), ''];
  if (zahlart(f) !== 'keine') zeilen.push(`${ZAHL[zahlart(f) as keyof typeof ZAHL].name} je Rang: ${reihe(f.schaden)}`);
  zeilen.push(`Abklingzeit je Rang: ${reihe(f.abkling, ' s')}`);
  zeilen.push(`Reichweite: ${reichweiteWort(f)} · ${wirkzeitWort(f)}`);
  return zeilen.join('\n');
}

/** Die Wertmarken eines Gegenstands: je Wert Zeichen und Zahl. */
export function gegenstandMarken(g: Gegenstand): Markenwert[] {
  return WERT_REIHE.filter((k) => g.werte[k]).map((k) => ({
    zeichen: WERT_INFO[k].zeichen,
    wert: `+${zahl(g.werte[k]!)}${WERT_INFO[k].prozent ? ' %' : ''}`,
    name: WERT_INFO[k].name,
    text: WERT_INFO[k].text,
  }));
}

/** Der Hinweis eines Gegenstands: Werte, passive Wirkung, Wirkung zum Auslösen. */
export function gegenstandTipp(g: Gegenstand): string {
  const zeilen: string[] = [];
  const werte = gegenstandMarken(g).map((m) => `${m.wert} ${m.name}`);
  if (werte.length > 0) zeilen.push(werte.join(' · '));
  if (g.passiv) zeilen.push(`Passiv — ${g.passiv.name}: ${g.passiv.text}`);
  if (g.aktiv) zeilen.push(`Auslösen — ${g.aktiv.name} (${zahl(g.aktiv.abkling)} s): ${g.aktiv.text}`);
  if (zeilen.length === 0) zeilen.push(g.wozu);
  return zeilen.join('\n\n');
}

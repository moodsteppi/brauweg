/**
 * BroLegends: was auf einer Karte steht (Tom, 19.12.2026: „Es soll cleaner sein … zu viel Text, den ich im Kampf
 * lesen muss"). Eine Fähigkeit oder ein Gegenstand zeigt auf den ersten Blick nur Marken — Zeichen und Zahl —, den
 * ganzen Satz erst beim Draufzeigen oder Antippen. Hier steht, welche Marken das sind und was der Hinweis sagt;
 * Draft, Händler, Übersicht und die Knöpfe im Spiel nehmen dasselbe.
 */

import { hatText, t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { type Faehigkeit, RANG_MAX, angezeigteWeite, beschreibe, reichweiteWort, wirkzeitWort } from './kern/faehigkeiten';
import { type Gegenstand, WERT_INFO, WERT_REIHE, plusWert } from './kern/laden';
import { prozent, ziffern } from './kern/texte';
import { BEUTE, type MONSTER } from './kern/welt';
import { zahlart } from './kern/wirkarten';

export interface Markenwert {
  zeichen: string;
  wert: string;
  name: string;
  text: string;
  farbe?: string;
}

const zahl = (x: number): string => ziffern(Math.round(x * 10) / 10);
const reihe = (werte: readonly number[]): string => werte.map((x) => zahl(x)).join(' / ');

/** Funktionen statt fester Wörter: Die Tabelle entsteht beim Laden, die Sprache kann danach wechseln. */
const ZAHL = {
  schaden: { zeichen: 'funken', farbe: '#ffb37a', name: () => t('brolegends.kern.karte.schaden'), jeRang: (werte: string) => tf('brolegends.kern.karte.schadenJeRang', { werte }) },
  jeSekunde: { zeichen: 'funken', farbe: '#ffb37a', name: () => t('brolegends.kern.karte.jeSekunde'), jeRang: (werte: string) => tf('brolegends.kern.karte.jeSekundeJeRang', { werte }) },
  heilung: { zeichen: 'wa-heilung', farbe: '#7dff9c', name: () => t('brolegends.kern.karte.heilung'), jeRang: (werte: string) => tf('brolegends.kern.karte.heilungJeRang', { werte }) },
} as const;

/** „dreimal" / „three times": kleine Anzahlen als Wort, darüber mit Ziffer. */
export function malWort(n: number): string {
  const key = `brolegends.mal.${n}`;
  return hatText(key) ? t(key) : tf('brolegends.mal.mehr', { n: ziffern(n) });
}

/** Was ein erlegtes Monster bringt, in einem Satz. Die Zahlen kommen aus `BEUTE`, nie aus dem Wörterbuch. */
export function monsterText(typ: keyof typeof MONSTER): string {
  const { robbe, yeti, drache } = BEUTE;
  switch (typ) {
    case 'robbe':
      return tf('brolegends.monster.robbe.text', { prozent: ziffern(prozent(robbe.heilung)) });
    case 'yeti':
      return tf('brolegends.monster.yeti.text', { dauer: ziffern(yeti.dauer), prozent: ziffern(prozent(yeti.faktor - 1)) });
    case 'drache':
      return tf('brolegends.monster.drache.text', { prozent: ziffern(prozent(drache.anteil)), mal: malWort(drache.hoechstens) });
  }
}

/** Der Hinweis am Drachenfeuer: was je Drache dazukommt und was `stapel` Drachen gerade bringen. */
export function drachenkraftText(stapel: number): string {
  const { anteil, hoechstens } = BEUTE.drache;
  return tf('brolegends.drachenkraft.text', { prozent: ziffern(prozent(anteil)), mal: malWort(hoechstens), n: ziffern(prozent(anteil * stapel)) });
}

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
    const n = zahl(f.schaden[i]!);
    marken.push({ zeichen: z.zeichen, wert: art === 'jeSekunde' ? tf('brolegends.kern.karte.zahlJeSekunde', { n }) : n, name: z.name(), text: tf('brolegends.kern.karte.jeRang', { werte: reihe(f.schaden) }), farbe: z.farbe });
  }
  const jeRang = tf('brolegends.kern.karte.jeRangSekunden', { werte: reihe(f.abkling) });
  marken.push({
    zeichen: 'sanduhr',
    wert: tf('brolegends.kern.sekunden', { n: zahl(abkling ?? f.abkling[i]!) }),
    name: t('brolegends.kern.karte.abklingzeit'),
    text: abkling !== undefined ? `${jeRang}\n${t('brolegends.kern.karte.mitTempo')}` : jeRang,
    farbe: '#9fd0ff',
  });
  const sofort = f.wirkzeit <= 0;
  marken.push({
    zeichen: 'uhr',
    wert: sofort ? t('brolegends.kern.sofort') : tf('brolegends.kern.sekunden', { n: zahl(f.wirkzeit) }),
    name: t('brolegends.kern.karte.wirkzeit'),
    text: sofort ? t('brolegends.kern.karte.wirktSofort') : f.imLauf ? t('brolegends.kern.karte.ausholenLauf') : t('brolegends.kern.karte.ausholenSteht'),
    farbe: '#d9c7ff',
  });
  const r = angezeigteWeite(f);
  marken.push({ zeichen: 'weite', wert: r <= 0 ? t('brolegends.kern.karte.selbst') : tf('brolegends.kern.meter', { n: zahl(r) }), name: t('brolegends.kern.karte.reichweite'), text: reichweiteWort(f), farbe: '#b6f08a' });
  return marken;
}

/** Der Hinweis einer Fähigkeit: der ganze Satz auf `rang`, darunter die Zahlen je Rang. */
export function faehigkeitTipp(f: Faehigkeit, rang: number): string {
  const zeilen = [beschreibe(f, Math.max(1, rang)), ''];
  const art = zahlart(f);
  if (art !== 'keine') zeilen.push(ZAHL[art].jeRang(reihe(f.schaden)));
  zeilen.push(tf('brolegends.kern.karte.abklingJeRang', { werte: reihe(f.abkling) }));
  zeilen.push(tf('brolegends.kern.karte.reichweiteZeile', { weite: reichweiteWort(f), wirkzeit: wirkzeitWort(f) }));
  return zeilen.join('\n');
}

/** Die Wertmarken eines Gegenstands: je Wert Zeichen und Zahl. */
export function gegenstandMarken(g: Gegenstand): Markenwert[] {
  return WERT_REIHE.filter((k) => g.werte[k]).map((k) => ({
    zeichen: WERT_INFO[k].zeichen,
    wert: plusWert(k, zahl(g.werte[k]!)),
    name: WERT_INFO[k].name,
    text: WERT_INFO[k].text,
  }));
}

/** Der Hinweis eines Gegenstands: Werte, passive Wirkung, Wirkung zum Auslösen. */
export function gegenstandTipp(g: Gegenstand): string {
  const zeilen: string[] = [];
  const werte = gegenstandMarken(g).map((m) => `${m.wert} ${m.name}`);
  if (werte.length > 0) zeilen.push(werte.join(' · '));
  if (g.passiv) zeilen.push(tf('brolegends.kern.karte.passiv', { name: g.passiv.name, text: g.passiv.text }));
  if (g.aktiv) zeilen.push(tf('brolegends.kern.karte.ausloesen', { name: g.aktiv.name, n: zahl(g.aktiv.abkling), text: g.aktiv.text }));
  if (zeilen.length === 0) zeilen.push(g.wozu);
  return zeilen.join('\n\n');
}

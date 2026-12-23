/**
 * Was die Anzeige über den Kopf hinaus aus der Sicht braucht, auf das verkürzt, was man wirklich sieht. React
 * zeichnet dadurch nur neu, wenn sich auf dem Bildschirm etwas ändert, nicht mit jeder der 20 Sichten je Sekunde.
 */
import { useEffect, useState } from 'react';

import { HAUS } from '@brauweg/schuhkarton-kern/haus';
import type { GeschenkArt, MenschId, MoebelArt, Punkt, Sicht, Wand, WunschArt, Zeichen, Zimmer } from '@brauweg/schuhkarton-kern/typen';
import { ALIEN, LAERM, WUNSCH, WUENSCHE } from '@brauweg/schuhkarton-kern/werte';

import type { Spielablauf } from '../../spielablauf';
import { eigeneFigur } from '../../vorhersage';
import { anlaufAus, griffwarnung, kippwarnung, type Griffwarnung } from '../../warnung';
import { knopfAus, type Knopfstand } from './knopf';
import { moebelUnter } from './ziel';

/** schaut = am Tag ganz normal; wach = nachts geweckt, die Lampe ist an. */
export type Alienblick = 'schaut' | 'weg' | 'schlaeft' | 'wach';
export type Stufe = 0 | 1 | 2 | 3;
export interface Wahl { angebot: WunschArt[]; meine: WunschArt[]; andere: Partial<Record<WunschArt, MenschId[]>>; /** 0 bis 1 */ rest: number }
/** Was das Alien außer Schenken und Prüfen gerade darf. Jedes Feld ist null, solange der Kern es ablehnen würde. */
export interface Eingriffe {
  /** Seite, auf der die Hand steht; dorthin kippt das Haus. */
  kippen: -1 | 1 | null;
  /** Kennung der Kiste. */
  schuetteln: number | null;
  /** Eine Wand steht offen: diese einsetzen. Sonst die nächste zur Hand abheben. */
  wand: { wand: Wand; hoch: boolean } | null;
}
export interface Wunschregal { wunsch: WunschArt; dinge: GeschenkArt[] }

export interface Anzeigelage {
  knopf: Knopfstand;
  blick: Alienblick;
  /** Die eigene Figur ist über der Kante und sieht nur noch zu. */
  frei: boolean;
  /** Wie laut es im Haus ist, in drei Stufen. */
  laerm: Stufe;
  wahl: Wahl | null;
  zeichen: Zeichen | null;
  /** Alien: das Regal, das der Server zeigt. Leer, solange er noch nichts geschickt hat. */
  auswahl: Wunschregal[];
  geschenk: GeschenkArt | null;
  /** Möbel unter der eigenen Hand. */
  ziel: { id: number; art: MoebelArt } | null;
  /** Anteil des Wegschauens, der noch bleibt, 0 bis 1. */
  wegRest: number;
  geraeusche: { zimmer: Zimmer; stufe: 1 | 2 | 3; um: number }[];
  /** Mensch: Die Hand holt gerade aus, und es betrifft einen selbst. */
  griff: Griffwarnung | null;
  /** Das Haus kippt gleich. 1 = die Seite mit großem x sinkt. */
  kippt: -1 | 1 | null;
  eingriffe: Eingriffe;
}

/** So lange bleibt ein gehörtes Geräusch auf dem Bild des schlafenden Alien. */
const NACHHALL = 2;

export const laermstufe = (pegel: number): Stufe =>
  pegel < LAERM.hoerbar ? 0 : pegel < LAERM.stufen[0] ? 1 : pegel < LAERM.stufen[1] ? 2 : 3;

function wahlAus(s: Sicht): Wahl | null {
  const g = s.wuensche.geheim, ich = s.ich.mensch;
  if (!g || ich === null || s.uhr.phase !== 'tag' || s.wuensche.gewaehlt.length > 0 || g.angebot.length === 0) return null;
  const andere: Wahl['andere'] = {};
  for (const [id, stimmen] of Object.entries(g.stimmen)) {
    if (Number(id) !== ich) for (const w of stimmen ?? []) (andere[w] ??= []).push(Number(id) as MenschId);
  }
  const rest = 1 - (s.uhr.dauer - s.uhr.rest) / WUNSCH.wahlzeit;
  return { angebot: g.angebot, meine: g.stimmen[ich] ?? [], andere, rest: Math.round(Math.min(1, Math.max(0, rest)) * 30) / 30 };
}

const WAENDE: readonly Wand[] = ['vorn', 'links', 'rechts'];
/** Ab hier gilt eine Wand als abgehoben; darunter setzt sie sich gerade erst in Bewegung oder zurück. */
const WAND_OFFEN = 0.5;

/** Spiegelt die Bedingungen des Kerns (alien-hand.ts, kippen.ts, paket.ts), damit kein Knopf ins Leere geht. */
export function eingriffeAus(s: Sicht, hand: Punkt | null): Eingriffe {
  const a = s.alien, nichts: Eingriffe = { kippen: null, schuetteln: null, wand: null };
  if (s.ich.rolle !== 'alien' || s.blind || !a.wach || s.uhr.phase === 'ende') return nichts;
  const breite = s.zimmer * HAUS.zimmerBreite, ort = hand ?? a.hand;
  const frei = a.haelt === null && a.prueft === null && a.becher === null && anlaufAus(s) === null && kippwarnung(s) === null;
  const offen = WAENDE.find((w) => a.waende[w] > WAND_OFFEN);
  const weit: Record<Wand, number> = { vorn: Math.abs(HAUS.tiefe - ort.z), links: Math.abs(ort.x), rechts: Math.abs(breite - ort.x) };
  const naechste = WAENDE.reduce((x, w) => (weit[w] < weit[x] ? w : x));
  const p = s.wege.paket.kiste, kiste = s.teile.paket?.schuettelnFrei === true && a.haelt === null ? s.moebel.find((m) => m.id === p) : undefined;
  const ruht = kiste && kiste.getragenVon === null && !kiste.inDerHand && kiste.auf === null && kiste.zustand !== 'gezogen' && kiste.zustand !== 'wackelt' && !s.moebel.some((m) => m.auf === kiste.id);
  return {
    kippen: a.eigen?.kippenFrei && frei && a.neigung === 0 ? (ort.x < breite / 2 ? -1 : 1) : null,
    schuetteln: ruht ? kiste.id : null,
    wand: offen ? { wand: offen, hoch: false } : frei && s.uhr.phase !== 'tischflucht' ? { wand: naechste, hoch: true } : null,
  };
}

/** Das Regal, wie es nach den Werten des Kerns aussehen muss. Damit steht es da, bevor der Server geantwortet hat. */
export const vorauswahl = (gewaehlt: readonly WunschArt[], erfuellt: readonly boolean[]): Wunschregal[] =>
  gewaehlt.filter((_, i) => !erfuellt[i]).map((wunsch) => ({ wunsch, dinge: [...WUENSCHE[wunsch].dinge] }));

export function lageAus(s: Sicht, hand: { x: number; z: number } | null): Anzeigelage {
  const { alien: a } = s, nacht = s.uhr.phase === 'nacht', alien = s.ich.rolle === 'alien';
  const ziel = alien && hand && !s.blind ? moebelUnter(s.moebel, hand) : null;
  return {
    knopf: knopfAus(s),
    blick: a.schautWeg ? 'weg' : !a.wach ? 'schlaeft' : nacht ? 'wach' : 'schaut',
    frei: eigeneFigur(s)?.ort === 'frei',
    laerm: laermstufe(s.laerm.pegel),
    wahl: wahlAus(s),
    zeichen: eigeneFigur(s)?.zeichen ?? null,
    auswahl: a.eigen?.regal.offen ? a.eigen.regal.auswahl.filter((r) => r.dinge.length > 0) : [],
    geschenk: a.haelt?.art === 'geschenk' ? a.haelt.ding : null,
    ziel: ziel && { id: ziel.id, art: ziel.art },
    wegRest: a.schautWeg && a.eigen ? Math.round(Math.min(1, Math.max(0, (a.eigen.regal.wegBis - s.zeit) / ALIEN.wegschauen)) * 20) / 20 : 0,
    geraeusche: alien ? s.laerm.grob.filter((g) => s.zeit - g.um < NACHHALL).map(({ zimmer, stufe, um }) => ({ zimmer, stufe, um })) : [],
    griff: alien ? null : griffwarnung(s),
    kippt: kippwarnung(s),
    eingriffe: eingriffeAus(s, hand),
  };
}

const TAKT_MS = 50;
/** Eigener Takt statt eines Hakens im Bild der Szene: Ohne WebGL gibt es kein Bild, die Anzeige aber schon. */
export function useAnzeigelage(ablauf: Spielablauf): Anzeigelage | null {
  const [lage, setLage] = useState<Anzeigelage | null>(() => (ablauf.sicht ? lageAus(ablauf.sicht, ablauf.hand.hand) : null));
  useEffect(() => {
    let alt = '';
    const nachsehen = (): void => {
      const s = ablauf.sicht;
      if (!s) return;
      const neu = lageAus(s, ablauf.hand.hand), text = JSON.stringify(neu);
      if (text === alt) return;
      alt = text;
      setLage(neu);
    };
    nachsehen();
    const uhr = setInterval(nachsehen, TAKT_MS);
    return () => clearInterval(uhr);
  }, [ablauf]);
  return lage;
}

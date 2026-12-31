import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenFreund, GruppenSicht } from '../api';
import { setzeSprachwahl, t } from '../i18n';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import { probeKonto } from '../screens/probe-konto';
import { GolfGruppe } from './GolfGruppe';
import { MODI, type Modus } from './lobby';
import { ModusBlatt, StartGruppe } from './StartGruppe';

/*
 * Startseite, Gruppe, „Modus wählen“ und „Spieler einladen“ auf Englisch
 * (Paket 6, 23.12.2026). Bis dahin standen dort rund 300 deutsche Texte fest
 * im Code; wer Englisch gewählt hatte, sah eine halb deutsche Startseite, und
 * keine Probe merkte es: Die Wörterbuch-Probe vergleicht nur Schlüssel, und
 * ein Text ohne Schlüssel hat keinen.
 *
 * Darum wird hier gezeichnet und gelesen, was wirklich dasteht — auch, was nur
 * die Vorlesehilfe sagt. Die Gegenprobe am Ende zeichnet dieselben Stellen auf
 * Deutsch und verlangt Funde: Ein Sucher, der nie etwas findet, wäre immer grün.
 */

const stand = vi.hoisted(() => ({ abruf: null as GruppenAbruf | null }));

vi.mock('./echteGruppe', async (original) => {
  const echt = await original<typeof import('./echteGruppe')>();
  return {
    ...echt,
    // Ohne Abruf die Probe mit Beispielfreunden, mit Abruf die echte Gruppe.
    useEchteGruppe: () => (stand.abruf ? { art: 'echt', abruf: stand.abruf, neu: vi.fn(), setze: vi.fn() } : { art: 'probe', abruf: null, neu: vi.fn(), setze: vi.fn() }),
  };
});

/* ---------------------------- der Sucher -------------------------------- */

/** Eigennamen, die auch auf Englisch so heißen — sonst schlügen Umlaut und Wortliste an. */
const EIGENNAMEN = /Göttingen(?: Raid)?|Würfelglanz|Kartenmanufaktur|Bauernskat|Doppelkopf|Tafelrunde|Partykiste|Zauberer|Schwimmen|Burghof|Piratenbucht|Eisberg|Wolkeninseln|Vulkangipfel/g;

/** Wörter, die es im Englischen nicht gibt. „die“, „war“, „Spiel“-los Mehrdeutiges fehlt mit Absicht. */
const DEUTSCH = /(?<![\p{L}])(und|oder|der|das|dem|den|ein|eine|einen|einem|einer|ist|sind|nicht|kein|keine|keinen|mit|ohne|von|vom|zum|zur|bei|auf|aus|noch|schon|gerade|gleich|hier|dein|deine|deinen|euch|ihr|wir|ich|du|sich|wird|werden|kann|allein|alle|Spiel|Spiele|Spieler|Spielen|spielt|Gruppe|Freund|Freunde|Einladen|Einladung|Eingeladen|Anfragen|Beitreten|Bereit|Modus|Regeln|Kurs|Strecke|Runde|Runden|Karten|Teilen|Suche|Suchen|Fertig|Aufgaben|Beispiel|Punkte|Sterne|Bahnen|Stufe|Platz|Los)(?![\p{L}])/iu;

/** Deutsche Wörterbuchtexte, die auf Englisch anders lauten: So fällt auch auf, was kein Wort aus der Liste enthält. */
const NUR_DEUTSCH: ReadonlySet<string> = (() => {
  const englisch = new Set(Object.values(en).flatMap((bereich) => Object.values(bereich)));
  return new Set(Object.values(de).flatMap((bereich) => Object.values(bereich)).filter((text) => /\p{L}{3}/u.test(text) && !englisch.has(text)));
})();

/** Ein Schlüssel statt eines Textes: `t()` gibt ihn zurück, wenn das Wörterbuch ihn nicht kennt. */
const SCHLUESSEL = /^[a-z][\w-]*(\.[\w-]+)+$/;

function istFalsch(text: string): boolean {
  const ohneNamen = text.replace(EIGENNAMEN, '');
  return /[äöüß]/i.test(ohneNamen) || DEUTSCH.test(ohneNamen) || (NUR_DEUTSCH.has(text) && /\p{L}/u.test(ohneNamen)) || SCHLUESSEL.test(text);
}

/** Alles, was jemand liest oder vorgelesen bekommt. */
function texte(): string[] {
  const alle: string[] = [];
  // Das Kistenregal gehört zu Paket 4 und zieht dort um; hier würde es nur dessen offene Texte melden.
  const zaehlt = (el: Element | null): boolean => !el?.closest('.kr, script, style, code');
  const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (lauf.nextNode()) if (zaehlt(lauf.currentNode.parentElement)) alle.push(lauf.currentNode.textContent ?? '');
  for (const el of [...document.body.querySelectorAll('*')].filter(zaehlt))
    for (const name of ['aria-label', 'title', 'placeholder', 'alt', 'aria-description', 'aria-valuetext', 'aria-roledescription']) alle.push(el.getAttribute(name) ?? '');
  return alle.map((text) => text.trim()).filter((text) => /\p{L}{2}/u.test(text));
}

const gelesen = new Set<string>();
const funde = new Set<string>();
/** Nach jedem Schritt aufrufen — gesammelt statt sofort geworfen, damit ein Lauf alle Stellen nennt. */
function lies(ort: string): void {
  for (const text of texte()) {
    gelesen.add(text);
    if (istFalsch(text)) funde.add(`${ort}: ${text}`);
  }
}

/* ---------------------------- die Stellen ------------------------------- */

const klick = (el: Element | null | undefined): void => {
  // Laut statt still: Trifft ein Schritt nichts, läse der Test dieselbe Seite noch einmal und bliebe grün.
  if (!el) throw new Error('Knopf fehlt — die Seite ist anders aufgebaut als dieser Test');
  fireEvent.click(el);
};
const eins = (selektor: string, nr = 0): Element | undefined => document.querySelectorAll(selektor)[nr];
const warte = (ms = 0): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function start(abruf: GruppenAbruf | null = null): void {
  cleanup();
  stand.abruf = abruf;
  render(<StartGruppe me={probeKonto({ displayName: 'Pippin' })} onPick={vi.fn()} onHeute={vi.fn()} onBelohnungen={vi.fn()} onShop={vi.fn()} onLernen={vi.fn()} />);
}

const freund = (id: string, name: string, rest: Partial<GruppenFreund> = {}): GruppenFreund => ({ id, name, online: true, inGruppe: false, gruppengroesse: 1, mitMir: false, skin: null, ...rest });

function abruf(rest: Partial<GruppenSicht> = {}, mehr: Partial<GruppenAbruf> = {}): GruppenAbruf {
  return {
    gruppe: {
      id: 'g1',
      code: 'ABCD',
      fuehrt: 'k1',
      ich: 'k1',
      mitglieder: [
        { id: 'k1', name: 'Pippin', bereit: true, online: true, emote: null, skin: null },
        { id: 'k2', name: 'Tom', bereit: false, online: true, emote: null, skin: null },
        { id: 'k3', name: 'Robin', bereit: false, online: false, emote: null, skin: null },
      ],
      modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' },
      tisch: null,
      suche: null,
      ...rest,
    },
    einladungen: [],
    freunde: [freund('f1', 'Fiete'), freund('f2', 'Anne', { online: false }), freund('f3', 'Kalle', { inGruppe: true, gruppengroesse: 3 }), freund('k2', 'Tom', { inGruppe: true, gruppengroesse: 3, mitMir: true })],
    clan: { name: 'Polar', mitglieder: [freund('c1', 'Nele'), freund('c2', 'Ben', { online: false })] },
    ...mehr,
  };
}

async function startseite(): Promise<void> {
  start();
  lies('Startseite');
  klick(eins('.sg-spielen'));
  lies('Countdown');
  await warte(6000);
  lies('nach dem Countdown');
  start();
  klick(eins('.sg-probe'));
  lies('Probe');
  klick(eins('.sg-probe-liste button'));
  lies('Einladung');
  klick(eins('.sg-einladung .sg-gold'));
  await warte(300);
  lies('beigetreten');
  start(abruf({}, { gruppe: null, einladungen: [{ id: 'e1', von: { id: 'f1', name: 'Fiete', skin: null }, groesse: 2, modus: 'skat' }] }));
  lies('echte Einladung');
}

async function gruppe(): Promise<void> {
  start(abruf());
  lies('Gruppe, ich führe');
  klick(eins('.sg-spielen'));
  await warte(200);
  lies('Gruppe, Start versucht');
  start(abruf({ ich: 'k2' }));
  lies('Gruppe, nicht bereit');
  start(abruf({ ich: 'k2', mitglieder: abruf().gruppe!.mitglieder.map((m) => ({ ...m, bereit: true })) }));
  lies('Gruppe, alle bereit');
  for (const ich of ['k1', 'k2']) {
    start(abruf({ ich, suche: { gameId: 'doppelkopf', restMs: 15_000, suchende: 2 } }));
    lies('Suche');
    start(abruf({ ich, countdownRest: 3000 }));
    lies('Gruppen-Countdown');
  }
  start(abruf({ modus: { spiel: 'brochess', art: null, auffuellen: 'online' } }));
  lies('zu viele für den Modus');
  klick(eins('.sg-spielen'));
  lies('zu viele, gedrückt');
  start(abruf());
  klick(eins('.sg-status button'));
  await warte(200);
  lies('verlassen');
  // Die Emotes hängen am eigenen Pinguin.
  start();
  klick(screen.getByRole('button', { name: t('sg.figur.ich') }));
  lies('Emotes');
  // Freunde: Liste, Anfragen, Suche — als Probe und mit Server, einmal ohne jeden Freund.
  for (const mit of [null, abruf(), abruf({}, { gruppe: null, freunde: [], clan: null })]) {
    start(mit);
    klick(eins('.sg-oben .sg-rund'));
    await warte();
    lies('Freunde');
    klick(eins('.sg-reiter button', 1));
    await warte();
    lies('Freunde, Anfragen');
    if (!mit) {
      klick(eins('.sg-zwei-klein .sg-gold'));
      await warte();
      lies('Freunde, Anfrage angenommen');
    }
    klick(eins('.sg-reiter button', 2));
    fireEvent.change(document.querySelector('.sg-suchfeld input')!, { target: { value: 'Eis' } });
    await warte(400);
    lies('Freunde, Suche');
  }
}

async function modusWaehlen(): Promise<void> {
  for (const mit of [null, abruf()]) {
    start(mit);
    klick(eins('.sg-moduswahl, .sg-wechseln'));
    await warte();
    lies('Modus wählen');
    const kacheln = document.querySelectorAll('.sg-modus-kachel').length;
    for (let i = 0; i < kacheln; i += 1) {
      klick(eins('.sg-modus-kachel', i));
      await warte();
      const spiel = eins('.sg-modus-kachel', i)?.textContent ?? '';
      lies(`Modus ${spiel}`);
      const regeln = eins('.sg-optionen-knopf:not(.sg-lern-knopf)');
      if (!regeln) continue;
      klick(regeln);
      lies(`Regeln ${spiel}`);
      klick(eins('.sg-optionen-innen > .sg-gold'));
    }
    fireEvent.change(document.querySelector('.sg-spielsuche')!, { target: { value: 'qqqq' } });
    lies('Modus, kein Treffer');
  }
  // Mit Regelsatz erscheinen Hausregeln, Bots und Asse — die Liste aus dem Umfang führt nicht jedes Spiel.
  for (const spiel of ['schwimmen', 'doppelkopf', 'golf', 'easypoker', 'brochess', 'kart', 'filler', 'partykiste', 'raid', 'maumau', 'mememory']) {
    // Alle Spielarten, die das Wörterbuch kennt: Ohne Server kämen sonst nur die paar aus `lobby.ts`.
    // „Zu viert“ bei Farbduell legt der Bildschirm selbst dazu.
    const arten = Object.values(de).flatMap((bereich) => Object.keys(bereich)).flatMap((k) => (k.startsWith(`spielart.${spiel}.`) && k.endsWith('.name') && k !== 'spielart.filler.vier.name' ? [{ id: k.split('.')[2]!, name: t(k) }] : []));
    const modus: Modus = { ...(MODI.find((m) => m.spiel === spiel) ?? { spiel, name: spiel === 'raid' ? 'Göttingen Raid' : t(`game.${spiel}`), kategorie: 'denken', min: 2, max: 6 }), ...(arten.length ? { arten } : {}) };
    cleanup();
    render(
      <ModusBlatt fehler="" katalog={[modus]} gruppe={1} modus={{ spiel, art: modus.arten?.[0]?.id, config: spiel === 'doppelkopf' ? { deck: 'with9' } : { asse: 'feuer', modus: 'klassisch' } }}
        gedaechtnis={{}} auffuellen="bots" onWahl={vi.fn()} onZu={vi.fn()} />,
    );
    await warte();
    const regeln = eins('.sg-optionen-knopf:not(.sg-lern-knopf)');
    if (regeln) klick(regeln);
    lies(`Regelsatz ${spiel}`);
  }
  // Die Golf-Seite der Gruppe mit Kursen, Regeln und Reise.
  cleanup();
  render(<GolfGruppe gruppe={[{ id: 'ich', name: 'Pippin', figur: 'basis', fuehrt: true }]} kurs="burghof" onKurs={vi.fn()} onZurueck={vi.fn()} onLos={vi.fn()} />);
  lies('Golf-Seite');
  const knoepfe = document.querySelectorAll('button').length;
  for (let i = 0; i < knoepfe; i += 1) {
    cleanup();
    render(<GolfGruppe gruppe={[{ id: 'ich', name: 'Pippin', figur: 'basis', fuehrt: true }]} kurs="burghof" onKurs={vi.fn()} onZurueck={vi.fn()} onLos={vi.fn()} />);
    klick(eins('button', i));
    lies('Golf-Seite');
  }
}

async function einladen(): Promise<void> {
  start();
  klick(eins('.sg-plus'));
  lies('Einladen');
  klick(eins('.sg-freund .sg-gold'));
  lies('Einladen, eingeladen');
  await warte(4000);
  lies('Einladen, beigetreten');
  for (const mit of [abruf(), abruf({}, { gruppe: null, freunde: [], clan: null })]) {
    start(mit);
    klick(eins('.sg-plus'));
    await warte();
    lies('Einladen mit Server');
  }
}

const STELLEN = [
  ['Startseite', startseite],
  ['Gruppe und Freunde', gruppe],
  ['Modus wählen', modusWaehlen],
  ['Spieler einladen', einladen],
] as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  // jsdom kann nicht wegnavigieren und kennt kein Rollen — beides ist hier nicht gefragt.
  Element.prototype.scrollTo ??= () => undefined;
  gelesen.clear();
  funde.clear();
});
afterEach(() => {
  cleanup();
  stand.abruf = null;
  setzeSprachwahl('de');
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('auf Englisch steht kein deutscher Text', () => {
  it.each(STELLEN)('%s', async (_name, zeichne) => {
    setzeSprachwahl('en');
    await zeichne();
    expect([...funde].sort()).toEqual([]);
    expect(gelesen.size).toBeGreaterThan(10);
  }, 60_000);

  // Meldungen nach einem Serverfehler zeichnet hier niemand — für sie gilt wenigstens das Wörterbuch.
  it('auch nicht in den Texten, die nur nach einer Antwort des Servers erscheinen', () => {
    expect(Object.entries(en.startgruppe!).filter(([, text]) => istFalsch(text.replace(/\{\w+\}/g, '')))).toEqual([]);
  });
});

describe('der Sucher findet Deutsch', () => {
  it.each(STELLEN)('%s auf Deutsch gezeichnet schlägt an', async (_name, zeichne) => {
    setzeSprachwahl('de');
    await zeichne();
    expect(funde.size).toBeGreaterThan(10);
  }, 60_000);

  it('ein einzelner fester Text zwischen englischen fällt auf, Eigennamen nicht', () => {
    for (const text of ['Freund einladen', 'Suche 0:07', '3 von 8', 'Zurück', 'sg.gibtsNicht']) expect(istFalsch(text), text).toBe(true);
    for (const text of ['Göttingen Raid', 'Doppelkopf · with bots', 'Golf · Piratenbucht', 'Invite a friend', 'Pippin']) expect(istFalsch(text), text).toBe(false);
  });
});

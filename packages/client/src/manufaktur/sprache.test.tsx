/** Kartenmanufaktur auf Englisch: Jede Ansicht einmal aufrufen und nach deutschen Resten und rohen Schlüsseln absuchen. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Aktion, type FaehigkeitArt, type ManufakturStand, type Rang, type StationArt, type Ziel,
  AUFTRAGSABZEICHEN, AUFTRAGSARTEN, EINTRAEGE, MAX_MANUFAKTUR, MAX_PRESSEN, RAENGE, ZIELKETTE,
  artenVon, auftragsangebote, ausbauVorschau, besetze, handle, neuePresse, neuerStand, renovierVorschau, werkstattChronik,
} from '@brauweg/manufaktur-kern';
import { hatText, setzeSprachwahl, t } from '../i18n';
import { tn } from '../i18n/einsetzen';
import de from '../i18n/de/manufaktur';
import en from '../i18n/en/manufaktur';
import deFehler from '../i18n/de/fehler';
import enFehler from '../i18n/en/fehler';
import type { ManufakturAntwort } from './sicht';

const { manufaktur, manufakturAktion } = vi.hoisted(() => ({ manufaktur: vi.fn(), manufakturAktion: vi.fn() }));
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, manufaktur, manufakturAktion } };
});
vi.mock('../klang', () => ({ spiele: vi.fn() }));
vi.mock('./szene/Szene', () => ({ Szene: { erstelle: async () => null } }));

import { LeerlaufBlatt } from './Blaetter';
import { Kartenmanufaktur } from './Kartenmanufaktur';
import { faehigkeitText, kartenart, manufakturName, rangName, stationName, zielText } from './namen';
import { talerText } from './zahlen';

// Namen, die auf Englisch absichtlich deutsch bleiben (Kopf von en/manufaktur.ts).
const NAMEN = /Kartenmanufaktur|Doppelkopf|Zauberer|Schafkopf/g;
const DEUTSCH = /[äöüß„]|\b(du|dein|deine|deinen|deiner|der|das|den|dem|ein|eine|einen|und|oder|mit|auf|ist|sind|noch|nicht|nur|bis|zum|erst|ab|alle|hier|für|fürs|stufe|stufen|etage|etagen|presse|pressen|paternoster|versand|werkstatt|werkstattbuch|manufaktur|meisterschule|jungmeister|obermeister|lehrbrief|lehrbriefe|auftrag|auftragsbrett|lieferung|siegel|taler|münzen|kiste|packtisch|wagen|schutt|bauarbeiten|baustelle|renovieren|renoviert|umziehen|jubiläum|stern|sterne|ziel|weiter|später|kaufen|kaufmenge|ausbau|tempo|lauftempo|bandtempo|ladung|wagenladung|arbeiter|dauer|wert|kosten|fehlen|bereit|wirkt|einstellen|zuweisen|verkaufen|kunde|kunden|prämie|abholen|chronik|erinnerungen|verbindung|sekunde|sekunden|stunde|stunden|tsd|mio|mrd|std)\b/i;

/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  // Feste Leerzeichen („1\u00a0min") lesen sich wie gewöhnliche.
  return teile.filter((s) => s.trim()).join(' | ').replaceAll('\u00a0', ' ');
}
function istEnglisch(...enthaelt: string[]): void {
  const text = sichtbares();
  for (const satz of enthaelt) expect(text).toContain(satz);
  // Ein Schlüssel ohne Text stünde roh auf der Seite, ein vergessener Wert als {n}.
  expect(text).not.toMatch(/\b(manufaktur|error)\.\w|\{\w+\}|undefined|NaN/);
  expect(text.replace(NAMEN, '')).not.toMatch(DEUTSCH);
}

type Karte = [Rang, FaehigkeitArt];
/** Je Station fertige Meister; der erste ist zugewiesen. */
function mitPools(stand: ManufakturStand, pools: Record<string, Karte[]>): ManufakturStand {
  for (const [slot, karten] of Object.entries(pools)) {
    const pool = karten.map(([rang, art]) => ({ id: stand.naechsteMeisterId++, rang, art, preis: 100, faehigkeitBis: 0, abklingenBis: 0 }));
    stand.belegschaft[slot] = { pool, zugewiesen: pool[0]?.id ?? null, eingestellt: pool.length };
  }
  besetze(stand);
  return stand;
}
function halle(pressen: number, x: Partial<ManufakturStand> = {}, ort = 1): ManufakturStand {
  return { ...neuerStand(Date.now(), ort, { zufall: 4711 }), pressen: Array.from({ length: pressen }, neuePresse), ...x };
}
/** Alle Ränge und alle Fähigkeiten in einer Halle. */
function belegt(pressen = 3, x: Partial<ManufakturStand> = {}, ort = 1): ManufakturStand {
  return mitPools(halle(pressen, x, ort), {
    'presse-0': [['jung', 'tempo'], ['jung', 'rabatt']],
    paternoster: [['ober', 'ladung'], ['jung', 'tempo']],
    versand: [['meister', 'ladung'], ['jung', 'tempo'], ['jung', 'rabatt']],
  });
}

let aktuell: ManufakturStand;
function antwort(x: Partial<ManufakturAntwort> = {}): ManufakturAntwort {
  return { stand: aktuell, zeit: Date.now(), offline: null, muenzen: 0, ...x };
}
/** Das Spiel mit einem Server, der wie der echte rechnet. */
async function oeffne(stand: ManufakturStand, x: Partial<ManufakturAntwort> = {}): Promise<void> {
  aktuell = stand;
  manufaktur.mockImplementation(async () => antwort(x));
  manufakturAktion.mockImplementation(async (aktion: Aktion) => {
    aktuell = handle(aktuell, aktion, Date.now()).stand;
    return antwort();
  });
  render(<Kartenmanufaktur onClose={vi.fn()} onGeaendert={vi.fn()} />);
  await waitFor(() => expect(document.querySelector('.mf-unten')).not.toBeNull());
}
const knopf = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });
const tippe = (name: string | RegExp): boolean => fireEvent.click(knopf(name));
const blatt = (name: string | RegExp): Promise<HTMLElement> => screen.findByRole('dialog', { name });

beforeEach(() => { vi.clearAllMocks(); setzeSprachwahl('en'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); setzeSprachwahl('de'); });

describe('Texte zum Kern', () => {
  const STATIONEN: StationArt[] = ['presse', 'paternoster', 'versand'];
  const RANG = Object.keys(RAENGE) as Rang[];

  it('auf Deutsch steht alles wortgleich zum Kern', () => {
    setzeSprachwahl('de');
    const stand = halle(3, {}, 2);
    for (const a of auftragsangebote(stand)) {
      expect([t(`manufaktur.kunde.${a.art}`), t(`manufaktur.kunde.${a.art}.text`), t(`manufaktur.kunde.${a.art}.umfang`), t(`manufaktur.kunde.${a.art}.ab`)])
        .toEqual([a.titel, a.text, a.umfang, a.voraussetzung]);
    }
    for (const a of AUFTRAGSABZEICHEN) expect(t(`manufaktur.abzeichen.${a.ab}`)).toBe(a.titel);
    for (const z of ZIELKETTE) expect(zielText(z.kennung)).toBe(z.text);
    for (const e of werkstattChronik(stand)) {
      expect([t(`manufaktur.erinnerung.${e.kennung}`), t(`manufaktur.erinnerung.${e.kennung}.text`)]).toEqual([e.titel, e.text]);
    }
    for (const ziel of [{ art: 'presse', index: 0 }, { art: 'paternoster' }, { art: 'versand' }] as Ziel[]) {
      for (const k of ausbauVorschau(stand, ziel, 1).kennzahlen) expect(t(`manufaktur.kennzahl.${ziel.art}.${k.einheit}`)).toBe(k.name);
    }
  });

  it('zu jeder Kennung des Kerns gibt es Text in beiden Sprachen', () => {
    const stand = halle(3, {}, 2);
    const schluessel = [
      ...AUFTRAGSARTEN.flatMap((a) => ['', '.text', '.umfang', '.ab'].map((x) => `manufaktur.kunde.${a}${x}`)),
      ...AUFTRAGSABZEICHEN.map((a) => `manufaktur.abzeichen.${a.ab}`),
      ...ZIELKETTE.map((z) => `manufaktur.ziel.${z.kennung}`),
      ...werkstattChronik(stand).flatMap((e) => [`manufaktur.erinnerung.${e.kennung}`, `manufaktur.erinnerung.${e.kennung}.text`]),
      ...EINTRAEGE.flatMap((e) => [`manufaktur.buch.${e}`, `manufaktur.buch.${e}.wirkung`]),
      ...RANG.map((r) => `manufaktur.rang.${r}`),
      ...STATIONEN.flatMap((s) => artenVon(s).flatMap((a) => [`manufaktur.zeichen.${a}`, ...(a === 'rabatt' ? [] : [`manufaktur.faehigkeit.${a}.${s}`])])),
      ...STATIONEN.flatMap((s) => [`manufaktur.haupt.${s}`, `manufaktur.haupt.${s}.text`]),
      ...Array.from({ length: MAX_PRESSEN }, (_, i) => `manufaktur.karte.${i}`),
      ...Array.from({ length: MAX_MANUFAKTUR }, (_, i) => `manufaktur.ort.${i + 1}`),
    ];
    for (const s of schluessel) {
      expect((de as Record<string, string>)[s], `de ${s}`).toBeTruthy();
      expect((en as Record<string, string>)[s], `en ${s}`).toBeTruthy();
    }
  });

  it('jede Ablehnung des Kerns hat einen Satz in beiden Sprachen', () => {
    // Aus der Quelle gelesen: Die Codes sind lose Zeichenketten, eine Liste gibt es nicht.
    const ordner = '../manufaktur-kern/src';
    const quelle = readdirSync(ordner).map((f) => readFileSync(`${ordner}/${f}`, 'utf8')).join('\n');
    const codes = new Set(Array.from(quelle.matchAll(/AktionAbgelehnt\('(\w+)'\)/g), (m) => m[1]!));
    expect(codes.size).toBeGreaterThan(15);
    for (const c of codes) {
      expect((deFehler as Record<string, string>)[`error.${c}`], `de ${c}`).toBeTruthy();
      expect((enFehler as Record<string, string>)[`error.${c}`], `en ${c}`).toBeTruthy();
      expect(hatText(`error.${c}`)).toBe(true);
    }
  });

  // Bis zum 25.12.2026 stand in diesen Einzahlen die Mehrzahl („Noch 1 Lehrbriefe sammeln").
  it('deutsche Einzahl steht bei 1 auch wirklich in der Einzahl', () => {
    setzeSprachwahl('de');
    for (const [schluessel, eins, zwei] of [
      ['schule.sammeln', 'Noch 1 Lehrbrief sammeln', 'Noch 2 Lehrbriefe sammeln'],
      ['schule.ausbilden', 'Ausbilden · 1 Lehrbrief', 'Ausbilden · 2 Lehrbriefe'],
      ['schule.ausbilden.name', 'Versand: Meister 7 ausbilden, 1 Lehrbrief', 'Versand: Meister 7 ausbilden, 2 Lehrbriefe'],
      ['erstPressen', 'Erst alle 8 Pressen (1 fehlt)', 'Erst alle 8 Pressen (2 fehlen)'],
      ['alle.ausloesen', 'Alle aktivieren: 1 Fähigkeit auslösen', 'Alle aktivieren: 2 Fähigkeiten auslösen'],
      ['alle.wartet', 'Nächste Fähigkeit bereit in 1 Sekunde', 'Nächste Fähigkeit bereit in 2 Sekunden'],
      ['welt.schild.bezahlbar', '1 Stufe bezahlbar', '2 Stufen bezahlbar'],
    ] as const) {
      const werte = { station: 'Versand', id: 7 };
      expect([tn(`manufaktur.${schluessel}`, 1, werte), tn(`manufaktur.${schluessel}`, 2, werte)]).toEqual([eins, zwei]);
    }
  });

  it('Namen und Fähigkeiten kommen auf Englisch heraus', () => {
    const stand = neuerStand(0);
    expect(manufakturName(5)).toBe('Card Palace');
    expect(kartenart(7)).toBe('Gold deck');
    expect(stationName({ art: 'presse', index: 0 })).toBe('Press 1 · Skat deck');
    expect(rangName('ober')).toBe('Grand master');
    expect(faehigkeitText(stand, 'versand', 'jung', 'tempo')).toBe('Walking speed ×3 for 1\u00a0min');
    expect(faehigkeitText(stand, 'versand', 'jung', 'rabatt')).toBe('Upgrades −40% for 1\u00a0min');
  });
});

describe('Hauptbild', () => {
  it('am Anfang: eine laufende und eine gesperrte Etage', async () => {
    await oeffne(neuerStand(Date.now()));
    istEnglisch('Kartenmanufaktur: Village Workshop', 'Press 1, Skat deck: work', 'Build floor 2 with Doppelkopf', 'Load the delivery wagon', 'Activate all: needs a master', 'Masters', 'Book');
  });

  it('mit Meistern, Engpass, Ziel und Auftragszugang', async () => {
    await oeffne(belegt(3, { taler: 4_800, packtisch: 900 }));
    istEnglisch('Idle income', 'thalers per second, details', 'Activate all: use 3 skills', 'All ×3', 'levels affordable', 'bottleneck', '4,800', 'Order board', 'New customers are waiting', 'Up', 'Down');
    // Auslösen: läuft → Countdown am Knopf und am Meister.
    tippe('Activate all: use 3 skills');
    await screen.findByRole('button', { name: /^Next skill ready in \d+ seconds$/ });
    istEnglisch('skill active');
  });

  it('acht laufende Etagen und große Zahlen', async () => {
    await oeffne(belegt(MAX_PRESSEN, { taler: 3.4e9 }, 2));
    istEnglisch('Press 8, Gold deck: work', 'Riverside Factory', '3.4B');
  });

  it('jedes Ziel der Kette, offen und erreicht', async () => {
    for (let i = 0; i < ZIELKETTE.length; i += 1) {
      await oeffne(belegt(3, { ziel: i, verdient: 1 }));
      istEnglisch((en as Record<string, string>)[`manufaktur.ziel.${ZIELKETTE[i]!.kennung}`]!);
      cleanup();
    }
    await oeffne(belegt(3, { ziel: 0 }));
    istEnglisch('Goal reached: Hire a second master. Collect');
    tippe(/^Goal reached/);
    await screen.findByRole('button', { name: /^Goal: Use a master's skill, 0 of 1$/ });
  });

  it('Schutt räumen und Bauarbeiten', async () => {
    await oeffne(halle(4, { taler: 1e9 }));
    istEnglisch('Clear rubble · 10:00', 'Clear rubble before floor 5');
    tippe(/^Clear rubble before floor 5/);
    await screen.findByRole('status', { name: /^Construction before floor 5, \d+:\d\d left$/ });
    istEnglisch('Construction');
  });

  it('Meilenstein, Ablehnung und Fehler der Leitung', async () => {
    await oeffne(belegt(3), { muenzen: 1300 });
    istEnglisch('Milestone! +1,300 hub coins');
    cleanup();
    await oeffne(neuerStand(Date.now()));
    tippe(/^Build floor 2/);
    istEnglisch("You don't have enough thalers for that yet.");
    manufakturAktion.mockRejectedValue(new Error('weg'));
    tippe('Press 1, Skat deck: work');
    await screen.findByText('No connection.');
    istEnglisch();
  });

  it('Laden und Ladefehler', async () => {
    manufaktur.mockReturnValue(new Promise(() => undefined));
    render(<Kartenmanufaktur onClose={vi.fn()} onGeaendert={vi.fn()} />);
    istEnglisch('Starting up the presses…');
    cleanup();
    manufaktur.mockRejectedValue(new Error('weg'));
    render(<Kartenmanufaktur onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await screen.findByRole('button', { name: 'Try again' });
    istEnglisch('No connection.');
  });
});

describe('Blätter', () => {
  it('Ausbau je Station, bezahlbar, zu teuer, mit Rabatt und auf Höchststufe', async () => {
    await oeffne(belegt(3, { taler: 1e6 }));
    for (const [schild, name, text] of [
      [/^Press 1, level 1/, 'Press 1 · Skat deck', 'Time per print run'],
      [/^Elevator, level 1/, 'Elevator', 'Load per trip'],
      [/^Shipping, level 1/, 'Shipping', 'Load per delivery'],
    ] as const) {
      tippe(schild);
      const b = await blatt(name);
      for (const m of within(b).getAllByRole('radio')) { fireEvent.click(m); istEnglisch('Amount to buy', 'Buy'); }
      istEnglisch(text, 'twice as much per second');
      fireEvent.click(within(b).getAllByRole('button', { name: /close/i })[0]!);
    }
    cleanup();
    await oeffne(neuerStand(Date.now()));
    tippe(/^Press 1, level 1/);
    istEnglisch('thalers short');
    cleanup();
    const rabatt = mitPools(halle(1, { taler: 1e6 }), { 'presse-0': [['jung', 'rabatt']] });
    await oeffne(handle(rabatt, { typ: 'faehigkeit', ziel: { art: 'presse', index: 0 } }, Date.now()).stand);
    tippe(/^Press 1, level 1/);
    istEnglisch('Discount −40%');
    cleanup();
    const voll = halle(1);
    voll.pressen[0]!.stufe = 1e6;
    await oeffne(voll);
    tippe(/^Press 1, level/);
    istEnglisch('Max level');
  });

  // `kurz` rundet ab: Bei weniger als einem fehlenden Taler stand hier „0 thalers short".
  it.each([
    ['en', 0.4, '1 thaler short'], ['en', 1, '1 thaler short'], ['en', 1.2, '2 thalers short'],
    ['de', 0.4, 'Es fehlt 1 Taler'], ['de', 1, 'Es fehlt 1 Taler'], ['de', 1.2, 'Es fehlen 2 Taler'],
  ] as const)('fehlende Taler, %s: %d fehlen → „%s", am Ausbau und am Renovieren', async (sprache, luecke, text) => {
    setzeSprachwahl(sprache);
    const ausbau = halle(1);
    ausbau.taler = ausbauVorschau(ausbau, { art: 'presse', index: 0 }, 1).kosten - luecke;
    await oeffne(ausbau);
    tippe(sprache === 'en' ? /^Press 1, level 1/ : /^Presse 1, Stufe 1/);
    expect(knopf(text).hasAttribute('disabled')).toBe(true);
    cleanup();
    const renovieren = halle(MAX_PRESSEN);
    renovieren.taler = renovierVorschau(renovieren).kosten - luecke;
    await oeffne(renovieren);
    tippe(sprache === 'en' ? /^Village Workshop/ : /^Werkstatt im Dorf/);
    expect(knopf(text).hasAttribute('disabled')).toBe(true);
  });

  it.each([
    ['en', 1.4, '1 thaler per second'], ['en', 2, '2 thalers per second'], ['en', 0, '0 thalers per second'],
    ['de', 1.4, '1 Taler pro Sekunde'],
  ] as const)('Leerlauf-Ertrag, %s: %d → „%s"', (sprache, ertrag, text) => {
    setzeSprachwahl(sprache);
    render(<LeerlaufBlatt stand={belegt(1)} ertrag={ertrag} onMeister={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText(text)).toBeTruthy();
  });

  // Einzahl und Mehrzahl richten sich nach der Zahl, die dasteht: 1,4 zeigt „1".
  it.each([
    ['en', 1, '1 thaler'], ['en', 1.4, '1 thaler'], ['en', 2, '2 thalers'], ['en', 0, '0 thalers'],
    ['de', 1, '1 Taler'], ['de', 2, '2 Taler'],
  ] as const)('Betrag, %s: %d → „%s"', async (sprache, taler, text) => {
    setzeSprachwahl(sprache);
    expect(talerText(taler)).toBe(text);
    // Derselbe Satz an den zwei Stellen, an denen kleine Beträge wirklich vorkommen: Kasse und „Willkommen zurück".
    await oeffne(halle(1, { taler }), { offline: { sekunden: 3600, taler, produziert: 5 } });
    const willkommen = await blatt(t('manufaktur.zurueck'));
    expect(within(willkommen).getAllByText(text, { exact: false }).length).toBeGreaterThan(0);
    expect(document.querySelector(`[aria-label="${text}"], [title="${text}"]`)).not.toBeNull();
  });

  it.each([
    ['en', 2, 'Idle income 1 thaler per second, details'], ['en', 12, null],
    ['de', 2, 'Leerlauf-Ertrag 1 Taler je Sekunde, Erklärung'], ['de', 12, null],
  ] as const)('Knopf Leerlauf-Ertrag, %s, Stufe %d', async (sprache, stufe, text) => {
    setzeSprachwahl(sprache);
    const stand = mitPools(halle(1), { 'presse-0': [['jung', 'tempo']], paternoster: [['jung', 'tempo']], versand: [['jung', 'tempo']] });
    stand.pressen[0]!.stufe = stufe;
    stand.paternoster.stufe = stufe === 2 ? 1 : stufe;
    stand.versand.stufe = stufe === 2 ? 1 : stufe;
    await oeffne(stand);
    const name = document.querySelector('[aria-label^="Idle income"], [aria-label^="Leerlauf-Ertrag"]')?.getAttribute('aria-label');
    if (text) expect(name).toBe(text);
    else expect(name).toMatch(sprache === 'en' ? /^Idle income (?!1 )\d+ thalers per second, details$/ : /^Leerlauf-Ertrag (?!1 )\d+ Taler je Sekunde, Erklärung$/);
  });

  it('Stau-Hinweis passt zu einer und zu mehreren fehlenden Stationen', () => {
    setzeSprachwahl('de');
    for (const [pools, wer] of [
      [{ 'presse-0': [['jung', 'tempo']], versand: [['jung', 'tempo']] }, 'Paternoster'],
      [{ 'presse-0': [['jung', 'tempo']] }, 'Versand und Paternoster'],
    ] as [Record<string, Karte[]>, string][]) {
      render(<LeerlaufBlatt stand={mitPools(halle(1), pools)} ertrag={0} onMeister={vi.fn()} onClose={vi.fn()} />);
      expect(screen.getByText(`Während du weg bist, kommen keine neuen Karten beim Kunden an. Dafür fehlt noch ein Meister an: ${wer}.`)).toBeTruthy();
      cleanup();
    }
  });

  it('Meister: alle Stationen, Pool, laufende und ruhende Fähigkeit, voll', async () => {
    const stand = belegt(3, { taler: 1e9 });
    stand.belegschaft.versand!.pool.push(...[1, 2].map((n) => ({ ...stand.belegschaft.versand!.pool[1]!, id: 90 + n, abklingenBis: Date.now() + 90_000 })));
    await oeffne(stand);
    tippe('Masters');
    const b = await blatt('Masters');
    istEnglisch('Junior master', 'Master', 'Grand master', 'Walking speed ×3 for 1 min', 'Assign', 'Sell +', 'Pool full (5)', 'Ready in 1:30', 'No master assigned', 'discount');
    fireEvent.click(within(b).getAllByRole('button', { name: 'Use' })[0]!);
    await within(b).findByText(/^Active · \d+:\d\d left$/);
    istEnglisch();
  });

  it('Leerlauf mit und ohne fehlende Meister', async () => {
    await oeffne(mitPools(halle(3), { 'presse-0': [['jung', 'tempo']] }));
    tippe(/^Idle income/);
    istEnglisch('for one hour at most', 'no new cards reach your customers. These need a master first: Shipping and Elevator.', '0 thalers per second', 'Masters missing at: Shipping, Elevator, Press 2');
    cleanup();
    await oeffne(belegt(1, { werkstattbuch: { nachtschicht: 2 } }));
    tippe(/^Idle income/);
    istEnglisch('for 3 hours at most', 'Every station has a master.');
  });

  it('Werkstattbuch: leer, angefangen und voll', async () => {
    await oeffne(halle(1, { siegel: 1 }));
    tippe('Workshop book, 1 seal');
    istEnglisch('not yet', 'Longer night shift', 'Offline up to 2 hr', '1 seal');
    cleanup();
    await oeffne(halle(1, { siegel: 23, werkstattbuch: { nachtschicht: 99, ruf: 2, bewerber: 1 } }));
    tippe('Workshop book, 23 seals');
    istEnglisch('Card value +20%', 'Grand masters 8%', 'Buy Good reputation', 'Longer night shift: full');
  });

  it('Aufträge: gesperrt, offen, laufend, fertig und abgeholt', async () => {
    await oeffne(belegt(3, { auftraege: { aktiv: null, erledigt: 2 } }));
    tippe(/^Order board/);
    const b = await blatt('Order board');
    istEnglisch('The Game Shop', "The Players' Guild", 'Needs 3 presses', 'Needs 3 presses, at the Riverside Factory or later', '2 orders completed', 'Golden print shop', '4 seals');
    fireEvent.click(within(b).getByRole('button', { name: 'The Game Shop: accept order' }));
    await within(b).findByRole('progressbar', { name: 'Delivery progress' });
    istEnglisch('In progress', 'Your workshop delivers automatically', '+ 1 seal for your next award', 'thalers delivered');
    cleanup();
    await oeffne(belegt(3, { auftraege: { aktiv: { art: 'hof', ziel: 1000, geliefert: 1000, belohnung: 100 }, erledigt: 0 } }));
    tippe(/^Delivery done · Collect bonus/);
    istEnglisch('The Royal Court', 'Delivery complete', 'Card value sold: 1,000 / 1,000 thalers');
    tippe('Collect bonus');
    await screen.findByText('1 order completed');
    istEnglisch();
  });

  it('Meisterschule: leer, zu wenig, bereit, wirkend und höchster Rang', async () => {
    await oeffne(halle(3));
    tippe('Masters');
    tippe('Open master school');
    istEnglisch('0 apprentice letters', 'Hire a master at a station first.');
    cleanup();
    await oeffne(belegt(3, { auftraege: { aktiv: null, erledigt: 1 } }));
    tippe('Masters');
    tippe('Open master school');
    istEnglisch('1 apprentice letter', 'more letters', 'Highest rank reached', 'Cooldown afterward: ');
    cleanup();
    await oeffne(handle(belegt(3, { auftraege: { aktiv: null, erledigt: 40 } }), { typ: 'faehigkeit', ziel: { art: 'versand' } }, Date.now()).stand);
    tippe('Masters');
    tippe('Open master school');
    istEnglisch('Available after the current skill', 'Train · 3 letters', 'Next: ');
    fireEvent.click(screen.getAllByRole('button', { name: /: train master \d+, 3 apprentice letters$/ })[0]!);
    await screen.findByText('37 apprentice letters');
    istEnglisch();
  });

  it('Chronik', async () => {
    await oeffne(belegt(3, {}, 2));
    tippe(/^Order board/);
    tippe('Workshop chronicle');
    await blatt('Workshop chronicle');
    istEnglisch('of 12 memories', 'A helping flipper', 'By the river', 'Achieved', 'From village to palace');
  });
});

describe('Renovieren, Umziehen, Rückkehr', () => {
  it('noch zu früh, dann Rückfrage und Fest', async () => {
    await oeffne(halle(7));
    tippe(/^Village Workshop/);
    istEnglisch('Village Workshop · 1/5', 'Build all 8 presses (1 to go)', 'Renovate once first', 'the base value is twice as high');
    cleanup();
    await oeffne(halle(MAX_PRESSEN));
    tippe(/^Village Workshop/);
    istEnglisch('thalers short', 'Everything here permanently yields', 'for the workshop book');
    cleanup();
    await oeffne(halle(MAX_PRESSEN, { taler: 1e12 }));
    tippe(/^Village Workshop/);
    fireEvent.click(within(await blatt(/1\/5$/)).getByRole('button', { name: /^Renovate · / }));
    const frage = await blatt('Renovate?');
    istEnglisch('After that, everything here yields ×4.');
    fireEvent.click(within(frage).getByRole('button', { name: 'Renovate' }));
    await blatt('Renovated · 1 star');
    istEnglisch('Village Workshop starts over - and now yields ×4 forever.', 'The seals are in your workshop book.');
  });

  it('Jubiläum im Palast', async () => {
    const orte = { '5': { renovierung: 4, geraeumt: [] } };
    await oeffne(halle(MAX_PRESSEN, { taler: 1e30, orte, meilensteine: ['umzug-2', 'umzug-3', 'umzug-4', 'umzug-5'] }, 5));
    tippe(/^Card Palace/);
    istEnglisch('Anniversary 1', 'Celebrate anniversary', 'Your places', 'Mountain Press', 'Harbor Print House');
    tippe(/^Celebrate anniversary/);
    istEnglisch('Celebrate anniversary?');
    fireEvent.click(within(await blatt('Celebrate anniversary?')).getByRole('button', { name: 'Celebrate' }));
    await blatt('Anniversary 1');
    istEnglisch('Card Palace starts over');
  });

  it('voll renoviert, umziehen und zurück wechseln', async () => {
    await oeffne(halle(MAX_PRESSEN, { taler: 1e12, orte: { '1': { renovierung: 4, geraeumt: [] } } }));
    tippe(/^Village Workshop/);
    istEnglisch('Fully renovated');
    tippe('Move');
    const frage = await blatt('Move?');
    istEnglisch('The new place has twice the base value, but no stars yet.');
    fireEvent.click(within(frage).getByRole('button', { name: 'Move' }));
    await blatt('Riverside Factory');
    istEnglisch('A new workshop, everything starts over', "Let's go");
    tippe("Let's go");
    tippe(/^Riverside Factory/);
    tippe('Go here');
    await blatt('Go to Village Workshop?');
    istEnglisch('The hall there starts over, and you lose your current one');
    tippe('Go');
    await waitFor(() => expect(aktuell.manufaktur).toBe(1));
    istEnglisch();
  });

  it('Rückkehr nach einer Pause, ohne und mit Stau', async () => {
    await oeffne(belegt(3), { offline: { sekunden: 11_520, taler: 12_345, produziert: 12_345 } });
    await blatt('Welcome back');
    istEnglisch('You were away for 3 hr 12 min.', '12K thalers', 'Continue');
    cleanup();
    await oeffne(halle(3), { offline: { sekunden: 1800, taler: 0, produziert: 4_800 } });
    await blatt('Welcome back');
    istEnglisch('Your presses made cards worth 4,800 thalers, but the goods are piling up. Asleep: Elevator and Shipping.', 'Hire masters', 'Later');
    cleanup();
    await oeffne(mitPools(halle(3), { versand: [['jung', 'tempo']] }), { offline: { sekunden: 1800, taler: 0, produziert: 4_800 } });
    await blatt('Welcome back');
    istEnglisch('Asleep: Elevator.');
  });
});

describe('Umschalten und Spielstand', () => {
  it('die Sprache wechselt im laufenden Spiel, samt offenem Blatt und offener Meldung', async () => {
    setzeSprachwahl('de');
    await oeffne(belegt(4, { auftraege: { aktiv: null, erledigt: 12 } }));
    tippe(/^Schutt räumen vor Etage 5/);
    screen.getByText('Dafür reichen die Taler noch nicht.');
    const oeffner = ['Meister', /^Werkstattbuch,/, /^Auftragsbrett/, /^Werkstatt im Dorf/, /^Leerlauf-Ertrag/, /^Presse 1, Stufe/];
    for (const name of oeffner) {
      tippe(name);
      const vorher = sichtbares();
      const offen = screen.getAllByRole('dialog').at(-1);
      act(() => setzeSprachwahl('en'));
      istEnglisch();
      // Dasselbe Blatt, nicht ein neu aufgebautes: Eingaben und Rollstand bleiben.
      expect(screen.getAllByRole('dialog').at(-1)).toBe(offen);
      act(() => setzeSprachwahl('de'));
      expect(sichtbares()).toBe(vorher);
    }
    act(() => setzeSprachwahl('en'));
    istEnglisch("You don't have enough thalers for that yet.");
  });

  it('dieselben Züge ergeben in beiden Sprachen denselben Spielstand', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const staende: string[] = [];
    for (const [sprache, einstellen, ausbau, kaufen, annehmen, brett] of [
      ['de', /^Meister für Presse 2 einstellen/, /^Presse 1, Stufe/, /^Kaufen/, 'Der Spieleladen: Auftrag annehmen', /^Auftragsbrett/],
      ['en', /^Hire a master for Press 2/, /^Press 1, level/, /^Buy/, 'The Game Shop: accept order', /^Order board/],
    ] as const) {
      setzeSprachwahl(sprache);
      manufakturAktion.mockClear();
      // Ein alter Stand kommt als JSON vom Server.
      await oeffne(JSON.parse(JSON.stringify(belegt(3, { taler: 1e6 }))) as ManufakturStand);
      tippe(ausbau);
      tippe(kaufen);
      tippe(einstellen);
      fireEvent.click(screen.getByRole('button', { name: sprache === 'de' ? /^Meister einstellen/ : /^Hire a master, / }));
      tippe(brett);
      tippe(annehmen);
      await waitFor(() => expect(manufakturAktion).toHaveBeenCalledTimes(3));
      await waitFor(() => expect(aktuell.auftraege.aktiv?.art).toBe('laden'));
      staende.push(JSON.stringify([manufakturAktion.mock.calls.map((c) => c[0] as Aktion), aktuell]));
      cleanup();
    }
    expect(staende[1]).toBe(staende[0]);
  });
});

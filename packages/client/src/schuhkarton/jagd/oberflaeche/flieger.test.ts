/** Der Weg durch die Luft in der Anzeige: bei jedem Schritt der richtige Satz, das Zeichen dort, wo es weitergeht, und auf dem Knopf, was er tut. */
import { FLIEGERWEG, STEIGWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neuerFlug, neuesSeil } from '@brauweg/schuhkarton-kern/jagd/luftweg';
import { DECKENRING, FLUGZEUGPLATZ, KANONENPLATZ, LOCH, STEIGBRETT } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { ortIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Luftweg, MenschZustand, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FEHLSTART, FLIEGER, SEIL } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import de from '../../../i18n/de/schuhkarton-flieger';
import en from '../../../i18n/en/schuhkarton-flieger';
import { alleSchluessel, frischeSicht, ich, kenntAusgaenge, stelle, werkzeug } from '../proben/spielbilder';
import { fliegersatz, fliegersatzAlien, fliegerzeichen } from './flieger';
import { merke } from './hinweis';
import { lageAus } from './lage';
import { kannLoslassen, wasTutTun, ziehtSofort } from './tun';

const ZEIT = 200;
/** In der Garage, an `ort`, in diesem Zustand; `offen`: Der Käfig ist auf. */
function da(ort: Punkt3, mehr: { zustand?: MenschZustand; luftweg?: Luftweg; offen?: boolean; stand?: Partial<Sicht['flieger']>; gang?: number } = {}): Sicht {
  const s = frischeSicht('mensch');
  s.zeit = ZEIT;
  stelle(s, ort);
  Object.assign(ich(s), { zustand: mehr.zustand ?? 'steht' });
  if (s.ich.figur) s.ich.figur.luftweg = mehr.luftweg ?? null;
  Object.assign(s.flieger, mehr.stand);
  Object.assign(s.durchgaenge[FLIEGERWEG.nr]!, { zustand: mehr.offen === false ? 'verriegelt' : 'offen' });
  if (mehr.gang !== undefined) ich(s).gang = mehr.gang;
  return s;
}
const satz = (s: Sicht, gefunden: number | null = null): string | undefined => fliegersatz(s, ich(s), gefunden)?.text.replace('flieger.', '');
const wo = (s: Sicht): Punkt3 | undefined => fliegerzeichen(s, ich(s))?.ort;
const SEILFUSS = { x: DECKENRING.x, y: 0, z: DECKENRING.z }, FERN = ortIn({ x: 50, y: 0, z: 60 }), OBEN = { ...FLUGZEUGPLATZ };
/** Im Flug: mitten in der Garage, und davor hinter dem Rolltor. Gezählt im Bauplan der Garage, wie die Plätze an der Wand. */
const DRINNEN = ortIn({ x: 50, y: 9, z: 52 }), DAVOR = ortIn({ x: 70, y: 7, z: 52 });
const LOCHDA = { seil: 100, loch: 100, start: 97, fehlstarts: 2 };

describe('Der Weg durch die Luft in der Anzeige', () => {
  it('ein Satz je Schritt, vom Käfig bis über den Zaun', () => {
    expect(satz(da(FERN, { offen: false }), ZEIT - 1)).toBe('gefunden');
    expect(satz(da(KANONENPLATZ))).toBe('zweimal');
    expect(satz(da(KANONENPLATZ, { stand: { fehlstarts: FLIEGER.fehlstarts - 1 } }))).toBe('nochEinmal');
    expect(satz(da(KANONENPLATZ, { zustand: 'zielt', luftweg: { art: 'zielt', keim: 1, seit: 0, x: 0, z: 0, laedt: 0 } }))).toBe('schiess');
    expect(satz(da(KANONENPLATZ, { zustand: 'zielt', luftweg: { art: 'zielt', keim: 1, seit: 0, x: 0, z: 0, laedt: 1 } }))).toBe('daneben');
    expect(satz(da(FERN, { stand: { seil: ZEIT - 1 } }))).toBe('seil');
    const am = (patzer: number): Sicht => da({ ...SEILFUSS, y: 4 }, { zustand: 'hangelt', luftweg: { ...neuesSeil(7), patzer } as Luftweg, stand: { seil: 100 } });
    expect(satz(am(0))).toBe('hangeln');
    expect(satz(am(SEIL.patzer - 1))).toBe('gleichKracht');
    expect(satz(da(OBEN, { stand: { seil: 100, fehlstarts: 1 } }))).toBe('nochEinmal');
    expect(satz(da(OBEN, { stand: LOCHDA }))).toBe('einsteigen');
    expect(satz(da(OBEN, { stand: { ...LOCHDA, flugzeug: ZEIT + 9 } }))).toBe('neues');
    const im = (ort: Punkt3, loch: boolean): Sicht => da(ort, { zustand: 'fliegt', luftweg: neuerFlug(loch), stand: loch ? LOCHDA : { seil: 100 } });
    expect(satz(im(DRINNEN, true))).toBe('durchsLoch');
    expect(satz(im(DRINNEN, false))).toBe('ohneLoch');
    expect(satz(im(DAVOR, true))).toBe('drueber');
    expect(satz(im({ ...DAVOR, y: 1.8 }, true))).toBe('tief');
  });
  it('steckt Kaugummi im Loch, geht es noch einmal zur Hakenkanone; wer da schon flog, kommt noch hinaus', () => {
    const VERSTOPFT = { ...LOCHDA, gummi: 150 }, zielt = (gummi?: true): Luftweg => ({ art: 'zielt', keim: 1, seit: 0, x: 0, z: 0, laedt: 0, ...(gummi && { gummi }) });
    expect(satz(da({ x: 12, y: 0, z: 34 }, { stand: { ...VERSTOPFT, gummi: ZEIT - 1 } })), 'das erfahren alle').toBe('gummi');
    expect(satz(da(KANONENPLATZ, { stand: VERSTOPFT }))).toBe('gummi');
    expect(satz(da(KANONENPLATZ, { zustand: 'zielt', luftweg: zielt(true), stand: VERSTOPFT }))).toBe('schiessGummi');
    expect(satz(da(OBEN, { stand: VERSTOPFT }))).toBe('gummiOben');
    expect(fliegerzeichen(da(FERN, { stand: VERSTOPFT }), null)).toMatchObject({ ort: KANONENPLATZ, offen: false, zu: false });
    const im = (loch: boolean): Sicht => da(DRINNEN, { zustand: 'fliegt', luftweg: neuerFlug(loch), stand: VERSTOPFT });
    expect([satz(im(true)), wo(im(true))]).toEqual(['durchsLoch', LOCH]);
    expect(satz(im(false))).toBe('gummiImLoch');
    // Noch ohne Seil bleibt es beim Ring.
    expect(fliegerzeichen(da(FERN, { stand: { ...VERSTOPFT, seil: null } }), null)?.ort).toEqual(KANONENPLATZ);
  });
  it('im Rohr, auf dem kleinen Brett, wenn es knarrt, und wenn das Raumschiff verrücktspielt', () => {
    expect(satz(da({ x: STEIGBRETT.x, y: 5, z: STEIGBRETT.z }, { gang: STEIGWEG.nr }))).toBe('steigrohr');
    const oben = { x: STEIGBRETT.x, y: STEIGBRETT.y, z: STEIGBRETT.z };
    expect(satz(da(oben))).toBe('oben');
    expect(satz(da(oben, { stand: { bretter: [{ knarrt: null, kippt: null }, { knarrt: ZEIT - 1, kippt: null }] } }))).toBe('knarrt');
    expect(satz(da(FERN, { stand: { start: ZEIT - 1, fehlstarts: 2 } }))).toBe('startet');
    expect(satz(da({ x: 12, y: 0, z: 34 }, { stand: { ...LOCHDA, loch: ZEIT - 1 } })), 'das erfahren alle').toBe('loch');
  });
  it('das Zeichen steht immer am nächsten Schritt und sagt, ob es schon hinausgeht', () => {
    expect(fliegerzeichen(da(FERN), null)?.ort).toEqual(KANONENPLATZ);
    expect(wo(da(FERN, { stand: { seil: 100 } }))).toEqual(SEILFUSS);
    expect(fliegerzeichen(da(FERN, { stand: { seil: 100 } }), null)).toMatchObject({ offen: false, zu: true });
    expect(fliegerzeichen(da(FERN, { stand: LOCHDA }), null)).toMatchObject({ offen: true, zu: false });
    expect(wo(da(OBEN, { stand: LOCHDA }))).toEqual(FLUGZEUGPLATZ);
    expect(wo(da(DRINNEN, { zustand: 'fliegt', luftweg: neuerFlug(true), stand: LOCHDA }))).toEqual(LOCH);
    const unbekannt = da(FERN); unbekannt.durchgaenge[FLIEGERWEG.nr]!.zustand = 'unbekannt';
    expect(fliegerzeichen(unbekannt, null), 'wen noch niemand gefunden hat, den zeigt auch nichts').toBeNull();
  });
  it('wer fliegt, sieht nur noch das Zeichen am Loch, und an der Kanone und am Seil keines von den anderen Ausgängen', () => {
    const zeichen = (s: Sicht): number[] => { alleSchluessel(s); kenntAusgaenge(s, 'klappe', 'fenster', 'luke'); for (const art of ['klappe', 'fenster', 'luke'] as const) werkzeug(s, art); return lageAus(s, merke(null, s)).auswege.map((a) => a.nr); };
    expect(zeichen(da(FERN, { stand: LOCHDA })).length).toBeGreaterThan(2);
    expect(zeichen(da(DRINNEN, { zustand: 'fliegt', luftweg: neuerFlug(true), stand: LOCHDA }))).toEqual([FLIEGERWEG.nr]);
    for (const zustand of ['zielt', 'hangelt'] as const) expect(zeichen(da(KANONENPLATZ, { zustand })).filter((nr) => nr !== FLIEGERWEG.nr), zustand).toEqual([]);
  });
  it('das Alien erfährt vom Abflug und vom Krach, und beides vergeht', () => {
    const s = da(FERN);
    expect(fliegersatzAlien(s, ZEIT - 1)?.text).toBe('flieger.abflug');
    expect(fliegersatzAlien(s, ZEIT - 20)).toBeNull();
    s.flieger.start = ZEIT - FEHLSTART.kracht - 1;
    expect(fliegersatzAlien(s, null)?.text).toBe('flieger.krach');
    s.flieger.start = ZEIT - 60;
    expect(fliegersatzAlien(s, null)).toBeNull();
  });
  it('auf dem Knopf steht, was er gerade tut; schießen und ziehen gilt sofort, und loslassen geht jederzeit', () => {
    const tat = (s: Sicht): string => wasTutTun(s, ich(s)).art;
    expect(tat(da(KANONENPLATZ))).toBe('zielen');
    expect(tat(da(SEILFUSS, { stand: { seil: 100 } }))).toBe('hangeln');
    expect(tat(da(OBEN, { stand: { seil: 100 } }))).toBe('abheben');
    expect(tat(da(KANONENPLATZ, { zustand: 'zielt' }))).toBe('schiessen');
    expect(tat(da({ ...SEILFUSS, y: 4 }, { zustand: 'hangelt' }))).toBe('seiltakt');
    for (const art of ['schiessen', 'seiltakt'] as const) { expect(ziehtSofort(art)).toBe(true); expect(kannLoslassen(art)).toBe(true); }
  });
  it('die Texte sind kurz: Sätze höchstens zwölf Wörter, Knöpfe höchstens acht Zeichen, in beiden Sprachen dieselben', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
    for (const buch of [de, en]) for (const [schluessel, text] of Object.entries(buch)) {
      if (/\.tat\.|loslassen/.test(schluessel)) expect(text.length, text).toBeLessThanOrEqual(8);
      else for (const s of text.split(/(?<=[.!?])\s+/)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(12);
      if (/karte\.\w+\.\w+$/.test(schluessel)) expect(text.split(/\s+/).length).toBeLessThanOrEqual(5);
    }
  });
});

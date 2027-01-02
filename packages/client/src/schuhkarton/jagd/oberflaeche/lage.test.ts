import { ABLAGEN, DACHPULT, DOMINO, DURCHGAENGE, FENSTERSPALT, GRABUNG, KAESTEN, KARTONSACHEN, KARTONWEGE, LEITER, STARTLOCH, STARTPLAETZE, STATIONEN, WAFFENPLAETZE, WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUTOTOR, FAHRLINIE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { FENSTERBANK, GIESSKANNE } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import { GARTENTORE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHREBENE, ROHRLOECHER, rohrDavor, rohrDrin } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { stadtDrin, stadtOrt, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { LOECHER, TIEFE, TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { GLASHAUS, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import type { MenschSicht, Phase, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DACH, STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { GLASENDE } from '../sabotagefilm';
import { alleSchluessel, bildsicht, frischeSicht, ich, imGarten, insKarton, istFrei, kaputt, kenntAusgaenge, pflicht, steckt, stelle, vor, waffeFuer, werkzeug } from '../proben/spielbilder';
import { KURZ, LEITERSATZ, merke, STILLE, type Gehoert, type Seit } from './hinweis';
import { lageAus, richtung, type Lage } from './lage';
import { hinweisSatz, zielSatz } from './texte';

const lage = (s: Sicht, seit: Seit = merke(null, s), gier = Math.PI, gehoert: Gehoert = STILLE): Lage => lageAus(s, seit, { gier, uebersicht: false }, gehoert);
/** Mitten im Wohnzimmer, weit von jedem Loch und von der Hand. */
const FREI: Punkt3 = { x: 12, y: 0, z: 34 };
/** Eine frische Sicht beginnt im Schuhkarton; hier ist man schon heraus. */
const draussen = (): Sicht => { const s = frischeSicht('mensch'); stelle(s, FREI); return s; };
/** Nur dieser Weg führt aus dem Schuhkarton; das Loch vom Anfang ist längst zu. */
const kartonweg = (s: Sicht, nr: number): void => { for (const d of [...KARTONWEGE, STARTLOCH]) s.durchgaenge[d.nr]!.zustand = d.nr === nr ? 'offen' : 'zu'; };
/** Spielt Sichten nacheinander vor und merkt sich dabei, was das Gerät sich merkt. */
function verlauf(rolle: 'mensch' | 'alien', s: Sicht = rolle === 'mensch' ? draussen() : frischeSicht('alien')) {
  let seit: Seit | null = null;
  return { s, satz: (zeit: number, aendere: (s: Sicht) => void = () => undefined): string | undefined => { s.zeit = zeit; aendere(s); const jetzt = merke(seit, s); seit = jetzt; return lage(s, jetzt).hinweis?.text; } };
}

describe('Richtungen', () => {
  const hier = { x: 10, z: 6 };
  it('0 Grad ist geradeaus, im Uhrzeigersinn', () => {
    // Blick nach −z, wie das Alien schaut: rechts liegt größeres x.
    expect([{ x: 10, z: 0 }, { x: 20, z: 6 }, { x: 10, z: 12 }, { x: 0, z: 6 }].map((nach) => richtung(hier, nach, Math.PI))).toEqual([0, 90, 180, 270]);
  });
  it('dreht sich mit der Kamera mit', () => expect(richtung(hier, { x: 20, z: 6 }, Math.PI / 2)).toBe(0));
});

describe('Wer rechts oben steht', () => {
  it('nur wer im Schuhkarton sitzt oder draußen ist', () => {
    const s = draussen();
    for (const x of s.stand) x.lage = 'haus';
    expect(lage(s).andere).toEqual([]);
    insKarton(s, 1); istFrei(s, 2);
    expect(lage(s).andere).toEqual([{ id: 1, skin: 1, lage: 'karton' }, { id: 2, skin: 2, lage: 'frei' }]);
  });
  it('wer selbst im Schuhkarton sitzt, sieht die anderen darin neben sich und liest es nicht noch', () => {
    const s = frischeSicht('mensch'); insKarton(s, 0); insKarton(s, 1); istFrei(s, 2);
    expect(lage(s).andere).toEqual([{ id: 2, skin: 2, lage: 'frei' }]);
  });
});

describe('Der eine Hinweis', () => {
  it('am Anfang steht groß da, dass es durchs Loch hinausgeht; dann ist Ruhe, auch wenn einer trödelt', () => {
    const { s, satz } = verlauf('mensch', frischeSicht('mensch'));
    expect(satz(0.1)).toBe('karton.startloch'); expect(lage(s).hinweis!.ton).toBe('gross');
    expect(satz(0.1 + 2 * KURZ.karton)).toBeUndefined(); expect(satz(0.1 + LEITERSATZ[1])).toBeUndefined();
    ich(s).gang = STARTLOCH.nr; s.zeit = 0.5; expect(lage(s).hinweis).toBeNull();
  });
  it.each(KARTONWEGE.map((d) => [d.art, d.nr] as const))('gefangen im Schuhkarton: erst, was der Weg hinaus ist (%s, %i), dann, wie man hinaufkommt, dann, dass es auch eine Leiter gibt, dann ist Ruhe', (art, nr) => {
    const { s, satz } = verlauf('mensch', frischeSicht('mensch'));
    expect(satz(0.1, (x) => kartonweg(x, nr))).toBe(`karton.${art}`); expect(lage(s).hinweis!.ton).toBe('gross');
    expect(satz(0.1 + KURZ.karton)).toBe('huepfen');
    expect(satz(0.1 + 2 * KURZ.karton)).toBe('leiter');
    expect(satz(0.1 + 3 * KURZ.karton)).toBeUndefined();
    // Wer dann immer noch darin sitzt, bekommt es noch einmal gesagt.
    expect(satz(0.1 + LEITERSATZ[1])).toBe('leiter');
    expect(satz(0.1 + LEITERSATZ[1] + KURZ.karton)).toBeUndefined();
  });
  it('oben am Weg und vor der Leiter heißt es weiterlaufen, denn einen Knopf gibt es da nicht; beim dritten Mal weiß man es', () => {
    for (const name of ['kartonrolle', 'kartonloch', 'kartonseil', 'kartonleiter'] as const) for (const [kartons, soll] of [[1, 'hinein'], [2, 'hinein'], [3, undefined]] as const) {
      const s = bildsicht(name);
      expect(lage(s, { ...merke(null, s), kartons }).hinweis?.text, name).toBe(soll);
      ich(s).gang = KARTONWEGE[0]!.nr; expect(lage(s).hinweis, name).toBeNull();
    }
  });
  it('draußen dann, was zu tun ist; danach ist Ruhe, bis alle Schlüssel da sind', () => {
    const { s, satz } = verlauf('mensch', frischeSicht('mensch'));
    satz(1);
    expect(satz(10, (x) => stelle(x, FREI))).toBe('sucht'); expect(lage(s, { ...merke(null, s), kartons: 1, rausSeit: 10 }).hinweis!.n).toBe(s.schluessel.noetig);
    expect(satz(10 + KURZ.ziel)).toBe('erkunden');
    expect(satz(25, (x) => { x.schluessel.da = 1; })).toBeUndefined();
    satz(28, (x) => { kenntAusgaenge(x, 'klappe', 'luke', 'gitter'); werkzeug(x, 'luke'); });
    expect(satz(40, alleSchluessel)).toBe('alleSchluessel');
    expect(satz(40 + KURZ.ziel)).toBeUndefined();
  });
  it('was der Blitz auf der Karte heißt, steht einmal da, sobald etwas zu sabotieren ist', () => {
    const { satz } = verlauf('mensch', frischeSicht('mensch')), geht = (an: boolean) => (x: Sicht): void => { x.zusatz = { ...x.zusatz, streich: { bereit: [an, an, an] } }; };
    satz(1); satz(10, (x) => stelle(x, FREI));
    expect(satz(60, geht(true))).toBe('sabotage'); expect(satz(60 + KURZ.streich)).toBeUndefined();
    satz(80, geht(false)); expect(satz(130, geht(true))).toBeUndefined();
  });
  it('wer die Dominosteine anstößt, soll weg, und kracht es, erfährt er, wozu das gut war; plärrt der Fernseher und das Alien hört nichts, steht nur das da', () => {
    const { los, trifft } = STREICH.ablauf[DOMINO]!;
    for (const [taub, soll] of [[false, 'koederKracht'], [true, 'panne.fernseher']] as const) {
      const { satz } = verlauf('mensch'), stein = (stufe: 'laeuft' | 'vorbei') => (s: Sicht): void => { s.streiche = [{ nr: DOMINO, mensch: 0, stufe, seit: 60 }]; if (taub) kaputt(s, 'fernseher'); };
      satz(1); satz(50);
      expect(satz(60 + los, stein('laeuft'))).toBe('koeder');
      expect(satz(60 + los + KURZ.koeder, stein('laeuft'))).not.toBe('koeder');
      expect(satz(60 + trifft + 0.1, stein('vorbei'))).toBe(soll);
      expect(satz(60 + trifft + KURZ.laut, stein('vorbei'))).not.toBe('koederKracht');
    }
    // Den anderen sagt es niemand: Sie haben nichts angestoßen.
    const { satz } = verlauf('mensch'); satz(1); satz(50);
    expect(satz(60 + los, (s) => { s.streiche = [{ nr: DOMINO, mensch: 1, stufe: 'laeuft', seit: 60 }]; })).not.toBe('koeder');
  });
  it('wieder erwischt: Der neue Weg steht noch einmal da, das Hüpfen nicht mehr, und draußen heißt es „Ab ins Loch“, bevor es einen gleich noch einmal holt', () => {
    const { satz } = verlauf('mensch', frischeSicht('mensch'));
    satz(1); satz(10, (s) => stelle(s, FREI));
    expect(satz(60, (s) => { insKarton(s, 0); kartonweg(s, KARTONWEGE[0]!.nr); })).toBe('karton.bodenloch');
    // Am Anfang ging es durchs Loch hinaus. Gehüpft wird jetzt zum ersten Mal, darum steht es hier.
    expect(satz(60 + KURZ.karton)).toBe('huepfen');
    expect(satz(80, (s) => stelle(s, KARTONWEGE.at(-1)!.b))).toBe('insLoch');
    expect(satz(80 + KURZ.insLoch)).toBeUndefined();
    expect(satz(120, (s) => { insKarton(s, 0); kartonweg(s, KARTONWEGE[0]!.nr); })).toBe('karton.bodenloch');
    expect(satz(120 + KURZ.karton)).toBeUndefined();
  });
  it('wer durch die Rolle hinausrutscht, ist schon im Tunnel: Niemand schickt ihn noch in ein Loch', () => {
    const { satz } = verlauf('mensch', frischeSicht('mensch'));
    satz(1); satz(10, (s) => stelle(s, FREI)); satz(60, (s) => insKarton(s, 0));
    expect(satz(80, (s) => stelle(s, { ...KARTONWEGE[0]!.b, y: -TIEFE }))).toBe('unten');
  });
  it('zum ersten Mal in einem Rohr steht da, was dort gilt, auch in der Außenwand und auch für den, der die Tunnel schon kennt', () => {
    const { satz } = verlauf('mensch', frischeSicht('mensch'));
    satz(1); satz(10, (s) => stelle(s, FREI)); satz(60, (s) => stelle(s, { x: 14, y: -TIEFE, z: 17 })); satz(75, (s) => stelle(s, FREI));
    expect(satz(90, (s) => stelle(s, { x: -0.6, y: ROHREBENE, z: 12 }))).toBe('rohr'); expect(satz(90 + KURZ.unten)).toBeUndefined();
    satz(100, (s) => stelle(s, FREI)); expect(satz(110, (s) => stelle(s, { x: 14, y: ROHREBENE, z: 23 }))).toBeUndefined();
  });
  it('kommt die Hand, wenn ein Loch gleich daneben ist, sagt er es einmal; wer schon einmal unten war, kennt die Löcher', () => {
    const l = LOECHER[4]!, amLoch = (s: Sicht): void => { stelle(s, { x: l.x - 2, y: 0, z: l.z }); Object.assign(s.alien.hand, { x: l.x - 8, z: l.z }); }, weg = (s: Sicht): void => { s.alien.hand.x = 60; };
    const neu = verlauf('mensch'); neu.satz(20, weg);
    expect(neu.satz(30, amLoch)).toBe('insLoch'); expect(neu.satz(30 + KURZ.insLoch)).toBeUndefined();
    neu.satz(40, weg); expect(neu.satz(50, amLoch)).toBeUndefined();
    const kennt = verlauf('mensch'); kennt.satz(10, (s) => stelle(s, { ...l, y: -TIEFE })); kennt.satz(20, (s) => stelle(s, FREI));
    expect(kennt.satz(30, amLoch)).toBeUndefined();
  });
  it('der Kreis am Boden: Greift die Hand zum ersten Mal ganz in der Nähe zu, steht da, dass man heraus muss, im Schuhkarton und von Weitem nicht', () => {
    const greift = (dx: number) => (s: Sicht): void => { Object.assign(s.alien.hand, { x: ich(s).x + dx, z: ich(s).z }); s.alien.greift = true; }, ruht = (s: Sicht): void => { s.alien.greift = false; };
    const { s, satz } = verlauf('mensch');
    expect(satz(20, greift(9))).toBeUndefined(); satz(21, ruht);
    expect(satz(30, greift(1.5))).toBe('kreis'); expect(lage(s).hinweis!.ton).toBe('warnung');
    expect(satz(31, ruht)).toBe('kreis'); expect(satz(30 + KURZ.kreis)).toBeUndefined();
    expect(satz(50, greift(1.5))).toBeUndefined();
    const drin = verlauf('mensch', frischeSicht('mensch')); drin.satz(1);
    expect(drin.satz(40, greift(1.5))).toBeUndefined();
  });
  it('das Alien lernt den Kreis beim ersten Griff daneben', () => {
    const { satz } = verlauf('alien');
    expect(satz(60)).toBeUndefined();
    expect(satz(61, (s) => { s.alien.geste = 'fehlgriff'; })).toBe('kreisAlien');
    satz(62, (s) => { s.alien.geste = 'ruhig'; }); expect(satz(61 + KURZ.kreis)).toBeUndefined();
    expect(satz(70, (s) => { s.alien.geste = 'fehlgriff'; })).toBeUndefined();
  });
  it('am Dachknopf steht, dass er nur schön ist; solange die Klappen fahren, ist da nichts zu drücken und nichts zu lesen', () => {
    const { s, satz } = verlauf('mensch'), am = (x: Sicht): void => { x.alien.hand.x = 4; stelle(x, { x: DACHPULT.x, y: 0, z: DACHPULT.z - 1 }); };
    expect(satz(60, am)).toBe('dach'); expect(hinweisSatz(lage(s).hinweis!)).not.toContain('schuhkarton.');
    expect(satz(62, (x) => { x.dach = { auf: true, seit: 61 }; })).not.toBe('dach');
    expect(satz(61 + DACH.dauer + DACH.sperre)).toBe('dach');
  });
  it('an der Gießkanne steht, wozu man gießt; danach ist da nichts mehr zu lesen', () => {
    const { s, satz } = verlauf('mensch'), am = (x: Sicht): void => { x.alien.hand.x = 60; stelle(x, { x: 1.9, y: FENSTERBANK.y, z: GIESSKANNE.z }); };
    expect(satz(60, am)).toBe('giessen'); expect(hinweisSatz(lage(s).hinweis!)).not.toContain('schuhkarton.');
    expect(satz(62, (x) => { x.pflanze.stufe = 'gewachsen'; })).not.toBe('giessen');
  });
  it('steht das Nächste oben, sagt er vor den ersten zwei Malen, wie man hinaufkommt', () => {
    const { satz } = verlauf('mensch'), k = KAESTEN.find((e) => e.y === 6)!, um = 30;
    expect(satz(um, (s) => { s.alien.hand.x = 4; for (const e of s.kaesten) e.zustand = e.nr === k.nr ? 'zu' : 'leer'; s.schluessel.da = 1; stelle(s, { x: k.x, y: 0, z: k.z + 5 }); })).toBe('hinauf');
    expect(satz(um + 1, (s) => stelle(s, { x: k.x - 14, y: 0, z: k.z }))).toBeUndefined();
    const an = (s: Sicht): void => { Object.assign(ich(s), { zustand: 'klettert' }); }, ab = (s: Sicht): void => { Object.assign(ich(s), { zustand: 'steht' }); stelle(s, { x: k.x, y: 0, z: k.z + 5 }); };
    satz(um + 2, an); expect(satz(um + 3, ab)).toBe('hinauf'); satz(um + 4, an); expect(satz(um + 5, ab)).toBeUndefined();
  });
  it('wer gleich einen Schlüssel findet, muss nicht weiter lesen, dass er suchen soll', () => {
    const { satz } = verlauf('mensch', frischeSicht('mensch'));
    satz(1); expect(satz(9, (s) => stelle(s, FREI))).toBe('sucht');
    expect(satz(10, (s) => { s.schluessel.da = 1; })).toBeUndefined();
  });
  it('das Alien repariert: nur kurz, denn wie lange es dauert, weiß niemand', () => {
    const { satz } = verlauf('mensch');
    expect(satz(20, (s) => pflicht(s, 'geht'))).toBe('istWeg');
    expect(satz(22, (s) => pflicht(s, 'weg'))).toBe('istWeg');
    expect(satz(22 + KURZ.istWeg)).toBeUndefined();
    expect(satz(30, (s) => pflicht(s, 'kommt'))).toBe('kommt');
  });
  it('geht beim Alien etwas kaputt, steht kurz da, was; repariert es schon, zählt nur das', () => {
    const { s, satz } = verlauf('mensch');
    expect(satz(40, (x) => kaputt(x, 'kabel'))).toBe('panne.kabel'); expect(lage(s).hinweis).toMatchObject({ ton: 'ruhig', spiel: 'kabel' });
    expect(satz(40 + KURZ.panne)).toBeUndefined();
    expect(satz(60, (x) => { kaputt(x, 'kabel', 'socken'); x.alien.pannen[0]!.seit = 40; })).toBe('panne.socken');
    expect(satz(61, (x) => pflicht(x, 'geht', 'kabel'))).toBe('istWeg');
  });
  it('umgeworfen: Beim ersten Mal steht da, was los ist, danach weiß man es', () => {
    const { satz } = verlauf('mensch');
    expect(satz(20, (s) => { ich(s).zustand = 'geworfen'; })).toBe('geworfen');
    expect(satz(21)).toBe('geworfen');
    expect(satz(22, (s) => { ich(s).zustand = 'steht'; })).toBeUndefined();
    expect(satz(40, (s) => { ich(s).zustand = 'geworfen'; })).toBeUndefined();
  });
  it('geschleudert: Beim ersten Mal steht da, dass Tippen hilft, auch wenn einen vorher schon die Faust traf', () => {
    const { satz } = verlauf('mensch'), wirf = (rappelt: boolean) => (s: Sicht): void => { ich(s).zustand = 'geworfen'; s.ich.figur!.aufrappeln = rappelt ? { rest: 3, um: 0 } : null; }, steh = (s: Sicht): void => { ich(s).zustand = 'steht'; s.ich.figur!.aufrappeln = null; };
    expect([satz(20, wirf(false)), satz(22, steh)]).toEqual(['geworfen', undefined]);
    expect([satz(30, wirf(true)), satz(35), satz(37, steh)]).toEqual(['aufstehen', 'aufstehen', undefined]);
    expect(satz(50, wirf(true))).toBeUndefined();
  });
  it('eine neue Runde fängt wieder von vorn an', () => {
    const { satz } = verlauf('mensch');
    satz(50, alleSchluessel); satz(80);
    expect(satz(1, (s) => { s.schluessel.da = 0; insKarton(s, 0); kartonweg(s, KARTONWEGE.at(-1)!.nr); })).toBe('karton.seil');
    expect(satz(9, (s) => stelle(s, FREI))).toBe('sucht');
    expect(satz(40, alleSchluessel)).toBe('alleOhneAusgang');
  });
  it('sind alle Schlüssel da, sagt er, was als Nächstes fehlt: ein Ausgang, sein Werkzeug oder gar nichts', () => {
    const satz = (aendere: (s: Sicht) => void): string => { const s = draussen(); s.zeit = 60; alleSchluessel(s); aendere(s); return lage(s).hinweis!.text; };
    expect(satz(() => undefined)).toBe('alleOhneAusgang');
    expect(satz((s) => kenntAusgaenge(s, 'luke'))).toBe('alleOhneWerkzeug');
    expect(satz((s) => { kenntAusgaenge(s, 'luke'); werkzeug(s, 'luke', 3); })).toBe('alleOhneWerkzeug');
    expect(satz((s) => { kenntAusgaenge(s, 'luke'); werkzeug(s, 'luke'); })).toBe('alleSchluessel');
  });
  it('was jemand über die Ausgänge herausfindet, steht kurz da; was mehr bringt, geht vor', () => {
    const { s, satz } = verlauf('mensch'), nr = (art: string): number => DURCHGAENGE.find((d) => d.art === art)!.nr;
    const wird = (art: string, zustand: 'zu' | 'verriegelt') => (x: Sicht): void => { Object.assign(x.durchgaenge[nr(art)]!, { zustand, farbe: zustand === 'zu' ? null : 1 }); };
    satz(1); satz(30);
    expect(satz(31, wird('luke', 'verriegelt'))).toBe('gefunden'); expect(lage(s, merke(null, s)).hinweis).toBeNull();
    expect(satz(31 + KURZ.fund)).toBeUndefined();
    expect(satz(40, (x) => werkzeug(x, 'luke', 3))).toBe('liegt');
    expect(satz(41, (x) => werkzeug(x, 'luke'))).toBe('geholt');
    expect(satz(48, (x) => steckt(x, 'luke'))).toBe('angesetzt'); expect(satz(48 + KURZ.fund)).toBeUndefined();
    // Das Werkzeug ist schon da, bevor jemand den Ausgang findet.
    satz(56, (x) => werkzeug(x, 'gitter')); expect(satz(62, wird('gitter', 'verriegelt'))).toBe('gefundenBereit');
    // Bretter erklären sich nach zwei Malen selbst.
    expect([satz(70, wird('klappe', 'zu')), satz(80, wird('fenster', 'zu')), satz(90, wird('abfluss', 'zu'))]).toEqual(['vernagelt', 'vernagelt', undefined]);
  });
  it('geht ein Ausgang mit dem Werkzeug gleich auf, steht nichts von Schlössern da', () => {
    const { satz } = verlauf('mensch'), luke = (s: Sicht) => s.durchgaenge[DURCHGAENGE.find((d) => d.art === 'luke')!.nr]!;
    satz(1); satz(30, (s) => { kenntAusgaenge(s, 'luke', 'klappe', 'fenster'); werkzeug(s, 'luke'); }); satz(39);
    expect(satz(40, (s) => { Object.assign(luke(s), { drin: true, zustand: 'offen', auf: luke(s).riegel }); })).not.toBe('angesetzt');
  });
  it('legt das Alien etwas auf ein Loch im Boden, steht nichts von einem Werkzeug da, das sitzt', () => {
    const { satz } = verlauf('mensch'), loch = DURCHGAENGE.find((d) => d.art === 'brett')!.nr;
    satz(1); satz(30, (s) => { s.durchgaenge[loch]!.zustand = 'offen'; }); satz(39);
    expect(satz(40, (s) => { Object.assign(s.durchgaenge[loch]!, { drin: true, zustand: 'verriegelt', auf: 0 }); })).not.toBe('angesetzt');
  });
  it('wer ein Werkzeug entdeckt, kennt damit auch dessen Ausgang; gemeldet wird das Werkzeug', () => {
    const { s, satz } = verlauf('mensch'); satz(1); satz(30);
    expect(satz(40, (x) => { vor(x, 'luke', 'verriegelt'); stelle(x, FREI); werkzeug(x, 'luke', 3); })).toBe('liegt');
    expect(satz(50, (x) => { werkzeug(x, 'gitter', 4); vor(x, 'klappe', 'verriegelt'); stelle(x, FREI); }), 'ein anderer Ausgang geht vor').toBe('gefunden'); expect(s.werkzeuge).toHaveLength(2);
  });
  it('die Sätze nennen die Farbe des Ausgangs', () => {
    const { s, satz } = verlauf('mensch'), text = (): string => hinweisSatz(lage(s, seit!).hinweis!); let seit: Seit | null = null;
    satz(1); seit = merke(null, s); s.zeit = 40; vor(s, 'klappe', 'verriegelt'); stelle(s, FREI); seit = merke(seit, s);
    expect(text()).toBe('Ihr habt den blauen Ausgang gefunden! Er braucht: Schraubenzieher.');
    s.zeit = 50; werkzeug(s, 'fenster', 3); seit = merke(seit, s); expect(text()).toBe('Brechstange entdeckt! Gehört zum orangen Ausgang.');
    s.zeit = 60; werkzeug(s, 'fenster'); seit = merke(seit, s); expect(text()).toBe('Brechstange geholt! Ab damit zum orangen Ausgang.');
  });
  it('führt kein Zeichen mehr irgendwohin, steht da, dass man ein Werkzeug suchen muss', () => {
    const s = draussen(); s.zeit = 60; alleSchluessel(s); kenntAusgaenge(s, 'luke', 'gitter', 'klappe');
    const seit = { ...merke(null, s), schluesselSeit: 20 };
    expect(lage(s, seit).mensch!.ziel).toBeNull(); expect(lage(s, seit).hinweis!.text).toBe('suchtWerkzeug');
    werkzeug(s, 'gitter', 2); expect(lage(s, seit).mensch!.ziel!.art).toBe('werkzeug'); expect(lage(s, seit).hinweis).toBeNull();
  });
  it('vor einem Ausgang nennt er das Werkzeug, das fehlt, sonst zählt er die Schlüssel', () => {
    const w = bildsicht('werkzeugFehlt'); w.zeit = 60;
    expect(lage(w, { ...merke(null, w), schluesselSeit: 20 }).hinweis).toEqual({ text: 'fehltWerkzeug', ton: 'ruhig', werkzeug: 'spitzhacke' });
    const s = bildsicht('schluesselFehlen');
    s.zeit = 60;
    expect(lage(s).hinweis).toEqual({ text: 'fehlen', ton: 'ruhig', n: s.schluessel.noetig });
    s.schluessel.da = s.schluessel.noetig - 1; expect(lage(s).hinweis!.text).toBe('fehltEiner');
  });
  it('hebt es das eigene Versteck weg, geht das vor; hebt es drüben etwas, ist es egal', () => {
    const s = draussen();
    s.zeit = 60; kaputt(s, 'suppe'); s.alien.geste = 'heben'; Object.assign(s.alien.hand, { x: FREI.x, z: FREI.z });
    expect(lage(s).hinweis).toEqual({ text: 'aufgedeckt', ton: 'warnung' });
    s.alien.hand.x += 5; expect(lage(s).hinweis!.text).toBe('panne.suppe');
  });
  it('in der Hand geht vor allem anderen, dann kommt das Alien; beim Knacken selbst spricht nur die Karte', () => {
    const s = bildsicht('schloss');
    s.zeit = 100;
    expect(lage(s).hinweis).toBeNull();
    pflicht(s, 'geht'); expect(lage(s).hinweis).toMatchObject({ text: 'istWeg', ton: 'gross' });
    pflicht(s, 'kommt'); expect(lage(s).hinweis).toMatchObject({ text: 'kommt', ton: 'gross' });
    s.alien.traegt = { id: 0, seit: 1 }; expect(lage(s).hinweis).toMatchObject({ text: 'inHand', ton: 'warnung' });
  });
  it('wer draußen ist, wartet auf die anderen, bis alle draußen sind', () => {
    const s = bildsicht('frei');
    expect(lage(s).hinweis!.text).toBe('freiWarten');
    istFrei(s, 1); istFrei(s, 2);
    expect(lage(s).hinweis!.text).toBe('frei');
  });
  it('wen das Alien behalten hat, der ist raus: kein Leben, kein Knopf, und er schaut zu; bei den anderen steht das Halsband', () => {
    const s = bildsicht('frei'), raus = s.stand.find((x) => x.id === s.ich.mensch)!;
    Object.assign(raus, { lage: 'raus', faenge: 3 });
    const l = lage(s);
    expect(l.zuschauen).toMatchObject({ art: 'haus', ziel: null });
    expect([l.hinweis!.text, l.mensch!.leben, l.mensch!.drin, l.mensch!.tat.art, l.auswege]).toEqual(['haustier', 0, false, 'nichts', []]);
    const t = draussen();
    t.stand.find((x) => x.id === 2)!.lage = 'haus';
    Object.assign(t.stand.find((x) => x.id === 1)!, { lage: 'raus', faenge: 3 });
    expect(lage(t).andere).toEqual([{ id: 1, skin: 1, lage: 'raus' }]);
    // Sind die anderen weg, wartet der Entkommene auf niemanden mehr.
    const u = bildsicht('frei');
    Object.assign(u.stand.find((x) => x.id === 1)!, { lage: 'raus', faenge: 3 }); istFrei(u, 2);
    expect(lage(u).hinweis!.text).toBe('frei');
  });
  const phase = (name: Phase, rest: number) => (s: Sicht): void => { s.uhr = { ...s.uhr, phase: name, rest }; };
  it('wer kurz vor der Verlängerung noch im Schuhkarton sitzt, wird zweimal gewarnt; ohne Verlängerung drängt niemand', () => {
    const lauf = (verlaengerung: number) => { const { satz } = verlauf('mensch', frischeSicht('mensch')); satz(1); satz(200); return (rest: number) => satz(300 - rest, (s) => { phase('endspurt', rest)(s); s.uhr.verlaengerung = verlaengerung; }); };
    const mit = lauf(180), ohne = lauf(0);
    expect([mit(45), mit(30), mit(15), mit(1)]).toEqual(['rausDa', undefined, 'rausDa', 'rausDa']);
    expect([ohne(45), ohne(15)]).not.toContain('rausDa');
  });
  it('in der Verlängerung steht für beide kurz da, was jetzt gilt, und jeder hat noch genau ein Leben', () => {
    for (const [rolle, text] of [['mensch', 'verlaengerung'], ['alien', 'verlaengerungAlien']] as const) {
      const { s, satz } = verlauf(rolle); satz(1); satz(290, phase('endspurt', 10));
      expect(satz(300.1, phase('verlaengerung', 179.9)), rolle).toBe(text);
      expect(satz(300.1 + KURZ.verlaengerung), rolle).not.toBe(text);
      if (rolle === 'mensch') expect(lage(s).mensch!.leben).toBe(1);
    }
  });
  it('wer beim Anpfiff der Verlängerung nicht frei war, liest, warum er jetzt Haustier ist; wer erst danach gefangen wird, nur, dass er es ist', () => {
    const fort = (s: Sicht): void => { s.menschen = s.menschen.filter((m) => m.id !== s.ich.mensch); Object.assign(s.stand.find((x) => x.id === s.ich.mensch)!, { lage: 'raus', faenge: 1 }); };
    for (const [um, soll] of [[300.1, 'nichtFrei'], [340, 'haustier']] as const) {
      const { satz } = verlauf('mensch'); satz(1); satz(290, phase('endspurt', 10)); if (um > 301) satz(300.1, phase('verlaengerung', 179.9));
      expect(satz(um, (s) => { phase('verlaengerung', 480 - um)(s); fort(s); })).toBe(soll);
      expect(satz(um + KURZ.zuschauen + GLASENDE + 0.1)).toBeUndefined();
    }
  });
  it('dem Alien sagt er beim Tragen, wohin damit; beim Reparieren gehört der Schirm dem Minispiel', () => {
    const s = bildsicht('alienTraegt');
    expect(lage(s).hinweis!.text).toBe('inKarton');
    // Rennt neben der vollen Hand noch einer durch den Garten, geht das vor; liegt er schon, nicht mehr.
    const flieht = s.menschen.find((m) => m.id !== s.alien.traegt!.id) ?? (s.menschen.push({ ...structuredClone(s.menschen[0]!), id: 1 }), s.menschen.at(-1)!);
    Object.assign(s.alien.hand, { x: 30, z: -4 }); Object.assign(flieht, { x: 33, y: 0, z: -4, zustand: 'laeuft', blinkt: false, gang: null });
    expect(lage(s).hinweis!.text).toBe('wirf');
    flieht.zustand = 'geworfen'; expect(lage(s).hinweis!.text).toBe('inKarton');
    expect(lage(bildsicht('alienHaelt')).hinweis!.text).toBe('abstellen');
    for (const name of ['alienGeht', 'alienWeg', 'alienZurueck'] as const) expect(lage(bildsicht(name)).hinweis).toBeNull();
  });
  it('das Alien erfährt einmal, dass es jagen soll, und bei der ersten Panne, dass es wählen darf', () => {
    const { satz } = verlauf('alien');
    satz(1, (s) => pflicht(s, 'weg')); satz(9, (s) => pflicht(s, 'kommt'));
    expect(satz(11, (s) => { s.alien.pflicht = null; })).toBe('suchen');
    expect(satz(11 + KURZ.suchen)).toBe('waende'); expect(satz(11 + 2 * KURZ.suchen)).toBeUndefined();
    expect(satz(30, (s) => kaputt(s, 'kabel'))).toBe('wahl');
    expect(satz(30 + KURZ.wahl)).toBeUndefined();
    satz(50, (s) => pflicht(s, 'geht', 'kabel'));
    expect(satz(60, (s) => { s.alien.pflicht = null; s.alien.pannen = []; })).toBeUndefined();
    // Danach sagt eine Zeile nur noch, was kaputt ist.
    expect(satz(80, (s) => kaputt(s, 'socken'))).toBe('kaputt');
  });
});

describe('Ausgänge wieder zumachen', () => {
  const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!.nr, GITTER = DURCHGAENGE.find((d) => d.art === 'gitter')!.nr;
  it('geht einer auf, sagt es dem Alien kurz, was zu tun ist, und zeigt in seiner Farbe zur Waffe', () => {
    const { s, satz } = verlauf('alien', bildsicht('alien'));
    satz(60);
    expect(satz(61, (x) => waffeFuer(x, 'klappe', true))).toBe('waffeDa');
    const { hinweis, auswege } = lage(s), waffe = auswege.find((a) => a.art === 'waffe')!;
    expect(hinweis).toMatchObject({ waffe: 'magnet', farbe: s.durchgaenge[KLAPPE]!.farbe });
    expect(waffe).toMatchObject({ nr: KLAPPE, farbe: s.durchgaenge[KLAPPE]!.farbe, ort: WAFFENPLAETZE.magnet });
    expect(satz(61 + KURZ.waffe)).toBeUndefined();
    const { hand } = s.alien, dort = { ...hand };
    Object.assign(hand, { x: WAFFENPLAETZE.magnet.x + 1, z: WAFFENPLAETZE.magnet.z });
    expect(lage(s).auswege.some((a) => a.art === 'waffe')).toBe(false);
    Object.assign(hand, dort);
    // Wer sie fallen lässt, weiß es schon.
    satz(70, (x) => { x.waffen[0]!.lage = 'hand'; x.alien.waffe = { art: 'magnet', seit: 70 }; });
    expect(satz(75, (x) => { x.waffen[0]!.lage = 'liegt'; x.alien.waffe = null; })).toBeUndefined();
    // Die nächste ist wieder neu.
    expect(satz(80, (x) => waffeFuer(x, 'gitter', true))).toBe('waffeDa');
  });
  it('trägt es sie, führt der Pfeil zum Ausgang; dort passt sie oder eben nicht', () => {
    const hand = lage(bildsicht('alienWaffeHand'));
    expect(hand.hinweis).toMatchObject({ text: 'waffeHin', waffe: 'magnet' });
    expect(hand.auswege.filter((a) => a.ruft).map((a) => a.nr)).toEqual([KLAPPE]);
    expect(hand.auswege.some((a) => a.art === 'waffe')).toBe(false);
    expect(hand.alien).toMatchObject({ voll: true, waffe: { art: 'magnet', vor: null } });
    const davor = lage(bildsicht('alienWaffeDavor')); expect([davor.alien!.waffe!.vor, davor.hinweis]).toEqual(['passt', null]);
    // Vor Ort sieht man die Waffe und den Ausgang selbst; ein Zeichen verdeckte sie nur.
    expect(davor.auswege.some((a) => a.nr === KLAPPE)).toBe(false);
    const falsch = lage(bildsicht('alienWaffeFalsch')); expect([falsch.alien!.waffe!.vor, falsch.hinweis!.text]).toEqual(['falsch', 'waffeFalsch']);
    expect(falsch.auswege.filter((a) => a.art === 'waffe').map((a) => a.nr)).toEqual([GITTER]);
  });
  it('die Menschen sehen keine Zeichen zu den Waffen; sie erfahren, dass es zumacht, und danach, dass ihnen nichts fehlt', () => {
    const s0 = draussen(); vor(s0, 'klappe', 'offen'); stelle(s0, FREI); alleSchluessel(s0); werkzeug(s0, 'klappe');
    const { s, satz } = verlauf('mensch', s0);
    satz(100); satz(110);
    expect(lage(s).auswege.some((a) => a.art === 'waffe' || a.ruft)).toBe(false);
    expect(satz(120, (x) => pflicht(x, 'geht', 'magnet'))).toBe('machtZu');
    expect(satz(120 + KURZ.machtZu)).not.toBe('machtZu');
    expect(satz(125, (x) => { pflicht(x, 'kommt', 'magnet'); x.durchgaenge[KLAPPE]!.zustand = 'verriegelt'; })).toBe('wiederZu');
    expect(satz(125 + KURZ.waffe)).not.toBe('wiederZu');
  });
  it('gewöhnliches Aufschließen ist kein Zumachen', () => {
    const { satz } = verlauf('mensch');
    satz(100, (x) => { x.durchgaenge[KLAPPE]!.zustand = 'zu'; });
    expect(satz(101, (x) => { x.durchgaenge[KLAPPE]!.zustand = 'verriegelt'; })).not.toBe('wiederZu');
  });
});

describe('Reparieren am Ort', () => {
  it('erst vor dem kaputten Ding wird aus dem großen Knopf Reparieren, und dann schickt niemand das Alien mehr dorthin', () => {
    const s = bildsicht('alien'), da = STATIONEN.schalter;
    s.alien.traegt = null; s.alien.haelt = null; s.alien.pflicht = null;
    kaputt(s, 'schalter');
    Object.assign(s.alien.hand, { x: da.x - 20, z: da.z + 20 });
    expect([lage(s).alien!.davor, lage(s).hinweis?.text]).toEqual([null, 'wahl']);
    Object.assign(s.alien.hand, { x: da.x, z: da.z });
    expect(lage(s).alien!.davor).toBe('schalter');
    expect(['wahl', 'kaputt']).not.toContain(lage(s).hinweis?.text);
  });
});

describe('Horchen', () => {
  const welle = (s: Sicht, wo: { x: number; z: number }): void => { s.alien.horcht = { ...wo, seit: s.zeit }; };
  /** Mitten im Spiel, wenn sonst kein Hinweis steht. */
  const ruhe = (rolle: 'mensch' | 'alien'): Sicht => { const s = rolle === 'mensch' ? draussen() : frischeSicht('alien'); s.zeit = 60; return s; };
  it('solange die Welle läuft, steht kein zweiter Satz da: Das sagt die Horchwarnung', () => {
    const s = ruhe('mensch'), { x, z } = ich(s);
    expect([lage(s).hinweis, lage(s).mensch!.horcht]).toEqual([null, null]);
    welle(s, { x: x + 12, z });
    expect([lage(s).hinweis, lage(s).mensch!.horcht?.art]).toEqual([null, 'jetzt']);
  });
  it('gehört wurde nur, zu wem das Echo gehört, und das steht kurz da', () => {
    const s = ruhe('mensch'), echo = (mensch: 0 | 1): Gehoert => ({ echos: [{ mensch, x: 1, z: 1, um: 60 }], gescheppert: null, laerm: [], krach: [], tier: null });
    expect(lage(s, undefined, undefined, echo(0)).hinweis).toEqual({ text: 'gehoert', ton: 'warnung' });
    expect(lage(s, undefined, undefined, echo(1)).hinweis).toBeNull();
    s.zeit += KURZ.gehoert + 0.1; expect(lage(s, undefined, undefined, echo(0)).hinweis).toBeNull();
  });
  it('das Alien erfährt, wenn sich niemand gerührt hat, aber nicht, wenn es jemanden gehört hat', () => {
    const lauf = (gehoert: Gehoert): string | undefined => {
      const s = ruhe('alien'); let seit = merke(null, s);
      welle(s, s.alien.hand); seit = merke(seit, s); expect(lage(s, seit, undefined, gehoert).hinweis).toBeNull();
      s.zeit += 3; s.alien.horcht = null; seit = merke(seit, s);
      return lage(s, seit, undefined, gehoert).hinweis?.text;
    };
    expect(lauf(STILLE)).toBe('nichtsGehoert');
    expect(lauf({ echos: [{ mensch: 1, x: 1, z: 1, um: 60.5 }], gescheppert: null, laerm: [], krach: [], tier: null })).toBeUndefined();
  });
  it('scheppert ein Schloss, rät es dem Alien zum Horchen, aber nur, wenn das gerade geht', () => {
    const gehoert: Gehoert = { ...STILLE, gescheppert: 59.5 }, satz = (aendere: (s: Sicht) => void = () => undefined): string | undefined => { const s = ruhe('alien'); aendere(s); return lage(s, { ...merke(null, s), panneSeit: 0 }, undefined, gehoert).hinweis?.text; };
    expect(satz()).toBe('gescheppert');
    expect(satz((s) => { s.alien.eigen!.horchPause = 3; })).toBeUndefined();
    expect(satz((s) => { s.alien.pannen = [{ spiel: 'teller', seit: 10 }]; })).toBeUndefined();
  });
  it('der Ring um das Ohr läuft wie der um die Faust, und was die Panne ihm nimmt, steht am Knopf', () => {
    const s = ruhe('alien'); s.alien.eigen!.horchPause = 8;
    let seit = merke(null, s); s.zeit += 2; s.alien.eigen!.horchPause = 6; seit = merke(seit, s);
    expect(lage(s, seit).alien).toMatchObject({ horchen: 0.25, taub: null, faustlos: null });
    s.alien.pannen = [{ spiel: 'teller', seit: 10 }, { spiel: 'buecher', seit: 20 }];
    expect(lage(s, seit).alien).toMatchObject({ taub: 'teller', faustlos: 'buecher' });
  });
});

describe('Knöpfe', () => {
  it('gerundet: Eine Sicht ohne sichtbare Änderung ergibt dieselbe Lage', () => {
    const s = bildsicht('schloss'), vorher = JSON.stringify(lage(s));
    s.uhr.rest -= 0.05; s.kaesten[1]!.fortschritt += 0.0004; ich(s).x += 0.01;
    expect(JSON.stringify(lage(s))).toBe(vorher);
  });
});

describe('Die Knöpfe des Alien', () => {
  it('wer etwas in der Hand hat, stellt ab; was kaputt ist, steht in der Reihe, in der es kaputtging', () => {
    expect(lage(bildsicht('alien')).alien).toMatchObject({ voll: false, faust: null, pannen: [], weg: false });
    expect(lage(bildsicht('alienTraegt')).alien!.voll).toBe(true); expect(lage(bildsicht('alienHaelt')).alien!.voll).toBe(true);
    expect(lage(bildsicht('alienPannen')).alien!.pannen).toEqual(['fliege', 'socken']);
  });
  it('der Ring um die Faust läuft von der ganzen Pause herunter, auch wenn man mittendrin dazukommt', () => {
    const s = bildsicht('alienFaust');
    let seit = merke(null, s);
    const nach = (rest: number): number | null => { s.zeit += 0.05; s.alien.eigen!.schlagPause = rest; seit = merke(seit, s); return lage(s, seit).alien!.faust; };
    const voll = s.alien.eigen!.schlagPause;
    expect([nach(voll), nach(voll * 0.75), nach(voll / 2), nach(0.01)]).toEqual([0, 0.25, 0.5, 0.95]);
    expect(nach(0)).toBeNull();
    expect(nach(2)).toBe(0);
  });
});

describe('Der Pfeil zum nächsten Ziel', () => {
  const zu = (s: Sicht, ...offen: number[]): void => { for (const k of s.kaesten) k.zustand = offen.includes(k.nr) ? 'zu' : 'leer'; };
  it('zeigt zum nächsten Kästchen, das noch zu ist, und verschwindet davor', () => {
    const s = frischeSicht('mensch'), k = KAESTEN[1]!;
    zu(s, 1, 6);
    stelle(s, { x: k.x + 6, y: 0, z: k.z }); expect(lage(s).mensch!.ziel).toMatchObject({ art: 'schluessel', grad: 270, weit: 6, weg: [{ x: k.x, z: k.z }] });
    stelle(s, { x: k.x, y: 0, z: k.z + 6 }); expect(lage(s).mensch!.ziel!.grad).toBe(0);
    stelle(s, { x: k.x, y: 0, z: k.z + 1 }); expect(lage(s).mensch!.ziel).toBeNull();
  });
  it('steht es oben auf dem Tisch, sagt er das, auch genau darunter, und wer oben ist, sieht ihn wie sonst', () => {
    const s = frischeSicht('mensch'), k = KAESTEN.find((e) => e.y === 6)!, hin = (y: number, dz: number) => { stelle(s, { x: k.x, y, z: k.z + dz }); return lage(s).mensch!.ziel; };
    zu(s, k.nr);
    expect(hin(0, 8)).toMatchObject({ weit: 10, hoehe: 6, hinauf: true }); expect(zielSatz(hin(0, 8)!)).toContain('hinaufklettern');
    expect(hin(0, 0.6)).toMatchObject({ weit: 6, hinauf: true });
    expect(hin(6, 4)).toMatchObject({ weit: 4, hinauf: false }); expect(hin(6, 0.8)).toBeNull();
  });
  it('aus dem Wildgarten steht es hoch oben am Kippfenster, nicht an seinem Fuß', () => {
    const s = draussen(); s.kaesten.forEach((k, i) => { k.zustand = i === 1 ? 'zu' : 'leer'; }); stelle(s, { x: 22, y: 0, z: 70 });
    const { weg, hoehe } = lage(s).mensch!.ziel!;
    expect([weg[0], hoehe]).toEqual([{ x: FENSTERSPALT.b.x, z: FENSTERSPALT.b.z }, FENSTERSPALT.b.y]);
  });
  it('sind alle Schlüssel da: zu einem Ausgang, an dem nichts fehlt, sonst zu einem Werkzeug, das daliegt, sonst dorthin, wo noch niemand war', () => {
    const s = frischeSicht('mensch'), ziel = () => lage(s).mensch!.ziel, wo = (art: string) => { const { x, z } = DURCHGAENGE.find((d) => d.art === art)!.a; return { x, z }; };
    alleSchluessel(s); stelle(s, FREI);
    expect(ziel()!.art).toBe('suche'); expect(DURCHGAENGE.filter((d) => d.hinaus).map((d) => ({ x: d.a.x, z: d.a.z }))).toContainEqual(ziel()!.weg.at(-1));
    kenntAusgaenge(s, 'luke', 'gitter', 'klappe'); s.durchgaenge[DURCHGAENGE.find((d) => d.art === 'abfluss')!.nr]!.zustand = 'unbekannt';
    expect(ziel()).toMatchObject({ art: 'suche' }); expect(ziel()!.weg.at(-1)).toEqual(wo('abfluss'));
    werkzeug(s, 'luke', 7); expect(ziel()).toMatchObject({ art: 'werkzeug', werkzeug: 'bolzenschneider', farbe: 2 }); expect(ziel()!.weg.at(-1)).toEqual({ x: ABLAGEN[7]!.x, z: ABLAGEN[7]!.z });
    werkzeug(s, 'luke'); expect(ziel()).toMatchObject({ art: 'ausgang', farbe: 2 }); expect(ziel()!.weg.at(-1)).toEqual(wo('luke'));
    // Steckt es schon, zählt es genauso.
    s.werkzeuge = []; steckt(s, 'luke'); expect(ziel()).toMatchObject({ art: 'ausgang', farbe: 2 });
  });
  it('ist an mehreren nichts mehr zu tun, zum nächsten; ein offener geht vor', () => {
    const s = frischeSicht('mensch'), klappe = DURCHGAENGE.find((d) => d.art === 'klappe'), gitter = DURCHGAENGE.find((d) => d.art === 'gitter');
    alleSchluessel(s);
    kenntAusgaenge(s, 'klappe', 'gitter'); werkzeug(s, 'klappe'); werkzeug(s, 'gitter');
    stelle(s, { x: klappe!.a.x, y: 0, z: klappe!.a.z + 5 }); expect(lage(s).mensch!.ziel).toMatchObject({ art: 'ausgang', grad: 0, weit: 5 });
    // Das Gitter liegt im Zimmer schräg gegenüber: Der Pfeil zeigt zur Tür nach links, nicht auf die Mauer davor.
    s.durchgaenge[gitter!.nr]!.zustand = 'offen'; const { grad } = lage(s).mensch!.ziel!; expect(grad).toBeGreaterThan(220); expect(grad).toBeLessThan(280);
  });
  it.each(KARTONWEGE.map((d) => [d.art, d.nr] as const))('im Schuhkarton führt er von einer Sache zur nächsten hinauf, bis zum offenen Weg (%s, %i); oben läuft man ohne Knopf weiter', (art, nr) => {
    const s = frischeSicht('mensch'), { a } = DURCHGAENGE[nr]!, ziel = () => lage(s).mensch!.ziel;
    kartonweg(s, nr); alleSchluessel(s);
    stelle(s, STARTPLAETZE[0]!);
    expect(ziel()).toMatchObject({ art, hinauf: true, unten: false, hoehe: KARTONSACHEN[0]!.y }); expect(ziel()!.weg.at(-1)).toEqual({ x: a.x, z: a.z });
    expect(zielSatz(ziel()!)).not.toContain('schuhkarton.');
    // Auf jeder Sache zeigt er auf die nächste, und es werden immer weniger.
    const rest: number[] = [];
    for (const m of KARTONSACHEN.slice(0, ziel()!.weg.length - 1)) { stelle(s, { x: m.x, y: m.y, z: m.z }); const z = ziel(); if (z) { rest.push(z.weg.length); expect(z.weg[0]).not.toEqual({ x: m.x, z: m.z }); } }
    expect(rest).toEqual([...rest].sort((x, y) => y - x)); expect(new Set(rest).size).toBe(rest.length);
    stelle(s, a);
    expect(ziel()).toBeNull(); expect(lage(s).mensch!.tat.art).toBe('nichts'); expect(lage(s).auswege.map((w) => w.nr)).toEqual([nr]);
  });
  it('in der Hand und beim Alien steht keiner', () => {
    expect([bildsicht('hand'), bildsicht('alien')].map((s) => lage(s).mensch?.ziel ?? null)).toEqual([null, null]);
  });
});

describe('Unter der Erde und im Garten', () => {
  const ruheAlien = (): Sicht => { const s = frischeSicht('alien'); s.zeit = 60; return s; };
  const unter = (s: Sicht, ort: { x: number; z: number }): void => stelle(s, { x: ort.x, y: -TIEFE, z: ort.z });
  it('unten führt der Wegpunkt zu einem Loch desselben Tunnels, und „Versteckt“ steht dort nie: Es spürt einen ja', () => {
    const s = frischeSicht('mensch');
    for (const l of LOECHER) {
      unter(s, l); ich(s).geheim = { verdeckt: true, gedeckt: false };
      const { ziel, versteckt } = lage(s).mensch!;
      expect(ziel!.unten).toBe(true); expect(versteckt).toBe(false);
      expect(LOECHER.filter((n) => n.netz === l.netz).map(({ x, z }) => ({ x, z }))).toContainEqual(ziel!.weg[0]);
    }
  });
  it('im Rohr führt der Wegpunkt um die Ecken zu einer Öffnung und von dort weiter; „Versteckt“ steht dort, solange man stillsteht', () => {
    const s = frischeSicht('mensch');
    for (const [nr, l] of ROHRLOECHER.entries()) {
      stelle(s, { ...rohrDrin(l), y: ROHREBENE }); Object.assign(ich(s), { geheim: { verdeckt: true, gedeckt: false }, tempo: 0 });
      const { ziel, versteckt } = lage(s).mensch!, heraus = ziel!.weg.find((p) => ROHRLOECHER.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.01));
      expect([ziel!.unten, versteckt], `Öffnung ${nr}`).toEqual([true, true]); expect(heraus, `Öffnung ${nr}`).toBeDefined();
      ich(s).tempo = 4; expect(lage(s).mensch!.versteckt, `Öffnung ${nr}`).toBe(false);
    }
    // Mitten in einer Wand ohne Öffnung: erst zur nächsten Ecke, nicht quer durch die Zimmer.
    stelle(s, { x: 68.6, y: ROHREBENE, z: 12 });
    const erste = lage(s).mensch!.ziel!.weg[0]!; expect(erste.x).toBeCloseTo(68.6); expect(rohrDavor(ROHRLOECHER[0]!)).not.toEqual(erste);
  });
  it('in Tropfstadt steht der Wegpunkt am Loch, auf dessen Höhe, und von dort geht es weiter; Pfeile zu Ausgängen gibt es dort nicht', () => {
    const s = draussen(); kenntAusgaenge(s, 'klappe', 'fenster', 'luke'); werkzeug(s, 'luke');
    expect(lage(s).auswege.length).toBeGreaterThan(0);
    for (const ort of [stadtOrt(10.9, 0.3, 3.4), stadtOrt(-1.9, 0.3, 5), stadtOrt(0.6, TORHOEHE, 0.75)]) {
      stelle(s, ort); Object.assign(ich(s), { geheim: { verdeckt: true, gedeckt: false }, tempo: 0 });
      const { mensch, auswege } = lage(s), { ziel, versteckt } = mensch!;
      expect(ziel!.weg[0]).toEqual({ x: stadtDrin.x, z: stadtDrin.z });
      expect([ziel!.hoehe, ziel!.unten, ziel!.weg.length > 1, versteckt, auswege.length]).toEqual([stadtDrin.y, false, true, true, 0]);
      expect(ziel!.weit).toBeGreaterThan(Math.hypot(ort.x - stadtDrin.x, ort.z - stadtDrin.z));
      ich(s).tempo = 4; expect(lage(s).mensch!.versteckt).toBe(false);
    }
  });
  it('wer an der Wand klebt, liest nichts von Deckung', () => {
    const s = draussen();
    Object.assign(ich(s), { geheim: { verdeckt: false, gedeckt: true } }); expect(lage(s).mensch!.gedeckt).toBe(true);
    Object.assign(ich(s), { zustand: 'geworfen', liegt: 5, klebt: { x: ich(s).x, y: 1, z: ich(s).z, nx: 0, nz: 1 } }); expect(lage(s).mensch!.gedeckt).toBe(false);
  });
  it('zu einem Ausgang zeigt erst ein Pfeil, wenn sein Werkzeug eingesammelt ist, blass, bis auch die Schlüssel da sind; das Alien kennt alle sechs von Anfang an, auch den Käfig mit der Hakenkanone und das Wurmloch', () => {
    expect(lage(draussen()).auswege).toEqual([]);
    expect(lage(frischeSicht('alien')).auswege.map((a) => [a.art, a.zu, a.offen])).toEqual(Array.from({ length: 6 }, () => ['ausgang', true, false]));
    const s = draussen(), blass = (): boolean[] => lage(s).auswege.filter((a) => a.art === 'ausgang').map((a) => a.zu);
    kenntAusgaenge(s, 'klappe', 'fenster', 'luke');
    expect(blass()).toEqual([]);
    werkzeug(s, 'luke'); expect(lage(s).auswege.map((a) => a.farbe)).toEqual([2]);
    for (const art of ['klappe', 'fenster'] as const) werkzeug(s, art);
    expect(blass()).toEqual([true, true, true]);
    // Zu dem, wohin schon der Wegpunkt führt, zeigt kein zweiter.
    alleSchluessel(s); expect(blass()).toEqual([false, false]);
    // Sind an einem alle Schlösser auf, braucht er keine Schlüssel mehr.
    s.schluessel.da = 0; expect(blass()).toEqual([true, true, true]);
    const d = s.durchgaenge[DURCHGAENGE.find((x) => x.art === 'fenster')!.nr]!; d.auf = d.riegel; expect(blass()).toEqual([true, false, true]);
    expect(lage(s).auswege.map((a) => a.farbe)).toEqual([0, 1, 2]);
  });
  it('zum gegrabenen Ausgang geht es durch ein Loch: Von oben zeigen Pfeil und Weg dorthin, unten im selben Tunnel auf ihn selbst, und dem Alien auf das Erdloch draußen', () => {
    const s = draussen(), netz = TUNNELNETZE.findIndex((n) => n.sackgasse), loecher = LOECHER.filter((l) => l.netz === netz), pfeil = (): { x: number; z: number } => lage(s).auswege.find((a) => a.nr === GRABUNG.nr)!.ort;
    kenntAusgaenge(s, 'grabung'); werkzeug(s, 'grabung');
    expect(loecher.some((l) => l.x === pfeil().x && l.z === pfeil().z)).toBe(true);
    alleSchluessel(s);
    const ende = { x: GRABUNG.a.x, z: GRABUNG.a.z }, weg = lage(s).mensch!.ziel!.weg; expect(weg.at(-1)).toEqual(ende); expect(loecher.some((l) => l.x === weg.at(-2)!.x && l.z === weg.at(-2)!.z)).toBe(true);
    stelle(s, { x: GRABUNG.a.x - 6, y: -TIEFE, z: GRABUNG.a.z }); expect(lage(s).mensch!.ziel!.weg).toEqual([ende]);
    s.schluessel.da = 0; expect(pfeil()).toEqual(GRABUNG.a);
    expect(lage(frischeSicht('alien')).auswege.find((a) => a.nr === GRABUNG.nr)!.ort).toEqual(GRABUNG.b);
  });
  it('im Schuhkarton hängt EASY über der Leiter und HARD über dem Weg, der in dieser Runde offen ist; auf der Leiter und draußen keins von beiden', () => {
    const s = frischeSicht('mensch');
    // Am Anfang steht das Loch offen: Da gibt es nichts zu wählen, der Wegpunkt zeigt geradewegs dorthin.
    expect(lage(s).auswege).toEqual([]); expect(lage(s).mensch!.ziel).toMatchObject({ art: 'startloch', hinauf: false, unten: false }); expect(lage(s).mensch!.ziel!.weg).toEqual([{ x: STARTLOCH.a.x, z: STARTLOCH.a.z }]);
    insKarton(s, 0);
    const offen = s.durchgaenge.find((d) => d.zustand === 'offen' && KARTONWEGE.some((w) => w.nr === d.nr))!;
    expect(lage(s).auswege.map((a) => [a.art, a.nr, a.ort])).toEqual([['easy', LEITER.nr, LEITER.a], ['hard', offen.nr, DURCHGAENGE[offen.nr]!.a]]);
    // Wer schon auf dem Würfel steht, hat sich entschieden.
    const { x, y, z } = KARTONSACHEN[0]!; stelle(s, { x, y, z }); expect(lage(s).auswege.map((e) => e.art)).toEqual(['hard']); stelle(s, STARTPLAETZE[0]!);
    ich(s).gang = LEITER.nr; expect(lage(s).auswege).toEqual([]);
    expect(lage(draussen()).auswege).toEqual([]);
  });
  it('nur solange das Alien jemanden trägt, zeigt ein Zeichen zum Schuhkarton; die Ausgänge schweigen so lange', () => {
    const a = ruheAlien(), karton = (): boolean => lage(a).alien!.karton;
    expect(karton()).toBe(false);
    a.alien.traegt = { id: 0, seit: a.zeit };
    expect(karton()).toBe(true); expect(lage(a).auswege).toEqual([]);
    // Im Minispiel gehört der Schirm dem Minispiel, und die Menschen sehen davon nichts.
    pflicht(a, 'geht'); expect(karton()).toBe(false);
    const m = frischeSicht('mensch'); m.alien.traegt = { id: 1, seit: 0 }; expect(lage(m).alien).toBeNull();
  });
  it('auch zu einem Werkzeug, das daliegt, zeigt ein Pfeil, beim Alien nicht; ist es aufgehoben, ist er weg', () => {
    const s = draussen(), a = frischeSicht('alien');
    for (const x of [s, a]) werkzeug(x, 'mauerloch', 4);
    expect(lage(s).auswege).toEqual([expect.objectContaining({ art: 'werkzeug', nr: 4, werkzeug: 'spitzhacke', farbe: 1, zu: false })]);
    expect(lage(a).auswege.filter((e) => e.art === 'werkzeug')).toEqual([]);
    werkzeug(s, 'mauerloch'); expect(lage(s).auswege).toEqual([]);
  });
  it('in der Tasche steht, was man für die gefundenen Ausgänge braucht, jede Farbe immer an derselben Stelle: fehlt, liegt da, dabei oder steckt schon', () => {
    const s = frischeSicht('mensch');
    expect(lage(s).werkzeuge).toEqual([]);
    vor(s, 'mauerloch', 'verriegelt'); expect(lage(s).werkzeuge).toEqual([{ art: 'spitzhacke', farbe: 1, stand: 'fehlt' }]);
    werkzeug(s, 'klappe', 1); werkzeug(s, 'mauerloch');
    expect(lage(s).werkzeuge).toEqual([{ art: 'schraubenzieher', farbe: 0, stand: 'liegt' }, { art: 'spitzhacke', farbe: 1, stand: 'da' }]);
    steckt(s, 'mauerloch'); expect(lage(s).werkzeuge[1]).toEqual({ art: 'spitzhacke', farbe: 1, stand: 'drin' });
    const a = frischeSicht('alien'); werkzeug(a, 'klappe'); expect(lage(a).werkzeuge).toEqual([]);
  });
  it('im Garten zählen nur noch die Tore, und das Alien sieht sie auch', () => {
    for (const rolle of ['mensch', 'alien'] as const) {
      const s = frischeSicht(rolle); alleSchluessel(s);
      imGarten(s);
      expect(new Set(lage(s).auswege.map((a) => a.art))).toEqual(new Set(['tor']));
      expect(lage(s).auswege).toHaveLength(GARTENTORE.length - (rolle === 'mensch' ? 1 : 0));
    }
  });
  it('wer in den Garten kommt, liest kurz, wohin; das Alien liest vom Ausbruch, solange es auch den Ort bekommt', () => {
    const { s, satz } = verlauf('mensch');
    satz(1); expect(satz(60)).toBeUndefined();
    expect(satz(61, (x) => stelle(x, { x: 30, y: 0, z: -4 }))).toBe('garten');
    expect(satz(61 + KURZ.garten + 0.1)).toBeUndefined();
    const a = ruheAlien(); a.ausbrecher = [{ mensch: 0, x: 30, y: 0, z: -4, seit: a.zeit }];
    expect(lage(a).hinweis).toEqual({ text: 'ausbruch', ton: 'warnung' });
    a.ausbrecher = []; expect(lage(a).hinweis?.text).not.toBe('ausbruch');
    expect(s.ich.rolle).toBe('mensch');
  });
});

describe('Mit dem Flitzer hinaus', () => {
  const faehrt = (ort: Punkt3, klappe: 'offen' | 'verriegelt' = 'offen'): Sicht => {
    const s = draussen(); s.zeit = 60;
    vor(s, 'klappe', klappe); stelle(s, ort); ich(s).zustand = 'faehrt';
    return s;
  };
  const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!, ENDE = FAHRLINIE.at(-1)!;
  it('zur offenen Katzenklappe führt der Pfeil und gleich hindurch; solange sie zu ist, zählt sie nicht', () => {
    for (const ort of [{ x: 40, y: 0, z: 8 }, { ...KLAPPE.a, z: KLAPPE.a.z + 1 }, { x: 50, y: 0, z: 0.3 }]) {
      const z = lage(faehrt(ort)).mensch!.ziel!;
      expect(z.art).toBe('ausgang');
      expect(z.weg.at(-1)).toEqual(FAHRLINIE[1]);
      expect(z.weg[0]!.z).toBeLessThan(ort.z);
    }
    expect(lage(faehrt({ x: 40, y: 0, z: 8 }, 'verriegelt')).mensch!.ziel?.weg.at(-1)).not.toEqual(FAHRLINIE[1]);
  });
  it('draußen führt der Pfeil im Auto die Autostrecke entlang, zu Fuß wie immer zu einem der Tore', () => {
    let vorher = Infinity;
    for (const p of FAHRLINIE.slice(1, -1)) {
      const s = faehrt({ ...p, y: 0 }), z = lage(s).mensch!.ziel!;
      expect([z.art, z.weg.at(-1)], `${p.x}/${p.z}`).toEqual(['tor', ENDE]);
      // Er zeigt nie zurück, und es wird immer kürzer.
      expect(FAHRLINIE.findIndex((q) => q.x === z.weg[0]!.x && q.z === z.weg[0]!.z)).toBeGreaterThan(FAHRLINIE.indexOf(p));
      expect(z.weit).toBeLessThanOrEqual(vorher); vorher = z.weit;
      expect(lage(s).auswege.every((a) => a.nr === AUTOTOR.nr)).toBe(true);
      ich(s).zustand = 'laeuft';
      expect(lage(s).auswege.some((a) => a.nr === AUTOTOR.nr)).toBe(false);
    }
    // Wer daneben im Garten steht, muss an ihren Anfang.
    expect(lage(faehrt({ x: 38, y: 0, z: -4 })).mensch!.ziel!.weg.slice(-FAHRLINIE.length + 1)).toEqual(FAHRLINIE.slice(1));
  });
  it('das Alien sieht die Schranke nur, solange es draußen jemanden fahren sieht', () => {
    const s = frischeSicht('alien'), schranke = (): boolean => lage(s).auswege.some((a) => a.nr === AUTOTOR.nr && a.art === 'tor');
    alleSchluessel(s); imGarten(s);
    expect(schranke()).toBe(false);
    s.flitzer = { x: 52, y: 0, z: -7, winkel: 0, tempo: 4, lage: 'faehrt', fahrer: 1 }; expect(schranke()).toBe(true);
    s.flitzer.lage = 'steht'; expect(schranke()).toBe(false);
  });
  it('drei kurze Sätze: dass man hindurchpasst, wohin draußen, und dass die Schranke wartet', () => {
    const satz = (ort: Punkt3, seit?: Partial<Seit>): string | undefined => { const s = faehrt(ort); return lage(s, { ...merke(null, s), flitzerSeit: 0, gartenSeit: null, ...seit }).hinweis?.text; };
    expect(satz({ x: 50, y: 0, z: 4 })).toBe('durchfahren');
    expect(satz({ x: 50, y: 0, z: -2 }, { gartenSeit: 59 })).toBe('autostrecke');
    expect(satz({ x: 58, y: 0, z: -13 }, { gartenSeit: 40 })).toBe('schranke');
    expect(satz({ x: 52, y: 0, z: -7 }, { gartenSeit: 40 })).toBeUndefined();
  });
});

describe('Das Terrarium', () => {
  const satz = (aendere: (s: Sicht) => void, ort: Punkt3 = { x: GLASHAUS.x0 + 9.4, y: VERSATZ.y, z: GLASHAUS.z1 + 1 }): string | undefined => { const s = draussen(); s.zeit = 80; stelle(s, ort); aendere(s); return lage(s).hinweis?.text; };
  it('wer außen an der Scheibe steht, erfährt, wie man hineinkommt; drinnen, weit weg und danach steht es nicht da', () => {
    expect(satz(() => undefined)).toBe('terrariumLoch');
    expect(satz(() => undefined, { x: GLASHAUS.x0 + 9.4, y: 0, z: GLASHAUS.z1 + 1 })).toBe('terrariumTisch');
    expect(satz(() => undefined, { x: GLASHAUS.x0 + 8.4, y: VERSATZ.y, z: GLASHAUS.z1 - 2.6 })).not.toBe('terrariumLoch');
    expect(satz(() => undefined, FREI)).not.toBe('terrariumLoch');
    expect(satz((s) => { s.terrarium.vorbei = true; s.terrarium.bereit = false; })).not.toBe('terrariumLoch');
  });
});

describe('Auf Momo am Wurmloch', () => {
  const ritt: NonNullable<MenschSicht['ritt']> = { lage: 'boden', rest: 0, dauer: 0, nx: 0, nz: 0, tempo: 0, ausgang: null, von: null } as never;
  const satz = (zustand: 'offen' | 'verriegelt', ort: Punkt3, reitet = true): string | undefined => {
    const s = draussen(); stelle(s, ort); s.zeit = 500; Object.assign(ich(s), reitet ? { zustand: 'reitet', ritt } : {}); s.durchgaenge[WURMLOCH.nr]!.zustand = zustand;
    return lage(s).hinweis?.text;
  };
  it('sagt, dass sie nicht in die Kapsel passt, aber nur dort oben und nur, solange es offen ist', () => {
    expect(satz('offen', WURMLOCH.a)).toBe('wurmloch.ritt');
    expect(satz('verriegelt', WURMLOCH.a)).not.toBe('wurmloch.ritt'); expect(satz('offen', { ...WURMLOCH.a, y: 0 })).not.toBe('wurmloch.ritt');
    expect(satz('offen', FREI)).not.toBe('wurmloch.ritt'); expect(satz('offen', WURMLOCH.a, false)).toBe('wurmloch.hinein');
    expect(hinweisSatz({ text: 'wurmloch.ritt', ton: 'wichtig' })).toMatch(/Kapsel/);
  });
});

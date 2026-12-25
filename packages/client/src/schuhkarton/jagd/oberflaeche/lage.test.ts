import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KLOPFEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AM_GLAS, bildsicht, frischeSicht, ich, insGlas, istFrei, pflicht, stelle } from '../proben/spielbilder';
import { KURZ, type Seit } from './hinweis';
import { lageAus, merke, richtung, type Lage } from './lage';

const lage = (s: Sicht, seit: Seit = merke(null, s), gier = Math.PI): Lage => lageAus(s, seit, { gier, uebersicht: false });
/** Spielt Sichten nacheinander vor und merkt sich dabei, was das Gerät sich merkt. */
function verlauf(rolle: 'mensch' | 'alien') {
  const s = frischeSicht(rolle);
  let seit: Seit | null = null;
  return { s, satz: (zeit: number, aendere: (s: Sicht) => void = () => undefined): string | undefined => { s.zeit = zeit; aendere(s); seit = merke(seit, s); return lage(s, seit).hinweis?.text; } };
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
  it('nur wer im Glas sitzt oder draußen ist, mit dem Weg zum Glas', () => {
    const s = frischeSicht('mensch');
    expect(lage(s).andere).toEqual([]);
    stelle(s, { x: s.glaeser[0]!.x + 6, y: 0, z: s.glaeser[0]!.z });
    insGlas(s, 1, 0); istFrei(s, 2);
    expect(lage(s).andere).toEqual([{ id: 1, lage: 'glas', grad: 270 }, { id: 2, lage: 'frei', grad: null }]);
  });
  it('dem Alien und wer selbst im Glas sitzt, hilft kein Pfeil', () => {
    const a = frischeSicht('alien'), m = frischeSicht('mensch');
    insGlas(a, 1, 0); insGlas(m, 0, 0); insGlas(m, 1, 1);
    expect([lage(a).andere[0]!.grad, lage(m).andere[0]!.grad]).toEqual([null, null]);
  });
});

describe('Der eine Hinweis', () => {
  it('erst verstecken, ist das Alien weg, hinaus aus dem Zimmer, dann aus dem Haus, je nur kurz', () => {
    const { satz } = verlauf('mensch');
    expect(satz(1)).toBe('verstecken');
    expect(satz(1 + KURZ.ziel)).toBeUndefined();
    expect(satz(10, (s) => pflicht(s, 'weg'))).toBe('istWeg');
    expect(satz(10 + KURZ.istWeg)).toBe('ausDemZimmer');
    expect(satz(10 + KURZ.istWeg + KURZ.ziel)).toBeUndefined();
    expect(satz(20, (s) => { Object.assign(ich(s), { x: 14, z: 9, gang: 0, zustand: 'quetscht' }); })).toBeUndefined();
    expect(satz(21, (s) => { ich(s).gang = null; ich(s).zustand = 'steht'; })).toBe('ausDemHaus');
    expect(satz(21 + KURZ.ziel)).toBeUndefined();
    // Zurück im Glas und wieder heraus: Den Weg kennt man jetzt.
    expect(satz(60, (s) => Object.assign(ich(s), { x: 5, z: 14 }))).toBeUndefined();
    expect(satz(70, (s) => Object.assign(ich(s), { x: 14, z: 9 }))).toBeUndefined();
  });
  it('eine neue Runde fängt wieder von vorn an', () => {
    const { satz } = verlauf('mensch');
    satz(50, (s) => Object.assign(ich(s), { x: 14, z: 9 })); satz(80);
    expect(satz(1, (s) => Object.assign(ich(s), { x: 5, z: 14 }))).toBe('verstecken');
  });
  it('in der Hand geht vor allem anderen, dann kommt das Alien, dann der Knopf', () => {
    const s = bildsicht('drueckt');
    s.zeit = 100;
    expect(lage(s).hinweis).toMatchObject({ text: 'bleibStehen' });
    pflicht(s, 'ruf'); expect(lage(s).hinweis).toMatchObject({ text: 'gleichWeg', ton: 'ruf' });
    pflicht(s, 'kommt'); expect(lage(s).hinweis).toMatchObject({ text: 'kommt', ton: 'gross' });
    s.alien.traegt = { id: 0, seit: 1 }; expect(lage(s).hinweis).toMatchObject({ text: 'inHand', ton: 'warnung' });
  });
  it('im Glas zählt er herunter; hebt draußen jemand an, sagt er das', () => {
    const s = bildsicht('imGlas');
    expect(lage(s).hinweis).toEqual({ text: 'imGlas', ton: 'ruhig', n: 17 });
    s.zeit += 16.4; expect(lage(s).hinweis!.n).toBe(1);
    expect(lage(bildsicht('hilfe')).hinweis!.text).toBe('wirdBefreit');
    const verbraucht = bildsicht('hilfe');
    ich(verbraucht).zappeln = 99;
    expect(lage(verbraucht).hinweis!.text).toBe('hilfeDa');
  });
  it('wer draußen ist, wartet auf die anderen, bis alle draußen sind', () => {
    const s = bildsicht('frei');
    expect(lage(s).hinweis!.text).toBe('freiWarten');
    istFrei(s, 1); istFrei(s, 2);
    expect(lage(s).hinweis!.text).toBe('frei');
  });
  it('dem Alien sagt er, warum es weg muss, und beim Tragen, wohin damit', () => {
    expect(lage(bildsicht('alienRuf')).hinweis).toEqual({ text: 'socken', ton: 'ruf', spiel: 'socken' });
    expect(lage(bildsicht('alienTraegt')).hinweis!.text).toBe('insGlas');
    expect(lage(bildsicht('alienWeg')).hinweis).toBeNull();
    expect(lage(bildsicht('alienZurueck')).hinweis!.text).toBe('zurueck');
  });
});

describe('Knöpfe', () => {
  it('Klopfen: die Pause läuft als Ring ab', () => {
    const s = frischeSicht('alien');
    s.zeit = 60;
    s.alien.eigen = { griffPause: 0, klopfPause: KLOPFEN.pause / 4 };
    expect(lage(s).alien!.klopfen).toEqual({ rest: Math.ceil(KLOPFEN.pause / 4), stand: 0.75 });
    s.alien.eigen.klopfPause = 0;
    expect(lage(s).alien!.klopfen).toEqual({ rest: 0, stand: 1 });
    // Am Anfang ist sie länger, und der Ring läuft trotzdem von leer bis voll.
    s.zeit = KLOPFEN.anfangs / 2;
    s.alien.eigen.klopfPause = KLOPFEN.anfangs / 2;
    expect(lage(s).alien!.klopfen).toEqual({ rest: KLOPFEN.anfangs / 2, stand: 0.5 });
  });
  it('gerundet: Eine Sicht ohne sichtbare Änderung ergibt dieselbe Lage', () => {
    const s = bildsicht('drueckt'), vorher = JSON.stringify(lage(s));
    s.uhr.rest -= 0.05; s.durchgaenge[3]!.fortschritt += 0.0004; ich(s).x += 0.01;
    expect(JSON.stringify(lage(s))).toBe(vorher);
  });
  it('am Glas geht Befreien vor allem, was sonst dort liegt', () => {
    const s = bildsicht('befreien');
    expect(ich(s)).toMatchObject(AM_GLAS);
    expect(lage(s).mensch!.tat).toEqual({ art: 'befreien', stand: 0, laeuft: false });
  });
});

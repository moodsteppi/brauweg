import { DURCHGAENGE, KAESTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { AM_GLAS, alleSchluessel, bildsicht, frischeSicht, ich, insGlas, istFrei, pflicht, stelle } from '../proben/spielbilder';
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
  it('am Anfang, was zu tun ist; dann ist Ruhe, bis alle Schlüssel da sind', () => {
    const { s, satz } = verlauf('mensch');
    expect(satz(1)).toBe('sucht'); expect(lage(s).hinweis!.n).toBe(s.schluessel.noetig);
    expect(satz(KURZ.istWeg + KURZ.ziel)).toBeUndefined();
    expect(satz(20, (x) => { x.schluessel.da = 1; })).toBeUndefined();
    expect(satz(30, alleSchluessel)).toBe('alleSchluessel');
    expect(satz(30 + KURZ.ziel)).toBeUndefined();
  });
  it('wer gleich einen Schlüssel findet, muss nicht weiter lesen, dass er suchen soll', () => {
    expect(verlauf('mensch').satz(3, (s) => { s.schluessel.da = 1; })).toBeUndefined();
  });
  it('das Alien ist weg: nur kurz, und am Anfang der Runde danach, was zu tun ist', () => {
    const anfang = verlauf('mensch');
    expect(anfang.satz(0.5, (s) => pflicht(s, 'weg'))).toBe('istWeg');
    expect(anfang.satz(0.5 + KURZ.istWeg)).toBe('sucht');
    const { satz } = verlauf('mensch');
    expect(satz(10, (s) => pflicht(s, 'weg'))).toBe('istWeg');
    expect(satz(10 + KURZ.istWeg)).toBeUndefined();
  });
  it('eine neue Runde fängt wieder von vorn an', () => {
    const { satz } = verlauf('mensch');
    satz(50, alleSchluessel); satz(80);
    expect(satz(1, (s) => { s.schluessel.da = 0; })).toBe('sucht');
    expect(satz(40, alleSchluessel)).toBe('alleSchluessel');
  });
  it('vor einem Ausgang zählt er die Schlüssel, die noch fehlen', () => {
    const s = bildsicht('schluesselFehlen');
    s.zeit = 60;
    expect(lage(s).hinweis).toEqual({ text: 'fehlen', ton: 'ruhig', n: s.schluessel.noetig });
    s.schluessel.da = s.schluessel.noetig - 1; expect(lage(s).hinweis!.text).toBe('fehltEiner');
  });
  it('hebt es das eigene Versteck weg, geht das vor; hebt es drüben etwas, ist es egal', () => {
    const s = bildsicht('aufgedeckt');
    s.zeit = 60; pflicht(s, 'ruf');
    expect(lage(s).hinweis).toEqual({ text: 'aufgedeckt', ton: 'warnung' });
    s.alien.hand.x += 5; expect(lage(s).hinweis!.text).toBe('gleichWeg');
  });
  it('in der Hand geht vor allem anderen, dann kommt das Alien; beim Knacken selbst spricht nur die Karte', () => {
    const s = bildsicht('schloss');
    s.zeit = 100;
    expect(lage(s).hinweis).toBeNull();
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
    expect(lage(bildsicht('alienHaelt')).hinweis!.text).toBe('abstellen');
    expect(lage(bildsicht('alienWeg')).hinweis).toBeNull();
    expect(lage(bildsicht('alienZurueck')).hinweis!.text).toBe('zurueck');
  });
});

describe('Knöpfe', () => {
  it('gerundet: Eine Sicht ohne sichtbare Änderung ergibt dieselbe Lage', () => {
    const s = bildsicht('schloss'), vorher = JSON.stringify(lage(s));
    s.uhr.rest -= 0.05; s.kaesten[1]!.fortschritt += 0.0004; ich(s).x += 0.01;
    expect(JSON.stringify(lage(s))).toBe(vorher);
  });
  it('am Glas geht Befreien vor allem, was sonst dort liegt', () => {
    const s = bildsicht('befreien');
    expect(ich(s)).toMatchObject(AM_GLAS);
    expect(lage(s).mensch!.tat).toEqual({ art: 'befreien', stand: 0, laeuft: false });
  });
});

describe('Der Pfeil zum nächsten Ziel', () => {
  const zu = (s: Sicht, ...offen: number[]): void => { for (const k of s.kaesten) k.zustand = offen.includes(k.nr) ? 'zu' : 'leer'; };
  it('zeigt zum nächsten Kästchen, das noch zu ist, und verschwindet davor', () => {
    const s = frischeSicht('mensch'), k = KAESTEN[2]!;
    zu(s, 2, 6);
    stelle(s, { x: k.x - 6, y: 0, z: k.z }); expect(lage(s).mensch!.ziel).toEqual({ art: 'schluessel', grad: 90 });
    stelle(s, { x: k.x, y: 0, z: k.z + 6 }); expect(lage(s).mensch!.ziel!.grad).toBe(0);
    stelle(s, { x: k.x, y: 0, z: k.z + 1 }); expect(lage(s).mensch!.ziel).toBeNull();
  });
  it('sind alle Schlüssel da, zum nächsten Ausgang; ein offener geht vor', () => {
    const s = frischeSicht('mensch'), [, , klappe, , , gitter] = DURCHGAENGE;
    alleSchluessel(s);
    for (const d of s.durchgaenge) if (DURCHGAENGE[d.nr]!.hinaus) d.zustand = 'verriegelt';
    stelle(s, { x: klappe!.a.x, y: 0, z: klappe!.a.z + 5 }); expect(lage(s).mensch!.ziel).toEqual({ art: 'ausgang', grad: 0 });
    s.durchgaenge[gitter!.nr]!.zustand = 'offen'; expect(lage(s).mensch!.ziel!.grad).toBeGreaterThan(200);
  });
  it('aus dem Startraum zeigt er zur Tür oder zum Mauseloch, nicht durch die Wand', () => {
    const s = frischeSicht('mensch');
    stelle(s, { x: 5, y: 0, z: 25.8 });
    zu(s, 7); expect(lage(s).mensch!.ziel!.grad).toBe(90);
    zu(s, 0); stelle(s, { x: 3, y: 0, z: 25 }); expect(lage(s).mensch!.ziel!.grad).toBe(0);
  });
  it('im Glas, in der Hand und beim Alien steht keiner', () => {
    expect([bildsicht('imGlas'), bildsicht('hand'), bildsicht('alien')].map((s) => lage(s).mensch?.ziel ?? null)).toEqual([null, null, null]);
  });
});

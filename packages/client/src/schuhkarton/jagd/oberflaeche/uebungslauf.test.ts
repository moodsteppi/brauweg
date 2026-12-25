import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AlienUebung, BETT, HAUSWAND, KESSELTIPPS, LOCHWAND, MenschUebung, TISCHGLAS, UEBUNGSZEIT, type Eingabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false }, HALB = (MENSCH.leise / MENSCH.tempo) * 0.9;

/** Ein Anfänger mit einem Daumen: reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden. */
function spieleMensch(denkt: number, schleicht = HALB): { u: MenschUebung; rufe: Set<string> } {
  const u = new MenschUebung(), rufe = new Set<string>();
  let seit = 0, n = -1;
  while (!u.ausgang) {
    if (u.n !== n) { n = u.n; seit = 0; }
    seit += DT;
    let e = STILL;
    if (seit > denkt) switch (u.aufgabe) {
      case 'laufen': e = { ...STILL, x: 1 }; break;
      case 'springen': e = { ...STILL, x: 1, springen: u.figur.x > 6.4 && Math.floor(seit * 4) % 2 === 0 }; break;
      case 'schleichen': e = { ...STILL, x: schleicht }; break;
      default: if (u.tat().art === 'nichts') e = { ...STILL, x: 1 }; else if (!u.drueckt) u.tun();
    }
    u.schritt(DT, e);
    if (u.ruf) rufe.add(u.ruf.text);
  }
  return { u, rufe };
}

describe('Übung Mensch', () => {
  it('ist mit den echten Bewegungsregeln zu schaffen, auch wenn man bei jeder Aufgabe drei Sekunden liest', () => {
    const { u, rufe } = spieleMensch(3);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(45);
    expect(u.figur.x).toBeGreaterThan(HAUSWAND);
    expect([...rufe]).toEqual(['istWeg']);
  });
  it('wer beim Schleichen rennt, hört, dass es zu laut ist, und kommt so nicht weiter', () => {
    const { u, rufe } = spieleMensch(0.5, 1);
    expect([u.ausgang, u.aufgabe, rufe.has('zuLaut')]).toEqual(['zeitUm', 'schleichen', true]);
  });
  it('wer beim Aufdrücken losläuft, hört auf; was geschafft ist, bleibt', () => {
    const u = new MenschUebung();
    Object.assign(u, { n: 4 }); u.figur.x = HAUSWAND - 0.6;
    u.tun();
    for (let i = 0; i < 20; i++) u.schritt(DT, STILL);
    const weit = u.klappe;
    expect(weit).toBeGreaterThan(0.2);
    for (let i = 0; i < 10; i++) u.schritt(DT, { ...STILL, x: -1 });
    expect([u.drueckt, u.klappe]).toEqual([false, weit]);
  });
  it('hört nach 60 Sekunden auf, egal wo man steht', () => {
    const u = new MenschUebung();
    for (let i = 0; i < 70 / DT; i++) u.schritt(DT, STILL);
    expect(u.ausgang).toBe('zeitUm');
    expect(u.zeit).toBeCloseTo(UEBUNGSZEIT, 0);
  });
  it('wer blind herumrennt, springt und drückt, fällt nirgends hinunter und läuft durch keine Wand', () => {
    const u = new MenschUebung();
    let zufall = 7, drueben = false;
    for (let i = 0; i < 59 / DT && !u.ausgang; i++) {
      zufall = (zufall * 1103515245 + 12345) % 2 ** 31;
      if (zufall % 5 === 0) u.tun();
      drueben ||= u.gang !== null;
      u.schritt(DT, { x: (zufall % 3) - 0.6, z: ((zufall >> 4) % 3) - 1, springen: zufall % 7 === 0 });
      expect(u.figur.y).toBeGreaterThan(-0.01);
      if (!drueben) expect(u.figur.x).toBeLessThan(LOCHWAND);
    }
  });
});

describe('Übung Alien', () => {
  const halte = (u: AlienUebung, x: number, y: number, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: { x, y }, greift: true }); };
  const lass = (u: AlienUebung, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: null, greift: false }); };

  it('geht von Greifen bis Kessel durch', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.8);
    expect(u.aufgabe).toBe('glas');
    halte(u, TISCHGLAS.x, 3, 0.3); lass(u, 1);
    expect(u.opfer.lage).toBe('glas');
    halte(u, 1, 3, 0.1);
    expect(u.klopfe()).toBe(false);
    halte(u, BETT.x, 2, 0.1);
    expect(u.klopfe()).toBe(true);
    expect(u.amKessel).toBe(false);
    lass(u, 3);
    expect(u.amKessel).toBe(true);
    for (let i = 0; i < KESSELTIPPS; i++) u.tippeKessel();
    expect(u.ausgang).toBe('geschafft');
  });
  it('neben dem Glas losgelassen: noch einmal greifen, nicht festhängen', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.8); halte(u, 5, 3, 0.2); lass(u, 1);
    expect(u.aufgabe).toBe('greifen');
    expect(u.opfer.lage).toBe('laeuft');
  });
  it('hört nach 60 Sekunden auf', () => {
    const u = new AlienUebung();
    lass(u, 61);
    expect(u.ausgang).toBe('zeitUm');
  });
});

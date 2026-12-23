import { grundflaeche, ueberlappen } from '@brauweg/schuhkarton-kern/haus';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Aktion, GeschenkArt, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/werte';
import { describe, expect, it } from 'vitest';

import { Lernlauf, LERNZEIT } from './lernlauf';

/** Läuft auf ein Möbel zu, bis der Knopf dort etwas tut. */
function geheZu(l: Lernlauf, art: string, folge = { n: 0 }): void {
  for (let i = 0; i < 12 * TAKT && !l.stand.bereit; i++) {
    const ich = l.s.menschen[0]!, m = l.s.moebel.find((k) => k.art === art)!, d = Math.hypot(m.x - ich.x, m.z - ich.z) || 1;
    l.handeln({ art: 'laufen', x: (m.x - ich.x) / d, z: (m.z - ich.z) / d, folge: ++folge.n });
    l.schritt();
  }
}
const warte = (l: Lernlauf, bis: () => boolean): void => { for (let i = 0; i < 20 * TAKT && !bis(); i++) l.schritt(); };
function ziehen(l: Lernlauf): void {
  geheZu(l, 'tisch');
  l.handeln({ art: 'halten', an: true });
  for (let i = 0; i < 6 * TAKT && l.stand.geschafft === 0; i++) { l.handeln({ art: 'laufen', x: i < 60 ? 1 : -1, z: 0, folge: 1e6 + i }); l.schritt(); }
  l.handeln({ art: 'halten', an: false });
}
function bisAlien(l: Lernlauf): void {
  ziehen(l);
  warte(l, () => l.stand.uebung === 'verstecken');
  const m = l.s.moebel.find((k) => k.art === 'schrank')!;
  Object.assign(l.s.menschen[0]!, { x: m.x, z: m.z + 0.9 });
  l.handeln({ art: 'benutzen' });
  warte(l, () => l.stand.uebung === 'schenken');
}

describe('Lernlauf', () => {
  it('führt durch Ziehen, Verstecken und Schenken, weit unter einer Minute', () => {
    const l = new Lernlauf();
    ziehen(l);
    expect(l.stand).toMatchObject({ geschafft: 1, lob: true });
    warte(l, () => l.stand.uebung === 'verstecken');
    geheZu(l, 'schrank', { n: 2e6 });
    l.handeln({ art: 'benutzen' });
    expect(l.stand.versteckt).toBe(true);
    warte(l, () => l.stand.uebung === 'schenken');
    expect(l.s.ich.rolle).toBe('alien');
    expect(l.s.alien.hand).toMatchObject({ x: 3, z: 4 });
    l.handeln({ art: 'regal', auf: true });
    l.handeln({ art: 'schenken', wunsch: 'weich', ding: 'decke' });
    l.handeln({ art: 'hand', x: 3, y: 2.4, z: 3, greift: false });
    warte(l, () => Math.hypot(l.s.alien.hand.x - 3, l.s.alien.hand.z - 3) < 0.1);
    l.ablegen();
    expect(l.stand).toMatchObject({ geschafft: 3, haeltGeschenk: false });
    expect(l.s.herzen).toBe(1);
    warte(l, () => l.stand.uebung === 'fertig');
    expect(l.s.zeit).toBeLessThan(45);
  });

  it('ist auch ohne jedes Zutun nach 60 Sekunden zu Ende', () => {
    const l = new Lernlauf();
    for (let i = 0; i < LERNZEIT * TAKT; i++) l.schritt();
    expect(l.stand).toMatchObject({ uebung: 'fertig', geschafft: 0, rest: 0 });
  });

  it('lässt das Geschenk nur über dem Haus fallen, und nie in ein Möbel hinein', () => {
    for (const ding of ['sofa', 'decke', 'teppich'] satisfies GeschenkArt[]) {
      const l = new Lernlauf();
      bisAlien(l);
      l.handeln({ art: 'regal', auf: true });
      l.handeln({ art: 'schenken', wunsch: 'weich', ding });
      l.s.alien.hand = { x: 12, y: 2.4, z: 3 };
      l.ablegen();
      expect(l.stand.haeltGeschenk).toBe(true);
      const tisch = l.s.moebel.find((m) => m.art === 'tisch')!;
      l.s.alien.hand = { x: tisch.x, y: 2.4, z: tisch.z };
      l.ablegen();
      const neu = l.s.moebel.at(-1)!;
      expect(neu.art).toBe(ding);
      if (ding === 'sofa') for (const m of l.s.moebel.slice(0, -1)) expect(ueberlappen(grundflaeche(neu), grundflaeche(m))).toBe(false);
    }
  });

  it('nimmt Unpassendes hin, ohne aus dem Tritt zu kommen', () => {
    const l = new Lernlauf(), egal: Aktion[] = [{ art: 'zappeln' }, { art: 'zeichen', zeichen: 'ja' }, { art: 'halten', an: false }, { art: 'benutzen' }, { art: 'regal', auf: true }];
    for (const a of egal) l.handeln(a);
    l.ablegen();
    l.schritt();
    expect(l.stand).toMatchObject({ uebung: 'ziehen', geschafft: 0 });
  });

  it('liefert Sichten mit genau den Feldern einer echten Runde', () => {
    const echt = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    echt.schritt();
    const felder = (o: object): string[] => Object.keys(o).sort();
    const gleich = (a: Sicht, b: Sicht): void => {
      expect(felder(a)).toEqual(felder(b));
      for (const f of ['uhr', 'ich', 'wuensche', 'wege', 'laerm', 'alien'] as const) expect(felder(a[f])).toEqual(felder(b[f]));
      expect(felder(a.menschen[0]!)).toEqual(felder(b.menschen[0]!));
    };
    const l = new Lernlauf();
    gleich(l.s, echt.sichtFuer(1));
    bisAlien(l);
    gleich(l.s, echt.sichtFuer(0));
  });
});

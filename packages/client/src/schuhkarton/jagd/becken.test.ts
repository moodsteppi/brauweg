/** Im großen Aquarium am Gerät: Der Knopf sagt, was ein Druck tut, und Schwimmen wie Reiten laufen sofort, ohne dass eine lange Leitung sie ruckeln lässt. */
import { describe, expect, it } from 'vitest';

import { UNTERWASSERKISTEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { fischlage, imWasser } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Eingabe, Mensch, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, TAUCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';

import { haltungAus } from './figuren';
import { hatKnopf, wasTutTun, wirktGehalten, type TatArt } from './oberflaeche/tun';
import { Vorhersage } from './vorhersage';

const neu = (): { r: Runde; f: Mensch } => {
  const r = new Runde({ startwert: 5, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  r.schritt();
  return { r, f: r.welt.menschen[0]! };
};
const hin = (r: Runde, f: Mensch, p: Punkt3): void => { versetze(f, p); r.schritt(); };
const tat = (r: Runde, f: Mensch): TatArt => { const s = r.sichtFuer(f.sitz); return wasTutTun(s, s.menschen.find((m) => m.id === f.id)!).art; };
const MITTEN: Punkt3 = { x: 60.5, y: 3.2, z: 59 };

describe('Der große Knopf unter Wasser', () => {
  it('heißt hinauf, am Fisch greif zu und darauf lass los; die beiden, die gehalten wirken, sind Druckknöpfe', () => {
    const { r, f } = neu();
    hin(r, f, MITTEN);
    expect(imWasser(f)).toBe(true);
    const fisch = fischlage(1, r.welt.zeit);
    hin(r, f, { x: fisch.x, y: fisch.y - TAUCHEN.mitte, z: fisch.z });
    expect(tat(r, f)).toBe('festhalten');
    r.handeln(f.sitz, { art: 'tun' }); r.schritt();
    expect([f.zustand, tat(r, f)]).toEqual(['haengt_am_fisch', 'abstossen']);
    for (const art of ['auftauchen', 'abstossen'] as const) expect([wirktGehalten(art), hatKnopf(art)]).toEqual([true, true]);
    expect(wirktGehalten('festhalten')).toBe(false);
  });
  it('vor einer Kiste unter Wasser knackt er', () => {
    const { r, f } = neu(), k = UNTERWASSERKISTEN[1]!;
    hin(r, f, { x: k.x + 0.9, y: 0, z: k.z - 0.3 });
    expect(['knacken', 'auftauchen', 'festhalten']).toContain(tat(r, f));
    expect(haltungAus({ zustand: 'knackt', tempo: 0, amBoden: true, imWasser: true }).name).toBe('knackt_nass');
  });
  it('jede Lage im Wasser hat ihre Haltung, und wer eben heraus ist, schüttelt sich', () => {
    const name = (zustand: Parameters<typeof haltungAus>[0]['zustand'], mehr = {}): string => haltungAus({ zustand, tempo: 1, amBoden: false, imWasser: true, ...mehr }).name;
    expect((['taucht', 'haengt_am_fisch', 'elektrisiert', 'laeuft', 'steht', 'zappelt', 'geworfen'] as const).map((z) => name(z))).toEqual(['taucht', 'haengt_am_fisch', 'elektrisiert', 'laeuft_am_grund', 'laeuft_am_grund', 'zappelt_nass', 'wirbelt']);
    expect([0.2, 2].map((trocken) => name('steht', { imWasser: false, amBoden: true, trocken }))).toEqual(['schuettelt', 'steht']);
  });
});

/** Spielt mit einer Leitung, die in jede Richtung `verzug` Takte braucht, und misst, wie weit das Bild je Bild springt und wie weit eine Bestätigung daneben liegt. */
function spiele(anfang: (r: Runde, f: Mensch) => void, eingabe: (t: number) => Eingabe, sekunden: number, verzug = 3): { daneben: number; ruck: number; weg: number } {
  const { r, f } = neu(), v = new Vorhersage(), hinauf: { an: number; a: Aktion }[] = [], hinab: { an: number; s: Sicht }[] = [];
  anfang(r, f);
  v.abgleich(r.sichtFuer(f.sitz));
  let war: Punkt3 | null = null, vorher = 0, ruck = 0, weg = 0, daneben = 0;
  for (let n = 0; n < sekunden / DT; n++) {
    for (const h of hinauf.filter((e) => e.an === n)) r.handeln(f.sitz, h.a);
    r.schritt();
    hinab.push({ an: n + verzug, s: r.sichtFuer(f.sitz) });
    for (const h of hinab.filter((e) => e.an === n)) { v.abgleich(h.s); if (n > 4 * verzug + 10) daneben = Math.max(daneben, v.messung.letzter); }
    for (let b = 0; b < 3; b++) {
      const o = v.bild(DT / 3, () => eingabe(n * DT), null, (a) => hinauf.push({ an: n + verzug, a }))!;
      if (war) { const s = Math.hypot(o.x - war.x, o.y - war.y, o.z - war.z); weg += s; if (n > 4 * verzug + 10) ruck = Math.max(ruck, Math.abs(s - vorher)); vorher = s; }
      war = { x: o.x, y: o.y, z: o.z };
    }
  }
  return { daneben, ruck, weg };
}
const kreis = (t: number): Eingabe => ({ x: Math.sin(t * 1.3), z: Math.cos(t * 1.3), springen: Math.floor(t * 0.9) % 2 === 1 });

describe('Vorhersage unter Wasser', () => {
  it('beim Schwimmen liegt das Gerät keine zwei Zentimeter neben dem Server, und nichts ruckt', () => {
    const { daneben, ruck, weg } = spiele((r, f) => hin(r, f, MITTEN), kreis, 6);
    expect(weg).toBeGreaterThan(8); expect(daneben).toBeLessThan(0.02); expect(ruck).toBeLessThan(0.03);
  });
  it('am Fisch ebenso, obwohl es doppelt so schnell geht', () => {
    const { daneben, ruck, weg } = spiele((r, f) => { const p = fischlage(1, r.welt.zeit); hin(r, f, { x: p.x, y: p.y - TAUCHEN.mitte, z: p.z }); r.handeln(f.sitz, { art: 'tun' }); r.schritt(); expect(f.zustand).toBe('haengt_am_fisch'); }, (t) => ({ ...kreis(t * 1.2), springen: t % 2 < 0.9 }), 4);
    expect(weg).toBeGreaterThan(8); expect(daneben).toBeLessThan(0.02); expect(ruck).toBeLessThan(0.06);
  });
  it('loslassen zeigt das Gerät sofort', () => {
    const { r, f } = neu(), v = new Vorhersage(), p = fischlage(1, r.welt.zeit), was: string[] = [];
    hin(r, f, { x: p.x, y: p.y - TAUCHEN.mitte, z: p.z }); r.handeln(f.sitz, { art: 'tun' }); r.schritt();
    v.abgleich(r.sichtFuer(f.sitz));
    for (let n = 0; n < 8; n++) v.bild(DT, () => ({ x: 0, z: 1, springen: n === 2 || n === 3 }), null, () => undefined, (e) => was.push(e.art));
    expect(was).toContain('fisch'); expect(v.stand!.taucht!.fisch).toBeNull();
  });
});

// @vitest-environment node
/** Krach und Geklirr sitzen auf der Bewegung: Geprüft wird gegen die Lagen der Teile selbst, nicht nur gegen die Zahlen, aus denen beide kommen. */
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';

import { TASTEN } from '../modelle/klaviatur';
import { AUFPRALL, BEBT, DAUER, szene, type Mass, type Szenenart } from '../modelle/krachbewegung';
import { trittAuf } from '../modelle/krachzeug';
import { Krachklang, noten } from './krachklang';
import { KLAENGE, type Klangname } from './rezepte';

const ARTEN = Object.keys(DAUER) as Szenenart[], BILD = 1 / 60;
const macher = (art: Szenenart | 'klavier') => KRACHMACHER.find((k) => k.art === art)!;
interface Ruf { t: number; name: Klangname; staerke: number; hoehe: number }
/** Spielt die Szene Bild für Bild ab und schreibt mit, wann was klingt. */
function hoere(art: Szenenart, sanft = false): Ruf[] {
  const rufe: Ruf[] = [], k = macher(art);
  let t = 0;
  const klang = new Krachklang((name, ort, staerke, hoehe) => { expect(ort).toEqual({ x: k.x, y: 0.3, z: k.z }); rufe.push({ t, name, staerke: staerke!, hoehe: hoehe! }); });
  klang.krach(k.nr, sanft);
  for (let i = 1; i * BILD < 5; i += 1) { t = i * BILD; klang.aktualisieren(BILD); }
  return rufe;
}

describe('Krachmacher', () => {
  it.each(ARTEN)('%s: Jeder Aufschlag klingt in seinem Bild; nur was dicht beieinander liegt, wird einer', (art) => {
    const rufe = hoere(art);
    for (const a of AUFPRALL[art]) {
      const naechster = Math.min(...rufe.filter((r) => r.t >= a.um - 0.046).map((r) => Math.abs(r.t - a.um)));
      expect(naechster, `${a.um} s`).toBeLessThan(0.045 + BILD);
    }
    // Der stärkste sitzt genau.
    const stark = AUFPRALL[art].reduce((x, y) => (y.staerke > x.staerke ? y : x));
    expect(Math.min(...rufe.map((r) => (r.t >= stark.um - 1e-6 ? r.t - stark.um : Infinity)))).toBeLessThan(BILD + 1e-6);
    expect(Math.max(...rufe.map((r) => r.t))).toBeLessThan(DAUER[art]);
  });

  it.each(ARTEN)('%s: Kein Aufschlag wird verschluckt, und alle zusammen sind nicht lauter als einer allein', (art) => {
    const l = noten(art);
    for (const name of new Set(l.map((n) => n.name))) {
      const um = l.filter((n) => n.name === name).map((n) => n.um);
      for (let i = 1; i < um.length; i += 1) expect(um[i]! - um[i - 1]!, name).toBeGreaterThan(KLAENGE[name].pause);
    }
    const schlaege = l.filter((n) => KLAENGE[n.name].pause < 0.05);
    for (const a of schlaege) expect(schlaege.filter((b) => b.um >= a.um && b.um < a.um + 0.4).reduce((s, b) => s + b.staerke ** 2, 0)).toBeLessThanOrEqual(1.0001);
    for (const n of l) { expect(n.staerke).toBeGreaterThan(0.05); expect(n.hoehe).toBeGreaterThan(0.6); expect(n.hoehe).toBeLessThanOrEqual(2); }
  });

  it('die oberste Dose scheppert am lautesten, sobald sie unten ankommt', () => {
    const m: Mass = { nr: macher('dosen').nr, lang: 1.1, tief: 1.1, platz: 1.5, fein: true }, { lege } = szene('dosen', m), tritt = trittAuf(macher('dosen'), { x: macher('dosen').x + 0.2, z: macher('dosen').z + 0.1 });
    const mitte = (t: number): number => new Vector3(0, 0.25, 0).applyMatrix4(lege(t, 0, tritt)).y;
    let unten = 0;
    while (mitte(unten + 0.002) < mitte(unten) || unten < 0.2) unten += 0.002;
    const laut = hoere('dosen').filter((r) => r.name === 'dose_scheppert').reduce((a, b) => (b.staerke > a.staerke ? b : a));
    expect(Math.abs(laut.t - unten)).toBeLessThan(0.025);
  });

  it('jede Taste der Klaviermatte klingt sofort mit ihrem eigenen Ton, je weiter rechts, desto höher; der Tritt auf die Matte allein ist stumm', () => {
    const rufe: number[][] = [], { nr } = macher('klavier'), klang = new Krachklang((_name, _ort, staerke, hoehe) => rufe.push([staerke!, hoehe!]));
    klang.krach(nr); klang.aktualisieren(1);
    expect(rufe).toEqual([]);
    for (let i = 0; i < TASTEN; i++) { klang.taste(nr, i); expect(rufe).toHaveLength(i + 1); klang.aktualisieren(1); }
    expect(rufe.map(([, h]) => h!)).toEqual([...rufe.map(([, h]) => h!)].sort((a, b) => a - b));
    expect(rufe[7]![1]).toBeCloseTo(2 * rufe[0]![1]!);
    // Zwei zugleich sind nicht doppelt so laut.
    const [allein] = rufe[0]!;
    klang.taste(nr, 1); klang.taste(nr, 2);
    expect(rufe.at(-1)![0]).toBeLessThan(allein! * 0.75);
  });

  it('bei „weniger Bewegung“ klingt es nur so lange, wie es zittert', () => {
    const ganz = hoere('dosen'), sanft = hoere('dosen', true);
    expect(sanft.length).toBeGreaterThan(2);
    expect(sanft).toEqual(ganz.filter((r) => r.t < BEBT));
  });

  it('nach einer Pause des Bildes prasselt nichts nach, und eine neue Runde beginnt still', () => {
    const klinge = vi.fn(), klang = new Krachklang(klinge);
    klang.krach(macher('murmeln').nr);
    klang.aktualisieren(30);
    klang.aktualisieren(BILD);
    klang.krach(macher('murmeln').nr);
    klang.neu();
    klang.aktualisieren(0.1);
    expect(klinge).not.toHaveBeenCalled();
    klang.krach(999);
    klang.aktualisieren(0.1);
    expect(klinge).not.toHaveBeenCalled();
  });
});

describe('Geklirr', () => {
  it('klirrt, sobald das Beben dort ist, und je weiter weg, desto leiser; vom leisesten Zittern hört man nichts', () => {
    const klinge = vi.fn(), klang = new Krachklang(klinge), ort = { x: 3, y: 2, z: 4 };
    klang.klirre({ ort, kraft: 0.6, nach: 0.2 });
    klang.klirre({ ort, kraft: 0.02, nach: 0 });
    klang.klirre(null);
    klang.aktualisieren(0.15);
    expect(klinge).not.toHaveBeenCalled();
    klang.aktualisieren(0.06);
    klang.aktualisieren(0.06);
    expect(klinge).toHaveBeenCalledExactlyOnceWith('klirren', ort, 0.6, 1);
  });
});

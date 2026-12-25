/**
 * Hält der Knopf, was er verspricht? Die Beschriftung kommt aus der Sicht, gedrückt wird in einer echten Runde, und was dabei
 * geschah, steht danach in ihrer Welt.
 */
import { DURCHGAENGE, GLAESER, GLASMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { beginneGang } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { DurchgangArt, DurchgangZustand, Mensch, MenschSicht, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { betaeuben, versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { zufallAus } from '../../klang/schicht';
import { hatKnopf, wasTutTun, type TatArt } from './tun';

const neueRunde = (menschen: number, startwert: number, bot: boolean): Runde => new Runde({
  startwert, sitze: [{ rolle: 'alien', name: 'A', bot }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `M${i}`, bot }))],
});
const blick = (r: Runde, f: Mensch): { sicht: Sicht; ich: MenschSicht } => {
  const sicht = r.sichtFuer(f.sitz);
  return { sicht, ich: sicht.menschen.find((m) => m.id === f.id)! };
};
const sagt = (r: Runde, f: Mensch): TatArt => { const { sicht, ich } = blick(r, f); return wasTutTun(sicht, ich).art; };

/** Drückt einmal und liest ab, was dabei geschehen ist, in denselben Worten wie der Knopf. */
function druecke(r: Runde, f: Mensch): TatArt {
  const vorher = { gang: f.gang, zustand: f.zustand };
  r.handeln(f.sitz, { art: 'tun' });
  if (f.gang && f.gang !== vorher.gang) return DURCHGAENGE[f.gang.nr]!.art;
  if (f.zustand === vorher.zustand) return 'nichts';
  return f.zustand === 'befreit' ? 'befreien' : f.zustand === 'drueckt' ? 'druecken' : 'nichts';
}

const FREI: Punkt3 = { x: 6, y: 0, z: 12 }, AM_GLAS: Punkt3 = { x: GLAESER[0]!.x + GLASMASS.radius + 0.5, y: 0, z: GLAESER[0]!.z };

/** Eine Runde ohne Computergegner. Gedrückt wird vom ersten Menschen, die anderen stehen abseits. */
function szene() {
  const r = neueRunde(3, 5, false);
  r.schritt();
  const { welt } = r, [f, g, h] = welt.menschen as [Mensch, Mensch, Mensch];
  versetze(f, FREI); versetze(g, { x: 22, y: 0, z: 8 }); versetze(h, { x: 24, y: 0, z: 8 });
  return {
    r, welt, f, g, h,
    vor: (art: DurchgangArt, zustand: DurchgangZustand, ende: 'a' | 'b' = 'a'): void => {
      const d = DURCHGAENGE.find((x) => x.art === art)!;
      versetze(f, d[ende]); welt.durchgaenge[d.nr]!.zustand = zustand;
    },
    insGlas: (wer: Mensch): void => { Object.assign(wer, { imGlas: 0, zustand: 'im_glas' }); welt.glaeser[0]!.insassen.push(wer.id); },
  };
}
type Szene = ReturnType<typeof szene>;

describe('Ein Druck tut, was auf dem Knopf steht', () => {
  it.each<[TatArt, string, (s: Szene) => void]>([
    ['nichts', 'mitten im Zimmer', () => undefined],
    ['spalt', 'hinaus', (s) => s.vor('spalt', 'offen')],
    ['spalt', 'und wieder hinein', (s) => s.vor('spalt', 'offen', 'b')],
    ['loch', '', (s) => s.vor('loch', 'offen')],
    ['brett', '', (s) => s.vor('brett', 'offen')],
    ['nichts', 'zugenagelt', (s) => s.vor('loch', 'zu')],
    ['druecken', 'Katzenklappe', (s) => s.vor('klappe', 'klemmt')],
    ['druecken', 'Fenster von der Kommode aus', (s) => s.vor('fenster', 'klemmt')],
    ['klappe', '', (s) => s.vor('klappe', 'offen')],
    ['fenster', '', (s) => s.vor('fenster', 'offen')],
    ['luke', '', (s) => s.vor('luke', 'offen')],
    ['befreien', '', (s) => { versetze(s.f, AM_GLAS); s.insGlas(s.g); }],
    ['nichts', 'am leeren Glas', (s) => versetze(s.f, AM_GLAS)],
  ])('%s %s', (soll, _wo, baue) => {
    const s = szene();
    baue(s);
    expect(sagt(s.r, s.f)).toBe(soll);
    expect(druecke(s.r, s.f)).toBe(soll);
  });
  it('unterwegs, benommen und mitten im Sprung gibt es keinen Knopf', () => {
    const s = szene();
    s.vor('klappe', 'offen');
    betaeuben(s.f, 1); expect(hatKnopf(sagt(s.r, s.f))).toBe(false);
    s.vor('klappe', 'offen'); beginneGang(s.f, 3, false); expect(sagt(s.r, s.f)).toBe('unterwegs');
    s.vor('klappe', 'offen'); s.f.y = 0.9; s.f.amBoden = false; expect(sagt(s.r, s.f)).toBe('nichts');
  });
  it('ein zweiter Druck beim Aufdrücken schadet nicht: Es geht weiter', () => {
    const s = szene();
    s.vor('klappe', 'klemmt');
    druecke(s.r, s.f); s.r.schritt(); druecke(s.r, s.f);
    for (let i = 0; i < 40; i++) s.r.schritt();
    const { sicht, ich } = blick(s.r, s.f), tat = wasTutTun(sicht, ich);
    expect(tat).toMatchObject({ art: 'druecken', laeuft: true }); expect(tat.stand).toBeGreaterThan(0.03);
  });
});

describe('Mithelfen im Glas', () => {
  /** Tippt, solange der Knopf es anbietet. Jeder dieser Drücke muss zählen, der erste danach nicht mehr. */
  function tippeAlles({ r, f }: Szene): number {
    let n = 0;
    while (sagt(r, f) === 'helfen' && n < 100) { expect(r.handeln(f.sitz, { art: 'zappeln' })).toBe(true); n++; }
    expect(sagt(r, f)).toBe('warten');
    expect(r.handeln(f.sitz, { art: 'zappeln' })).toBe(false);
    return n;
  }
  it('erst wenn draußen jemand anhebt, und nur bis der Vorteil verbraucht ist', () => {
    const s = szene();
    s.insGlas(s.f); versetze(s.g, AM_GLAS);
    expect(tippeAlles(s)).toBe(0);
    s.r.handeln(s.g.sitz, { art: 'tun' }); s.r.schritt();
    expect(tippeAlles(s)).toBe(Math.ceil(GLASWERTE.tippenHoechstens / GLASWERTE.schritt - 1e-9));
  });
});

/** So weit kann die Sicht danebenliegen: Sie rundet die Figur auf Millimeter. */
const RUNDUNG = [0, -0.002, 0.002];

it('ganze Runden: Beschriftung und Wirkung stimmen immer überein', () => {
  const gesehen = new Map<string, number>();
  let gerundet = 0, versuche = 0;
  for (const [menschen, startwert] of [[1, 301], [2, 302], [3, 303], [3, 304], [2, 305], [3, 306]] as const) {
    const r = neueRunde(menschen, startwert, true), zufall = zufallAus(startwert);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      const f = r.welt.menschen[Math.floor(zufall() * menschen)]!;
      if (zufall() > 0.06 || f.ort === 'frei') continue;
      // Der Computergegner lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      const { sicht, ich } = blick(r, f), tat = wasTutTun(sicht, ich), getan = druecke(r, f), wo = `Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id}`;
      versuche++;
      gesehen.set(tat.art, (gesehen.get(tat.art) ?? 0) + 1);
      if (['zappeln', 'helfen', 'warten', 'benommen', 'unterwegs'].includes(tat.art)) {
        // Hier ist der Knopf zum Tippen da oder gar nicht: Drücken darf nichts bewirken, Tippen genau dann, wenn er es anbietet.
        expect(getan, wo).toBe('nichts');
        expect(r.handeln(f.sitz, { art: 'zappeln' }), `${wo}: ${tat.art}`).toBe(tat.art === 'zappeln' || tat.art === 'helfen');
      } else if (tat.laeuft) expect(['nichts', tat.art], wo).toContain(getan);
      else if (tat.art !== getan) {
        const daneben = RUNDUNG.some((x) => RUNDUNG.some((z) => wasTutTun(sicht, { ...ich, x: ich.x + x, z: ich.z + z }).art === getan));
        expect(daneben, `${wo}: Der Knopf sagt „${tat.art}“, geschehen ist „${getan}“`).toBe(true);
        gerundet++;
      }
      r.setzeBot(f.sitz, true);
    }
  }
  expect(gesehen.size, `nur ${[...gesehen.keys()].join(', ')} kamen vor`).toBeGreaterThanOrEqual(6);
  expect(gerundet, `${gerundet} von ${versuche} hingen an der Rundung`).toBeLessThanOrEqual(versuche / 100);
}, 60_000);

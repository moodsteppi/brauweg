/**
 * Hält der Knopf, was er verspricht? Die Beschriftung kommt aus der Sicht, gedrückt wird in einer echten Runde, und was dabei
 * geschah, steht danach in ihrer Welt.
 */
import { DURCHGAENGE, KAESTEN, KARTONWEGE, KASTENMASS, STREICHE, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { beginneGang } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, DurchgangArt, DurchgangZustand, Mensch, MenschSicht, Punkt3, Sicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { PANNE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { zufallAus } from '../../klang/schicht';
import { hatKnopf, wasFehlt, wasTutTun, type TatArt } from './tun';

const neueRunde = (menschen: number, startwert: number, bot: boolean): Runde => new Runde({
  startwert, sitze: [{ rolle: 'alien', name: 'A', bot }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `M${i}`, bot }))],
});
const blick = (r: Runde, f: Mensch): { sicht: Sicht; ich: MenschSicht } => {
  const sicht = r.sichtFuer(f.sitz);
  return { sicht, ich: sicht.menschen.find((m) => m.id === f.id)! };
};
const sagt = (r: Runde, f: Mensch): TatArt => { const { sicht, ich } = blick(r, f); return wasTutTun(sicht, ich).art; };

const STREICHTAT: Partial<Record<SpielArt, TatArt>> = { schalter: 'licht', teller: 'klirren', rohr: 'hahn' };
/** Drückt einmal und liest ab, was dabei geschehen ist, in denselben Worten wie der Knopf. */
function druecke(r: Runde, f: Mensch): TatArt {
  const vorher = { gang: f.gang, zustand: f.zustand, unten: untenDrin(f.y) }, pannen = r.welt.alien.pannen.length;
  r.handeln(f.sitz, { art: 'tun' });
  if (f.gang && f.gang !== vorher.gang) return vorher.unten ? 'hinauf' : DURCHGAENGE[f.gang.nr]!.art;
  if (r.welt.alien.pannen.length > pannen) return STREICHTAT[r.welt.alien.pannen.at(-1)!.spiel]!;
  if (f.zustand === vorher.zustand) return 'nichts';
  return f.zustand === 'knackt' ? 'knacken' : 'nichts';
}

const FREI: Punkt3 = { x: 24, y: 0, z: 20 };

/** Eine Runde ohne Computergegner. Gedrückt wird vom ersten Menschen, die anderen stehen abseits; aus dem Schuhkarton ist jeder schon heraus. */
function szene() {
  const r = neueRunde(3, 5, false);
  r.schritt();
  const { welt } = r, [f, g, h] = welt.menschen as [Mensch, Mensch, Mensch];
  versetze(f, FREI); versetze(g, { x: 26, y: 0, z: 20 }); versetze(h, { x: 27, y: 0, z: 20 });
  return {
    r, welt, f, g, h,
    vor: (art: DurchgangArt, zustand: DurchgangZustand, ende: 'a' | 'b' = 'a'): void => {
      const d = DURCHGAENGE.find((x) => x.art === art)!;
      versetze(f, d[ende]); Object.assign(welt.durchgaenge[d.nr]!, { zustand, entdeckt: true });
    },
    inDieTasche: (fuer: AusgangArt): void => { welt.werkzeuge = [{ art: WERKZEUG_FUER[fuer], x: 0, y: 0, z: 0, gesehen: true, da: true }]; },
    vorKasten: (zustand: 'leer' | 'zu' | 'offen'): void => {
      const k = KAESTEN[2]!;
      versetze(f, { x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.4 }); welt.kaesten[2]!.zustand = zustand;
    },
    alleSchluessel: (): void => { welt.schluessel.da = welt.schluessel.noetig; },
    /** Vor diesem Weg aus dem Schuhkarton, oben oder schon draußen; offen ist nur einer. */
    amKartonweg: (nr: number, offen: number, ende: 'a' | 'b' = 'a'): void => {
      for (const d of KARTONWEGE) welt.durchgaenge[d.nr]!.zustand = d.nr === offen ? 'offen' : 'zu';
      versetze(f, DURCHGAENGE[nr]![ende]);
    },
  };
}
type Szene = ReturnType<typeof szene>;

describe('Ein Druck tut, was auf dem Knopf steht', () => {
  it.each<[TatArt, string, (s: Szene) => void]>([
    ['nichts', 'mitten im Zimmer', () => undefined],
    ['knacken', 'Kästchen', (s) => s.vorKasten('zu')],
    ['nichts', 'leeres Kästchen', (s) => s.vorKasten('leer')],
    ['brett', 'hinein in den Geheimgang', (s) => s.vor('brett', 'offen')],
    ['hinauf', 'und von unten wieder heraus', (s) => s.vor('brett', 'offen', 'b')],
    ['nichts', 'zugenagelt', (s) => s.vor('brett', 'zu')],
    ...Object.keys(WERKZEUG_FUER).map((a): [TatArt, string, (s: Szene) => void] => ['knacken', `${a}, Schlüssel und Werkzeug da`, (s) => { s.alleSchluessel(); s.inDieTasche(a as AusgangArt); s.vor(a as AusgangArt, 'verriegelt'); }]),
    ['nichts', 'Haustür, es fehlen Schlüssel', (s) => { s.inDieTasche('klappe'); s.vor('klappe', 'verriegelt'); }],
    ['nichts', 'Haustür, es fehlt der Schraubenzieher', (s) => { s.alleSchluessel(); s.inDieTasche('fenster'); s.vor('klappe', 'verriegelt'); }],
    ['klappe', '', (s) => s.vor('klappe', 'offen')],
    ['fenster', '', (s) => s.vor('fenster', 'offen')],
    ['luke', '', (s) => s.vor('luke', 'offen')],
    ['gitter', '', (s) => s.vor('gitter', 'offen')],
    ['mauerloch', '', (s) => s.vor('mauerloch', 'offen')],
    ['oberlicht', '', (s) => s.vor('oberlicht', 'offen')],
    ['abfluss', '', (s) => s.vor('abfluss', 'offen')],
    ...KARTONWEGE.flatMap(({ nr, art }): [TatArt, string, (s: Szene) => void][] => [
      [art, `aus dem Schuhkarton, Weg ${nr}`, (s) => s.amKartonweg(nr, nr)],
      ['nichts', `Weg ${nr} ist zugeklebt`, (s) => s.amKartonweg(nr, KARTONWEGE.find((d) => d.nr !== nr)!.nr)],
      ['nichts', `Weg ${nr} führt nicht wieder hinein`, (s) => s.amKartonweg(nr, nr, 'b')],
    ]),
    ...(['licht', 'klirren', 'hahn'] as const).flatMap((tat, nr): [TatArt, string, (s: Szene) => void][] => {
      const am = (s: Szene): void => { versetze(s.f, { x: STREICHE[nr]!.x, y: 0, z: STREICHE[nr]!.z }); s.welt.alien.pflicht = null; s.welt.zeit = 2 * PANNE.ruhe; };
      return [
        [tat, 'ein Streich', am],
        ['nichts', `${tat}, aber das ist schon kaputt`, (s) => { am(s); s.welt.alien.pannen.push({ spiel: STREICHE[nr]!.spiel, seit: 0 }); }],
      ];
    }),
  ])('%s %s', (soll, _wo, baue) => {
    const s = szene();
    baue(s);
    expect(sagt(s.r, s.f)).toBe(soll);
    expect(druecke(s.r, s.f)).toBe(soll);
  });
  it('unterwegs und mitten im Sprung gibt es keinen Knopf', () => {
    const s = szene();
    s.vor('klappe', 'offen'); beginneGang(s.f, 2, false); expect(hatKnopf(sagt(s.r, s.f))).toBe(false);
    s.vor('klappe', 'offen'); s.f.y = 0.9; s.f.amBoden = false; expect(sagt(s.r, s.f)).toBe('nichts');
  });
  it('wer schon knackt, bricht mit einem zweiten Druck nichts ab', () => {
    const s = szene();
    s.vorKasten('zu');
    druecke(s.r, s.f); s.r.schritt(); druecke(s.r, s.f);
    for (let i = 0; i < 10; i++) s.r.schritt();
    const { sicht, ich } = blick(s.r, s.f);
    expect(wasTutTun(sicht, ich)).toEqual({ art: 'knacken', stand: 0, laeuft: true }); expect(sicht.ich.knack).not.toBeNull();
  });
  it('sagt vor einem Ausgang, was noch fehlt: erst das Werkzeug, dann die Schlüssel, und nur dort', () => {
    const s = szene(), fehlt = (): ReturnType<typeof wasFehlt> => { const { sicht, ich } = blick(s.r, s.f); return wasFehlt(sicht, ich); };
    expect(fehlt()).toBeNull();
    s.vor('klappe', 'verriegelt'); expect(fehlt()).toBe('schraubenzieher');
    s.inDieTasche('klappe'); expect(fehlt()).toBe('schluessel');
    s.alleSchluessel(); expect(fehlt()).toBeNull();
    s.vor('fenster', 'zu'); expect(fehlt()).toBeNull();
  });
});

/** So weit kann die Sicht danebenliegen: Sie rundet die Figur auf Millimeter. */
const RUNDUNG = [0, -0.002, 0.002];

it('ganze Runden: Beschriftung und Wirkung stimmen immer überein', () => {
  const gesehen = new Map<string, number>();
  let gerundet = 0, versuche = 0;
  for (const [menschen, startwert] of [[1, 301], [2, 302], [3, 303], [3, 304]] as const) {
    const r = neueRunde(menschen, startwert, true), zufall = zufallAus(startwert);
    for (r.schritt(); !r.vorbei; r.schritt()) {
      const f = r.welt.menschen[Math.floor(zufall() * menschen)]!;
      if (zufall() > 0.06 || f.ort !== 'haus') continue;
      // Der Computergegner lässt für diesen einen Druck los und spielt danach weiter.
      r.setzeBot(f.sitz, false);
      const { sicht, ich } = blick(r, f), tat = wasTutTun(sicht, ich), getan = druecke(r, f), wo = `Startwert ${startwert}, Takt ${r.welt.takt}, Mensch ${f.id}`;
      versuche++;
      gesehen.set(tat.art, (gesehen.get(tat.art) ?? 0) + 1);
      if (tat.art === 'zappeln' || tat.art === 'unterwegs') {
        // Hier ist der Knopf zum Tippen da oder gar nicht: Drücken darf nichts bewirken, Tippen genau dann, wenn er es anbietet.
        expect(getan, wo).toBe('nichts');
        expect(r.handeln(f.sitz, { art: 'zappeln' }), `${wo}: ${tat.art}`).toBe(tat.art === 'zappeln');
      } else if (tat.art === 'ziehen') {
        // An der Hecke reist der Druck mit der Eingabe zum Laufen; „tun“ schickt der Knopf dort nie.
        expect(getan, wo).toBe('nichts');
        expect(f.klettert, wo).not.toBeNull();
      } else if (tat.laeuft) expect(['nichts', tat.art], wo).toContain(getan);
      else if (tat.art !== getan) {
        const daneben = RUNDUNG.some((x) => RUNDUNG.some((z) => wasTutTun(sicht, { ...ich, x: ich.x + x, z: ich.z + z }).art === getan));
        expect(daneben, `${wo}: Der Knopf sagt „${tat.art}“, geschehen ist „${getan}“`).toBe(true);
        gerundet++;
      }
      r.setzeBot(f.sitz, true);
    }
  }
  expect(KARTONWEGE.some((d) => gesehen.has(d.art)), 'kein Weg aus dem Schuhkarton').toBe(true);
  expect(gesehen.size, `nur ${[...gesehen.keys()].join(', ')} kamen vor`).toBeGreaterThanOrEqual(6);
  expect(gerundet, `${gerundet} von ${versuche} hingen an der Rundung`).toBeLessThanOrEqual(versuche / 100);
}, 120_000);

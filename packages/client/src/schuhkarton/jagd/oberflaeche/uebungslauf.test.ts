// @vitest-environment node
/** Die Übung wird durchgespielt wie von jemandem, der sie zum ersten Mal sieht: Er weiß nur, was Wegpunkt, Knopf und Satz ihm sagen. */
import { DURCHGAENGE, LEITER, STATIONEN, imKarton } from '@brauweg/schuhkarton-kern/jagd/arena';
import { knackzug, neueKnackhand } from '@brauweg/schuhkarton-kern/jagd/bots/knacker';
import { MENSCHEN } from '@brauweg/schuhkarton-kern/jagd/bots/werte';
import { einstiegRichtung } from '@brauweg/schuhkarton-kern/jagd/einstieg';
import { zappellaengen } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Aktion, Punkt, Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TAKT, TRAGEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { setzeSprachwahl, t } from '../../../i18n';
import { merke, STILLE, type Seit } from './hinweis';
import { KARTONORT, lageAus } from './lage';
import { hatKnopf } from './tun';
import { ALIEN_AUFGABEN, MENSCH_AUFGABEN, Uebungsrunde, type Uebungssatz } from './uebungslauf';

const wuerfel = (n: number) => (): number => (n = (n * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const stelle = (spiel: Pannenart): Punkt => ({ x: STATIONEN[spiel].x, z: STATIONEN[spiel].z });
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

interface Verlauf { u: Uebungsrunde; sekunden: number; aufgaben: string[]; saetze: Set<Uebungssatz>; dauer: Record<string, number> }
/** Spielt, bis die Übung vorbei ist, höchstens so viele Sekunden. */
function spiele(u: Uebungsrunde, hoechstens: number, spieler: (sicht: ReturnType<Uebungsrunde['sicht']>, seit: Seit, zeit: number) => Aktion[]): Verlauf {
  const aufgaben: string[] = [], saetze = new Set<Uebungssatz>(), dauer: Record<string, number> = {};
  let seit: Seit | null = null, takte = 0;
  for (; !u.stand.fertig && takte < hoechstens * TAKT; takte++) {
    const s = u.sicht();
    seit = merke(seit, s);
    if (aufgaben.at(-1) !== u.stand.aufgabe) aufgaben.push(u.stand.aufgabe);
    saetze.add(u.stand.satz);
    dauer[u.stand.aufgabe] = (dauer[u.stand.aufgabe] ?? 0) + 1 / TAKT;
    for (const a of spieler(s, seit, takte / TAKT)) u.tu(a);
    u.schritt();
  }
  return { u, sekunden: takte / TAKT, aufgaben, saetze, dauer };
}

/** Läuft dem Wegpunkt nach, springt, wenn er hängt oder hinaufmuss, und drückt den Knopf, sobald er etwas anbietet. */
function mensch(u: Uebungsrunde, zappelt = true): Verlauf {
  const hand = neueKnackhand(), zufall = wuerfel(3);
  let folge = 0, druck = 0, haengt = 0, zuletzt: Punkt = { x: 0, z: 0 }, seite = 1;
  return spiele(u, 400, (s, seit, zeit) => {
    const l = lageAus(s, seit, { gier: 0, uebersicht: false }, STILLE, u.stand.ziel).mensch!, ich = s.menschen[0]!, knack = s.ich.knack;
    if (knack) { const zug = knackzug(hand, knack, s.zeit, MENSCHEN.mittel, zufall); return zug ? [{ art: 'knack', nr: knack.nr + 1, zug }] : []; }
    const lauf = (x: number, z: number, springen = false): Aktion => ({ art: 'laufen', x, z, springen, folge: ++folge });
    if (ich.zustand === 'zappelt') return zappelt && zufall() < 0.1 ? [{ art: 'zappeln', um: s.zeit }] : [];
    if (u.stand.aufgabe === 'stillhalten' || (u.stand.aufgabe === 'verstecken' && l.versteckt)) return [lauf(0, 0)];
    const aus: Aktion[] = [];
    if (hatKnopf(l.tat.art) && !l.tat.laeuft && zeit > druck) { druck = zeit + 0.8; aus.push({ art: 'tun' }); }
    // Im Schuhkarton nimmt er EASY, wie es der Satz sagt: Er läuft zur Leiter und einfach weiter dagegen.
    const leiter = imKarton(ich) && weit(ich, LEITER.a) < 0.6 ? einstiegRichtung(ich, LEITER.nr) : null;
    if (leiter) return [...aus, lauf(leiter.x, leiter.z)];
    const hin = imKarton(ich) ? LEITER.a : l.ziel?.weg[0];
    if (!hin) return [...aus, lauf(0, 0)];
    if (weit(ich, zuletzt) > 0.05) haengt = 0; else haengt++;
    zuletzt = { x: ich.x, z: ich.z };
    if (haengt === 30) seite = -seite;
    const d = weit(ich, hin) || 1, x = (hin.x - ich.x) / d, z = (hin.z - ich.z) / d, quer = haengt > 10 ? seite : 0;
    return [...aus, lauf((x - z * quer) / Math.hypot(1, quer), (z + x * quer) / Math.hypot(1, quer), haengt > 6 && haengt % 8 < 4)];
  });
}

/** Zieht die Hand auf das, wovon der Satz spricht, und drückt den Knopf, den er nennt. */
function alien(u: Uebungsrunde): Verlauf {
  let druck = 0;
  return spiele(u, 200, (s, _seit, zeit) => {
    const a = s.alien, m = s.menschen[0], jede = (n: number): boolean => zeit > druck && ((druck = zeit + n), true);
    switch (u.stand.aufgabe) {
      case 'horchen': return jede(1) ? [{ art: 'horchen' }] : [];
      case 'greifen': case 'benommen': { const hin = m && !imKarton(m) ? m : u.stand.ziel?.ort; return !hin ? [] : weit(a.hand, hin) > 1 ? [{ art: 'hand', x: hin.x, z: hin.z }] : jede(1) ? [{ art: 'greifen', x: hin.x, z: hin.z }] : []; }
      case 'karton': return [{ art: 'hand', x: KARTONORT.x, z: KARTONORT.z }];
      case 'schlagen': { const { x, z } = u.stand.ziel!.ort; return weit(a.hand, { x, z }) > 0.5 ? [{ art: 'hand', x, z }] : jede(1) ? [{ art: 'schlag' }] : []; }
      case 'werfen': return jede(1) ? [{ art: 'werfen' }] : [];
      default: return [];
    }
  });
}

/** So viele Sekunden lang tut niemand etwas; `dabei` läuft vor jedem Takt. */
function warte(u: Uebungsrunde, sekunden: number, dabei: () => void = () => undefined): void { for (let i = 0; i < sekunden * TAKT; i++) { dabei(); u.schritt(); } }
/** Springt zu dieser Aufgabe, als hätte man die davor geschafft. */
function bei(rolle: 'mensch' | 'alien', aufgabe: string): Uebungsrunde {
  return new Uebungsrunde(rolle, undefined, (rolle === 'mensch' ? MENSCH_AUFGABEN : ALIEN_AUFGABEN).findIndex((a) => a === aufgabe));
}

describe('Übung im echten Haus: Mensch', () => {
  it('wer nur Wegpunkt und Knopf folgt, kommt der Reihe nach durch alle Aufgaben bis hinaus', () => {
    const v = mensch(new Uebungsrunde('mensch', 5));
    expect(v.aufgaben).toEqual([...MENSCH_AUFGABEN]);
    expect(v.u.stand.fertig).toBe(true);
    expect(v.sekunden).toBeLessThan(120);
    // Man hat gesehen, wie die Hand kommt, und steckte wirklich darin.
    expect([...v.saetze]).toEqual(expect.arrayContaining(['ziehen', 'handKommt', 'zappeln', 'weglaufen']));
    expect(v.u.sicht().menschen[0]?.id).toBe(0);
    expect(v.u.runde.sitze[1]!.skin).toBe(5);
  }, 60_000);
  it('wer in der Hand nichts tut, kommt trotzdem weiter', () => {
    const v = mensch(new Uebungsrunde('mensch'), false);
    expect(v.u.stand.fertig).toBe(true);
  }, 60_000);
  it('wer gar nichts tut, bleibt bei der ersten Aufgabe, und um ihn herum geschieht nichts', () => {
    const u = new Uebungsrunde('mensch');
    warte(u, 200);
    const s = u.sicht();
    expect([u.stand.aufgabe, s.uhr.phase, s.alien.pannen.length, s.alien.pflicht]).toEqual(['hinaus', 'spiel', 0, null]);
  }, 60_000);
  it('wer sich beim Horchen rührt, wird gehört, liest es und bekommt die nächste Welle', () => {
    const u = bei('mensch', 'stillhalten'), m = u.runde.welt.menschen[0]!;
    Object.assign(m, { x: 24, y: 0, z: 40, amBoden: true });
    let folge = 0, gehoert = false;
    warte(u, 25, () => { gehoert ||= u.stand.satz === 'gehoert'; if (!gehoert) u.tu({ art: 'laufen', x: Math.cos(folge / 9), z: Math.sin(folge / 9), springen: false, folge: ++folge }); });
    expect(gehoert).toBe(true);
    expect(u.stand.aufgabe).toBe('streich');
  });
  // Am 30.12.2026 trug ihn die Hand quer über den Schuhkarton und ließ ihn hineinfallen; dann hieß es drinnen „Ab in den Schuh!“.
  it.each(DURCHGAENGE.filter((d) => imKarton(d.a) && !imKarton(d.b) && d.art !== 'bodenloch').map((d) => [d.art, `${d.b.x.toFixed(1)} ${d.b.z.toFixed(1)}`, d.b] as const))('wer über %s hinauskommt, wird gepackt, zappelt sich los und steht danach neben dem Schuhkarton (%s)', (_art, _wo, ort) => {
    for (const lauf of [0, 1, 2]) for (const zappelt of [true, false]) {
      const u = new Uebungsrunde('mensch'), { menschen: [m], alien: a } = u.runde.welt, zufall = wuerfel(5);
      Object.assign(m!, { x: ort.x, y: 0, z: ort.z, amBoden: true });
      let folge = 0, gepackt = false, zurueck = false;
      for (let i = 0; i < 60 * TAKT && MENSCH_AUFGABEN.indexOf(u.stand.aufgabe as never) < 2; i++) {
        // Er steht da, läuft weg oder läuft im Kreis.
        if (!a.traegt) u.tu({ art: 'laufen', x: lauf === 1 ? 1 : lauf ? Math.cos(i / 20) : 0, z: lauf === 2 ? Math.sin(i / 20) : 0, springen: false, folge: ++folge });
        else { gepackt = true; if (zappelt && zufall() < 0.1) u.tu({ art: 'zappeln', um: u.runde.welt.zeit }); }
        u.schritt();
        zurueck ||= gepackt && u.stand.aufgabe === 'hinaus';
      }
      expect([gepackt, zurueck, u.stand.aufgabe, imKarton(m!)], `Lauf ${lauf}, zappelt ${zappelt}`).toEqual([true, false, 'verstecken', false]);
    }
  });
  it('in der Übung kommen die ersten Takte in der Hand ruhig, danach ist es wie im Spiel', () => {
    const spaeter: number[] = [];
    for (const lauf of [0, 1, 2, 3, 4, 5, 6, 7]) {
      const u = new Uebungsrunde('mensch', 1), { menschen: [m], alien: a } = u.runde.welt;
      Object.assign(m!, { x: 17.8 + lauf * 0.2, y: 0, z: 35.4, amBoden: true });
      for (let i = 0; i < 20 * TAKT && !a.traegt; i++) u.schritt();
      const griff = { ...a.traegt! };
      // Bevor in einem Takt überhaupt ein Druck zählen kann, steht fest, wie lang er wird.
      u.schritt(); u.schritt();
      expect(Math.abs(a.traegt!.seit - griff.seit)).toBeLessThan(0.1);
      const naechster = zappellaengen(a.traegt!), laengen = Array.from({ length: 9 }, naechster);
      expect(Math.min(...laengen.slice(0, 3))).toBeGreaterThanOrEqual(0.75);
      spaeter.push(...laengen.slice(3));
    }
    expect(Math.min(...spaeter)).toBeLessThan(TRAGEN.takt.schnell.bis);
  });
  it('wo der andere seine Runden dreht, ist rundherum freier Boden: kein Möbel, kein Loch', () => {
    const u = new Uebungsrunde('alien'), m = u.runde.welt.menschen[0]!, orte: Punkt[] = [];
    for (let i = 0; i < 12 * TAKT; i++) { u.schritt(); expect([m.y, m.zustand === 'klettert'], `nach ${(i / TAKT).toFixed(1)} s`).toEqual([0, false]); orte.push({ x: m.x, z: m.z }); }
    for (const d of DURCHGAENGE) for (const l of [d.a, d.b]) if (l.y === 0) for (const p of orte) expect(weit(p, l), `Loch ${d.nr}`).toBeGreaterThan(1.5);
  });
  it('gefangen zu werden kostet hier nie die Runde', () => {
    const u = new Uebungsrunde('mensch'), m = u.runde.welt.menschen[0]!;
    m.faenge = 2; u.schritt();
    expect(m.faenge).toBe(0);
  });
});

describe('Übung im echten Haus: Alien', () => {
  it('wer dem Satz folgt, kommt bis zur Panne, und ist sie behoben, ist die Übung vorbei', () => {
    const v = alien(new Uebungsrunde('alien'));
    expect(v.aufgaben).toEqual([...ALIEN_AUFGABEN]);
    expect(v.sekunden - v.dauer.panne!).toBeLessThan(40);
    const { u } = v, w = u.runde.welt, a = w.alien;
    u.tu({ art: 'hand', ...stelle('teller') }); warte(u, 6);
    u.tu({ art: 'reparieren', spiel: 'teller' }); warte(u, 1);
    expect(a.pflicht?.spiel).toBe('teller');
    // Mittendrin aufgehört: Es liegt noch da, und die Aufgabe steht noch.
    warte(u, 4); u.tu({ art: 'aufhoeren' }); warte(u, 4);
    expect([w.pannen.length, u.stand.aufgabe, u.stand.fertig]).toEqual([1, 'panne', false]);
    w.pannen = []; u.schritt();
    expect(u.stand.fertig).toBe(true);
  }, 60_000);
  it('lässt es ihn vor dem Schuhkarton fallen, heißt es wieder „Greifen“', () => {
    const u = bei('alien', 'greifen'), { alien: a } = u.runde.welt;
    for (let i = 0; i < 20 * TAKT && u.stand.aufgabe === 'greifen'; i++) { const m = u.runde.welt.menschen[0]!; if (i % 20 === 0) u.tu({ art: 'greifen', x: m.x, z: m.z }); u.schritt(); }
    expect(u.stand.aufgabe).toBe('karton');
    u.tu({ art: 'greifen', x: a.hand.x, z: a.hand.z });
    warte(u, 3);
    expect(u.stand.aufgabe).toBe('greifen');
  });
  it('trägt es ihn lange herum, entwischt er hier nicht', () => {
    const u = bei('alien', 'greifen');
    for (let i = 0; i < 20 * TAKT && u.stand.aufgabe === 'greifen'; i++) { const m = u.runde.welt.menschen[0]!; if (i % 20 === 0) u.tu({ art: 'greifen', x: m.x, z: m.z }); u.schritt(); }
    // Weg vom Schuhkarton: Dort ließe es ihn fallen, und die Aufgabe wäre geschafft.
    warte(u, 40, () => u.tu({ art: 'hand', x: 12, z: 33 }));
    expect(u.runde.welt.alien.traegt).not.toBeNull();
  });
});

describe('Was die Übung anzeigt', () => {
  it('jede Aufgabe hat einen kurzen Satz in beiden Sprachen', () => {
    for (const sprache of ['de', 'en'] as const) {
      setzeSprachwahl(sprache);
      for (const a of [...MENSCH_AUFGABEN, ...ALIEN_AUFGABEN, 'ziehen', 'handKommt', 'gehoert', 'weglaufen'] as const) {
        const satz = t(`schuhkarton.jagd.uebung.${a}`);
        expect(satz).not.toContain('schuhkarton.'); expect(satz.split(/\s+/).length, satz).toBeLessThanOrEqual(16);
      }
    }
  });
  it('der Stand bleibt dasselbe Objekt, solange sich nichts ändert: Sonst zeichnete die Anzeige vierzigmal in der Sekunde', () => {
    const u = new Uebungsrunde('mensch'), vorher = u.stand;
    warte(u, 1);
    expect(u.stand).toBe(vorher);
  });
  it('der Wegpunkt zeigt, wohin der Satz schickt, beim Alien wie beim Menschen, und schweigt am Ziel', () => {
    const m = bei('mensch', 'verstecken');
    Object.assign(m.runde.welt.menschen[0]!, { x: 25, y: 0, z: 40, amBoden: true });
    const s = m.sicht();
    expect(lageAus(s, merke(null, s), undefined, STILLE, m.stand.ziel).mensch!.ziel?.art).toBe('versteck');
    // Einen Schritt vor dem Schuh zeigt er noch hinein, darin schweigt er.
    const f = m.runde.welt.menschen[0]!, schuh = m.stand.ziel!.ort, zeigt = (): unknown => { const x = m.sicht(); return lageAus(x, merke(null, x), undefined, STILLE, { art: 'versteck', ort: schuh }).mensch!.ziel?.art; };
    Object.assign(f, { x: schuh.x - 0.3, z: schuh.z + 0.9 });
    expect(zeigt()).toBe('versteck');
    Object.assign(f, { ...schuh, verdeckt: true });
    expect(zeigt()).toBeUndefined();
    const a = bei('alien', 'schlagen'), b = a.sicht(), hier = a.stand.ziel!.ort;
    expect(lageAus(b, merke(null, b), undefined, STILLE, a.stand.ziel).alien!.ziel?.art).toBe('versteck');
    Object.assign(b.alien.hand, { x: hier.x, z: hier.z });
    expect(lageAus(b, merke(null, b), undefined, STILLE, a.stand.ziel).alien!.ziel).toBeNull();
    // Im Spiel selbst sucht das Alien allein.
    expect(lageAus(b, merke(null, b)).alien!.ziel).toBeNull();
  });
});

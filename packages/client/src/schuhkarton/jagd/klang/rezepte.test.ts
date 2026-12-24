/**
 * Die Klänge der Fangjagd als Zahlen: saubere Rezepte, richtige Lautheit, Spitze unter dem Begrenzer, und nichts
 * außer der Hand steigt lange an. Wie es wirklich klingt, sagt kein Test; anhören geht mit probe.ts.
 */
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { EREIGNIS_FUER, istVerborgen } from '@brauweg/schuhkarton-kern/jagd/sicht';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';
import { instrumentRezept } from '../../klang/musik';
import { handy, lautheit, wahreSpitze } from '../../klang/messen';
import { STIMMEN_MUSIK } from '../../klang/pult';
import { dbFaktor, gleichzeitig, laenge, zufallAus, type Bahn, type Rezept } from '../../klang/schicht';
import { BAUWERKE, VORFAELLE } from './beispiele';
import { KLANG_DB, MUSIK_DB, SPITZE_HOECHSTENS, ZIEL } from './aussteuerung';
import { JAGD_AB, MUSIKSTUFEN, RUHE_NACH, RUHE_UNTER, Stufenwahl, takt, TAKTE, TEMPO } from './musik';
import { rechne } from './rechnen';
import { ANLAUF_S, KLAENGE, KLANGNAMEN, STUFEN, WICHTIG_ANLAUF, type Klangname } from './rezepte';
import { antwortAuf, EREIGNISARTEN, klaengeZu } from './zuordnung';

const SAATEN = Array.from({ length: 25 }, (_, i) => i + 1);
const stimmenVon = (r: Rezept): number => gleichzeitig(r.map((s) => ({ von: s.ab, bis: s.ab + s.dauer })));

function fehlerIn(r: Rezept): string[] {
  const f: string[] = r.length ? [] : ['leer'];
  r.forEach((s, nr) => {
    const melde = (was: string): void => { f.push(`Schicht ${nr}: ${was}`); };
    const bahn = (name: string, b: Bahn): void => b.forEach(([t, w], i) => {
      if (!Number.isFinite(t) || !Number.isFinite(w)) melde(`${name} keine Zahl`);
      if (i > 0 && t < b[i - 1]![0]) melde(`${name} läuft rückwärts bei ${t}`);
      if (t > s.dauer * 1.06 + 1e-9) melde(`${name} länger als die Schicht`);
    });
    if (!(s.dauer > 0) || !(s.ab >= 0)) melde('Zeit');
    bahn('Hülle', s.huelle);
    const [anfang, ende] = [s.huelle[0]!, s.huelle.at(-1)!];
    // Beginnt oder endet eine Hülle nicht bei 0, knackt es.
    if (anfang[0] !== 0 || anfang[1] !== 0) melde('Hülle beginnt nicht bei 0');
    if (ende[1] !== 0 || Math.abs(ende[0] - s.dauer) > 1e-6) melde('Hülle endet nicht bei 0 am Schluss');
    if (s.huelle.some(([, w]) => w > 1)) melde('Hülle über 1');
    if (s.quelle !== 'rauschen' && !s.hoehe) melde('Ton ohne Höhe');
    if (s.hoehe) bahn('Höhe', s.hoehe);
    if (s.filter) bahn('Filter', s.filter.bahn);
    if (s.hoehe?.some(([, hz]) => hz <= 20)) melde('Höhe unter 20 Hz');
    if (s.filter?.bahn.some(([, hz]) => hz <= 20 || hz >= 20000)) melde('Filter außerhalb des Hörbaren');
  });
  return f;
}

/** Mittlere Lautheit und höchste Spitze über drei Streuungen, wie probe.ts. Zwei gleiche Kanäle wie am Ausgang. */
function miss(name: Klangname): { lautheit: number; spitze: number; handy: number } {
  const k = [1, 2, 3].map((saat) => rechne(KLAENGE[name].baue(zufallAus(saat)), dbFaktor(KLANG_DB[name]!), saat));
  const mittel = (f: (x: Float32Array) => number): number => k.reduce((s, x) => s + f(x), 0) / k.length;
  return { lautheit: mittel((x) => lautheit([x, x])), spitze: Math.max(...k.map((x) => wahreSpitze([x]))), handy: mittel((x) => { const h = handy(x); return lautheit([h, h]); }) };
}

describe('Rezepte', () => {
  it.each(KLANGNAMEN)('%s: sauber bei jeder Streuung', (name) => {
    for (const saat of SAATEN) {
      const r = KLAENGE[name].baue(zufallAus(saat));
      expect(fehlerIn(r)).toEqual([]);
      expect(stimmenVon(r)).toBeLessThanOrEqual(4);
      expect(laenge(r)).toBeLessThanOrEqual(4);
    }
  });

  it.each(KLANGNAMEN)('%s: trifft Lautheit und Spitze, auch am Handy', (name) => {
    const m = miss(name);
    const ziel = ZIEL[KLAENGE[name].stufe];
    // 1,5 dB Luft: Hier fehlen der Hall des Kartons und der genaue Zufall des Browsers.
    expect(Math.abs(m.lautheit - ziel), `${m.lautheit.toFixed(1)} statt ${ziel} LUFS`).toBeLessThan(1.5);
    expect(m.spitze).toBeLessThan(SPITZE_HOECHSTENS + 1);
    expect(m.lautheit - m.handy).toBeLessThan(6);
  });

  it('die Stufen halten Abstand', () => {
    for (let i = 1; i < STUFEN.length; i += 1) expect(ZIEL[STUFEN[i]!] - ZIEL[STUFEN[i - 1]!]).toBeGreaterThanOrEqual(5);
  });

  it('Dauerklänge reihen sich ohne Lücke aneinander', () => {
    for (const n of ['zug_rattert', 'haemmern', 'wackeln', 'aufschrauben', 'leiter', 'seil', 'zappeln'] as const) {
      expect(KLAENGE[n].pause - laenge(KLAENGE[n].baue(zufallAus(1))), n).toBeLessThan(0.15);
    }
  });
});

describe('Anlauf der Hand', () => {
  it('dauert genau so lange wie der Griff und steigt ohne Pause', () => {
    for (const d of [undefined, 0.45, 0.9]) {
      const r = KLAENGE.griff_anlauf.baue(zufallAus(1), d);
      expect(laenge(r)).toBeCloseTo(d ?? ANLAUF_S, 6);
      expect(fehlerIn(r)).toEqual([]);
      for (const s of r) for (const b of [s.hoehe, s.filter?.bahn]) if (b) expect(b.at(-1)![1]).toBeGreaterThan(b[0]![1] * 2);
    }
  });

  it('ist nach 20 ms da: Wer erst am Ende gewarnt wird, weicht nicht mehr aus', () => {
    const k = rechne(KLAENGE.griff_anlauf.baue(zufallAus(1)), 1);
    const hoechst = (von: number, bis: number): number => Math.max(...k.slice(von * 48000, bis * 48000).map(Math.abs));
    expect(hoechst(0.02, 0.05)).toBeGreaterThan(hoechst(0.3, 0.45) * 0.5);
  });

  it('ist lauter und wichtiger als alles andere', () => {
    for (const n of KLANGNAMEN) if (n !== 'griff_anlauf') expect(KLAENGE[n].wichtig, n).toBeLessThan(WICHTIG_ANLAUF);
    expect(KLAENGE.griff_anlauf.stufe).toBe('vorn');
  });

  it('nichts anderes steigt länger als 0,3 s an, nur die Warnung vor dem Schütteln', () => {
    for (const n of KLANGNAMEN) {
      if (n === 'griff_anlauf' || n === 'schuetteln_warnung') continue;
      for (const s of KLAENGE[n].baue(zufallAus(1))) {
        if (!s.hoehe || s.dauer <= 0.3) continue;
        expect(s.hoehe.at(-1)![1] / s.hoehe[0]![1], n).toBeLessThan(1.7);
      }
    }
  });
});

/** Alles, was ein Gerät von einem Vorfall hören kann: Vorfall, Seite, Bauwerk. */
const FAELLE = VORFAELLE.flatMap((e) => (['mensch', 'alien'] as const).flatMap((rolle) => (e.art === 'bauwerkBenutzt' ? [...BAUWERKE, undefined] : [undefined])
  .map((bauwerk) => ({ e, u: { rolle, bauwerk }, name: [e.art, 'weg' in e && e.weg, e.art === 'ende' && (e.ergebnis?.sieger ?? 'niemand'), e.art === 'bauwerkBenutzt' && (bauwerk ?? 'unbekannt')].filter(Boolean).join(' ') }))));

describe('Zuordnung', () => {
  it('kennt genau die Ereignisse des Kerns', () => {
    expect([...EREIGNISARTEN].sort()).toEqual(Object.keys(EREIGNIS_FUER).sort());
  });

  it('jeder Vorfall klingt oder steht mit Grund als bewusst stumm da', () => {
    const stumm = new Set<string>();
    for (const { e, u, name } of FAELLE) {
      const a = antwortAuf(e, u);
      if (typeof a === 'object' && 'stumm' in a) { stumm.add(name); expect(a.stumm.length, name).toBeGreaterThan(20); expect(klaengeZu(e, u)).toEqual([]); }
      else expect(klaengeZu(e, u).length, name).toBeGreaterThan(0);
    }
    // Wer hier etwas ergänzt, hat entschieden, dass es still bleibt.
    expect([...stumm].sort()).toEqual(['bauwerkBenutzt rampe', 'bauwerkBenutzt unbekannt', 'ende niemand', 'nachschubAngekuendigt tasche']);
  });

  it('jeder Klang wird gebraucht: von einem Vorfall oder einem Zustand', () => {
    const da = new Set<string>(['zug_rattert', 'haemmern', 'aufschrauben', 'zappeln', ...FAELLE.flatMap(({ e, u }) => klaengeZu(e, u))]);
    expect(KLANGNAMEN.filter((n) => !da.has(n))).toEqual([]);
  });

  it('das Ende klingt je Seite anders', () => {
    const klang = (sieger: 'menschen' | 'alien', rolle: 'mensch' | 'alien') => klaengeZu({ art: 'ende', ergebnis: { sieger, grund: 'zeitUm' } }, { rolle });
    expect([klang('menschen', 'mensch'), klang('alien', 'mensch'), klang('alien', 'alien'), klang('menschen', 'alien')].flat())
      .toEqual(['sieg_mensch', 'niederlage_mensch', 'sieg_alien', 'niederlage_alien']);
  });

  it('jeder Anlass ruft anders', () => {
    const rufe = VORFAELLE.filter((e) => e.art === 'alienRuf').flatMap((e) => klaengeZu(e, { rolle: 'mensch' }));
    expect(new Set(rufe).size).toBe(5);
  });

  it('Neues aus einem neueren Server bleibt still, statt zu werfen', () => {
    for (const e of [{ art: 'gibtsnicht' }, { art: 'toString' }, { art: 'alienRuf', spiel: 'neu' }, { art: 'nachschubAngekuendigt', weg: 'neu' }]) expect(klaengeZu(e as never, { rolle: 'mensch' })).toEqual([]);
  });

  it('solange das Alien weg ist, hört es genau das, was auch der Kern ihm noch schickt', () => {
    const { welt } = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    welt.alien.pflicht = { stufe: 'weg', spiel: 'kessel', seit: 0, aufgabe: null, nr: 0, zugUm: 0, gesperrtBis: 0, fertigUm: null, stand: [] };
    for (const { e, u, name } of FAELLE) for (const k of klaengeZu(e, u)) expect(KLAENGE[k].imHaus ?? false, `${name}: ${k}`).toBe(!istVerborgen(welt, e));
  });
});

describe('Schritte des Alien', () => {
  const teile = (name: Klangname, zeiten: readonly number[]): number[] => {
    const x = rechne(KLAENGE[name].baue(zufallAus(1)), dbFaktor(KLANG_DB[name]!));
    return zeiten.map((t) => { const s = x.slice(t * 48000, (t + 0.3) * 48000); return lautheit([s, s], 0.3); });
  };
  it('gehen leiser weg und kommen lauter zurück, Schritt für Schritt', () => {
    const weg = teile('schritte_weg', [0.55, 0.95, 1.35, 1.75]), zurueck = teile('schritte_zurueck', [0, 0.5, 0.98, 1.44, 1.88]);
    for (let i = 1; i < weg.length; i += 1) expect(weg[i]).toBeLessThan(weg[i - 1]! - 3);
    for (let i = 1; i < zurueck.length; i += 1) expect(zurueck[i]).toBeGreaterThan(zurueck[i - 1]! + 2);
  });
  it('passen in ihre Stufe: Danach käme schon der nächste Klang', () => {
    expect(laenge(KLAENGE.schritte_weg.baue(zufallAus(1)))).toBeLessThan(WEG.dauer.geht + 0.2);
    expect(laenge(KLAENGE.schritte_zurueck.baue(zufallAus(1)))).toBeLessThan(WEG.dauer.kommt);
    for (const s of ['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const) expect(laenge(KLAENGE[`ruf_${s}`].baue(zufallAus(1)))).toBeLessThan(WEG.dauer.ruf);
  });
});

describe('Musik', () => {
  it.each(MUSIKSTUFEN)('%s: Noten im Takt, sauber, ausgesteuert, in ihren Stimmen', (stufe) => {
    const schlagS = 60 / TEMPO[stufe];
    const strecken: { von: number; bis: number }[] = [];
    for (let t = 0; t < TAKTE * 2; t += 1) for (const n of takt(stufe, t, t)) {
      expect(n.schlag).toBeGreaterThanOrEqual(0);
      expect(n.schlag).toBeLessThan(4);
      const r = instrumentRezept(n, schlagS);
      expect(fehlerIn(r)).toEqual([]);
      for (const q of r) strecken.push({ von: (t * 4 + n.schlag) * schlagS + q.ab, bis: (t * 4 + n.schlag) * schlagS + q.ab + q.dauer });
    }
    expect(gleichzeitig(strecken)).toBeLessThanOrEqual(STIMMEN_MUSIK);
    expect(MUSIK_DB[stufe]).toBeTypeOf('number');
  });

  it('die Stufe folgt der Lage, ohne an der Grenze zu flattern', () => {
    const w = new Stufenwahl();
    expect(w.waehle(0, false, false, 0)).toBe('ruhig');
    expect(w.waehle(JAGD_AB, false, false, 1)).toBe('jagd');
    expect(w.waehle((JAGD_AB + RUHE_UNTER) / 2, false, false, 60)).toBe('jagd');
    expect(w.waehle(0, false, false, 60 + RUHE_NACH - 0.1)).toBe('jagd');
    expect(w.waehle(0, false, false, 60 + RUHE_NACH)).toBe('ruhig');
    expect(w.waehle(0, true, false, 70)).toBe('jagd');
    expect(w.waehle(0, false, true, 71)).toBe('endspurt');
    expect(w.waehle(0, false, false, 72)).toBe('ruhig');
  });
});

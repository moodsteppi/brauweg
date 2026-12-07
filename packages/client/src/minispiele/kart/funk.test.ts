import { describe, expect, it } from 'vitest';

import { Funk, WERTE } from './funk';
import { botEingabe } from './physik';
import { type Rennen, onlineRennen, rennenSchritt } from './rennen';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const TAKT = 1 / 60;

const PLAETZE = [
  { name: 'Anna', farbe: '#3d9a4a', figur: 'basis', bot: false },
  { name: 'Bert', farbe: '#d9342b', figur: 'tom', bot: false },
  { name: 'Kalle', farbe: '#2f6fd0', figur: 'mia', bot: true },
  { name: 'Ida', farbe: '#8e44c9', figur: 'lea', bot: true },
];

interface Geraet {
  r: Rennen;
  funk: Funk;
  meldungen: { art: string; zeit: number; runden: number[]; fuer?: number }[];
}

/**
 * Zwei Geräte an einem Tisch, verbunden über eine Leitung mit `verzug`
 * Takten Laufzeit. Die Uhr des Funks ist die Rennuhr (statt performance.now),
 * damit der Test nicht an der Wanduhr hängt.
 */
function tisch(verzug = 6): { a: Geraet; b: Geraet; lauf: (takte: number) => void } {
  const leitung: { an: number; ab: number; zeit: number; d: number[]; e: number[][]; von: number }[] = [];
  let takt = 0;
  const geraet = (ich: number): Geraet => {
    const r = onlineRennen(strecke, PLAETZE, ich);
    const g: Geraet = { r, meldungen: [], funk: null as unknown as Funk };
    g.funk = new Funk(
      ich,
      {
        funke: (zeit, d, e) => leitung.push({ an: 1 - ich, ab: takt + verzug, zeit, d, e, von: ich }),
        melde: (a) => g.meldungen.push(a),
      },
      () => r.zeit,
    );
    g.funk.menschen = [0, 1];
    g.funk.bots = new Set([2, 3]);
    r.netz = g.funk;
    return g;
  };
  const a = geraet(0);
  const b = geraet(1);
  const lauf = (takte: number): void => {
    for (let n = 0; n < takte; n += 1) {
      takt += 1;
      for (const m of leitung.filter((x) => x.ab <= takt)) {
        const ziel = m.an === 0 ? a : b;
        ziel.funk.empfange(ziel.r, m.von, m.zeit, m.d, m.e);
      }
      leitung.splice(0, leitung.length, ...leitung.filter((x) => x.ab > takt));
      for (const g of [a, b]) {
        const k = g.r.fahrer[g.r.ich]!.kart;
        rennenSchritt(g.r, botEingabe(k, g.r.strecke, 0.8, false), false, TAKT);
      }
    }
  };
  return { a, b, lauf };
}

describe('Kartfunk', () => {
  /** Nur dieses Gerät rechnet: das andere hat seine Bühne noch nicht (lädt, Tab verdeckt). */
  const allein = (g: Geraet, takte: number): void => {
    for (let n = 0; n < takte; n += 1) {
      const k = g.r.fahrer[g.r.ich]!.kart;
      rennenSchritt(g.r, botEingabe(k, g.r.strecke, 0.8, false), false, TAKT);
    }
  };

  it('wer spät lädt, fährt in der Uhr der anderen weiter, nicht ab seiner eigenen Ampel', () => {
    // 06.12.2026: Niklas lud spät, kam nebeneinander sitzend 3 s später ins Ziel und gewann trotzdem.
    const { a, b, lauf } = tisch();
    allein(b, 600);
    lauf(20);
    expect(b.r.zeit).toBeGreaterThan(6);
    expect(Math.abs(a.r.zeit - b.r.zeit)).toBeLessThan(0.3);
    // Wer vorn lag, wird nicht zurückgestellt.
    expect(b.r.zeit).toBeGreaterThan(6.9);
  });

  it('lädt der kleinste Sitz spät, übernimmt er die Bots, wo sie gerade fahren', () => {
    const { a, b, lauf } = tisch();
    allein(b, 600);
    // B hat A nie gehört und fährt die Bots längst selbst.
    expect(b.funk.gastgeber()).toBe(true);
    const vorher = { ...b.r.fahrer[2]!.kart };
    lauf(30);
    // A hört erst zu und übernimmt dann wieder (kleinster Sitz) – aber vom gefunkten Stand aus.
    expect(a.funk.gastgeber()).toBe(true);
    expect(b.funk.gastgeber()).toBe(false);
    const ka = a.r.fahrer[2]!.kart;
    expect(Math.hypot(ka.x - vorher.x, ka.z - vorher.z)).toBeLessThan(25);
    expect(Math.hypot(ka.x - a.r.strecke.proben[0]!.x, ka.z - a.r.strecke.proben[0]!.z)).toBeGreaterThan(40);
  });

  it('packt ein Kart in genau WERTE Zahlen', () => {
    const { a } = tisch();
    // Das Gateway nimmt höchstens 40 Zahlen je Kart (KARTFUNK_WERTE).
    expect(WERTE).toBeLessThanOrEqual(40);
    // Gastgeber: eigenes Kart und beide Bots.
    const gesendet: number[][] = [];
    let uhr = 0;
    const f = new Funk(0, { funke: (_z, dd) => gesendet.push(dd), melde: () => undefined }, () => uhr);
    f.menschen = [0, 1];
    // Erst zuhören (LAUSCHEN), dann fährt der kleinste Sitz die Bots.
    f.gastgeber();
    uhr = 1;
    f.nachher(a.r);
    expect(gesendet[0]!.length).toBe(3 * WERTE);
  });

  it('der kleinste Sitz fährt die Bots, beim anderen fahren sie fern', () => {
    const { a, b, lauf } = tisch();
    // Gut eine halbe Sekunde: so lange hört der kleinste Sitz erst zu (LAUSCHEN).
    lauf(40);
    expect(a.funk.gastgeber()).toBe(true);
    expect(b.funk.gastgeber()).toBe(false);
    expect(a.r.fahrer[2]!.fern).toBe(false);
    expect(b.r.fahrer[2]!.fern).toBe(true);
    expect(a.r.fahrer[1]!.fern).toBe(true);
    expect(b.r.fahrer[0]!.fern).toBe(true);
  });

  it('ein ganzes Rennen: Beide sehen dieselben Karts, und jedes Ziel wird gemeldet', () => {
    const { a, b, lauf } = tisch();
    let abstand = 0;
    // Höchstens 5 Minuten Rennzeit.
    for (let s = 0; s < 300; s += 1) {
      lauf(60);
      if (s > 5 && s % 10 === 0) {
        // Wo B den Bot sieht, fuhr er bei A vor höchstens VERZUG + Laufzeit: ein paar Meter.
        const ka = a.r.fahrer[2]!.kart;
        const kb = b.r.fahrer[2]!.kart;
        if (ka.rettung <= 0 && kb.rettung <= 0) abstand = Math.max(abstand, Math.hypot(ka.x - kb.x, ka.z - kb.z));
      }
      if ([a, b].every((g) => g.r.fahrer.every((f) => f.kart.ziel !== null))) break;
    }
    expect(abstand).toBeLessThan(14);
    // Jeder meldet sich selbst, und jeder Bot wird (mindestens einmal) gemeldet.
    const alle = [...a.meldungen, ...b.meldungen];
    expect(a.meldungen.some((m) => m.fuer === undefined)).toBe(true);
    expect(b.meldungen.some((m) => m.fuer === undefined)).toBe(true);
    for (const bot of [2, 3]) expect(alle.some((m) => m.fuer === bot)).toBe(true);
    // Die Rundenzeiten bestehen die Prüfung des Servers: drei Runden, jede über 30 s, Summe = Zeit.
    for (const m of alle) {
      expect(m.runden).toHaveLength(3);
      for (const x of m.runden) expect(x).toBeGreaterThan(30);
      expect(Math.abs(m.runden.reduce((p, q) => p + q, 0) - m.zeit)).toBeLessThan(0.01);
    }
  }, 60_000);

  it('ein gezündeter Schneeball fliegt auch auf dem anderen Gerät', () => {
    const { a, b, lauf } = tisch(3);
    lauf(60 * 6);
    const f = a.r.fahrer[0]!;
    f.item = 'schneeball';
    f.vorrat = 1;
    f.itemDreh = 0;
    const k = f.kart;
    rennenSchritt(a.r, botEingabe(k, a.r.strecke, 0.8, false), true, TAKT);
    expect(a.r.geschosse.some((g) => g.art === 'schneeball' && g.von === 0)).toBe(true);
    lauf(6);
    expect(b.r.geschosse.some((g) => g.art === 'schneeball' && g.von === 0)).toBe(true);
  });
});

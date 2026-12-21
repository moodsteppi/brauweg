import { describe, expect, it } from 'vitest';

import { FUNK_HZ, Funk, WERTE, packe, voraus } from './funk';
import { botEingabe, rangfolge, reihenfolge } from './physik';
import { COUNTDOWN, type Rennen, onlineRennen, rennenSchritt } from './rennen';
import { baueStrecke, lageAuf, ortAufWeg } from './strecke';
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
function tisch(verzug = 6): { a: Geraet; b: Geraet; lauf: (takte: number) => void; vergiss: (g: Geraet) => void } {
  const leitung: { an: number; ab: number; zeit: number; d: number[]; e: number[][]; von: number; l?: number }[] = [];
  // Echos des „Servers“: Sie kommen nach `verzug` Takten zurück, so lange wie ein Funk zum anderen Gerät braucht
  // (beide Geräte gleich weit vom Server: hin zum Server und zurück = Absender → Server → Empfänger).
  const echos: { an: number; ab: number; echo: number }[] = [];
  let takt = 0;
  const geraet = (ich: number): Geraet => {
    const r = onlineRennen(strecke, PLAETZE, ich);
    const g: Geraet = { r, meldungen: [], funk: null as unknown as Funk };
    g.funk = new Funk(
      ich,
      {
        funke: (zeit, d, e, extra) => {
          leitung.push({ an: 1 - ich, ab: takt + verzug, zeit, d, e, von: ich, ...(extra?.l === undefined ? {} : { l: extra.l }) });
          if (extra?.echo !== undefined) echos.push({ an: ich, ab: takt + verzug, echo: extra.echo });
        },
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
        ziel.funk.empfange(ziel.r, m.von, m.zeit, m.d, m.e, m.l);
      }
      leitung.splice(0, leitung.length, ...leitung.filter((x) => x.ab > takt));
      for (const x of echos.filter((y) => y.ab <= takt)) (x.an === 0 ? a : b).funk.echo(x.echo);
      echos.splice(0, echos.length, ...echos.filter((y) => y.ab > takt));
      for (const g of [a, b]) {
        const k = g.r.fahrer[g.r.ich]!.kart;
        rennenSchritt(g.r, botEingabe(k, g.r.strecke, 0.8, false), false, TAKT);
      }
    }
  };
  // Wer allein rechnet (der andere lädt noch), bekommt in diesem Aufbau keine Takte und damit keine Echos:
  // Seine Bitten verfallen, sonst kämen sie später mit Sekunden Laufzeit an.
  const vergiss = (g: Geraet): void => {
    echos.splice(0, echos.length, ...echos.filter((y) => y.an !== g.r.ich));
  };
  return { a, b, lauf, vergiss };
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
    const { a, b, lauf, vergiss } = tisch();
    allein(b, 600);
    vergiss(b);
    lauf(20);
    expect(b.r.zeit).toBeGreaterThan(6);
    expect(Math.abs(a.r.zeit - b.r.zeit)).toBeLessThan(0.3);
    // Wer vorn lag, wird nicht zurückgestellt.
    expect(b.r.zeit).toBeGreaterThan(6.9);
  });

  it('lädt der kleinste Sitz spät, übernimmt er die Bots, wo sie gerade fahren', () => {
    const { a, b, lauf, vergiss } = tisch();
    allein(b, 600);
    vergiss(b);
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
        // Wo B den Bot sieht, fuhr er bei A vor höchstens dem Puffer: ein paar Meter.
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
    lauf(60 * (COUNTDOWN + 3)); // drei Sekunden nach Los, egal wie lang die Ampel ist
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

describe('Netz-Ausgleich (08.12.2026)', () => {
  it('rechnet die Laufzeit in den Versatz ein: Bei 0,2 s Leitung sieht A das Kart von B fast dort, wo B es gerade fährt', () => {
    // Bis zum 08.12.2026 stand ein fernes Kart um Laufzeit plus 0,15 s Verzug zurück: hier 0,35 s, gut 8 m.
    const { a, b, lauf } = tisch(12);
    lauf(60 * 8);
    expect(a.funk.netzStand().ping).toBeGreaterThan(180);
    expect(a.funk.netzStand().ping).toBeLessThan(220);
    let groesster = 0;
    let summe = 0;
    let n = 0;
    for (let s = 0; s < 40; s += 1) {
      lauf(6);
      const bei = a.r.fahrer[1]!.kart;
      const echt = b.r.fahrer[1]!.kart;
      if (bei.rettung > 0 || echt.rettung > 0) continue;
      const d = Math.hypot(bei.x - echt.x, bei.z - echt.z);
      groesster = Math.max(groesster, d);
      summe += d;
      n += 1;
    }
    expect(n).toBeGreaterThan(30);
    expect(summe / n).toBeLessThan(1.2);
    expect(groesster).toBeLessThan(3);
  });

  it('der Platz kommt aus dem eigenen Funk, hochgerechnet auf jetzt, nicht aus der gezeigten Lage', () => {
    let uhr = 0;
    const a = onlineRennen(strecke, PLAETZE, 0);
    const fa = new Funk(0, { funke: () => undefined, melde: () => undefined }, () => uhr);
    fa.menschen = [0, 1, 2, 3];
    a.netz = fa;
    // B fährt bei Weg 100 mit 20 m/s und funkt das zur Rennzeit 10.
    const b = onlineRennen(strecke, PLAETZE, 1);
    const kb = b.fahrer[1]!.kart;
    const ort = ortAufWeg(strecke, 100, 0);
    Object.assign(kb, { x: ort.x, y: ort.y, z: ort.z, weg: 100, tempo: 20, fahrt: Math.atan2(ort.tz, ort.tx), rich: Math.atan2(ort.tz, ort.tx) });
    const d: number[] = [];
    packe(b, 1, d);
    // Ping 100 ms bei beiden: Der Funk kommt 0,1 s später an, A zeigt dann 10,1 — die Uhren gehen gleich.
    uhr = 5;
    fa.echo((uhr - 0.1) * 1000);
    a.zeit = 10.1;
    fa.empfange(a, 1, 10, d, undefined, 50);
    fa.vorher(a);
    // A selbst steht bei Weg 101: in der gezeigten Lage (B um den Puffer zurück, bei 100) vorn ...
    a.fahrer[0]!.kart.weg = 101;
    expect(a.fahrer[1]!.kart.weg).toBeLessThan(101);
    expect(reihenfolge(a.fahrer.map((f) => f.kart)).indexOf(0)).toBeLessThan(reihenfolge(a.fahrer.map((f) => f.kart)).indexOf(1));
    // ... aber B ist jetzt schon bei 102: Er liegt vorn, und so sieht es auch sein eigenes Gerät.
    expect(fa.rangStand(a, 1).weg).toBeCloseTo(102, 1);
    const folge = rangfolge(a);
    expect(folge.indexOf(1)).toBeLessThan(folge.indexOf(0));
  });

  it('rechnet in einer Kurve entlang der Fahrbahn hoch, nicht geradeaus in die Wand', () => {
    // Die engste Stelle der Strecke: wo sich die Richtung über 8 m am stärksten dreht.
    let s0 = 0;
    let stark = 0;
    for (let s = 0; s < strecke.laenge; s += 2) {
      const p = ortAufWeg(strecke, s);
      const q = ortAufWeg(strecke, s + 8);
      let dreh = Math.atan2(q.tz, q.tx) - Math.atan2(p.tz, p.tx);
      while (dreh > Math.PI) dreh -= Math.PI * 2;
      while (dreh < -Math.PI) dreh += Math.PI * 2;
      if (Math.abs(dreh) > stark) {
        stark = Math.abs(dreh);
        s0 = s;
      }
    }
    const r = onlineRennen(strecke, PLAETZE, 0);
    const k = r.fahrer[1]!.kart;
    const lage0 = lageAuf(strecke, ortAufWeg(strecke, s0).x, ortAufWeg(strecke, s0).z);
    // Außen in der Kurve, Blick tangential, 25 m/s.
    const dreh = Math.sign(Math.atan2(ortAufWeg(strecke, s0 + 8).tz, ortAufWeg(strecke, s0 + 8).tx) - Math.atan2(lage0.tz, lage0.tx)) || 1;
    const aussen = -dreh * (lage0.halb - 1.5);
    const o = ortAufWeg(strecke, s0, aussen);
    Object.assign(k, { x: o.x, y: o.y, z: o.z, weg: s0, index: lage0.index, tempo: 25, fahrt: Math.atan2(o.tz, o.tx), rich: Math.atan2(o.tz, o.tx) });
    const w: number[] = [];
    packe(r, 1, w);
    const nach = voraus(r, w, 0.25);
    const l = lageAuf(strecke, nach[1]!, nach[3]!, -1, nach[2]!);
    expect(Math.abs(l.quer)).toBeLessThanOrEqual(l.halb);
    // Weg und Fortschritt gehen trotzdem voran: gut 6 m in 0,25 s.
    expect(nach[15]! - s0).toBeGreaterThan(5);
  });

  it('funkt 30-mal je Sekunde und bittet zweimal je Sekunde um ein Echo', () => {
    const r = onlineRennen(strecke, PLAETZE, 1);
    const extras: ({ echo?: number; l?: number } | undefined)[] = [];
    const f = new Funk(1, { funke: (_z, _d, _e, extra) => extras.push(extra), melde: () => undefined }, () => r.zeit);
    f.menschen = [0, 1];
    r.netz = f;
    for (let n = 0; n < 60; n += 1) rennenSchritt(r, botEingabe(r.fahrer[1]!.kart, strecke, 0.8, false), false, TAKT);
    expect(extras.length).toBeGreaterThanOrEqual(FUNK_HZ - 1);
    expect(extras.length).toBeLessThanOrEqual(FUNK_HZ + 1);
    expect(extras.filter((x) => x?.echo !== undefined)).toHaveLength(2);
  });
});

describe('Funktakt', () => {
  it('bleibt auch bei 35 Bildern je Sekunde bei 30 Funken, nicht nur jedem zweiten Bild', () => {
    let uhr = 0;
    const r = onlineRennen(strecke, PLAETZE, 1);
    let n = 0;
    const f = new Funk(1, { funke: () => (n += 1), melde: () => undefined }, () => uhr);
    f.menschen = [0, 1];
    for (let b = 0; b < 35 * 4; b += 1) {
      uhr += 1 / 35;
      f.nachher(r);
    }
    expect(n / 4).toBeGreaterThan(28);
    expect(n / 4).toBeLessThanOrEqual(31);
  });
});

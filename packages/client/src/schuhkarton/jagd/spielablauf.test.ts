// @vitest-environment node
/** Der Spielablauf gegen den echten Regelkern, vor allem das Weggehen und Wiederkommen des Alien. */
import { describe, expect, it } from 'vitest';

import { DINGE, raumBei, ROHRGAENGE, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { imRohr, ROHRLOECHER, rohrDavor } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { LOECHER, untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { zappellaengen, zappeltakt } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Aktion, EreignisSicht, Punkt, Sicht, Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';
import { wirfUm } from '@brauweg/schuhkarton-kern/jagd/welt';
import { ALIEN, DT, SCHLAG, SCHLUPF, TRAGEN, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { ortVon, Spielablauf, type Ablaufbild } from './spielablauf';

function spiele(sitz: 0 | 1) {
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  const gesendet: Aktion[] = [], a = new Spielablauf((x) => { gesendet.push(x); r.handeln(sitz, x); });
  let zeit = 0, gesehen = 0;
  const bilder: Ablaufbild[] = [];
  return {
    r, a, gesendet, bilder,
    /** Drei Bilder je Takt. */
    takt(): Ablaufbild {
      r.schritt();
      // Wie der Server: Jedes Ereignis geht nur einmal hinaus.
      a.empfange(JSON.parse(JSON.stringify(r.sichtFuer(sitz, gesehen))) as Sicht, zeit);
      gesehen = r.letztesEreignis;
      for (let i = 0; i < 3; i++) { zeit += DT / 3; bilder.push(a.bild(zeit)!); }
      return bilder.at(-1)!;
    },
    bis(f: () => boolean) { for (let i = 0; i < 4000 && !f(); i++) this.takt(); expect(f()).toBe(true); },
  };
}

type Spiel = ReturnType<typeof spiele>;
const stufe = (s: Spiel): string | undefined => s.r.welt.alien.pflicht?.stufe;
/** Der Anpfiff ist vorbei, die Hand ist mitten im Wohnzimmer, links vom Schuhkarton. */
function imWohnzimmer(sitz: 0 | 1 = 0, hand: Punkt = { x: 12, z: 34 }): Spiel {
  const s = spiele(sitz);
  s.bis(() => stufe(s) === undefined);
  Object.assign(s.r.welt.alien, { hand: { ...hand, y: ALIEN.schweben }, handZiel: { ...hand } });
  for (let i = 0; i < 6; i++) s.takt();
  s.gesendet.length = 0;
  return s;
}
/** Repariert wird nur, wo es kaputt ist: Die Hand steht also schon davor. */
const davor = (spiel: Pannenart): Punkt => ({ x: STATIONEN[spiel].x + 0.8, z: STATIONEN[spiel].z + 0.8 });
const stell = (s: Spiel, p: Punkt): void => { Object.assign(s.r.welt.menschen[0]!, neueLauffigur({ ...p, y: 0 }, 0)); };

describe('Das Alien repariert', () => {
  it('zeigt danach nie eine Figur, wo sie vorher stand, und die Hand liegt, wo der Server sie hat', () => {
    const s = imWohnzimmer(0, davor('fliege')), m = s.r.welt.menschen[0]!, dort = STATIONEN.fliege;
    stell(s, { x: 30, z: 32 });
    s.a.fuehre(davor('fliege'));
    s.takt();
    expect(s.a.handFrei).toBe(true);
    s.r.welt.pannen = [{ spiel: 'fliege', seit: s.r.welt.zeit }];
    s.takt();
    s.a.repariere('fliege');
    expect(s.gesendet.at(-1)).toEqual({ art: 'reparieren', spiel: 'fliege' });
    s.bilder.length = 0;
    s.takt(); s.takt();
    // In dem Moment, in dem es losgeht, ist nichts mehr da, auch nichts aus dem Verlauf.
    s.bilder.splice(0, s.bilder.findIndex((b) => b.fort));
    expect(s.bilder.every((b) => b.fort && b.neu.menschen.length === 0 && b.von.menschen.length === 0 && b.hand === null)).toBe(true);
    expect(s.bilder.filter((b) => b.frisch)).toHaveLength(1);

    expect(s.a.handFrei).toBe(false);
    s.gesendet.length = 0;
    s.a.fuehre({ x: 3, z: 3 }); s.a.greife({ x: 3, z: 3 }); s.a.schlage(); s.a.repariere('fliege');
    s.takt();
    expect(s.gesendet).toEqual([]);

    s.bis(() => stufe(s) === 'kommt');
    s.takt();
    expect(s.a.handFrei).toBe(false);
    stell(s, { x: dort.x + 2, z: dort.z + 1 });
    s.bis(() => stufe(s) === undefined);
    for (let i = 0; i < 10; i++) s.takt();
    s.bilder.splice(0, s.bilder.map((b) => b.fort).lastIndexOf(true) + 1);
    expect(s.bilder.filter((b) => b.frisch)).toHaveLength(1);
    expect(s.bilder[0]!.frisch).toBe(true);
    for (const b of s.bilder) {
      expect(ortVon(b.von, b.bis, b.t, m.id)!.x).toBeCloseTo(dort.x + 2, 1);
      expect(Math.hypot(b.hand!.x - dort.x, b.hand!.z - dort.z)).toBeLessThan(0.1);
    }
    // Das alte Ziel von vor dem Weggehen darf die Hand nicht wieder holen.
    expect(s.gesendet.filter((x) => x.art === 'hand')).toEqual([]);
  });

  it('Züge im Minispiel gehen nur in `weg` hinaus und zählen je Reparatur von vorn', () => {
    const s = imWohnzimmer(0, davor('kabel'));
    for (let mal = 0; mal < 2; mal++) {
      s.r.welt.pannen = [{ spiel: 'kabel', seit: s.r.welt.zeit }]; s.takt();
      s.a.repariere('kabel'); s.takt();
      expect(stufe(s)).toBe('geht');
      s.gesendet.length = 0;
      s.a.spielzug({ art: 'tipp' } as never);
      expect(s.gesendet).toEqual([]);
      s.bis(() => stufe(s) === 'weg'); s.takt();
      s.a.spielzug({ art: 'tipp' } as never); s.a.spielzug({ art: 'tipp' } as never);
      expect(s.gesendet.map((a) => (a.art === 'spiel' ? a.nr : 0))).toEqual([1, 2]);
      s.bis(() => stufe(s) === undefined); s.takt();
    }
  });

  it('für den Menschen läuft alles weiter', () => {
    const s = imWohnzimmer(1, davor('kabel'));
    s.r.welt.pannen = [{ spiel: 'kabel', seit: s.r.welt.zeit }];
    s.r.handeln(0, { art: 'reparieren', spiel: 'kabel' });
    s.bilder.length = 0;
    s.bis(() => stufe(s) === 'weg');
    expect(s.bilder.some((x) => x.fort)).toBe(false);
    expect(s.bilder.some((x) => x.frisch)).toBe(false);
    expect(s.takt().eigen).not.toBeNull();
  });
});

describe('Greifen und schlagen', () => {
  it('je Tipp genau ein Griff, dorthin, wo getippt wurde; Ziehen schickt nie einen', () => {
    const s = imWohnzimmer();
    for (let i = 0; i < 20; i++) { s.a.fuehre({ x: 12 + i * 0.1, z: 34 }); s.takt(); }
    expect(new Set(s.gesendet.map((a) => a.art))).toEqual(new Set(['hand']));
    s.gesendet.length = 0;
    s.a.greife({ x: 14.123, z: 35 });
    for (let i = 0; i < 20; i++) s.takt();
    expect(s.gesendet).toEqual([{ art: 'greifen', x: 14.12, z: 35 }]);
  });
  it('ein Tipp auf einen Menschen fängt ihn, der nächste stellt ihn dort ab', () => {
    const s = imWohnzimmer(), { alien } = s.r.welt;
    stell(s, { x: 14, z: 35 }); s.takt();
    s.a.greife({ x: 14, z: 35 });
    s.bis(() => alien.traegt !== null); s.takt();
    expect(s.a.haeltEtwas).toBe(true);
    for (let i = 0; i < 6; i++) s.takt();
    s.a.greife({ x: 10, z: 32 });
    s.bis(() => alien.traegt === null);
    const m = s.r.welt.menschen[0]!;
    expect(Math.hypot(m.x - 10, m.z - 32)).toBeLessThan(1);
    expect(s.gesendet.filter((a) => a.art === 'greifen')).toHaveLength(2);
  });
  it('der große Knopf greift, wo die Hand ist: wen der Kreis dort erreicht, sonst ins Leere, und mit voller Hand stellt er dort ab', () => {
    const s = imWohnzimmer(), { alien, menschen: [m] } = s.r.welt, griffe = (): Aktion[] => s.gesendet.filter((a) => a.art === 'greifen');
    s.a.fuehre({ x: 12, z: 34 });
    // Gerade noch außerhalb: Der Knopf sucht niemanden, der weiter weg steht.
    stell(s, { x: 12 + ALIEN.griffWeite + 0.4, z: 34 }); for (let i = 0; i < 40; i++) s.takt();
    s.a.greifeHier();
    expect(griffe()).toEqual([{ art: 'greifen', x: expect.closeTo(12, 1), z: expect.closeTo(34, 1) }]);
    s.bis(() => alien.griffPause > 0); expect(alien.traegt).toBeNull();
    s.bis(() => alien.griffPause <= 0);
    stell(s, { x: 12 + ALIEN.griffWeite - 0.4, z: 34 }); s.takt();
    s.a.greifeHier();
    s.bis(() => alien.traegt !== null);
    s.a.fuehre({ x: 10, z: 32 }); for (let i = 0; i < 30; i++) s.takt();
    s.a.greifeHier();
    s.bis(() => alien.traegt === null);
    expect(griffe()).toHaveLength(3); expect(Math.hypot(m!.x - 10, m!.z - 32)).toBeLessThan(1);
  });
  it('der große Knopf ist stumm, solange die Hand fort ist', () => {
    const s = spiele(0);
    s.takt(); expect(stufe(s)).toBeDefined();
    s.a.greifeHier();
    expect(s.gesendet).toEqual([]);
  });
  it('die Hand auf dem Schirm steht beim Zuschlagen still und bleibt beim Server', () => {
    const s = imWohnzimmer(), { alien } = s.r.welt;
    // Der Test hat die Hand versetzt; auf dem Schirm läuft sie erst noch dorthin.
    s.a.fuehre({ x: 12, z: 34 }); for (let i = 0; i < 15; i++) s.takt();
    s.a.schlage();
    s.a.fuehre({ x: 16, z: 40 });
    s.bilder.length = 0;
    for (let i = 0; i < Math.floor(SCHLAG.anlauf / DT); i++) s.takt();
    for (const b of s.bilder) expect(Math.hypot(b.hand!.x - alien.hand.x, b.hand!.z - alien.hand.z)).toBeLessThan(0.3);
    expect(s.gesendet.filter((a) => a.art === 'schlag')).toHaveLength(1);
  });
  it('wen sie trägt, wirft derselbe Druck weg, und die Hand läuft dabei weiter dem Finger nach', () => {
    const s = imWohnzimmer(), { alien, menschen } = s.r.welt, m = menschen[0]!;
    stell(s, alien.hand); m.zustand = 'zappelt'; alien.traegt = { id: m.id, seit: s.r.welt.zeit - 1 };
    s.takt(); s.takt();
    s.a.fuehre({ x: 16, z: 40 }); s.a.schlage(); s.takt(); s.takt();
    expect(s.gesendet.filter((a) => a.art === 'werfen' || a.art === 'schlag')).toEqual([{ art: 'werfen' }]);
    expect([alien.traegt, m.zustand]).toEqual([null, 'geworfen']);
  });
});

describe('Eingaben', () => {
  it('ein kurzer Tipp zwischen zwei Takten springt trotzdem', () => {
    const s = spiele(1);
    for (let i = 0; i < 40; i++) s.takt();
    s.a.springen(true); s.a.springen(false);
    s.takt(); s.takt();
    expect(s.r.welt.menschen[0]!.y).toBeGreaterThan(0.05);
  });

  it('durch einen Busch: Der Satz hinein und der heraus werden je einmal gemeldet, sofort, und die Figur bleibt beim Server', () => {
    const s = imWohnzimmer(1), m = s.r.welt.menschen[0]!, busch = DINGE.find((d) => d.art === 'busch' && raumBei(d.x, d.z) === 'kueche')!, gemeldet: EreignisSicht[] = [];
    stell(s, { x: busch.x - 3, z: busch.z });
    for (let i = 0; i < 10; i++) s.takt();
    s.a.beiEreignis = (e) => { if (e.art === 'schlupf') gemeldet.push(e); };
    s.a.richtung = () => ({ x: 1, z: 0 });
    let saetze = 0, server = false;
    for (let i = 0; i < 60; i++) {
      const { eigen } = s.takt();
      if (eigen!.figur.schlupf) { saetze++; if (!server) expect(gemeldet.length, 'gleich beim Absprung').toBeGreaterThan(0); }
      server ||= m.schlupf !== null;
      expect(Math.hypot(eigen!.x - m.x, eigen!.z - m.z), `Takt ${i}`).toBeLessThan(0.6);
    }
    expect(server).toBe(true);
    expect(saetze * DT).toBeGreaterThanOrEqual(SCHLUPF.dauer);
    expect(gemeldet.map((e) => (e.art === 'schlupf' ? [e.ding, e.raus] : null))).toEqual([[busch.nr, false], [busch.nr, true]]);
  });

  it('in ein Rohr und wieder heraus: Beides klingt je einmal und sofort, nicht noch einmal, wenn der Server es meldet', () => {
    const s = imWohnzimmer(1, { x: 60, z: 40 }), m = s.r.welt.menschen[0]!, l = ROHRLOECHER[2]!, gemeldet: EreignisSicht[] = [];
    stell(s, { x: rohrDavor(l).x + 1.5, z: l.z });
    for (let i = 0; i < 10; i++) s.takt();
    s.a.beiEreignis = (e) => { if (e.art === 'durchgang') gemeldet.push(e); };
    for (const [x, drin] of [[-1, true], [1, false]] as const) {
      const vorher = gemeldet.length;
      s.a.richtung = () => ({ x, z: 0 });
      let server = m.gang !== null;
      for (let i = 0; i < 40 && imRohr(m.y) !== drin; i++) {
        const { eigen } = s.takt();
        if (eigen!.figur.gang && !server) expect(gemeldet.length, 'gleich beim Hineinlaufen').toBe(vorher + 1);
        server ||= m.gang !== null;
      }
      s.a.richtung = () => ({ x: 0, z: 0 });
      for (let i = 0; i < 20; i++) s.takt();
      expect(imRohr(m.y)).toBe(drin);
    }
    expect(gemeldet.map((e) => (e.art === 'durchgang' ? [e.durchgang, e.rueck] : null))).toEqual([[ROHRGAENGE[2]!.nr, false], [ROHRGAENGE[2]!.nr, true]]);
  });

  it('in ein Loch im Boden gesprungen: Das klingt genau einmal', () => {
    const s = imWohnzimmer(1, { x: 60, z: 40 }), m = s.r.welt.menschen[0]!, l = LOECHER[1]!, gemeldet: EreignisSicht[] = [];
    stell(s, { x: l.x - 1.6, z: l.z });
    for (let i = 0; i < 10; i++) s.takt();
    s.a.beiEreignis = (e) => { if (e.art === 'durchgang') gemeldet.push(e); };
    s.a.richtung = () => ({ x: 0.5, z: 0 });
    s.a.springen(true); s.a.springen(false);
    for (let i = 0; i < 40 && m.y > -1; i++) s.takt();
    s.a.richtung = () => ({ x: 0, z: 0 });
    for (let i = 0; i < 20; i++) s.takt();
    expect(untenDrin(m.y)).toBe(true);
    expect(gemeldet.map((e) => (e.art === 'durchgang' ? [e.durchgang, e.rueck] : null))).toEqual([[1, false]]);
  });

  /** Die Hand hat ihn, schwebt mitten im Zimmer und will nirgendwohin. */
  const gepackt = (): Spiel => {
    const s = imWohnzimmer(1), m = s.r.welt.menschen[0]!, { alien } = s.r.welt;
    stell(s, { x: 12, z: 34 }); m.zustand = 'zappelt'; alien.traegt = { id: 0, seit: s.r.welt.zeit };
    s.takt(); s.gesendet.length = 0;
    return s;
  };
  it('in der Hand heißt Springen zappeln: Je Takt geht nur ein Druck hinaus, und wer hämmert, liegt jedes Mal daneben', () => {
    const s = gepackt(), m = s.r.welt.menschen[0]!, griff = { ...s.r.welt.alien.traegt! };
    while (zappeltakt(griff, s.r.welt.zeit + 2 * DT).nr < 3) { s.a.springen(true); s.a.springen(false); s.takt(); }
    expect(s.gesendet.map((a) => a.art)).toEqual(['zappeln', 'zappeln', 'zappeln']);
    expect([m.zappeln, m.vy, s.a.zug]).toEqual([0, 0, expect.objectContaining({ folge: 0, sitzt: false, schon: 'daneben' })]);
  });
  it('wer drückt, sobald der Knopf grün ist, ist nach ein paar Malen los, und was das Gerät für einen Treffer hält, hält auch der Server dafür', () => {
    const s = gepackt(), { alien, menschen } = s.r.welt, griff = { ...alien.traegt! }, naechster = zappellaengen(griff);
    let treffer = 0;
    for (let i = 0; i < 400 && alien.traegt; i++) {
      if (s.a.zug!.sitzt) { s.a.ziehe(); expect(s.a.zug).toMatchObject({ folge: ++treffer, sitzt: false, schon: 'gut' }); expect(menschen[0]!.zappeln).toBeCloseTo(treffer / TRAGEN.treffer); }
      s.takt();
    }
    expect(treffer).toBe(TRAGEN.treffer); expect(alien.traegt).toBeNull();
    expect(s.r.welt.zeit - griff.seit).toBeLessThan(Array.from({ length: TRAGEN.treffer }, naechster).reduce((a, b) => a + b));
    s.takt(); s.takt(); expect(s.a.zug).toBeNull();
  });
  it('jeder Takt am Gerät ist so lang wie im Kern, und die Figuren strampeln nach derselben Zeit, nach der der Ring läuft', () => {
    const s = gepackt(), griff = { ...s.r.welt.alien.traegt! }, laengen = new Set<number>();
    for (let i = 0; i < 120; i++) {
      const { um } = s.takt(), kern = zappeltakt(griff, um), zug = s.a.zug!;
      expect([zug.seit, zug.lang, zug.sitzt], `${i}`).toEqual([expect.closeTo(kern.im, 6), expect.closeTo(kern.lang, 6), kern.druck === 'sitzt']);
      laengen.add(Math.round(zug.lang! * 1000));
    }
    expect(laengen.size).toBeGreaterThan(5);
  });

  it('vom Schlag umgeworfen: Die eigene Figur fliegt und liegt wie beim Server, und erst danach läuft sie wieder', () => {
    const s = imWohnzimmer(1), m = s.r.welt.menschen[0]!, { alien } = s.r.welt;
    stell(s, { x: 14, z: 34 });
    for (let i = 0; i < 10; i++) s.takt();
    s.a.richtung = () => ({ x: -1, z: 0 });
    s.r.handeln(0, { art: 'schlag' });
    s.bis(() => m.liegt > 0 && !alien.schlag);
    s.takt();
    for (let i = 0; i < 60; i++) {
      const { eigen } = s.takt(), daneben = Math.hypot(eigen!.x - m.x, eigen!.y - m.y, eigen!.z - m.z);
      expect(daneben, `${i} Takte danach`).toBeLessThan(0.5);
    }
    expect(m.liegt).toBe(0); expect(m.tempo).toBeGreaterThan(1);
  });
  /** Das Alien schleudert ihn quer durchs Wohnzimmer, die Leitung braucht hin und zurück je `leitung` Takte. `jeSekunde`: So oft drückt er. */
  function geschleudert(leitung: number, jeSekunde: number) {
    const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] }), m = r.welt.menschen[0]!, { alien } = r.welt;
    const hin: { ab: number; a: Aktion }[] = [], her: { ab: number; s: Sicht }[] = [], drucke: Aktion[] = [];
    const a = new Spielablauf((x) => { hin.push({ ab: r.welt.takt + leitung, a: x }); if (x.art === 'zappeln') drucke.push(x); });
    let zeit = 0, gesehen = 0, naechster = 0, ab = 0, serverStand: number | null = null, geraetStand: number | null = null, sprung = 0, war: number | null = null, sofort = true;
    const takt = (): void => {
      while (hin[0] && hin[0].ab <= r.welt.takt) r.handeln(1, hin.shift()!.a);
      r.schritt();
      her.push({ ab: r.welt.takt + leitung, s: JSON.parse(JSON.stringify(r.sichtFuer(1, gesehen))) as Sicht }); gesehen = r.letztesEreignis;
      while (her[0] && her[0].ab <= r.welt.takt) a.empfange(her.shift()!.s, zeit);
      for (let i = 0; i < 3; i++) {
        zeit += DT / 3;
        if (a.gerappelt !== null && zeit >= naechster) { const vorher = a.gerappelt, zahl = drucke.length; a.springen(true); a.springen(false); if (vorher < 0.99) sofort &&= a.gerappelt > vorher && drucke.length === zahl + 1; naechster = zeit + 1 / jeSekunde; }
        a.bild(zeit);
      }
      const rest = a.vorhersage.stand?.liegt ?? 0;
      // Zurück auf „liegt noch länger“ darf es nie: Dann hätte der Server etwas nicht gezählt, was das Gerät schon zeigte.
      if (war !== null && rest > 0) sprung = Math.max(sprung, rest - war);
      war = rest > 0 ? rest : null;
      if (ab && serverStand === null && m.liegt === 0) serverStand = r.welt.zeit - ab;
      if (ab && geraetStand === null && serverStand !== null && rest === 0) geraetStand = r.welt.zeit - ab;
    };
    while (alien.pflicht) takt();
    Object.assign(alien, { hand: { x: 20, z: 34, y: ALIEN.schweben }, handZiel: { x: 10, z: 34 }, traegt: { id: 0, seit: r.welt.zeit - 1 } });
    Object.assign(m, neueLauffigur({ x: 20, y: 0, z: 34 }, 0), { zustand: 'zappelt' });
    for (let i = 0; i < 2 * leitung + 3; i++) takt();
    expect(r.handeln(0, { art: 'werfen' })).toBe(true); ab = r.welt.zeit;
    for (let i = 0; i < 200 && geraetStand === null; i++) takt();
    return { serverStand: serverStand!, geraetStand: geraetStand!, sprung, sofort, drucke: drucke.length };
  }
  it.each([0, 2, 4])('geschleudert drückt er sich hoch: Das Gerät zeigt es sofort, der Server rechnet dasselbe, auch wenn die Leitung hin und zurück je %i Takte braucht', (leitung) => {
    const { schnellstens, je } = WURF.aufrappeln, voll = Math.round((WURF.liegen - schnellstens) / je);
    const nichts = geschleudert(leitung, 0.01), halb = geschleudert(leitung, 2), schnell = geschleudert(leitung, 6);
    // Der erste Druck geht gleich zu Beginn, dann kommt keiner mehr.
    expect(nichts.drucke).toBe(1); expect(nichts.serverStand).toBeCloseTo(WURF.liegen - je, 1);
    expect(schnell.serverStand).toBeCloseTo(schnellstens, 1); expect(schnell.drucke).toBe(voll);
    expect(halb.serverStand).toBeGreaterThan(schnellstens + 0.5); expect(halb.serverStand).toBeLessThan(WURF.liegen - 1);
    for (const l of [nichts, halb, schnell]) { expect([l.sofort, l.sprung < 0.06], JSON.stringify(l)).toEqual([true, true]); expect(Math.abs(l.geraetStand - l.serverStand)).toBeLessThanOrEqual(leitung * DT + 0.11); }
  });
  it('nach dem Faustschlag hilft kein Drücken, und es geht auch keines hinaus', () => {
    const s = imWohnzimmer(1), m = s.r.welt.menschen[0]!;
    stell(s, { x: 14, z: 34 }); wirfUm(m, { x: 15, z: 34 }, 0.6);
    s.takt(); s.takt(); s.gesendet.length = 0;
    s.a.springen(true); s.a.springen(false); s.a.ziehe();
    expect([s.a.gerappelt, s.gesendet.filter((a) => a.art === 'zappeln')]).toEqual([null, []]);
  });
  it('eine neue Runde beginnt mit leerem Verlauf', () => {
    const s = spiele(1);
    for (let i = 0; i < 60; i++) s.takt();
    const neu = new Runde({ startwert: 8, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
    neu.schritt();
    s.a.empfange(neu.sichtFuer(1), 99);
    const b = s.a.bild(99.01)!;
    expect(b.frisch).toBe(true);
    expect(b.von.takt).toBeLessThan(5);
  });
});

it('wer umgesetzt wird, gleitet nicht quer durchs Haus', () => {
  const s = spiele(1);
  const von = s.takt().neu, bis = { ...von, menschen: von.menschen.map((m) => ({ ...m, x: m.x + 6 })) };
  expect(ortVon(von, bis, 0.1, von.ich.mensch)!.x).toBe(bis.menschen[0]!.x);
});

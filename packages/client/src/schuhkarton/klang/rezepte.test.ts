/**
 * Klang und Musik als Zahlen geprüft, ohne Browser: Jedes Rezept muss still enden, in die Stimmen passen
 * und ausgesteuert sein. Wie laut es wirklich klingt, misst proben/klang.html am echten WebAudio.
 */
import { describe, expect, it } from 'vitest';
import { EREIGNIS_DB, MUSIK_DB, STIMME_DB, ZIEL } from './aussteuerung';
import { EREIGNISSE, KLAENGE, STUFEN } from './ereignisse';
import { herzRezept } from './index';
import { instrumentRezept, lies, midiAus, STUECKE, type Stueckname } from './musik';
import { STIMMEN_HOECHSTENS, STIMMEN_MUSIK, STIMMEN_REST } from './pult';
import { gleichzeitig, laenge, zufallAus, type Bahn, type Rezept } from './schicht';
import { stimmeRezept, STIMMUNGEN, stimmungAus } from './stimme';

/** Der Auftrag nennt genau diese Namen; Regelkern und Oberfläche verlassen sich darauf. */
const VERLANGT = 'schritt schleichen ziehen_holz ziehen_teppich stapeln graben brett_loest decke tuer geschenk_landet wunsch_erfuellt herz_verloren pruefen fund leer hochheben absetzen zappeln kippen rutschen aufwachen lampe wecker fernseher ball kiste_zu kiste_schuetteln ausgebrochen becher gefangen sieg_mensch sieg_alien zeichen uhr_knapp griff_anlauf kipp_warnung'.split(' ');
const SAATEN = Array.from({ length: 25 }, (_, i) => i + 1);

const stimmenVon = (r: Rezept): number => gleichzeitig(r.map((s) => ({ von: s.ab, bis: s.ab + s.dauer })));

/** Sammelt Fehler als Text statt je Punkt ein `expect`: Bebende Töne haben hunderte Punkte. */
function fehlerIn(r: Rezept): string[] {
  const f: string[] = [];
  if (r.length === 0) f.push('leer');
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
const pruefeRezept = (r: Rezept): void => expect(fehlerIn(r)).toEqual([]);

describe('Ereignisse', () => {
  it('kennt genau die verlangten Namen', () => {
    expect([...EREIGNISSE].sort()).toEqual([...VERLANGT].sort());
    expect(Object.keys(KLAENGE).sort()).toEqual([...VERLANGT].sort());
  });

  it.each(EREIGNISSE)('%s: sauberes Rezept bei jeder Streuung', (name) => {
    for (const saat of SAATEN) {
      const r = KLAENGE[name].baue(zufallAus(saat));
      pruefeRezept(r);
      expect(stimmenVon(r)).toBeLessThanOrEqual(4);
      expect(laenge(r)).toBeLessThanOrEqual(3);
    }
  });

  it('jeder Klang ist ausgesteuert', () => {
    for (const n of EREIGNISSE) expect(EREIGNIS_DB[n], n).toBeTypeOf('number');
  });

  it('Lautes ist lauter als Leises, mit Abstand', () => {
    for (let i = 1; i < STUFEN.length; i += 1) expect(ZIEL[STUFEN[i]!] - ZIEL[STUFEN[i - 1]!]).toBeGreaterThanOrEqual(5);
  });

  it('was laut Konzept weckt, steht auf der lautesten Stufe, Schleichen auf der leisesten', () => {
    for (const n of ['wecker', 'kippen', 'brett_loest', 'aufwachen'] as const) expect(KLAENGE[n].stufe).toBe('weckt');
    expect(KLAENGE.schleichen.stufe).toBe('fluestern');
    expect(STUFEN.indexOf(KLAENGE.ziehen_holz.stufe)).toBeGreaterThan(STUFEN.indexOf(KLAENGE.ziehen_teppich.stufe));
  });
});

describe('Stimme des Aliens', () => {
  it.each(STIMMUNGEN)('%s: sauberes Rezept, ausgesteuert für beide Sichten', (s) => {
    for (const saat of SAATEN) {
      const r = stimmeRezept(s, zufallAus(saat));
      pruefeRezept(r);
      expect(stimmenVon(r)).toBeLessThanOrEqual(4);
    }
    expect(STIMME_DB.mensch[s]).toBeTypeOf('number');
    expect(STIMME_DB.alien[s]).toBeTypeOf('number');
  });

  it('bleibt tief: der Grundton liegt nie über 200 Hz', () => {
    for (const s of STIMMUNGEN) for (const t of stimmeRezept(s, zufallAus(3))) for (const [, hz] of t.hoehe ?? []) expect(hz).toBeLessThan(200);
  });

  it('versteht die Namen aus Regelkern und Kopfmodell', () => {
    expect(stimmungAus('suchend')).toBe('misstrauisch');
    expect(stimmungAus('schlafend')).toBe('schlaeft');
    expect(stimmungAus('müde')).toBe('muede');
    expect(stimmungAus('gibtsnicht')).toBeNull();
  });
});

describe('Herzklopfen', () => {
  it('sauberes Rezept über den ganzen Weg', () => {
    for (const k of [0, 0.5, 1]) {
      pruefeRezept(herzRezept(k));
      // Der Doppelschlag muss vor dem nächsten fertig sein, sonst verschmiert er bei vollem Tempo.
      expect(laenge(herzRezept(k))).toBeLessThan(60 / (68 + 74 * k));
    }
  });
});

describe('Musik', () => {
  const NAMEN = Object.keys(STUECKE) as Stueckname[];

  it('liest Notenschrift', () => {
    expect(midiAus('A4')).toBe(69);
    expect(midiAus('C4')).toBe(60);
    expect(midiAus('F#4')).toBe(66);
    expect(() => midiAus('H4')).toThrow();
    expect(() => lies('C4 . .', 'bass', 1)).toThrow();
    expect(lies('C4 - . . E4 . . .', 'bass', 1).map((n) => [n.schlag, n.dauer])).toEqual([[0, 1], [2, 0.5]]);
  });

  it.each(NAMEN)('%s: jede Note liegt im Takt, ist sauber und ausgesteuert', (name) => {
    const s = STUECKE[name];
    for (let d = 0; d < 3; d += 1) for (let t = 0; t < s.takte; t += 1) for (const n of s.takt(t, d)) {
      expect(n.schlag).toBeGreaterThanOrEqual(0);
      expect(n.schlag).toBeLessThan(4);
      pruefeRezept(instrumentRezept(n, 60 / s.tempo));
    }
    expect(MUSIK_DB[name]).toBeTypeOf('number');
  });

  it.each(NAMEN)('%s: kommt über drei Durchgänge mit seinen Stimmen aus', (name) => {
    const s = STUECKE[name];
    const schlagS = 60 / s.tempo;
    const strecken: { von: number; bis: number }[] = [];
    for (let t = 0; t < s.takte * 3; t += 1) for (const n of s.takt(t % s.takte, Math.floor(t / s.takte))) {
      const um = (t * 4 + n.schlag + (n.schlag % 1 === 0.5 ? s.wiegen : 0)) * schlagS;
      for (const q of instrumentRezept(n, schlagS)) strecken.push({ von: um + q.ab, bis: um + q.ab + q.dauer });
    }
    expect(gleichzeitig(strecken)).toBeLessThanOrEqual(STIMMEN_MUSIK);
  });

  it('teilt die 16 Stimmen ohne Rest', () => {
    expect(STIMMEN_HOECHSTENS).toBe(16);
    expect(STIMMEN_MUSIK + STIMMEN_REST).toBe(STIMMEN_HOECHSTENS);
  });
});

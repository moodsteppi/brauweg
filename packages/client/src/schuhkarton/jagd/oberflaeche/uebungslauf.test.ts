import { RICHTUNGEN, drehung, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knackspiele';
import type { KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { AlienUebung, BUSCH, HAUSWAND, KASTENPLATZ, KESSELTIPPS, MenschUebung, TISCH, TISCHGLAS, UEBUNGSZEIT, type Eingabe } from './uebungslauf';

const DT = 1 / 20, STILL: Eingabe = { x: 0, z: 0, springen: false }, HALB = (MENSCH.leise / MENSCH.tempo) * 0.9;
const wuerfel = (n: number) => (): number => (n = (n * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

/** Der nächste richtige Zug für das, was gerade auf der Karte steht; null: noch warten. */
function zugFuer(u: MenschUebung): KnackZug | null {
  const a = u.stelle!.knack.aufgabe, um = u.zeit;
  switch (a.art) {
    case 'schloss': { const z = zeigerOrt(a, um); return z > a.von && z < a.bis ? { spiel: 'schloss', um } : null; }
    case 'hebel': return { spiel: 'hebel', seite: a.dran ?? 'links' };
    case 'pfeile': return { spiel: 'pfeile', richtung: a.folge[a.stelle]! };
    case 'schraube': {
      if (a.haeltSeit === null) return { spiel: 'schraube', haelt: true, um };
      const w = drehung(a, um);
      return w > a.von && w < a.bis ? { spiel: 'schraube', haelt: false, um } : null;
    }
  }
}

/** Ein Anfänger mit einem Daumen: reagiert auf jede neue Aufgabe erst nach `denkt` Sekunden und knackt mit vier Zügen je Sekunde. */
function spieleMensch(denkt: number, schleicht = HALB): { u: MenschUebung; rufe: Set<string>; arten: Set<string> } {
  const u = new MenschUebung(wuerfel(3)), rufe = new Set<string>(), arten = new Set<string>();
  let seit = 0, n = -1, zug = 0;
  while (!u.ausgang) {
    if (u.n !== n) { n = u.n; seit = 0; }
    seit += DT;
    let e = STILL;
    if (seit > denkt) switch (u.aufgabe) {
      case 'laufen': e = { ...STILL, x: 1 }; break;
      case 'verstecken': if (!u.unterDemTisch) e = { ...STILL, x: 1 }; break;
      case 'schleichen': e = { ...STILL, x: schleicht }; break;
      default:
        if (u.knacktGerade) {
          arten.add(u.stelle!.knack.aufgabe.art);
          const z = u.zeit >= zug ? zugFuer(u) : null;
          if (z) { u.knacke(z); zug = u.zeit + 0.25; }
        } else if (u.tat().art === 'nichts') e = { ...STILL, x: 1 }; else u.tun();
    }
    u.schritt(DT, e);
    if (u.ruf) rufe.add(u.ruf.text);
  }
  return { u, rufe, arten };
}
/** Steht vor dem Kästchen und hat angefangen. */
function amKasten(): MenschUebung {
  const u = new MenschUebung(wuerfel(5));
  Object.assign(u, { n: 2 }); u.figur.x = KASTENPLATZ.x - 0.9;
  u.tun();
  return u;
}

describe('Übung Mensch', () => {
  it('ist mit den echten Regeln zu schaffen, auch wenn man bei jeder Aufgabe drei Sekunden liest, und zeigt alle vier Spiele', () => {
    const { u, rufe, arten } = spieleMensch(3);
    expect(u.ausgang).toBe('geschafft');
    expect(u.zeit).toBeLessThan(70);
    expect(u.figur.x).toBeGreaterThan(HAUSWAND);
    expect([...rufe]).toEqual(['istWeg', 'schluessel']);
    expect([...arten]).toEqual(['schloss', 'schraube', 'pfeile', 'hebel']);
  });
  it('wer beim Schleichen rennt, hört, dass es zu laut ist, und kommt so nicht weiter', () => {
    const { u, rufe } = spieleMensch(0.5, 1);
    expect([u.ausgang, u.aufgabe, rufe.has('zuLaut')]).toEqual(['zeitUm', 'schleichen', true]);
  });
  it('wer beim Knacken losläuft, hört auf; was geschafft ist, bleibt', () => {
    const u = amKasten();
    for (let i = 0; i < 400 && u.schloesser.kasten.fortschritt === 0; i++) { const z = zugFuer(u); if (z) u.knacke(z); u.schritt(DT, STILL); }
    const weit = { ...u.schloesser.kasten };
    expect(weit.fortschritt).toBeGreaterThan(0.2);
    u.schritt(DT, { ...STILL, x: -1 });
    expect([u.knacktGerade, u.stelle, u.schloesser.kasten]).toEqual([false, null, weit]);
  });
  it('ein Fehler sperrt kurz wie in der Runde, und danach geht es weiter', () => {
    const u = amKasten(), a = u.stelle!.knack.aufgabe;
    if (a.art !== 'schloss') throw new Error('Zuerst kommt das Schloss.');
    while (zugFuer(u)) u.schritt(DT, STILL);
    u.knacke({ spiel: 'schloss', um: u.zeit });
    expect(u.stelle!.knack.gesperrtBis).toBeGreaterThan(u.zeit);
    expect(u.stelle!.knack.nr).toBe(1);
    while (u.zeit < u.stelle!.knack.gesperrtBis || !zugFuer(u)) u.schritt(DT, STILL);
    u.knacke(zugFuer(u)!);
    expect(u.stelle!.fortschritt).toBeGreaterThan(0);
  });
  it('hört nach 90 Sekunden auf, egal wo man steht', () => {
    const u = new MenschUebung();
    for (let i = 0; i < 100 / DT; i++) u.schritt(DT, STILL);
    expect(u.ausgang).toBe('zeitUm');
    expect(u.zeit).toBeCloseTo(UEBUNGSZEIT, 0);
  });
  it('wer blind herumrennt, springt und auf der Karte tippt, fällt nirgends hinunter und läuft durch keine Wand', () => {
    const zufall = wuerfel(7), u = new MenschUebung(zufall);
    let drueben = false;
    for (let i = 0; i < 89 / DT && !u.ausgang; i++) {
      const w = Math.floor(zufall() * 2 ** 20);
      if (w % 5 === 0) u.tun();
      if (u.knacktGerade) u.knacke(w % 2 ? { spiel: 'pfeile', richtung: RICHTUNGEN[w % 4]! } : { spiel: 'schloss', um: u.zeit });
      drueben ||= u.gang !== null;
      u.schritt(DT, { x: (w % 3) - 0.6, z: ((w >> 4) % 3) - 1, springen: w % 7 === 0 });
      expect(u.figur.y).toBeGreaterThan(-0.01);
      if (!drueben) expect(u.figur.x).toBeLessThan(HAUSWAND);
    }
  });
});

describe('Übung Alien', () => {
  const halte = (u: AlienUebung, x: number, y: number, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: { x, y }, greift: true }); };
  const lass = (u: AlienUebung, sekunden: number): void => { for (let i = 0; i < sekunden / DT; i++) u.schritt(DT, { hand: null, greift: false }); };

  it('geht von Greifen bis Kessel durch', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.8);
    expect(u.aufgabe).toBe('glas');
    halte(u, TISCHGLAS.x, 3, 0.3); lass(u, 1);
    expect(u.opfer.lage).toBe('glas');
    halte(u, TISCH.x, 1.2, 1);
    expect([u.aufgabe, u.tisch.lage]).toEqual(['abstellen', 'gehoben']);
    // Wer darunter war, rennt schon.
    expect(u.heraus).toBeGreaterThan(0);
    lass(u, 0.1);
    expect([u.aufgabe, u.tisch.lage]).toEqual(['busch', 'abgestellt']);
    halte(u, BUSCH.x, 1.2, 1);
    expect([u.aufgabe, u.amKessel]).toEqual(['kessel', false]);
    lass(u, 3);
    expect(u.amKessel).toBe(true);
    for (let i = 0; i < KESSELTIPPS; i++) u.tippeKessel();
    expect(u.ausgang).toBe('geschafft');
  });
  it('mit dem Tisch in der Hand ist die Hand voll: Nichts sonst geht, bis er wieder steht', () => {
    const u = new AlienUebung();
    Object.assign(u, { n: 2 }); u.opfer.lage = 'glas';
    halte(u, TISCH.x, 1.2, 1);
    halte(u, BUSCH.x, 1.2, 2);
    expect([u.aufgabe, u.tisch.lage, u.ertappt]).toEqual(['abstellen', 'gehoben', null]);
    // Abgestellt wird er nie auf dem Glas oder dem Busch.
    expect(u.tisch.x).toBeGreaterThan(BUSCH.x + 1);
  });
  it('neben dem Glas losgelassen: noch einmal greifen, nicht festhängen', () => {
    const u = new AlienUebung();
    halte(u, u.opfer.x, 0.8, 0.8); halte(u, 5, 3, 0.2); lass(u, 1);
    expect(u.aufgabe).toBe('greifen');
    expect(u.opfer.lage).toBe('laeuft');
  });
  it('hört nach 90 Sekunden auf', () => {
    const u = new AlienUebung();
    lass(u, UEBUNGSZEIT + 1);
    expect(u.ausgang).toBe('zeitUm');
  });
});

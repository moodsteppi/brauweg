// @vitest-environment node
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Aktion, Punkt } from '@brauweg/schuhkarton-kern/typen';
import { DT } from '@brauweg/schuhkarton-kern/werte';
import { describe, expect, it } from 'vitest';

import { Spielablauf, type Bild } from './spielablauf';

/** Gerät und echte Runde, dazwischen eine Leitung mit festem Verzug in Takten je Richtung. */
function aufbau(rolle: 'mensch' | 'alien', verzug: number) {
  const runde = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  const sitz = rolle === 'alien' ? 0 : 1;
  const hin: { an: number; a: Aktion }[] = [], her: { an: number; text: string }[] = [];
  let takt = 0;
  const gesendet: Aktion[] = [];
  const ablauf = new Spielablauf((a) => { gesendet.push(a); hin.push({ an: takt + verzug, a }); });
  const weiter = (richtung: Punkt = { x: 0, z: 0 }): Bild | null => {
    takt++;
    ablauf.richtung = () => richtung;
    while (hin[0] && hin[0].an <= takt) runde.handeln(sitz, hin.shift()!.a);
    runde.schritt();
    her.push({ an: takt + verzug, text: JSON.stringify(runde.sichtFuer(sitz)) });
    while (her[0] && her[0].an <= takt) ablauf.empfange(JSON.parse(her.shift()!.text), takt * DT);
    // Eine Spur mehr als ein Takt, damit Rundung nicht mal null und mal zwei Schritte ergibt.
    return ablauf.bild(takt * DT + 1e-6 * takt);
  };
  return { runde, ablauf, weiter, gesendet };
}

describe('Vorhersage der eigenen Figur', () => {
  it('läuft sofort los, lange bevor der Server davon weiß', () => {
    const { runde, weiter } = aufbau('mensch', 4);
    for (let i = 0; i < 20; i++) weiter();
    const start = { x: runde.welt.menschen[0]!.x };
    const nach = [weiter({ x: 1, z: 0 }), weiter({ x: 1, z: 0 }), weiter({ x: 1, z: 0 })].at(-1)!;
    expect(runde.welt.menschen[0]!.x).toBe(start.x);
    expect(nach.eigen!.x).toBeGreaterThan(start.x + 0.1);
  });

  it('kommt genau dort an, wo der Server sie hat, auch an Wänden entlang', () => {
    const { runde, weiter } = aufbau('mensch', 3);
    for (let i = 0; i < 20; i++) weiter();
    const wege: Punkt[] = [{ x: 1, z: 0 }, { x: 0.6, z: 0.8 }, { x: -1, z: 0 }, { x: 0, z: -1 }];
    for (const w of wege) for (let i = 0; i < 45; i++) weiter(w);
    let bild: Bild | null = null;
    for (let i = 0; i < 40; i++) bild = weiter();
    const f = runde.welt.menschen[0]!;
    expect(bild!.eigen!.x).toBeCloseTo(f.x, 3);
    expect(bild!.eigen!.z).toBeCloseTo(f.z, 3);
  });

  it('ruckelt beim Laufen nicht: kein Bild springt weiter als ein Schritt', () => {
    const { weiter } = aufbau('mensch', 3);
    for (let i = 0; i < 20; i++) weiter();
    let alt = weiter()!.eigen!;
    for (let i = 0; i < 120; i++) {
      const w = i / 15;
      const neu = weiter({ x: Math.cos(w), z: Math.sin(w) })!.eigen!;
      expect(Math.hypot(neu.x - alt.x, neu.z - alt.z)).toBeLessThan(2.4 * DT + 0.03);
      alt = neu;
    }
  });

  it('meldet Stillstand einmal und schweigt dann', () => {
    const { weiter, gesendet } = aufbau('mensch', 1);
    for (let i = 0; i < 10; i++) weiter();
    expect(gesendet).toHaveLength(0);
    for (let i = 0; i < 5; i++) weiter({ x: 1, z: 0 });
    const n = gesendet.length;
    for (let i = 0; i < 20; i++) weiter();
    expect(gesendet).toHaveLength(n + 1);
    expect(gesendet.at(-1)).toMatchObject({ art: 'laufen', x: 0, z: 0 });
  });

  it('übernimmt einen Ortswechsel durch den Server sofort', () => {
    const { runde, weiter } = aufbau('mensch', 1);
    for (let i = 0; i < 10; i++) weiter();
    Object.assign(runde.welt.menschen[0]!, { ort: 'tisch', x: 12, z: 9, y: 0 });
    let bild: Bild | null = null;
    for (let i = 0; i < 4; i++) bild = weiter();
    expect(bild!.eigen).toMatchObject({ x: 12, z: 9 });
  });
});

describe('Hand des eigenen Alien', () => {
  it('folgt dem Finger ohne Umweg und endet beim Ziel des Servers', () => {
    const { runde, ablauf, weiter } = aufbau('alien', 3);
    for (let i = 0; i < 10; i++) weiter();
    const vorher = weiter()!.alien!.hand;
    ablauf.hand.fuehre({ x: 5, y: 2, z: 1 }, true);
    const gleich = weiter()!.alien!.hand;
    expect(Math.hypot(gleich.x - vorher.x, gleich.y - vorher.y, gleich.z - vorher.z)).toBeGreaterThan(0.3);
    for (let i = 0; i < 60; i++) weiter();
    expect(ablauf.hand.hand).toMatchObject({ x: 5, y: 2, z: 1 });
    expect(runde.welt.alien.hand.x).toBeCloseTo(5, 3);
    expect(runde.welt.alien.greift).toBe(true);
    ablauf.hand.loslassen();
    for (let i = 0; i < 6; i++) weiter();
    expect(runde.welt.alien.greift).toBe(false);
  });

  it('dreht das Haus sofort und sagt es dem Server', () => {
    const { runde, ablauf, weiter } = aufbau('alien', 2);
    for (let i = 0; i < 10; i++) weiter();
    ablauf.drehen(0.4);
    expect(weiter()!.alien!.drehung).toBeCloseTo(0.4, 6);
    for (let i = 0; i < 6; i++) weiter();
    expect(runde.welt.alien.drehung).toBeCloseTo(0.4, 6);
  });
});

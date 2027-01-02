import { DINGE, festmacher, HOCHPLATTEN, KARTON, LACHEN, MOEBEL, SCHNEE, STATIONEN, TIEFE, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BECKEN, RIFFSIMS, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { ANLAUF, FAHRLINIE, PFUETZE, SCHANZE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { AMEISENHUEGEL, AUSGUCK, HOEHLE, TUEMPEL, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { HINDERNISSE, imWasser, TUNNELLUKE, VERBINDUNG, type HindernisArt } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import type { DingArt, Flaeche } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { TEPPICH } from '../modelle/formen';
import { UNTERGRUENDE } from './schritte';
import { griffBei, untergrundBei } from './untergrund';

const fest = festmacher()({ dinge: DINGE.map((d) => ({ nr: d.nr, lage: 'steht', x: d.x, z: d.z, winkel: 0 }))} as never);
const bei = (x: number, z: number, y = 0, nass = false) => untergrundBei({ x, y, z }, { fest, nass });
const auf = (f: Flaeche): ReturnType<typeof bei> => bei(f.x, f.z, f.y);
const moebel = (art: MoebelArt): Flaeche => MOEBEL.find((m) => m.art === art)!;
const ding = (art: DingArt) => DINGE.find((d) => d.art === art)!;

describe('Untergrund', () => {
  it('die Räume haben ihren Boden: Teppich im Schlafzimmer, Fliesen in der Küche, Dielen im Flur und um den Wohnzimmerteppich', () => {
    expect(bei((TEPPICH.x0 + TEPPICH.x1) / 2, (TEPPICH.z0 + TEPPICH.z1) / 2)).toBe('teppich');
    expect(bei(TEPPICH.x1 + 1, (TEPPICH.z0 + TEPPICH.z1) / 2)).toBe('holz');
    expect(bei(STATIONEN.rohr.x, STATIONEN.rohr.z)).toBe('stein');
  });
  it('im Heizraum, im Spinnentunnel und in der Luke dazwischen klingt es nach Stein, oben auf dem Kessel nach Blech', () => {
    const quer = (VERBINDUNG.z0 + VERBINDUNG.z1) / 2, luke = (TUNNELLUKE.von + TUNNELLUKE.bis) / 2;
    expect([bei(HEIZRAUM.x0 + 2, HEIZRAUM.z0 + 1.5), bei(luke, (HEIZRAUM.z1 + VERBINDUNG.z0) / 2), bei(VERBINDUNG.x0 + 0.5, quer), bei(VERBINDUNG.x1 - 0.5, quer)]).toEqual(['stein', 'stein', 'stein', 'stein']);
    expect(bei((KESSEL.x0 + KESSEL.x1) / 2, (KESSEL.z0 + KESSEL.z1) / 2, KESSEL.hoch)).toBe('blech');
  });
  it('bei den Becken ist gefliest, und obenauf klingt es hart wie Glas', () => {
    expect(bei(TERRARIENRAUM.x0 + 12, BECKEN.z0 - 1.6)).toBe('stein');
    expect([auf(moebel('becken')), auf(moebel('planetenglas')), auf(moebel('sandsack'))]).toEqual(['stein', 'stein', 'stoff']);
  });
  it('im großen Aquarium läuft man auf Sand, auf dem Sims vom Riff auf Stein, auf dem Wrack auf Holz', () => {
    expect(bei(BECKEN.x1 - 2, BECKEN.z0 + 1.5)).toBe('erde');
    expect(bei((RIFFSIMS.x0 + RIFFSIMS.x1) / 2, (RIFFSIMS.z0 + RIFFSIMS.z1) / 2, RIFFSIMS.hoehe)).toBe('stein');
    expect(bei(WRACK.x, WRACK.z, WRACK.hoehe)).toBe('holz');
  });
  it('im großen Terrarium geht man auf Erde, watet durch den Tümpel, und Stamm und Fels klingen nach dem, was sie sind', () => {
    expect([bei(12 + VERSATZ.x, 17.5 + VERSATZ.z, VERSATZ.y), bei(TUEMPEL.x, TUEMPEL.z, VERSATZ.y), bei((HOEHLE.x0 + HOEHLE.x1) / 2, HOEHLE.z0 + 1, VERSATZ.y)]).toEqual(['erde', 'wasser', 'stein']);
    expect([bei(AUSGUCK.x, AUSGUCK.z, AUSGUCK.y), bei(AMEISENHUEGEL.x, AMEISENHUEGEL.z, VERSATZ.y + AMEISENHUEGEL.h)]).toEqual(['holz', 'erde']);
  });
  it('das geplatzte Rohr setzt die Küche rundherum unter Wasser, und nur dort', () => {
    const { x, z } = STATIONEN.rohr;
    expect([bei(x, z, 0, true), bei(x - 3, z, 0, true)]).toEqual(['wasser', 'wasser']);
    expect(bei(x - 8, z, 0, true)).toBe(bei(x - 8, z));
  });
  it('Schnee knirscht, Lachen platschen, das Mehl nicht', () => {
    for (const s of SCHNEE) expect(bei(s.x, s.z)).toBe('schnee');
    const lachen = LACHEN.filter((l) => !fest.some((f) => f.y > 0.05 && Math.abs(f.x - l.x) < f.b / 2 && Math.abs(f.z - l.z) < f.t / 2));
    expect(lachen.length).toBeGreaterThan(0);
    for (const l of lachen) expect(bei(l.x, l.z), `Farbe ${l.farbe}`).toBe(l.farbe === 3 ? 'teppich' : 'wasser');
  });
  it('unter dem Haus ist Erde, im Rohr Blech, im Schuhkarton Pappe', () => {
    expect(bei(30, 20, -TIEFE)).toBe('erde');
    expect(bei(30, 20, ROHREBENE)).toBe('blech');
    expect(bei(KARTON.x0 + 0.6, KARTON.z0 + 0.6)).toBe('pappe');
  });
  it('draußen ist Gras, im Bach Wasser', () => {
    let bach = 0;
    for (let x = -20; x < 100; x += 1) for (let z = -30; z < 80; z += 1) if (imWasser(x, z)) { bach += 1; expect(['wasser', 'holz', 'stein']).toContain(bei(x, z)); }
    expect(bach).toBeGreaterThan(0);
    expect(bei(-6, 20)).toBe('gras');
  });
  it('auf der Autostrecke: Bretter vor und auf der Schanze, dahinter die Pfütze, sonst Rasen', () => {
    expect([bei(ANLAUF.x, ANLAUF.z), bei((SCHANZE.x0 + SCHANZE.x1) / 2, SCHANZE.z, SCHANZE.hoch / 2), bei(PFUETZE.x, PFUETZE.z), bei(FAHRLINIE[2]!.x, FAHRLINIE[2]!.z)]).toEqual(['holz', 'holz', 'wasser', 'gras']);
  });
  it('auf dem Sofa federt Polster, auf dem Kühlschrank scheppert Blech, auf den Büchern Papier, auf dem Tisch Holz', () => {
    expect((['riesensofa', 'riesenbett', 'kuehlschrank', 'buecher', 'schuhkartons', 'riesenzeile'] as const).map((a) => auf(moebel(a)))).toEqual(['stoff', 'stoff', 'blech', 'pappe', 'pappe', 'stein']);
    expect(auf(HOCHPLATTEN.find((h) => h.art === 'esstisch')!)).toBe('holz');
  });
  it('auf dem Hocker steht man auf Holz', () => {
    const h = ding('hocker'), f = fest.filter((x) => Math.hypot(x.x - h.x, x.z - h.z) < 0.5 && x.y > 0.2)[0]!;
    expect(auf(f)).toBe('holz');
  });
  it('kennt jede Fläche, auf der man stehen kann', () => {
    for (const f of fest) expect(UNTERGRUENDE, f.id).toContain(auf(f));
  });
});

describe('Griffe', () => {
  const an = (art: HindernisArt) => { const h = HINDERNISSE.find((x) => x.art === art)!; return griffBei({ x: h.x + h.b / 2 + 0.3, y: h.y / 2, z: h.z }); };
  it('Ranken rascheln, der Holzstoß nicht', () => {
    expect(an('rankhecke')).toBe('klettern');
    expect(an('holzstoss')).toBe('klettern_holz');
  });
  it('am Sofa hält man sich an Stoff fest, am Regal an Holz', () => {
    const s = moebel('riesensofa');
    expect(griffBei({ x: s.x + s.b / 2 + 0.2, y: s.y - 1, z: s.z })).toBe('klettern_stoff');
    expect(griffBei({ x: 30, y: 0, z: 25 })).toBe('klettern_holz');
  });
});

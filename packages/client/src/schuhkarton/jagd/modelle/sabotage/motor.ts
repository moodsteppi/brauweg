/**
 * Der Motor vom Raumschiff. Er steht offen im Cockpit und springt am Seilzug an wie ein Rasenmäher: Dreimal reißen, dann schüttelt er sich, qualmt und dröhnt so laut,
 * dass das Alien nichts mehr hört. Außen am Rumpf fliegt dabei die Motorplatte auf (raumschiff.ts): Dahinter glüht und ruckelt seine andere Hälfte, dicker Rauch steigt
 * auf, und Funken springen. Dort zieht das Alien die Stecker. Ist er aus, fällt die Platte zu, und es pufft noch einmal.
 */
import { Matrix4 } from 'three';

import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Abteil } from '../formen';
import { MOTORPLATTE, vorDerPlatte } from '../raumschiff';
import { MOTOR, motorlage, seilgriff, zeiten } from './ablauf';
import type { Maschine } from './maschinen';

const { motor: M } = MASCHINEN, R = Math.PI / 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const ROT = papp('#d9583f', 1.5), STAHL = papp('#a9b3bd'), DUNKEL = papp('#4b4458', 1.3);
/** Vorn sitzt das Gehäuse, aus dem das Seil kommt; der Auspuff schaut hinten links heraus. */
const TROMMEL = { y: 0.75, z: 0.7, r: 0.32 } as const, AUSPUFF = { x: -0.72, y: 1.62, z: -0.42 } as const, WOLKEN = 3;
/** Außen: so viele dicke Wolken, so weit klappt die Platte hoch (Bogenmaß), so schnell geht sie auf und zu, und so lange pufft es danach (Sekunden). */
const QUALM = 9, PLATTE = { weit: 2.2, auf: 0.42, zu: 0.34, pufft: 1.1 } as const, FUNKEN = 3, GLUT = '#ff8a3c';
const zacken = (n: number, r0: number, r1: number): P2[] => Array.from({ length: n * 2 }, (_, i): P2 => { const w = (i / n) * Math.PI, r = i % 2 ? r0 : i % 4 ? r1 * 0.72 : r1; return [Math.cos(w) * r, Math.sin(w) * r]; });

/** Im Film fliegt die Platte auf, sobald er richtig läuft. */
const AUFGEFLOGEN = zeiten(MOTOR).trifft - 0.05;

export function baueMotor({ k }: Abteil): Maschine {
  const block = k.gelenk('sabotage-motor-block'), rad = k.gelenk('sabotage-motor-rad'), griff = k.gelenk('sabotage-motor-griff'), seil = k.gelenk('sabotage-motor-seil'), schein = k.gelenk('sabotage-motor-schein');
  const wolken = Array.from({ length: WOLKEN }, (_, i) => k.gelenk(`sabotage-motor-rauch-${i}`));
  k.an(block, () => k.stueck(() => {
    k.drehkoerper([[0.82, 0], [0.85, 0.16], [0.66, 0.26], [0.62, 0.95], [0.74, 1.04], [0.74, 1.18], [0.4, 1.26], [0, 1.27]], 16, ROT);
    for (const y of [0.36, 0.52, 0.68, 0.84]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.6, 0], [0.74, 0.01], [0.74, 0.07], [0.6, 0.08]], 16, STAHL));
    // Drei Bolzen am Fuß, ein Schild, das keiner lesen kann, und ein leuchtendes Fenster in den Kern.
    for (let i = 0; i < 6; i++) { const w = (i / 6) * 2 * Math.PI + 0.3; k.bei(lage(Math.cos(w) * 0.75, 0.17, Math.sin(w) * 0.75), () => k.drehkoerper([[0.07, 0], [0.07, 0.08], [0, 0.09]], 6, STAHL)); }
    k.bei(lage(0.64, 0.62, 0.1, R), () => { k.bei(lage(0, 0, 0.1), () => { k.blatt(kreis(0.3, 14), DUNKEL); k.blatt(kreis(0.21, 12), { farbe: '#7df0d2', linie: 0.9, licht: [0.5, 1] }, [], 0.008); }); });
    k.bei(lage(0, TROMMEL.y, 0.44, 0, R), () => k.drehkoerper([[TROMMEL.r, 0], [TROMMEL.r, 0.22], [TROMMEL.r * 0.6, 0.27], [0, 0.27]], 14, papp(FARBE.senf, 1.4)));
    k.schlauch([[-0.5, 0.9, -0.3], [-0.72, 1.05, -0.42], [AUSPUFF.x, 1.3, AUSPUFF.z], [AUSPUFF.x, AUSPUFF.y, AUSPUFF.z]], (t) => 0.1 + 0.04 * t, 8, DUNKEL);
    k.schlauch([[0.5, 1.02, -0.36], [0.74, 1.2, -0.5], [0.86, 0.8, -0.56], [0.78, 0.2, -0.52]], 0.07, 6, papp('#6fd6d0', 1));
  }));
  k.an(rad, () => {
    k.drehkoerper([[0.14, 0], [0.16, 0.1], [0, 0.13]], 8, STAHL);
    for (let i = 0; i < 5; i++) k.bei(lage(0, 0.05, 0, (i / 5) * 2 * Math.PI), () => k.bei(lage(0.12, 0, 0, 0, -R + 0.32), () => k.platte([[0, -0.09], [0.5, -0.16], [0.56, 0.05], [0.48, 0.14], [0, 0.07]] as P2[], 0.03, papp(i ? FARBE.creme : FARBE.senf, 1.2), papp(FARBE.creme), STAHL)));
  });
  k.an(griff, () => { k.bei(lage(-0.2, 0, 0, 0, 0, -R), () => k.drehkoerper([[0.055, 0], [0.07, 0.03], [0.055, 0.2], [0.07, 0.37], [0.055, 0.4]], 8, DUNKEL)); k.bei(lage(0, -0.05, -0.05), () => k.quader(0.1, 0.1, 0.1, ROT)); });
  // Ein Meter Seil in Blickrichtung; gestreckt wird es beim Ziehen.
  k.an(seil, () => k.schlauch([[0, 0, 0], [0, 0, 1]], 0.022, 5, papp(FARBE.creme, 0.7)));
  k.an(schein, () => k.bei(amBoden(0, 0, 0), () => k.fleck(FLECK.schein, 3.6, 3.6, '#7df0d2', 0.45, 0.8)));
  for (const [i, w] of wolken.entries()) k.an(w, () => { k.kugel(0.42, 8, { farbe: i % 2 ? '#d8d3e2' : '#c2bccf', muster: 'papier', linie: 1.2 }, 0.36); });

  const platte = k.gelenk('motorplatte'), aussen = k.gelenk('motor-aussen'), glut = k.gelenk('motor-glut');
  const qualm = Array.from({ length: QUALM }, (_, i) => k.gelenk(`motor-qualm-${i}`)), funken = Array.from({ length: FUNKEN }, (_, i) => k.gelenk(`motor-funke-${i}`));
  const { breit, hoch } = MOTORPLATTE, schacht = vorDerPlatte(), scharnier = schacht.clone().multiply(lage(0, hoch / 2 + 0.12, 0.03)), senkrecht = schacht.clone().multiply(lage(0, 0, 0, 0, MOTORPLATTE.lehnt));
  k.an(platte, () => {
    // Um das Scharnier gebaut, das oben sitzt. Innen ist sie verrußt.
    const b = breit + 0.24, hh = hoch + 0.24, umriss: P2[] = [[-b / 2, 0], [-b / 2, -hh + 0.2], [-b / 2 + 0.2, -hh], [b / 2 - 0.2, -hh], [b / 2, -hh + 0.2], [b / 2, 0]];
    k.bei(lage(0, 0, 0.1), () => k.platte(umriss.slice().reverse(), 0.1, papp('#b9b1c9', 1.5), papp('#5a5262', 1.3), STAHL));
    k.bei(lage(0, 0, 0.108), () => {
      for (let i = 0; i < 4; i++) k.bei(lage(0.68, -0.38 - i * 0.22, 0), () => k.blatt(kasten(1.3, 0.1), { farbe: '#4b4458' }));
      k.bei(lage(-0.9, -0.74, 0), () => { k.blatt(kreis(0.42, 18), { farbe: '#e9bb3c', muster: 'stift', linie: 1.5 }); k.blatt([[-0.08, -0.26], [0.2, 0.06], [0.03, 0.06], [0.1, 0.3], [-0.2, -0.02], [-0.02, -0.02]], { farbe: '#3b3444' }, [], 0.008); });
      for (const x of [-b / 2 + 0.16, b / 2 - 0.16]) for (const y of [-0.14, -hh + 0.22]) k.bei(lage(x, y, 0), () => k.blatt(kreis(0.07, 6), { farbe: '#5f5873' }));
    });
    k.bei(lage(0, -hh / 2, -0.012, Math.PI), () => { k.fleck(FLECK.rund, 1.5, 0.6, '#1f1a28', 0.6, 0.6); });
    for (const x of [-1.2, 1.2]) k.bei(lage(x - 0.2, 0, 0.05, 0, 0, -R), () => k.drehkoerper([[0.08, 0], [0.08, 0.4]], 8, STAHL));
    k.bei(lage(0, -hh + 0.16, 0.14), () => k.quader(0.7, 0.1, 0.12, DUNKEL));
  });
  k.an(aussen, () => {
    // Drei Zylinder mit Rippen auf einem glühenden Block; der Ursprung ist die Mitte der Öffnung.
    k.bei(lage(0, -0.02, -0.52), () => k.quader(2.8, 0.52, 0.3, ROT));
    for (const [i, x] of [-0.9, 0, 0.9].entries()) k.bei(lage(x, 0.28, -0.46, 0, R - 0.5), () => { k.drehkoerper([[0.3, -0.2], [0.3, 0.42], [0.2, 0.48], [0, 0.5]], 12, i === 1 ? papp(FARBE.senf, 1.4) : STAHL); for (const y of [0, 0.14, 0.28]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.3, 0], [0.38, 0.01], [0.38, 0.05], [0.3, 0.06]], 12, DUNKEL)); });
    for (const x of [-0.45, 0.45]) k.bei(lage(x, 0.2, -0.36), () => { k.blatt(kasten(0.34, 0.5), { farbe: GLUT, linie: 1.2, licht: [0.7, 1] }); k.blatt(kasten(0.18, 0.34), { farbe: '#fff0b0', licht: [0.9, 1] }, [], 0.006); });
  });
  k.an(glut, () => { k.bei(lage(0, 0.15, -0.02), () => k.fleck(FLECK.schein, 2.0, 0.9, GLUT, 0.6, 0.8)); k.bei(lage(0, 0.2, 0.5), () => k.fleck(FLECK.schein, 2.9, 1.8, GLUT, 0.2, 0.36)); });
  for (const [i, w] of qualm.entries()) k.an(w, () => { const a: Anstrich = { farbe: ['#8f879a', '#a9a1b3', '#766e82'][i % 3]!, muster: 'papier', linie: 1.3 }; for (const [x, y, z, r] of [[0, 0, 0, 0.5], [0.42, -0.1, 0.1, 0.34], [-0.34, 0.12, 0.14, 0.38]] as const) k.bei(lage(x, y, z), () => k.kugel(r, 9, a, r * 0.9)); });
  for (const f of funken) k.an(f, () => { k.blatt(zacken(6, 0.1, 0.4), { farbe: '#fff3b0', linie: 1, licht: [1, 1] }); k.fleck(FLECK.schein, 0.8, 0.8, '#ffd98a', 0.5, 0.8); });

  const m = new Matrix4(), hier = lage(M.x, M.unten, M.z), null0 = new Matrix4().makeScale(0, 0, 0);
  /** Seit wann die Platte auf oder zu ist. Beim ersten Bild steht sie schon, wo sie hingehört. */
  let offen: boolean | null = null, seit = -9;
  /** Wann er zuletzt lief: Danach trudelt er aus. */
  let lief = -9;
  const saeule = { x: M.x, z: M.z, weit: M.radius + 0.4, oben: M.oben + 0.6 }, da = { x: scharnier.elements[12]!, z: scharnier.elements[14]!, weit: 2.8, oben: 5.4 };
  let pufft = false;
  function draussen(auf: boolean, uhr: number, b: number, rauch: number): void {
    if (offen !== auf) { if (offen !== null) seit = uhr; offen = auf; }
    const u = uhr - seit, hin = auf ? Math.min(1, u / PLATTE.auf) : 1 - Math.min(1, u / PLATTE.zu) ** 2;
    // Auf schwingt sie über und federt nach, zu prallt sie einmal ab.
    const nach = auf ? 0.3 * Math.exp(-u * 4) * Math.sin(u * 15) * hin : u > PLATTE.zu ? 0.16 * Math.exp(-(u - PLATTE.zu) * 9) * Math.abs(Math.sin((u - PLATTE.zu) * 16)) : 0;
    pufft = !auf && u < PLATTE.pufft && seit > 0;
    platte.matrix.copy(scharnier).multiply(lage(0, 0, 0, 0, -(PLATTE.weit * hin * (2 - hin) + nach + 0.035 * Math.sin(uhr * 57) * b * hin)));
    aussen.matrix.copy(schacht).multiply(lage(0.035 * b * Math.sin(uhr * 73), 0.04 * b * Math.abs(Math.sin(uhr * 51)), 0.03 * b * Math.sin(uhr * 87), 0, 0, 0.03 * b * Math.sin(uhr * 63)));
    const hell = auf ? b * (0.86 + 0.14 * Math.sin(uhr * 27)) : 0;
    glut.matrix.copy(schacht).multiply(m.makeScale(hell, hell, 1));
    for (const [i, f] of funken.entries()) {
      const takt = uhr * 2.3 + i * 0.37, nr = Math.floor(takt), v = takt % 1;
      if (!auf || b < 0.4 || v > 0.3) { f.matrix.copy(null0); continue; }
      f.matrix.copy(schacht).multiply(lage(Math.sin(nr * 12.9 + i * 4) * 1.5, 0.3 + 0.5 * Math.sin(nr * 7.7 + i) + v * 1.4, 0.05 + v * 1.6, 0, 0, nr * 1.9)).multiply(m.makeScale(1 - v * 2, 1 - v * 2, 1));
    }
    for (const [i, w] of qualm.entries()) {
      if (pufft) {
        // Der letzte Puff kommt ringsum unter der Platte hervor.
        const x = (i / (QUALM - 1) - 0.5) * 2, gross = Math.min(1, u * 9) * (1 - (u / PLATTE.pufft) ** 3) * (0.55 + 0.25 * Math.sin(i * 5));
        w.matrix.copy(schacht).multiply(lage(x * (1.7 + u * 0.8), -0.5 + (i % 3) * 0.55 + u * (0.7 + 0.3 * (i % 2)), 0.25 + Math.sqrt(u) * 0.7, i)).multiply(m.makeScale(gross, gross, gross));
        continue;
      }
      const v = (uhr * 0.4 + i / QUALM) % 1, gross = auf ? rauch * Math.min(1, v * 5) * (0.5 + 1.3 * v) * (1 - v ** 5) : 0;
      w.matrix.copy(senkrecht).multiply(lage(Math.sin(i * 2.4) * (0.9 + v * 0.7), 0.5 + 5.2 * v, -0.2 - 0.9 * v + 0.3 * Math.sin(v * 6 + i), v * 2 + i)).multiply(m.makeScale(gross, gross, gross));
    }
  }
  return {
    bones: [block, rad, griff, seil, schein, ...wolken, platte, aussen, glut, ...qualm, ...funken],
    saeulen: [[block, saeule], [rad, saeule], [griff, { ...saeule, weit: 1.8 }], [seil, { ...saeule, weit: 1.8 }], [schein, { ...saeule, weit: 3.6 }], ...wolken.map((w) => [w, { ...saeule, weit: 2.6, oben: 6 }] as const), ...[platte, aussen, glut, ...funken].map((b) => [b, da] as const), ...qualm.map((b) => [b, { ...da, weit: 3.4, oben: 9 }] as const)],
    weg: (t, kaputt) => (kaputt || t > 0 ? [] : pufft ? [schein, ...wolken, glut, ...funken] : [schein, ...wolken, glut, ...funken, ...qualm]),
    stelle(t, uhr, kaputt) {
      if (kaputt) lief = uhr;
      const l = motorlage(t, kaputt, uhr, uhr - lief), b = l.bebt, zitter = (tempo: number, weit: number): number => Math.sin(uhr * tempo) * weit * b;
      block.matrix.copy(hier).multiply(lage(zitter(71, 0.028), Math.abs(zitter(53, 0.03)), zitter(83, 0.028), 0, zitter(47, 0.035), zitter(61, 0.035)));
      rad.matrix.copy(block.matrix).multiply(lage(0, 1.28, 0, l.dreh));
      const g = seilgriff(l.seil), ab = M.z + TROMMEL.z;
      griff.matrix.copy(lage(g.x + zitter(67, 0.02), g.y, g.z, 0, 0, 0.3 * l.seil));
      seil.matrix.copy(lage(M.x, M.unten + TROMMEL.y, ab, 0, -Math.atan2(g.y - M.unten - TROMMEL.y, g.z - ab))).multiply(m.makeScale(1, 1, Math.hypot(g.z - ab, g.y - M.unten - TROMMEL.y)));
      const hell = b * (0.85 + 0.15 * Math.sin(uhr * 31));
      schein.matrix.copy(lage(M.x - 0.6, M.unten + 0.044, M.z + 0.9)).multiply(m.makeScale(hell, 1, hell));
      for (const [i, w] of wolken.entries()) {
        const u = (uhr * 0.62 + i / WOLKEN) % 1, gross = l.rauch * Math.min(1, u * 6) * (0.4 + 0.9 * u) * (1 - u ** 4);
        // Kringelt sich nach oben und löst sich auf.
        w.matrix.copy(lage(M.x + AUSPUFF.x - 0.7 * u + 0.16 * Math.sin(u * 7 + i * 2), M.unten + AUSPUFF.y + 0.15 + 2 * u, M.z + AUSPUFF.z - 0.5 * u, u * 3 + i)).multiply(m.makeScale(gross * 0.8, gross * 0.8, gross * 0.8));
      }
      draussen(kaputt || t >= AUFGEFLOGEN, uhr, b, l.rauch);
    },
  };
}

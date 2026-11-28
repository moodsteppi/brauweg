import { it } from 'vitest';

import { botLoestKarte, pruefeKarte } from './karten-pruefen';
import type { Karte } from './karte';
import { type Ereignis, type Partiezustand, neuePartie, schritt, starteLoch } from './physik';
import { TESTBAHN_FLACH, TESTBAHN_HOEHE } from './testbahnen';

function lauf(karte: Karte, x: number, y: number, rx: number, ry: number, kraft: number, takte = 400) {
  const z: Partiezustand = neuePartie({ saat: 1, sitze: 1, botSitze: [], loecher: 1, karten: [karte] });
  starteLoch(z, 0, 0, [karte]);
  const b = z.baelle[0];
  b.x = x;
  b.y = y;
  b.letzteRuheX = x;
  b.letzteRuheY = y;
  const e: Ereignis = { art: 'schlag', takt: 0, sitz: 0, nr: 0, rx, ry, kraft };
  let maxZ = -9;
  let minY = 99;
  let luftTakte = 0;
  const spur: string[] = [];
  for (let t = 0; t < takte; t += 1) {
    schritt(z, t === 0 ? [e] : [], [karte]);
    const k = z.baelle[0];
    if ((k.z ?? 0) > maxZ) maxZ = k.z ?? 0;
    if (k.y < minY) minY = k.y;
    if (k.luft) luftTakte += 1;
    for (const ev of z.letzteEreignisse) if (ev.art === 'landung') spur.push(`landung t${t} y${ev.y.toFixed(2)} st${ev.staerke.toFixed(1)}`);
    if (k.ruht && t > 2) {
      return { t, x: k.x, y: k.y, z: k.z, maxZ, minY, luftTakte, spur, eingelocht: k.eingelocht };
    }
  }
  const k = z.baelle[0];
  return { t: -1, x: k.x, y: k.y, z: k.z, maxZ, minY, luftTakte, spur, eingelocht: k.eingelocht, v: [k.vx, k.vy] };
}

it('Erkundung', () => {
  const aus: string[] = [];
  const zeige = (name: string, r: unknown) => aus.push(`${name}: ${JSON.stringify(r, (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))}`);
  zeige('pruefe', pruefeKarte(TESTBAHN_HOEHE));
  for (const k of [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.8, 1]) {
    zeige(`rampe ${k}`, lauf(TESTBAHN_HOEHE, 7, 22, 0, -1, k));
    zeige(`flach ${k}`, lauf(TESTBAHN_FLACH, 7, 22, 0, -1, k));
  }
  for (const k of [0.2, 0.3, 0.5]) zeige(`stufe von unten ${k}`, lauf(TESTBAHN_HOEHE, 2, 22, 0, -1, k));
  for (const k of [0.1, 0.2, 0.3, 0.5]) zeige(`sturz ${k}`, lauf(TESTBAHN_HOEHE, 7, 14, 0, -1, k));
  for (const k of [0.2, 0.3, 0.4, 0.5, 0.7]) zeige(`schanze ${k}`, lauf(TESTBAHN_HOEHE, 11.5, 15, 0, -1, k));
  for (const k of [0.1, 0.2, 0.3]) zeige(`huegel ${k}`, lauf(TESTBAHN_HOEHE, 3, 9.5, 0, -1, k));
  for (const k of [0.1, 0.2, 0.3]) zeige(`mulde ${k}`, lauf(TESTBAHN_HOEHE, 11, 9.5, 0, -1, k));
  for (const stufe of ['genie', 'experte', 'standard', 'anfaenger'] as const) {
    for (const saat of [1, 2, 3]) zeige(`bot ${stufe} ${saat}`, botLoestKarte(TESTBAHN_HOEHE, stufe, saat));
  }
  // eslint-disable-next-line no-console
  console.log(aus.join('\n'));
});

/**
 * Schwimmen in der Badewanne. Wer hineinfällt, paddelt von selbst und langsam dahin, wohin er lenkt. Mit dem großen Knopf zieht er durch: im selben Takt wie
 * beim Klettern (KLETTERN.zug.takt). Sitzt der Zug, gleitet er schnell und lautlos; geht er daneben, platscht es, und das Alien hört, wo.
 *
 * Reine Rechnung wie alles in bewegung.ts, von dort gerufen. Heraus geht es, indem man auf etwas zu schwimmt: An einer Ranke, dem Badetuch oder den Wattestäbchen
 * klettert man hoch, auf ein Boot zieht man sich hinauf. Der Rand ist zu hoch, außer die Wanne läuft gerade über.
 */
import { kanteBei } from './arena.js';
import { imBecken } from './badmoebel.js';
import { beginneHochzug, freiDaneben, freigeschoben, greife, griffBei, neuerZug, schwinge, type Vorfall } from './bewegung.js';
import type { Badlage, Flaeche, Lauffigur, Punkt } from './typen.js';
import { MENSCH, SCHWIMMEN } from './werte.js';
import { schwimmhoehe } from './wanne.js';

const EPS = 1e-6;

/** Ist sie eben ins Wasser gefallen? Dann schwimmt sie ab jetzt, und der Aufprall am Grund war keiner: Das Wasser fängt jeden auf, auch einen Geschleuderten. */
export function insWasser(f: Lauffigur, { pegel }: Badlage, vorfaelle: Vorfall[]): void {
  if (f.schwimmt || f.gang || f.schlupf || f.hochzug || f.klettert || !imBecken(f.x, f.z) || f.y > schwimmhoehe(pegel) + EPS) return;
  // Kam er in diesem Schritt schon unten an, steht die Fallhöhe nur noch dort.
  const flog = f.liegt > 0;
  let hoehe = f.absprungY - f.y;
  for (let i = vorfaelle.length - 1; i >= 0; i--) { const v = vorfaelle[i]!; if (v.art === 'landung') { hoehe = Math.max(hoehe, v.hoehe); vorfaelle.splice(i, 1); } }
  f.schwimmt = neuerZug();
  f.liegt = 0;
  f.aufrappeln = null;
  f.vx = f.vz = f.vy = 0;
  f.sprungWunsch = 0;
  vorfaelle.push({ art: 'platsch', laut: flog || hoehe > SCHWIMMEN.lautAb, hinein: true });
}

export function schwimmen(f: Lauffigur, lenkung: Punkt, zieht: boolean, fest: readonly Flaeche[], { pegel }: Badlage, dt: number, vorfaelle: Vorfall[]): void {
  const zug = f.schwimmt!, hoch = schwimmhoehe(pegel), { patzer } = zug, von = { x: f.x, z: f.z }, l = Math.hypot(lenkung.x, lenkung.z);
  const mehr = schwinge(zug, zieht, dt, SCHWIMMEN.zug);
  if (zieht && zug.patzer > patzer) vorfaelle.push({ art: 'platsch', laut: true, hinein: false });
  if (l > 0) f.winkel = Math.atan2(lenkung.x, lenkung.z);
  // Wer tief eintaucht oder wessen Wasser steigt, kommt weich nach oben.
  const auf = SCHWIMMEN.auftrieb * dt;
  f.y = Math.abs(hoch - f.y) <= auf ? hoch : f.y + Math.sign(hoch - f.y) * auf;
  const vx = lenkung.x * SCHWIMMEN.tempo * dt + Math.sin(f.winkel) * mehr, vz = lenkung.z * SCHWIMMEN.tempo * dt + Math.cos(f.winkel) * mehr;
  // Auch wer stillhält: Ein Boot, das gegen ihn treibt, schiebt ihn beiseite.
  const n = Math.max(1, Math.ceil(Math.hypot(vx, vz) / 0.1));
  for (let i = 0; i < n; i++) {
    // Geht der Schritt nicht, bleibt er; klemmt ihn ein Boot gegen die Wand, taucht er darunter weg (wie in trage()).
    const p = freigeschoben(f.x + vx / n, f.y, f.z + vz / n, MENSCH.stufeLuft, fest) ?? freigeschoben(f.x, f.y, f.z, MENSCH.stufeLuft, fest) ?? freiDaneben(f, fest);
    if (p) { f.x = p.x; f.z = p.z; }
  }
  f.tempo = Math.hypot(f.x - von.x, f.z - von.z) / dt;
  f.vx = f.vz = f.vy = 0;
  f.sprungWunsch = f.nachsicht = 0;
  f.amBoden = true;
  f.absprungY = f.y;
  f.kanteBis = f.y + SCHWIMMEN.arme;
  if (l === 0) return;
  const richtung = { x: lenkung.x / l, z: lenkung.z / l }, wand = griffBei(f, richtung, fest);
  if (wand) { f.schwimmt = null; greife(f, wand); return; }
  const kante = kanteBei(f, richtung, f.y + MENSCH.stufeLuft, f.kanteBis, fest);
  if (kante) { f.schwimmt = null; beginneHochzug(f, kante.nach); }
}

/** Wer auf einem Boot steht, treibt mit ihm. */
export function treibeMit(f: Lauffigur, { boote }: Badlage, dt: number): void {
  if (!f.amBoden || f.schwimmt) return;
  const b = boote.find((e) => Math.abs(e.y - f.y) < MENSCH.stufe && (e.rund ? Math.hypot(f.x - e.x, f.z - e.z) <= e.b / 2 : Math.abs(f.x - e.x) <= e.b / 2 && Math.abs(f.z - e.z) <= e.t / 2));
  if (b?.treibt) { f.x += b.treibt.x * dt; f.z += b.treibt.z * dt; }
}

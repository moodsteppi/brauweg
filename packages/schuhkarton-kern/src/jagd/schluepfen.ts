/**
 * In ein Versteck hinein und wieder heraus: Das letzte Stück über den Rand geht nicht im Lauf, sondern in einem Satz, und so lange lenkt sie
 * niemand. Ohne das lief man durch die Wand eines Schuhs, als wäre sie nicht da. Ob sie dabei springt, klettert, etwas anhebt oder sich duckt,
 * hängt allein am Ding und steht im Client; hier ist jeder Weg gleich lang und gleich schnell.
 *
 * Gerechnet wird in menschSchritt(), auch auf dem Gerät. Gemeldet wird `schlupf`. Zahlen: SCHLUPF.
 */
import { dingFlaeche, istFrei, klemme, liegtUeber, versteckBei } from './arena.js';
import type { DingStand, Flaeche, Lauffigur, Punkt, Schlupf } from './typen.js';
import { SCHLUPF } from './werte.js';

const grundriss = (dinge: readonly DingStand[], nr: number): Flaeche | null => { const d = dinge[nr]; return d?.lage === 'steht' ? dingFlaeche(nr, d) : null; };

/** Der nächste Punkt, der mindestens `tief` im Inneren liegt. In etwas Schmalem die Mitte. */
function innen(f: Flaeche, p: Punkt, tief: number): Punkt {
  if (f.rund) {
    const d = Math.hypot(p.x - f.x, p.z - f.z), r = Math.max(0, f.b / 2 - tief);
    return d <= r ? p : { x: f.x + ((p.x - f.x) / d) * r, z: f.z + ((p.z - f.z) / d) * r };
  }
  const b = Math.max(0, f.b / 2 - tief), t = Math.max(0, f.t / 2 - tief);
  return { x: klemme(p.x, f.x - b, f.x + b), z: klemme(p.z, f.z - t, f.z + t) };
}

/** Stößt sie auf dem ganzen Weg nirgends an? */
function wegFrei(von: Punkt, nach: Punkt, fest: readonly Flaeche[]): boolean {
  const n = Math.ceil(Math.hypot(nach.x - von.x, nach.z - von.z) / SCHLUPF.probe);
  for (let i = 1; i <= n; i++) if (!istFrei(von.x + ((nach.x - von.x) * i) / n, 0, von.z + ((nach.z - von.z) * i) / n, fest)) return false;
  return true;
}

/**
 * Ginge der nächste Schritt über den Rand eines Verstecks, beginnt hier der Satz hinüber; sonst null. `schritt`: der Weg dieses Takts. Wer nur eine Ecke
 * streift, läuft einfach weiter, und wo kein Platz ist (ein Tischbein, eine Wand gleich dahinter), auch.
 */
export function ansatz(f: Lauffigur, schritt: Punkt, dinge: readonly DingStand[], fest: readonly Flaeche[]): Schlupf | null {
  const l = Math.hypot(schritt.x, schritt.z);
  if (l === 0 || f.y > SCHLUPF.boden) return null;
  const r = { x: schritt.x / l, z: schritt.z / l }, voraus = (weit: number): Punkt => ({ x: f.x + r.x * weit, z: f.z + r.z * weit });
  const raus = f.drin !== null, flaeche = raus ? grundriss(dinge, f.drin!) : null;
  let nach: Punkt, nr: number;
  if (raus) {
    if (!flaeche) return null;
    // Zwei Schritte vor dem Rand: Heraus klettert man von drinnen, nicht von der Kante.
    const ende = voraus(2 * l);
    if (liegtUeber(flaeche, ende.x, ende.z)) return null;
    let rand = 0;
    for (let p = voraus(0); rand < 2 * l && liegtUeber(flaeche, p.x, p.z); p = voraus(rand)) rand += SCHLUPF.probe / 2;
    nach = voraus(rand + SCHLUPF.hinaus);
    nr = f.drin!;
    if (liegtUeber(flaeche, nach.x, nach.z)) return null;
  } else {
    const ende = voraus(l), d = versteckBei(ende.x, 0, ende.z, dinge);
    if (!d) return null;
    nr = d.nr;
    nach = innen(dingFlaeche(nr, d), voraus(l + SCHLUPF.hinein), SCHLUPF.hinein);
  }
  const dx = nach.x - f.x, dz = nach.z - f.z, weit = Math.hypot(dx, dz);
  if (weit < SCHLUPF.probe || (dx * r.x + dz * r.z) / weit < SCHLUPF.gerade || !wegFrei(f, nach, fest)) return null;
  return { ding: nr, raus, von: { x: f.x, z: f.z }, nach: { x: nach.x + 0, z: nach.z + 0 }, tempo: f.tempo, rest: SCHLUPF.dauer, dauer: SCHLUPF.dauer };
}

/**
 * Ein Takt davon. `rest`: was nach diesem Takt noch bleibt. false: Daraus wird nichts, sie läuft ab hier wieder selbst. Das Alien hat das Ding inzwischen in der
 * Hand oder ein anderes mitten in den Weg gestellt.
 */
export function schluepfe(f: Lauffigur, rest: number, dinge: readonly DingStand[], fest: readonly Flaeche[]): boolean {
  // Erst anfassen, dann hinüber.
  const s = f.schlupf!, t = 1 - rest / s.dauer, weit = t * t * (3 - 2 * t);
  const x = s.von.x + (s.nach.x - s.von.x) * weit, z = s.von.z + (s.nach.z - s.von.z) * weit;
  if (!grundriss(dinge, s.ding) || !istFrei(x, 0, z, fest)) { f.schlupf = null; return false; }
  s.rest = rest;
  f.x = x;
  f.z = z;
  f.winkel = Math.atan2(s.nach.x - s.von.x, s.nach.z - s.von.z);
  // Wer angeschlichen kommt, schlüpft auch leise hinein: Die Schallwelle fragt nach dem Tempo.
  f.tempo = s.tempo;
  if (rest > 0) return true;
  f.drin = s.raus ? null : s.ding;
  f.schlupf = null;
  return true;
}

/** Steckt sie in etwas? Auch, wer hineinfällt oder über wen das Alien etwas stellt; am Rand gilt noch, was vorher galt. */
export function drinPruefen(f: Lauffigur, dinge: readonly DingStand[]): void {
  const alt = f.drin === null ? null : grundriss(dinge, f.drin);
  if (f.drin !== null && (!alt || f.y > SCHLUPF.boden || !liegtUeber(alt, f.x, f.z))) f.drin = null;
  if (f.drin !== null || !f.amBoden || f.y > SCHLUPF.boden) return;
  const d = versteckBei(f.x, f.y, f.z, dinge);
  if (!d) return;
  const p = innen(dingFlaeche(d.nr, d), f, SCHLUPF.mitten);
  if (Math.hypot(p.x - f.x, p.z - f.z) < 1e-6) f.drin = d.nr;
}

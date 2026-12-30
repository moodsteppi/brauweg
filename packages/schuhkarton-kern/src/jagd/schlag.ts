/**
 * Der Faustschlag: Die Hand holt aus und haut auf den Boden. Eine Schockwelle wirft alle im Umkreis um, auch wer sich versteckt; Dinge
 * direkt unter der Faust gehen kaputt und bleiben es. Zurück bleibt eine Delle mit Rissen.
 *
 * Aktionen: { art: 'schlag' }, dort, wo die Hand gerade ist, wenn schlagPause 0, die Hand leer und nichts `faustlos` ist. Ein bestellter Griff verfällt.
 *   Nicht getroffen wird, wer unter dem Boden kriecht, hinter einer Mauer ist, im Schuhkarton sitzt oder eben erst herauskam. Im
 *   Mauseloch schützt die Mauer nur vor dem Griff, nicht vor der Welle.
 * Schreibt: alien.schlag (bis zum Einschlag), schlagPause (ab dem Drücken; sie steht, solange das Alien weg ist), schlagBis, griffPause;
 *   dinge (kaputt), krater, Figuren über wirfUm() aus welt.ts, den Flitzer über stosseFlitzer().
 * Meldet: schlagAnlauf, schlag, geworfen. Zahlen: SCHLAG.
 */
import { amHohenVorbei, dingFlaeche, freieSicht, imKarton, obersteFlaeche, untenDrin } from './arena.js';
import { handFrei, istUm, pause, stoert, zaehle } from './alien-hand.js';
import { unerreichbar } from './bewegung.js';
import { stosseFlitzer } from './flitzer.js';
import { istWeg } from './sicht.js';
import type { Aktion, Kontext, Mensch, Punkt, Punkt3, Rechteck, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { wirfUm } from './welt.js';
import { ALIEN, SCHLAG } from './werte.js';

/** Vom Punkt bis zum Rand des Grundrisses; darin 0. */
const bisRand = (p: Punkt, f: Rechteck): number => Math.hypot(Math.max(0, Math.abs(p.x - f.x) - f.b / 2), Math.max(0, Math.abs(p.z - f.z) - f.t / 2));

/** Was unter der Faust liegt, ist Kleinholz. Liefert, was es traf. */
function zertruemmere(welt: Welt, ort: Punkt3): number[] {
  const dinge: number[] = [];
  for (const d of welt.dinge) {
    if (d.lage !== 'steht' || bisRand(ort, dingFlaeche(d.nr, d)) > SCHLAG.bruch) continue;
    Object.assign(d, { lage: 'kaputt', von: { x: d.x, z: d.z }, seit: welt.zeit });
    dinge.push(d.nr);
  }
  return dinge;
}

/** Nicht im Karton, unter dem Boden, in einem Durchgang oder in der Hand. */
export const laesstSichUmwerfen = (welt: Pick<Welt, 'zeit'>, f: Mensch): boolean =>
  f.ort === 'haus' && !unerreichbar(f) && !f.gang && !untenDrin(f.y) && !imKarton(f) && welt.zeit >= f.unangreifbarBis;

function einschlag(k: Kontext, ort: Punkt3): void {
  const { welt } = k, dinge = zertruemmere(welt, ort);
  // Erst jetzt messen: Die Delle ist im Boden, nicht in der Luft, wo eben noch die Tischplatte war.
  const y = obersteFlaeche(ort.x, ort.z, k.fest, ort.y)?.y ?? 0;
  welt.krater.push({ x: ort.x, y, z: ort.z, um: welt.zeit });
  k.melde({ art: 'schlag', dinge, x: ort.x, y, z: ort.z });
  for (const f of welt.menschen) {
    if (!laesstSichUmwerfen(welt, f) || !freieSicht(ort, f)) continue;
    const d = Math.hypot(f.x - ort.x, f.z - ort.z);
    if (d > SCHLAG.umkreis) continue;
    k.melde({ art: 'geworfen', mensch: f.id, x: f.x, y: f.y, z: f.z });
    wirfUm(f, ort, 1 - d / SCHLAG.umkreis);
  }
  // Danach: Wer darin saß, ist eben hinausgeflogen.
  stosseFlitzer(welt, ort);
}

export const schlag: RegelteilFabrik = () => ({
  name: 'schlag',
  start(_k: Kontext): void {},
  schritt(k: Kontext, dt: number): void {
    const { welt } = k, a = welt.alien;
    // Solange das Alien weg ist, steht sie: Sonst wäre sie nach jeder Reparatur um.
    if (!istWeg(welt)) a.schlagPause = zaehle(a.schlagPause, dt);
    if (!a.schlag || !istUm(welt, a.schlag.seit, a.schlag.dauer)) return;
    const { x, y, z } = a.schlag;
    a.schlag = null;
    a.schlagBis = welt.zeit + SCHLAG.geste;
    a.griffPause = Math.max(a.griffPause, SCHLAG.griffPause);
    einschlag(k, { x, y, z });
  },
  handeln(k: Kontext, _sitz: number, aktion: Aktion): boolean {
    const { welt } = k, a = welt.alien;
    if (aktion.art !== 'schlag' || a.schlagPause > 0 || !handFrei(welt) || stoert(welt, 'faustlos')) return false;
    // Mitten über einer Mauer gedrückt: Sie landet daneben auf dem Boden.
    const { x, z } = amHohenVorbei(a.hand), y = obersteFlaeche(x, z, k.fest, a.hand.y - ALIEN.luft)?.y ?? 0;
    a.griff = null;
    a.schlag = { x, y, z, seit: welt.zeit, dauer: SCHLAG.anlauf };
    a.schlagPause = pause(welt, SCHLAG.pause);
    k.melde({ art: 'schlagAnlauf', dauer: SCHLAG.anlauf, x, y, z });
    return true;
  },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});

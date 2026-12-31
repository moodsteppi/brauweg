/**
 * Der Fehlstart: Läuft der Motor vom Raumschiff in einer Runde zum zweiten Mal, springt nicht nur er an. Das Schiff stottert, zündet, hebt ab, kracht ins Rolltor der Garage
 * und fällt auf seinen Platz zurück. Danach ist es hin, und im Tor bleibt ein Loch, durch das ein Papierflugzeug passt (LOCH in fliegerplatz.ts).
 *
 * Das Schiff steht danach auf denselben Beinen wie vorher: Wo man gehen konnte, kann man es noch, und in FEST ändert sich nichts. Solange es unterwegs ist, fegt es darum
 *   jeden fort, der darin, darunter oder in seiner Bahn ist, wie nach einem Wurf: benommen, aber nicht verloren. Wer im Schiff war, fällt vorher durch die Luke.
 * Ob das Dach offen ist, spielt keine Rolle: Das Schiff fliegt darunter.
 * Ein drittes Mal gibt es nicht (STREICH.motor). Den Motor abstellen muss das Alien wie immer, aber erst, wenn das Schiff wieder liegt (pflicht.ts fragt `unterwegs`).
 *
 * Schreibt: welt.flieger.fehlstarts/start/loch, Luftweg.loch, und wen es fortfegt. Meldet: fehlstart, wenn es stottert, loch beim Aufprall, absturz für ein Flugzeug in der Bahn.
 */
import { DURCHGAENGE, RAUMSCHIFF } from './arena.js';
import { LOCH } from './fliegerplatz.js';
import type { Aktion, Fliegerstand, Kontext, Mensch, Punkt, RegelteilFabrik, Teilsicht } from './typen.js';
import { schleudere, versetze } from './welt.js';
import { FEHLSTART, FLIEGER, STURZ } from './werte.js';

const EPS = 1e-6, LUKE = DURCHGAENGE.find((d) => d.art === 'schiffsluke')!;

/** Ist das Schiff gerade nicht auf seinem Platz? */
export const unterwegs = ({ start }: Pick<Fliegerstand, 'start'>, zeit: number): boolean => start !== null && zeit - start < FEHLSTART.liegt - EPS;

/** Wie weit jemand von der Bahn zwischen Schiff und Tor weg ist, und wohin es ihn davon wegdrückt. */
function neben({ x, z }: Punkt): { weit: number; weg: Punkt } {
  const dx = LOCH.x - RAUMSCHIFF.x, dz = LOCH.z - RAUMSCHIFF.z, l = Math.hypot(dx, dz), a = Math.min(1, Math.max(0, ((x - RAUMSCHIFF.x) * dx + (z - RAUMSCHIFF.z) * dz) / (l * l)));
  const qx = x - RAUMSCHIFF.x - a * dx, qz = z - RAUMSCHIFF.z - a * dz, weit = Math.hypot(qx, qz), seite = qx * dz - qz * dx < 0 ? -1 : 1;
  return { weit, weg: { x: (seite * dz) / l, z: (-seite * dx) / l } };
}

function fege(k: Kontext, f: Mensch, seit: number): void {
  const { wurf, bahn } = FEHLSTART, dx = f.x - RAUMSCHIFF.x, dz = f.z - RAUMSCHIFF.z, d = Math.hypot(dx, dz);
  if (f.y < RAUMSCHIFF.haube.bis && d < RAUMSCHIFF.radius) {
    const drin = f.y > RAUMSCHIFF.unten - 0.1;
    // Durch die Luke hinaus, und zu der Seite, an der sie liegt: Dort ist Platz. Mehrere fliegen auseinander.
    const w = drin || d < 0.3 ? Math.atan2(RAUMSCHIFF.luke.x - RAUMSCHIFF.x, RAUMSCHIFF.luke.z - RAUMSCHIFF.z) + ((f.id % 3) - 1) * wurf.faecher : Math.atan2(dx, dz);
    if (drin || f.gang?.nr === LUKE.nr) versetze(f, { ...RAUMSCHIFF.luke, y: 0.4 });
    schleudere(f, { x: Math.sin(w) * wurf.tempo, y: wurf.hoch, z: Math.cos(w) * wurf.tempo }, wurf.liegen);
    return;
  }
  // Weiter oben ist es erst im Weg, wenn es losgeschossen ist, und nur bis zum Tor.
  if (seit < FEHLSTART.schiesst || seit > FEHLSTART.kracht || f.y < bahn.unten) return;
  const { weit, weg } = neben(f);
  if (weit > bahn.breit) return;
  if (f.luftweg?.art === 'flug') k.melde({ art: 'absturz', mensch: f.id, wucht: wurf.tempo, wand: weg, x: f.x, y: f.y, z: f.z });
  schleudere(f, { x: weg.x * wurf.tempo, y: wurf.hoch, z: weg.z * wurf.tempo }, STURZ.liegen);
}

export const fehlstart: RegelteilFabrik = () => {
  let gelesen = 0;

  function lief(k: Kontext): void {
    const { flieger: s, zeit } = k.welt;
    s.fehlstarts++;
    if (s.fehlstarts < FLIEGER.fehlstarts || s.start !== null) return;
    s.start = zeit;
    k.melde({ art: 'fehlstart', x: RAUMSCHIFF.x, y: RAUMSCHIFF.unten, z: RAUMSCHIFF.z });
  }
  function kracht(k: Kontext): void {
    const { flieger: s, zeit, menschen } = k.welt;
    s.loch = zeit;
    k.melde({ art: 'loch', x: LOCH.x, y: LOCH.y, z: LOCH.z });
    // Wer gerade fliegt, darf gleich hindurch.
    for (const f of menschen) if (f.luftweg?.art === 'flug') f.luftweg.loch = true;
  }

  return {
    name: 'fehlstart',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      for (const e of k.ereignisseSeit(gelesen)) if (e.art === 'panne' && e.spiel === 'motor') lief(k);
      gelesen = k.letztesEreignis;
      const { flieger: s, zeit, menschen } = k.welt;
      if (s.start === null || !unterwegs(s, zeit)) return;
      const seit = zeit - s.start + EPS;
      // Erst stottert es nur: Wer es hört, kann noch hinaus.
      if (seit >= FEHLSTART.zuendet) for (const f of menschen) if (f.ort === 'haus' && f.zustand !== 'geworfen' && f.liegt <= 0) fege(k, f, seit);
      if (s.loch === null && seit >= FEHLSTART.kracht) kracht(k);
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    // Der Stand steht in Sicht.flieger, für alle gleich, auch für jemanden, der erst danach dazukommt.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

/**
 * Klopfen: Wer in der Nähe steht, ist kurz benommen, auch direkt unter der Platte.
 *
 * Aktionen: { art: 'klopfen' }, dort, wo die Hand gerade ist, wenn klopfPause 0 und die Hand frei ist. Nach dem kurzen Anlauf
 *   trifft der Schlag die Ebene darunter (Boden, Plattform oder Sims; Möbel geben ihn weiter):
 *   - alle im Umkreis, die auf dieser Ebene oder auf etwas darauf stehen;
 *   - alle im Umkreis genau unter der getroffenen Platte;
 *   - alle, die an etwas hängen, das auf dieser Ebene steht oder an ihr lehnt. Sie fallen.
 *   Ein Pappdach im Umkreis hält für alle darunter den Schlag aus und ist dann weg.
 * Schreibt: alien.klopft (bis zum Schlag), alien.klopfPause (ab dem Drücken; sie steht, solange das Alien weg ist), Figuren
 *   über betaeuben() aus welt.ts.
 * Meldet: geklopft, bauwerkAbgerissen (Dach, über reisseAb()). Geblendet bricht der Anlauf ab. Zahlen: KLOPFEN.
 */
import { abstandZu, handFrei, istUm, zaehle } from './alien-hand.js';
import { BAUMASS, BODEN, KLETTERSTELLEN, PLATTFORMEN, SIMS, grundriss, hoeheAuf, liegtUeber, obersteFlaeche } from './arena.js';
import { reisseAb } from './bauwerke.js';
import { umfeldFuer, wirdGefuehrt } from './bewegung.js';
import { istGeblendet, istWeg } from './sicht.js';
import type { Aktion, Bauwerk, Flaeche, Kontext, Kletterstelle, Mensch, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { beweglicheFlaechen, betaeuben } from './welt.js';
import { KLOPFEN } from './werte.js';

const EPS = 1e-3;
const EBENEN: readonly Flaeche[] = [BODEN, ...PLATTFORMEN, ...SIMS];

/** Die höchste Ebene unter diesem Punkt. */
const ebeneUnter = (p: Punkt, y = Infinity): Flaeche | null =>
  EBENEN.reduce<Flaeche | null>((b, e) => (liegtUeber(e, p.x, p.z) && e.y <= y + EPS && (!b || e.y > b.y) ? e : b), null);
/** Die Ebene direkt über dem Kopf. */
const ebeneUeber = (p: Punkt3): Flaeche | null =>
  EBENEN.reduce<Flaeche | null>((b, e) => (liegtUeber(e, p.x, p.z) && e.y > p.y + EPS && (!b || e.y < b.y) ? e : b), null);

/** Spürt man an diesem Ort einen Schlag auf diese Ebene? Der Abstand ist schon geprüft. */
const bebt = (p: Punkt3, ebene: Flaeche): boolean =>
  (ebeneUnter(p, p.y)?.y === ebene.y && p.y - ebene.y <= KLOPFEN.hoehe) || ebeneUeber(p) === ebene;

/** Hängt die Figur an etwas, das auf dieser Ebene steht oder an ihr lehnt? */
function haengtAn(f: Mensch, ebene: Flaeche, stellen: readonly Kletterstelle[]): boolean {
  const s = stellen.find((e) => e.id === f.klettertAn);
  return [s?.y0, s?.y1, f.hochzug?.nach.y].some((y) => y !== undefined && Math.abs(y - ebene.y) < EPS);
}

const unterDach = (f: Punkt3, dach: Bauwerk): boolean =>
  f.y >= dach.ort.y - EPS && f.y < dach.ort.y + BAUMASS.pappdach.h - EPS && abstandZu(f, grundriss(dach.art, dach.ort)) === 0;

function schlag(k: Kontext, ort: Punkt3): void {
  const { welt } = k, ebene = ebeneUnter(ort);
  k.melde({ art: 'geklopft', x: ort.x, y: ort.y, z: ort.z });
  if (!ebene) return;
  const daecher = welt.bauwerke.filter((b) => {
    if (b.art !== 'pappdach') return false;
    const r = grundriss(b.art, b.ort);
    return abstandZu(ort, r) <= KLOPFEN.umkreis && bebt({ x: r.x, y: b.ort.y, z: r.z }, ebene);
  });
  const stellen = [...KLETTERSTELLEN, ...umfeldFuer(welt).kletterstellen];
  for (const f of welt.menschen) {
    if (f.ort !== 'arena' || wirdGefuehrt(f) || welt.zeit < f.unangreifbarBis) continue;
    if (Math.hypot(f.x - ort.x, f.z - ort.z) > KLOPFEN.umkreis || daecher.some((d) => unterDach(f, d))) continue;
    if (bebt(f, ebene) || haengtAn(f, ebene, stellen)) betaeuben(f, KLOPFEN.benommen);
  }
  for (const d of daecher) reisseAb(k, d);
}

const kannKlopfen = (welt: Welt): boolean => welt.alien.klopfPause === 0 && handFrei(welt) && ebeneUnter(welt.alien.hand) !== null;

export const klopfen: RegelteilFabrik = () => {
  return {
    name: 'klopfen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      // Solange das Alien weg ist, steht sie: Sonst wäre sie bei der Rückkehr immer um, und ein schnelles Minispiel brächte nichts.
      if (!istWeg(welt)) a.klopfPause = zaehle(a.klopfPause, dt);
      if (a.klopft && istGeblendet(welt)) a.klopft = null;
      if (!a.klopft || !istUm(welt, a.klopft.seit, KLOPFEN.anlauf)) return;
      const { x, y, z } = a.klopft;
      a.klopft = null;
      schlag(k, { x, y, z });
    },
    handeln({ welt }: Kontext, _sitz: number, aktion: Aktion): boolean {
      // Über dem Schreibtisch ginge der Schlag ins Leere und kostete trotzdem die Pause.
      if (aktion.art !== 'klopfen' || !kannKlopfen(welt)) return false;
      const a = welt.alien, { x, z } = a.hand, f = obersteFlaeche(x, z, beweglicheFlaechen(welt))!;
      a.klopft = { x, y: hoeheAuf(f, x, z), z, seit: welt.zeit };
      a.klopfPause = KLOPFEN.pause;
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

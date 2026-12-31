/**
 * Die Pflanze auf der Fensterbank im Wohnzimmer. Am Anfang lässt sie die Blätter hängen. Wer sich hinaufmüht und sie gießt, dem wächst sie: Eine Ranke hängt danach bis auf
 * den Boden, daran klettert man, und oben zwischen den Blättern sieht einen niemand. So bleibt sie bis zum Ende der Runde.
 *
 * Aktionen: { art: 'tun' } an Kanne oder Topf, solange sie trocken ist: tutAn = { art: 'pflanze', nr: 0 }, zustand 'knackt', bis sie losläuft oder fertig ist. Das Spiel dazu
 *   (knack/giessen.ts) führt knacken.ts, und laut ist es wie jedes Knacken: Eine Schallwelle findet, wer gießt.
 * Das Alien sieht niemanden zwischen den Blättern, aber es kann hineingreifen (alien-hand.ts, schuettle): Dann schwanken sie eine Weile auseinander und verstecken keinen.
 * Schreibt: welt.pflanze, Mensch.tutAn/zustand. Meldet: gegossen, blaetter. Maße und Zahlen: fensterplatz.ts.
 */
import { kreisGegen } from './arena.js';
import { PFLANZE, FENSTERBANK, GROSSER_TOPF, rankeFlaeche, schwankt, ueberBlattwerk } from './fensterplatz.js';
import { vorPflanze } from './tun.js';
import type { Aktion, Kontext, Punkt, RegelteilFabrik, Welt } from './typen.js';
import { menschAnSitz } from './welt.js';
import { FLITZER, MENSCH } from './werte.js';

const EPS = 1e-6;
/** Steht dort, wo die Ranke hinkommt, noch jemand? Er steckte sonst in ihr fest. */
function fussFrei({ menschen, flitzer }: Welt): boolean {
  const ranke = rankeFlaeche(), frei = (p: Punkt & { y: number }, r: number): boolean => p.y < -EPS || p.y >= FENSTERBANK.y || kreisGegen(p.x, p.z, r, ranke) === null;
  return menschen.every((f) => f.ort !== 'haus' || frei(f, MENSCH.radius)) && (!flitzer || frei(flitzer, FLITZER.radius));
}

/** Die Hand greift ins Laub. false: Da ist keines, oder es schwankt noch vom letzten Mal; dann ist es ein Fehlgriff wie überall. */
export function schuettle({ welt, melde }: Kontext, ort: Punkt): boolean {
  const { pflanze } = welt;
  if (pflanze.stufe !== 'gewachsen' || !ueberBlattwerk(ort) || schwankt(pflanze, welt.zeit)) return false;
  pflanze.schwanktSeit = welt.zeit;
  melde({ art: 'blaetter', x: GROSSER_TOPF.x, y: FENSTERBANK.y, z: GROSSER_TOPF.z });
  return true;
}

export const pflanze: RegelteilFabrik = () => ({
  name: 'pflanze',
  start(_k: Kontext): void {},
  schritt(k: Kontext, _dt: number): void {
    const { welt } = k, p = welt.pflanze, daran = welt.menschen.filter((f) => f.tutAn?.art === 'pflanze'), giesst = p.stufe === 'trocken' ? daran.filter((f) => f.zustand === 'knackt') : [];
    // Losgelaufen oder gepackt: Den Zustand hat dann schon jemand anders gesetzt.
    for (const f of daran) if (!giesst.includes(f)) f.tutAn = null;
    p.knackt = giesst.map((f) => f.id);
    if (p.stufe === 'trocken' && p.auf >= p.riegel) {
      Object.assign(p, { stufe: 'waechst', seit: welt.zeit, fortschritt: 1, knackt: [] });
      for (const f of daran) f.tutAn = null;
      k.melde({ art: 'gegossen', mensch: (giesst[0] ?? welt.menschen[0]!).id, x: GROSSER_TOPF.x, y: FENSTERBANK.y, z: GROSSER_TOPF.z });
    }
    if (p.stufe === 'waechst' && welt.zeit >= p.seit + PFLANZE.waechst - EPS && fussFrei(welt)) p.stufe = 'gewachsen';
  },
  handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
    const f = menschAnSitz(welt, sitz);
    if (aktion.art !== 'tun' || !f || welt.pflanze.stufe !== 'trocken' || !vorPflanze(f)) return false;
    f.tutAn = { art: 'pflanze', nr: 0 };
    f.zustand = 'knackt';
    return true;
  },
  // Wie es um sie steht, steht in Sicht.pflanze.
  sicht: () => null,
});

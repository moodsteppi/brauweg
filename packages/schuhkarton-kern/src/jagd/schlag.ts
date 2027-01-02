/**
 * Der Faustschlag: Die Hand holt aus und haut auf den Boden. Eine Schockwelle wirft alle im Umkreis um, auch wer sich versteckt; Dinge
 * direkt unter der Faust gehen kaputt und bleiben es. Zurück bleibt eine Delle mit Rissen.
 *
 * Aktionen: { art: 'schlag' }, dort, wo die Hand gerade ist, wenn schlagPause 0, die Hand leer und nichts `faustlos` ist. Ein bestellter Griff verfällt.
 *   Nicht getroffen wird, wer hinter einer Mauer ist, im Schuhkarton oder im Terrarium sitzt oder eben erst herauskam. Im Mauseloch schützt die Mauer nur
 *   vor dem Griff, nicht vor der Welle. Und wer unter dem Boden ist, ist nur neben einem Loch in Gefahr: Haut die Faust genau darauf,
 *   fliegt heraus, wer darunter steht oder gerade hindurchklettert, und wer nah daran ist, prallt gegen die Erdwand und liegt kurz.
 *   Haut sie gegen das große Aquarium oder hinein, läuft eine Druckwelle durchs Wasser (becken.ts); umgeworfen wird darin niemand.
 *   Haut sie gegen den hohlen Baum im Wildgarten, fliegt genauso heraus, wer darin sitzt, durch das Loch zwischen den Wurzeln (gegenDenBaum).
 * Schreibt: alien.schlag (bis zum Einschlag), schlagPause (ab dem Drücken; sie steht, solange das Alien weg ist), schlagBis, griffPause;
 *   dinge (kaputt), krater, Figuren über wirfUm() aus welt.ts, den Flitzer über stosseFlitzer().
 * Meldet: schlagAnlauf, schlag, geworfen. Zahlen: SCHLAG.
 */
import { amHohenVorbei, dingFlaeche, freieSicht, imKarton, obersteFlaeche, untenDrin } from './arena.js';
import { handFrei, istUm, pause, stoert, zaehle } from './alien-hand.js';
import { unerreichbar } from './bewegung.js';
import { ausserReichweite } from './fliegerlage.js';
import { amAquarium, druckwelle } from './becken.js';
import { WASSER } from './beckenleben.js';
import { hinterGlas } from './biosphaere.js';
import { stosseFlitzer } from './flitzer.js';
import { istWeg } from './sicht.js';
import { LOECHER, lochBei, tunnelBei } from './tunnel.js';
import { imRohr } from './rohre.js';
import { imStadt } from './stadt.js';
import type { Aktion, Kontext, Mensch, Punkt, Punkt3, Rechteck, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { loesen, schleudere, wirfUm } from './welt.js';
import { ALIEN, SCHLAG } from './werte.js';
import { haengtAnWand } from './wandkleben.js';
import { LOCHRICHTUNG, RIESENBAUM, VOR_DEM_BAUM, imBaum } from './wildgarten.js';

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

/** Die Stelle im Wasser, die der Faust am nächsten ist. */
const insBecken = ({ x, z }: Punkt): Punkt => ({ x: Math.min(WASSER.x1, Math.max(WASSER.x0, x)), z: Math.min(WASSER.z1, Math.max(WASSER.z0, z)) });
/** Nicht im Karton, im Aquarium, hinter Glas oder im hohlen Baum, unter dem Boden, in einem Durchgang oder in der Hand. */
export const laesstSichUmwerfen = (welt: Pick<Welt, 'zeit'>, f: Mensch): boolean =>
  f.ort === 'haus' && !unerreichbar(f) && !f.gang && !untenDrin(f.y) && !f.taucht && !imKarton(f) && !ausserReichweite(f) && !hinterGlas(f) && !imBaum(f) && !haengtAnWand(f) && welt.zeit >= f.unangreifbarBis;

/** Gerade unterwegs durch dieses Loch? Die ersten Durchgänge sind die Löcher. */
const steckt = (f: Mensch, loch: number): boolean => f.gang?.nr === loch;

/** Durch das Loch hinaus, dorthin, wohin er unten daneben stand, sonst nach vorn. Er liegt oben länger als nach der Welle: Ihn hat es ganz getroffen. */
function hinaus(k: Kontext, f: Mensch, loch: Punkt): void {
  const { weit, hoch } = SCHLAG.loch.hinaus, d = Math.hypot(f.x - loch.x, f.z - loch.z);
  const zur = d > 0.2 ? { x: (f.x - loch.x) / d, z: (f.z - loch.z) / d } : { x: Math.sin(f.winkel), z: Math.cos(f.winkel) };
  // Erst lösen: Wer gerade kletterte, stünde sonst wieder am Anfang.
  loesen(f);
  Object.assign(f, { x: loch.x, y: 0, z: loch.z });
  k.melde({ art: 'geworfen', mensch: f.id, x: f.x, y: f.y, z: f.z });
  schleudere(f, { x: zur.x * weit, y: hoch, z: zur.z * weit }, SCHLAG.loch.liegen);
}

/** Vom Loch weg und schräg gegen die Erdwand: auf die Seite, auf der er ohnehin läuft. Was dann kommt, rechnet untenLaufen() in bewegung.ts. */
function anDieErde(f: Mensch, loch: Punkt, naehe: number): void {
  const { a, b } = tunnelBei(f.x, f.z).tunnel, l = Math.hypot(b.x - a.x, b.z - a.z), ex = (b.x - a.x) / l, ez = (b.z - a.z) / l;
  const weg = (f.x - loch.x) * ex + (f.z - loch.z) * ez < 0 ? -1 : 1, seite = (f.x - a.x) * -ez + (f.z - a.z) * ex, quer = Math.abs(seite) > 0.05 ? Math.sign(seite) : f.id % 2 ? 1 : -1;
  const { nah, fern } = SCHLAG.loch.stoss, tempo = (fern + (nah - fern) * naehe) * Math.SQRT1_2;
  schleudere(f, { x: (ex * weg - ez * quer) * tempo, y: 0, z: (ez * weg + ex * quer) * tempo }, SCHLAG.loch.sterne);
  f.amBoden = true;
}

/** Traf die Faust ein Loch? Dann geht es denen darunter schlecht, soweit der Tunnel zu diesem Loch gehört. */
function insLoch(k: Kontext, ort: Punkt3): void {
  const loch = Math.abs(ort.y) < 0.5 ? lochBei(ort.x, ort.z, SCHLAG.loch.trifft) : null;
  if (!loch) return;
  const { netz } = LOECHER[loch.nr]!;
  for (const f of k.welt.menschen) {
    if (f.ort !== 'haus' || k.welt.zeit < f.unangreifbarBis) continue;
    const d = Math.hypot(f.x - loch.x, f.z - loch.z);
    if (steckt(f, loch.nr)) { hinaus(k, f, loch); continue; }
    if (f.gang || !untenDrin(f.y) || imRohr(f.y) || imStadt(f.y) || d > SCHLAG.loch.nah || tunnelBei(f.x, f.z).tunnel.netz !== netz) continue;
    if (d <= SCHLAG.loch.darunter) hinaus(k, f, loch);
    else anDieErde(f, loch, 1 - d / SCHLAG.loch.nah);
  }
}

/** Der ganze Stamm dröhnt: Wer darin sitzt, fliegt durch das Loch hinaus und liegt davor so lange wie einer, den es aus einem Tunnel warf. Wie weit herum die Faust trifft, ist gleich. */
function gegenDenBaum(k: Kontext, ort: Punkt3): void {
  if (Math.hypot(ort.x - RIESENBAUM.x, ort.z - RIESENBAUM.z) > RIESENBAUM.r + SCHLAG.loch.trifft) return;
  const { weit, hoch } = SCHLAG.loch.hinaus;
  for (const f of k.welt.menschen) {
    if (f.ort !== 'haus' || unerreichbar(f) || f.gang || !imBaum(f) || k.welt.zeit < f.unangreifbarBis) continue;
    loesen(f);
    Object.assign(f, { ...VOR_DEM_BAUM, y: 0 });
    k.melde({ art: 'geworfen', mensch: f.id, x: f.x, y: f.y, z: f.z });
    schleudere(f, { x: LOCHRICHTUNG.x * weit, y: hoch, z: LOCHRICHTUNG.z * weit }, SCHLAG.loch.liegen);
  }
}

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
  // Nach der Welle: Wer eben aus dem Loch flog, den wirft sie nicht gleich noch einmal um.
  if (amAquarium(ort)) druckwelle(k, { ...insBecken(ort), y: Math.max(0.5, welt.alien.hand.y - ALIEN.schweben) });
  insLoch(k, ort);
  gegenDenBaum(k, ort);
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

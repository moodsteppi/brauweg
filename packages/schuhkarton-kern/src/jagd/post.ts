/**
 * Post für das Alien: Ein- bis zweimal je Runde klappert der Briefschlitz in der Haustür, und Briefe fallen auf die Fußmatte.
 *
 * Das Klappern hört jedes Alien wie einen Krachmacher (krach.ts): grob, aus welcher Richtung es kam. Der Stapel ist danach ein Ding wie jedes andere, in dem man sich
 * versteckt und das die Hand wegweht. Bis dahin hat es die Lage 'fehlt'; sein Platz auf der Matte bleibt so lange frei (dingPasst in arena.ts).
 * Manchmal steckt in einem Umschlag ein Werkzeug für einen Ausgang. Es ist keines dazu, sondern eines, das noch niemand entdeckt hat: Es zieht von seiner Ablage auf die Matte
 * um. So gibt es jedes immer genau einmal. Die Menschen wissen es gleich, und wer es will, muss dorthin, wo es eben laut war.
 *
 * Keine Aktionen. Schreibt: welt.post, die Dinge auf der Matte, werkzeuge (Ort, gesehen). Meldet: post, postfund, laerm. Maße und Zahlen: briefschlitz.ts.
 */
import { DINGE, dingPasst, platzFuerDing } from './arena.js';
import { flitzerplatz } from './dinge.js';
import { alsAlien } from './welt.js';
import { BRIEFSCHLITZ, FUNDPLATZ, POST, POSTDAUER, POSTPLAETZE } from './briefschlitz.js';
import { laermt } from './krach.js';
import { siehtStelle } from './sicht.js';
import { ausgangZu } from './tun.js';
import type { Kontext, RegelteilFabrik, WerkzeugStand } from './typen.js';

const EPS = 1e-6;
/** Der Stapel dieser Lieferung (ab 1). */
export const postding = (lieferung: number): number => DINGE.findIndex((d) => d.art === 'poststapel') + lieferung - 1;

/** Welches Werkzeug lässt sich noch in einen Umschlag stecken? Keines, das jemand hat oder entdeckt hat, und keines, das vor den Augen eines Alien verschwände. */
function steckbar({ welt, zufall }: Kontext): WerkzeugStand | null {
  const da = welt.werkzeuge.filter((w) => !w.da && !w.gesehen && !welt.aliens.some((a) => alsAlien(welt, a, () => siehtStelle(welt, w)))), wahl = zufall();
  return da[Math.floor(wahl * da.length)] ?? null;
}

export const post: RegelteilFabrik = () => ({
  name: 'post',
  start({ welt, zufall }: Kontext): void {
    const { erste, zweimal, danach, werkzeug } = POST, um = erste.von + zufall() * (erste.bis - erste.von), nochmal = zufall() < zweimal, spaeter = danach.von + zufall() * (danach.bis - danach.von), fund = zufall() < werkzeug, inDerZweiten = zufall() < 0.5;
    welt.post.wann = nochmal ? [um, um + spaeter] : [um];
    welt.post.fund = !fund ? 0 : nochmal && inDerZweiten ? 2 : 1;
  },
  schritt(k: Kontext, _dt: number): void {
    const { welt } = k, p = welt.post;
    if (!p.faellt && p.lieferung < POSTPLAETZE.length && p.wann.length > 0 && welt.zeit >= p.wann[0]! - EPS) {
      p.wann.shift();
      Object.assign(p, { lieferung: p.lieferung + 1, seit: welt.zeit, faellt: true });
      k.melde({ art: 'post', lieferung: p.lieferung, x: BRIEFSCHLITZ.x, y: 0, z: POSTPLAETZE[0]!.z });
      laermt(k, POSTPLAETZE[0]!);
    }
    if (!p.faellt || welt.zeit < p.seit + POSTDAUER - EPS) return;
    p.faellt = false;
    // Parkt auf der Matte gerade der Flitzer, rutscht der Stapel daneben.
    const nr = postding(p.lieferung), d = welt.dinge[nr]!, auto = flitzerplatz(welt), ort = dingPasst(nr, d, welt.dinge, auto) ? d : platzFuerDing(nr, d, welt.dinge, auto) ?? d;
    Object.assign(d, { lage: 'steht', x: ort.x, z: ort.z, von: { x: ort.x, z: ort.z }, seit: welt.zeit });
    const w = p.lieferung === p.fund ? steckbar(k) : null;
    if (!w) return;
    Object.assign(w, { ...FUNDPLATZ, y: 0, gesehen: true });
    // Eine Farbe ohne Ausgang dazu sagte niemandem etwas, wie in erkunden.ts.
    welt.durchgaenge[ausgangZu(w.art)]!.entdeckt = true;
    k.melde({ art: 'postfund', werkzeug: w.art, x: w.x, y: 0, z: w.z });
  },
  handeln: () => false,
  // Was gerade fällt, steht in Sicht.post.
  sicht: () => null,
});

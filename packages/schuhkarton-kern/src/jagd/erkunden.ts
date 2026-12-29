/**
 * Erkunden: Welche Ausgänge diese Runde gehen, wissen die Menschen am Anfang nicht, und wo das Werkzeug dafür liegt, auch nicht.
 *
 * Keine Aktionen: Es genügt, dort zu sein. Wer nah genug an einem Ausgang ist und ihn sieht, weiß, ob er vernagelt ist; ein Werkzeug fällt schon
 * von weiter weg auf, und wer darüberläuft, nimmt es mit. Was einer weiß oder hat, haben alle, wie bei den Schlüsseln: Sonst wäre die Runde mit dem
 * verloren, der gerade im Schuhkarton sitzt.
 * Kennen sie alle drei, die gehen, oder alle vier, die nicht gehen, ist der Rest klar und steht auch auf der Karte.
 * Schreibt: durchgaenge (entdeckt), werkzeuge. Meldet: entdeckt, werkzeugGesehen, werkzeug.
 * Ausgelost wird in start(), nach durchgang.ts: für jeden Ausgang, der geht, sein Werkzeug an eine Ablage in einem anderen Zimmer.
 */
import { ABLAGEN, AUSGAENGE, WERKZEUG_FUER, freieSicht, raumBei, untenDrin } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import type { AusgangArt, Kontext, Mensch, Punkt, RegelteilFabrik, Teilsicht } from './typen.js';
import { ERKUNDEN, MENSCH } from './werte.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

export const erkunden: RegelteilFabrik = () => ({
  name: 'erkunden',
  start({ welt, zufall }: Kontext): void {
    const frei = [...ABLAGEN];
    for (const d of AUSGAENGE) {
      if (welt.durchgaenge[d.nr]!.zustand === 'zu') continue;
      const hier = raumBei(d.a.x, d.a.z), woanders = frei.filter((p) => raumBei(p.x, p.z) !== hier), ort = woanders[Math.floor(zufall() * woanders.length)]!;
      frei.splice(frei.indexOf(ort), 1);
      welt.werkzeuge.push({ art: WERKZEUG_FUER[d.art as AusgangArt], x: ort.x, y: ort.y, z: ort.z, gesehen: false, da: false });
    }
  },
  schritt(k: Kontext, _dt: number): void {
    const { menschen, durchgaenge, werkzeuge } = k.welt, wach = menschen.filter((f) => f.ort === 'haus' && !wirdGefuehrt(f) && !untenDrin(f.y));
    /** `y`: Er muss auch auf dieser Höhe sein. Was oben auf dem Tisch liegt, sieht man von unten, nehmen kann man es nur dort. */
    const beiMir = (p: Punkt, nah: number, y: number | null = null): Mensch | undefined => wach.find((f) => weit(f, p) <= nah && (y === null || Math.abs(f.y - y) < MENSCH.hoehe) && freieSicht(f, p));
    for (const d of AUSGAENGE) {
      const s = durchgaenge[d.nr]!, f = s.entdeckt ? undefined : beiMir(d.a, ERKUNDEN.ausgang);
      if (!f) continue;
      s.entdeckt = true;
      k.melde({ art: 'entdeckt', mensch: f.id, durchgang: d.nr, moeglich: s.zustand !== 'zu', ...d.a });
    }
    const alle = AUSGAENGE.map((d) => durchgaenge[d.nr]!), offen = alle.filter((s) => !s.entdeckt);
    if (offen.length > 0 && (offen.every((s) => s.zustand === 'zu') || offen.every((s) => s.zustand !== 'zu'))) for (const s of offen) s.entdeckt = true;
    for (const w of werkzeuge) {
      if (w.da) continue;
      const wo = { x: w.x, y: w.y, z: w.z }, sieht = w.gesehen ? undefined : beiMir(w, ERKUNDEN.werkzeug), nimmt = beiMir(w, ERKUNDEN.greifen, w.y);
      if (sieht) { w.gesehen = true; if (!nimmt) k.melde({ art: 'werkzeugGesehen', mensch: sieht.id, werkzeug: w.art, ...wo }); }
      if (!nimmt) continue;
      w.gesehen = w.da = true;
      // Wer die Spitzhacke in der Hand hat, weiß, dass es irgendwo Trümmer gibt: Der Ausgang dazu steht ab jetzt auf der Karte.
      durchgaenge[AUSGAENGE.find((d) => WERKZEUG_FUER[d.art as AusgangArt] === w.art)!.nr]!.entdeckt = true;
      k.melde({ art: 'werkzeug', mensch: nimmt.id, werkzeug: w.art, ...wo });
    }
  },
  handeln: () => false,
  sicht: (_k: Kontext): Teilsicht | null => null,
});

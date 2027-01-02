/**
 * Erkunden: Welche Ausgänge diese Runde gehen, wissen die Menschen am Anfang nicht, und wo das Werkzeug dafür liegt, auch nicht.
 *
 * Keine Aktionen: Es genügt, in der Nähe zu sein, hinsehen muss niemand. Kommt ein Mensch einem Ausgang nah genug, wissen alle, ob er vernagelt ist; ein Werkzeug fällt schon
 * von weiter weg auf und verrät auch gleich seinen Ausgang, denn beide haben dieselbe Farbe. Wer darüberläuft, nimmt es mit. Was einer weiß oder hat, haben alle, wie bei den Schlüsseln: Sonst wäre die Runde mit dem
 * verloren, der gerade im Schuhkarton sitzt.
 * Kennen sie alle drei, die gehen, oder alle vier, die nicht gehen, ist der Rest klar und steht auch auf der Karte. Die Grabung zählt dabei nicht mit: Sie liegt unter der
 * Erde, und dort bemerkt sie nur, wer selbst unten ist. Das Wurmloch auch nicht, denn es geht jede Runde.
 * Schreibt: durchgaenge (entdeckt), werkzeuge. Meldet: entdeckt, werkzeugGesehen, werkzeug.
 * Ausgelost wird in start(), nach durchgang.ts: für jeden Ausgang, der geht, sein Werkzeug an eine Ablage in einem anderen Zimmer.
 */
import { ABLAGEN, AUSGAENGE, FLIEGERWEG, GELOSTE, WERKZEUG_FUER, WURMLOCH, freieSicht, raumBei } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { ausgangZu } from './tun.js';
import { imStadt } from './stadt.js';
import { untenDrin } from './tunnel.js';
import type { AusgangArt, Kontext, Mensch, Punkt, Punkt3, RegelteilFabrik, Teilsicht } from './typen.js';
import { ERKUNDEN, MENSCH } from './werte.js';

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

export const erkunden: RegelteilFabrik = () => ({
  name: 'erkunden',
  start({ welt, zufall }: Kontext): void {
    const frei = [...ABLAGEN];
    for (const d of AUSGAENGE) {
      if (welt.durchgaenge[d.nr]!.zustand === 'zu') continue;
      const hier = raumBei(d.a.x, d.a.z);
      // Der Sternring liegt am anderen Ende der Karte: Das Wurmloch geht jede Runde, dafür ist der Weg dorthin weit.
      const woanders = frei.filter((p) => raumBei(p.x, p.z) !== hier && (d !== WURMLOCH || weit(p, d.a) >= ERKUNDEN.ringWeit)), ort = woanders[Math.floor(zufall() * woanders.length)]!;
      frei.splice(frei.indexOf(ort), 1);
      welt.werkzeuge.push({ art: WERKZEUG_FUER[d.art as AusgangArt], farbe: welt.durchgaenge[d.nr]!.farbe!, x: ort.x, y: ort.y, z: ort.z, gesehen: false, da: false });
    }
  },
  schritt(k: Kontext, _dt: number): void {
    // Jeder zählt, auch wer im Schuhkarton sitzt, unter dem Boden läuft oder in der Hand hängt.
    const { menschen, durchgaenge, werkzeuge } = k.welt, da = menschen.filter((f) => f.ort === 'haus');
    const beiMir = (p: Punkt, nah: number): Mensch | undefined => da.find((f) => !imStadt(f.y) && weit(f, p) <= nah);
    /** Nehmen kann es nur, wer davor steht, und zwar auf derselben Höhe: Was oben auf dem Tisch liegt, bekommt man von unten nicht. */
    const greift = (p: Punkt3): Mensch | undefined => da.find((f) => !wirdGefuehrt(f) && weit(f, p) <= ERKUNDEN.greifen && Math.abs(f.y - p.y) < MENSCH.hoehe && freieSicht(f, p));
    // Den Käfig mit der Hakenkanone findet man genauso, gelost wird er nie (flieger.ts).
    for (const d of [...AUSGAENGE, FLIEGERWEG]) {
      const s = durchgaenge[d.nr]!, f = s.entdeckt ? undefined : da.find((e) => untenDrin(e.y) === untenDrin(d.a.y) && !imStadt(e.y) && weit(e, d.a) <= ERKUNDEN.ausgang);
      if (!f) continue;
      s.entdeckt = true;
      k.melde({ art: 'entdeckt', mensch: f.id, durchgang: d.nr, moeglich: s.zustand !== 'zu', ...d.a });
    }
    const alle = GELOSTE.map((d) => durchgaenge[d.nr]!), offen = alle.filter((s) => !s.entdeckt);
    if (offen.length > 0 && (offen.every((s) => s.zustand === 'zu') || offen.every((s) => s.zustand !== 'zu'))) for (const s of offen) s.entdeckt = true;
    for (const w of werkzeuge) {
      if (w.da) continue;
      const wo = { x: w.x, y: w.y, z: w.z }, sieht = w.gesehen ? undefined : beiMir(w, ERKUNDEN.werkzeug), nimmt = greift(w);
      // Eine Farbe ohne Ausgang dazu sagte niemandem etwas: Er steht ab jetzt auch auf der Karte.
      if (sieht || nimmt) durchgaenge[ausgangZu(w.art)]!.entdeckt = true;
      if (sieht) { w.gesehen = true; if (!nimmt) k.melde({ art: 'werkzeugGesehen', mensch: sieht.id, werkzeug: w.art, ...wo }); }
      if (!nimmt) continue;
      w.gesehen = w.da = true;
      k.melde({ art: 'werkzeug', mensch: nimmt.id, werkzeug: w.art, ...wo });
    }
  },
  handeln: () => false,
  sicht: (_k: Kontext): Teilsicht | null => null,
});

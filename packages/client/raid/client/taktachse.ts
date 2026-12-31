// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/taktachse.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 20.12. abends (Proben mit Ping-Verzögerer, 150 ms ±40 ms: Puffer lief 7 % der Bilder leer, Gegner ruckelten): Zeitachse für
// geglättete Stände aus dem Server-Takt statt aus der Ankunftszeit. Ankunft − Takt·33 ms streut mit der Netz-Schwankung; die
// schnellste Ankunft ist die Basis (sinkt sofort, steigt sehr langsam), die Streuung darüber (p95 − min) geht in den Versatz.
// Gemeinsam für andere Spieler (andere.ts) und Zombies (zombies.ts). Abschaltbar mit ?ohnetaktachse.
import { TAKT } from '../../../raid-kern/src/protokoll.ts';

export const TAKT_ZEITACHSE = typeof location === 'undefined' || !location.search.includes('ohnetaktachse');

export class TaktAchse {
  /** gleitender Abstand der Stände (ms) */
  abstand: number;
  /** gezeigter Versatz hinter der Gegenwart (ms) */
  verzug: number;
  /** geglättete Streuung der Ankunft (ms) */
  schwank = 0;
  private versatz: number[] = [];
  private basis = Infinity;
  /** min/max: Grenzen des Versatzes; ohneSchwank: Versatz aus dem Abstand allein (×faktor, gedeckelt bei maxRuhig) */
  constructor(private min: number, private max: number, private faktor: number, private maxRuhig: number, abstand: number) {
    this.abstand = abstand; this.verzug = maxRuhig;
  }
  neu() { this.versatz.length = 0; this.basis = Infinity; }
  /** ordnet einen frisch angekommenen Stand ein (zeit = Ankunft) und gibt die Zeit auf der Takt-Achse zurück */
  einordnen(tick: number, ankunft: number, vorZeit?: number, vorAnkunft?: number): number {
    if (vorAnkunft !== undefined) this.abstand += (Math.min(200, ankunft - vorAnkunft) - this.abstand) * 0.05;
    if (!TAKT_ZEITACHSE) { if (vorAnkunft !== undefined) this.verzug = Math.max(this.min, Math.min(this.maxRuhig, this.abstand * this.faktor)); return ankunft; }
    const tz = tick * (1000 / TAKT), off = ankunft - tz;
    this.versatz.push(off); if (this.versatz.length > 60) this.versatz.shift();
    let m = Infinity; for (const v of this.versatz) m = Math.min(m, v);
    // Ausreißer über 250 ms (Lade-Hänger, Tab im Hintergrund) zählen nicht zur Streuung – sonst bleibt der Versatz nach dem Laden sekundenlang hoch
    const sort = this.versatz.filter((v) => v - m <= 250).sort((x, y) => x - y), p95 = sort[Math.floor(sort.length * 0.95)] ?? m;
    this.schwank += ((p95 - m) - this.schwank) * (p95 - m > this.schwank ? 0.3 : 0.02); // schnell rauf, langsam runter
    this.basis = !isFinite(this.basis) ? m : off < this.basis ? off : this.basis + (m - this.basis) * 0.002;
    const zeit = tz + this.basis;
    if (vorAnkunft !== undefined) this.verzug = Math.max(this.min, Math.min(this.max, Math.max(Math.min(this.maxRuhig, this.abstand * this.faktor), this.abstand * 1.2 + this.schwank + 10)));
    return vorZeit !== undefined && zeit < vorZeit ? vorZeit : zeit;
  }
}

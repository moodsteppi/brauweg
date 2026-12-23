// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/spielerdaten.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12. (Last, Teil 3): Spielerzeilen nur als Änderung. Nach dem Muster der Zombiedaten (Horde.zeilenNeu → ZombieEmpfang), aber
// EIN Sender für alle Verbindungen: alle bekommen dieselben Zeilen (Raum.zeilen), also auch dieselbe Differenz – einmal gerechnet,
// einmal in JSON gewandelt. „stand“ (gerade Takte) und „zw“ (ungerade) bilden eine Kette: jede Meldung baut auf der des Takts davor auf.
import type { SpielerTeil, SpielerZeile } from './protokoll.js';

/** Bitte des Empfängers um den ganzen Spielerstand nach einer Lücke (Client → Server) */
export const SPIELER_VOLL = 'svoll';

/** Feldfaktoren (Raum.zeilen rundet die Lage auf 1e-4, das Tempo auf 1e-3; der Rest ist ganzzahlig) */
const FAKTOR = [1, 1e4, 1e4, 1e4, 1e4, 1e3, 1e3, 1e3];
const faktor = (i: number) => FAKTOR[i] ?? 1;

/** Zeile → ganze Zahlen; null, wenn ein Wert sich so nicht verlustfrei darstellen lässt (dann geht die Zeile ganz) */
function ein(z: readonly number[]): number[] | null {
  const q = new Array<number>(z.length);
  for (let i = 0; i < z.length; i++) {
    const f = faktor(i), n = Math.round(z[i] * f);
    if (n / f !== z[i]) return null; // NaN, Unendlich, feinere Rundung: nicht als Differenz
    q[i] = n;
  }
  return q;
}
const aus = (q: readonly number[]) => q.map((n, i) => n / faktor(i)) as SpielerZeile;

/** Server: merkt sich die zuletzt gesendeten Zeilen (für alle Verbindungen gemeinsam). */
export class SpielerSender {
  private alt = new Map<number, number[] | null>();
  private reihe: number[] = [];
  private tick = -1;
  /** Zeilen dieses Takts: voll = ganzer Stand; neu = nur die Änderung seit dem vorigen Takt (fehlt, wenn es keinen gibt
   *  oder die Reihenfolge beim Empfänger anders herauskäme – dann bekommen alle den ganzen Stand). */
  takt(tick: number, zeilen: SpielerZeile[]): { voll: SpielerTeil; neu?: SpielerTeil } {
    const voll: SpielerTeil = { s: zeilen };
    const kette = this.tick >= 0 && this.tick === tick - 1;
    const s: SpielerZeile[] = [], sd: number[][] = [], sr: number[] = [], jetzt = new Map<number, number[] | null>(), reihe: number[] = [];
    for (const z of zeilen) {
      const id = z[0], q = ein(z);
      jetzt.set(id, q); reihe.push(id);
      if (!kette) continue;
      const a = this.alt.get(id);
      if (!q || !a || a.length !== q.length) { s.push(z); continue; } // neu, nicht darstellbar oder anderes Feldmuster: ganz
      const d = new Array<number>(q.length);
      d[0] = id;
      let n = 1;
      for (let i = 1; i < q.length; i++) { d[i] = q[i] - a[i]; if (d[i] !== 0) n = i + 1; }
      if (n > 1) { d.length = n; sd.push(d); }
    }
    let neu: SpielerTeil | undefined;
    if (kette) {
      for (const id of this.alt.keys()) if (!jetzt.has(id)) sr.push(id);
      // Reihenfolge, die der Empfänger aus alt − sr + neue Nummern hinten bekommt, muss die des Servers sein
      const weg = new Set(sr), erwartet = this.reihe.filter((id) => !weg.has(id));
      for (const id of reihe) if (!this.alt.has(id)) erwartet.push(id);
      if (erwartet.length === reihe.length && erwartet.every((id, i) => id === reihe[i]))
        neu = { ...(s.length ? { s } : {}), ...(sd.length ? { sd } : {}), ...(sr.length ? { sr } : {}), sb: this.tick };
    }
    this.alt = jetzt; this.reihe = reihe; this.tick = tick;
    return neu ? { voll, neu } : { voll };
  }
  /** neue Runde: nächster Takt nur ganz */
  vergessen() { this.tick = -1; this.alt.clear(); this.reihe = []; }
}

/** Client: setzt den ganzen Spielerstand wieder zusammen. Passt sb nicht zum zuletzt angewandten Takt (Meldung verpasst),
 *  bleibt der alte Stand stehen, bis der ganze kommt; bitte() wird dann einmal gerufen (der Client schickt SPIELER_VOLL). */
export class SpielerEmpfang {
  private zeilen = new Map<number, { q: number[] | null; roh: SpielerZeile }>();
  private tick = -1;
  private liste: SpielerZeile[] = [];
  /** wartet nach einer Lücke auf den ganzen Stand (dann ist liste veraltet) */
  wartet = false;
  constructor(private bitte: () => void = () => {}) {}
  /** neue Runde / neue Verbindung: bis zum nächsten ganzen Stand nichts annehmen */
  neu() { this.zeilen.clear(); this.liste = []; this.tick = -1; this.wartet = false; }
  stand(tick: number, n: SpielerTeil): SpielerZeile[] {
    if (n.sb === undefined) { this.zeilen.clear(); this.wartet = false; }
    else if (n.sb !== this.tick || this.wartet) {
      if (!this.wartet) { this.wartet = true; this.bitte(); }
      return this.liste;
    }
    for (const z of n.s ?? []) this.zeilen.set(z[0], { q: ein(z), roh: z });
    for (const d of n.sd ?? []) {
      const e = this.zeilen.get(d[0]); if (!e?.q) continue;
      for (let i = 1; i < d.length; i++) e.q[i] += d[i];
      e.roh = aus(e.q);
    }
    for (const id of n.sr ?? []) this.zeilen.delete(id);
    this.tick = tick;
    this.liste = [...this.zeilen.values()].map((e) => [...e.roh] as SpielerZeile);
    return this.liste;
  }
}

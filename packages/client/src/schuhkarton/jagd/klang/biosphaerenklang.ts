/**
 * Die leise Geräuschkulisse im großen Terrarium: Der Wasserfall gluckst, in der Höhle fällt genau dann ein Tropfen, wenn man ihn aufschlagen sieht, und ab und zu raschelt der Farn. Alles aus
 * vorhandenen Aufnahmen, nur anders hoch und leise. Zu hören ist es allein für Menschen, die nah genug sind.
 *
 * Dazu der Raum mit den Terrarien an der Küche: Wer darin steht, hört das Aquarium blubbern und die Quallenkugel glucksen. Durch die Mauer dringt davon nichts.
 */
import { GLASHAUS, TUEMPEL, VERSATZ, WASSERFALL } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { imTerrarienraum } from '@brauweg/schuhkarton-kern/jagd/grund';
import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Klangmelder } from '../klang';
import { TROPFEN, TROPFSTELLE } from '../modelle/terrariummass';

/** Je Geräusch: alle so viele Sekunden, dabei um so viel verschoben, so laut und so hoch, und beides schwankt. */
const FALL = { takt: 0.34, laut: 0.2, hoch: 0.72 } as const, FARN = { takt: 5.3, laut: 0.16, hoch: 1.15 } as const, TROPF = { laut: 0.34, hoch: 1.85 } as const;
/** Dasselbe für den Raum an der Küche. */
const PERLEN = { takt: 1.3, laut: 0.12, hoch: 2.1 } as const, GLUCKSEN = { takt: 4.1, laut: 0.14, hoch: 1.35 } as const;
/** So weit (m) vor den Scheiben ist davon nichts mehr zu hören. */
const REICHT = 7;

/** Ein fester Wert zwischen 0 und 1 zu jeder Nummer: Die Kulisse braucht keinen Zufall, sie soll nur nicht leiern. */
const wert = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };

export class Biosphaerenklang {
  private war: number | null = null;
  constructor(private readonly klinge: Klangmelder) {}

  /** Je Bild. `ohr`: wo die eigene Figur ist, `null` für alle, die nichts davon hören. */
  stelle(zeit: number, ohr: Punkt3 | null): void {
    const war = this.war;
    this.war = ohr ? zeit : null;
    if (!ohr || war === null || zeit <= war || zeit - war > 1) return;
    const schlag = (takt: number, versatz = 0): number | null => { const n = Math.floor((zeit - versatz) / takt); return n > Math.floor((war - versatz) / takt) ? n : null; };
    if (ohr.y > -0.5 && imTerrarienraum(ohr)) {
      const p = schlag(PERLEN.takt), g = schlag(GLUCKSEN.takt);
      if (p !== null) this.klinge('schritt_wasser', { x: BECKEN.x0 + (BECKEN.x1 - BECKEN.x0) * wert(p), y: 1, z: BECKEN.z0 }, PERLEN.laut * (0.5 + wert(p + 0.5)), PERLEN.hoch * (0.85 + 0.3 * wert(p + 0.2)));
      if (g !== null) this.klinge('schritt_wasser', { x: BECKEN.x0 + 4, y: 6, z: BECKEN.z0 }, GLUCKSEN.laut, GLUCKSEN.hoch * (0.9 + 0.2 * wert(g)));
      // Kein Abbruch: Das große Glashaus steht in diesem Raum und ist daneben auch zu hören.
    }
    const { x0, x1, z0, z1 } = GLASHAUS, weg = Math.hypot(Math.max(x0 - ohr.x, 0, ohr.x - x1), Math.max(z0 - ohr.z, 0, ohr.z - z1)), nah = ohr.y < -0.5 ? 0 : Math.max(0, 1 - weg / REICHT);
    if (nah <= 0) return;
    const f = schlag(FALL.takt), t = schlag(TROPFEN.takt, TROPFEN.takt * TROPFEN.trifft), r = schlag(FARN.takt);
    if (f !== null) this.klinge('schritt_wasser', { x: WASSERFALL.x, y: VERSATZ.y + 0.3, z: TUEMPEL.z - 0.4 }, nah * FALL.laut * (0.6 + 0.8 * wert(f)), FALL.hoch * (0.85 + 0.4 * wert(f + 0.5)));
    if (t !== null) this.klinge('schritt_wasser', { ...TROPFSTELLE, y: VERSATZ.y + 0.1 }, nah * TROPF.laut, TROPF.hoch * (0.95 + 0.1 * wert(t)));
    if (r !== null) this.klinge('versteck_laub', { x: x0 + 1 + 8 * wert(r), y: VERSATZ.y + 1, z: z1 - 1.3 }, nah * FARN.laut * (0.5 + wert(r + 0.3)), FARN.hoch * (0.9 + 0.3 * wert(r + 0.7)));
  }
}

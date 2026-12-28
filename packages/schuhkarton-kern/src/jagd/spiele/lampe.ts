/**
 * Stockdunkel: Der Finger führt einen Lichtkegel, drei herausgesprungene Sicherungen wollen gefunden und hineingedrückt werden. Wo der Kegel
 * gerade ist, weiß nur das Gerät; mit dem Druck meldet es, wo er lag. Hier zählt, ob die Sicherung wirklich im Licht war.
 */
import type { LampeAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { lampe: Z } = SPIEL;

export const lampe: Spiel<LampeAufgabe, Extract<SpielZug, { spiel: 'lampe' }>> = {
  neu(zufall) {
    const { von, bis } = Z.kurz;
    return {
      art: 'lampe', drin: Z.drittel.map(() => false),
      sicherungen: Z.drittel.map((d, i) => {
        // Die mittlere liegt über oder unter dem Licht, das am Anfang in der Mitte steht.
        const oben = 0.5 - Z.mitteFrei - von, unten = bis - 0.5 - Z.mitteFrei, w = zufall() * (oben + unten);
        return { lang: d.von + zufall() * (d.bis - d.von), kurz: i !== 1 ? von + w * ((bis - von) / (oben + unten)) : w < oben ? von + w : 0.5 + Z.mitteFrei + w - oben };
      }),
    };
  },
  zug(a, { nr, lang, kurz }) {
    const s = a.sicherungen[nr];
    // Beide Seiten in Anteilen der kurzen zu messen, ginge nur mit dem Format des Bildschirms; etwas zu großzügig macht hier nichts.
    if (!s || a.drin[nr] || Math.abs(s.lang - lang) > Z.licht * 1.1 || Math.abs(s.kurz - kurz) > Z.licht * 1.1) return 'nichts';
    a.drin[nr] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.drin.every(Boolean),
};

/**
 * Was das Alien hört, wenn es jemanden nicht sieht: schnelle Schritte, einen Aufprall, das Arbeiten an einem Riegel und vor allem jeden
 * Fehler dabei. Wer schleicht (MENSCH.leise), ist nicht zu hören. War es mit seinem Minispiel schnell, hört es beim Zurückkommen von
 * jedem ein Flüstern.
 *
 * Aktionen: keine. Schreibt nichts, meldet nur `geraeusch`, mit verwackeltem Ort und nur, was das Alien nicht ohnehin sieht. Dass es
 *   nichts hört, solange es weg ist, steht in sicht.ts; pfeift der Kessel (Panne), hört es auch sonst nichts. Zahlen: GERAEUSCH.
 */
import { INNEN, klemme } from './arena.js';
import { hatPanne } from './alien-hand.js';
import { istWeg, siehtMensch } from './sicht.js';
import type { Aktion, Geraeusch, Kontext, Mensch, MenschId, Punkt, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschVon } from './welt.js';
import { GERAEUSCH, MENSCH } from './werte.js';

export const geraeusch: RegelteilFabrik = () => {
  /** Je Mensch und Art der Zeitpunkt, vor dem dieselbe nicht noch einmal kommt. */
  const stillBis = new Map<string, number>();
  let gehoert = 0;
  /** Das Minispiel war schnell fertig: Bei der Rückkehr flüstert es. */
  let schnell = false;

  function melde(k: Kontext, mensch: MenschId, quelle: Geraeusch, ort: Punkt): void {
    const { welt } = k;
    // Der Kessel pfeift: Dann hört es sein eigenes Wort nicht.
    if (hatPanne(welt, 'kessel')) return;
    const { weite, alle } = GERAEUSCH[quelle], { hand } = welt.alien, kennung = `${mensch}/${quelle}`;
    if (welt.zeit < (stillBis.get(kennung) ?? 0) || Math.hypot(ort.x - hand.x, ort.z - hand.z) > weite) return;
    stillBis.set(kennung, welt.zeit + alle);
    const winkel = k.zufall() * 2 * Math.PI, daneben = Math.sqrt(k.zufall()) * GERAEUSCH.streuung;
    k.melde({ art: 'geraeusch', quelle, x: klemme(ort.x + Math.sin(winkel) * daneben, INNEN.x0, INNEN.x1), z: klemme(ort.z + Math.cos(winkel) * daneben, INNEN.z0, INNEN.z1) });
  }
  const zuHoeren = (k: Kontext, f: Mensch): boolean => f.ort === 'haus' && f.imGlas === null && f.zustand !== 'zappelt' && !siehtMensch(k.welt, f);

  return {
    name: 'geraeusch',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, _dt: number): void {
      const neu = k.ereignisseSeit(gehoert);
      gehoert = k.letztesEreignis;
      for (const e of neu) if (e.art === 'spielFertig') schnell = e.schnell;
      if (istWeg(k.welt)) return;
      if (schnell && neu.some((e) => e.art === 'alienDa')) {
        schnell = false;
        for (const f of k.welt.menschen) if (zuHoeren(k, f)) melde(k, f.id, 'fluestern', f);
      }
      for (const f of k.welt.menschen) {
        if (!zuHoeren(k, f)) continue;
        // Im Durchgang schiebt und kriecht sie, das hört niemand.
        if (f.amBoden && !f.gang && f.tempo > MENSCH.leise) melde(k, f.id, 'schritte', f);
        if (f.zustand === 'knackt') melde(k, f.id, 'ruetteln', f);
      }
      for (const e of neu) {
        const f = 'mensch' in e ? menschVon(k.welt, e.mensch) : undefined;
        if (!f || !zuHoeren(k, f)) continue;
        if (e.art === 'landung' && e.hoehe >= GERAEUSCH.tief) melde(k, f.id, 'poltern', e);
        if (e.art === 'knackZug' && !e.gut) melde(k, f.id, 'scheppern', e);
        if (e.art === 'riegel') melde(k, f.id, 'knacken', e);
      }
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

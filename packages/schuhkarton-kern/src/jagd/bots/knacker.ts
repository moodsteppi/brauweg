/**
 * Wie ein Bot die kurzen Spiele der Menschen spielt: mit dem, was in seiner Sicht steht, mit Pausen und mit Fehlern wie jemand am Handy. Er
 * schickt dieselben Züge wie ein Gerät, auch bei den Spielen, in denen der Finger liegen bleibt. Zahlen: bots/werte.ts (MENSCHEN, KNACKEN_BOT).
 */
import { knackSchritt } from '../knack/index.js';
import { bedeckt } from '../knack/latten.js';
import { gruen, zeigerOrt } from '../knack/schloss.js';
import { zeigt } from '../knack/merken.js';
import type { KnackSicht, KnackZug, Stelle } from '../typen.js';
import { KNACKFELD } from '../werte.js';
import { inSpanne } from './gemeinsam.js';
import { KNACKEN_BOT, type MenschStaerke } from './werte.js';

export interface Knackhand {
  /** Woran er gerade sitzt, und ab wann er anfängt: Erst sieht er hin. */
  woran: string;
  /** Frühestens dann kommt der nächste Zug. */
  um: number;
  /** Der nächste Zug geht daneben. */
  verzieht: boolean;
  /** So weit ist er schon gewischt oder gezogen (Einheiten der Karte). */
  weit: number;
}
export const neueKnackhand = (): Knackhand => ({ woran: '', um: 0, verzieht: false, weit: 0 });

/** Sein Weg mit dem Lappen: oben hin, unten zurück, immer im Kreis. */
function lappen(weit: number): Stelle {
  const { b, h } = KNACKFELD, oben = h / 4, unten = (3 * h) / 4, hoch = h / 2, w = weit % (2 * (b + hoch));
  if (w < b) return [w, oben];
  if (w < b + hoch) return [b, oben + w - b];
  return w < 2 * b + hoch ? [2 * b + hoch - w, unten] : [0, unten - (w - 2 * b - hoch)];
}
/** Die Stelle nach so vielen Metern auf dem Weg. */
function entlang(bahn: readonly Stelle[], weit: number): Stelle {
  for (let i = 1; i < bahn.length; i++) {
    const [ax, ay] = bahn[i - 1]!, [bx, by] = bahn[i]!, l = Math.hypot(bx - ax, by - ay);
    if (weit <= l) return [ax + ((bx - ax) * weit) / l, ay + ((by - ay) * weit) / l];
    weit -= l;
  }
  return bahn.at(-1)!;
}

/** Der nächste Zug, oder null, solange er noch schaut oder wartet. */
export function knackzug(h: Knackhand, { ziel, aufgabe: a, gesperrtBis }: KnackSicht, zeit: number, st: MenschStaerke, zufall: () => number): KnackZug | null {
  const woran = `${ziel.art} ${ziel.nr} ${a.art}`, um = zeit;
  if (h.woran !== woran) { h.woran = woran; h.um = zeit + inSpanne(st.ansehen, zufall()); h.verzieht = zufall() < st.verzieht; h.weit = 0; }
  if (zeit < gesperrtBis) { h.um = Math.max(h.um, gesperrtBis + KNACKEN_BOT.schreck); h.verzieht = false; return null; }
  if (zeit < h.um) return null;
  /** Ein Zug, nach dem er kurz schaut, was als Nächstes kommt. */
  const tippe = (zug: KnackZug, pause = st.zug): KnackZug => { h.um = zeit + inSpanne(pause, zufall()); h.verzieht = zufall() < st.verzieht; return zug; };
  switch (a.art) {
    case 'schloss': {
      const z = zeigerOrt(a, zeit), { von, bis } = gruen(a), drin = z >= von + 0.02 && z <= bis - 0.02;
      return drin !== h.verzieht ? tippe({ spiel: 'schloss', um }) : null;
    }
    case 'hebel': {
      const zug = tippe({ spiel: 'hebel', seite: h.verzieht && a.dran ? (a.dran === 'links' ? 'rechts' : 'links') : a.dran ?? 'links', um }, st.hebel);
      // Zwölfmal hintereinander dasselbe: Da vertut man sich seltener als beim Zielen.
      h.verzieht &&= zufall() < 0.25;
      return zug;
    }
    case 'wischen': {
      const neu = h.weit === 0, bis = h.weit + st.wischt * KNACKEN_BOT.alle, punkte: number[] = [];
      for (let w = neu ? 0 : h.weit; w < bis; w += 20) punkte.push(...lappen(w));
      punkte.push(...lappen(bis));
      h.weit = bis;
      h.um = zeit + KNACKEN_BOT.alle;
      return { spiel: 'wischen', punkte, neu, um };
    }
    case 'latten': {
      const da = a.bretter.map((_, i) => i).filter((i) => !a.weg[i]), falsch = da.find((i) => bedeckt(a, i)), frei = da.filter((i) => !bedeckt(a, i));
      return tippe({ spiel: 'latten', nr: h.verzieht && falsch !== undefined ? falsch : frei[Math.floor(zufall() * frei.length)]!, um });
    }
    case 'draht': {
      if (h.weit === 0) h.weit = a.bahn.slice(1, a.bogen + 1).reduce((l, p, i) => l + Math.hypot(p[0] - a.bahn[i]![0], p[1] - a.bahn[i]![1]), 0);
      const bis = h.weit + st.zieht * KNACKEN_BOT.alle, punkte: number[] = [];
      for (let w = h.weit + 8; w < bis; w += 8) punkte.push(...entlang(a.bahn, w));
      punkte.push(...entlang(a.bahn, bis));
      h.um = zeit + KNACKEN_BOT.alle;
      // Einmal rutscht er ab, irgendwo unterwegs, und fängt dann am letzten Bogen wieder an.
      if (h.verzieht && a.weit > 0.3) { punkte.push(punkte.at(-2)!, punkte.at(-1)! < KNACKFELD.h / 2 ? 0 : KNACKFELD.h); h.verzieht = false; h.weit = 0; } else h.weit = bis;
      return { spiel: 'draht', punkte, um };
    }
    case 'tresor': {
      const fehlt = a.ort - a.stand, schritt = st.sucht * KNACKEN_BOT.alle;
      h.um = zeit + KNACKEN_BOT.alle;
      // Einmal schiebt er über die Stelle hinaus und muss zurück.
      if (h.verzieht && Math.abs(fehlt) < 0.03) { h.verzieht = false; return { spiel: 'tresor', stand: Math.min(1, Math.max(0, a.ort + (a.ort > 0.5 ? -0.25 : 0.25))), um }; }
      return { spiel: 'tresor', stand: a.stand + Math.sign(fehlt) * Math.min(schritt, Math.abs(fehlt)), um };
    }
    case 'merken': {
      if (zeigt(a, zeit)) { h.um = a.zeigtBis + inSpanne(st.zug, zufall()) * 0.6; return null; }
      const gut = a.ziele.find((z) => !a.gefunden.includes(z)) ?? 0, falsch = Array.from({ length: 8 }, (_, i) => i).find((i) => !a.ziele.includes(i))!;
      return tippe({ spiel: 'merken', feld: h.verzieht ? falsch : gut, um });
    }
    case 'wippe': {
      const jetzt = structuredClone(a);
      knackSchritt(jetzt, zeit);
      h.um = zeit + inSpanne(st.kippt, zufall());
      // Er drückt gegen das, wohin der Schlüssel gleich rutscht. In der Mitte lässt er los.
      const gleich = jetzt.lage + jetzt.schwung * KNACKEN_BOT.voraus, druck = Math.abs(gleich) < KNACKEN_BOT.ruhig ? null : gleich > 0 ? 'links' : 'rechts';
      return { spiel: 'wippe', druck, um };
    }
  }
}

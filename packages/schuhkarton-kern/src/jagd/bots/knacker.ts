/**
 * Wie ein Bot die kurzen Spiele der Menschen spielt: mit dem, was in seiner Sicht steht, mit Pausen und mit Fehlern wie jemand am Handy. Er
 * schickt dieselben Züge wie ein Gerät, auch bei den Spielen, in denen der Finger liegen bleibt. Zahlen: bots/werte.ts (MENSCHEN, KNACKEN_BOT).
 */
import { GIESSEN } from '../fensterplatz.js';
import { kurzum, markenBereit, sternwinkel } from '../knack/marken.js';
import { knackSchritt } from '../knack/index.js';
import { gewirr } from '../knack/knoten.js';
import { NIE } from '../knack/laufend.js';
import { bedeckt } from '../knack/latten.js';
import { gruen, zeigerOrt } from '../knack/schloss.js';
import { zeigt } from '../knack/merken.js';
import { besteLinie } from '../knack/trennen.js';
import type { Gewichte, KnackSicht, KnackZug, Stelle } from '../typen.js';
import { KNACK, KNACKFELD, TERRARIUMFELD } from '../werte.js';
import { inSpanne } from './gemeinsam.js';
import { knackzugMehr } from './knacker-mehr.js';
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
  /** Diesen Regler oder Knopf hat er gerade in der Hand, und dorthin will er damit. */
  greift: { nr: number; hin: number | Stelle } | null;
  /** Am Terrarium: Bei diesem Anteil passiert der Fehler, wenn einer passiert. */
  wo: number;
  /** An der Kurbel: Mit diesem Tempo dreht er gerade, und bis dahin bleibt er dabei. */
  kurbel: { tempo: number; bis: number };
}
export const neueKnackhand = (): Knackhand => ({ woran: '', um: 0, verzieht: false, weit: 0, greift: null, wo: 0, kurbel: { tempo: 0, bis: 0 } });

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

/** Welcher Knopf wohin, damit sich möglichst wenig kreuzt; bei gleich viel der kürzeste Weg. Er sieht immer nur den nächsten Zug, wie jemand am Handy. */
function entwirre(knoepfe: readonly Stelle[]): { nr: number; hin: Stelle } {
  const { b, h } = KNACKFELD, { rand } = KNACK.knoten, beste = { nr: 0, hin: knoepfe[0]!, wert: Infinity };
  for (let nr = 0; nr < knoepfe.length; nr++) for (let s = 0; s <= 8; s++) for (let z = 0; z <= 4; z++) {
    const hin: Stelle = [rand + (s * (b - 2 * rand)) / 8, rand + (z * (h - 2 * rand)) / 4], { kreuze, faeden } = gewirr(knoepfe.map((k, i) => (i === nr ? hin : k)));
    const wert = 100 * (kreuze.length + faeden.size) + Math.hypot(hin[0] - knoepfe[nr]![0], hin[1] - knoepfe[nr]![1]) / 10;
    if (wert < beste.wert) Object.assign(beste, { nr, hin, wert });
  }
  return beste;
}
/** Von hier dorthin, aber höchstens so weit. */
const naeher = (von: number, nach: number, weit: number): number => von + Math.max(-weit, Math.min(weit, nach - von));

/** Der nächste Zug, oder null, solange er noch schaut oder wartet. */
export function knackzug(h: Knackhand, { ziel, aufgabe: a, gesperrtBis }: KnackSicht, zeit: number, st: MenschStaerke, zufall: () => number): KnackZug | null {
  const woran = `${ziel.art} ${ziel.nr} ${a.art}`, um = zeit;
  if (h.woran !== woran) { h.woran = woran; h.um = zeit + inSpanne(st.ansehen, zufall()); h.verzieht = zufall() < st.verzieht; h.weit = 0; h.greift = null; if (ziel.art === 'terrarium') h.wo = 0.2 + 0.7 * zufall(); }
  if (zeit < gesperrtBis) { h.um = Math.max(h.um, gesperrtBis + KNACKEN_BOT.schreck); h.verzieht = false; return null; }
  if (zeit < h.um) return null;
  /** Ein Zug, nach dem er kurz schaut, was als Nächstes kommt. */
  const tippe = (zug: KnackZug, pause = st.zug): KnackZug => { h.um = zeit + inSpanne(pause, zufall()); h.verzieht = zufall() < st.verzieht; return zug; };
  switch (a.art) {
    case 'schloss': {
      const z = zeigerOrt(a, zeit), { von, bis } = gruen(a), drin = z >= von + 0.02 && z <= bis - 0.02;
      return drin !== h.verzieht ? tippe({ spiel: 'schloss', um }) : null;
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
    case 'trennen': {
      h.um = zeit + KNACKEN_BOT.alle;
      // Trennt sie schon, lässt er die Finger davon.
      if (a.drinSeit !== null) return { spiel: 'trennen', gewichte: a.gewichte, um };
      if (!h.greift) {
        const soll = besteLinie(a.punkte), fehlt = soll.map((v, i) => Math.abs(v - a.gewichte[i]!)), nr = fehlt.indexOf(Math.max(...fehlt));
        // Einmal dreht er zu weit und muss zurück.
        h.greift = { nr, hin: h.verzieht ? Math.max(-1, Math.min(1, soll[nr]! + Math.sign(soll[nr]! - a.gewichte[nr]!) * 0.5)) : soll[nr]! };
        h.verzieht = false;
      }
      const { nr } = h.greift, hin = h.greift.hin as number, neu = a.gewichte.map((v, i) => (i === nr ? naeher(v, hin, st.dreht * KNACKEN_BOT.alle) : v)) as Gewichte;
      if (neu[nr] === hin) { h.greift = null; h.um = zeit + inSpanne(st.zug, zufall()); }
      return { spiel: 'trennen', gewichte: neu, um };
    }
    case 'knoten': {
      h.um = zeit + KNACKEN_BOT.alle;
      if (a.drinSeit !== null) return { spiel: 'knoten', nr: 0, ort: a.knoepfe[0]!, um };
      if (!h.greift) {
        h.greift = entwirre(a.knoepfe);
        // Einmal zieht er den richtigen Knopf nur halb so weit, wie er müsste.
        if (h.verzieht) { const [x, y] = a.knoepfe[h.greift.nr]!, [zx, zy] = h.greift.hin as Stelle; h.greift.hin = [(x + zx) / 2, (y + zy) / 2]; h.verzieht = false; }
      }
      const { nr } = h.greift, [zx, zy] = h.greift.hin as Stelle, [x, y] = a.knoepfe[nr]!, fehlt = Math.hypot(zx - x, zy - y), k = Math.min(1, (st.schiebt * KNACKEN_BOT.alle) / (fehlt || 1));
      if (k === 1) { h.greift = null; h.um = zeit + inSpanne(st.zug, zufall()); }
      return { spiel: 'knoten', nr, ort: [x + (zx - x) * k, y + (zy - y) * k], um };
    }
    case 'schnitt': {
      h.um = zeit + KNACKEN_BOT.alle;
      const ganz = a.linie.reduce((l, p, i) => (i === 0 ? 0 : l + Math.hypot(p[0] - a.linie[i - 1]![0], p[1] - a.linie[i - 1]![1])), 0), bis = a.weit + KNACKEN_BOT.schneidet * KNACKEN_BOT.alle, [x, y] = entlang(a.linie, bis);
      if (!h.verzieht || a.weit <= h.wo * ganz) return { spiel: 'schnitt', punkte: [x, y], um };
      // Einmal rutscht er nach außen weg, quer zur Linie: Schräg dazu bliebe er dicht daneben, weder falsch noch weiter, und säße dort für immer.
      const [ax, ay] = entlang(a.linie, bis - 4), l = Math.hypot(x - ax, y - ay) || 1;
      const weg = KNACK.schnitt.daneben + 8;
      h.verzieht = false;
      return { spiel: 'schnitt', punkte: [x + ((y - ay) / l) * weg, y - ((x - ax) / l) * weg], um };
    }
    case 'haken': {
      h.um = zeit + KNACKEN_BOT.alle;
      // Hängt er nach einem Fehler wieder an einer Ecke, zieht er von dort los, und diesmal ohne Ruck.
      if (a.ab === null) { h.weit = a.weit * (a.bahn.reduce((l, p, i) => (i === 0 ? 0 : l + Math.hypot(p[0] - a.bahn[i - 1]![0], p[1] - a.bahn[i - 1]![1])), 0) - KNACK.haken.ziel); if (a.patzerUm > NIE) h.verzieht = false; }
      h.weit += KNACKEN_BOT.hakt * KNACKEN_BOT.alle;
      const [x, y] = entlang(a.bahn, h.weit);
      return { spiel: 'haken', ziel: h.verzieht && a.weit > h.wo ? [x > 200 ? x - 60 : x + 60, y] : [x, y], um };
    }
    case 'gloeckchen': {
      h.um = zeit + KNACKEN_BOT.alle;
      const { gegen } = KNACKEN_BOT, halte = (i: 0 | 1): number => Math.max(-1, Math.min(1, -(gegen.ort * a.ort[i] + gegen.schwung * a.schwung[i]) + (zufall() - 0.5) * 0.3));
      if (h.verzieht && a.gehalten > h.wo * KNACK.gloeckchen.halten) { h.um = zeit + KNACKEN_BOT.abgerutscht; h.verzieht = false; return { spiel: 'gloeckchen', neigung: [0.4, 0], um }; }
      return { spiel: 'gloeckchen', neigung: [halte(0), halte(1)], um };
    }
    case 'welle': {
      h.um = zeit + KNACKEN_BOT.alle;
      const { wellen: W, hoehe: H } = KNACK.welle, { hier, ziel } = a, weit = st.dehnt * KNACKEN_BOT.alle;
      // Einmal zieht er sie so weit in die Länge, dass er zurückmuss.
      if (h.verzieht && Math.abs(ziel.wellen - hier.wellen) < W.genau) { h.verzieht = false; return { spiel: 'welle', wellen: ziel.wellen > 2.5 ? ziel.wellen - 0.5 : ziel.wellen + 0.5, hoehe: hier.hoehe, um }; }
      return { spiel: 'welle', wellen: naeher(hier.wellen, ziel.wellen, weit), hoehe: naeher(hier.hoehe, ziel.hoehe, (weit * (H.bis - H.von)) / (W.bis - W.von)), um };
    }
    // Er dreht mit und lässt los, mal mehr, mal weniger genau. Patzt er, hängt er den Sternen ein Stück hinterher.
    case 'marken': {
      if (!markenBereit(a, zeit)) return null;
      const neben = KNACK.marken.genau * (h.verzieht ? 2.2 : 0.8 * zufall()) * (zufall() < 0.5 ? -1 : 1);
      return tippe({ spiel: 'marken', winkel: kurzum(sternwinkel(a, zeit) + neben), um }, st.ansehen);
    }
    // Er kurbelt mal schneller, mal langsamer, und zwischendurch geht ihm die Puste aus: Dann quietscht es.
    case 'kurbeln': {
      const { alle, bleibt, stockt } = KNACKEN_BOT.kurbeln;
      h.um = zeit + alle;
      if (zeit >= h.kurbel.bis) h.kurbel = { tempo: zufall() < st.stockt ? stockt : inSpanne(st.kurbelt, zufall()), bis: zeit + inSpanne(bleibt, zufall()) };
      return { spiel: 'kurbeln', stand: Math.round((a.stand + h.kurbel.tempo * alle) * 1000) / 1000, um };
    }
    // Von sich aus gießt er nicht; er kommt nur hierher, wenn er mitten darin einen Sitz übernimmt.
    case 'giessen': {
      const jetzt = structuredClone(a), { von, bis } = GIESSEN.streifen;
      knackSchritt(jetzt, zeit);
      h.um = zeit + inSpanne(st.kippt, zufall());
      return { spiel: 'giessen', giesst: jetzt.pegel + (jetzt.strahl * GIESSEN.fliesst - 0.25) * KNACKEN_BOT.voraus < (von + bis) / 2, um };
    }
    default: return knackzugMehr(h, a, zeit, st, zufall, tippe);
  }
}

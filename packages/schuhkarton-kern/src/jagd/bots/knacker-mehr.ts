/** Wie ein Bot Kippkasten, Echo, Halbieren, Schatten und Käfer spielt. Gerufen aus knacker.ts, das für alle Spiele Hinsehen, Schreck und Pausen führt. */
import type { KaeferAufgabe, KnackaufgabeMehr } from '../knack/aufgaben.js';
import { nachbar, wegWeiter } from '../knack/echo.js';
import { flaeche, halbiere } from '../knack/halbieren.js';
import { knackSchritt } from '../knack/index.js';
import { nochSo, schnarcht } from '../knack/kaefer.js';
import { falle, loesung } from '../knack/kippkasten.js';
import { sitzt } from '../knack/schatten.js';
import type { KnackZug, Stelle } from '../typen.js';
import { KNACK } from '../werte.js';
import { inSpanne } from './gemeinsam.js';
import type { Knackhand } from './knacker.js';
import { KNACKEN_BOT, type MenschStaerke } from './werte.js';

/** `tippe`: ein Zug, nach dem er kurz schaut, was als Nächstes kommt. */
export function knackzugMehr(h: Knackhand, a: KnackaufgabeMehr, zeit: number, st: MenschStaerke, zufall: () => number, tippe: (zug: KnackZug) => KnackZug): KnackZug | null {
  const um = zeit;
  switch (a.art) {
    case 'kippkasten': {
      if (a.rausUm !== null) { h.um = a.rausUm; return { spiel: 'kippkasten', dreh: null, um }; }
      const gut = loesung(a, a)?.[0] ?? 1, klebt = [1, -1].find((d) => falle(a, { fach: a.fach, dreh: a.dreh + d }).ende === 'klebt');
      return tippe({ spiel: 'kippkasten', dreh: (h.verzieht ? klebt ?? gut : gut) > 0 ? 'rechts' : 'links', um });
    }
    case 'echo': {
      if (zeit < a.spultBis) { h.um = a.spultBis + inSpanne(st.zug, zufall()) * 0.6; return null; }
      // Steht er schon vor der Tür, läuft er manchmal los, bevor sie offen ist.
      const zurTuer = h.verzieht ? (['links', 'rechts', 'hoch', 'runter'] as const).find((hin) => nachbar(a, a.ort, hin) === a.tuer) : undefined, hin = zurTuer ?? wegWeiter(a)?.[0];
      if (!hin) return null;
      const will = h.verzieht && !zurTuer, zug = tippe({ spiel: 'echo', hin, um });
      // Wer es heute eilig hat, hat es bis zur Tür eilig.
      h.verzieht ||= will;
      // Den Weg hat er schon im Kopf, die einzelnen Schritte gehen schnell.
      h.um = zeit + (h.um - zeit) * KNACKEN_BOT.schrittweise;
      return zug;
    }
    case 'halbieren': {
      if (zeit < a.ruhtBis) { h.um = a.ruhtBis + inSpanne(st.zug, zufall()) * 0.6; return null; }
      if (a.geteilt >= a.kleckse.length) return { spiel: 'halbieren', strich: null, um };
      const ecken = a.kleckse[a.geteilt]!, { mitte: [x, y] } = flaeche(ecken), weg = h.verzieht ? KNACKEN_BOT.schief * (zufall() < 0.5 ? -1 : 1) : 0;
      // Durch die Mitte, in ein paar Richtungen überlegt; er nimmt die, in der es am besten aussieht.
      const striche = Array.from({ length: 4 }, (): [Stelle, Stelle] => {
        const w = zufall() * Math.PI, dx = Math.cos(w), dy = Math.sin(w), auf = (l: number): Stelle => [x - dy * weg + dx * l, y + dx * weg + dy * l];
        return [auf(-40), auf(40)];
      });
      const schief = (s: [Stelle, Stelle]): number => Math.abs((halbiere(ecken, s)?.prozent ?? 100) - 50);
      return tippe({ spiel: 'halbieren', strich: striche.reduce((b, s) => (schief(s) < schief(b) ? s : b)), um });
    }
    case 'schatten': {
      h.um = zeit + KNACKEN_BOT.alle;
      if (a.drinSeit !== null) return { spiel: 'schatten', nr: 0, ort: a.dinge[0]!.ort, um };
      if (!h.greift) {
        const nr = a.dinge.findIndex((d) => !sitzt(d)), [x, y] = a.dinge[nr]!.ziel;
        // Einmal zieht er es daran vorbei und muss zurück.
        h.greift = { nr, hin: h.verzieht ? [x + (x > 180 ? -34 : 34), y] : [x, y] };
        h.verzieht = false;
      }
      const { nr } = h.greift, [zx, zy] = h.greift.hin as Stelle, [x, y] = a.dinge[nr]!.ort, fehlt = Math.hypot(zx - x, zy - y), k = Math.min(1, (st.schiebt * KNACKEN_BOT.schattenhand * KNACKEN_BOT.alle) / (fehlt || 1));
      if (k === 1) { h.greift = null; h.um = zeit + inSpanne(st.zug, zufall()); }
      return { spiel: 'schatten', nr, ort: [x + (zx - x) * k, y + (zy - y) * k], um };
    }
    case 'kaefer': return amKaefer(h, a, zeit, st, zufall);
  }
}

/** Er hört auf, sobald er die große Blase bemerkt, und fängt wieder an, wenn es schnarcht. Beides merkt er nach seiner Reaktionszeit; manchmal übersieht er die Blase. */
function amKaefer(h: Knackhand, a: KaeferAufgabe, zeit: number, st: MenschStaerke, zufall: () => number): KnackZug {
  const jetzt = structuredClone(a), { warnt } = KNACK.kaefer;
  knackSchritt(jetzt, zeit);
  // `weit` ist der Schnarcher, für den er schon entschieden hat, was er tut: Er würfelt für jeden einmal, und in der Pause danach bleibt es dabei.
  if (!h.greift || (schnarcht(jetzt) && h.weit !== jetzt.abschnitt)) { h.weit = jetzt.abschnitt; h.verzieht = zufall() < st.verzieht; h.greift = { nr: 0, hin: inSpanne(st.reaktion, zufall()) }; }
  const merkt = h.greift.hin as number, rest = nochSo(jetzt, zeit), seit = jetzt.dauern[jetzt.abschnitt % jetzt.dauern.length]! / KNACK.kaefer.jeSekunde - rest;
  h.um = zeit + KNACKEN_BOT.takt;
  const feilt = schnarcht(jetzt) ? seit >= merkt * KNACKEN_BOT.schnarchtWieder && (h.verzieht || rest > warnt - merkt * KNACKEN_BOT.siehtBlase) : h.verzieht && jetzt.feilt;
  return { spiel: 'kaefer', feilt, um: zeit };
}

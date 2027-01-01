/**
 * Hängt die Vibration an eine Runde, so wie klang/anschluss.ts den Klang:
 *
 *     const weg = verbindeGefuehl(quelle, rolle, { ohr: () => szene.ohr() });
 *
 * Gespürt wird, wenn es im Bild geschieht, und nicht, wenn die Meldung ankommt: Der Bildschirm zeigt die anderen einen Wimpernschlag später, und
 * ein Schlag, der vor der Faust da ist, fühlt sich falsch an. Was man selbst tut, wartet nicht.
 */
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { wellenankunft } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { EreignisSicht, Punkt3, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { VERSATZ } from '../../abgleich';
import { spuere } from '../../oberflaeche/fuehlbar';
import { GEISTERT } from '../klang/zuordnung';
import { GLASPLATZ } from '../modelle/glaslage';
import { ruhig } from './motor';
import { antwortAuf, filmstoss, inkursionsstoss, schritt, welle, type Antwort, type Umstand } from './zuordnung';

/** So oft wird nachgesehen (ms). */
const TAKT_MS = 25;

export interface Gefuehlsquelle {
  beiEreignis(f: (e: EreignisSicht) => void): () => void;
  beiAlienschritt?(f: (ort: Punkt3, staerke: number) => void): () => void;
  /** Etwas auf dem Bild macht genau jetzt ein Geräusch (szene.ts). */
  beiKlang?(f: (name: string, ort: Punkt3, staerke?: number) => void): () => void;
  /** Wie weit die Inkursion ist (klang/inkursionsklang.ts). Mit `ort` sieht sie nur jemand von weitem. */
  beiInkursion?(f: (u: number | null, richtung: -1 | 0 | 1, ort?: { x: number }, unten?: number | null) => void): () => void;
  readonly ablauf: { readonly sicht: Sicht | null; serverzeit(): number };
}
/** Hier zeigt schon das Bild von selbst, was gleich beim Druck geschah: Der eigene Schritt wartet auf niemanden. */
const eigenes = (e: EreignisSicht, s: Sicht): boolean => 'mensch' in e && e.mensch === s.ich.mensch && (e.art === 'sprung' || e.art === 'landung' || e.art === 'schlupf' || e.art === 'durchgang');

export function verbindeGefuehl(quelle: Gefuehlsquelle, rolle: Rolle, wahl: { ohr?(): Punkt3 | undefined } = {}): () => void {
  let wartet: EreignisSicht[] = [], takt = -1;
  /** Je Alien die Welle, die schon durch einen hindurch ist. */
  const war = new Map<number, number>();
  const gib = (a: Antwort): void => { if (!('stumm' in a)) spuere(a); };
  const ich = (): Punkt3 | null => quelle.ablauf.sicht?.ich.figur ?? null;
  const weit = (o: Punkt3): number => { const f = ich(), k = f ?? wahl.ohr?.(); return k ? (f ? Math.hypot(o.x - k.x, o.z - k.z) : Math.hypot(o.x - k.x, o.y - k.y, o.z - k.z)) : Infinity; };
  const umstand = (s: Sicht): Umstand => ({ rolle, ich: s.ich.mensch, weit });
  const sieh = (): void => {
    const s = quelle.ablauf.sicht;
    if (!s) return;
    // Eine neue Runde: Was von der alten noch wartet, geschieht nicht mehr.
    if (s.takt < takt) { wartet = []; war.clear(); }
    takt = s.takt;
    // Das Alien sieht immer das Neueste, die Menschen das Bild von eben.
    const zeit = rolle === 'alien' ? Infinity : quelle.ablauf.serverzeit() - VERSATZ;
    if (wartet.length) {
      const jetzt = wartet.filter((e) => e.um <= zeit);
      wartet = wartet.filter((e) => e.um > zeit);
      for (const e of jetzt) gib(antwortAuf(e, umstand(s)));
    }
    // Von der Welle weiß der Kern nur, wen sie verrät. Spüren soll sie jeder, unter dem sie hindurchläuft.
    const f = ich();
    if (rolle !== 'mensch' || !f) return;
    for (const { nr, horcht: w } of aliensIn(s)) {
      if (!w || war.get(nr) === w.seit) continue;
      const da = wellenankunft(w, f);
      if (zeit < da) continue;
      war.set(nr, w.seit);
      // Wer erst dazukam, als sie schon durch war, spürt nichts mehr.
      if (zeit - da < 0.4) gib(welle(untenDrin(f.y)));
    }
  };
  const abEreignis = quelle.beiEreignis((e) => {
    const s = quelle.ablauf.sicht;
    if (!s) return;
    if (rolle === 'alien' || eigenes(e, s)) gib(antwortAuf(e, umstand(s))); else wartet.push(e);
  });
  const abSchritt = rolle === 'mensch' ? quelle.beiAlienschritt?.((ort, staerke) => { if (staerke < GEISTERT && ich()) gib(schritt(weit(ort), staerke)); }) : undefined;
  /** Ist das der eigene Film? Es läuft immer nur eine Sabotage, die jüngste, und die gehört dem, der sie ausgelöst hat; ein Glas gehört dem, der darin sitzt. */
  const meins = (ort: Punkt3, s: Sicht): boolean => s.ich.mensch !== null && (s.ich.figur ? s.streiche.at(-1)?.mensch === s.ich.mensch : ort === GLASPLATZ[s.ich.mensch]);
  const abKlang = quelle.beiKlang?.((name, ort, staerke = 1) => { const s = quelle.ablauf.sicht; if (s) gib(filmstoss(name, ort, staerke, meins(ort, s), umstand(s))); });
  /** Wo sie im letzten Bild war, oben am Kasten oder unten in der Stadt. */
  let welt: { bei: number; unten: boolean } | null = null;
  const abWelten = quelle.beiInkursion?.((u, _, ort, stadt) => {
    const unten = typeof stadt === 'number', bei = unten ? stadt : u;
    if (bei === null || ort) { welt = null; return; }
    // Springt sie, ist nichts davon gerade erst geschehen.
    if (welt && welt.unten === unten && welt.bei !== bei && Math.abs(welt.bei - bei) < 0.1) gib(inkursionsstoss(welt.bei, bei, unten));
    welt = { bei, unten };
  });
  const uhr = setInterval(sieh, TAKT_MS);
  return () => { clearInterval(uhr); abEreignis(); abSchritt?.(); abKlang?.(); abWelten?.(); ruhig(); };
}

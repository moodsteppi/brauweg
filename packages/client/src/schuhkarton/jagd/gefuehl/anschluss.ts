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
import type { EreignisSicht, Punkt3, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { VERSATZ } from '../../abgleich';
import { spuere } from '../../oberflaeche/fuehlbar';
import { GEISTERT } from '../klang/zuordnung';
import { GLASPLATZ } from '../modelle/glaslage';
import { ruhig } from './motor';
import { antwortAuf, filmstoss, schritt, welle, type Antwort, type Umstand } from './zuordnung';

/** So oft wird nachgesehen (ms). */
const TAKT_MS = 25;

export interface Gefuehlsquelle {
  beiEreignis(f: (e: EreignisSicht) => void): () => void;
  beiAlienschritt?(f: (ort: Punkt3, staerke: number) => void): () => void;
  /** Etwas auf dem Bild macht genau jetzt ein Geräusch (szene.ts). */
  beiKlang?(f: (name: string, ort: Punkt3, staerke?: number) => void): () => void;
  readonly ablauf: { readonly sicht: Sicht | null; serverzeit(): number };
}
/** Hier zeigt schon das Bild von selbst, was gleich beim Druck geschah: Der eigene Schritt wartet auf niemanden. */
const eigenes = (e: EreignisSicht, s: Sicht): boolean => 'mensch' in e && e.mensch === s.ich.mensch && (e.art === 'sprung' || e.art === 'landung' || e.art === 'schlupf' || e.art === 'durchgang');

export function verbindeGefuehl(quelle: Gefuehlsquelle, rolle: Rolle, wahl: { ohr?(): Punkt3 | undefined } = {}): () => void {
  let wartet: EreignisSicht[] = [], takt = -1, war: number | null = null;
  const gib = (a: Antwort): void => { if (!('stumm' in a)) spuere(a); };
  const ich = (): Punkt3 | null => quelle.ablauf.sicht?.ich.figur ?? null;
  const weit = (o: Punkt3): number => { const f = ich(), k = f ?? wahl.ohr?.(); return k ? (f ? Math.hypot(o.x - k.x, o.z - k.z) : Math.hypot(o.x - k.x, o.y - k.y, o.z - k.z)) : Infinity; };
  const umstand = (s: Sicht): Umstand => ({ rolle, ich: s.ich.mensch, weit });
  const sieh = (): void => {
    const s = quelle.ablauf.sicht;
    if (!s) return;
    // Eine neue Runde: Was von der alten noch wartet, geschieht nicht mehr.
    if (s.takt < takt) { wartet = []; war = null; }
    takt = s.takt;
    // Das Alien sieht immer das Neueste, die Menschen das Bild von eben.
    const zeit = rolle === 'alien' ? Infinity : quelle.ablauf.serverzeit() - VERSATZ;
    if (wartet.length) {
      const jetzt = wartet.filter((e) => e.um <= zeit);
      wartet = wartet.filter((e) => e.um > zeit);
      for (const e of jetzt) gib(antwortAuf(e, umstand(s)));
    }
    // Von der Welle weiß der Kern nur, wen sie verrät. Spüren soll sie jeder, unter dem sie hindurchläuft.
    const w = s.alien.horcht, f = ich();
    if (rolle !== 'mensch' || !w || !f || war === w.seit) return;
    const da = wellenankunft(w, f);
    if (zeit < da) return;
    war = w.seit;
    // Wer erst dazukam, als sie schon durch war, spürt nichts mehr.
    if (zeit - da < 0.4) gib(welle(untenDrin(f.y)));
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
  const uhr = setInterval(sieh, TAKT_MS);
  return () => { clearInterval(uhr); abEreignis(); abSchritt?.(); abKlang?.(); ruhig(); };
}

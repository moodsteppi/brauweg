/**
 * Die geheimen Wünsche des Tages.
 *
 * Aufgabe: Morgens vier Wünsche anbieten, je Figur bis zu zwei Stimmen annehmen, dann zwei festlegen. Wer
 * nicht rechtzeitig wählt, überlässt es dem Zufall.
 *
 * Auslöser: welt.uhr.frisch bei Phase 'tag' (neues Angebot, Stimmen und Erfülltes zurücksetzen); Ablauf von
 *   WUNSCH.wahlzeit oder alle Stimmen da (festlegen).
 * Aktion: { art: 'wunsch', wunsch } vom Menschen; nur Wünsche aus dem Angebot, dieselbe Wahl nimmt sie zurück.
 * Schreibt: welt.wuensche. Liest: welt.uhr, welt.menschen.
 * Meldet: wunschGewaehlt, erst wenn beide feststehen. Vorher erfährt das Alien nichts, auch nicht die Zahl der Stimmen.
 * Auszählung: Mehr Stimmen gewinnen, bei Gleichstand entscheidet der Zufall. Wünsche ohne Stimme stehen dabei alle
 *   gleich; wählt niemand, entscheidet also ganz der Zufall.
 * Am Folgetag: Was gestern galt, steht heute nicht zur Wahl. Für alle vier Angebotenen ginge das nicht, es gibt nur
 *   sieben Wünsche.
 * Zahlen: WUNSCH, WUENSCHE. Zufall: k.zufall() mit ziehe() aus zufall.ts.
 * Nicht hier: das Erfüllen (geschenke.ts) und die Herzen (herzAendern in welt.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht, Welt, WunschArt } from './typen.js';
import { menschAnSitz } from './welt.js';
import { WUENSCHE, WUNSCH } from './werte.js';
import { ziehe } from './zufall.js';

const ALLE = Object.keys(WUENSCHE) as WunschArt[];

/** Offen ist die Wahl nur am Tag und nur, bis beide feststehen. */
const wahlOffen = ({ uhr, wuensche: w }: Welt): boolean => uhr.phase === 'tag' && w.angebot.length > 0 && w.gewaehlt.length === 0;

function anbieten({ welt, zufall }: Kontext): void {
  const gestern = welt.wuensche.gewaehlt;
  const angebot = ziehe(ALLE.filter((w) => !gestern.includes(w)), WUNSCH.angebot, zufall);
  welt.wuensche = { angebot, stimmen: {}, gewaehlt: [], erfuellt: [] };
}

/** Haben alle, die noch im Spiel sind, ihre Stimmen vergeben? Wer über der Kante ist, wählt nicht mehr. */
function alleGewaehlt(welt: Welt): boolean {
  const da = welt.menschen.filter((f) => f.ort !== 'frei');
  return da.length > 0 && da.every((f) => (welt.wuensche.stimmen[f.id]?.length ?? 0) >= WUNSCH.waehlen);
}

function festlegen(k: Kontext): void {
  const { angebot, stimmen } = k.welt.wuensche;
  const zahl = (w: WunschArt): number => Object.values(stimmen).filter((s) => s?.includes(w)).length;
  // Erst mischen, dann nach Stimmen ordnen: sort() lässt Gleiche in ihrer Reihenfolge, also entscheidet der Zufall.
  const gewaehlt = ziehe(angebot, angebot.length, k.zufall).sort((a, b) => zahl(b) - zahl(a)).slice(0, WUNSCH.waehlen);
  k.welt.wuensche.gewaehlt = gewaehlt;
  k.welt.wuensche.erfuellt = gewaehlt.map(() => false);
  k.melde({ art: 'wunschGewaehlt', wuensche: [...gewaehlt] });
}

export const wuensche: RegelteilFabrik = () => ({
  name: 'wuensche',
  start(_k: Kontext): void {},
  schritt(k: Kontext, _dt: number): void {
    const { welt } = k, { uhr } = welt;
    if (uhr.phase === 'tag' && uhr.frisch) anbieten(k);
    if (wahlOffen(welt) && (uhr.seit >= WUNSCH.wahlzeit - 1e-6 || alleGewaehlt(welt))) festlegen(k);
  },
  handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
    if (aktion.art !== 'wunsch' || !wahlOffen(welt) || !welt.wuensche.angebot.includes(aktion.wunsch)) return false;
    const f = menschAnSitz(welt, sitz);
    if (!f) return false;
    const { stimmen } = welt.wuensche, bisher = stimmen[f.id] ?? [];
    if (bisher.includes(aktion.wunsch)) stimmen[f.id] = bisher.filter((w) => w !== aktion.wunsch);
    else if (bisher.length < WUNSCH.waehlen) stimmen[f.id] = [...bisher, aktion.wunsch];
    else return false;
    return true;
  },
  // Angebot und Stimmen gibt sicht.ts selbst weiter, und zwar nur an Menschen.
  sicht(_k: Kontext): Teilsicht | null { return null; },
});

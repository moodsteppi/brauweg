/**
 * Der Kaugummiautomat auf E1 und die Knöpfe, mit denen man ihn bezahlt.
 *
 * Acht Knöpfe liegen auf KNOPF_PLAETZE; fehlt einer, wächst alle 12 s einer nach, im Endspurt doppelt so schnell. Der Automat
 * bietet drei Teile an, die stehen bleiben, bis jemand kauft oder ihre Zeit um ist. Was es gibt, sagt lager.ts.
 *
 * Aktionen: { art: 'tun', an: true } in Reichweite öffnet oder schließt die Auswahl. Das ist nur Anzeige: gekauft wird mit
 *   { art: 'kaufen', teil }, wenn das Teil im Angebot ist, genug Knöpfe da sind und der Automat gerade nicht arbeitet.
 * Schreibt: nachschub.automat, Mensch.knoepfe. Knöpfe liegen als Teil mit art 'knopf' in der Welt, aufheben kann sie
 *   lager.ts.
 * Meldet: nachschubAngekuendigt beim Kauf (das Alien soll es sehen), nachschubDa über nachschubKam(), beide mit weg
 *   'automat'.
 * Orte: AUTOMAT, KNOPF_PLAETZE. Zahlen: AUTOMATWERTE. Das Angebot sehen nur Menschen, dafür sorgt sicht.ts; ebenso den Zusatz
 *   `offen` (wer gerade auswählt), er verriete dem Alien sonst, wer dort steht.
 */
import { AUTOMAT, KNOPF_PLAETZE } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import type { Aktion, Kontext, Mensch, MenschId, Punkt3, RegelteilFabrik, Teilsicht, TeilArt, Welt } from '../typen.js';
import { legeTeil, menschAnSitz, menschVon, nachschubKam } from '../welt.js';
import { AUTOMATWERTE, RUNDE, TEIL, istGross } from '../werte.js';
import { naechstesTeil } from './lager.js';

/** So lange steht ein Angebot, das niemand kauft. Gehört nach AUTOMATWERTE in werte.ts, dort fehlt die Zahl noch. */
export const ANGEBOT_STEHT = 30;
/** Spiel für die Rundung beim Vergleichen von Zeiten. */
const EPS = 1e-6;
/** Hier fällt das Gekaufte heraus: eine Automatenbreite vor seiner Mitte, zum Steg hin. */
const AUSWURF: Punkt3 = { x: AUTOMAT.x - AUTOMAT.b, y: AUTOMAT.y, z: AUTOMAT.z };

const nahe = (a: Punkt3, b: Punkt3, weit: number): boolean => Math.hypot(a.x - b.x, a.z - b.z) <= weit && Math.abs(a.y - b.y) <= TEIL.reichweiteHoehe;
const amAutomaten = (f: Mensch): boolean => f.ort === 'arena' && !wirdGefuehrt(f) && nahe(f, AUTOMAT, AUTOMATWERTE.reichweite);
/** Liegt etwas Großes griffbereit? Dann meint Tun das Brett vor dem Automaten und nicht ihn. */
const willAufheben = (welt: Welt, f: Mensch): boolean => f.haende === null && welt.teile.some((t) => istGross(t.art) && nahe(f, t, TEIL.reichweiteTun));

/** Plätze ohne Knopf. Auch einer, der einem Gefangenen dort hingefallen ist, belegt den Platz. */
const freiePlaetze = (welt: Welt): Punkt3[] => KNOPF_PLAETZE.filter((p) => !welt.teile.some((t) => t.art === 'knopf' && nahe(t, p, TEIL.reichweite)));
function nimmEinen<T>(k: Kontext, liste: T[]): T | undefined { return liste.splice(Math.floor(k.zufall() * liste.length), 1)[0]; }

/** `ziehe` ist austauschbar, damit die Tests nicht davon abhängen, was das Lager gerade liefert. */
export const automatMit = (ziehe: typeof naechstesTeil): RegelteilFabrik => () => {
  const offen = new Set<MenschId>();
  let angebotSeit = 0;
  /** Dann wächst der nächste Knopf; null, solange keiner fehlt. */
  let knopfUm: number | null = null;
  /** Plätze, die beim letzten Hinsehen frei waren, und die seit dem letzten neuen Knopf geleerten. */
  let warenFrei: Punkt3[] = [], geleert: Punkt3[] = [];

  function legeKnoepfe(k: Kontext): void {
    // Erst auf jede Ebene einen, sonst fehlt mal eine ganz.
    for (const y of new Set(KNOPF_PLAETZE.map((p) => p.y))) legeTeil(k.welt, 'knopf', nimmEinen(k, freiePlaetze(k.welt).filter((p) => p.y === y))!);
    while (KNOPF_PLAETZE.length - freiePlaetze(k.welt).length < AUTOMATWERTE.knoepfe) legeTeil(k.welt, 'knopf', nimmEinen(k, freiePlaetze(k.welt))!);
    warenFrei = freiePlaetze(k.welt);
  }

  function knoepfeWachsen(k: Kontext): void {
    const { welt } = k, frei = freiePlaetze(welt);
    geleert.push(...frei.filter((p) => !warenFrei.includes(p)));
    warenFrei = frei;
    if (KNOPF_PLAETZE.length - frei.length >= AUTOMATWERTE.knoepfe) { knopfUm = null; return; }
    const dauer = AUTOMATWERTE.knopfNach / (welt.uhr.phase === 'endspurt' ? RUNDE.endspurtFaktor : 1);
    // Beginnt der Endspurt mitten im Warten, gilt gleich die kürzere Zeit.
    knopfUm = Math.min(knopfUm ?? Infinity, welt.zeit + dauer);
    if (welt.zeit < knopfUm - EPS) return;
    // Nicht dort, wo eben erst einer lag: Sonst bliebe man einfach stehen und wartete.
    legeTeil(welt, 'knopf', nimmEinen(k, frei.filter((p) => !geleert.includes(p))) ?? nimmEinen(k, frei)!);
    geleert = [];
    warenFrei = freiePlaetze(welt);
    knopfUm = warenFrei.length > KNOPF_PLAETZE.length - AUTOMATWERTE.knoepfe ? welt.zeit + dauer : null;
  }

  /** Drei verschiedene Teile. Gibt das Lager gerade nur Dringendes her, darf sich etwas wiederholen; gibt es zu wenig, null. */
  function neuesAngebot(k: Kontext): TeilArt[] | null {
    const da: TeilArt[] = [], doppelt: TeilArt[] = [];
    for (let i = 0; i < AUTOMATWERTE.auswahl ** 2 && da.length < AUTOMATWERTE.auswahl; i++) {
      const art = ziehe(k, 'automat');
      if (!art) return null;
      (da.includes(art) ? doppelt : da).push(art);
    }
    return [...da, ...doppelt].slice(0, AUTOMATWERTE.auswahl);
  }

  function kaufen(k: Kontext, f: Mensch, teil: TeilArt): boolean {
    const { automat } = k.welt.nachschub;
    if (!amAutomaten(f) || automat.arbeitet || !automat.angebot.includes(teil) || f.knoepfe < AUTOMATWERTE.preis) return false;
    f.knoepfe -= AUTOMATWERTE.preis;
    automat.arbeitet = { mensch: f.id, teil, seit: k.welt.zeit };
    automat.angebot = [];
    offen.delete(f.id);
    k.melde({ art: 'nachschubAngekuendigt', weg: 'automat', x: AUTOMAT.x, y: AUTOMAT.y, z: AUTOMAT.z });
    return true;
  }

  return {
    name: 'automat',
    start(k: Kontext): void { legeKnoepfe(k); },
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, { automat } = welt.nachschub;
      knoepfeWachsen(k);
      for (const id of offen) if (!amAutomaten(menschVon(welt, id)!)) offen.delete(id);
      if (automat.arbeitet) {
        if (welt.zeit < automat.arbeitet.seit + AUTOMATWERTE.dauer - EPS) return;
        // Auch wenn der Käufer inzwischen gefangen ist: Bezahlt ist bezahlt, dann holt es eben ein anderer.
        const { teil } = automat.arbeitet;
        automat.arbeitet = null;
        legeTeil(welt, teil, AUSWURF);
        nachschubKam(k, 'automat', [teil], AUSWURF);
      }
      if (automat.angebot.length > 0 && welt.zeit < angebotSeit + ANGEBOT_STEHT - EPS) return;
      // Hat das Lager nichts (Arena voll), bleibt das alte Angebot stehen, bis es wieder etwas gibt.
      const neu = neuesAngebot(k);
      if (neu) { automat.angebot = neu; angebotSeit = welt.zeit; }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (!f) return false;
      if (aktion.art === 'kaufen') return kaufen(k, f, aktion.teil);
      if (aktion.art !== 'tun' || !aktion.an || !amAutomaten(f) || willAufheben(k.welt, f)) return false;
      if (!offen.delete(f.id)) offen.add(f.id);
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return { nurMenschen: { offen: [...offen].sort() } }; },
  };
};
export const automat = automatMit(naechstesTeil);

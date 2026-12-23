/**
 * Wer gewonnen hat. Läuft als letzter Regelteil, sieht also alles, was in diesem Takt geschah.
 *
 * Aufgabe: welt.ergebnis setzen, sobald es feststeht:
 *   - zahlEntkommen(welt) >= k.zahlen.muessenEntkommen: Menschen, 'entkommen', sofort in jeder Phase;
 *   - Phase 'ende' ohne Ergebnis: Herzen < k.zahlen.brauchtHerzen: Menschen, 'zuWenigHerzen'; sonst Alien, 'alleVersorgt'.
 * Danach wechselt phasen.ts von selbst auf 'ende', und runde.ts meldet das Ereignis `ende`.
 *
 * Schreibt: nur welt.ergebnis. Liest: welt.menschen, welt.herzen, welt.uhr.
 * Nicht hier: Herzen ändern (herzAendern in welt.ts, gerufen von geschenke.ts und pruefen.ts).
 *
 * Zusatz für die Anzeige (Sicht.teile.wertung): `stand` in jedem Takt für alle, `auszeichnungen` erst am Ende.
 * Auszeichnungen beruhen nur auf Gezähltem: Ereignisse über k.ereignisseSeit(), dazu Zustände und Geräusche der
 * Welt, als Liste aus { sitz, titel, art, wert }; `titel` je Sprache liest die Ergebnisseite. Hat niemand etwas dafür getan, gibt es sie in dieser Runde nicht. Zahlen: AUSZEICHNUNG.
 */
import { grundflaeche, klemme } from './haus.js';
import type { Aktion, Ereignis, Json, Kontext, MenschId, RegelteilFabrik, Teilsicht, Welt, Zahlen } from './typen.js';
import { moebelVon, zahlEntkommen } from './welt.js';
import { AUSZEICHNUNG, HERZEN, WUNSCH, ZEITEN } from './werte.js';

// ---------------------------------------------------------------- Zwischenstand

export interface Zwischenstand {
  /** So viele Herzen fehlen dem Alien noch. */
  herzenFehlen: number;
  /** So viele kann es höchstens noch bekommen: offene Wünsche heute und zwei je Tag, der noch kommt. */
  herzenMoeglich: number;
  /** So viele Menschen müssen noch über die Kante. */
  entkommenFehlen: number;
}

/** Nur aus dem gerechnet, was ohnehin alle wissen: Tag, Herzen, erfüllte Wünsche, Entkommene. */
export function zwischenstand(welt: Welt, zahlen: Zahlen): Zwischenstand {
  const { uhr, wuensche } = welt;
  const heute = uhr.phase === 'tag' ? WUNSCH.waehlen - wuensche.erfuellt.filter(Boolean).length : 0;
  const spaeter = uhr.phase === 'tag' || uhr.phase === 'nacht' ? (ZEITEN.tage - uhr.tag) * WUNSCH.waehlen : 0;
  return {
    herzenFehlen: Math.max(0, zahlen.brauchtHerzen - welt.herzen),
    herzenMoeglich: (heute + spaeter) * HERZEN.erfuellt,
    entkommenFehlen: Math.max(0, zahlen.muessenEntkommen - zahlEntkommen(welt)),
  };
}

// ---------------------------------------------------------------- Auszeichnungen

/** Was über einen Menschen gezählt wird. Nur Gezähltes führt zu einer Auszeichnung. */
interface Zaehler { graben: number; grabLaerm: number; bluffs: number; versteckt: number; geschleppt: number; frei: number | null }

export type AuszeichnungArt = keyof typeof AUSZEICHNUNG.titel;

/** Ein Eintrag je Sitz: Bei Gleichstand bekommen alle, die gleichauf liegen, dieselbe. */
export interface Auszeichnung {
  art: AuszeichnungArt;
  sitz: number;
  titel: { de: string; en: string };
  /**
   * Die gezählte Zahl dahinter: Lärm je Sekunde Graben, getäuschte Prüfungen, Sekunden im Versteck,
   * geschleppte Meter, Sekunde der Flucht, erfüllte Wünsche, Funde.
   */
  wert: number;
}

const rund = (w: number): number => Math.round(w * 100) / 100;

function vergib(welt: Welt, zaehler: ReadonlyMap<MenschId, Zaehler>, erfuellt: number, funde: number): Auszeichnung[] {
  const liste: Auszeichnung[] = [];
  const ehre = (art: AuszeichnungArt, sitz: number, wert: number): void => { liste.push({ art, sitz, titel: { ...AUSZEICHNUNG.titel[art] }, wert }); };
  /** `wert` liefert null, wenn jemand dafür nicht in Frage kommt. Kommt niemand in Frage, gibt es sie nicht. */
  const beste = (art: AuszeichnungArt, wert: (z: Zaehler) => number | null, wenigerIstBesser = false): void => {
    const werte = welt.menschen.flatMap((f) => { const w = wert(zaehler.get(f.id)!); return w === null ? [] : [{ sitz: f.sitz, w: rund(w) }]; });
    if (werte.length === 0) return;
    const spitze = werte.map((e) => e.w).reduce((a, b) => (wenigerIstBesser ? Math.min(a, b) : Math.max(a, b)));
    for (const e of werte) if (e.w === spitze) ehre(art, e.sitz, spitze);
  };
  const ab = (w: number, grenze: number): number | null => (w >= grenze ? w : null);
  beste('leisesterGraeber', (z) => (z.graben >= AUSZEICHNUNG.grabenAb ? z.grabLaerm / z.graben : null), true);
  beste('besterBluff', (z) => ab(z.bluffs, 1));
  beste('bestesVersteck', (z) => ab(z.versteckt, AUSZEICHNUNG.versteckAb));
  beste('fleissigsterSchlepper', (z) => ab(z.geschleppt, AUSZEICHNUNG.schleppenAb));
  beste('ersterUeberDerKante', (z) => z.frei, true);
  if (erfuellt >= AUSZEICHNUNG.grosszuegigAb) ehre('grosszuegigesAlien', welt.alien.sitz, erfuellt);
  if (funde > 0) ehre('spuernase', welt.alien.sitz, funde);
  return liste;
}

// ---------------------------------------------------------------- Regelteil

export const wertung: RegelteilFabrik = () => {
  const zaehler = new Map<MenschId, Zaehler>();
  let erfuellt = 0, funde = 0;
  let letztesEreignis = 0, letztesGeraeusch = 0;
  let amMoebel: { moebel: number; menschen: MenschId[] } | null = null;
  let auszeichnungen: Auszeichnung[] = [];

  /** Wer steht sichtbar so nah am Möbel, dass die Prüfung ihm gelten konnte? */
  function daneben(welt: Welt, moebel: number): MenschId[] {
    const m = moebelVon(welt, moebel);
    if (!m) return [];
    const { x, z, b, t } = grundflaeche(m);
    return welt.menschen
      .filter((f) => f.ort === 'haus' && f.versteckIn === null)
      .filter((f) => Math.hypot(f.x - klemme(f.x, x - b / 2, x + b / 2), f.z - klemme(f.z, z - t / 2, z + t / 2)) <= AUSZEICHNUNG.bluffWeite)
      .map((f) => f.id);
  }

  function ergebnisZaehlen(welt: Welt, e: Ereignis): void {
    if (e.art === 'wunschErfuellt') erfuellt++;
    else if (e.art === 'entkommen') { const z = zaehler.get(e.mensch)!; z.frei ??= e.um; }
    else if (e.art === 'geprueft' || e.art === 'kisteGeschuettelt') {
      if (e.gefunden) { funde++; return; }
      // Beim Anheben gemerkt: Bis zum Ergebnis kann der Bluffer schon weggelaufen sein.
      const wer = amMoebel?.moebel === e.moebel ? amMoebel.menschen : daneben(welt, e.moebel);
      for (const id of wer) zaehler.get(id)!.bluffs++;
    }
  }

  function zaehlen(k: Kontext, dt: number): void {
    const { welt } = k, { prueft } = welt.alien;
    for (const e of k.ereignisseSeit?.(letztesEreignis) ?? []) { letztesEreignis = e.nr; ergebnisZaehlen(welt, e); }
    if (!prueft) amMoebel = null;
    else if (amMoebel?.moebel !== prueft.moebel) amMoebel = { moebel: prueft.moebel, menschen: daneben(welt, prueft.moebel) };
    for (const f of welt.menschen) {
      const z = zaehler.get(f.id)!;
      if (f.zustand === 'graebt') z.graben += dt;
      if (f.versteckIn !== null) z.versteckt += dt;
      if (f.zieht !== null || f.traegt !== null) z.geschleppt += f.tempo * dt;
    }
    for (const g of welt.laerm.geraeusche) {
      if (g.id <= letztesGeraeusch) continue;
      letztesGeraeusch = g.id;
      if (g.art === 'graben' && g.von !== null) zaehler.get(g.von)!.grabLaerm += g.staerke;
    }
  }

  function entscheiden({ welt, zahlen }: Kontext): void {
    if (welt.ergebnis) return;
    if (zahlEntkommen(welt) >= zahlen.muessenEntkommen) welt.ergebnis = { sieger: 'menschen', grund: 'entkommen' };
    else if (welt.uhr.phase !== 'ende') return;
    else if (welt.herzen < zahlen.brauchtHerzen) welt.ergebnis = { sieger: 'menschen', grund: 'zuWenigHerzen' };
    else welt.ergebnis = { sieger: 'alien', grund: 'alleVersorgt' };
  }

  return {
    name: 'wertung',
    start(k: Kontext): void {
      for (const f of k.welt.menschen) zaehler.set(f.id, { graben: 0, grabLaerm: 0, bluffs: 0, versteckt: 0, geschleppt: 0, frei: null });
    },
    schritt(k: Kontext, dt: number): void {
      zaehlen(k, dt);
      entscheiden(k);
      if (k.welt.uhr.phase === 'ende') auszeichnungen = vergib(k.welt, zaehler, erfuellt, funde);
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht({ welt, zahlen }: Kontext): Teilsicht | null {
      const stand: Record<string, Json> = { ...zwischenstand(welt, zahlen) };
      // Erst am Ende: Vorher verriete schon das Dasein einer Auszeichnung, dass jemand gräbt.
      if (welt.uhr.phase !== 'ende') return { alle: { stand } };
      return { alle: { stand, auszeichnungen: auszeichnungen.map((a) => ({ ...a, titel: { ...a.titel } })) } };
    },
  };
};

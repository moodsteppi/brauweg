/**
 * Brosiedler-Kern: ein Takt Wirtschaft — Betriebe, Häuser, Kasse.
 *
 * Die Regeln sind die der Wirtschafts-Probe, nur auf viele Inseln verteilt:
 *
 * - Ein Betrieb nimmt seinen Rohstoff beim Start aus dem Lager seiner Insel
 *   (sonst arbeiten zwei Bäckereien auf dasselbe eine Mehl) und liefert nach
 *   `takte` Sekunden eine Einheit ab. Er braucht eine Straße zu einem Lager;
 *   ist der Weg lang, arbeitet er langsamer (grober Weglängen-Abschlag statt
 *   laufender Träger, Plan Abschnitt 4).
 * - Häuser bekommen Waren nur über einen Marktplatz in Reichweite (Plan,
 *   Abschnitt 2). Eine eigene Straße brauchen sie nicht: Der Marktplatz hängt
 *   am Netz, das Haus am Marktplatz.
 * - Höhere Stufen werden zuerst bedient, innerhalb einer Stufe die ältesten
 *   Häuser (Probe: Gleichverteilung ließe alle Häuser in derselben Sekunde
 *   aufsteigen).
 * - Mangel senkt die Zufriedenheit langsam bis null. Es brennt nichts ab, es
 *   zieht niemand weg, es steigt niemand ab, und der Steuer-Sockel (40 %)
 *   bleibt. So kann der Mangel die Kasse nie so leeren, dass der Betrieb, der
 *   ihn behebt, unbezahlbar wird.
 */

import type { Stufe, Ware } from './katalog';
import { DIENSTBIT, GEBAEUDE, HUEGEL, STRAND, STUFEN, STUFENWERTE, WERTE, WIESE, beduerfnisse } from './katalog';
import type { Dienst } from './katalog';
import { belege, feldGeaendert, imEinfluss, markiere, melde, sicher } from './abgeleitet';
import { baeumeBei, faelle, waldTakt, waldfaktor } from './wald';
import type { Gebaeude, Spielstand } from './typen';

export const BEDUERFNISSE: Record<Stufe, ReturnType<typeof beduerfnisse>> = {
  bauern: beduerfnisse('bauern'),
  buerger: beduerfnisse('buerger'),
  kaufleute: beduerfnisse('kaufleute'),
  adel: beduerfnisse('adel'),
};

/** Faktor für die Arbeitsgeschwindigkeit nach Weglänge zum Lager. */
export function wegfaktor(weglaenge: number): number {
  if (weglaenge <= WERTE.wegFrei) return 1;
  const anteil = (weglaenge - WERTE.wegFrei) / (WERTE.wegAbfallBis - WERTE.wegFrei);
  return Math.max(WERTE.wegMin, 1 - anteil * (1 - WERTE.wegMin));
}

/** Häuser je Spieler und Stufe — für die Vorhut beim gesperrten Aufstieg. */
function zaehleStufen(stand: Spielstand): number[][] {
  const r = stand.spieler.map(() => [0, 0, 0, 0]);
  for (const g of stand.gebaeude) if (g.haus && g.besitzer >= 0 && r[g.besitzer]) r[g.besitzer][STUFEN.indexOf(g.haus.stufe)] += 1;
  return r;
}

export function produziere(stand: Spielstand): void {
  const a = stand.abgeleitet;
  for (const g of stand.gebaeude) {
    const b = GEBAEUDE[g.art].betrieb;
    if (!b || g.stillgelegt) continue;
    const insel = stand.inseln[g.insel];
    if (insel.besitzer !== g.besitzer) continue;
    const weg = a.anschluss.get(g.id) ?? -1;
    if (weg < 0) continue;
    const lager = insel.lager;
    if (!g.laeuft) {
      if (lager[b.ware] >= a.lagerMax[g.insel]) continue;
      let fehlt = false;
      for (const r of b.rohstoffe) if (lager[r] < 1) fehlt = true;
      if (fehlt) continue;
      // Der Holzfäller zählt beim Arbeitsbeginn seinen Wald; ohne Baum fängt er nicht an.
      if (GEBAEUDE[g.art].lage.wald) {
        g.wald = baeumeBei(stand, g, WERTE.waldReichweite);
        if (g.wald === 0) continue;
      }
      for (const r of b.rohstoffe) lager[r] -= 1;
      g.laeuft = true;
      g.fortschritt = 0;
    }
    const wald = GEBAEUDE[g.art].lage.wald ? waldfaktor(g.wald) : 1;
    g.fortschritt = Math.min(b.takte, g.fortschritt + wegfaktor(weg) * wald);
    if (g.fortschritt >= b.takte - 1e-9) {
      // Abgeliefert wird nur eine ganze Einheit in freien Platz. Sonst nahm
      // ein Lager mit 39,5 von 40 noch eine an, und zwei Betriebe, die beim
      // selben freien Platz anfingen (oder deren Lager eine Route inzwischen
      // gefüllt hat), lieferten beide. Das fertige Stück wartet im Betrieb.
      if (a.lagerMax[g.insel] - lager[b.ware] < 1 - 1e-9) continue;
      // Jedes Holz kostet einen Baum — gefällt erst bei der Ablieferung. Ist
      // keiner mehr da (der Nachbar war schneller), gibt es auch kein Holz.
      if (!GEBAEUDE[g.art].lage.wald || faelle(stand, g)) lager[b.ware] += 1;
      g.laeuft = false;
      g.fortschritt = 0;
    }
  }
}

export function versorge(stand: Spielstand): void {
  const a = stand.abgeleitet;
  const stufen = zaehleStufen(stand);
  const { versorgungsschwelle, dauer } = WERTE.aufstieg;
  const { anstieg, abfall } = WERTE.zufriedenheit;
  for (const insel of stand.inseln) {
    if (insel.besitzer < 0) continue;
    const liste = a.haeuser[insel.id];
    const fehlt = new Set<Ware>();
    const lager = insel.lager;
    for (const h of liste) {
      const haus = h.haus;
      if (!haus || h.besitzer !== insel.besitzer) continue;
      const bewohner = STUFENWERTE[haus.stufe].bewohner;
      const dienste = a.dienste.get(h.id) ?? 0;
      const markt = (dienste & DIENSTBIT.marktplatz) !== 0;
      const liste2 = BEDUERFNISSE[haus.stufe];
      let erfuellt = 0;
      let mangel = 0;
      for (let idx = 0; idx < liste2.length; idx++) {
        const b = liste2[idx];
        if (b.art === 'ware') {
          const ware = b.id as Ware;
          const noetig = (bewohner * b.rate) / 60;
          const gegeben = markt ? Math.min(noetig, lager[ware]) : 0;
          lager[ware] -= gegeben;
          erfuellt += gegeben / noetig;
          if (gegeben < noetig - 1e-12) {
            mangel |= 1 << idx;
            fehlt.add(ware);
          }
        } else if (dienste & DIENSTBIT[b.id as Dienst]) {
          erfuellt += 1;
        } else {
          mangel |= 1 << idx;
        }
      }
      haus.mangel = mangel;
      const jetzt = erfuellt / liste2.length;
      // Glättung über etwa 20 Sekunden (Probe).
      haus.versorgung += (jetzt - haus.versorgung) / 20;
      const voll = haus.versorgung >= versorgungsschwelle;
      const delta = voll ? anstieg : -abfall * (1 - haus.versorgung);
      haus.zufriedenheit = Math.min(1, Math.max(0, haus.zufriedenheit + delta / 60));
      const idx = STUFEN.indexOf(haus.stufe);
      if (idx < STUFEN.length - 1) {
        // Ein kurzer Mangel soll den Weg zum Aufstieg bremsen, nicht auf null setzen.
        haus.zaehler = voll ? Math.min(dauer, haus.zaehler + 1) : Math.max(0, haus.zaehler - 2);
        if (haus.zaehler >= dauer) steigeAuf(stand, h, stufen);
        // Nicht mehr aufstiegsbereit: Dann wartet es auch nicht auf Platz —
        // sonst meldete die Oberfläche Platzmangel, wo längst Brot fehlt.
        else haus.wartetAufPlatz = false;
      }
    }
    meldeMangel(stand, insel.id, fehlt);
  }
}

/** Mangel melden, sobald er 30 s anhält — kürzere Lücken sind nur Takt-Rauschen (Probe). */
function meldeMangel(stand: Spielstand, inselId: number, fehlt: Set<Ware>): void {
  const insel = stand.inseln[inselId];
  for (const ware of Object.keys(insel.mangelSeit) as Ware[]) {
    if (!fehlt.has(ware)) delete insel.mangelSeit[ware];
  }
  for (const ware of fehlt) {
    const seit = insel.mangelSeit[ware];
    if (seit === undefined) insel.mangelSeit[ware] = stand.takt;
    else if (stand.takt - seit === 30) melde(stand, insel.besitzer, 'mangel', { insel: inselId, ware });
  }
}

/** Wo passt das Stadtpalais (2 × 2) hin, wenn das Haus eine Ecke davon bleibt? */
export function palastPlatz(stand: Spielstand, h: Gebaeude): [number, number] | null {
  const k = stand.karte;
  for (const [ox, oy] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]) {
    const x = h.x - ox;
    const y = h.y - oy;
    let passt = true;
    for (let dy = 0; dy < 2 && passt; dy++) {
      for (let dx = 0; dx < 2 && passt; dx++) {
        const fx = x + dx;
        const fy = y + dy;
        if (fx === h.x && fy === h.y) continue;
        if (fx < 0 || fy < 0 || fx >= k.breite || fy >= k.hoehe) {
          passt = false;
          continue;
        }
        const i = fy * k.breite + fx;
        const b = k.boden[i];
        if (k.insel[i] !== h.insel || (b !== STRAND && b !== WIESE && b !== HUEGEL) || k.belegt[i] || k.strasse[i]) passt = false;
        else if (!imEinfluss(stand, h.besitzer, i)) passt = false;
      }
    }
    if (passt) return [x, y];
  }
  return null;
}

export function steigeAuf(stand: Spielstand, h: Gebaeude, stufen: number[][]): void {
  const haus = h.haus!;
  const von = STUFEN.indexOf(haus.stufe);
  const nach = von + 1;
  const ziel = STUFEN[nach];
  const s = stand.spieler[h.besitzer];
  // Gesperrt heißt: Nur die Vorhut darf noch (von Robin abgesegnet). Ein
  // Spieler will die neue Stufe sehen, bevor er ihre Ketten baut.
  // `wartetAufPlatz` gilt nur, solange wirklich allein der Platz fehlt.
  if (s.aufstiegSperre[nach] && stufen[h.besitzer][nach] >= WERTE.aufstieg.vorhut) {
    haus.wartetAufPlatz = false;
    return;
  }
  const lager = stand.inseln[h.insel].lager;
  const kosten = STUFENWERTE[ziel].aufstieg;
  for (const [b, menge] of Object.entries(kosten) as [keyof typeof kosten, number][]) {
    if (lager[b] < menge) {
      haus.wartetAufPlatz = false;
      return;
    }
  }
  const taler = STUFENWERTE[ziel].aufstiegTaler;
  if (taler > 0 && s.taler < taler) {
    haus.wartetAufPlatz = false;
    return;
  }
  let platz: [number, number] | null = null;
  if (GEBAEUDE[STUFENWERTE[ziel].haus].groesse === 2) {
    platz = palastPlatz(stand, h);
    if (!platz) {
      if (!haus.wartetAufPlatz) melde(stand, h.besitzer, 'aufstieg_wartet_platz', { gebaeude: h.id });
      haus.wartetAufPlatz = true;
      return;
    }
  }
  for (const [b, menge] of Object.entries(kosten) as [keyof typeof kosten, number][]) lager[b] -= menge;
  s.taler -= taler;
  if (platz) {
    belege(stand, h, 0);
    h.x = platz[0];
    h.y = platz[1];
  }
  h.art = STUFENWERTE[ziel].haus;
  if (platz) {
    belege(stand, h, h.id);
    const k = stand.karte;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const i = (h.y + dy) * k.breite + h.x + dx;
        if (k.baum[i]) {
          k.baum[i] = 0;
          feldGeaendert(stand, i);
        }
      }
    }
  }
  haus.stufe = ziel;
  haus.zaehler = 0;
  haus.wartetAufPlatz = false;
  stufen[h.besitzer][von] -= 1;
  stufen[h.besitzer][nach] += 1;
  markiere(stand, h.insel);
  stand.gebaeudeVersion += 1;
  melde(stand, h.besitzer, 'haus_aufgestiegen', { gebaeude: h.id, stufe: ziel });
  if (nach > s.hoechsteStufe) {
    s.hoechsteStufe = nach;
    melde(stand, h.besitzer, 'stufe_erreicht', { stufe: ziel });
  }
}

/** Steuer und Unterhalt je Spieler und Minute (ohne die Kasse zu ändern). */
export function bilanz(stand: Spielstand): { steuer: number[]; unterhalt: number[] } {
  const steuer = stand.spieler.map(() => 0);
  const unterhalt = stand.spieler.map(() => 0);
  const grund = WERTE.zufriedenheit.steuerGrund;
  for (const g of stand.gebaeude) {
    if (g.besitzer < 0 || g.besitzer >= stand.spieler.length) continue;
    if (g.haus) {
      const w = STUFENWERTE[g.haus.stufe];
      steuer[g.besitzer] += w.bewohner * w.steuer * (grund + (1 - grund) * g.haus.zufriedenheit);
    } else {
      const u = GEBAEUDE[g.art].unterhalt;
      unterhalt[g.besitzer] += g.stillgelegt ? u * WERTE.stillgelegtUnterhalt : u;
    }
  }
  return { steuer, unterhalt };
}

export function kasse(stand: Spielstand, schiffsUnterhalt: number[]): void {
  const { steuer, unterhalt } = bilanz(stand);
  for (const s of stand.spieler) {
    s.steuer = steuer[s.id];
    s.unterhalt = unterhalt[s.id] + (schiffsUnterhalt[s.id] ?? 0);
    s.taler += (s.steuer - s.unterhalt) / 60;
  }
}

export function wirtschaftTakt(stand: Spielstand, schiffsUnterhalt: number[]): void {
  sicher(stand);
  produziere(stand);
  waldTakt(stand);
  versorge(stand);
  kasse(stand, schiffsUnterhalt);
}

/**
 * Brosiedler-Kern: die Zeit.
 *
 * `takt` ist der genaue Weg: Sekunde für Sekunde, mit Bots, Schiffen, Kampf.
 * Er ist deterministisch — gleicher Stand und gleiche Befehle ergeben
 * bitgleich denselben Stand, die Voraussetzung für den späteren Gleichschritt.
 *
 * `nachrechnen` ist der grobe Offline-Weg für bis zu 8 Stunden (Plan,
 * Abschnitt 1 und 8). Er rechnet in Minutenschritten mit Bilanzen je Insel:
 *
 * - Betriebe liefern ihre Rate, solange Rohstoff und Lagerplatz da sind —
 *   in Kettenreihenfolge, damit das Mehl dieser Minute schon Brot werden kann.
 * - Häuser verbrauchen wie online; die Zufriedenheit steigt bei Versorgung,
 *   sinkt aber nicht (keine Strafe für Abwesenheit, Plan Abschnitt 11).
 * - Die Kasse wächst um die Bilanz, schrumpft aber nicht.
 * - Handelsrouten tauschen je vollem Umlauf einmal Ladung, nach der
 *   Fahrzeit der echten Strecke.
 * - Der Wald steht still (kein Fällen, kein Nachwuchs), der Händler legt
 *   nicht an.
 * - Keine Aufstiege, keine Bots, kein Kampf, keine Piraten: Wer zurückkommt,
 *   soll eine Siedlung vorfinden, die er wiedererkennt, nur mit vollen Lagern.
 */

import type { Ware } from './katalog';
import { BOTWERTE, DIENSTBIT, GEBAEUDE, HERSTELLER, SCHIFFE, STUFENWERTE, WAREN, WERTE } from './katalog';
import { lagerMaxVon, sicher } from './abgeleitet';
import { botHandelt } from './bots';
import { weglaenge } from './raster';
import { bedieneHalt, feldVon, hafenAuf, haendlerNachfuellen, schiffeTakt, schiffsUnterhalt, weg } from './schiffe';
import type { Spielstand } from './typen';
import { BEDUERFNISSE, bilanz, wegfaktor, wirtschaftTakt } from './wirtschaft';
import { zieleTakt } from './ziele';
import { waldfaktor } from './wald';

function einTakt(stand: Spielstand): void {
  stand.takt += 1;
  for (const s of stand.spieler) {
    if (!s.bot || stand.takt < s.bot.naechsteHandlung) continue;
    botHandelt(stand, s.id);
    s.bot.naechsteHandlung = stand.takt + BOTWERTE[s.bot.staerke].takt;
  }
  wirtschaftTakt(stand, schiffsUnterhalt(stand));
  schiffeTakt(stand);
  haendlerNachfuellen(stand);
  if (stand.takt % 10 === 0) zieleTakt(stand);
}

/** `n` Spielsekunden weiter. Ändert den Stand an Ort und Stelle und gibt ihn zurück. */
export function takt(stand: Spielstand, n = 1): Spielstand {
  const zahl = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  for (let i = 0; i < zahl; i++) einTakt(stand);
  return stand;
}

export interface Nachrechnung {
  stand: Spielstand;
  /** Tatsächlich nachgerechnete Sekunden (höchstens 8 h). */
  sekunden: number;
  /** Je Spieler: Taler-Zuwachs. */
  taler: number[];
  /** Je Insel: hergestellte Einheiten je Ware. */
  hergestellt: Partial<Record<Ware, number>>[];
}

const tiefen = new Map<string, number>();
function kettentiefe(ware: Ware, stufe = 0): number {
  const bekannt = tiefen.get(ware);
  if (bekannt !== undefined) return bekannt;
  if (stufe > 8) return 0;
  const roh = GEBAEUDE[HERSTELLER[ware]].betrieb!.rohstoffe;
  const t = roh.length ? 1 + Math.max(...roh.map((r) => kettentiefe(r, stufe + 1))) : 0;
  tiefen.set(ware, t);
  return t;
}

export function nachrechnen(stand: Spielstand, sekunden: number): Nachrechnung {
  const gesamt = Number.isFinite(sekunden) ? Math.max(0, Math.min(WERTE.nachrechnenMax, Math.floor(sekunden))) : 0;
  sicher(stand);
  const a = stand.abgeleitet;
  const talerVorher = stand.spieler.map((s) => s.taler);
  const hergestellt: Partial<Record<Ware, number>>[] = stand.inseln.map(() => ({}));

  const betriebe = stand.gebaeude
    .filter((g) => {
      const b = GEBAEUDE[g.art].betrieb;
      return b && !g.stillgelegt && stand.inseln[g.insel].besitzer === g.besitzer && (a.anschluss.get(g.id) ?? -1) >= 0;
    })
    .map((g) => {
      const def = GEBAEUDE[g.art].betrieb!;
      // Holzfäller nach dem Wald beim letzten Arbeitsbeginn. Offline wird
      // nicht gefällt und wächst nichts nach: grob, aber ohne Strafe.
      const wald = GEBAEUDE[g.art].lage.wald ? waldfaktor(g.wald) : 1;
      return { g, def, rate: (wegfaktor(a.anschluss.get(g.id)!) * wald) / def.takte, tiefe: kettentiefe(def.ware) };
    })
    .sort((x, y) => x.tiefe - y.tiefe || x.g.id - y.g.id);
  const lagerMax = stand.inseln.map((i) => lagerMaxVon(stand, i.id));

  // Umlaufzeit je Schiff mit Route, aus den echten Wasserwegen.
  const routen: { schiff: (typeof stand.schiffe)[number]; umlauf: number; anteil: number }[] = [];
  for (const s of stand.schiffe) {
    if (!s.route || s.besitzer < 0) continue;
    let umlauf = 0;
    let ok = true;
    // Ein Umlauf ist ein Kreis: Er beginnt am Hafen des letzten Halts. So sind
    // alle Strecken Hafen–Hafen und liegen meist schon im Wegespeicher.
    const letzter = s.route.halte[(s.halt + s.route.halte.length - 1) % s.route.halte.length];
    let vor = hafenAuf(stand, letzter.insel, s.besitzer);
    if (vor < 0) vor = feldVon(stand, s);
    for (let h = 0; h < s.route.halte.length && ok; h++) {
      const halt = s.route.halte[(s.halt + h) % s.route.halte.length];
      const hafen = hafenAuf(stand, halt.insel, s.besitzer);
      const w = hafen >= 0 ? weg(stand, vor, hafen) : null;
      if (!w) ok = false;
      else {
        umlauf += weglaenge(stand.karte, vor, w) / SCHIFFE[s.art].tempo + WERTE.liegezeit;
        vor = hafen;
      }
    }
    if (ok && umlauf > 0) routen.push({ schiff: s, umlauf, anteil: 0 });
  }
  const schiffskosten = schiffsUnterhalt(stand);
  // Unterhalt ändert sich offline nicht (es wird nichts gebaut): einmal rechnen.
  const { unterhalt } = bilanz(stand);
  const grund = WERTE.zufriedenheit.steuerGrund;

  // Häuser einmal vorbereiten: Ohne Bauten ändern sich Dienste und Reihenfolge offline nicht.
  const haeuser = stand.inseln
    .filter((i) => i.besitzer >= 0)
    .flatMap((insel) =>
      a.haeuser[insel.id].map((h) => {
        const dienste = a.dienste.get(h.id) ?? 0;
        return {
          h,
          lager: insel.lager,
          bewohner: STUFENWERTE[h.haus!.stufe].bewohner,
          dienste,
          markt: (dienste & DIENSTBIT.marktplatz) !== 0,
          liste: BEDUERFNISSE[h.haus!.stufe],
        };
      }),
    );

  let rest = gesamt;
  while (rest > 0) {
    const dt = Math.min(60, rest);
    rest -= dt;

    for (const { g, def, rate } of betriebe) {
      const lager = stand.inseln[g.insel].lager;
      let menge = Math.min(rate * dt, lagerMax[g.insel] - lager[def.ware]);
      for (const r of def.rohstoffe) menge = Math.min(menge, lager[r]);
      if (!(menge > 0)) continue;
      for (const r of def.rohstoffe) lager[r] -= menge;
      lager[def.ware] += menge;
      const h = hergestellt[g.insel];
      h[def.ware] = (h[def.ware] ?? 0) + menge;
    }

    const steuer = stand.spieler.map(() => 0);
    for (const { h, lager, bewohner, dienste, markt, liste } of haeuser) {
      {
        const haus = h.haus!;
        let erfuellt = 0;
        for (const b of liste) {
          if (b.art === 'ware') {
            const ware = b.id as Ware;
            const noetig = (bewohner * b.rate * dt) / 60;
            const gegeben = markt ? Math.min(noetig, lager[ware]) : 0;
            lager[ware] -= gegeben;
            erfuellt += gegeben / noetig;
          } else if (dienste & DIENSTBIT[b.id as keyof typeof DIENSTBIT]) {
            erfuellt += 1;
          }
        }
        const jetzt = erfuellt / liste.length;
        if (steuer[h.besitzer] !== undefined) {
          steuer[h.besitzer] += bewohner * STUFENWERTE[haus.stufe].steuer * (grund + (1 - grund) * haus.zufriedenheit);
        }
        if (jetzt >= WERTE.aufstieg.versorgungsschwelle) {
          haus.versorgung = Math.max(haus.versorgung, jetzt);
          haus.zufriedenheit = Math.min(1, haus.zufriedenheit + (WERTE.zufriedenheit.anstieg * dt) / 60);
        }
      }
    }

    // Kasse: nur Zuwachs. Steuer mit dem Sockel wie online.
    for (const s of stand.spieler) {
      const saldo = ((steuer[s.id] - unterhalt[s.id] - schiffskosten[s.id]) * dt) / 60;
      if (saldo > 0) s.taler += saldo;
    }

    for (const r of routen) {
      r.anteil += dt / r.umlauf;
      while (r.anteil >= 1) {
        r.anteil -= 1;
        const route = r.schiff.route!;
        for (let h = 0; h < route.halte.length; h++) {
          const idx = (r.schiff.halt + h) % route.halte.length;
          if (stand.inseln[route.halte[idx].insel].besitzer === r.schiff.besitzer) bedieneHalt(stand, r.schiff, idx);
        }
      }
    }
  }

  stand.takt += gesamt;
  for (const w of WAREN) {
    stand.haendler.vorrat[w] = WERTE.haendler.menge;
    stand.haendler.nachfrage[w] = WERTE.haendler.menge;
  }
  for (const s of stand.spieler) if (s.bot) s.bot.naechsteHandlung = stand.takt + 1;
  zieleTakt(stand);
  return { stand, sekunden: gesamt, taler: stand.spieler.map((s, i) => s.taler - talerVorher[i]), hergestellt };
}

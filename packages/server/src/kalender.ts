/**
 * Der Dezember-Kalender: jeden Tag ein neues Spiel in der App (Tom, 30.11.2026).
 *
 * Gehoert zum Umfang (src/umfang.ts) und wird wie dieser ueber die Umgebung
 * gesteuert — eine zweite Variable neben `UMFANG`:
 *
 *   UMFANG_KALENDER=doppelkopf,browort,skat,brochess,kartenmanufaktur,cambio,dreckbro
 *
 * Die Reihenfolge ist der Tag: der erste Eintrag oeffnet am 1. Dezember, der
 * zweite am 2. … Wer einen Tag bewusst setzen oder auslassen will, schreibt
 * ihn davor (`5:kegeln`); Eintraege ohne Tag zaehlen ab dem letzten weiter.
 * Ein Tuerchen oeffnet um 0 Uhr Berliner Zeit.
 *
 * Wirkung — NUR fuer Anfragen aus der App (iOS und Android), und STRENG
 * (Tom, 01.12.2026: „alle anderen Spiele müssen ausgeblendet sein … erst ab
 * dann spielbar … als Überraschung. Das gilt auch für die Angebote im Shop"):
 *
 * - Spielbar ist nur, was hinter einem OFFENEN Tuerchen steht. Jedes andere
 *   Spiel der Registry ist in der App `aus` — hinter einem geschlossenen
 *   Tuerchen genauso wie ganz ohne Tuerchen. Auch ueber `UMFANG` hinweg.
 * - Ein offenes Tuerchen macht das Spiel `spielbar`, auch wenn `UMFANG` es
 *   nicht nennt und `FREIGABE` es in der App auf „Bald" stellt. `aus` in
 *   FREIGABE (Werwolf) und `nurIos` bleiben.
 * - Dasselbe fuer die Solo-Spiele des Umfangs (`SPIEL_FUNKTIONEN` unten:
 *   Browort, Kartenmanufaktur …): ohne offenes Tuerchen zu, mit offenem frei.
 *   Funktionen, die kein Spiel sind (Shop, Clan, Profil, Lernpfad …),
 *   beruehrt der Kalender nicht.
 * - Angebote, die zu einem Spiel gehoeren (Tagesmarkt je Spiel,
 *   Inhaltspakete), stehen in der App erst mit dessen Tuerchen.
 * - Die Abstimmung ueber kommende Spiele („Kommt bald") entfaellt in der App:
 *   Was kommt, ist eine Ueberraschung.
 *
 * Bis zum 01.12.2026 nahm ein geschlossenes Tuerchen nichts weg (Doppelkopf
 * stand auf Tuerchen 1 und sollte am 30.11. nicht fehlen). Tom hat es am
 * 1.12. umgedreht; jetzt ist Doppelkopf offen, und alles Weitere kommt Tag fuer Tag.
 *
 * Warum nur die App: Der Auftrag galt der App, und auf der Webseite laeuft
 * auf `staging` jedes Spiel — ein Kalender dort haette Golf und Kegeln bis
 * Mitte Dezember allen weggenommen, die gerade daran bauen.
 *
 * Ausser Spielen der Registry darf ein Tuerchen auch eine Funktion des
 * Umfangs nennen (`browort`, `kartenmanufaktur` …). Die schaltet der
 * Kalender nicht frei — sie steht im Kalender, wenn `UMFANG` sie anbietet.
 *
 * Ohne Variable gibt es keinen Kalender, und nichts aendert sich. Unbekannte
 * Kennungen bleiben drin (wie bei `UMFANG`): Ein Spiel, das erst im Laufe des
 * Dezembers dazukommt, kann schon heute sein Tuerchen haben; bis es da ist,
 * zeigt der Kalender dahinter eine Ueberraschung.
 *
 * Zum Ausprobieren eines anderen Tages: `UMFANG_KALENDER_HEUTE=2026-12-05`.
 * Nur fuer Tests und Bildschirmfotos — auf keiner echten Ausgabe setzen.
 */

import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Solo-Spiele des Umfangs (src/umfang.ts), die der Kalender wie Spiele
 * behandelt: in der App erst mit ihrem Tuerchen. Alles andere in FUNKTIONEN
 * ist kein Spiel und bleibt, wie `UMFANG` es sagt.
 */
/*
 * Probetag (Tom, 10.12.2026): Fuer Aufnahmen will man auf Staging jedes
 * Tuerchen einmal als „heute" sehen, und zwar je Geraet — zwei Leute nehmen
 * gleichzeitig verschiedene Tage auf, `UMFANG_KALENDER_HEUTE` gilt aber fuer
 * alle. Der Tag haengt deshalb an der laufenden Anfrage (Kopfzeile
 * `x-kalender-probe`, gesetzt in http/app.ts) und nie an der Produktion:
 * Dort fuellt niemand diesen Speicher, `heute()` liest dann das Datum.
 */
export const kalenderProbe = new AsyncLocalStorage<number>();

/**
 * Der Probetag je Konto, fuer alles, was ausserhalb einer Anfrage laeuft —
 * der Sieg am Tisch kommt ueber die Laufzeit, nicht ueber HTTP. Gemerkt beim
 * Abruf des Kalenders; nach einem Neustart des Servers leer, bis die App den
 * Kalender wieder holt (das tut sie bei jedem Start).
 */
export const probeKonten = new Map<string, number>();

/** Die Kopfzeile lesen: 1 bis `LETZTER_TAG`, sonst nichts. */
export function probeTagAus(roh: unknown): number | undefined {
  if (typeof roh !== 'string' || !/^\d{1,2}$/.test(roh.trim())) return undefined;
  const tag = Number(roh.trim());
  return tag >= 1 && tag <= 31 ? tag : undefined;
}

/** `f` so ausfuehren, als waere fuer dieses Konto sein Probetag „heute". */
export function mitProbeTag<T>(accountId: string, f: () => T): T {
  const tag = probeKonten.get(accountId);
  return tag === undefined ? f() : kalenderProbe.run(tag, f);
}

export const SPIEL_FUNKTIONEN: readonly string[] = [
  'kartenmanufaktur',
  'browort',
  'clanwort',
  'flyingbro',
  'prosubway',
  'brosiedler',
  // Der BroweG-Bock (Mehrkampf) — eine Serie aus mehreren Spielen.
  'mehrkampf',
];

/** Ein Tuerchen: am `tag`. Dezember oeffnet `spiel`. */
export interface KalenderTuer {
  readonly tag: number;
  readonly spiel: string;
}

/** Ein Datum ohne Uhrzeit, in Berliner Zeit. */
export interface KalenderDatum {
  readonly jahr: number;
  readonly monat: number; // 1 = Januar
  readonly tag: number;
}

export interface Kalender {
  readonly tueren: readonly KalenderTuer[];
  /**
   * Gilt der Kalender auch auf der Webseite (`UMFANG_KALENDER_WEB=an`)?
   * Robin, 02.12.2026: Die Produktion soll im Web genauso aussehen wie die
   * App — Kalender oben, nur die Spiele hinter offenen Tuerchen. Auf
   * `staging` bleibt die Variable aus, dort laufen alle Spiele fuer die
   * Entwicklung weiter.
   */
  readonly auchWeb?: boolean;
  /** Welcher Tag gerade ist — von aussen, damit Tests die Uhr stellen koennen. */
  readonly heute: () => KalenderDatum;
}

/**
 * Gilt der Kalender fuer Anfragen dieser Plattform? In der App immer, auf
 * der Webseite nur mit `UMFANG_KALENDER_WEB=an` (`auchWeb`).
 */
export function kalenderGilt(kalender: Kalender | undefined, plattform: string): boolean {
  return !!kalender && (plattform !== 'web' || kalender.auchWeb === true);
}

/** Wie viele Tuerchen hoechstens: der Dezember hat 31 Tage. */
export const LETZTER_TAG = 31;

/** Das Berliner Datum zu einem Zeitpunkt — die Tuer oeffnet um Mitternacht dort, nicht in UTC. */
export function berlinerDatum(jetzt: Date): KalenderDatum {
  const teile = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(jetzt);
  const wert = (art: string): number => Number(teile.find((t) => t.type === art)?.value ?? 0);
  return { jahr: wert('year'), monat: wert('month'), tag: wert('day') };
}

/**
 * Das Jahr, in dessen Dezember die Tuerchen oeffnen. Fest und nicht „das
 * laufende Jahr": Sonst waeren am 7. Januar alle Spiele wieder zu, weil der
 * naechste Dezember noch kommt. Fuer einen Kalender im naechsten Jahr ist es
 * diese eine Zahl.
 */
export const KALENDER_JAHR = 2026;

/**
 * Der Kalendertag: 0 vor dem Dezember des Kalenderjahres, 1–31 in ihm,
 * `LETZTER_TAG + 1` danach (alles offen, auch wenn die Variable stehen bleibt).
 */
export function kalenderTag(datum: KalenderDatum, jahr: number = KALENDER_JAHR): number {
  if (datum.jahr < jahr || (datum.jahr === jahr && datum.monat < 12)) return 0;
  if (datum.jahr === jahr) return datum.tag;
  return LETZTER_TAG + 1;
}

/**
 * Die Variable lesen. Leer oder fehlend: kein Kalender. Doppelte Spiele
 * zaehlen beim ersten Tuerchen; ein Tag, der doppelt vergeben wird, behaelt
 * den ersten Eintrag — beides landet in `fehler`, fuer die Startzeile.
 */
export function kalenderAusUmgebung(
  roh: string | undefined,
  heuteRoh?: string,
  uhr: () => Date = () => new Date(),
): { readonly kalender: Kalender | undefined; readonly fehler: readonly string[] } {
  const teile = (roh ?? '')
    .split(',')
    .map((teil) => teil.trim().toLowerCase())
    .filter((teil) => teil.length > 0);
  if (teile.length === 0) return { kalender: undefined, fehler: [] };

  const fehler: string[] = [];
  const tueren: KalenderTuer[] = [];
  const tage = new Set<number>();
  const spiele = new Set<string>();
  let naechster = 1;
  for (const teil of teile) {
    const treffer = /^(\d{1,2})\s*:\s*(.+)$/.exec(teil);
    const tag = treffer ? Number(treffer[1]) : naechster;
    const spiel = (treffer ? treffer[2] : teil).trim();
    naechster = tag + 1;
    if (tag < 1 || tag > LETZTER_TAG) {
      fehler.push(`${teil} (Tag ausserhalb 1–${LETZTER_TAG})`);
      continue;
    }
    if (tage.has(tag)) {
      fehler.push(`${teil} (Tag ${tag} doppelt)`);
      continue;
    }
    if (spiele.has(spiel)) {
      fehler.push(`${teil} (${spiel} doppelt)`);
      continue;
    }
    tage.add(tag);
    spiele.add(spiel);
    tueren.push({ tag, spiel });
  }
  tueren.sort((a, b) => a.tag - b.tag);

  const fest = (heuteRoh ?? '').trim();
  const festDatum = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fest);
  if (fest && !festDatum) fehler.push(`UMFANG_KALENDER_HEUTE=${fest} (erwartet JJJJ-MM-TT)`);
  const echt = festDatum
    ? () => ({ jahr: Number(festDatum[1]), monat: Number(festDatum[2]), tag: Number(festDatum[3]) })
    : () => berlinerDatum(uhr());
  // Der Probetag der laufenden Anfrage geht vor (nur ausserhalb der Produktion gefuellt).
  const heute = (): KalenderDatum => {
    const probe = kalenderProbe.getStore();
    return probe === undefined ? echt() : { jahr: KALENDER_JAHR, monat: 12, tag: probe };
  };
  return { kalender: { tueren, heute }, fehler };
}

/**
 * Was der Kalender zu einem Spiel sagt: `offen`, `zu` oder `null`, wenn es
 * kein Tuerchen hat (dann entscheiden `UMFANG` und `FREIGABE` allein).
 */
export function tuerZustand(kalender: Kalender | undefined, spiel: string): 'offen' | 'zu' | null {
  if (!kalender) return null;
  const tuer = kalender.tueren.find((t) => t.spiel === spiel);
  if (!tuer) return null;
  return tuer.tag <= kalenderTag(kalender.heute()) ? 'offen' : 'zu';
}

/** Ein Tuerchen, wie der Client es sieht (`GET /api/kalender`). */
export interface KalenderTuerSicht {
  readonly tag: number;
  /**
   * `offen` — schon da; `heute` — heute neu; `morgen` — oeffnet als
   * naechstes (der Client neckt damit); `zu` — spaeter.
   */
  readonly zustand: 'offen' | 'heute' | 'morgen' | 'zu';
  /**
   * Das Spiel — nur, wenn das Tuerchen offen ist oder als naechstes oeffnet.
   * Spaetere bleiben geheim: Sonst stuende der ganze Plan im Netzwerkverkehr.
   */
  readonly spiel?: string;
  /**
   * Die Belohnung des Tuerchens (src/kalender-belohnung.ts), nur bei offenen
   * Tuerchen und angemeldetem Konto: das Katalogstueck und wie weit man ist.
   */
  readonly belohnung?: { readonly stueck: string; readonly zustand: 'offen' | 'gewonnen' | 'abgeholt' };
}

export interface KalenderSicht {
  /** Gilt der Kalender fuer diese Anfrage? Nur in der App und nur mit Variable. */
  readonly aktiv: boolean;
  /** Der Kalendertag (0 vor dem Dezember, 32 danach). */
  readonly tag: number;
  readonly jahr: number;
  readonly tueren: readonly KalenderTuerSicht[];
}

/**
 * Die Sicht fuer den Client. `bekannt` sagt, welche Spiele es auf diesem
 * Server gibt: Ein Tuerchen, dessen Spiel noch nicht ausgeliefert ist, zeigt
 * kein Spiel (der Client malt dann eine Ueberraschung), statt eines Namens,
 * den er nicht kennt.
 */
export function kalenderSicht(
  kalender: Kalender | undefined,
  inApp: boolean,
  bekannt: (spiel: string) => boolean,
): KalenderSicht {
  if (!kalender || !inApp) return { aktiv: false, tag: 0, jahr: 0, tueren: [] };
  const tag = kalenderTag(kalender.heute());
  // Immer die ganze Wand bis Heiligabend (Robin, 01.12.2026: „1/7 … da nochmal 24
  // hinpacken"). Tage ohne Eintrag in UMFANG_KALENDER sind Ueberraschungs-
  // Tuerchen ohne Spiel — sie verraten nicht, wie weit der Plan reicht.
  const letzter = Math.max(WAND_TAGE, ...kalender.tueren.map((t) => t.tag));
  const nachTag = new Map(kalender.tueren.map((t) => [t.tag, t.spiel]));
  return {
    aktiv: true,
    tag,
    jahr: KALENDER_JAHR,
    tueren: Array.from({ length: letzter }, (_, i) => i + 1).map((nr) => {
      const zustand = nr < tag ? 'offen' : nr === tag ? 'heute' : nr === tag + 1 ? 'morgen' : 'zu';
      const spiel = nachTag.get(nr);
      const zeigen = !!spiel && zustand !== 'zu' && bekannt(spiel);
      return zeigen ? { tag: nr, zustand, spiel } : { tag: nr, zustand };
    }),
  };
}

/**
 * Kalenderspiele ohne Spielmodul und ohne eigene Funktion im Umfang: die
 * Arena Bro Ice Clash (realtime/ice.ts) und Bro Building Battle (ein Teil von
 * BroRemote). Ohne diese Liste kennt `bekannt` sie nicht, und ihre Tuerchen
 * (10 und 20, Toms Reihenfolge vom 06.12.2026) standen offen, aber leer da —
 * ohne Name, Bild und Spielen-Knopf, obwohl der Client sie freischaltet.
 */
export const KALENDER_OHNE_MODUL: readonly string[] = ['ice-clash', 'building'];

/** So viele Tuerchen zeigt die Wand mindestens: bis Heiligabend. */
export const WAND_TAGE = 24;

/** Eine Zeile fuer das Startprotokoll. */
export function kalenderZeile(kalender: Kalender | undefined, fehler: readonly string[]): string {
  if (!kalender) return 'Kalender: aus (UMFANG_KALENDER nicht gesetzt)';
  const liste = kalender.tueren.map((t) => `${t.tag}:${t.spiel}`).join(', ');
  return `Kalender (${kalender.tueren.length} Tuerchen, ${kalender.auchWeb ? 'App und Web' : 'nur App'}, heute Tag ${kalenderTag(kalender.heute())}): ${liste}` +
    (fehler.length > 0 ? `; UMFANG_KALENDER verworfen: ${fehler.join(', ')}` : '');
}

/**
 * Was in der App gerade frei ist, solange der Kalender gilt: die Kennungen
 * hinter offenen Tuerchen. `null` heisst: kein Kalender oder keine App — dann
 * gilt der Umfang allein.
 */
export function kalenderFrei(kalender: Kalender | undefined, inApp: boolean): ReadonlySet<string> | null {
  if (!kalender || !inApp) return null;
  const tag = kalenderTag(kalender.heute());
  return new Set(kalender.tueren.filter((t) => t.tag <= tag).map((t) => t.spiel));
}

/**
 * Darf diese Kennung in der App laufen? Spiele und Solo-Spiele nur mit
 * offenem Tuerchen; alles andere (`shop`, `clanchat` …) fragt den Kalender
 * nicht. Ohne Kalender oder ausserhalb der App immer ja.
 */
export function kalenderErlaubt(kalender: Kalender | undefined, inApp: boolean, kennung: string, istSpiel: boolean): boolean {
  const frei = kalenderFrei(kalender, inApp);
  if (!frei) return true;
  if (!istSpiel && !SPIEL_FUNKTIONEN.includes(kennung)) return true;
  return frei.has(kennung);
}

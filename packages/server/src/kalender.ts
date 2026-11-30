/**
 * Der Dezember-Kalender: jeden Tag ein neues Spiel in der App (Tom, 30.11.2026).
 *
 * Gehoert zum Umfang (src/umfang.ts) und wird wie dieser ueber die Umgebung
 * gesteuert — eine zweite Variable neben `UMFANG`:
 *
 *   UMFANG_KALENDER=doppelkopf,browort,skat,brochess,kartenmanufaktur
 *
 * Die Reihenfolge ist der Tag: der erste Eintrag oeffnet am 1. Dezember, der
 * zweite am 2. … Wer einen Tag bewusst setzen oder auslassen will, schreibt
 * ihn davor (`5:kegeln`); Eintraege ohne Tag zaehlen ab dem letzten weiter.
 * Ein Tuerchen oeffnet um 0 Uhr Berliner Zeit.
 *
 * Wirkung — NUR fuer Anfragen aus der App (iOS und Android):
 *
 * - Ein geschlossenes Tuerchen nimmt nichts weg: Was `UMFANG` und `FREIGABE`
 *   ohnehin anbieten, bleibt (Tom, 30.11.2026 — Tuerchen 1 ist Doppelkopf,
 *   das Herzstueck der App; ein Kalender, der es bis dahin versteckt, waere
 *   ein Fehler, keine Spannung).
 * - Ein Spiel hinter einem offenen Tuerchen ist `spielbar`, auch wenn
 *   `UMFANG` es nicht nennt und `FREIGABE` (games/registry.ts) es in der App
 *   auf „Bald" stellt. Das ist der Sinn des Kalenders: Das Tuerchen IST die
 *   Freigabe. Was `FREIGABE` in der App ganz ausblendet (`aus`, z. B.
 *   Werwolf) und was es nur auf iOS gibt, bleibt dabei, wie es ist.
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
  /** Welcher Tag gerade ist — von aussen, damit Tests die Uhr stellen koennen. */
  readonly heute: () => KalenderDatum;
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
  const heute = festDatum
    ? () => ({ jahr: Number(festDatum[1]), monat: Number(festDatum[2]), tag: Number(festDatum[3]) })
    : () => berlinerDatum(uhr());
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
  const naechste = kalender.tueren.find((t) => t.tag > tag)?.tag;
  return {
    aktiv: true,
    tag,
    jahr: KALENDER_JAHR,
    tueren: kalender.tueren.map((t) => {
      const zustand = t.tag < tag ? 'offen' : t.tag === tag ? 'heute' : t.tag === naechste ? 'morgen' : 'zu';
      const zeigen = zustand !== 'zu' && bekannt(t.spiel);
      return zeigen ? { tag: t.tag, zustand, spiel: t.spiel } : { tag: t.tag, zustand };
    }),
  };
}

/** Eine Zeile fuer das Startprotokoll. */
export function kalenderZeile(kalender: Kalender | undefined, fehler: readonly string[]): string {
  if (!kalender) return 'Kalender: aus (UMFANG_KALENDER nicht gesetzt)';
  const liste = kalender.tueren.map((t) => `${t.tag}:${t.spiel}`).join(', ');
  return `Kalender (${kalender.tueren.length} Tuerchen, nur App, heute Tag ${kalenderTag(kalender.heute())}): ${liste}` +
    (fehler.length > 0 ? `; UMFANG_KALENDER verworfen: ${fehler.join(', ')}` : '');
}

/**
 * Altes und neues Golf auseinanderhalten: welche Spielart, welcher Kurs und
 * welche Bahn zu „Golf neu" gehört (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3).
 *
 * Gebraucht an zwei Stellen, und nur dort:
 *  - der ALTE Bildschirm (screens/Golf.tsx) blendet die neuen Spielarten aus
 *    — ohne Schalter darf niemand einen neuen Kurs sehen, wählen oder suchen;
 *  - der NEUE Bildschirm (screens/GolfNeu.tsx) zeigt nur die neuen.
 *
 * **Woran man das Neue erkennt.** Die neuen Spielarten tragen im Modul
 * `neu: true` und in ihrer `config` den Regelsatz `bahnsatz: 'neu'`
 * (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 6.7). Die Route der Spielarten
 * reicht heute nur die `config` durch — der Client liest also
 * `config.bahnsatz`; reicht sie `neu` eines Tages mit, gilt das genauso.
 * Die Kennung eines der drei neuen Kurse ist das Netz darunter: Ein Server,
 * der das Kennzeichen (noch) nicht schickt, spült so keinen neuen Kurs ins
 * alte Menü.
 *
 * **Was hier NICHT gefiltert wird:** die Kursliste der Bahnauswahl und der
 * Bahnkatalog des alten Golf. Beide kennen das Neue gar nicht — das Modul
 * liefert die neuen Kurse getrennt (`lobbyDaten().neueKurse`), und die neuen
 * Bahnen liegen in einem eigenen Ordner (`karten/neu/`), den nur
 * `bahnkatalog.ts` einsammelt.
 *
 * Reine Funktionen ohne React, damit sie sich prüfen lassen (filter.test.ts).
 */

import type { Spielart } from '../../../api';
import type { Spielartwahl } from '../../../spielarten/useSpielarten';

/** Die neuen Kurse, leicht zuerst (seit dem 06.12.2026 mit den beiden Expertenkursen). Die Kennung steht auch in `Karte.kurs`. */
export const NEUE_KURSE = ['burghof', 'piratenbucht', 'eisberg', 'wolkeninseln', 'vulkangipfel'] as const;
export type NeuerKurs = (typeof NEUE_KURSE)[number];

/** Bahnkennungen der neuen Kurse beginnen so (`neu-<kurs>-<nr>-<name>`). */
export const NEUE_BAHN_VORSILBE = 'neu-';

export function istNeuerKurs(kennung: string | null | undefined): kennung is NeuerKurs {
  return typeof kennung === 'string' && (NEUE_KURSE as readonly string[]).includes(kennung);
}

export function istNeueBahn(kennung: string | null | undefined): boolean {
  return typeof kennung === 'string' && kennung.startsWith(NEUE_BAHN_VORSILBE);
}

/**
 * Gehört diese Spielart zu Golf neu?
 *
 * Bewusst nachsichtig gelesen (`unknown`): Die Spielart kommt vom Server, und
 * ein älterer Server schickt keins der Felder.
 */
export function istNeueSpielart(spielart: Pick<Spielart, 'id'> & { config?: unknown; neu?: unknown }): boolean {
  if (spielart.neu === true) return true;
  const config = spielart.config;
  if (config !== null && typeof config === 'object') {
    const regeln = config as { bahnsatz?: unknown; kurs?: unknown };
    if (regeln.bahnsatz === 'neu') return true;
    if (typeof regeln.kurs === 'string' && istNeuerKurs(regeln.kurs)) return true;
  }
  return istNeuerKurs(spielart.id);
}

/**
 * Die Spielartwahl auf eine Seite beschränkt.
 *
 * Die gemerkte Wahl (`spielart.golf` im Browser) teilen sich beide
 * Bildschirme. Zeigt sie auf eine Spielart der anderen Seite, gilt hier die
 * erste der eigenen — dieselbe Regel wie `wirksameSpielart` für eine
 * entfernte Spielart. Sonst stünde im alten Menü eine Wahl, zu der es keine
 * Karte gibt, und Quick-Play suchte im Topf eines neuen Kurses.
 *
 * Gibt es nichts auszublenden, kommt DASSELBE Objekt zurück: Solange der
 * Server keine neuen Spielarten kennt, ändert der Filter am alten Golf
 * nichts — auch keine Objektgleichheit, an der ein Effekt hängen könnte.
 */
function beschraenke(wahl: Spielartwahl, behalte: (art: Spielart) => boolean): Spielartwahl {
  if (wahl.spielarten === null) return wahl;
  const spielarten = wahl.spielarten.filter(behalte);
  if (spielarten.length === wahl.spielarten.length) return wahl;
  const gewaehlt =
    wahl.gewaehlt !== null && behalte(wahl.gewaehlt) ? wahl.gewaehlt : (spielarten[0] ?? null);
  return { ...wahl, spielarten, gewaehlt };
}

/** Für den alten Bildschirm: nur die alten Spielarten. */
export function ohneNeueSpielarten(wahl: Spielartwahl): Spielartwahl {
  return beschraenke(wahl, (art) => !istNeueSpielart(art));
}

/** Für den neuen Bildschirm: nur die neuen Spielarten. */
export function nurNeueSpielarten(wahl: Spielartwahl): Spielartwahl {
  return beschraenke(wahl, istNeueSpielart);
}

/**
 * Welchen Bahnsatz spielt dieser Tisch — `'neu'`, `'alt'` oder `null`
 * (weiß es noch nicht)?
 *
 * **Der Tisch bestimmt den Bildschirm** (Entscheidung vom 29.11.2026). Wer
 * ohne Schalter über Einladung oder Code an einen neuen Tisch kommt, landete
 * sonst im alten Golf: vor dem Start ein Wartesaal mit alten Kursen, danach
 * „Neue Bahnen – bitte neu laden", und Neuladen half nicht, weil der alte
 * Katalog die neuen Bahnen nie kennt. Umgekehrt kann der neue Wartesaal
 * keinen alten Kurs, keine Bahnwahl und keinen Modus einstellen. Beide
 * Bildschirme fragen deshalb hier und reichen einen fremden Tisch an den
 * anderen weiter (App.tsx).
 *
 * Die Sicht hat Vorrang, weil sie vom laufenden Modul kommt
 * (`GolfSicht.bahnsatz`, Abschnitt 6.7). Ein Server von davor schickt das
 * Feld nicht; dann verraten es die Bahnkennungen. Vor dem Start gibt es
 * keine Sicht, nur den Regelsatz des Tisches — gelesen wie eine Spielart
 * (`istNeueSpielart`), damit Menü und Tisch dieselbe Grenze ziehen.
 *
 * `null`, solange der Regelsatz nicht geholt ist: Ein Bildschirm, der dann
 * schon wechselte, schickte jeden Tisch einmal hin und her.
 */
export function bahnsatzDesTisches(
  regeln: unknown,
  sicht: { bahnsatz?: 'alt' | 'neu'; bahnen?: readonly string[] } | null,
): 'alt' | 'neu' | null {
  if (sicht !== null) {
    if (sicht.bahnsatz === 'neu' || sicht.bahnsatz === 'alt') return sicht.bahnsatz;
    const bahnen = sicht.bahnen ?? [];
    if (bahnen.length > 0) return bahnen.some(istNeueBahn) ? 'neu' : 'alt';
  }
  if (regeln === null || typeof regeln !== 'object') return null;
  return istNeueSpielart({ id: '', config: regeln }) ? 'neu' : 'alt';
}

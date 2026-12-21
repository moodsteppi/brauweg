/**
 * Pokale allein gegen Bots, mit Sternen und Freischaltungen (Robin, 09.12.2026: „Freischaltungen mit Sternen je
 * Cup“). Online gibt es die Pokale schon (`cup-bro`, `cup-stern` als Spielart); allein lief bisher nur ein
 * einzelnes Rennen auf dem Burghof.
 *
 * - Ein Pokal sind dieselben Strecken wie online, mit denselben Punkten je Platz.
 * - Wer am Ende Erster ist, bekommt drei Sterne, Zweiter zwei, Dritter einen. Gespeichert wird je Pokal das Beste,
 *   dazu ob Gold auf „Schwer“ gelang — das ist die Krone.
 * - Gespeichert wird am Konto (`/api/kart/pokale`, seit dem 09.12.2026; Robin: „Wieso wird das auf dem Gerät und
 *   nicht Account gespeichert“). Das Gerät bleibt der Zwischenspeicher: Das Menü liest sofort daraus und gleicht
 *   im Hintergrund mit dem Konto ab (`pokaleAbgleichen`), nach oben zusammengeführt. Ohne Netz, ohne Anmeldung oder
 *   an einem Server ohne die Route (Prod bis zum nächsten Update) fährt man einfach mit dem Gerätestand weiter.
 * - Der nächste Pokal ist allein erst frei, wenn der vorige mindestens einen Stern hat. Einzelrennen, Zeitfahren
 *   und alles online bleiben immer offen: Gesperrt wird nur der Weg durch die Pokale, nicht der Inhalt.
 *
 * Strecken und Punkte stehen im Modul (`game-kart`, `CUPS` und `CUP_PUNKTE`). Allein gibt es keinen Server, der sie
 * schicken könnte, also steht hier eine Abschrift — `pokal.test.ts` hält sie gegen das Modul.
 */

import { api } from '../../api';
import type { BotWahl } from './rennen';

export interface Pokal {
  /** Kennung wie im Modul (`bro` → Spielart `cup-bro`). */
  readonly name: string;
  readonly titel: string;
  readonly strecken: readonly string[];
  /** Zufallscup: `strecken` ist leer, gezogen wird bei jedem Start neu (`zufallsStrecken`). */
  readonly zufall?: true;
}

export const POKALE: readonly Pokal[] = [
  // Robin, 12.12.2026: „einfach 4 zufällige maps als cup“ — und „wie Zufalls Map … der erste der Cups“. Immer frei:
  // Er ist kein Schritt auf dem Weg durch die Pokale (`KETTE`), sondern eine Abwechslung. Seine Sterne zählen für
  // sich (eigener Eintrag `zufall`).
  { name: 'zufall', titel: 'Zufallscup', strecken: [], zufall: true },
  { name: 'bro', titel: 'Bro-Cup', strecken: ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk'] },
  // Dieselbe Reihenfolge wie CUPS.stern im Modul (Robin, 09.12.2026: vier Rennen).
  { name: 'stern', titel: 'Stern-Cup', strecken: ['sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'] },
];

/** Der Weg durch die Pokale: Jeder ist erst mit einem Stern im vorigen frei. Der Zufallscup steht nicht darin. */
const KETTE: readonly Pokal[] = POKALE.filter((p) => !p.zufall);

/** Der Pokal, dessen Stern diesen freischaltet — oder null. */
export function vorigerPokal(name: string): Pokal | null {
  const i = KETTE.findIndex((p) => p.name === name);
  return i > 0 ? KETTE[i - 1]! : null;
}

/** Woraus allein gezogen wird — wie `ZUFALL_STRECKEN` im Modul: jede Strecke einmal, die Nacht nicht extra. */
export const ZUFALL_TOPF = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen'] as const;

/**
 * Vier verschiedene Strecken für den Zufallscup allein. Hier reicht `Math.random`: Allein muss kein anderes Gerät
 * dieselben ziehen. Online zieht das Modul aus der Saat des Tisches.
 */
export function zufallsStrecken(zufall: () => number = Math.random): string[] {
  const topf: string[] = [...ZUFALL_TOPF];
  for (let i = topf.length - 1; i > 0; i -= 1) {
    const j = Math.floor(zufall() * (i + 1));
    [topf[i], topf[j]] = [topf[j]!, topf[i]!];
  }
  return topf.slice(0, 4);
}

/** Punkte je Platz, wie online. */
export const POKAL_PUNKTE = [15, 12, 10, 9, 8, 7, 6, 5] as const;

export interface PokalStand {
  /** Beste Sterne bisher (0–3). */
  sterne: number;
  /** Gold auf „Schwer“ geschafft. */
  krone: boolean;
}

const SCHLUESSEL = 'brauweg.kart.pokale';

type Speicher = Record<string, PokalStand>;

/**
 * Was dieser Besuch erreicht hat. Lässt sich nichts speichern (privater Modus, voller Speicher), meldete die
 * Endwertung „… freigeschaltet!“, und zurück im Menü war der Pokal doch gesperrt (codex-Prüfung 09.12.2026).
 */
const besuch: Speicher = {};

function lesen(): Speicher {
  try {
    const roh = globalThis.localStorage?.getItem(SCHLUESSEL);
    const w = roh ? (JSON.parse(roh) as unknown) : null;
    return { ...(w && typeof w === 'object' ? (w as Speicher) : {}), ...besuch };
  } catch {
    return { ...besuch };
  }
}

function schreiben(stand: Speicher): void {
  try {
    globalThis.localStorage?.setItem(SCHLUESSEL, JSON.stringify(stand));
  } catch {
    // Privater Modus: Das Ergebnis gilt dann nur für diesen Besuch.
    Object.assign(besuch, stand);
  }
}

/** Beides zusammen, nur nach oben: mehr Sterne gewinnen, eine Krone bleibt. */
export function zusammenfuehren(a: Readonly<Speicher>, b: Readonly<Speicher>): Speicher {
  const aus: Speicher = { ...a };
  for (const [name, s] of Object.entries(b)) {
    const v = aus[name];
    aus[name] = { sterne: Math.max(v?.sterne ?? 0, s.sterne), krone: (v?.krone ?? false) || s.krone };
  }
  return aus;
}

/** Was der Server dafür braucht — in Tests ein Ersatz. */
export interface PokalLeitung {
  holen: () => Promise<{ pokale: Speicher }>;
  melden: (pokale: Speicher) => Promise<{ pokale: Speicher }>;
}
const echteLeitung: PokalLeitung = { holen: () => api.kartPokale(), melden: (p) => api.kartPokaleMelden(p) };
let leitung: PokalLeitung = echteLeitung;
/** Nur für Tests. */
export function setzePokalLeitung(l: PokalLeitung | null): void {
  leitung = l ?? echteLeitung;
}

/**
 * Gerät und Konto abgleichen: Was das Konto mehr hat, kommt aufs Gerät (anderes Gerät, gelöschtes Safari); was das
 * Gerät mehr hat, geht ans Konto (offline gefahren, als Gast vor dem Anmelden). `true`, wenn sich am Gerät etwas
 * geändert hat — dann zeichnet das Menü neu. Fehler bleiben stumm.
 */
export async function pokaleAbgleichen(): Promise<boolean> {
  try {
    const geraet = lesen();
    const konto = (await leitung.holen()).pokale;
    const beide = zusammenfuehren(konto, geraet);
    const mehrAlsKonto = Object.entries(beide).some(([n, s]) => s.sterne > (konto[n]?.sterne ?? 0) || (s.krone && !konto[n]?.krone));
    const mehrAlsGeraet = Object.entries(beide).some(([n, s]) => s.sterne > (geraet[n]?.sterne ?? 0) || (s.krone && !geraet[n]?.krone));
    if (mehrAlsGeraet) schreiben(beide);
    if (mehrAlsKonto) await leitung.melden(beide);
    return mehrAlsGeraet;
  } catch {
    return false;
  }
}

export function pokalStand(name: string): PokalStand {
  const s = lesen()[name];
  return { sterne: Math.max(0, Math.min(3, Math.floor(Number(s?.sterne) || 0))), krone: s?.krone === true };
}

/** Sterne für einen Endplatz: 1. → 3, 2. → 2, 3. → 1, sonst keiner. */
export function sterneFuer(platz: number): number {
  return platz >= 1 && platz <= 3 ? 4 - platz : 0;
}

/** Frei, wenn es der erste Pokal ist oder der davor schon einen Stern hat. */
export function pokalFrei(name: string): boolean {
  if (POKALE.find((p) => p.name === name)?.zufall) return true;
  const i = KETTE.findIndex((p) => p.name === name);
  if (i <= 0) return i === 0;
  return pokalStand(KETTE[i - 1]!.name).sterne > 0;
}

export function sterneGesamt(): number {
  return POKALE.reduce((n, p) => n + pokalStand(p.name).sterne, 0);
}

/**
 * Trägt ein Endergebnis ein und sagt, was neu ist: mehr Sterne als bisher, die Krone, und welcher Pokal dadurch
 * frei wurde. Ein schlechteres Ergebnis ändert nichts.
 */
export function pokalEintragen(name: string, platz: number, stufe: BotWahl): { sterne: number; mehr: boolean; krone: boolean; frei: Pokal | null } {
  const vorher = pokalStand(name);
  // Nur in der Kette gibt es einen Nächsten; der Zufallscup schaltet nichts frei.
  const i = KETTE.findIndex((p) => p.name === name);
  const naechster = i >= 0 ? (KETTE[i + 1] ?? null) : null;
  const warFrei = naechster ? pokalFrei(naechster.name) : true;
  const sterne = sterneFuer(platz);
  const krone = platz === 1 && stufe === 'schwer';
  const neu: PokalStand = { sterne: Math.max(vorher.sterne, sterne), krone: vorher.krone || krone };
  schreiben({ ...lesen(), [name]: neu });
  // Ans Konto, ohne zu warten: Klappt es nicht, holt der nächste Abgleich im Menü es nach.
  leitung.melden({ [name]: neu }).catch(() => undefined);
  return { sterne, mehr: sterne > vorher.sterne, krone: krone && !vorher.krone, frei: naechster && !warFrei && neu.sterne > 0 ? naechster : null };
}

/** Endstand: nach Punkten, bei Gleichstand entscheidet das letzte Rennen. */
export function pokalFolge(punkte: readonly number[], letztesRennen: readonly number[]): number[] {
  return punkte.map((_, i) => i).sort((a, b) => punkte[b]! - punkte[a]! || (letztesRennen[a] ?? 99) - (letztesRennen[b] ?? 99));
}

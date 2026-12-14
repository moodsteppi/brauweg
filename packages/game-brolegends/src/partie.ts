/**
 * BroLegends online: was der Server von einem Duell verwahrt.
 *
 * Gekämpft wird auf den Geräten (`packages/client/src/minispiele/brolegends/`):
 * Der **Gastgeber** (kleinster menschlicher Sitz) rechnet die Welt — Vasallen,
 * Türme, Dschungel, Schaden — und funkt sie fünfzehnmal je Sekunde über das
 * Gateway (`kartfunk`, am Modul vorbei). Der Gast steuert nur seinen eigenen
 * Pinguin und funkt Ort und Würfe zurück.
 *
 * Hier liegt nur, was beide brauchen, um dasselbe Duell zu beginnen und am
 * Ende denselben Ausgang zu sehen:
 *
 * - **Saat, Sitze, Bot-Sitze.**
 * - **Startfreigabe und Champion:** Jedes Gerät meldet `bereit`, sobald die
 *   Bühne steht — und sagt dabei, welchen Champion sein Spieler gewählt hat
 *   (Tom, 12.12.2026: Pinguin, Panda, Giraffe, Krabbe). Schon vorher meldet
 *   es mit `wahl`, was gerade vorgewählt ist. Wer nie bereit meldet, hält den
 *   anderen höchstens `BEREIT_MS` auf und spielt dann seine Vorauswahl — der
 *   Champion, der auf seinem Schirm markiert war (ohne jede Meldung der Pinguin).
 *   Bots stehen hier nicht: Ihren Champion rechnet jedes Gerät aus Saat und Sitz.
 * - **Ausgang:** Sieger und Kills. Die erste Meldung zählt — der Gastgeber
 *   rechnet die Welt, der Gast sieht dasselbe Ende aus dessen Funk. Prüfen
 *   kann ein Server ohne Spielkern nur die Form: Sieger ist ein Sitz, Kills
 *   liegen im Rahmen, und wer nach Kills gewinnt, hat auch genug davon.
 */

/** So viele Kills beenden das Duell (Tom, 08.12.2026: „wer zuerst 7 Kills hat oder den Nexus zerstört“). */
export const KILL_ZIEL = 7;
/**
 * So viele Champions gibt es — Spiegel von `CHAMPIONS` im Client
 * (`packages/client/src/minispiele/brolegends/kern/champions.ts`). Der Server kennt nur die Nummer, nicht den Champion.
 */
export const CHAMPION_ZAHL = 4;
/** So lange wartet der Start höchstens auf ein Gerät, das nicht „bereit" meldet. */
export const BEREIT_MS = 25_000;
/**
 * Sicherheitsnetz: So lange nach dem Ende der Startfrist schließt der Server
 * das Duell mit dem ab, was vorliegt. Eine Runde dauert 5–8 Minuten; 25
 * Minuten sind weit dahinter und trotzdem endlich.
 */
export const STILLSTAND_MS = 25 * 60_000;

export interface BroLegendsRegeln {
  /** Kills bis zum Sieg. */
  readonly kills: number;
}

export const DEFAULT_REGELN: BroLegendsRegeln = { kills: KILL_ZIEL };

export interface Ausgang {
  /**
   * Das Siegerteam als Sitz: 0 oder 1. Team = Sitz % 2 — im Duell ist das der Sitz des Siegers, im 2 gegen 2
   * gewinnen die Sitze 0 und 2 oder 1 und 3. `null` = ohne Sieger abgeschlossen (Frist, alle gegangen).
   */
  readonly sieger: number | null;
  /** Kills je Sitz. */
  readonly kills: readonly number[];
  /** `nexus`, `kills`, `aufgabe` oder `frist`. */
  readonly grund: 'nexus' | 'kills' | 'aufgabe' | 'frist';
}

export interface BroLegendsPartie {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly regeln: BroLegendsRegeln;
  /** Menschliche Sitze, die „bereit" gemeldet haben. */
  readonly bereit: readonly number[];
  /**
   * Der gewählte Champion je Sitz (Nummer), −1 = (noch) keiner gemeldet. Fehlt in Partien, die vor dem
   * 12.12.2026 angelegt wurden — dort spielen alle den Pinguin.
   */
  readonly champions?: readonly number[];
  readonly gestartet: boolean;
  readonly ausstiege: readonly number[];
  readonly ausgang: Ausgang | null;
  /**
   * Läuft noch die Startfrist der Plattform? Sie läuft weiter, auch wenn
   * beide früher bereit waren — ihr Ablauf nimmt dann nur das Feld weg
   * (dieselbe Falle wie beim Kartrennen, 06.12.2026).
   */
  readonly startFrist?: boolean;
  /** Zählt jede Änderung — die Marke für die Sicht (`viewCursor`). */
  readonly stand: number;
}

export type BroLegendsAktion =
  | { readonly art: 'bereit'; readonly champion?: number }
  | { readonly art: 'wahl'; readonly champion: number }
  | { readonly art: 'ende'; readonly sieger: number; readonly kills: readonly number[]; readonly grund: 'nexus' | 'kills' }
  | { readonly art: 'aufgabe' }
  | { readonly art: 'nichts' };

export function erzeugePartie(o: { regeln: BroLegendsRegeln; saat: number; sitze: number; botSitze?: readonly number[] }): BroLegendsPartie {
  return {
    saat: o.saat >>> 0,
    sitze: o.sitze,
    botSitze: [...(o.botSitze ?? [])].sort((a, b) => a - b),
    regeln: o.regeln,
    bereit: [],
    champions: Array.from({ length: o.sitze }, () => -1),
    gestartet: false,
    ausstiege: [],
    ausgang: null,
    startFrist: true,
    stand: 0,
  };
}

/** Menschliche Sitze, die noch dabei sind. */
export function menschen(p: BroLegendsPartie): number[] {
  const r: number[] = [];
  for (let s = 0; s < p.sitze; s += 1) if (!p.botSitze.includes(s) && !p.ausstiege.includes(s)) r.push(s);
  return r;
}

function vielleichtLos(p: BroLegendsPartie): BroLegendsPartie {
  if (p.gestartet) return p;
  if (menschen(p).some((s) => !p.bereit.includes(s))) return p;
  return { ...p, gestartet: true };
}

function pruefeChampion(champion: unknown): asserts champion is number {
  if (typeof champion !== 'number' || !Number.isInteger(champion) || champion < 0 || champion >= CHAMPION_ZAHL) throw new Error('Champion unbekannt');
}

function mitChampion(p: BroLegendsPartie, sitz: number, champion: number): number[] {
  return Array.from({ length: p.sitze }, (_, s) => (s === sitz ? champion : (p.champions?.[s] ?? -1)));
}

/** Wirft, wenn die Meldung nicht zu einem echten Duell passt (siehe Dateikopf). */
function pruefeEnde(p: BroLegendsPartie, a: Extract<BroLegendsAktion, { art: 'ende' }>): void {
  if (a.sieger !== 0 && a.sieger !== 1) throw new Error('Sieger unbekannt');
  if (!Array.isArray(a.kills) || a.kills.length !== p.sitze) throw new Error('Kills passen nicht zu den Sitzen');
  for (const k of a.kills) if (typeof k !== 'number' || !Number.isInteger(k) || k < 0 || k > p.regeln.kills) throw new Error('Kills unglaubhaft');
  if (a.grund !== 'nexus' && a.grund !== 'kills') throw new Error('Grund unbekannt');
  // Kills zählen je Team.
  const team = a.kills.reduce((s: number, k, sitz) => s + (sitz % 2 === a.sieger ? k : 0), 0);
  if (a.grund === 'kills' && team !== p.regeln.kills) throw new Error('Sieg nach Kills ohne genug Kills');
}

export function verarbeite(p: BroLegendsPartie, sitz: number, a: BroLegendsAktion): BroLegendsPartie {
  if (p.ausgang) return p;
  switch (a?.art) {
    case 'nichts':
      return p;
    case 'bereit': {
      if (p.bereit.includes(sitz)) return p;
      // Ohne Angabe (ein Gerät mit älterem Stand) der Pinguin.
      const champion = a.champion ?? 0;
      pruefeChampion(champion);
      return vielleichtLos({ ...p, bereit: [...p.bereit, sitz], champions: mitChampion(p, sitz, champion), stand: p.stand + 1 });
    }
    case 'wahl': {
      // Die Vorauswahl zählt nur, solange noch gewählt wird: Mit „bereit" steht der Champion fest, und nach dem
      // Start rechnet der Gastgeber längst mit dem, was hier stand.
      if (p.gestartet || p.bereit.includes(sitz) || p.botSitze.includes(sitz)) return p;
      pruefeChampion(a.champion);
      if (p.champions?.[sitz] === a.champion) return p;
      return { ...p, champions: mitChampion(p, sitz, a.champion), stand: p.stand + 1 };
    }
    case 'aufgabe':
      return ausstieg(p, sitz);
    case 'ende':
      if (!p.gestartet) throw new Error('Das Duell läuft noch nicht');
      pruefeEnde(p, a);
      return { ...p, ausgang: { sieger: a.sieger, kills: [...a.kills], grund: a.grund }, stand: p.stand + 1 };
    default:
      throw new Error('Unbekannte Aktion');
  }
}

/**
 * Wer geht, verliert: Das andere Team gewinnt, ob Mensch oder Bot. Im 2 gegen 2 geht es weiter, solange im Team
 * noch ein Mensch spielt (den Pinguin des Gegangenen übernimmt ein Bot auf dem Gerät des Gastgebers) — außer der
 * Gegangene war der Gastgeber (kleinster menschlicher Sitz): Der rechnet die Welt, ohne ihn steht sie.
 */
export function ausstieg(p: BroLegendsPartie, sitz: number): BroLegendsPartie {
  if (p.ausgang || p.ausstiege.includes(sitz)) return p;
  const warGastgeber = menschenVonAnfang(p)[0] === sitz;
  const q = { ...p, ausstiege: [...p.ausstiege, sitz], stand: p.stand + 1 };
  const nochImTeam = menschen(q).some((s) => s % 2 === sitz % 2);
  if (nochImTeam && !warGastgeber) return q;
  return { ...q, ausgang: { sieger: 1 - (sitz % 2), kills: Array.from({ length: p.sitze }, () => 0), grund: 'aufgabe' } };
}

/** Alle menschlichen Sitze, auch die schon gegangenen — der kleinste ist der Gastgeber. */
function menschenVonAnfang(p: BroLegendsPartie): number[] {
  const r: number[] = [];
  for (let s = 0; s < p.sitze; s += 1) if (!p.botSitze.includes(s)) r.push(s);
  return r;
}

/** Sicherheitsnetz der Plattform: Vor dem Start geht es ohne den Säumigen los, danach endet das Duell ohne Sieger. */
export function schliesseAb(p: BroLegendsPartie): BroLegendsPartie {
  if (p.ausgang) return p;
  if (!p.gestartet) return { ...p, gestartet: true, startFrist: false, stand: p.stand + 1 };
  if (p.startFrist) return { ...p, startFrist: false, stand: p.stand + 1 };
  return { ...p, ausgang: { sieger: null, kills: Array.from({ length: p.sitze }, () => 0), grund: 'frist' }, stand: p.stand + 1 };
}

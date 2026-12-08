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
 * - **Startfreigabe:** Jedes Gerät meldet `bereit`, sobald die Bühne steht.
 *   Wer nie bereit meldet, hält den anderen höchstens `BEREIT_MS` auf.
 * - **Ausgang:** Sieger und Kills. Die erste Meldung zählt — der Gastgeber
 *   rechnet die Welt, der Gast sieht dasselbe Ende aus dessen Funk. Prüfen
 *   kann ein Server ohne Spielkern nur die Form: Sieger ist ein Sitz, Kills
 *   liegen im Rahmen, und wer nach Kills gewinnt, hat auch genug davon.
 */

/** So viele Kills beenden das Duell (Tom, 08.12.2026: „wer zuerst 7 Kills hat oder den Nexus zerstört“). */
export const KILL_ZIEL = 7;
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
  /** Sitz des Siegers; `null` = ohne Sieger abgeschlossen (Frist, alle gegangen). */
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
  | { readonly art: 'bereit' }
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

/** Wirft, wenn die Meldung nicht zu einem echten Duell passt (siehe Dateikopf). */
function pruefeEnde(p: BroLegendsPartie, a: Extract<BroLegendsAktion, { art: 'ende' }>): void {
  if (!Number.isInteger(a.sieger) || a.sieger < 0 || a.sieger >= p.sitze) throw new Error('Sieger unbekannt');
  if (!Array.isArray(a.kills) || a.kills.length !== p.sitze) throw new Error('Kills passen nicht zu den Sitzen');
  for (const k of a.kills) if (typeof k !== 'number' || !Number.isInteger(k) || k < 0 || k > p.regeln.kills) throw new Error('Kills unglaubhaft');
  if (a.grund !== 'nexus' && a.grund !== 'kills') throw new Error('Grund unbekannt');
  if (a.grund === 'kills' && a.kills[a.sieger] !== p.regeln.kills) throw new Error('Sieg nach Kills ohne genug Kills');
}

export function verarbeite(p: BroLegendsPartie, sitz: number, a: BroLegendsAktion): BroLegendsPartie {
  if (p.ausgang) return p;
  switch (a?.art) {
    case 'nichts':
      return p;
    case 'bereit':
      if (p.bereit.includes(sitz)) return p;
      return vielleichtLos({ ...p, bereit: [...p.bereit, sitz], stand: p.stand + 1 });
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

/** Wer geht, verliert: Der andere Sitz gewinnt, ob Mensch oder Bot. */
export function ausstieg(p: BroLegendsPartie, sitz: number): BroLegendsPartie {
  if (p.ausgang || p.ausstiege.includes(sitz)) return p;
  const q = { ...p, ausstiege: [...p.ausstiege, sitz], stand: p.stand + 1 };
  const sieger = Array.from({ length: p.sitze }, (_, i) => i).find((s) => s !== sitz && !q.ausstiege.includes(s));
  return { ...q, ausgang: { sieger: sieger ?? null, kills: Array.from({ length: p.sitze }, () => 0), grund: 'aufgabe' } };
}

/** Sicherheitsnetz der Plattform: Vor dem Start geht es ohne den Säumigen los, danach endet das Duell ohne Sieger. */
export function schliesseAb(p: BroLegendsPartie): BroLegendsPartie {
  if (p.ausgang) return p;
  if (!p.gestartet) return { ...p, gestartet: true, startFrist: false, stand: p.stand + 1 };
  if (p.startFrist) return { ...p, startFrist: false, stand: p.stand + 1 };
  return { ...p, ausgang: { sieger: null, kills: Array.from({ length: p.sitze }, () => 0), grund: 'frist' }, stand: p.stand + 1 };
}

/**
 * Merkt sich für das Ergebnis, was an welchem Tag geschah. Grundlage sind nur Ereignisse, die beide Seiten
 * bekommen (EREIGNIS_FUER in sicht.ts), damit Alien und Menschen am Ende dieselbe Geschichte lesen.
 */
import type { EreignisSicht, GeschenkArt, MenschId, Sicht, Tag } from '@brauweg/schuhkarton-kern/typen';

export const TAGE = [1, 2, 3, 4] as const satisfies readonly Tag[];

export type Vorfall =
  | { art: 'geschenk'; ding: GeschenkArt }
  | { art: 'geweckt' | 'falschGeprueft' | 'turmFaellt' | 'tunnelEntdeckt' }
  | { art: 'gefangen' | 'entkommen'; mensch: MenschId };
export interface Tagesblatt {
  /** false: Das Gerät war an diesem Tag nicht dabei (neu geladen, später gekommen). */
  gesehen: boolean;
  /** Herzen am Ende des Tages samt der Nacht danach. */
  herzen: number;
  vorfaelle: Vorfall[];
}
export interface Verlauf { tag: Tag; tage: Record<Tag, Tagesblatt> }

const leer = (): Tagesblatt => ({ gesehen: false, herzen: 0, vorfaelle: [] });
export const neuerVerlauf = (): Verlauf => ({ tag: 1, tage: { 1: leer(), 2: leer(), 3: leer(), 4: leer() } });

function vorfallAus(e: EreignisSicht): Vorfall | null {
  switch (e.art) {
    case 'geschenk': return { art: 'geschenk', ding: e.ding };
    case 'geprueft': return e.gefunden ? null : { art: 'falschGeprueft' };
    case 'geweckt': case 'turmFaellt': case 'tunnelEntdeckt': return { art: e.art };
    case 'gefangen': case 'entkommen': return { art: e.art, mensch: e.mensch };
    default: return null;
  }
}

/** Trägt eine Sicht mit ihren Ereignissen ein. Gibt denselben Verlauf zurück, wenn sich nichts änderte. */
export function eintragen(v: Verlauf, e: EreignisSicht, s: Pick<Sicht, 'herzen' | 'uhr'>): Verlauf {
  // Der allererste Takt einer Runde: Was vorher war, gehört zur vorigen.
  const basis = e.art === 'phase' && e.phase === 'tag' && e.tag === 1 ? neuerVerlauf() : v;
  const tag = e.art === 'phase' ? e.tag : s.uhr.tag, alt = basis.tage[tag], vorfall = vorfallAus(e);
  const blatt: Tagesblatt = {
    gesehen: true, herzen: e.art === 'herz' ? e.herzen : s.herzen,
    vorfaelle: vorfall ? [...alt.vorfaelle, vorfall] : alt.vorfaelle,
  };
  if (basis === v && v.tag === tag && alt.gesehen && !vorfall && alt.herzen === blatt.herzen) return v;
  return { tag, tage: { ...basis.tage, [tag]: blatt } };
}

/** Das Wichtigste zuerst, höchstens drei: Mehr liest niemand, während die anderen schon „Nochmal“ rufen. */
const RANG: Record<Vorfall['art'], number> = { entkommen: 0, gefangen: 1, turmFaellt: 2, tunnelEntdeckt: 3, falschGeprueft: 4, geweckt: 5, geschenk: 6 };
export interface Zeile { vorfall: Vorfall; mal: number }
export function wichtigste(b: Tagesblatt, hoechstens = 3): Zeile[] {
  const zeilen = new Map<string, Zeile>();
  for (const vorfall of b.vorfaelle) {
    const schluessel = JSON.stringify(vorfall), da = zeilen.get(schluessel);
    if (da) da.mal++; else zeilen.set(schluessel, { vorfall, mal: 1 });
  }
  return [...zeilen.values()].sort((a, c) => RANG[a.vorfall.art] - RANG[c.vorfall.art]).slice(0, hoechstens);
}

// ------------------------------------------------------------ Über das Neuladen retten

const ABLAGE = 'schuhkarton-verlauf';
/** So weit dürfen die Uhren auseinanderliegen; eine neue Runde beginnt immer viel später als die alte. */
const GLEICHE_RUNDE_MS = 15_000;
interface Gemerkt { code: string; beginn: number; v: Verlauf }
const beginnVon = (zeit: number, jetzt: number): number => jetzt - zeit * 1000;

export function merkeVerlauf(code: string, zeit: number, v: Verlauf, jetzt = Date.now()): void {
  try { sessionStorage.setItem(ABLAGE, JSON.stringify({ code, beginn: beginnVon(zeit, jetzt), v } satisfies Gemerkt)); } catch { /* Dann fehlen nach dem Neuladen eben die früheren Tage. */ }
}
export function ladeVerlauf(code: string, zeit: number, jetzt = Date.now()): Verlauf | null {
  try {
    const g = JSON.parse(sessionStorage.getItem(ABLAGE) ?? 'null') as Gemerkt | null;
    return g && g.code === code && Math.abs(g.beginn - beginnVon(zeit, jetzt)) < GLEICHE_RUNDE_MS && TAGE.every((t) => Array.isArray(g.v.tage[t].vorfaelle)) ? g.v : null;
  } catch { return null; }
}

/** Führt den Verlauf der laufenden Runde und legt ihn bei jeder Änderung ab. */
export class Chronik {
  private v: Verlauf | null = null;
  /** `e` fehlt, wenn nur gesehen wurde, dass dieser Tag läuft. */
  schreibe(code: string, s: Pick<Sicht, 'herzen' | 'uhr' | 'zeit'>, e?: EreignisSicht): void {
    const alt = this.hole(code, s.zeit), neu = eintragen(alt, e ?? { art: 'herz', aenderung: 1, herzen: s.herzen, um: s.zeit }, s);
    this.v = neu;
    if (neu !== alt) merkeVerlauf(code, s.zeit, neu);
  }
  hole(code: string, zeit: number): Verlauf { return (this.v ??= ladeVerlauf(code, zeit) ?? neuerVerlauf()); }
  /** Zurück im Warteraum: Die nächste Runde beginnt mit leeren Blättern. */
  schliesse(): void { this.v = null; }
}

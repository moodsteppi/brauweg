/** Wer spielt was: Plätze im Warteraum mit ihrer Farbe und der Rollentausch nach der Runde. */
import type { AlienWahl, Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { MenschId, Rolle, Sitz } from '@brauweg/schuhkarton-kern/jagd/typen';

export type Rollenwahl = Rolle | 'zufall';

export interface Platz {
  id: string | null;
  /** Nummer des Bots ab 1, bei Menschen vor dem Gerät null. */
  bot: number | null;
  name: string | null;
  da: boolean;
  /** `offen`: Das Los entscheidet erst beim Start, dann steht auch die Farbe noch nicht fest. */
  rolle: Rolle | 'offen';
  mensch: MenschId;
  /** Was man wählen muss, damit dieser Platz das Alien wird; null, wenn es nicht geht. */
  wahl: AlienWahl | null;
}

/**
 * Dieselbe Reihenfolge wie beim Start im Server (realtime/schuhkarton.ts): erst die Leute, dann Bots; der
 * erste Bot ist gemeint, wenn „Bot“ das Alien sein soll; Farben in Sitzreihenfolge ohne das Alien.
 */
export function plaetzeVon(l: Lobby): Platz[] {
  let mensch = 0, bots = 0;
  return Array.from({ length: l.plaetze }, (_, i) => {
    const p = l.leute[i], bot = p ? null : ++bots;
    const alien = l.alien === 'bot' ? bot === 1 : p !== undefined && p.id === l.alien;
    return {
      id: p?.id ?? null, bot, name: p?.name ?? null, da: p?.da ?? true,
      rolle: l.alien === 'zufall' ? 'offen' : alien ? 'alien' : 'mensch',
      mensch: (alien ? 0 : Math.min(2, mensch++)) as MenschId,
      wahl: p ? p.id : bot === 1 ? 'bot' : null,
    };
  });
}

/** Wer nach dieser Runde das Alien spielt: reihum unter denen, die da sind; allein tauscht man mit dem Bot. */
export function naechstesAlien(l: Lobby, sitze: readonly Sitz[], rolle: Rolle): AlienWahl {
  const a = sitze.find((s) => s.rolle === 'alien'), leute = l.leute;
  // Der Sitz trägt keine Kennung. Seine Nummer ist die Stelle beim Start; ging inzwischen jemand, hilft der Name.
  const bisher = rolle === 'alien' ? l.ich
    : !a ? null : (leute[a.nr]?.name === a.name ? leute[a.nr] : leute.find((p) => p.name === a.name && p.id !== l.ich))?.id ?? null;
  const da = leute.filter((p) => p.da || p.id === l.ich);
  if (da.length === 1) return bisher !== l.ich ? l.ich : leute.length < l.plaetze ? 'bot' : 'zufall';
  const stelle = leute.findIndex((p) => p.id === bisher);
  for (let i = 1; i <= leute.length; i++) {
    const p = leute[(stelle + i) % leute.length]!;
    if (p.id !== bisher && da.includes(p)) return p.id;
  }
  return 'zufall';
}

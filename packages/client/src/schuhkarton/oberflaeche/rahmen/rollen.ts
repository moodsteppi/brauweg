/** Wer spielt was: Plätze im Warteraum mit ihrer Figur und der Rollentausch nach der Runde. */
import { passtAlienWahl, type AlienWahl, type Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import type { Rolle, Sitz, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { aliensFuer } from '@brauweg/schuhkarton-kern/jagd/werte';

export type Rollenwahl = Rolle | 'zufall';

export interface Platz {
  id: string | null;
  /** Nummer des Bots ab 1, bei Menschen vor dem Gerät null. */
  bot: number | null;
  name: string | null;
  da: boolean;
  /** `offen`: Das Los entscheidet erst beim Start. */
  rolle: Rolle | 'offen';
  /** Ausgesucht oder, beim Bot, übrig. Wer das Alien ist, hat auch eine. */
  skin: SkinId;
  /** Was gewählt ist, wenn man diesen Platz antippt; null, wenn es nichts zu tippen gibt. */
  wahl: readonly AlienWahl[] | null;
}

/** Antippen: Gibt es nur ein Alien, wechselt es. Zu zweit kommt eines dazu oder geht wieder weg, und das dritte löst das ab, das am längsten gewählt war. */
function getippt({ aliens, plaetze }: Lobby, wer: AlienWahl, ist: boolean): AlienWahl[] {
  const anzahl = aliensFuer(plaetze);
  if (anzahl === 1) return [wer];
  const nr = aliens.lastIndexOf(wer);
  return ist ? aliens.filter((_, i) => i !== nr) : [...aliens, wer].slice(-anzahl);
}

/**
 * Dieselbe Reihenfolge wie beim Start im Server (realtime/schuhkarton.ts): erst die Leute, dann Bots; „Bot“ meint den ersten Bot, zweimal
 * „Bot“ die ersten beiden.
 */
export function plaetzeVon(l: Lobby): Platz[] {
  const gewaehlt = l.aliens.filter((w) => w === 'bot').length, anzahl = aliensFuer(l.plaetze), offen = l.aliens.length < anzahl;
  let bots = 0;
  return Array.from({ length: l.plaetze }, (_, i) => {
    const p = l.leute[i], bot = p ? null : ++bots, alien = p ? l.aliens.includes(p.id) : bot! <= gewaehlt;
    // Der zweite Bot lässt sich erst antippen, wenn der erste schon eines ist, und dann auch nur der wieder abwählen.
    const wahl = p || bot === gewaehlt || (bot === gewaehlt + 1 && bot <= anzahl) ? getippt(l, p?.id ?? 'bot', alien) : null;
    return {
      id: p?.id ?? null, bot, name: p?.name ?? null, da: p?.da ?? true,
      rolle: alien ? 'alien' : offen ? 'offen' : 'mensch',
      skin: p?.skin ?? l.bots[bot! - 1] ?? 0,
      wahl: wahl && passtAlienWahl(wahl, l.leute, l.plaetze) ? wahl : null,
    };
  });
}

/** Wer nach dieser Runde die Aliens spielt: reihum unter denen, die da sind und eben keines waren; fehlen welche, tauscht man mit den Bots. */
export function naechsteAliens(l: Lobby, sitze: readonly Sitz[], ichSitz: number): AlienWahl[] {
  const { leute } = l, anzahl = aliensFuer(l.plaetze);
  // Der Sitz trägt keine Kennung. Seine Nummer ist die Stelle beim Start; ging inzwischen jemand, hilft der Name.
  const bisher = sitze.filter((s) => s.rolle === 'alien').map((a) => (a.nr === ichSitz ? l.ich
    : (leute[a.nr]?.name === a.name ? leute[a.nr] : leute.find((p) => p.name === a.name && p.id !== l.ich))?.id ?? null));
  const stelle = Math.max(...bisher.map((id) => leute.findIndex((p) => p.id === id)));
  const neue = leute.map((_, i) => leute[(stelle + 1 + i) % leute.length]!).filter((p) => (p.da || p.id === l.ich) && !bisher.includes(p.id)).slice(0, anzahl).map((p) => p.id);
  const bots = Math.min(anzahl - neue.length, l.plaetze - leute.length);
  return [...neue, ...Array.from({ length: bots }, () => 'bot')];
}

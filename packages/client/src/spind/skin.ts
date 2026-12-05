/**
 * Pinguin-Skins (Robin, 29.11.2026): Jeder Spieler hat EINEN 3D-Pinguin, und
 * der Skin bestimmt, welcher es ist. `basis` (grüne Kappe, runde Brille,
 * BG-Abzeichen) gehört allen, die übrigen sechs kosten Edelsteine.
 *
 * Am Server ist der Skin ein Platz `skin` im Kosmetik-Katalog
 * (`packages/server/src/kosmetik.ts`): Preis und Seltenheit stehen dort, der
 * Besitz in `account_cosmetic`, der getragene Skin in `account_avatar` — und
 * kommt damit als `me.avatar.skin` auf jedes Gerät. Hier steht nur, welche
 * Kennung zu welcher Figur gehört; die Figur selbst (Bildfolge, Porträt)
 * liegt unter `public/start/gruppe/`.
 *
 * Bewusst ohne React: Die Startseite bindet `eigeneFigur` ein, und Tests
 * sollen die Zuordnung ohne DOM prüfen können.
 */

import type { Getragen } from '../api';
import { FIGUREN, TEILE, TEIL_STUECK, type Figur, type Teil } from '../startseite/lobby';
import { pinguinNeu } from '../startseite/pinguin-schalter';

/** Kennung im Katalog: `skin-<figur>`. */
export function skinKennung(figur: Figur): string {
  return `skin-${figur}`;
}

/** Die Figur zu einer Kennung; Unbekanntes und Fehlendes wird `basis`. */
export function figurVonSkin(kennung: string | undefined | null): Figur {
  if (!kennung?.startsWith('skin-')) return 'basis';
  const figur = kennung.slice('skin-'.length);
  // Eine Kennung, die der Client (noch) nicht kennt — etwa ein Skin, den ein
  // neuerer Server schon verkauft —, zeigt den Start-Pinguin statt eines
  // leeren Blatts (CLAUDE.md: kein Bild auf eine Datei, die es nicht gibt).
  return (FIGUREN as readonly string[]).includes(figur) ? (figur as Figur) : 'basis';
}

/**
 * Der eigene Pinguin — für Lobby, Profil und Spind.
 *
 * Nimmt nur `avatar`, damit auch ein Mitspieler mit seinem `Getragen`
 * durchgeht (`eigeneFigur({ avatar })`).
 */
export function eigeneFigur(me: { readonly avatar: Getragen }): Figur {
  return figurVonSkin(me.avatar.skin);
}

/** Seltenheit → gemalte Kachel im Spind (`public/start/spind/`). */
export function kachelBild(seltenheit: string): string {
  const bekannt = ['gewoehnlich', 'selten', 'episch', 'legendaer'];
  return `/start/spind/kachel-${bekannt.includes(seltenheit) ? seltenheit : 'gewoehnlich'}.webp`;
}

/**
 * Wo im Standbild einer Figur die Augen sitzen — für die Anprobe von Hut und
 * Brille (`AnprobeFigur.tsx`). Gemessen am ersten Bild der Bewegung `stand`
 * in einer Zelle von 384 × 384 (29.11.2026): Mitte zwischen den Pupillen
 * (`x`, `y`) und deren Abstand (`abstand`). Die Bommelmütze (`lea`) ist kleiner und steht tiefer,
 * Mia hat keinen Hut und den Kopf höher. Wer die Bildfolgen neu rendert,
 * misst hier nach — sonst sitzt die Brille auf der Stirn.
 */
export interface Augen {
  readonly x: number;
  readonly y: number;
  readonly abstand: number;
}

export const AUGEN: Readonly<Record<Figur, Augen>> = {
  basis: { x: 204.5, y: 171, abstand: 51 },
  eisvogel: { x: 206, y: 172, abstand: 52 },
  robin: { x: 202, y: 170, abstand: 54 },
  mia: { x: 206, y: 148, abstand: 57.5 },
  tom: { x: 206, y: 172, abstand: 52.5 },
  lea: { x: 210, y: 185, abstand: 42 },
  jonas: { x: 206, y: 161, abstand: 53.5 },
};

/** Der neue Grundpinguin (`?pinguin=neu`), gemessen wie oben am 30.11.2026. */
const AUGEN_BASIS_NEU: Augen = { x: 207, y: 168, abstand: 71 };

/** Augen der Figur, die gerade wirklich gezeigt wird (Probe-Weiche beachtet). */
export function augenVon(figur: Figur): Augen {
  return figur === 'basis' && pinguinNeu ? AUGEN_BASIS_NEU : AUGEN[figur];
}

/**
 * Welche Teile des Grundpinguins jemand trägt (Kappe, Brille, BG-Münze) —
 * aus Hut, Brille und Oberteil. Fürs Spielfeld, Profil und Spind; wirkt nur
 * beim neuen Grundpinguin (`hatTeile` in lobby.ts). Nichts angezogen heißt
 * nackt: Ablegen ist am Server `itemId: null`, eine Vorgabe „trägt die Kappe,
 * solange nichts gewählt ist“ ließe sich nie ablegen.
 */
export function teileVon(getragen: { readonly hut?: string; readonly brille?: string; readonly oberteil?: string }): Teil[] {
  const ids = [getragen.hut, getragen.brille, getragen.oberteil];
  return TEILE.filter((t) => ids.includes(TEIL_STUECK[t]));
}

/**
 * Dasselbe für Mitspieler: Der Gruppenabruf schickt je Mitglied und Freund
 * die getragenen Stücke als Liste (`zubehoer`, gruppe/dienst.ts am Server).
 */
export function teileAus(zubehoer: readonly string[] | undefined): Teil[] {
  return TEILE.filter((t) => (zubehoer ?? []).includes(TEIL_STUECK[t]));
}

/** Ist das Stück ein Teil des Grundpinguins (dann gibt es keine gemalte Ebene)? */
export function istTeil(itemId: string | undefined): boolean {
  return !!itemId && (Object.values(TEIL_STUECK) as string[]).includes(itemId);
}

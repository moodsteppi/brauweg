/**
 * Pinguin-Skins (Robin, 29.11.2026): Jeder Spieler hat EINEN 3D-Pinguin, und
 * der Skin bestimmt, welcher es ist. `basis` (der Standard-Bro) gehört allen,
 * Lebkuchen und Astronaut kosten Edelsteine (seit dem 07.12.2026, vorher sechs andere).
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
import { FIGUREN, TEILE, type Figur, type Teil } from '../startseite/lobby';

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
 * Hat diese App ein Bild zu dem Skin? Alles andere wäre im Spind der
 * Start-Pinguin unter fremdem Namen — und gegen Geld zu haben. Der Fall ist
 * echt: Die App läuft bis zum Update-Tag gegen die alte Produktion, und die
 * verkauft noch die sechs Skins, die es seit dem 07.12.2026 nicht mehr gibt.
 */
export function skinBekannt(kennung: string): boolean {
  return FIGUREN.some((figur) => skinKennung(figur) === kennung);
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
 * (`x`, `y`) und deren Abstand (`abstand`). Luisa (`lea`) ist kleiner und steht tiefer,
 * Anne (`mia`) hat keinen Hut und den Kopf höher. Wer die Bildfolgen neu rendert,
 * misst hier nach — sonst sitzt die Brille auf der Stirn.
 */
export interface Augen {
  readonly x: number;
  readonly y: number;
  readonly abstand: number;
}

const BRO_AUGEN: Augen = { x: 188, y: 191, abstand: 62 };

export const AUGEN: Readonly<Record<Figur, Augen>> = {
  // Tripo-Bros (07.12.2026, Kamera gerade von vorn): gemessen am Standard-Bro
  // im ersten Bild von `stand` (Zelle 384). Alle teilen dasselbe Netz, nur das
  // Design wechselt; die gemalten Flecken der Kuh täuschten die Messung.
  basis: BRO_AUGEN,
  lebkuchen: BRO_AUGEN,
  astronaut: BRO_AUGEN,
  rennfahrer: BRO_AUGEN,
  kuh: BRO_AUGEN,
  weihnacht: BRO_AUGEN,
  eisvogel: { x: 206, y: 172, abstand: 52 },
  robin: { x: 202, y: 170, abstand: 54 },
  mia: { x: 206, y: 148, abstand: 57.5 },
  tom: { x: 206, y: 172, abstand: 52.5 },
  lea: { x: 210, y: 185, abstand: 42 },
  jonas: { x: 206, y: 161, abstand: 53.5 },
};


/** Augen der Figur, die gerade wirklich gezeigt wird (Probe-Weiche beachtet). */
export function augenVon(figur: Figur): Augen {
  return AUGEN[figur];
}

/**
 * Welche Teile des Grundpinguins jemand trägt (Kappe, Brille, BG-Münze):
 * immer alle drei. Seit dem 05.12.2026 gibt es keine Hüte und Brillen mehr
 * im Spind (Robin: „nur Emotes und Skins“), also auch kein Ablegen — Bro ist
 * immer der ganze Bro. Die Parameter bleiben, damit die Aufrufer (Startseite,
 * Spind, Emote-Rad) unverändert weiterlaufen; ein alter Konto-Stand ohne
 * Kappe ließ ihn sonst im Probebetrieb (`?pinguin=neu`) nackt dastehen.
 */
export function teileVon(_getragen?: { readonly hut?: string; readonly brille?: string; readonly oberteil?: string }): Teil[] {
  return [...TEILE];
}

/** Dasselbe für Mitspieler (`zubehoer` vom Gruppenabruf): auch dort immer alle drei. */
export function teileAus(_zubehoer?: readonly string[]): Teil[] {
  return [...TEILE];
}


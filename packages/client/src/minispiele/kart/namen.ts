/**
 * Strecken und Pokale in der Sprache des Spielers. Ihre Namen stehen schon bei den Spielarten
 * (`spielart.kart.…` in spielarten.ts), wo auch die Spielwahl und das Online-Rennen sie holen.
 */

import { hatText, t } from '../../i18n';

/** Eine Strecke ohne Eintrag (Probering) behält ihren Namen aus dem Plan. */
export function streckenName(plan: { kennung: string; name: string }): string {
  const key = `spielart.kart.${plan.kennung}.name`;
  return hatText(key) ? t(key) : plan.name;
}

/** `name` ist die Kennung des Pokals wie im Modul (`bro`, `stern`, `zufall`). */
export function cupName(name: string): string {
  return t(`spielart.kart.cup-${name}.name`);
}

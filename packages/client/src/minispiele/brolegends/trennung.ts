/**
 * Lange deutsche Namen bekommen an der Wortfuge ein weiches Trennzeichen. `hyphens: auto` allein genügt nicht: Fehlt dem
 * Browser das deutsche Trennwörterbuch, brach „Riesenmorgenst|ern" mitten in der Silbe um. Nur zum Zeichnen in schmalen
 * Karten — Vorlesetexte und Vergleiche nehmen den Namen selbst.
 */
export const trennbar = (name: string): string => name.replace(/(?=(?:morgenstern|klatscher|handschuh)$)/, '\u00ad');

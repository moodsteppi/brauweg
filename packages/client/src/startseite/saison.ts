/**
 * Die Saison der Startseite (Robin, 29.11.2026: „erstmal basic Startseite,
 * dann Weihnachtsedition“).
 *
 * Vom 1. Dezember bis zum 6. Januar (Heilige Drei Könige) steht die
 * Tavernen-Bühne weihnachtlich: Baum, Girlanden, Kerzen, Schnee vor den
 * Fenstern und leiser Schneefall über der Bühne. Zum Anschauen außerhalb
 * der Zeit: `?saison=weihnacht`; `?saison=normal` schaltet sie ab.
 *
 * Bewusst am Gerätedatum, nicht am Server: Es ist Schmuck, keine Regel —
 * wer seine Uhr verstellt, bekommt nur einen anderen Hintergrund.
 */
export type Saison = 'weihnacht' | null;

export function saisonAm(datum: Date): Saison {
  const monat = datum.getMonth(); // 0 = Januar
  const tag = datum.getDate();
  if (monat === 11) return 'weihnacht';
  if (monat === 0 && tag <= 6) return 'weihnacht';
  return null;
}

export function aktuelleSaison(jetzt: Date = new Date()): Saison {
  try {
    const wunsch = new URLSearchParams(window.location.search).get('saison');
    if (wunsch === 'weihnacht') return 'weihnacht';
    if (wunsch === 'normal') return null;
  } catch {
    /* ohne Adresse (Test): nach Datum */
  }
  return saisonAm(jetzt);
}

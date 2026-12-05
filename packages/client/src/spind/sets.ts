/**
 * Sets statt Skins (Robin, 05.12.2026): Jeder steht als derselbe gemalte
 * Grundpinguin da; ein Skin ist ein **Set** aus Teilen für Kopf, Hals, Brille
 * und Oberteil, und jedes Teil lässt sich mit Teilen anderer Sets mischen.
 *
 * Hier steht nur, was der Client weiß: wie ein Teil aussieht (welche Ebene)
 * und in welcher Reihenfolge die Ebenen liegen. Welches Teil zu welchem Set
 * gehört, sagt der Server (`set` am Regalstück), und was man an einem Pinguin
 * sieht, auch (`me.teile`, `zubehoer` in der Gruppe — `sichtbareTeile` in
 * `packages/server/src/kosmetik.ts`).
 *
 * Die Ebenen sind ganze Leinwände des Grundpinguins (720 × 900), aus den
 * gemalten Skin-Bildern geschnitten und an den Augen ausgerichtet
 * (`D:/Claude/entwuerfe/spind-sets/schneiden.py`, Originale ins Archiv). Der
 * Kopf steht in jeder Pose an derselben Stelle (Bestellung, Regel 3), also
 * passt eine Ebene auf jede Pose außer `verbeugen`.
 *
 * Bewusst ohne React, damit Tests die Zuordnung ohne DOM prüfen.
 */

/** Plätze mit Teilen, von vorn nach hinten — CSS legt das erste Hintergrundbild nach oben. */
export const TEIL_PLAETZE_VORN_NACH_HINTEN = ['hut', 'brille', 'hals', 'oberteil'] as const;
export type TeilPlatz = (typeof TEIL_PLAETZE_VORN_NACH_HINTEN)[number];

interface Ebene {
  /** Dateiname unter `public/start/gruppe/2d/teile/` und `public/start/spind/teile/`. */
  readonly datei: string;
  readonly platz: TeilPlatz;
}

/**
 * Jedes Teil mit gemalter Ebene. Was hier fehlt (die alten gezeichneten
 * Extras), zeigt niemand — kein Bild auf eine Datei, die es nicht gibt.
 */
export const EBENEN: Readonly<Record<string, Ebene>> = {
  // Set „Bro“ (der Grundpinguin) — die Dateien heißen noch wie die alten Teile.
  'hut-bg-kappe': { datei: 'kappe', platz: 'hut' },
  'brille-bg-rund': { datei: 'brille', platz: 'brille' },
  'oberteil-bg-muenze': { datei: 'muenze', platz: 'oberteil' },
  'hut-eisvogel-zylinder': { datei: 'hut-eisvogel-zylinder', platz: 'hut' },
  'hals-eisvogel-fliege': { datei: 'hals-eisvogel-fliege', platz: 'hals' },
  'hut-robin-schiebermuetze': { datei: 'hut-robin-schiebermuetze', platz: 'hut' },
  'oberteil-robin-pullunder': { datei: 'oberteil-robin-pullunder', platz: 'oberteil' },
  'hut-mia-bluete': { datei: 'hut-mia-bluete', platz: 'hut' },
  'hals-mia-schal': { datei: 'hals-mia-schal', platz: 'hals' },
  'hut-tom-fliegerhaube': { datei: 'hut-tom-fliegerhaube', platz: 'hut' },
  'hals-tom-schal': { datei: 'hals-tom-schal', platz: 'hals' },
  'hut-lea-bommelmuetze': { datei: 'hut-lea-bommelmuetze', platz: 'hut' },
  'hut-jonas-dreispitz': { datei: 'hut-jonas-dreispitz', platz: 'hut' },
};

/** Das Set „Bro“ — was ein älterer Server ohne `me.teile` zeigt. */
export const BRO_TEILE: readonly string[] = ['hut-bg-kappe', 'oberteil-bg-muenze', 'brille-bg-rund'];

export function hatEbene(id: string | undefined | null): id is string {
  return !!id && id in EBENEN;
}

/** Platz eines Teils mit Ebene (wie am Server: Kennung beginnt mit dem Platz). */
export function platzVon(id: string): TeilPlatz | null {
  return EBENEN[id]?.platz ?? null;
}

/**
 * Die Ebenen-Bilder zu getragenen Teilen, von vorn nach hinten. Je Platz nur
 * eins (das erste) — zwei Hüte übereinander gibt es nicht.
 */
export function ebenenVon(teile: readonly string[] | undefined): string[] {
  const jePlatz = new Map<TeilPlatz, string>();
  for (const id of teile ?? []) {
    const ebene = EBENEN[id];
    if (ebene && !jePlatz.has(ebene.platz)) jePlatz.set(ebene.platz, ebene.datei);
  }
  return TEIL_PLAETZE_VORN_NACH_HINTEN.flatMap((platz) => {
    const datei = jePlatz.get(platz);
    return datei ? [`/start/gruppe/2d/teile/${datei}.webp`] : [];
  });
}

/** Das Teil allein, zugeschnitten für eine Spind-Kachel. */
export function kachelVonTeil(id: string): string | null {
  const ebene = EBENEN[id];
  return ebene ? `/start/spind/teile/${ebene.datei}.webp` : null;
}

/** Was der eigene Pinguin zeigt — vom Server, sonst (älterer Server) „Bro“. */
export function eigeneTeile(me: { readonly teile?: readonly string[] }): readonly string[] {
  return me.teile ?? BRO_TEILE;
}

/** Ein Teil an einem Platz austauschen (oder mit `null` ablegen). */
export function mitTeil(teile: readonly string[], platz: TeilPlatz, id: string | null): string[] {
  return [...teile.filter((t) => platzVon(t) !== platz), ...(id ? [id] : [])];
}

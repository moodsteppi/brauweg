/**
 * Brosiedler-Oberfläche: die Einstiegshinweise.
 *
 * Kein Tutorial mit Pflichtschritten, sondern ein Hinweis zur Zeit, der von
 * selbst verschwindet, sobald man getan hat, was er vorschlägt. Wer schon
 * weiß, wie es geht, baut einfach — und sieht ihn nie lange. Welcher Hinweis
 * dran ist, folgt allein aus der Sicht des Kerns; gemerkt wird nur, welche
 * schon weggetippt sind (Einstellungen im Gerät, nicht im Spielstand: Wer
 * einen zweiten Spielstand anfängt, braucht die Hinweise nicht noch einmal).
 *
 * Seit dem 29.11.2026 tragen die Hinweise durch die ersten zehn Minuten und
 * darüber hinaus: erst die Bauern (Hütten, Markt, Fisch, Most, Holz), dann
 * der Weg zu den Bürgern (Aufstieg, Kapelle, Brot, Kleidung), dann das Meer
 * (zweite Insel, Handelsroute), danach die Kaufleute (Wirtshaus, Bier, Wein,
 * Ziegel und Werkzeug) und der Adel (Badehaus, Kerzen, Schmuck, Glas). Jeder Hinweis, der zu einem Bau rät, nennt
 * auch den Reiter und das Gebäude (`hinweisZiel`) — die Bauleiste leuchtet
 * dort auf. Ein Text allein („unter Öffentlich“) wurde beim Anspielen
 * überlesen.
 *
 * Die Hinweise für Kaufleute und Adel kamen am 29.11.2026 dazu: Vorher
 * endeten sie bei der Handelsroute, und wer Bürger hatte, erfuhr nirgends,
 * dass die Kaufleute ein Wirtshaus, Bier, Wein und für den Aufstieg Ziegel
 * und Werkzeug brauchen — die Bürgerstadt wuchs dann bis an den Inselrand,
 * und für die späten Ketten war kein Platz mehr (Messung im Kopf von
 * `kern/katalog.ts`). Deshalb sagt der Adelshinweis auch, dass das
 * Stadtpalais 2 × 2 Felder braucht.
 *
 * Reine Rechnung ohne React, damit sie sich prüfen lässt.
 */

import { FRUCHTBARKEITEN, GEBAEUDE, STUFEN, type Fruchtbarkeit, type GebaeudeId, type Gruppe, type Sicht } from '../kern';

export type HinweisId =
  | 'willkommen'
  | 'huette'
  | 'markt'
  | 'fisch'
  | 'most'
  | 'holz'
  | 'aufstieg'
  | 'kapelle'
  | 'brot'
  | 'kleidung'
  | 'insel'
  | 'route'
  | 'wirtshaus'
  | 'bier'
  | 'wein'
  | 'werkzeug'
  | 'badehaus'
  | 'adel'
  | 'strasse';

export const HINWEISE: readonly HinweisId[] = ['willkommen', 'huette', 'markt', 'fisch', 'most', 'holz', 'aufstieg', 'kapelle', 'brot', 'kleidung', 'insel', 'route', 'wirtshaus', 'bier', 'wein', 'werkzeug', 'badehaus', 'adel', 'strasse'];

type Teilsicht = Pick<Sicht, 'ich' | 'gebaeude'> & {
  eigen?: Partial<Pick<Sicht['eigen'], 'hoechsteStufe' | 'heimat'>>;
  inseln?: (Pick<Sicht['inseln'][number], 'besitzer'> & Partial<Pick<Sicht['inseln'][number], 'lager'>>)[];
  schiffe?: Pick<Sicht['schiffe'][number], 'besitzer' | 'route'>[];
};

/** Unter so vielen Brettern daheim ist der nächste Betrieb nicht mehr bezahlbar. */
const BRETTER_KNAPP = 4;

/** Gehen die Bretter aus, bevor ein Sägewerk steht? Dann ist der Holzhinweis sofort dran. */
function bretterKnapp(s: Teilsicht): boolean {
  const heimat = s.eigen?.heimat;
  const lager = heimat !== undefined && heimat >= 0 ? s.inseln?.[heimat]?.lager : null;
  return !!lager && lager.bretter < BRETTER_KNAPP && !hat(s, 'saegewerk');
}

function hat(s: Teilsicht, art: GebaeudeId): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && g.art === art);
}

function hatHaus(s: Teilsicht): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && g.haus !== null);
}

function stufe(s: Teilsicht): number {
  return s.eigen?.hoechsteStufe ? STUFEN.indexOf(s.eigen.hoechsteStufe) : 0;
}

function inseln(s: Teilsicht): number {
  return (s.inseln ?? []).filter((i) => i.besitzer === s.ich).length;
}

/** Ein eigener Betrieb oder Dienst ohne Weg zum Lager. Häuser brauchen keinen (Kern: Markt in Reichweite genügt). */
export function hatUnverbundenes(s: Teilsicht): boolean {
  return s.gebaeude.some((g) => g.besitzer === s.ich && !g.haus && g.art !== 'kontor' && g.art !== 'lagerhaus' && !g.angeschlossen);
}

/**
 * Die Hinweise in ihrer Reihenfolge. `erledigt` blendet einen aus, ohne
 * dass man tippen muss; `bereit` hält einen zurück, solange er noch nicht
 * passt (die Insel-Frage stellt sich erst mit Bürgern).
 */
const FOLGE: { id: HinweisId; erledigt: (s: Teilsicht) => boolean; bereit?: (s: Teilsicht) => boolean }[] = [
  // Wer schon Bürger hat, braucht kein Willkommen (geladener Beispielstand, Einstellungen zurückgesetzt).
  { id: 'willkommen', erledigt: (s) => stufe(s) >= 1 },
  { id: 'huette', erledigt: hatHaus },
  { id: 'markt', erledigt: (s) => hat(s, 'marktplatz') },
  { id: 'fisch', erledigt: (s) => hat(s, 'fischer') },
  { id: 'most', erledigt: (s) => hat(s, 'mosterei') },
  { id: 'holz', erledigt: (s) => hat(s, 'saegewerk') },
  { id: 'aufstieg', erledigt: (s) => stufe(s) >= 1 },
  { id: 'kapelle', erledigt: (s) => hat(s, 'kapelle') },
  { id: 'brot', erledigt: (s) => hat(s, 'baeckerei') },
  { id: 'kleidung', erledigt: (s) => hat(s, 'weberei') },
  { id: 'insel', erledigt: (s) => inseln(s) >= 2, bereit: (s) => stufe(s) >= 1 },
  { id: 'route', erledigt: (s) => (s.schiffe ?? []).some((x) => x.besitzer === s.ich && !!x.route), bereit: (s) => inseln(s) >= 2 },
  // Kaufleute: erst, wenn die zweite Insel steht — vorher wüchse weder Hopfen noch Wein.
  { id: 'wirtshaus', erledigt: (s) => hat(s, 'wirtshaus'), bereit: (s) => stufe(s) >= 1 && inseln(s) >= 2 },
  { id: 'bier', erledigt: (s) => hat(s, 'brauerei'), bereit: (s) => stufe(s) >= 1 && inseln(s) >= 2 },
  { id: 'wein', erledigt: (s) => hat(s, 'kelterei'), bereit: (s) => stufe(s) >= 1 && inseln(s) >= 2 },
  { id: 'werkzeug', erledigt: (s) => stufe(s) >= 2 || (hat(s, 'ziegelei') && hat(s, 'schmiede')), bereit: (s) => stufe(s) >= 1 && inseln(s) >= 2 },
  // Adel: mit den ersten Kaufleuten.
  { id: 'badehaus', erledigt: (s) => hat(s, 'badehaus'), bereit: (s) => stufe(s) >= 2 },
  { id: 'adel', erledigt: (s) => stufe(s) >= 3, bereit: (s) => stufe(s) >= 2 },
];

/**
 * Der Hinweis, der jetzt dran ist, oder null. Der Straßenhinweis drängt sich
 * vor, sobald ein Gebäude ohne Weg dasteht: Das ist der häufigste Grund,
 * warum „nichts passiert“, und er gehört in dem Moment gesagt, nicht später.
 * Ebenso der Holzhinweis, sobald die Bretter ausgehen.
 */
export function aktuellerHinweis(s: Teilsicht, gesehen: readonly string[], aus: boolean): HinweisId | null {
  if (aus) return null;
  if (!gesehen.includes('strasse') && hatUnverbundenes(s)) return 'strasse';
  // Beim Anspielen fraßen die ersten Aufstiege die Start-Bretter, und die Mosterei ließ sich nicht
  // mehr bezahlen — mit dem Holzhinweis erst an fünfter Stelle. Jetzt kommt er, sobald es knapp wird.
  if (!gesehen.includes('holz') && gesehen.includes('willkommen') && bretterKnapp(s)) return 'holz';
  for (const h of FOLGE) {
    if (gesehen.includes(h.id) || h.erledigt(s)) continue;
    if (h.bereit && !h.bereit(s)) continue;
    return h.id;
  }
  return null;
}

/** Hinweise, die sich durch Handeln erledigt haben — sie kommen auch nach dem Neuladen nicht wieder. */
export function erledigteHinweise(s: Teilsicht, gesehen: readonly string[]): HinweisId[] {
  return FOLGE.filter((h) => !gesehen.includes(h.id) && h.erledigt(s)).map((h) => h.id);
}

/** Wohin ein Hinweis in der Bauleiste zeigt: Reiter und (falls einer) das Gebäude darin. */
export interface HinweisZiel {
  reiter: Gruppe | 'strasse';
  gebaeude?: GebaeudeId;
}

/**
 * Der Reiter (und die Karte), die zum Hinweis aufleuchten. Bei Ketten das
 * nächste fehlende Glied: erst der Obstgarten, dann die Mosterei.
 */
export function hinweisZiel(id: HinweisId, s: Teilsicht): HinweisZiel | null {
  const erstes = (...arten: GebaeudeId[]) => arten.find((a) => !hat(s, a)) ?? arten[arten.length - 1];
  const glied = (...arten: GebaeudeId[]): HinweisZiel => {
    const g = erstes(...arten);
    return { reiter: GEBAEUDE[g].gruppe, gebaeude: g };
  };
  switch (id) {
    case 'huette':
      return { reiter: 'wohnen', gebaeude: 'huette' };
    case 'markt':
      return { reiter: 'oeffentlich', gebaeude: 'marktplatz' };
    case 'fisch':
      return { reiter: 'rohstoff', gebaeude: 'fischer' };
    case 'most':
      return glied('obstgarten', 'mosterei');
    case 'holz':
      return glied('holzfaeller', 'saegewerk');
    case 'kapelle':
      return { reiter: 'oeffentlich', gebaeude: 'kapelle' };
    case 'brot':
      return glied('weizenfeld', 'muehle', 'baeckerei');
    case 'kleidung':
      return glied('schaffarm', 'weberei');
    case 'wirtshaus':
      return { reiter: 'oeffentlich', gebaeude: 'wirtshaus' };
    case 'bier':
      return glied('hopfengarten', 'weizenfeld', 'brauerei');
    case 'wein':
      return glied('weinberg', 'kelterei');
    case 'werkzeug':
      return glied('lehmgrube', 'ziegelei', 'erzmine', 'schmelze', 'schmiede');
    case 'badehaus':
      return { reiter: 'oeffentlich', gebaeude: 'badehaus' };
    case 'adel':
      return glied('imkerei', 'kerzenzieher', 'goldmine', 'goldschmied', 'sandgrube', 'glashuette');
    case 'strasse':
      return { reiter: 'strasse' };
    default:
      return null;
  }
}

/**
 * Hinweise, die nicht in die Bauleiste zeigen, sondern auf eine Tafel: Die
 * zweite Insel sucht man in der Inselliste, die Route legt man unter
 * „Schiffe“ an. Vorher stand das nur im Text, und man musste die Tafel
 * selbst finden (Prüfer, 29.11.2026).
 */
export function hinweisSprung(id: HinweisId): 'inseln' | 'schiffe' | null {
  return id === 'insel' ? 'inseln' : id === 'route' ? 'schiffe' : null;
}

type Inselteil = Pick<Sicht['inseln'][number], 'id' | 'besitzer' | 'fruchtbarkeiten' | 'mitteX' | 'mitteY'>;

/**
 * Die freie Insel, die der Hinweis „zweite Insel“ empfiehlt: die nächste zur
 * Heimat, auf der etwas wächst, das auf keiner eigenen Insel wächst — Hopfen
 * und Wein zuerst, die brauchen die Kaufleute. Gibt es so eine nicht, die
 * nächste freie überhaupt. `fehlt` sind die Früchte, derentwegen sie es ist.
 */
export function empfohleneInsel(s: { ich: number; eigen: Pick<Sicht['eigen'], 'heimat'>; inseln: Inselteil[] }): { insel: number; fehlt: Fruchtbarkeit[] } | null {
  const eigene = s.inseln.filter((i) => i.besitzer === s.ich);
  const hat = new Set(eigene.flatMap((i) => i.fruchtbarkeiten));
  const heimat = s.inseln[s.eigen.heimat] ?? eigene[0];
  const weite = (i: Inselteil) => (heimat ? Math.hypot(i.mitteX - heimat.mitteX, i.mitteY - heimat.mitteY) : 0);
  const freie = s.inseln.filter((i) => i.besitzer < 0).sort((a, b) => weite(a) - weite(b));
  if (!freie.length) return null;
  const vorrang: Fruchtbarkeit[] = ['hopfen', 'wein', ...FRUCHTBARKEITEN.filter((f) => f !== 'hopfen' && f !== 'wein')];
  for (const f of vorrang) {
    if (hat.has(f)) continue;
    const i = freie.find((x) => x.fruchtbarkeiten.includes(f));
    if (i) return { insel: i.id, fehlt: i.fruchtbarkeiten.filter((x) => !hat.has(x)) };
  }
  return { insel: freie[0].id, fehlt: [] };
}

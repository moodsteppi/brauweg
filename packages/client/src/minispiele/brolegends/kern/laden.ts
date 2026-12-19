/**
 * BroLegends: der Laden.
 *
 * Für Vasallen, Monster, Türme und Kills gibt es Münzen. Am eigenen Stützpunkt (und solange man liegt) kauft man
 * davon Gegenstände zum Zusammenbauen (Tom, 12.12.2026: „wie bei League of Legends Items, die man bauen kann").
 *
 * Seit dem 14.12.2026 (Tom: „links eine Sidebar mit den Basis-Items … rechts große Spezial-Items, die man aus
 * Basis-Teilen baut. Sie müssen teuer sein, je nach Stärke"):
 * - **Grundteile** kosten wenig und bringen einen Wert: Schwert, Morgenstern, Kettenhemd, Runenmantel,
 *   Lebenskristall, Zauberbuch, Windstiefel, Sanduhr, Kampfhandschuh.
 * - **Spezial-Gegenstände** bestehen aus zwei bis vier Grundteilen und einem Aufpreis und haben eine eigene Wirkung
 *   (`passiv`, wirkt in kern/welt.ts). Von Tom: Riesenmorgenstern (Auto-Attacken mit Flächenschaden) und Engel des
 *   Lebens (zweites Leben). Die anderen sind dazuerfunden, je einer passend zu einem Element.
 * Wer Teile schon in der Tasche hat, zahlt nur noch den Rest. In die Tasche passen sechs Gegenstände. Verkaufen geht
 * auch, zu 60 % des Preises.
 *
 * **Die Werte** sind Zahlen wie beim Vorbild, damit man sie vergleichen kann:
 * - Leben und Angriff zählen einfach dazu.
 * - Rüstung dämpft Grundangriffe, Magieresistenz dämpft Fähigkeiten: Es bleibt 100 / (100 + Wert) vom Schaden.
 *   40 Rüstung nehmen also 29 %, 100 die Hälfte — mehr hilft immer, aber nie ganz.
 * - Zauberstärke: je Punkt 1 % mehr Schaden der eigenen Fähigkeiten.
 * - Fähigkeitstempo: Abklingzeiten laufen um diesen Anteil schneller (20 → jede Fähigkeit ein Sechstel früher).
 * - Tempo und Angriffstempo in Prozent, Lebensraub als Anteil vom Schaden der eigenen Grundangriffe.
 */

export interface Werte {
  leben: number;
  angriff: number;
  ruestung: number;
  magieresistenz: number;
  zauberstaerke: number;
  /** Lauftempo in Prozent. */
  tempo: number;
  faehigkeitstempo: number;
  /** Angriffstempo in Prozent. */
  angriffstempo: number;
  /** Lebensraub in Prozent. */
  lebensraub: number;
}

export const WERT_REIHE = ['leben', 'angriff', 'ruestung', 'magieresistenz', 'zauberstaerke', 'tempo', 'faehigkeitstempo', 'angriffstempo', 'lebensraub'] as const satisfies readonly (keyof Werte)[];

/** Wie ein Wert heißt, welches Zeichen er hat und ob hinter der Zahl ein Prozent steht. */
export const WERT_INFO: Record<keyof Werte, { name: string; zeichen: string; prozent: boolean; text: string }> = {
  leben: { name: 'Leben', zeichen: 'lebenskristall', prozent: false, text: 'So viel hältst du aus.' },
  angriff: { name: 'Angriff', zeichen: 'schwert', prozent: false, text: 'Schaden deiner Grundangriffe.' },
  ruestung: { name: 'Rüstung', zeichen: 'kettenhemd', prozent: false, text: 'Dämpft Grundangriffe von Pinguinen, Vasallen, Monstern und Türmen.' },
  magieresistenz: { name: 'Magieresistenz', zeichen: 'runenmantel', prozent: false, text: 'Dämpft den Schaden gegnerischer Fähigkeiten.' },
  zauberstaerke: { name: 'Zauberstärke', zeichen: 'zauberbuch', prozent: false, text: 'Je Punkt 1 % mehr Schaden deiner Fähigkeiten.' },
  tempo: { name: 'Tempo', zeichen: 'windstiefel', prozent: true, text: 'Du läufst schneller.' },
  faehigkeitstempo: { name: 'Fähigkeitstempo', zeichen: 'sanduhr', prozent: false, text: 'Deine Fähigkeiten sind schneller wieder bereit.' },
  angriffstempo: { name: 'Angriffstempo', zeichen: 'kampfhandschuh', prozent: true, text: 'Du greifst öfter an.' },
  lebensraub: { name: 'Lebensraub', zeichen: 'wildherz', prozent: true, text: 'So viel vom Schaden deiner Grundangriffe heilt dich.' },
};

/** Mehr als das zählt nicht — sonst gewinnt, wer sechsmal dieselben Schuhe kauft. */
export const WERT_GRENZE: Partial<Record<keyof Werte, number>> = { tempo: 30, angriffstempo: 120, lebensraub: 30 };

export const leereWerte = (): Werte => ({ leben: 0, angriff: 0, ruestung: 0, magieresistenz: 0, zauberstaerke: 0, tempo: 0, faehigkeitstempo: 0, angriffstempo: 0, lebensraub: 0 });

/** Die Wirkungen der Spezial-Gegenstände. Was sie tun, rechnet kern/welt.ts; die Zahlen stehen in `PASSIV`. */
export type Passiv = 'flaechenschlag' | 'zweitesLeben' | 'eiseshauch' | 'glut' | 'entladung' | 'blutrausch' | 'dornen' | 'ultTempo' | 'standfest' | 'last';

/**
 * Was ein Meisterstück beim Auslösen tut (Tom, 14.12.2026: „die ganz teuren, dass man die auch usen kann … die
 * dann also deutlich länger braucht, irgendwie 2 Minuten"). Ausgelöst wird über die Plätze 1 bis 4 (`nutze` in
 * kern/welt.ts); die Zahlen stehen in `AKTIV`.
 */
export type Aktiv = 'engel' | 'heilung' | 'unsichtbar' | 'beben' | 'frost' | 'fels' | 'sprung' | 'brut';

export interface Gegenstand {
  readonly id: string;
  readonly name: string;
  /** Der volle Preis — bei Spezial-Gegenständen samt der Teile. */
  readonly preis: number;
  /** Die Teile, aus denen er gebaut wird (Kennungen); leer bei Grundteilen. */
  readonly aus: readonly string[];
  readonly werte: Partial<Werte>;
  /** Wozu man ihn kauft — ein, zwei Sätze für den Händler. */
  readonly wozu: string;
  /** Die eigene Wirkung eines Spezial-Gegenstands, mit Namen und Text für den Händler. */
  readonly passiv?: { readonly art: Passiv; readonly name: string; readonly text: string };
  /** Zum Auslösen: Name, Text für den Händler und Abklingzeit in Sekunden. */
  readonly aktiv?: { readonly art: Aktiv; readonly name: string; readonly text: string; readonly abkling: number };
  /** Passt zu diesem Element (für Bot, Tipp-Ecke und Farbe im Händler) und zählt für dessen Bonus. */
  readonly element?: 'eis' | 'feuer' | 'blitz' | 'tier' | 'erde' | 'dunkel';
}

/** Zahlen der Wirkungen — an einer Stelle, damit Tom sie leicht ändern kann. */
export const PASSIV = {
  /** Riesenmorgenstern: so weit um das Ziel und mit diesem Anteil trifft jede Auto-Attacke alle anderen Gegner. */
  flaechenschlag: { radius: 2.5, anteil: 0.6 },
  /**
   * Engel des Lebens (Tom, 14.12.2026: „nachdem man stirbt, irgendwie ein 3-Sekunden-Window"): so lange liegt man
   * und kann ihn auslösen, mit diesem Anteil Leben steht man auf, so lange bis zum nächsten Mal.
   */
  zweitesLeben: { dauer: 3, leben: 0.4, abkling: 180 },
  /** Frostzepter: Fähigkeitstreffer machen so viel Prozent langsamer, so lange. */
  eiseshauch: { kalt: 20, dauer: 2 },
  /** Glutfoliant: Brennende nehmen so viel mehr Schaden von deinen Fähigkeiten. */
  glut: { faktor: 1.25 },
  /** Donnerklinge: jede n-te Auto-Attacke entlädt einen Blitz mit diesem Schaden. */
  entladung: { jede: 3, schaden: 50 },
  /** Wildherz: unter dieser Schwelle so viel mehr Angriffstempo (Prozent). */
  blutrausch: { schwelle: 0.4, angriffstempo: 30 },
  /** Felsenpanzer: dieser Anteil vom Schaden gegnerischer Auto-Attacken geht an den Angreifer. */
  dornen: { anteil: 0.25 },
  /** Sternenmantel: Die Abklingzeit der Ult schrumpft auf diesen Anteil. */
  ultTempo: { faktor: 0.8 },
  /** Eisenstiefel: Betäubungen enden um diesen Anteil früher. */
  standfest: { anteil: 0.2 },
  /** Ring der Macht (Tom: „da kriegt man zwar die ganze Zeit 1 Damage pro Sekunde, weil der einen auch ein bisschen zieht"). */
  last: { jeSekunde: 1 },
} as const;

/** Zahlen der auslösbaren Wirkungen. */
export const AKTIV = {
  /** Wildherz: heilt diesen Anteil der fehlenden Leben, danach so lange schneller (Galopp-Tempo). */
  heilung: { anteil: 0.3, eile: 3 },
  /** Ring der Macht: so lange unsichtbar. */
  unsichtbar: { dauer: 5 },
  /** Riesenmorgenstern: Erdstoß um den Träger — Umkreis, Schaden als Vielfaches des Angriffs, Betäubung. */
  beben: { radius: 5, faktor: 1.5, stun: 0.6 },
  /** Frostzepter: friert alle Gegner im Umkreis so lange ein. */
  frost: { radius: 6, dauer: 1.2 },
  /** Felsenpanzer: so lange weniger Schaden (Anteil, der durchkommt) und nicht zu verschieben. */
  fels: { dauer: 4, durchlass: 0.6 },
  /** Sternenmantel: so weit springt man in Blickrichtung. */
  sprung: { weite: 8 },
} as const;

/** Höchstens so viele Meisterstücke trägt ein Pinguin — sie liegen auf den Plätzen 1 bis 4 (Tom, 14.12.2026). */
export const MEISTER_MAX = 4;

/** Die Reihenfolge ist zugleich die Nummer, unter der ein Gegenstand in der Tasche liegt und durch den Funk reist. */
export const GEGENSTAENDE: readonly Gegenstand[] = [
  // ---- Grundteile (Tom: „Schwert, Rüstung, Magieresistenz, Leben, Zauberbuch …") ----
  { id: 'schwert', name: 'Schwert', preis: 300, aus: [], werte: { angriff: 12 }, wozu: 'Deine Grundangriffe treffen härter: Vasallen, Monster und Türme fallen schneller. Drei davon stecken im Riesenmorgenstern.' },
  { id: 'morgenstern', name: 'Morgenstern', preis: 450, aus: [], werte: { angriff: 20 }, wozu: 'Ein schwerer Schlag: viel Angriff auf einmal. Das Herzstück des Riesenmorgensterns.' },
  { id: 'kettenhemd', name: 'Kettenhemd', preis: 250, aus: [], werte: { ruestung: 15 }, wozu: 'Rüstung gegen Grundangriffe — von Pinguinen, Vasallen, Monstern und Türmen.' },
  { id: 'runenmantel', name: 'Runenmantel', preis: 250, aus: [], werte: { magieresistenz: 15 }, wozu: 'Magieresistenz gegen alles, was aus einer Fähigkeit kommt.' },
  { id: 'lebenskristall', name: 'Lebenskristall', preis: 300, aus: [], werte: { leben: 150 }, wozu: 'Mehr Leben. Hilft gegen alles und steckt in vielen dicken Gegenständen.' },
  { id: 'zauberbuch', name: 'Zauberbuch', preis: 300, aus: [], werte: { zauberstaerke: 20 }, wozu: 'Zauberstärke: Deine Fähigkeiten richten mehr Schaden an.' },
  { id: 'windstiefel', name: 'Windstiefel', preis: 250, aus: [], werte: { tempo: 5 }, wozu: 'Schneller laufen: besser nachsetzen, leichter entkommen.' },
  { id: 'sanduhr', name: 'Sanduhr', preis: 250, aus: [], werte: { faehigkeitstempo: 10 }, wozu: 'Deine Fähigkeiten sind früher wieder bereit.' },
  { id: 'kampfhandschuh', name: 'Kampfhandschuh', preis: 250, aus: [], werte: { angriffstempo: 15 }, wozu: 'Du greifst öfter an.' },
  // ---- Spezial-Gegenstände ----
  {
    id: 'riesenmorgenstern',
    name: 'Riesenmorgenstern',
    preis: 2100,
    aus: ['schwert', 'schwert', 'schwert', 'morgenstern'],
    werte: { angriff: 65 },
    wozu: 'Der schwerste Schlag im Laden. Räumt ganze Vasallenwellen ab und trifft jeden, der neben deinem Ziel steht.',
    passiv: { art: 'flaechenschlag', name: 'Flächenschlag', text: 'Deine Auto-Attacken treffen alle Gegner im Umkreis von 2,5 m um das Ziel mit 60 % Schaden.' },
    aktiv: { art: 'beben', name: 'Erdstoß', text: 'Du rammst den Morgenstern in den Boden: Alle Gegner im Umkreis von 5 m nehmen das Anderthalbfache deines Angriffs, fliegen zurück und sind 0,6 s betäubt.', abkling: 90 },
  },
  {
    id: 'engel',
    name: 'Engel des Lebens',
    preis: 1900,
    aus: ['lebenskristall', 'runenmantel'],
    werte: { leben: 300, magieresistenz: 35 },
    wozu: 'Ein zweites Leben. Wer dich erledigen will, muss es zweimal schaffen.',
    passiv: { art: 'zweitesLeben', name: 'Zweites Leben', text: 'Ein tödlicher Treffer tötet dich nicht gleich: Du liegst 3 s am Boden, und niemand kann dir etwas tun.' },
    aktiv: { art: 'engel', name: 'Aufstehen', text: 'Löst du den Engel in diesen 3 s aus, stehst du mit 40 % Leben wieder auf. Verpasst du es, bist du tot — der Engel bleibt dann geladen.', abkling: 180 },
  },
  {
    id: 'frostzepter',
    name: 'Frostzepter',
    preis: 1500,
    aus: ['zauberbuch', 'zauberbuch', 'sanduhr'],
    werte: { zauberstaerke: 60, faehigkeitstempo: 20 },
    wozu: 'Für Zauberer, die ihre Gegner nicht mehr weglaufen lassen.',
    passiv: { art: 'eiseshauch', name: 'Eiseshauch', text: 'Jeder Treffer deiner Fähigkeiten macht 2 s um 20 % langsamer. Mit dem Eis-Bonus zählt der stärkere.' },
    aktiv: { art: 'frost', name: 'Frostnova', text: 'Alle Gegner im Umkreis von 6 m frieren 1,2 s ein: betäubt und gefroren.', abkling: 100 },
    element: 'eis',
  },
  {
    id: 'glutfoliant',
    name: 'Glutfoliant',
    preis: 1800,
    aus: ['zauberbuch', 'zauberbuch', 'zauberbuch'],
    werte: { zauberstaerke: 75 },
    wozu: 'Die meiste Zauberstärke im Laden. Am stärksten, wenn deine Gegner schon brennen.',
    passiv: { art: 'glut', name: 'Glut', text: 'Brennende Gegner nehmen 25 % mehr Schaden von deinen Fähigkeiten.' },
    element: 'feuer',
  },
  {
    id: 'donnerklinge',
    name: 'Donnerklinge',
    preis: 1700,
    aus: ['schwert', 'kampfhandschuh', 'windstiefel'],
    werte: { angriff: 25, angriffstempo: 30, tempo: 7 },
    wozu: 'Schnell und gefährlich: Jeder dritte Schlag ist ein Blitz.',
    passiv: { art: 'entladung', name: 'Entladung', text: 'Jede dritte Auto-Attacke entlädt einen Blitz: 50 Schaden obendrauf, und das Ziel ist geladen (der Blitz trifft es härter).' },
    element: 'blitz',
  },
  {
    id: 'wildherz',
    name: 'Wildherz',
    preis: 1700,
    aus: ['lebenskristall', 'lebenskristall', 'schwert'],
    werte: { leben: 350, angriff: 20, lebensraub: 10 },
    wozu: 'Viel Leben, und jeder Schlag heilt. Je enger es wird, desto wilder schlägst du zu.',
    passiv: { art: 'blutrausch', name: 'Blutrausch', text: 'Unter 40 % Leben greifst du 30 % schneller an.' },
    aktiv: { art: 'heilung', name: 'Wilde Heilung', text: 'Heilt dich um 30 % deiner fehlenden Leben, und du läufst 3 s lang schneller.', abkling: 120 },
    element: 'tier',
  },
  {
    id: 'felsenpanzer',
    name: 'Felsenpanzer',
    preis: 1600,
    aus: ['kettenhemd', 'kettenhemd', 'lebenskristall'],
    werte: { ruestung: 55, leben: 250 },
    wozu: 'Wer dich schlägt, tut sich selbst weh. Gegen alle, die mit Auto-Attacken kommen.',
    passiv: { art: 'dornen', name: 'Dornen', text: '25 % des Schadens gegnerischer Auto-Attacken gehen an den Angreifer zurück.' },
    aktiv: { art: 'fels', name: 'Steinform', text: '4 s lang nimmst du 40 % weniger Schaden, und nichts schiebt dich weg.', abkling: 100 },
    element: 'erde',
  },
  {
    id: 'sternenmantel',
    name: 'Sternenmantel',
    preis: 1400,
    aus: ['sanduhr', 'sanduhr', 'runenmantel'],
    werte: { faehigkeitstempo: 30, magieresistenz: 30 },
    wozu: 'Für alle, die von ihrer Ult leben.',
    passiv: { art: 'ultTempo', name: 'Sternenlauf', text: 'Deine Ult ist 20 % schneller wieder bereit.' },
    aktiv: { art: 'sprung', name: 'Sternensprung', text: 'Du springst 8 m in deine Laufrichtung, auch über Felsen.', abkling: 90 },
  },
  { id: 'sturmstiefel', name: 'Sturmstiefel', preis: 900, aus: ['windstiefel', 'kampfhandschuh'], werte: { tempo: 12, angriffstempo: 25 }, wozu: 'Schnell auf den Beinen und schnell mit den Fäusten.' },
  {
    id: 'eisenstiefel',
    name: 'Eisenstiefel',
    preis: 900,
    aus: ['windstiefel', 'kettenhemd'],
    werte: { tempo: 10, ruestung: 25 },
    wozu: 'Schnell und gepanzert: hinein in den Kampf und heil wieder heraus.',
    passiv: { art: 'standfest', name: 'Standfest', text: 'Betäubungen auf dir enden 20 % früher.' },
  },
  // ---- Seit dem 14.12.2026 (Toms neunte Runde) — hinten angehängt, damit die Nummern der anderen bleiben ----
  {
    id: 'ring',
    name: 'Ring der Macht',
    preis: 1500,
    aus: ['zauberbuch', 'runenmantel'],
    werte: { zauberstaerke: 60, faehigkeitstempo: 15 },
    wozu: 'Er macht stark und unsichtbar — und zehrt dabei an dir.',
    passiv: { art: 'last', name: 'Last', text: 'Solange du ihn trägst, kostet er dich 1 Leben je Sekunde. Daran stirbst du nicht.' },
    aktiv: { art: 'unsichtbar', name: 'Unsichtbar', text: '5 s lang sieht dich kein Gegner, nur ein Wachposten oder wer dir auf den Füßen steht. Dein nächster Angriff oder deine nächste Fähigkeit beendet es.', abkling: 120 },
    element: 'dunkel',
  },
  // Krabbennest (Tom, 19.12.2026: „ein Erde-Item oder eine Fähigkeit … und dann kommen kleine Holzkrabben aus dem
  // Boden"). Hinten angehängt: Die Nummern der anderen Gegenstände (so reisen sie durch den Funk) bleiben.
  {
    id: 'krabbennest',
    name: 'Krabbennest',
    preis: 1500,
    aus: ['lebenskristall', 'kettenhemd', 'schwert'],
    werte: { leben: 250, ruestung: 25, angriff: 15 },
    wozu: 'Ein Nest aus Wurzelholz. Wenn du es brauchst, krabbeln zwei Holzkrabben heraus und kämpfen für dich.',
    aktiv: { art: 'brut', name: 'Brut', text: 'Zwei Holzkrabben schlüpfen neben dir, laufen dir nach und kämpfen 9 s lang für dich. Sie sind so zäh wie die der Wurzelbrut auf Rang 3.', abkling: 90 },
    element: 'erde',
  },
];

const NACH_ID = new Map(GEGENSTAENDE.map((g, i) => [g.id, i] as const));

/** Nummer eines Gegenstands aus seiner Kennung, −1 = unbekannt. */
export const gegenstandNr = (id: string): number => NACH_ID.get(id) ?? -1;
export const gegenstand = (nr: number): Gegenstand | null => GEGENSTAENDE[nr] ?? null;

/** So viele Gegenstände passen in die Tasche. */
export const TASCHE = 6;
/** Beim Verkaufen gibt es diesen Anteil vom vollen Preis zurück. */
export const VERKAUF_ANTEIL = 0.6;

/**
 * Was der Kauf eines Gegenstands bei dieser Tasche bedeutet: welche Plätze als Bauteile verbraucht werden, was
 * noch zu zahlen ist und ob danach Platz ist. Jedes Bauteil wird höchstens einmal verrechnet — wer für die
 * Eisklinge nur einen Eisdolch hat, zahlt den zweiten mit.
 */
export const istMeister = (nr: number): boolean => (GEGENSTAENDE[nr]?.aus.length ?? 0) > 0;
/** Die Meisterstücke der Tasche in ihrer Reihenfolge: Das sind die Plätze 1 bis 4 (Taschenplätze, Nummern). */
export const meisterPlaetze = (tasche: readonly number[]): number[] => tasche.flatMap((nr, i) => (istMeister(nr) ? [i] : []));

export function kaufPlan(tasche: readonly number[], nr: number): { preis: number; verbraucht: number[]; platz: boolean; meister: boolean } | null {
  const g = GEGENSTAENDE[nr];
  if (!g) return null;
  const verbraucht: number[] = [];
  let preis = g.preis;
  for (const teil of g.aus) {
    const teilNr = gegenstandNr(teil);
    const platz = tasche.findIndex((x, i) => x === teilNr && !verbraucht.includes(i));
    if (platz < 0) continue;
    verbraucht.push(platz);
    preis -= GEGENSTAENDE[teilNr]!.preis;
  }
  const belegt = tasche.filter((x) => x >= 0).length - verbraucht.length;
  // Ein fünftes Meisterstück passt nicht: Die Plätze 1 bis 4 sind voll (verbaute Teile sind nie Meisterstücke).
  const meister = !istMeister(nr) || tasche.filter(istMeister).length < MEISTER_MAX;
  return { preis, verbraucht, platz: belegt < TASCHE && meister, meister };
}

/**
 * Die Werte einer Tasche zusammengezählt, mit den Grenzen aus `WERT_GRENZE`. `dazu` sind Werte, die nicht aus der
 * Tasche kommen (die Element-Boni, kern/elemente.ts) — sie zählen zur Grenze mit.
 */
export function taschenWerte(tasche: readonly number[], dazu: Partial<Werte> = {}): Werte {
  const w = leereWerte();
  for (const k of WERT_REIHE) w[k] += dazu[k] ?? 0;
  for (const nr of tasche) {
    const g = GEGENSTAENDE[nr];
    if (!g) continue;
    for (const k of WERT_REIHE) w[k] += g.werte[k] ?? 0;
  }
  for (const k of WERT_REIHE) {
    const grenze = WERT_GRENZE[k];
    if (grenze !== undefined) w[k] = Math.min(grenze, w[k]);
  }
  return w;
}

/** Ein Wert als Text: „+40 Rüstung", „+12 % Tempo". */
export function wertText(k: keyof Werte, v: number): string {
  const i = WERT_INFO[k];
  return `+${String(v).replace('.', ',')}${i.prozent ? ' %' : ''} ${i.name}`;
}

/** Alle Werte eines Gegenstands als Textzeilen. */
export const gegenstandWerte = (g: Gegenstand): string[] => WERT_REIHE.filter((k) => g.werte[k]).map((k) => wertText(k, g.werte[k]!));

/** Wie viel vom Schaden durchkommt, wenn so viel Rüstung oder Magieresistenz davorsteht. */
export const durchlass = (abwehr: number): number => 100 / (100 + Math.max(0, abwehr));

/** Liegt ein Gegenstand mit dieser Wirkung in der Tasche? */
export const hatPassiv = (tasche: readonly number[], art: Passiv): boolean => tasche.some((nr) => GEGENSTAENDE[nr]?.passiv?.art === art);

/** Wozu sich ein Grundteil ausbauen lässt — für den Händler: „wird zu …". */
export const wirdZu = (nr: number): Gegenstand[] => {
  const id = GEGENSTAENDE[nr]?.id;
  return id ? GEGENSTAENDE.filter((g) => g.aus.includes(id)) : [];
};

/** Münzen: was es wofür gibt. */
export const LOHN = {
  /** Je Sekunde, von selbst — damit auch der Verlierer irgendwann etwas kaufen kann. */
  jeSekunde: 1,
  nah: 12,
  fern: 10,
  belagerer: 28,
  robbe: 55,
  yeti: 85,
  drache: 220,
  turm: 160,
  kill: 200,
  /** Reicht für ein Grundteil gleich zu Beginn. */
  start: 250,
} as const;

/** So nah am eigenen Brunnen hat der Laden offen. */
export const LADEN_RADIUS = 20;

/**
 * Wachposten (Tom, 08.12.2026): im Laden kaufen, irgendwo hinstellen — dort sieht das Team, bis der Gegner ihn
 * kaputt schlägt. Zwei passen in die Tasche (eine eigene, neben den sechs Gegenständen), drei stehen je Pinguin zugleich.
 */
export const POSTEN = { preis: 70, tasche: 2, gestellt: 3, hp: 160, weite: 7, lohn: 30 } as const;
export const POSTEN_WOZU = 'Stell ihn hin, wo du sehen willst. Er deckt alles in seiner Nähe auf — auch im hohen Gras —, bis der Gegner ihn kaputt schlägt.';

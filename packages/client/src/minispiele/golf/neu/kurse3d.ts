/**
 * Die Kurse der 3D-Bühne: je Kurs Kacheln, Panorama, Licht und der Vorrat an
 * Modellen, aus dem `kulisse.ts` die Umgebung einer Bahn aufstellt.
 *
 * **Reine Daten, kein three, kein DOM.** Die Bühne liest hier ab, welche
 * Datei sie für welche ROLLE lädt (`bahn`, `bande`, `mauer` …); welcher Kurs
 * gilt, sagt `karte.kurs`.
 *
 * **Ablage** (mit der Grafik abgestimmt, docs/ASSETS-GOLF-NEU.md):
 *  - Burghof liegt, wo er immer lag: `/golf/neu/<datei>.webp`,
 *    `/golf/neu/modelle/<name>.glb`, `/golf/neu/panorama-1.webp`.
 *  - Jeder weitere Kurs hat einen Unterordner: `/golf/neu/<kurs>/<rolle>.webp`,
 *    `/golf/neu/<kurs>/panorama-1.webp`, `/golf/neu/<kurs>/modelle/<name>.glb`.
 *
 * **Fehlt eine Datei, sieht der Kurs trotzdem ordentlich aus.** Jede Kachel
 * und jedes Modell nennt deshalb, was an seiner Stelle steht: eine Datei des
 * Burghofs (`ersatz`, bei Kacheln mit einem Farbton, der sie in die Stimmung
 * des Kurses zieht) oder — wo ein Burghof-Teil falsch aussähe, etwa ein
 * grüner Busch im Schnee — nichts bzw. eine Farbe. Die Grafik für
 * Piratenbucht und Eisberg entsteht gerade; sobald eine Datei da ist, nimmt
 * die Bühne sie, ohne dass hier jemand etwas ändert.
 */

/** Wofür eine Kachel gebraucht wird. Der Burghof nennt je Rolle seine alte Datei, neue Kurse heißen wie die Rolle. */
export type Kachelrolle = 'bahn' | 'umland' | 'platz' | 'bande' | 'mauer' | 'sand' | 'wasser' | 'eis' | 'dach';

export const KACHELROLLEN: readonly Kachelrolle[] = ['bahn', 'umland', 'platz', 'bande', 'mauer', 'sand', 'wasser', 'eis', 'dach'];

export interface Kachelwahl {
  /** Dateiname ohne Endung im Ordner des Kurses; `null`: Der Kurs hat dafür keine Datei. */
  datei: string | null;
  /** Burghof-Datei, die einspringt, solange die eigene fehlt. */
  ersatz?: string;
  /** Farbton, mit dem die Ersatzdatei malgenommen wird (Weiß lässt sie, wie sie ist). */
  ersatzTon?: string;
  /** Farbe der Fläche, solange gar kein Bild da ist. */
  farbe: string;
  /** Tönt auch die EIGENE Datei (wird mit ihr malgenommen); ohne Angabe Weiß. */
  ton?: string;
}

/** Ein Modell aus dem Vorrat eines Kurses. */
export interface Vorratsteil {
  /** Dateiname ohne Endung unter `<kurs>/modelle/`. */
  modell: string;
  /**
   * Burghof-Modell, das einspringt, solange das eigene fehlt. Ohne Angabe bleibt der Platz leer.
   * `kurs/name` leiht das Modell eines anderen Kurses (`piratenbucht/palme`) — seit dem
   * 06.12.2026 für die Expertenkurse, damit dort keine Burgmauer und kein Fachwerk steht.
   */
  ersatz?: string;
  /** Höhe in Einheiten, von–bis; der Generator würfelt dazwischen. Die Modelle sind auf Höhe 1 genormt. */
  hoehe: readonly [number, number];
  /** Breite des Modells bei Höhe 1 — daraus rechnet der Generator, wie viel Platz es braucht. */
  breit: number;
  /** Ein Baum: steht auch hinter dem Abschlag und neben dem Blickfang, und darf sich beliebig drehen. */
  baum?: boolean;
}

/** Ein Teil mit fester Rolle (Blickfang, Kulissenwand, Hindernisturm, Bahnmauer). */
export interface Rollenteil {
  modell: string;
  /** Wie bei `Vorratsteil.ersatz`: Burghof-Modell oder `kurs/name`. */
  ersatz?: string;
  /**
   * Maßstab in Einheiten. Bei Modellen auf Höhe 1 ist das die Höhe; die
   * Kulissenwand ist auf BREITE 1 genormt, dort ist es die Breite.
   */
  mass: number;
  /** Breite des Modells bei Maßstab 1. */
  breit: number;
  /** Tiefe des Modells bei Maßstab 1 — Blickfang und Kulissenwand sind breit und flach. */
  tief: number;
}

/** Licht und Himmel eines Kurses. */
export interface Stimmung {
  /** Das eine Richtungslicht, das Schatten wirft. `von` ist sein Ort relativ zur Bahnmitte (x, hoch, z). */
  sonne: { farbe: string; staerke: number; von: readonly [number, number, number] };
  umgebung: { farbe: string; staerke: number };
  halbkugel: { oben: string; unten: string; staerke: number };
  /** Himmelsfarbe im Zenit, solange das Panorama sie nicht selbst meldet. */
  himmelOben: string;
  /** Farbe am Horizont; Himmel und Nebel teilen sie, sonst sieht man die Kante. */
  dunst: string;
  nebel: readonly [number, number];
  /** Deckkraft der Wolken (0 = keine). */
  wolken: number;
  wolkenfarbe: string;
  /**
   * Die Laternen leuchten (Abendkurs): ein Schein um jeden Laternenkopf und
   * ein paar Punktlichter. Sparsam — jedes Punktlicht rechnet in jedem
   * Bildpunkt mit.
   */
  laternenAn: boolean;
  laternenfarbe: string;
  /** Glitzern auf dem Umland (Schnee). */
  glitzer: boolean;
}

/** Was auf dem Umland wächst oder liegt: zwei Scharen kleiner Teile, dicht am Platz am dichtesten. */
export interface Umlandleben {
  /** Halme (Kegel) oder Klumpen (flache Kugeln, für Schnee und Dünen). */
  form: 'halm' | 'klumpen';
  farben: readonly string[];
  /** Tupfen: Blüten, Muscheln, Eisstücke. Leer = keine. */
  tupfen: readonly string[];
}

export interface Kurs3d {
  kennung: string;
  /** Unterordner unter `/golf/neu/`; leer für den Burghof. */
  ordner: string;
  kacheln: Readonly<Record<Kachelrolle, Kachelwahl>>;
  /**
   * Die Streifen des Panoramas (Dateinamen ohne Endung im Ordner des Kurses).
   * Fehlen sie, springen die des Burghofs ein, mit `ersatzTon` eingefärbt.
   */
  panorama: { streifen: readonly string[]; ersatzTon: string };
  licht: Stimmung;
  umland: Umlandleben;
  /** Tönt die Umlandkachel (der Burghof hellt seine dunkle Wiese damit auf). Drei Faktoren für R, G, B. */
  umlandTon: readonly [number, number, number];
  modelle: {
    /** Steht hinter dem Loch-Ende der Bahn. */
    blickfang: Rollenteil;
    /** Links und rechts vom Blickfang, auf Breite 1 genormt. */
    kulissenwand: Rollenteil;
    /** An freien Wandenden in der Bahn, rundum bemalt. */
    hindernisturm: Rollenteil;
    /** Das Modul, aus dem die Mauern in der Bahn gereiht werden (Länge 2 genormt). */
    bahnmauer: { modell: string; ersatz?: string };
    /** Häuser und Bäume für die äußere Reihe. */
    gross: readonly Vorratsteil[];
    /** Kisten, Fässer, Brunnen … für die mittlere Reihe. */
    mittel: readonly Vorratsteil[];
    /** Beete und anderes Niedriges dicht an der Bande. */
    klein: readonly Vorratsteil[];
    zuschauer: Vorratsteil;
    /** Die Laterne. */
    licht: Vorratsteil;
  };
  /** Farben der Fahnen rund um den Platz, der Reihe nach vergeben. */
  fahnen: readonly string[];
  /** Farben der Wimpelketten. */
  wimpel: readonly string[];
  /** Farbe der Fahne im Loch. */
  lochfahne: string;
  /** Farben der Abschlagmatte: Rand und Fläche. */
  matte: readonly [string, string];
  /** Die Deckleiste auf der Bande: Ton über der Bandenkachel und Farbe ohne Bild. */
  deckleiste: { ton: string; farbe: string };
  /**
   * Advent (seit dem 15.12.2026, nur der Weihnachtsmarkt): Die Wimpelketten
   * werden zu Lichterketten mit diesen Birnenfarben, weitere Ketten hängen
   * quer über die Bahn, und auf den Masten sitzt ein Adventskranz statt des
   * Fahnentuchs. Ohne Angabe bleibt alles Wimpel und Fahne.
   */
  advent?: { birnen: readonly string[] };
}

/* --------------------------------------------------------------------------
 * Burghof — heller Tag. Die Werte sind die der abgenommenen Stilprobe.
 * ----------------------------------------------------------------------- */

const BURGHOF: Kurs3d = {
  kennung: 'burghof',
  ordner: '',
  kacheln: {
    bahn: { datei: 'burgrasen', farbe: '#4f9a4a' },
    umland: { datei: 'wiese', farbe: '#6fb548' },
    platz: { datei: 'pflaster', farbe: '#9c968a' },
    bande: { datei: 'holz', farbe: '#8a5a2b' },
    mauer: { datei: 'mauer', farbe: '#c9b48a' },
    // Der Ton ist der der Stilprobe: Die Kachel allein ist eine Spur zu weiß für den warmen Hof.
    sand: { datei: 'sand', farbe: '#e6d3a3', ton: '#efdfbb' },
    wasser: { datei: 'wasser', farbe: '#3f8fd0' },
    // Bestellt (ASSETS-GOLF-NEU.md, 3.2), aber noch nicht geliefert: bis dahin malt die Bühne das Eis selbst.
    eis: { datei: 'eis', farbe: '#cfeaf5' },
    dach: { datei: 'dach', farbe: '#a8372c' },
  },
  panorama: { streifen: ['panorama-1', 'panorama-2'], ersatzTon: '#ffffff' },
  licht: {
    sonne: { farbe: '#fff3dc', staerke: 1.9, von: [-11, 21, 9] },
    umgebung: { farbe: '#ffffff', staerke: 0.75 },
    halbkugel: { oben: '#e6f3ff', unten: '#6c7a4e', staerke: 0.6 },
    himmelOben: '#4f9fe3',
    dunst: '#d4ecf7',
    nebel: [55, 170],
    wolken: 0.9,
    wolkenfarbe: '#ffffff',
    laternenAn: false,
    laternenfarbe: '#ffc56b',
    glitzer: false,
  },
  umland: {
    form: 'halm',
    farben: ['#6fb548', '#82c556', '#93d063', '#62a83f', '#a3d96c'],
    tupfen: ['#ffffff', '#ffd84a', '#ff6f6f', '#c58bff', '#ff9ecb', '#ffffff'],
  },
  // Die Wiesenkachel ist dunkler gemalt als das Panorama dahinter; ohne das lag zwischen Hof und Hügeln ein dunkles Band.
  umlandTon: [1.55, 1.6, 1.3],
  modelle: {
    blickfang: { modell: 'torhaus', mass: 7.5, breit: 1.29, tief: 0.43 },
    // Auf Breite 1 genormt (Höhe 0,61, Tiefe 0,37): Bei Maß 10 ist die Mauer gut 6 hoch.
    kulissenwand: { modell: 'mauerstueck', mass: 10, breit: 1, tief: 0.37 },
    hindernisturm: { modell: 'turm', mass: 2.7, breit: 0.61, tief: 0.61 },
    bahnmauer: { modell: 'bahnmauer' },
    gross: [
      { modell: 'baum', hoehe: [4.6, 5.6], breit: 0.87, baum: true },
      { modell: 'fachwerkhaus', hoehe: [5.8, 6.4], breit: 0.96 },
      { modell: 'zelt', hoehe: [3.6, 4.1], breit: 0.9 },
    ],
    mittel: [
      { modell: 'marktstand', hoehe: [3, 3.3], breit: 1.09 },
      { modell: 'brunnen', hoehe: [2.6, 2.9], breit: 0.9 },
      { modell: 'heuwagen', hoehe: [1.8, 2.1], breit: 1.26 },
      { modell: 'kisten', hoehe: [1.1, 1.3], breit: 1.09 },
      { modell: 'faesser', hoehe: [1.3, 1.5], breit: 1 },
      { modell: 'strohballen', hoehe: [1.1, 1.3], breit: 1 },
      { modell: 'bank', hoehe: [1.2, 1.3], breit: 1.3 },
      { modell: 'wegweiser', hoehe: [1.9, 2.1], breit: 0.75 },
      { modell: 'busch', hoehe: [1, 1.25], breit: 1.16 },
    ],
    klein: [
      // Auf Höhe 1 genormt und fast dreimal so breit: 0,5 hoch ist ein Beet von gut einem Meter.
      { modell: 'blumenbeet', hoehe: [0.46, 0.54], breit: 2.73 },
      { modell: 'blumenbeet', hoehe: [0.46, 0.54], breit: 2.73 },
      { modell: 'busch', hoehe: [0.9, 1.1], breit: 1.16 },
    ],
    zuschauer: { modell: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.95 },
    licht: { modell: 'laterne', hoehe: [2.8, 3], breit: 0.29 },
  },
  fahnen: ['#2f5fc4', '#c8322b', '#d9a12a'],
  wimpel: ['#d9342b', '#f2c230', '#2f6fd0', '#f6f1e4', '#3d9a4a'],
  lochfahne: '#c8322b',
  matte: ['#e8dfc6', '#2c6a36'],
  deckleiste: { ton: '#f6d9ae', farbe: '#b98850' },
};

/* --------------------------------------------------------------------------
 * Piratenbucht — Abend, goldene Stunde: tiefes warmes Licht, lange Schatten,
 * die Laternen leuchten.
 * ----------------------------------------------------------------------- */

const PIRATENBUCHT: Kurs3d = {
  kennung: 'piratenbucht',
  ordner: 'piratenbucht',
  kacheln: {
    // Gemähter Rasen wie im Burghof, als eigene Datei.
    bahn: { datei: 'bahn', ersatz: 'burgrasen', ersatzTon: '#fff1d6', farbe: '#5a9a45' },
    // Heller Strandsand. Die Wiese des Burghofs wäre hier falsch — lieber der Sand, warm getönt.
    umland: { datei: 'umland', ersatz: 'sand', ersatzTon: '#f3d9ae', farbe: '#e3c592' },
    // Stegplanken; bis sie da sind, das Bandenholz.
    platz: { datei: 'platz', ersatz: 'holz', ersatzTon: '#d9c4a6', farbe: '#9a7350' },
    bande: { datei: 'bande', ersatz: 'holz', ersatzTon: '#e0c9aa', farbe: '#7d5632' },
    // Schiffsplanken.
    mauer: { datei: 'mauer', ersatz: 'holz', ersatzTon: '#b89b7c', farbe: '#7a5a3c' },
    sand: { datei: 'sand', ersatz: 'sand', farbe: '#ecd8a8' },
    wasser: { datei: 'wasser', ersatz: 'wasser', ersatzTon: '#ffe2c4', farbe: '#3a98b8' },
    eis: { datei: 'eis', farbe: '#cfeaf5' },
    dach: { datei: 'dach', ersatz: 'dach', farbe: '#8a4a2e' },
  },
  // Das Tagespanorama des Burghofs, in Abendrot getaucht, bis das eigene da ist.
  panorama: { streifen: ['panorama-1', 'panorama-2'], ersatzTon: '#ffb48a' },
  licht: {
    // Tief aus Nordwesten: Die Schatten fallen lang zur Kamera hin, wie auf dem Zielbild.
    sonne: { farbe: '#ffb070', staerke: 2.3, von: [-13, 9.5, -15] },
    umgebung: { farbe: '#ffd9c2', staerke: 0.62 },
    halbkugel: { oben: '#ffb9a6', unten: '#6a4c3a', staerke: 0.7 },
    himmelOben: '#7a6aa8',
    dunst: '#ffc9a0',
    nebel: [50, 165],
    wolken: 0.75,
    wolkenfarbe: '#ffc7b0',
    laternenAn: true,
    laternenfarbe: '#ffb85a',
    glitzer: false,
  },
  umland: {
    form: 'halm',
    // Dünengras: trocken und spärlich in der Farbe, dazu Muscheln und Kiesel.
    farben: ['#b7b56a', '#a9a85c', '#c9c27a', '#8f9a50'],
    tupfen: ['#fff3e0', '#f6c9b4', '#e9dcc6', '#ffd9a8'],
  },
  umlandTon: [1.08, 1.02, 0.96],
  modelle: {
    blickfang: { modell: 'schiffswrack', ersatz: 'torhaus', mass: 7.5, breit: 1.48, tief: 0.85 },
    kulissenwand: { modell: 'felswand', ersatz: 'mauerstueck', mass: 10, breit: 1, tief: 0.5 },
    // Holzpoller mit Tau und Laterne: niedriger und gedrungener als der Burgturm.
    hindernisturm: { modell: 'poller', ersatz: 'turm', mass: 2.3, breit: 0.48, tief: 0.48 },
    bahnmauer: { modell: 'plankenwand', ersatz: 'bahnmauer' },
    gross: [
      { modell: 'palme', ersatz: 'baum', hoehe: [5.2, 6.4], breit: 0.96, baum: true },
      { modell: 'strandhuette', ersatz: 'fachwerkhaus', hoehe: [4.6, 5.2], breit: 0.91 },
    ],
    mittel: [
      // Hülle 1,84 × 1 × 3,12: gut dreimal so lang wie hoch, darum niedrig gehalten.
      { modell: 'ruderboot', ersatz: 'heuwagen', hoehe: [0.8, 0.95], breit: 1.84 },
      // Ein flacher Haufen Netz und Fisch (1,49 breit je 1 hoch), kein großes Teil.
      { modell: 'fischernetz', ersatz: 'zelt', hoehe: [0.8, 1], breit: 1.49 },
      { modell: 'schatztruhe', ersatz: 'kisten', hoehe: [1.2, 1.4], breit: 0.87 },
      { modell: 'faesser', ersatz: 'faesser', hoehe: [1.3, 1.5], breit: 0.86 },
      { modell: 'kisten', ersatz: 'kisten', hoehe: [1.1, 1.3], breit: 1 },
      { modell: 'anker', hoehe: [1.6, 1.9], breit: 0.9 },
      { modell: 'steuerrad', hoehe: [1.5, 1.8], breit: 0.74 },
      { modell: 'wegweiser', ersatz: 'wegweiser', hoehe: [1.9, 2.1], breit: 0.69 },
    ],
    klein: [
      { modell: 'kisten', ersatz: 'kisten', hoehe: [0.8, 0.95], breit: 1 },
      { modell: 'faesser', ersatz: 'faesser', hoehe: [0.9, 1.05], breit: 0.86 },
      { modell: 'schatztruhe', ersatz: 'kisten', hoehe: [0.8, 0.95], breit: 0.87 },
    ],
    zuschauer: { modell: 'zuschauer', ersatz: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.9 },
    licht: { modell: 'laterne', ersatz: 'laterne', hoehe: [2.8, 3], breit: 0.44 },
  },
  fahnen: ['#b3261e', '#f1e3c4', '#1f1a17'],
  wimpel: ['#b3261e', '#f1e3c4', '#e0a12a', '#2b2622', '#f1e3c4'],
  lochfahne: '#c8322b',
  matte: ['#efe2c4', '#2f6a38'],
  deckleiste: { ton: '#f2d2a4', farbe: '#a87848' },
};

/* --------------------------------------------------------------------------
 * Eisberg — klarer, heller Tag mit kühlen blauen Schatten; der Schnee glitzert.
 * ----------------------------------------------------------------------- */

const EISBERG: Kurs3d = {
  kennung: 'eisberg',
  ordner: 'eisberg',
  kacheln: {
    /* Festgefahrener Schnee bzw. mattes Eis mit Kufenspuren. Spielt sich
       NORMAL; rutschig ist nur die Zone `eis`. Der grüne Burgrasen wäre hier
       falsch, deshalb ohne Ersatz: eine helle, matte Fläche. */
    bahn: { datei: 'bahn', farbe: '#9fd3e0' },
    umland: { datei: 'umland', farbe: '#f2f8fd' },
    platz: { datei: 'platz', ersatz: 'pflaster', ersatzTon: '#cfe4f5', farbe: '#c6d9e8' },
    // Blaue Eisblöcke: die Burgmauer, kühl getönt, kommt dem am nächsten.
    bande: { datei: 'bande', ersatz: 'mauer', ersatzTon: '#9fd0f0', farbe: '#8cc4e6' },
    mauer: { datei: 'mauer', ersatz: 'mauer', ersatzTon: '#c4e2f6', farbe: '#b5d9f0' },
    // Im Eisberg ist der „Sand" ein Feld Tiefschnee: derselbe Bremser, weiß.
    sand: { datei: 'sand', ersatz: 'sand', ersatzTon: '#e6f1fb', farbe: '#eef5fb' },
    wasser: { datei: 'wasser', ersatz: 'wasser', ersatzTon: '#b4dcff', farbe: '#2f86c4' },
    // Blankes, dunkleres, glänzendes Eis — muss sich klar von der Bahn abheben.
    eis: { datei: 'eis', farbe: '#3f9ec4' },
    dach: { datei: 'dach', farbe: '#e9f3fb' },
  },
  panorama: { streifen: ['panorama-1', 'panorama-2'], ersatzTon: '#cfe6ff' },
  licht: {
    sonne: { farbe: '#fffaf0', staerke: 2.0, von: [-10, 22, 10] },
    umgebung: { farbe: '#dcebff', staerke: 0.85 },
    // Der Himmel färbt die Schattenseiten blau.
    halbkugel: { oben: '#cfe6ff', unten: '#8fb4d8', staerke: 0.75 },
    himmelOben: '#3f8fe0',
    dunst: '#dff0fb',
    nebel: [55, 175],
    wolken: 0.85,
    wolkenfarbe: '#ffffff',
    laternenAn: false,
    laternenfarbe: '#ffd27a',
    glitzer: true,
  },
  umland: {
    form: 'klumpen',
    farben: ['#ffffff', '#eef6fc', '#e3f0fa', '#f6fbff'],
    tupfen: ['#bfe6ff', '#d9f2ff', '#a9d8f5'],
  },
  umlandTon: [1, 1, 1],
  modelle: {
    blickfang: { modell: 'eistor', ersatz: 'torhaus', mass: 7.5, breit: 0.98, tief: 0.39 },
    kulissenwand: { modell: 'eiswand', ersatz: 'mauerstueck', mass: 10, breit: 1, tief: 0.44 },
    hindernisturm: { modell: 'igluturm', ersatz: 'turm', mass: 2.5, breit: 0.73, tief: 0.78 },
    bahnmauer: { modell: 'eismauer', ersatz: 'bahnmauer' },
    gross: [
      { modell: 'tanne', ersatz: 'baum', hoehe: [4.8, 6], breit: 0.84, baum: true },
      { modell: 'iglu', ersatz: 'zelt', hoehe: [3, 3.6], breit: 1.22 },
    ],
    mittel: [
      { modell: 'schneemann', hoehe: [1.7, 2], breit: 0.76 },
      { modell: 'schlitten', ersatz: 'heuwagen', hoehe: [1.2, 1.4], breit: 0.72 },
      { modell: 'angelloch', hoehe: [0.9, 1.1], breit: 1.24 },
      { modell: 'fischgestell', ersatz: 'wegweiser', hoehe: [2, 2.3], breit: 1.5 },
      { modell: 'eiskristall', hoehe: [1.4, 1.9], breit: 1 },
      { modell: 'schneehaufen', hoehe: [0.9, 1.2], breit: 1.2 },
    ],
    klein: [
      { modell: 'schneehaufen', hoehe: [0.5, 0.7], breit: 1.2 },
      { modell: 'eiskristall', hoehe: [0.7, 0.95], breit: 1 },
    ],
    zuschauer: { modell: 'zuschauer', ersatz: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.8 },
    licht: { modell: 'laterne', ersatz: 'laterne', hoehe: [2.8, 3], breit: 0.37 },
  },
  fahnen: ['#e2574c', '#f2c230', '#2f6fd0'],
  wimpel: ['#d9342b', '#f2c230', '#2f6fd0', '#f6f1e4', '#3d9a4a'],
  lochfahne: '#d8322b',
  matte: ['#e4f3fb', '#2f7fa8'],
  // Schnee liegt auf den Eisblöcken.
  deckleiste: { ton: '#ffffff', farbe: '#eef7fd' },
};

/* --------------------------------------------------------------------------
 * Wolkeninseln — Expertenkurs (seit dem 06.12.2026): heller, windiger Tag
 * hoch über einer Wolkendecke.
 *
 * Die Kluft zwischen den Inseln ist physikalisch Wasser (Strafschlag, zurück
 * an die Stelle davor) und hier als Wolkendecke gemalt: `wasser` ist die
 * Wolkenkachel, `mauer` die Felsunterseite der Inseln, `umland` die
 * Wolkendecke rund um den Platz, auf der die Klumpen wie Wolkenbäusche liegen.
 * ----------------------------------------------------------------------- */

const WOLKENINSELN: Kurs3d = {
  kennung: 'wolkeninseln',
  ordner: 'wolkeninseln',
  kacheln: {
    bahn: { datei: 'bahn', ersatz: 'burgrasen', ersatzTon: '#f2ffe6', farbe: '#5cad4c' },
    // Ohne eigene Datei eine helle Fläche: Die Burgwiese sähe aus, als stünde der Platz auf festem Land.
    umland: { datei: 'umland', farbe: '#eef5fd' },
    platz: { datei: 'platz', ersatz: 'pflaster', ersatzTon: '#eef2f6', farbe: '#c9cdd2' },
    bande: { datei: 'bande', ersatz: 'holz', ersatzTon: '#f3e2c8', farbe: '#9a6a3a' },
    // Die Unterseite der Inseln: grauer Fels mit Moos.
    mauer: { datei: 'mauer', ersatz: 'mauer', ersatzTon: '#c4c0b8', farbe: '#a49c90' },
    sand: { datei: 'sand', ersatz: 'sand', farbe: '#ecd8a8' },
    // Die Wolkendecke in der Kluft. Ein blau getöntes Burgwasser wäre hier falsch — lieber reines Weiß.
    // Leicht abgetönt: in der hellen Mittagssonne war die Kachel sonst reines Weiß ohne Wolkenform.
    wasser: { datei: 'wasser', farbe: '#f4f8fd', ton: '#cfd9ea' },
    eis: { datei: 'eis', farbe: '#cfeaf5' },
    dach: { datei: 'dach', ersatz: 'dach', farbe: '#b8473a' },
  },
  panorama: { streifen: ['panorama-1', 'panorama-2'], ersatzTon: '#dcecff' },
  licht: {
    sonne: { farbe: '#fff6e2', staerke: 2.0, von: [-11, 22, 9] },
    umgebung: { farbe: '#f2f8ff', staerke: 0.85 },
    halbkugel: { oben: '#d8ecff', unten: '#c8d6e6', staerke: 0.7 },
    himmelOben: '#4b9de8',
    dunst: '#e6f2fc',
    nebel: [55, 175],
    wolken: 1,
    wolkenfarbe: '#ffffff',
    laternenAn: false,
    laternenfarbe: '#ffd27a',
    glitzer: false,
  },
  umland: {
    // Wolkenbäusche statt Halme.
    form: 'klumpen',
    farben: ['#ffffff', '#f4f8fd', '#eaf2fb', '#fbfdff'],
    tupfen: ['#ffffff', '#fff6d8', '#e6f0ff'],
  },
  umlandTon: [1, 1, 1],
  modelle: {
    // Ohne eigene Windmühle bleibt der Platz hinter dem Loch frei — ein Burgtor im Himmel sah fremd aus.
    blickfang: { modell: 'windmuehle', mass: 7.5, breit: 1.29, tief: 0.43 },
    // Die Felswand der Piratenbucht statt der Burgmauer: Fels passt zu Inseln im Himmel.
    kulissenwand: { modell: 'felsinsel', ersatz: 'piratenbucht/felswand', mass: 10, breit: 1, tief: 0.5 },
    hindernisturm: { modell: 'turm', ersatz: 'turm', mass: 2.7, breit: 0.61, tief: 0.61 },
    bahnmauer: { modell: 'bahnmauer', ersatz: 'bahnmauer' },
    gross: [
      { modell: 'bluetenbaum', ersatz: 'baum', hoehe: [4.4, 5.4], breit: 0.87, baum: true },
      { modell: 'baum', ersatz: 'baum', hoehe: [4.6, 5.6], breit: 0.87, baum: true },
    ],
    mittel: [
      { modell: 'faesser', ersatz: 'faesser', hoehe: [1.3, 1.5], breit: 1 },
      { modell: 'kisten', ersatz: 'kisten', hoehe: [1.1, 1.3], breit: 1.09 },
      { modell: 'wegweiser', ersatz: 'wegweiser', hoehe: [1.9, 2.1], breit: 0.75 },
      { modell: 'busch', ersatz: 'busch', hoehe: [1, 1.25], breit: 1.16 },
      { modell: 'bank', ersatz: 'bank', hoehe: [1.2, 1.3], breit: 1.3 },
    ],
    klein: [
      { modell: 'blumenbeet', ersatz: 'blumenbeet', hoehe: [0.46, 0.54], breit: 2.73 },
      { modell: 'busch', ersatz: 'busch', hoehe: [0.9, 1.1], breit: 1.16 },
    ],
    zuschauer: { modell: 'zuschauer', ersatz: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.95 },
    licht: { modell: 'laterne', ersatz: 'laterne', hoehe: [2.8, 3], breit: 0.29 },
  },
  fahnen: ['#ff6f6f', '#ffffff', '#4f9fe3'],
  wimpel: ['#ff6f6f', '#ffd84a', '#4f9fe3', '#ffffff', '#7fd06b'],
  lochfahne: '#d8322b',
  matte: ['#f2f6fb', '#2f7a3c'],
  deckleiste: { ton: '#f6dcb4', farbe: '#b98850' },
};

/* --------------------------------------------------------------------------
 * Vulkangipfel — Expertenkurs (seit dem 06.12.2026): Abenddämmerung über
 * einem Lavasee, warmes Glühen von unten.
 *
 * Die Lava ist physikalisch Wasser; `wasser` ist die Lavakachel, `mauer` die
 * Basaltsäulen, `eis` glattes schwarzes Obsidian, `sand` ein Aschefeld. Die
 * Laternen bleiben aus — das Abendlicht mit Laternen gehört der Piratenbucht
 * (probe-bahnen.test.ts), hier leuchtet die Lava.
 * ----------------------------------------------------------------------- */

const VULKANGIPFEL: Kurs3d = {
  kennung: 'vulkangipfel',
  ordner: 'vulkangipfel',
  kacheln: {
    bahn: { datei: 'bahn', ersatz: 'burgrasen', ersatzTon: '#e8f0c8', farbe: '#5a8a3c' },
    // Dunkler Basalt; die Burgwiese wäre falsch, das Pflaster dunkel getönt kommt dem nahe.
    umland: { datei: 'umland', ersatz: 'pflaster', ersatzTon: '#6a5e58', farbe: '#3e3534' },
    platz: { datei: 'platz', ersatz: 'pflaster', ersatzTon: '#8a7e78', farbe: '#5a504c' },
    bande: { datei: 'bande', ersatz: 'holz', ersatzTon: '#c8a888', farbe: '#6a4a30' },
    mauer: { datei: 'mauer', ersatz: 'mauer', ersatzTon: '#6a605c', farbe: '#4a4240' },
    // Asche: derselbe Bremser wie Sand, grau.
    sand: { datei: 'sand', ersatz: 'sand', ersatzTon: '#a8a09a', farbe: '#8e8682' },
    wasser: { datei: 'wasser', ersatz: 'wasser', ersatzTon: '#ff8a2a', farbe: '#ff6a1a' },
    // Obsidian: violett glänzend, klar anders als der grüne Bahnboden — aber nicht schwarz:
    // eine schwarze Brücke über der Lava sah in der Probe aus wie ein Loch.
    eis: { datei: 'eis', farbe: '#6a5a8e' },
    dach: { datei: 'dach', ersatz: 'dach', farbe: '#5a2a22' },
  },
  panorama: { streifen: ['panorama-1', 'panorama-2'], ersatzTon: '#ff9a6a' },
  licht: {
    // Tief und rot aus dem Westen, dazu ein warmes Glühen von unten (Halbkugel).
    sonne: { farbe: '#ffa060', staerke: 2.1, von: [-14, 10, -12] },
    umgebung: { farbe: '#ffc0a0', staerke: 0.6 },
    halbkugel: { oben: '#b48ab8', unten: '#ff7a30', staerke: 0.8 },
    himmelOben: '#5a3a7a',
    dunst: '#e8906a',
    nebel: [45, 160],
    wolken: 0.6,
    wolkenfarbe: '#ffb08a',
    laternenAn: false,
    laternenfarbe: '#ffb85a',
    glitzer: false,
  },
  umland: {
    // Basaltbrocken, dazwischen glühende Funken.
    form: 'klumpen',
    farben: ['#3a3234', '#4a403e', '#2e282a', '#54484a'],
    tupfen: ['#ff7a2a', '#ffb040', '#ff5a1a'],
  },
  umlandTon: [1, 1, 1],
  modelle: {
    // Ohne eigenes Vulkanmodell bleibt der Platz hinter dem Loch frei — ein Burgturm stünde dort falsch,
    // die Vulkane malt das Panorama.
    blickfang: { modell: 'vulkan', mass: 7.5, breit: 0.61, tief: 0.61 },
    // Die Felswand der Piratenbucht statt der Burgmauer.
    kulissenwand: { modell: 'basaltwand', ersatz: 'piratenbucht/felswand', mass: 10, breit: 1, tief: 0.5 },
    hindernisturm: { modell: 'basaltsaeule', ersatz: 'turm', mass: 2.5, breit: 0.61, tief: 0.61 },
    bahnmauer: { modell: 'bahnmauer', ersatz: 'bahnmauer' },
    // Grüne Laubbäume und Fachwerk stünden auf dem Vulkan falsch; Palmen passen auf eine Vulkaninsel.
    gross: [{ modell: 'felsnadel', ersatz: 'piratenbucht/palme', hoehe: [5.2, 6.4], breit: 0.96, baum: true }],
    mittel: [
      { modell: 'kisten', ersatz: 'kisten', hoehe: [1.1, 1.3], breit: 1.09 },
      { modell: 'faesser', ersatz: 'faesser', hoehe: [1.3, 1.5], breit: 1 },
      { modell: 'wegweiser', ersatz: 'wegweiser', hoehe: [1.9, 2.1], breit: 0.75 },
    ],
    klein: [{ modell: 'farn', ersatz: 'busch', hoehe: [0.7, 0.9], breit: 1.16 }],
    zuschauer: { modell: 'zuschauer', ersatz: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.95 },
    licht: { modell: 'laterne', ersatz: 'laterne', hoehe: [2.8, 3], breit: 0.29 },
  },
  fahnen: ['#d8322b', '#1f1a1c', '#f2a23a'],
  wimpel: ['#d8322b', '#f2a23a', '#1f1a1c', '#f2a23a', '#d8322b'],
  lochfahne: '#d8322b',
  matte: ['#3a3234', '#2f6a38'],
  deckleiste: { ton: '#d8b898', farbe: '#7a5a3e' },
};

/* --------------------------------------------------------------------------
 * Weihnachtsmarkt (seit dem 15.12.2026, im Aufbau): Abend auf dem verschneiten
 * Markt, Laternen an, zwischen Glühweinstand und Karussell.
 *
 * **Leiht Panorama und Modelle beim Kartrennen.** Der Ordner ist absolut
 * (`/kart/markt`, siehe `kursordner` in stoffe.tsx): Die Buden, Häuser und
 * der Weihnachtsbaum der Kartstrecke sind genauso auf Höhe 1 genormt wie die
 * Golfmodelle und stehen deshalb ohne eine einzige neue Datei hier. Eigene
 * Kacheln hat der Ordner keine — jede Rolle springt auf eine vorhandene
 * Golfkachel (Eisberg-Schnee, Burghof-Pflaster) mit warmem Abendton um.
 * ----------------------------------------------------------------------- */

const WEIHNACHTSMARKT: Kurs3d = {
  kennung: 'weihnachtsmarkt',
  ordner: '/kart/markt',
  kacheln: {
    // Der grüne Filz bleibt: Minigolf auf dem Markt ist eine aufgebaute Bahn, kein Schneefeld.
    bahn: { datei: null, ersatz: 'burgrasen', ersatzTon: '#d8e8c8', farbe: '#4f9a48' },
    umland: { datei: null, ersatz: 'eisberg/umland', ersatzTon: '#d6dcf2', farbe: '#e6ebf7' },
    // Kopfsteinpflaster rund um die Bahn, vom Laternenlicht angewärmt.
    platz: { datei: null, ersatz: 'pflaster', ersatzTon: '#e8d2b8', farbe: '#a89480' },
    bande: { datei: null, ersatz: 'holz', ersatzTon: '#e8c8a0', farbe: '#8a5a32' },
    mauer: { datei: null, ersatz: 'mauer', ersatzTon: '#e0d0c0', farbe: '#a08a78' },
    // „Sand" ist hier ein Schneehaufen: derselbe Bremser, weiß.
    sand: { datei: null, ersatz: 'eisberg/sand', ersatzTon: '#eef2fb', farbe: '#eef2fb' },
    wasser: { datei: null, ersatz: 'eisberg/wasser', ersatzTon: '#9cc0e8', farbe: '#2f6aa8' },
    // Die Eisbahn des Marktes: helles Eis mit Kufenspuren (die Eisberg-Bahn). Die dunkle
    // Eisberg-Eiskachel sah von oben aus wie Wasser.
    eis: { datei: null, ersatz: 'eisberg/bahn', ersatzTon: '#e4f2ff', farbe: '#bfe0f5' },
    dach: { datei: null, ersatz: 'dach', ersatzTon: '#f2f2f2', farbe: '#b8473a' },
  },
  // Die Abendstadt der Kartstrecke (Ordner `/kart/markt`, Unterordner `kulisse`).
  panorama: { streifen: ['kulisse/panorama-1', 'kulisse/panorama-2'], ersatzTon: '#5a5a9a' },
  licht: {
    // Tiefe, warme Abendsonne von der Seite — dazu leuchten die Laternen.
    sonne: { farbe: '#ffc89a', staerke: 1.35, von: [-14, 12, 6] },
    umgebung: { farbe: '#a8b2e0', staerke: 0.75 },
    halbkugel: { oben: '#6a76c0', unten: '#e8d6c4', staerke: 0.7 },
    himmelOben: '#1d2556',
    dunst: '#8a86b8',
    nebel: [50, 165],
    wolken: 0.25,
    wolkenfarbe: '#c9c4ea',
    laternenAn: true,
    laternenfarbe: '#ffc46b',
    glitzer: true,
  },
  umland: {
    form: 'klumpen',
    farben: ['#ffffff', '#eef2fb', '#e4eaf7', '#f7f9ff'],
    tupfen: ['#ffd27a', '#ff6b5a', '#ffffff'],
  },
  umlandTon: [1, 1, 1],
  modelle: {
    // Hinter dem Loch der große Weihnachtsbaum des Marktes.
    blickfang: { modell: 'weihnachtsbaum', ersatz: 'eisberg/tanne', mass: 8.5, breit: 0.76, tief: 0.75 },
    // Eine Häuserzeile statt Mauer; die Häuser sind auf Höhe 1 genormt, `mass` ist hier also ihre Höhe.
    kulissenwand: { modell: 'haus_breit', ersatz: 'mauerstueck', mass: 7, breit: 0.93, tief: 0.65 },
    hindernisturm: { modell: 'stand_kerzen', ersatz: 'turm', mass: 2.4, breit: 1, tief: 0.82 },
    bahnmauer: { modell: 'bahnmauer', ersatz: 'bahnmauer' },
    gross: [
      { modell: 'haus_barock', ersatz: 'fachwerkhaus', hoehe: [5.2, 6.2], breit: 0.7 },
      { modell: 'haus_blau', ersatz: 'fachwerkhaus', hoehe: [5, 6], breit: 0.53 },
      { modell: 'haus_stein', ersatz: 'fachwerkhaus', hoehe: [5, 6], breit: 0.61 },
      { modell: 'haus_eck', ersatz: 'fachwerkhaus', hoehe: [5.2, 6], breit: 0.73 },
      { modell: 'tanne', ersatz: 'eisberg/tanne', hoehe: [4.4, 5.6], breit: 0.73, baum: true },
      { modell: 'weihnachtsbaum', ersatz: 'eisberg/tanne', hoehe: [4.6, 5.4], breit: 0.76, baum: true },
    ],
    mittel: [
      { modell: 'stand_gluehwein', ersatz: 'kisten', hoehe: [2.5, 2.8], breit: 0.95 },
      { modell: 'stand_wurst', ersatz: 'kisten', hoehe: [2.5, 2.8], breit: 0.93 },
      { modell: 'stand_lebkuchen', ersatz: 'kisten', hoehe: [2.5, 2.8], breit: 0.96 },
      { modell: 'stand_mandeln', ersatz: 'kisten', hoehe: [2.4, 2.7], breit: 0.84 },
      { modell: 'karussell', ersatz: 'zelt', hoehe: [3.2, 3.6], breit: 0.95 },
      { modell: 'schneemann', ersatz: 'eisberg/schneemann', hoehe: [1.6, 1.9], breit: 0.82 },
      { modell: 'stehtisch', ersatz: 'bank', hoehe: [1.1, 1.25], breit: 0.85 },
      { modell: 'nussknacker', hoehe: [1.6, 1.9], breit: 0.47 },
      // Tag 1 der Wunschserie (15.12.2026): mehr Weihnachten zwischen den Buden.
      { modell: 'engel', hoehe: [1.7, 2], breit: 0.84 },
      { modell: 'rentier', hoehe: [1.5, 1.8], breit: 0.78 },
      { modell: 'schlitten', hoehe: [1.1, 1.3], breit: 1.28 },
      { modell: 'lebkuchenmann', hoehe: [1.3, 1.6], breit: 0.82 },
    ],
    klein: [
      { modell: 'geschenke', hoehe: [0.6, 0.8], breit: 1.04 },
      // Der Türkranz der Kartstrecke, aufrecht an die Bande gelehnt.
      { modell: 'kranz', hoehe: [0.8, 1], breit: 1 },
      { modell: 'kerze', hoehe: [0.6, 0.75], breit: 0.99 },
      { modell: 'zuckerstange', hoehe: [0.9, 1.1], breit: 0.46 },
    ],
    // Die Pinguin-Zuschauer des Burghofs: Auf dem Markt wird zugeschaut wie überall.
    zuschauer: { modell: 'zuschauer', ersatz: 'zuschauer', hoehe: [1.2, 1.3], breit: 0.8 },
    licht: { modell: 'laterne', ersatz: 'laterne', hoehe: [2.8, 3], breit: 0.29 },
  },
  fahnen: ['#c8282e', '#f2c230', '#2f7a3c'],
  wimpel: ['#c8282e', '#f2c230', '#2f7a3c', '#ffffff', '#c8282e'],
  lochfahne: '#c8282e',
  matte: ['#7a2a26', '#2f6a38'],
  deckleiste: { ton: '#f0d2a8', farbe: '#8a5a32' },
  // Warmweiß überwiegt; ein paar bunte Birnen, damit es nach Markt aussieht und nicht nach Büro.
  advent: { birnen: ['#ffd98a', '#ffb347', '#fff2c4', '#ff6b5a', '#ffd98a', '#9fd8ff', '#fff2c4', '#7dff9a'] },
};

export const KURSE3D: readonly Kurs3d[] = [BURGHOF, PIRATENBUCHT, EISBERG, WOLKENINSELN, VULKANGIPFEL, WEIHNACHTSMARKT];

/** Der Kurs einer Bahn. Ohne Angabe oder bei unbekannter Kennung der Burghof — die Bühne steht immer. */
export function kursVon(kennung: string | undefined): Kurs3d {
  for (const kurs of KURSE3D) if (kurs.kennung === kennung) return kurs;
  return BURGHOF;
}

/** Alle Modelle, die ein Kurs laden kann, je einmal: Name und Ersatz. */
export function modellwuensche(kurs: Kurs3d): { modell: string; ersatz?: string }[] {
  const m = kurs.modelle;
  const alle: { modell: string; ersatz?: string }[] = [
    m.blickfang,
    m.kulissenwand,
    m.hindernisturm,
    m.bahnmauer,
    ...m.gross,
    ...m.mittel,
    ...m.klein,
    m.zuschauer,
    m.licht,
  ];
  const gesehen = new Map<string, { modell: string; ersatz?: string }>();
  for (const teil of alle) {
    // Derselbe Name mit zweierlei Ersatz (Schatztruhe groß und klein): der zuerst genannte gilt.
    if (!gesehen.has(teil.modell)) gesehen.set(teil.modell, { modell: teil.modell, ersatz: teil.ersatz });
  }
  return [...gesehen.values()];
}

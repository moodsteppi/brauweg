/**
 * Die Strecke des Pinguin-Kartrennens (Robin, 06.12.2026).
 *
 * Eine Strecke ist eine geschlossene Linie aus Stützpunkten (x nach rechts,
 * z nach „unten" wie in three), daraus eine Catmull-Rom-Kurve, fein
 * abgetastet. Alles, was fährt, fragt nur `lageAuf`: Wie weit bin ich
 * entlang der Strecke (`s`), wie weit neben der Mitte (`quer`), wohin zeigt
 * sie hier, wie hoch liegt die Fahrbahn, und was für ein Abschnitt ist das?
 * Damit rechnen Physik, Rundenzählung, Bots und Bühne — niemand braucht die
 * Kurve selbst.
 *
 * **Strecke 2.0** (Robin, 06.12.2026: „länger, größer, interaktiver … durch
 * ein Schloss fahren, rausfahren, springen, Fallschirm"): Jeder Stützpunkt
 * kann Höhe, Breite und Querneigung tragen und einen Abschnitt beginnen —
 * Gasse, Tunnel, Mauerkrone, Brücke, Gleitflug, Lücke. Dazu kommen
 * Abkürzungen (`nebenwege`, eigene offene Linien, deren Fortschritt auf die
 * Hauptstrecke umgerechnet wird) und Hindernisse mit festem Takt.
 *
 * Reine Logik ohne three und ohne DOM, damit die Physik ohne Leinwand
 * geprüft werden kann.
 */

export interface Punkt {
  x: number;
  z: number;
}

/**
 * Was für ein Stück Strecke das ist. Bestimmt Rand, Belag und was unter der
 * Fahrbahn ist:
 * - `feld`: Standard — Grasstreifen, dann Strohballenwand.
 * - `platz`: wie Feld, aber gepflastert.
 * - `gasse`: Häuserwände dicht an der Fahrbahn.
 * - `tunnel`: Wände und Decke (Torhaus, Halle).
 * - `mauer`: Mauerkrone mit Zinnen; die Mauer reicht bis zum Boden.
 * - `bruecke`: Holz- oder Steinbrücke mit Geländer, auf Pfeilern.
 * - `kante`: kein Rand — wer neben die Fahrbahn gerät, fällt.
 * - `gleiter`: keine Fahrbahn; wer hier fliegt, gleitet am Schirm.
 * - `luecke`: keine Fahrbahn; nur mit Schwung von der Schanze davor zu schaffen.
 * - `weg`: Feldweg aus Erde, sonst wie Feld.
 * - `scheune`: Holzwände und Dach dicht an der Fahrbahn, Boden aus Erde (die Abkürzung).
 * - `weide`: Feldweg wie `weg`, aber statt Strohballen ein Holzzaun, dahinter Kühe.
 *
 * Für die Wolkeninsel (Robin, 06.12.2026: „Häuser bis an die Kante und sehr
 * hoch“, Inselsprünge über Kanonen, Regenbogenbrücken):
 * - `stadt`: Häuserschlucht — die Fassaden stehen direkt an der Fahrbahnkante.
 * - `garten`: Kiesweg zwischen Hecken auf Terrassen.
 * - `regenbogen`: leuchtende Brücke ohne Geländer — wer runterfährt, fällt.
 * - `ruine`: Steinplatten zwischen umgestürzten Säulen, Rand ist Trümmer.
 * - `burg`: Thronhalle — breit, Steinboden, Wände mit Abstand.
 * - `kanone`: keine Fahrbahn; die Kanone davor schießt jeden auf fester Bahn hinüber.
 *
 * Für die Piratenbucht (Robin, 07.12.2026, erster voller Pokal):
 * - `strand`: Sandpiste am Wasser — Rand wie beim Feld (weicher Sand bremst), dahinter Felsen und Palmen.
 *
 * Für den Weihnachtsmarkt (Robin, 09.12.2026: „zugefrorener Marktplatz als Rutschfläche“):
 * - `eis`: Eisfläche — Rand wie beim Platz, aber kaum Griff (`griffVon`): Die Fahrt folgt der Nase nur träge.
 *
 * Für den Eisberg-Gletscher (Cup 3, 09.12.2026: die Heimat der Pinguine):
 * - `schnee`: festgefahrene Schneepiste — Rand wie beim Feld (Schneewall statt Stroh), Griff normal. Den Belag zeichnet
 *   die Gletscherwelt selbst (Kachel `bahn` der Golf-Eiswelt), Strassenbau lässt ihn aus.
 *
 * Wasserstrecken (Robin, 09.12.2026: „Gleiter-Abschnitte an großen Schanzen und Wasserstrecken mit Propeller“):
 * - `unterwasser`: Sandpiste auf dem Meeresgrund, unter der Wasserlinie. Rand wie beim Strand; das Kart taucht
 *   (`Kart.tauchen`): Propeller statt Auspuffflamme, Sprünge schweben, und die Rettungsmöwe bleibt oben.
 */
export type Abschnittsart =
  | 'feld'
  | 'platz'
  | 'gasse'
  | 'tunnel'
  | 'mauer'
  | 'bruecke'
  | 'kante'
  | 'gleiter'
  | 'luecke'
  | 'weg'
  | 'scheune'
  | 'weide'
  | 'stadt'
  | 'garten'
  | 'regenbogen'
  | 'ruine'
  | 'burg'
  | 'kanone'
  | 'strand'
  | 'eis'
  | 'unterwasser'
  | 'schnee';

export type Belag = 'pflaster' | 'stein' | 'holz' | 'erde' | 'luft' | 'kies' | 'regenbogen' | 'sand' | 'eis' | 'schnee';

export interface Stuetze extends Punkt {
  /** Höhe der Fahrbahnmitte. Fehlt sie, gilt die des vorigen Punkts (am Anfang 0). */
  y?: number;
  /** Fahrbahnbreite; fehlt sie, gilt die des vorigen Punkts bzw. `plan.breite`. */
  breite?: number;
  /** Querneigung in Bogenmaß; positiv hebt den linken Rand (Steilkurve nach rechts). */
  neigung?: number;
  /** Ab hier beginnt dieser Abschnitt (gilt bis zum nächsten Punkt mit `art`). */
  art?: Abschnittsart;
}

/**
 * Ein Ding auf der Strecke. Entweder als Anteil der Runde (0–1) oder — beim
 * Bauen bequemer — als Stelle in den Stützpunkten (`bei: 7.5` = halbwegs
 * zwischen Punkt 7 und 8).
 */
export interface Streckenort {
  anteil?: number;
  bei?: number;
  quer: number;
}

/** Eine Abkürzung: eigene offene Linie, die bei Stelle `von` abzweigt und bei `bis` zurückkommt. */
export interface Nebenwegplan {
  punkte: readonly Stuetze[];
  breite: number;
  art: Abschnittsart;
  von: number;
  bis: number;
  /** Faktor auf die Höchstfahrt auf dem Nebenweg (Heu, Sand) — damit die Abkürzung nicht zu viel spart. */
  tempo?: number;
}

export type Hindernisart = 'fallgitter' | 'fass' | 'heuwagen' | 'kuh' | 'parkt';
/** Was bei `parkt` am Rand steht (Modell aus `/golf/neu/modelle` bzw. `/kart/modelle`). */
export type Parkmodell = 'heuwagen' | 'kisten' | 'karren' | 'faesser';

/**
 * Ein Hindernis mit festem Takt: Es hängt nur an der Rennuhr, nie am Zufall —
 * online sehen so alle Geräte dasselbe, ohne dass jemand etwas funkt.
 */
export interface Hindernisplan {
  art: Hindernisart;
  bei: number;
  /**
   * Bei Fallgittern die Seite (−1 links, 1 rechts), bei Kühen der Halteplatz und bei `parkt` die
   * Mitte des Hindernisses (beide als Anteil der halben Breite), sonst die Spur.
   */
  quer: number;
  /** Nur `parkt`: was dort steht (Vorgabe Heuwagen). */
  modell?: Parkmodell;
  /**
   * Nur `parkt`: Sperre statt Einzelstück — halbe Ausdehnung quer als Anteil der halben Breite.
   * `quer: -0.5, sperre: 0.5` sperrt die linke Hälfte; zwei Sperren mit `quer: ±0.67, sperre: 0.33`
   * lassen nur das mittlere Drittel frei. Robin (07.12.): Wie der Leuchtturm, der weit auf die Strecke
   * ragt, sollen Fässer und Karren die Strecke an einer Stelle wirklich verengen — rumdriften statt
   * vorbeirollen. Das Modell wird dafür nebeneinander wiederholt.
   */
  sperre?: number;
  /** Periode in Sekunden. */
  takt: number;
  /** Verschiebung im Takt in Sekunden. */
  versatz: number;
}

/**
 * Eine Kanone (Wolkeninsel): Wer bei `bei` durch die Mündung fährt, fliegt
 * ohne Steuern auf fester Bahn bis `bis` (Robin, 06.12.2026: „reine Show“).
 * Die Bahn folgt der Mittellinie, darüber ein Bogen mit Scheitel `hoehe`.
 */
export interface Kanonenplan {
  bei: number;
  bis: number;
  hoehe: number;
  /** Flugdauer in Sekunden. */
  dauer: number;
}

/**
 * Welche Bühne die Strecke bekommt: Burghof (Gelände, Wasser), Wolkeninsel
 * (Wolkenmeer, schwebende Inseln) oder Piratenbucht (Insel im Meer bei Sonnenuntergang).
 */
export type Welt = 'burghof' | 'wolke' | 'bucht' | 'berg' | 'hof' | 'markt' | 'gletscher' | 'goettingen';

export interface Streckenplan {
  kennung: string;
  name: string;
  welt?: Welt;
  /** Nachts (Burghof bei Nacht): Abendlicht, Laternen, leuchtende Fenster, Scheinwerfer (Abendlicht.tsx). */
  nacht?: boolean;
  /** Stützpunkte in Fahrtrichtung; der erste ist die Startlinie. */
  punkte: readonly Stuetze[];
  /** Fahrbahnbreite, wo kein Punkt etwas anderes sagt. */
  breite: number;
  runden: number;
  /** Turbofelder: Wer drüberfährt, bekommt einen Schub. */
  turbos: readonly Streckenort[];
  /** Reihen von Item-Würfeln (je eine Reihe quer über die Fahrbahn), als Anteil oder Stelle. */
  wuerfel: readonly (number | { bei: number })[];
  /** Schanzen: wer drüberfährt, hebt ab. `kraft` 1 = kleiner Hüpfer, 1.6 = Gleitrampe. */
  schanzen: readonly (Streckenort & { kraft?: number })[];
  nebenwege?: readonly Nebenwegplan[];
  hindernisse?: readonly Hindernisplan[];
  /** Aufwindfelder im Gleitflug: Wer hindurchgleitet, steigt. */
  aufwinde?: readonly (Streckenort & { radius: number })[];
  /** Höhe der Wasserfläche; wer darin landet, holt die Rettungsmöwe. */
  wasser?: number;
  /** Wasserflächen (Seen, Flüsse) als Vielecke von oben. */
  seen?: readonly (readonly Punkt[])[];
  /**
   * Wo man aufschlägt, wenn unter einem keine Fahrbahn ist (sonst 0, die Wiese).
   * Auf der Wolkeninsel liegt das tief unten im Wolkenmeer: Man sieht sich noch
   * fallen, dann holt einen die Möwe.
   */
  abgrund?: number;
  kanonen?: readonly Kanonenplan[];
}

export interface Abtastung {
  x: number;
  z: number;
  /** Höhe der Fahrbahnmitte. */
  y: number;
  /** Richtung der Strecke (Einheitsvektor in x/z). */
  tx: number;
  tz: number;
  /** Weg vom Start bis hier. */
  s: number;
  /** Halbe Fahrbahnbreite hier. */
  halb: number;
  neigung: number;
  art: Abschnittsart;
}

export interface Ort {
  s: number;
  quer: number;
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
}

export interface Nebenweg {
  plan: Nebenwegplan;
  proben: readonly Abtastung[];
  laenge: number;
  /** Abzweig und Rückkehr auf der Hauptstrecke (Weg). */
  sVon: number;
  sBis: number;
}

export interface Hindernis {
  plan: Hindernisplan;
  s: number;
  x: number;
  z: number;
  y: number;
  tx: number;
  tz: number;
  halb: number;
}

export interface Strecke {
  plan: Streckenplan;
  proben: readonly Abtastung[];
  laenge: number;
  /** Halbe Regelbreite (für Startaufstellung und alte Rechnungen); die echte Breite steht je Abtastung. */
  halb: number;
  /** Weg je Stützpunkt — damit `bei` in Weg umgerechnet werden kann. */
  sPunkte: readonly number[];
  turbos: readonly { s: number; quer: number }[];
  wuerfel: readonly number[];
  schanzen: readonly { s: number; quer: number; kraft: number }[];
  aufwinde: readonly (Ort & { radius: number })[];
  nebenwege: readonly Nebenweg[];
  hindernisse: readonly Hindernis[];
  wasser: number;
  seen: readonly (readonly Punkt[])[];
  abgrund: number;
  /** Kanonen mit Weg der Mündung (`s`) und der Landung (`sBis`). */
  kanonen: readonly { s: number; sBis: number; hoehe: number; dauer: number }[];
}

/** So fein wird abgetastet: ein Punkt etwa alle 0,5 Einheiten. */
const SCHRITT = 0.5;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Werte, die nur manche Punkte tragen, für alle auffüllen (der vorige gilt weiter). */
function auffuellen(punkte: readonly Stuetze[], breite: number, artStart: Abschnittsart) {
  let y = 0;
  let b = breite;
  let n = 0;
  let art: Abschnittsart = artStart;
  return punkte.map((p) => {
    y = p.y ?? y;
    b = p.breite ?? b;
    n = p.neigung ?? 0;
    art = p.art ?? art;
    return { x: p.x, z: p.z, y, b, n, art };
  });
}

/**
 * Tastet eine Linie ab. `geschlossen`: Die Hauptstrecke ist ein Ring, ein
 * Nebenweg hat Anfang und Ende (dort wird der Rand gedoppelt).
 */
function taste(punkte: readonly Stuetze[], breite: number, geschlossen: boolean, artStart: Abschnittsart): { proben: Abtastung[]; laenge: number; sPunkte: number[] } {
  const v = auffuellen(punkte, breite, artStart);
  const n = v.length;
  const nimm = (i: number) => (geschlossen ? v[(i + n) % n]! : v[Math.max(0, Math.min(n - 1, i))]!);
  const roh: { x: number; z: number; y: number; b: number; nei: number; art: Abschnittsart; punkt: number }[] = [];
  const bis = geschlossen ? n : n - 1;
  for (let i = 0; i < bis; i += 1) {
    const p0 = nimm(i - 1);
    const p1 = nimm(i);
    const p2 = nimm(i + 1);
    const p3 = nimm(i + 2);
    const abstand = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const teile = Math.max(4, Math.ceil(abstand / SCHRITT));
    for (let k = 0; k < teile; k += 1) {
      const t = k / teile;
      roh.push({
        x: catmull(p0.x, p1.x, p2.x, p3.x, t),
        z: catmull(p0.z, p1.z, p2.z, p3.z, t),
        // In Gebäuden ist der Boden eben: Zwischen zwei gleich hohen Stützen schwang die Kurve sonst nach einem
        // Sturz davor (Heuluke, 6 tief) bis 0,44 unter den Stallboden. Der Nebenweg kommt dort auf Bodenhöhe herein,
        // und wer unten durch die Remise fuhr, „landete“ beim Wechsel auf die Hauptbahn (Robin, 08.12.2026).
        y: p1.art === 'scheune' && p1.y === p2.y ? p1.y : catmull(p0.y, p1.y, p2.y, p3.y, t),
        // Breite und Neigung weich, aber ohne Überschwingen: linear reicht, die Abtastung ist fein.
        b: p1.b + (p2.b - p1.b) * t,
        nei: p1.n + (p2.n - p1.n) * t,
        art: p1.art,
        punkt: i + t,
      });
    }
  }
  if (!geschlossen) {
    const e = v[n - 1]!;
    roh.push({ x: e.x, z: e.z, y: e.y, b: e.b, nei: e.n, art: e.art, punkt: n - 1 });
  }
  const proben: Abtastung[] = [];
  const sPunkte: number[] = [];
  let s = 0;
  const m = roh.length;
  for (let i = 0; i < m; i += 1) {
    const a = roh[i]!;
    const vor = geschlossen ? roh[(i - 1 + m) % m]! : roh[Math.max(0, i - 1)]!;
    const nach = geschlossen ? roh[(i + 1) % m]! : roh[Math.min(m - 1, i + 1)]!;
    if (i > 0) s += Math.hypot(a.x - roh[i - 1]!.x, a.z - roh[i - 1]!.z);
    const dx = nach.x - vor.x;
    const dz = nach.z - vor.z;
    const l = Math.hypot(dx, dz) || 1;
    if (Number.isInteger(a.punkt)) sPunkte[a.punkt] = s;
    proben.push({ x: a.x, z: a.z, y: a.y, tx: dx / l, tz: dz / l, s, halb: a.b / 2, neigung: a.nei, art: a.art });
  }
  const letzte = roh[m - 1]!;
  const laenge = geschlossen ? s + Math.hypot(roh[0]!.x - letzte.x, roh[0]!.z - letzte.z) : s;
  return { proben, laenge, sPunkte };
}

/** Weg an einer (gebrochenen) Stützpunktstelle. */
function wegBei(sPunkte: readonly number[], laenge: number, bei: number): number {
  const n = sPunkte.length;
  const i = Math.floor(bei);
  const t = bei - i;
  const a = sPunkte[((i % n) + n) % n]!;
  let b = i + 1 >= n ? laenge : sPunkte[i + 1]!;
  if (b < a) b += laenge;
  return (a + (b - a) * t) % laenge;
}

export function baueStrecke(plan: Streckenplan): Strecke {
  const { proben, laenge, sPunkte } = taste(plan.punkte, plan.breite, true, 'feld');
  const halb = plan.breite / 2;
  const sVon = (o: { anteil?: number; bei?: number }): number =>
    o.bei !== undefined ? wegBei(sPunkte, laenge, o.bei) : (((o.anteil ?? 0) % 1) + 1) % 1 * laenge;
  const roh: Strecke = {
    plan,
    proben,
    laenge,
    halb,
    sPunkte,
    turbos: plan.turbos.map((t) => ({ s: sVon(t), quer: t.quer })),
    wuerfel: plan.wuerfel.map((w) => (typeof w === 'number' ? w * laenge : wegBei(sPunkte, laenge, w.bei))),
    schanzen: plan.schanzen.map((t) => ({ s: sVon(t), quer: t.quer, kraft: t.kraft ?? 1 })),
    aufwinde: [],
    nebenwege: [],
    hindernisse: [],
    wasser: plan.wasser ?? 0.05,
    seen: plan.seen ?? [],
    abgrund: plan.abgrund ?? 0,
    kanonen: (plan.kanonen ?? []).map((k) => ({ s: wegBei(sPunkte, laenge, k.bei), sBis: wegBei(sPunkte, laenge, k.bis), hoehe: k.hoehe, dauer: k.dauer })),
  };
  const aufwinde = (plan.aufwinde ?? []).map((a) => ({ ...ortAufWeg(roh, sVon(a), a.quer), radius: a.radius }));
  const nebenwege = (plan.nebenwege ?? []).map((nw) => {
    const t = taste(nw.punkte, nw.breite, false, nw.art);
    return { plan: nw, proben: t.proben, laenge: t.laenge, sVon: wegBei(sPunkte, laenge, nw.von), sBis: wegBei(sPunkte, laenge, nw.bis) };
  });
  const hindernisse = (plan.hindernisse ?? []).map((h) => {
    const s = wegBei(sPunkte, laenge, h.bei);
    const o = ortAufWeg(roh, s, 0);
    return { plan: h, s, x: o.x, z: o.z, y: o.y, tx: o.tx, tz: o.tz, halb: probeBei(roh, s).halb };
  });
  return { ...roh, aufwinde, nebenwege, hindernisse };
}

export interface Lage {
  /** Index der nächsten Abtastung — als Hinweis für den nächsten Aufruf. */
  index: number;
  /** Weg entlang der Strecke, 0 bis `laenge`. */
  s: number;
  /** Abstand zur Mitte; positiv = rechts in Fahrtrichtung. */
  quer: number;
  tx: number;
  tz: number;
  /** Höhe der Fahrbahn genau an dieser Stelle (mit Querneigung). */
  y: number;
  halb: number;
  art: Abschnittsart;
}

/** Suche in einer Abtastreihe; `ring` = geschlossen. Gibt den Index der nächsten Probe. */
function naechste(p: readonly Abtastung[], x: number, z: number, hinweis: number, ring: boolean, y: number | undefined, weit: number): number {
  const n = p.length;
  let best = -1;
  let bestD = Infinity;
  const pruefe = (i: number): void => {
    const q = p[i]!;
    let d = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z);
    // Übereinanderliegende Stellen (Wendel, Brücke über die eigene Strecke) trennt die Höhe.
    if (y !== undefined) d += Math.max(0, Math.abs(q.y - y) - 3) ** 2 * 4;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hinweis >= 0) {
    for (let k = -60; k <= 60; k += 1) {
      const i = hinweis + k;
      if (ring) pruefe((i + n) % n);
      else if (i >= 0 && i < n) pruefe(i);
    }
  }
  if (best < 0 || bestD > weit * weit) {
    for (let i = 0; i < n; i += 1) pruefe(i);
  }
  return best;
}

function lageAusProbe(q: Abtastung, x: number, z: number, laenge: number, ring: boolean, index: number): Lage {
  // Rechts in Fahrtrichtung: Normale (−tz, tx) zeigt in three von oben gesehen nach rechts.
  const quer = (x - q.x) * -q.tz + (z - q.z) * q.tx;
  const laengs = (x - q.x) * q.tx + (z - q.z) * q.tz;
  let s = q.s + laengs;
  if (ring) {
    if (s < 0) s += laenge;
    if (s >= laenge) s -= laenge;
  }
  return { index, s, quer, tx: q.tx, tz: q.tz, y: q.y - q.neigung * quer, halb: q.halb, art: q.art };
}

/**
 * Wo liegt (x, z) auf der Strecke? Mit Hinweis wird nur in der Nähe gesucht
 * (je Bild bewegt sich ein Kart höchstens ein paar Abtastungen weit); ohne
 * Hinweis alles. Ein Kart, das quer über eine Wiese abkürzt, findet so
 * trotzdem zurück: Weicht der nahe Treffer zu weit ab, wird global gesucht.
 * Mit `y` gewinnt bei übereinanderliegenden Stellen die passende Ebene.
 */
export function lageAuf(strecke: Strecke, x: number, z: number, hinweis = -1, y?: number): Lage {
  const i = naechste(strecke.proben, x, z, hinweis, true, y, strecke.halb + 14);
  return lageAusProbe(strecke.proben[i]!, x, z, strecke.laenge, true, i);
}

/** Lage auf einem Nebenweg; `s` ist der Weg auf dem Nebenweg selbst (0 bis seine Länge, außerhalb = vor/hinter den Enden). */
export function lageAufNebenweg(nw: Nebenweg, x: number, z: number, hinweis = -1, y?: number): Lage {
  const i = naechste(nw.proben, x, z, hinweis, false, y, 30);
  return lageAusProbe(nw.proben[i]!, x, z, nw.laenge, false, i);
}

/** Weg auf dem Nebenweg → Weg auf der Hauptstrecke (die Abkürzung zählt anteilig). */
export function nebenwegAufHaupt(strecke: Strecke, nw: Nebenweg, s: number): number {
  let spanne = nw.sBis - nw.sVon;
  if (spanne < 0) spanne += strecke.laenge;
  const t = Math.max(0, Math.min(1, s / nw.laenge));
  return (nw.sVon + spanne * t) % strecke.laenge;
}

function probeBei(strecke: Pick<Strecke, 'proben' | 'laenge'>, sRoh: number): Abtastung {
  const ziel = ((sRoh % strecke.laenge) + strecke.laenge) % strecke.laenge;
  const p = strecke.proben;
  // Binäre Suche über s.
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) {
    const mitte = (lo + hi + 1) >> 1;
    if (p[mitte]!.s <= ziel) lo = mitte;
    else hi = mitte - 1;
  }
  return p[lo]!;
}

/** Ort auf der Strecke als Weltpunkt, über den Weg `s`. */
export function ortAufWeg(strecke: Pick<Strecke, 'proben' | 'laenge'>, sRoh: number, quer = 0): Ort {
  const s = ((sRoh % strecke.laenge) + strecke.laenge) % strecke.laenge;
  const q = probeBei(strecke, s);
  const rest = s - q.s;
  return {
    s,
    quer,
    x: q.x + q.tx * rest - q.tz * quer,
    z: q.z + q.tz * rest + q.tx * quer,
    y: q.y - q.neigung * quer,
    tx: q.tx,
    tz: q.tz,
  };
}

/** Ort auf der Strecke als Weltpunkt, über den Anteil der Runde. */
export function ortVon(strecke: Pick<Strecke, 'proben' | 'laenge'>, anteil: number, quer = 0): Ort {
  return ortAufWeg(strecke, (((anteil % 1) + 1) % 1) * strecke.laenge, quer);
}

/** Die Abtastung an einem Weg (Breite, Art, Höhe). */
export function abtastungBei(strecke: Pick<Strecke, 'proben' | 'laenge'>, s: number): Abtastung {
  return probeBei(strecke, s);
}

/** Ort auf einem Nebenweg (Weg auf dem Nebenweg, nicht umgerechnet). */
export function ortAufNebenweg(nw: Nebenweg, s: number, quer = 0): Ort {
  const p = nw.proben;
  const ziel = Math.max(0, Math.min(nw.laenge, s));
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) {
    const mitte = (lo + hi + 1) >> 1;
    if (p[mitte]!.s <= ziel) lo = mitte;
    else hi = mitte - 1;
  }
  const q = p[lo]!;
  const rest = ziel - q.s;
  return { s: ziel, quer, x: q.x + q.tx * rest - q.tz * quer, z: q.z + q.tz * rest + q.tx * quer, y: q.y, tx: q.tx, tz: q.tz };
}

/** Abstand entlang der Strecke von a nach b, auf eine halbe Runde gefaltet. */
export function wegAbstand(strecke: Strecke, a: number, b: number): number {
  let d = b - a;
  if (d > strecke.laenge / 2) d -= strecke.laenge;
  if (d < -strecke.laenge / 2) d += strecke.laenge;
  return d;
}

/**
 * Der Rand je Abschnitt: Wie weit hinter der Fahrbahnkante steht die Wand
 * (`wand`), und fällt man, wenn man drüber hinaus gerät (`faellt`)?
 * `Infinity` = keine Wand.
 */
export function randVon(art: Abschnittsart): { wand: number; faellt: boolean; gras: boolean } {
  switch (art) {
    case 'gasse':
    case 'stadt':
      return { wand: 1.2, faellt: false, gras: false };
    case 'garten':
      // Hecke mit einem Kiesstreifen davor.
      return { wand: 1.6, faellt: false, gras: false };
    case 'burg':
      return { wand: 1.5, faellt: false, gras: false };
    case 'ruine':
      // Trümmer und Säulenstümpfe: Man prallt ab, aber erst ein Stück neben der Fahrbahn.
      return { wand: 2.5, faellt: false, gras: false };
    case 'regenbogen':
      return { wand: Infinity, faellt: true, gras: false };
    case 'tunnel':
    case 'scheune':
      return { wand: 0.5, faellt: false, gras: false };
    case 'mauer':
    case 'bruecke':
      // Zinnen bzw. Geländer: halten fest, aber dicht an der Kante.
      return { wand: 0.35, faellt: false, gras: false };
    case 'kante':
      return { wand: Infinity, faellt: true, gras: false };
    case 'gleiter':
    case 'luecke':
    case 'kanone':
      // In der Luft gibt es keine Wand; wer zu weit abkommt, landet im Wasser.
      return { wand: Infinity, faellt: true, gras: false };
    default:
      return { wand: 4.5, faellt: false, gras: true };
  }
}

export function belagVon(art: Abschnittsart): Belag {
  switch (art) {
    case 'tunnel':
    case 'mauer':
    case 'ruine':
    case 'burg':
      return 'stein';
    case 'garten':
      return 'kies';
    case 'regenbogen':
      return 'regenbogen';
    case 'bruecke':
      return 'holz';
    case 'weg':
    case 'scheune':
    case 'weide':
      return 'erde';
    case 'strand':
    case 'unterwasser':
      return 'sand';
    case 'eis':
      return 'eis';
    case 'schnee':
      return 'schnee';
    case 'gleiter':
    case 'luecke':
    case 'kanone':
      return 'luft';
    default:
      return 'pflaster';
  }
}

/** Liegt (x, z) in einer Wasserfläche? (Strahltest gegen jedes Vieleck.) */
export function imWasser(strecke: Strecke, x: number, z: number): boolean {
  for (const see of strecke.seen) {
    let drin = false;
    for (let i = 0, j = see.length - 1; i < see.length; j = i, i += 1) {
      const a = see[i]!;
      const b = see[j]!;
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) drin = !drin;
    }
    if (drin) return true;
  }
  return false;
}

/**
 * Wie stark die Fahrt der Blickrichtung folgt (1 = normaler Griff). Auf dem Eis des Weihnachtsmarkts rutscht man:
 * Die Nase dreht wie immer, die Fahrt zieht nur langsam nach — ein Viertel reicht, dass man die Kurve um den
 * Christbaum weit anfahren muss, ohne dass Bots oder Anfänger am Rand kleben bleiben.
 */
export function griffVon(art: Abschnittsart): number {
  return art === 'eis' ? 0.28 : 1;
}

/** Liegt hier überhaupt Fahrbahn (sonst Luft: Gleitflug, Lücke)? */
export function hatFahrbahn(art: Abschnittsart): boolean {
  return art !== 'gleiter' && art !== 'luecke' && art !== 'kanone';
}

/* --------------------------------------------------------------------------
 * Strecken
 * ----------------------------------------------------------------------- */

/**
 * Der kleine Ring der ersten Probe (#616): Start auf der Marktstraße, eine
 * lange Gerade zum Burgtor, die Haarnadel um den Turm, die Schikane durchs
 * Dorf und zurück. Gut 500 Einheiten, rund 25 Sekunden. Bleibt als
 * Prüfstrecke für die Physiktests — flach und ohne Abschnitte.
 */
export const PROBE_RING: Streckenplan = {
  kennung: 'probe-ring',
  name: 'Probe-Ring',
  punkte: [
    { x: 0, z: 0 },
    { x: 45, z: 2 },
    { x: 85, z: -6 },
    { x: 112, z: -30 },
    { x: 116, z: -62 },
    { x: 96, z: -88 },
    { x: 64, z: -92 },
    { x: 44, z: -72 },
    { x: 22, z: -62 },
    { x: 2, z: -78 },
    { x: -22, z: -100 },
    { x: -56, z: -96 },
    { x: -78, z: -70 },
    { x: -76, z: -36 },
    { x: -52, z: -8 },
    { x: -26, z: 0 },
  ],
  breite: 13,
  runden: 3,
  turbos: [
    { anteil: 0.08, quer: 0 },
    { anteil: 0.5, quer: -2.5 },
    { anteil: 0.86, quer: 2.5 },
  ],
  wuerfel: [0.2, 0.62],
  schanzen: [{ anteil: 0.34, quer: 0 }],
};

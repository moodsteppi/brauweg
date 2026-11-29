/**
 * Die Bots von Golf — sie leben in der Simulation, nicht auf dem Server.
 *
 * Jedes Gerät rechnet die Bot-Schläge selbst und kommt dabei zwangsläufig auf
 * dasselbe Ergebnis: Eingang sind nur der Partiezustand, die Karte und ein
 * Zufallszustand, der im Partiezustand mitreist. Über die Leitung geht von
 * einem Bot deshalb kein einziges Byte. Das ist derselbe Weg wie bei Feldherr
 * und der Grund, warum `botAction` des Moduls nie aufgerufen wird.
 *
 * Ein Bot entscheidet in drei Stufen:
 *
 *   1. **Wohin?** Ist das Loch in Sichtlinie und nah, direkt darauf. Sonst
 *      über ein Entfernungsfeld (BFS auf einem 0,5-E-Raster, Portale als
 *      Kanten): die Kette Richtung Loch ablaufen und den LETZTEN Punkt nehmen,
 *      der noch frei in Sicht liegt. Das ergibt von selbst „um die Ecke
 *      spielen", ohne dass irgendwo eine Ecke im Code steht.
 *   2. **Wie fest?** Auf einer Bahn ohne Sand und Eis aus einer Tabelle, die
 *      einmal beim ersten Bedarf durch Probesimulation auf freiem Rasen
 *      entsteht. Sie ist eine reine Funktion der Physikkonstanten und darf
 *      deshalb im Modul liegen. Wo Sand oder Eis liegen, wird die Bahn des
 *      Schlags stattdessen einzeln durchgerechnet (`kraftFuerStrecke`) — eine
 *      Rasentabelle liegt dort um ein Vielfaches daneben. Liegt am Weg eine
 *      Zone, die den Ball schiebt, zieht, wirft oder schlägt (Beschleuniger,
 *      Strudel, Sprungfeld, Drehkreuz), probt der Bot seit dem 22.09.2026
 *      ein paar Schläge mit der echten Physik und nimmt den besten
 *      (`besterProbeschlag`, Begründung bei `PROBE_ARTEN`).
 *   3. **Wie schlecht?** Richtungs- und Kraftstreuung je Stufe.
 *
 * Das Entfernungsfeld je Karte wird zwischengespeichert. Auch das ist kein
 * Spielzustand: Es hängt allein an der Karte.
 */

import { kisteDa } from './faehigkeit';
import { type Stufe, bodenhoehe, gefaelle, hatHoehe, stufenVon } from './hoehe';
import {
  type Hoehenteil,
  type Karte,
  type Segment,
  type Zone,
  type ZoneEis,
  type ZonePortal,
  type ZoneSand,
  abstandQuadrat,
  istInZone,
  istRechteck,
  segment,
  segmenteVon,
  streckenAbstandQuadrat,
  zonengruppen,
} from './karte';
import {
  BALL_R,
  type Ball,
  type Botstufe,
  DT,
  EIS_FAKTOR,
  type Ereignis,
  HAFTGRENZE,
  KLASSISCHE_WERTE,
  KRAFT_MIN,
  type Partiezustand,
  type Physikwerte,
  REIBUNG_RASEN,
  ROLL,
  SAND_FAKTOR,
  STUFE_ANTEIL,
  UNTERSCHRITTE,
  V_MAX,
  V_STOP,
  WIND_ANTEIL,
  physikwerte,
  schritt,
  schwerkraftVon,
  turboWerte,
} from './physik';
import { EINSATZ, TURBO_FAKTOR, feldWeg, felderVon } from './powerup';
import { darfStoerAufnehmen, fuehrt, istStoerart } from './stoerschlag';
import { betrag, bruch, dreheHundertstel, ganzzahl, normiere } from './zufall';

/** Kantenlänge einer Rasterzelle der Wegfindung. */
export const RASTER = 0.5;

/**
 * Streuung je Stufe.
 *
 * Der Winkel steht in HUNDERTSTELGRAD, weil die feinste Stufe 0,8 Grad streut
 * und ganze Grad das entweder auf 0 oder auf 1 runden würden — siehe
 * `dreheHundertstel` in `zufall.ts`.
 */
const STREUUNG: Record<Botstufe, { winkel: number; kraft: number }> = {
  anfaenger: { winkel: 1200, kraft: 0.2 },
  standard: { winkel: 600, kraft: 0.1 },
  experte: { winkel: 250, kraft: 0.04 },
  genie: { winkel: 80, kraft: 0.015 },
};

/**
 * Wie weit der Bot höchstens zielt, in Rasterzellen.
 *
 * Weiter als der Ball rollen kann, braucht niemand zu schauen — und die
 * Sichtlinienprüfung ist der teuerste Teil einer Entscheidung.
 */
const MAX_KETTE = 50;
/**
 * Dasselbe mit Turbo in der Hand (Fun-Modus): Der Ball rollt dann gut
 * anderthalbmal so weit, also darf der Bot auch so weit schauen — das ist der
 * ganze Unterschied zwischen „Turbo auf langen Bahnen" und einem Turbo, der
 * nur die Kraft kleiner macht.
 */
const MAX_KETTE_TURBO = 80;

/**
 * Was ein Portal im Entfernungsfeld kostet, in Rasterschritten (4 E).
 *
 * Ein Portal ist für den Bot immer ein Schlagende — dahinter liegt der Ball
 * woanders, der nächste Wegpunkt wäre durch die Wand gezielt. Ein einzelner
 * Rasterschritt (0,5 E) wäre dafür viel zu billig: Ein Portalpaar ließe sich
 * dann als Abkürzung um sich selbst herum nutzen (siehe `wegfeld`). Mehr als
 * ein paar Einheiten Umweg spart so kein Portal, das keinen Umweg spart —
 * und das ist genau die Grenze, ab der ein Bot es besser links liegen lässt.
 */
const PORTAL_SCHRITTE = 8;

/**
 * Mit welchem Tempo ein Ball in ein Portal rollen soll, in E/s.
 *
 * Er kommt mit genau diesem Tempo am Ausgang wieder heraus. Ein Ball, der
 * am Portal AUSROLLT, liegt nach dem Sprung still im anderen Portal — und
 * auf Sand (k23) kommt selbst ein mäßig schneller Ball keinen Radius weit.
 * 5 E/s tragen ihn auf Sand rund einen Ballradius mehr als den Portalradius
 * hinaus, auf Rasen etwa vier Einheiten.
 */
const PORTAL_TEMPO = 5;

/**
 * Was ein Rasterschritt im Kreis eines Drehkreuzes kostet (statt 1).
 *
 * Seit dem 22.09.2026. Vorher war der Kreis Boden wie jeder andere, und der
 * Weg lief mitten durch die Nabe — auf k39 bei zwei Kreuzen, die eine 8 E
 * breite Gasse bis auf je 2 E Rand ausfüllen. Gesperrt wird er nicht: Es gibt
 * Bahnen, auf denen er der einzige Weg ist, und dann soll das Feld ihn
 * finden. Teurer reicht, damit der Weg am Rand vorbeiführt, wo es den gibt.
 */
const DREH_SCHRITTE = 3;

/* --------------------------------------------------------------------------
 * Kraft aus Distanz
 * ----------------------------------------------------------------------- */

const TABELLE_STUFEN = 200;
let weiteTabelle: number[] | null = null;
/**
 * Dieselbe Tabelle für einen Schlag mit Turbo (Fun-Modus): 1,6-fache
 * Höchstkraft, halber Zeitschritt wie der Turbo-Ball in der Physik
 * (`turboWerte`). Ohne sie ginge jeder Turbo-Schlag auf Rasen den Weg über
 * die Halbierungssuche. Teuer bleibt ein Turbo-Schlag trotzdem, dort, wo
 * geprobt wird: Die Probe rechnet den Turbo-Ball mit doppelt so vielen
 * Unterschritten und länger rollend (golf-powerupprobe.ts: p99 8,7 statt
 * 4,7 ms beim Experten, nur in dem einen Schlag mit Turbo).
 */
let turboTabelle: number[] | null = null;

/**
 * Rollweite eines Schlags der Kraft `k` auf freiem Rasen.
 *
 * Rechnet exakt dieselben Zeilen wie `bewege` in `physik.ts` — die Abweichung
 * zwischen Plan und Wirklichkeit soll aus der Bahn kommen, nicht aus zwei
 * verschiedenen Reibungsformeln.
 */
function rollweite(k: number, vmax: number = V_MAX, dt: number = DT): number {
  let v = k * vmax;
  let s = 0;
  const schritte = dt === DT ? 5000 : Math.ceil((5000 * DT) / dt);
  for (let i = 0; i < schritte; i += 1) {
    let neu = v * (1 - REIBUNG_RASEN * dt) - ROLL * dt;
    if (neu < 0) neu = 0;
    v = neu;
    s += v * dt;
    if (v < V_STOP) break;
  }
  return s;
}

function tabelle(turbo = false): number[] {
  if (!turbo && weiteTabelle !== null) return weiteTabelle;
  if (turbo && turboTabelle !== null) return turboTabelle;
  const t: number[] = new Array<number>(TABELLE_STUFEN + 1);
  for (let i = 0; i <= TABELLE_STUFEN; i += 1) {
    t[i] = turbo ? rollweite(i / TABELLE_STUFEN, V_MAX * TURBO_FAKTOR, DT / 2) : rollweite(i / TABELLE_STUFEN);
  }
  if (turbo) turboTabelle = t;
  else weiteTabelle = t;
  return t;
}

/**
 * Welche Kraft braucht es, um `d` Einheiten weit zu rollen?
 *
 * Zwischen zwei Tabellenstufen wird linear gemittelt; die Tabelle steigt
 * streng, die Suche ist also eindeutig.
 */
export function kraftFuerDistanz(d: number, turbo = false): number {
  const t = tabelle(turbo);
  if (d <= t[0]) return KRAFT_MIN;
  if (d >= t[TABELLE_STUFEN]) return 1;
  let lo = 0;
  let hi = TABELLE_STUFEN;
  while (hi - lo > 1) {
    const mitte = (lo + hi) >> 1;
    if (t[mitte] < d) lo = mitte;
    else hi = mitte;
  }
  const spanne = t[hi] - t[lo];
  const anteil = spanne > 0 ? (d - t[lo]) / spanne : 0;
  const k = (lo + anteil) / TABELLE_STUFEN;
  if (k < KRAFT_MIN) return KRAFT_MIN;
  if (k > 1) return 1;
  return k;
}

/** Die größte Strecke, die ein Ball auf Rasen überhaupt zurücklegt. */
export function maximaleRollweite(): number {
  return tabelle()[TABELLE_STUFEN];
}

/* --------------------------------------------------------------------------
 * Kraft über Sand und Eis
 * ----------------------------------------------------------------------- */

/**
 * Deckel der Bahnrechnung in Unterschritten (60 s Rollzeit).
 *
 * Auf Eis reibt es nur mit dem 0,12-fachen, ein schwacher Schlag rollt dort
 * eine halbe Minute. Ohne Deckel liefe die Schleife bei `KRAFT_MIN` sehr
 * lange, ohne dass die Antwort sich noch änderte.
 */
const BAHN_SCHRITTE = 6000;
/** Halbierungsschritte der Kraftsuche: 0,95 / 2^12 ≈ 0,0002 Kraft. */
const BAHN_SUCHE = 12;

/**
 * Wie weit rollt ein Schlag der Kraft `k` von (x,y) in Richtung (rx,ry)?
 *
 * Rechnet dieselben Zeilen wie `bewege` in `physik.ts`, liest die Reibung
 * aber an JEDER Stelle der Bahn neu — das ist der ganze Unterschied zu
 * `rollweite`. Bei `ziel` bricht sie ab: Weiter zu rechnen ändert an der
 * Antwort „reicht der Schlag?" nichts mehr, kostet auf Eis aber Tausende
 * Schritte. Liefert die Weite und das Tempo, mit dem der Ball `ziel`
 * überquert hat (0, wenn er vorher liegen blieb).
 *
 * Wände, Bälle und Bumper bleiben außen vor. Der Bot zielt nur auf Punkte,
 * die frei in Sicht liegen; was dahinter passiert, wäre geraten.
 */
function bahnweite(
  untergrund: readonly (ZoneSand | ZoneEis)[],
  x: number,
  y: number,
  rx: number,
  ry: number,
  k: number,
  ziel: number,
  p: Readonly<Physikwerte> = KLASSISCHE_WERTE,
  vmax: number = V_MAX,
): { weite: number; tempo: number } {
  let v = k * vmax;
  let s = 0;
  const schritte = bahnSchritte(p);
  for (let i = 0; i < schritte; i += 1) {
    // Reibung an der Stelle, an der der Ball JETZT liegt — wie in `bewege`
    // vor dem Schritt. Mehrere Untergründe übereinander: der letzte gewinnt.
    let reib = p.reibung;
    const px = x + rx * s;
    const py = y + ry * s;
    for (let u = 0; u < untergrund.length; u += 1) {
      if (istInZone(untergrund[u], px, py)) {
        reib = (untergrund[u].art === 'sand' ? SAND_FAKTOR : EIS_FAKTOR) * p.reibung;
      }
    }
    let neu = v * (1 - REIBUNG_RASEN * reib * p.dt) - ROLL * reib * p.dt;
    if (neu < 0) neu = 0;
    v = neu;
    s += v * p.dt;
    if (s > ziel) return { weite: s, tempo: v };
    if (v < V_STOP) break;
  }
  return { weite: s, tempo: 0 };
}

/**
 * Deckel der Bahnrechnung für diese Physikwerte: dieselben 60 s Rollzeit,
 * in der Zeitlupe und beim Miniball also doppelt so viele Unterschritte.
 */
function bahnSchritte(p: Readonly<Physikwerte>): number {
  return p.dt === DT ? BAHN_SCHRITTE : Math.ceil((BAHN_SCHRITTE * DT) / p.dt);
}

/**
 * Welche Kraft braucht es, um von (x,y) aus `d` Einheiten weit zu rollen —
 * über den Untergrund, der auf dieser Linie tatsächlich liegt?
 *
 * Das ist die Antwort auf den Befund vom 07.09.2026: Bots spielten auf Sand
 * mit der Kraft, die auf Rasen gereicht hätte, und blieben auf halbem Weg
 * liegen. Der Unterschied ist kein Feinschliff — ein Schlag, der auf Rasen 6 E
 * weit rollt, kommt auf Sand 1,4 E weit und auf Eis 50 E.
 *
 * Gesucht wird durch Halbierung statt über eine Tabelle: Die Weite hängt hier
 * nicht nur an der Kraft, sondern auch daran, WO der Schlag anfängt und
 * wohin er geht — eine Tabelle je Linie wäre teurer als die Suche. Monoton
 * ist sie trotzdem (mehr Kraft heißt an jeder Stelle der Linie mehr Tempo),
 * die Halbierung also eindeutig.
 *
 * `tempo` > 0 verlangt, dass der Ball bei `d` noch mindestens so schnell
 * rollt, statt dort auszurollen — so schlägt der Bot in ein Portal, damit der
 * Ball am Ausgang wieder herauskommt (`PORTAL_TEMPO`).
 *
 * `p` sind die Physikwerte des Lochs (seit dem 22.09.2026, Fun-Modus): Regen
 * und Schwerelos ändern die Reibung, die Zeitlupe den Zeitschritt, der Wind
 * schiebt. Ohne sie spielte der Bot im Fun-Modus mit der Kraft des Rasens —
 * blind, wie bis zum 07.09.2026 auf Sand. Im klassischen Modus ist `p`
 * `KLASSISCHE_WERTE`, und die Rechnung ist Zeile für Zeile die alte.
 */
export function kraftFuerStrecke(
  karte: Karte,
  x: number,
  y: number,
  rx: number,
  ry: number,
  d: number,
  tempo = 0,
  p: Readonly<Physikwerte> = KLASSISCHE_WERTE,
  vmax: number = V_MAX,
): number {
  const untergrund = zonengruppen(karte).untergrund;
  if (p.windStaerke > 0) return kraftImWind(untergrund, p, x, y, rx, ry, rx, ry, d, tempo, vmax);
  // Bahn ganz ohne Sand und Eis: die Tabelle ist hier dasselbe Ergebnis,
  // nur ohne die Simulation. Zwei Drittel der Bahnen gehen diesen Weg —
  // aber nur im klassischen Modus, die Tabelle kennt nur Rasen (und nur
  // die gewöhnliche Höchstkraft, nicht den Turbo).
  if (untergrund.length === 0 && tempo === 0 && p === KLASSISCHE_WERTE && vmax === V_MAX) return kraftFuerDistanz(d);
  // Dasselbe mit Turbo auf klassischem Rasen: die Turbo-Tabelle.
  if (untergrund.length === 0 && tempo === 0 && p === turboWerte(KLASSISCHE_WERTE) && vmax === V_MAX * TURBO_FAKTOR) {
    return kraftFuerDistanz(d, true);
  }

  const reicht = (k: number): boolean => {
    const bahn = bahnweite(untergrund, x, y, rx, ry, k, d, p, vmax);
    return bahn.weite >= d && bahn.tempo >= tempo;
  };
  return sucheKraft(reicht);
}

/** Die Halbierung von `kraftFuerStrecke`, für beide Rechnungen dieselbe. */
function sucheKraft(reicht: (k: number) => boolean): number {
  if (reicht(KRAFT_MIN)) return KRAFT_MIN;
  // Reicht auch volle Kraft nicht (tiefer Sand), ist volle Kraft die Antwort:
  // Der Ball kommt so weit er kann und liegt danach näher am Ziel.
  if (!reicht(1)) return 1;

  let lo = KRAFT_MIN;
  let hi = 1;
  for (let i = 0; i < BAHN_SUCHE; i += 1) {
    const m = (lo + hi) / 2;
    if (reicht(m)) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

/* --------------------------------------------------------------------------
 * Wind
 * ----------------------------------------------------------------------- */

/**
 * Ein Schlag in Richtung (ax,ay) über freie Fläche, MIT Wind — gemessen
 * entlang der Linie (rx,ry) zum Ziel.
 *
 * Wie `bahnweite`, nur in der Ebene: Der Wind schiebt den Ball auch quer zur
 * Linie, und genau diese Ablage (`quer`, in Richtung (-ry, rx) positiv) muss
 * der Bot vorhalten. Dieselben Zeilen wie `bewege` in physik.ts, samt Deckel
 * der Windstärke; Wände, Zonen und Bälle bleiben außen vor wie dort.
 * `weite` ist der Weg ENTLANG der Linie, bis er `ziel` überschreitet oder
 * der Ball liegt.
 */
function ebenenbahn(
  untergrund: readonly (ZoneSand | ZoneEis)[],
  p: Readonly<Physikwerte>,
  x: number,
  y: number,
  ax: number,
  ay: number,
  k: number,
  rx: number,
  ry: number,
  ziel: number,
  vmax: number = V_MAX,
  hoehen?: readonly Hoehenteil[],
  g = 0,
): { weite: number; tempo: number; quer: number } {
  let vx = ax * k * vmax;
  let vy = ay * k * vmax;
  let px = x;
  let py = y;
  let s = 0;
  const schritte = bahnSchritte(p);
  for (let i = 0; i < schritte; i += 1) {
    let reib = p.reibung;
    for (let u = 0; u < untergrund.length; u += 1) {
      if (istInZone(untergrund[u], px, py)) {
        reib = (untergrund[u].art === 'sand' ? SAND_FAKTOR : EIS_FAKTOR) * p.reibung;
      }
    }
    const v = betrag(vx, vy);
    let wx = 0;
    let wy = 0;
    /*
     * Golf neu: An einer Bahn mit Höhe zieht der Hang mit — dieselbe Zeile
     * wie in `unterschrittHoch` (physik.ts). Der Plan bleibt am Boden: Stufen
     * und Flüge kennt er nicht, die zeigt erst der Probeschlag. Ohne
     * `hoehen` (jede alte Bahn) steht hier nichts.
     */
    let hx = 0;
    let hy = 0;
    if (hoehen !== undefined && v > 0) {
      gefaelle(hoehen, px, py, GEFAELLE);
      const f = g / (1 + GEFAELLE[0] * GEFAELLE[0] + GEFAELLE[1] * GEFAELLE[1]);
      hx = -GEFAELLE[0] * f;
      hy = -GEFAELLE[1] * f;
      // Die Haftung unter der Haftgrenze wie in `bewege` (physik.ts): Einen
      // langsamen Ball zieht ein sanfter Hang nicht bergab. Ohne diese Zeile
      // rollte der Plan dort ewig weiter, die Physik nicht.
      if (hx * hx + hy * hy <= HAFTGRENZE * HAFTGRENZE && hx * vx + hy * vy > 0) {
        let haftTempo = (betrag(hx, hy) - ROLL * reib) / (REIBUNG_RASEN * reib);
        if (haftTempo < 0) haftTempo = 0;
        haftTempo += V_STOP;
        if (vx * vx + vy * vy <= haftTempo * haftTempo) {
          hx = 0;
          hy = 0;
        }
      }
    }
    if (v > 0) {
      let staerke = p.windStaerke;
      const deckel = WIND_ANTEIL * ROLL * reib;
      if (staerke > deckel) staerke = deckel;
      wx = p.windRx * staerke;
      wy = p.windRy * staerke;
      let neu = v * (1 - REIBUNG_RASEN * reib * p.dt) - ROLL * reib * p.dt;
      if (neu < 0) neu = 0;
      const f = neu / v;
      vx *= f;
      vy *= f;
    }
    vx += wx * p.dt;
    vy += wy * p.dt;
    if (hoehen !== undefined) {
      vx += hx * p.dt;
      vy += hy * p.dt;
    }
    px += vx * p.dt;
    py += vy * p.dt;
    s = (px - x) * rx + (py - y) * ry;
    const tempo = betrag(vx, vy);
    if (s > ziel) return { weite: s, tempo, quer: (px - x) * -ry + (py - y) * rx };
    if (tempo < V_STOP) break;
  }
  return { weite: s, tempo: 0, quer: (px - x) * -ry + (py - y) * rx };
}

/** Die Kraft für einen Schlag in Richtung (ax,ay), der ENTLANG (rx,ry) `d` weit kommt. */
function kraftImWind(
  untergrund: readonly (ZoneSand | ZoneEis)[],
  p: Readonly<Physikwerte>,
  x: number,
  y: number,
  ax: number,
  ay: number,
  rx: number,
  ry: number,
  d: number,
  tempo: number,
  vmax: number = V_MAX,
  hoehen?: readonly Hoehenteil[],
  g = 0,
): number {
  return sucheKraft((k) => {
    const bahn = ebenenbahn(untergrund, p, x, y, ax, ay, k, rx, ry, d, vmax, hoehen, g);
    return bahn.weite >= d && bahn.tempo >= tempo;
  });
}

/**
 * Wie oft der Bot seinen Zielpunkt gegen den Wind versetzt. Die Ablage
 * hängt fast linear am Versatz — nach zwei Runden liegt sie auf freier
 * Fläche unter einem Zehntel Ballradius.
 */
const WIND_RUNDEN = 2;

/**
 * Richtung und Kraft, mit denen ein Schlag im Wind bei (x,y) + d·(rx,ry)
 * ankommt: Der Bot hält quer vor, um genau die Ablage, die der Wind auf
 * dieser Strecke anrichtet, und rechnet die Kraft für die neue Richtung neu
 * (Rückenwind trägt, Gegenwind bremst).
 */
export function zielImWind(
  karte: Karte,
  p: Readonly<Physikwerte>,
  x: number,
  y: number,
  rx: number,
  ry: number,
  d: number,
  tempo = 0,
  vmax: number = V_MAX,
  g = 0,
): Botschlag {
  const untergrund = zonengruppen(karte).untergrund;
  // Golf neu: `g` > 0 heißt, der Hang zählt mit (Bahn mit Höhe) — quer vorhalten wie gegen den Wind.
  const hoehen = g > 0 && hatHoehe(karte) ? karte.hoehen : undefined;
  if (hoehen !== undefined) return zielAmHang(untergrund, p, x, y, rx, ry, d, tempo, vmax, hoehen, g);
  let ax = rx;
  let ay = ry;
  let k = kraftImWind(untergrund, p, x, y, ax, ay, rx, ry, d, tempo, vmax, hoehen, g);
  let vorhalt = 0;
  for (let runde = 0; runde < WIND_RUNDEN; runde += 1) {
    const bahn = ebenenbahn(untergrund, p, x, y, ax, ay, k, rx, ry, d, vmax, hoehen, g);
    if (bahn.quer < 0.03 && bahn.quer > -0.03) break;
    vorhalt -= bahn.quer;
    const r = normiere(rx * d - ry * vorhalt, ry * d + rx * vorhalt);
    ax = r.x;
    ay = r.y;
    k = kraftImWind(untergrund, p, x, y, ax, ay, rx, ry, d, tempo, vmax, hoehen, g);
  }
  return { rx: ax, ry: ay, kraft: k };
}

/* --------------------------------------------------------------------------
 * Höhe (Golf neu, seit dem 28.11.2026)
 * ----------------------------------------------------------------------- */

/** So oft versetzt der Bot am Hang seinen Zielpunkt. */
const HANG_RUNDEN = 3;
/** Weiter als um diesen Anteil der Strecke hält er nie vor (rund 20 Grad). */
const HANG_VORHALT = 0.35;

/**
 * Richtung und Kraft für einen Schlag über einen Hang — das Gegenstück zu
 * `zielImWind` an einer Bahn mit Höhe.
 *
 * Derselbe Gedanke (quer vorhalten um die Ablage), aber vorsichtiger: Der
 * Wind schiebt überall gleich, ein Hügel nicht. Wer gegen seine Flanke
 * vorhält, zielt näher an die Kuppe, und dahinter schiebt der Hang in die
 * andere Richtung — die Ablage hängt also nicht mehr gerade am Versatz, und
 * zwei blinde Runden können weiter daneben landen als der gerade Schlag.
 * Deshalb zählt hier die BESTE Runde, der gerade Schlag eingeschlossen, und
 * der Vorhalt ist gedeckelt. Den Rest zeigt der Probeschlag.
 */
function zielAmHang(
  untergrund: readonly (ZoneSand | ZoneEis)[],
  p: Readonly<Physikwerte>,
  x: number,
  y: number,
  rx: number,
  ry: number,
  d: number,
  tempo: number,
  vmax: number,
  hoehen: readonly Hoehenteil[],
  g: number,
): Botschlag {
  let ax = rx;
  let ay = ry;
  let k = kraftImWind(untergrund, p, x, y, ax, ay, rx, ry, d, tempo, vmax, hoehen, g);
  let bahn = ebenenbahn(untergrund, p, x, y, ax, ay, k, rx, ry, d, vmax, hoehen, g);
  let beste: Botschlag = { rx: ax, ry: ay, kraft: k };
  let besteAblage = bahn.quer < 0 ? -bahn.quer : bahn.quer;
  let vorhalt = 0;
  const deckel = d * HANG_VORHALT;
  for (let runde = 0; runde < HANG_RUNDEN; runde += 1) {
    if (bahn.quer < 0.03 && bahn.quer > -0.03) break;
    vorhalt -= bahn.quer;
    if (vorhalt > deckel) vorhalt = deckel;
    else if (vorhalt < -deckel) vorhalt = -deckel;
    const r = normiere(rx * d - ry * vorhalt, ry * d + rx * vorhalt);
    ax = r.x;
    ay = r.y;
    k = kraftImWind(untergrund, p, x, y, ax, ay, rx, ry, d, tempo, vmax, hoehen, g);
    bahn = ebenenbahn(untergrund, p, x, y, ax, ay, k, rx, ry, d, vmax, hoehen, g);
    const ablage = bahn.quer < 0 ? -bahn.quer : bahn.quer;
    // Nur, wenn der Schlag die Strecke auch schafft — sonst ist die Ablage die eines Balls, der zurückrollt.
    if (bahn.weite >= d && ablage < besteAblage) {
      besteAblage = ablage;
      beste = { rx: ax, ry: ay, kraft: k };
    }
  }
  return beste;
}

/** Zwischenablage für `gefaelle` — kein Zustand, wird in jedem Gebrauch neu beschrieben. */
const GEFAELLE: [number, number] = [0, 0];

/** So weit vor und hinter einer Kante misst der Bot die Bodenhöhe, in E. */
const STUFE_TAST = 0.02;

/**
 * Versperrt eine Stufe den Weg von (ax,ay) nach (bx,by)?
 *
 * Eine Stufe ist von unten eine Bande, sobald sie höher ist als ein Viertel
 * des Balldurchmessers (`STUFE_ANTEIL` in physik.ts) — von oben ist sie
 * keine, dort fällt der Ball hinunter. Zwei Fälle: Die Linie KREUZT die
 * Kante bergauf, oder der Ball streift sie von der tiefen Seite (seine Bahn
 * ist eine Kapsel, wie bei den Wänden in `sichtFrei`). Gestreift wird mit
 * neun Zehnteln des Radius: Ein Ball, der am Fuß einer Stufe liegt, liegt
 * genau einen Radius davor und sähe sonst gar nichts mehr.
 */
function stufeImWeg(karte: Karte, ax: number, ay: number, bx: number, by: number, ballR: number): boolean {
  const stufen = stufenVon(karte);
  if (stufen.length === 0) return false;
  const hoehen = karte.hoehen;
  const strahl = segment(ax, ay, bx, by);
  if (strahl.laengeQ < 1e-12) return false;
  const lang = Math.sqrt(strahl.laengeQ);
  const ux = strahl.dx / lang;
  const uy = strahl.dy / lang;
  const schwelle = ballR * STUFE_ANTEIL;
  const rand = ballR * 0.9;
  for (let i = 0; i < stufen.length; i += 1) {
    const seg = stufen[i].seg;
    if (
      seg.minX - ballR > strahl.maxX ||
      seg.maxX + ballR < strahl.minX ||
      seg.minY - ballR > strahl.maxY ||
      seg.maxY + ballR < strahl.minY
    ) {
      continue;
    }
    const d1 = strahl.dx * (seg.ay - ay) - strahl.dy * (seg.ax - ax);
    const d2 = strahl.dx * (seg.by - ay) - strahl.dy * (seg.bx - ax);
    const d3 = seg.dx * (ay - seg.ay) - seg.dy * (ax - seg.ax);
    const d4 = seg.dx * (by - seg.ay) - seg.dy * (bx - seg.ax);
    if (d1 * d2 < 0 && d3 * d4 < 0) {
      // Die Linie kreuzt die Kante: bergauf zu hoch?
      const t = d3 / (d3 - d4);
      const cx = ax + strahl.dx * t;
      const cy = ay + strahl.dy * t;
      const vor = bodenhoehe(hoehen, cx - ux * STUFE_TAST, cy - uy * STUFE_TAST);
      const nach = bodenhoehe(hoehen, cx + ux * STUFE_TAST, cy + uy * STUFE_TAST);
      if (nach - vor > schwelle) return true;
      continue;
    }
    /*
     * Sie kreuzt nicht — dann liegt die engste Stelle an einem der vier
     * Enden. Geprüft wird JEDES Ende, das nah genug ist, nicht nur das
     * nächste: Läuft die Linie an der Flanke einer Rampe entlang, sind alle
     * gleich nah, die Flanke ist aber am einen Ende flach und am anderen
     * eine Wand. Zwischen den Enden läuft ihre Höhe gerade.
     */
    for (let k = 0; k < 4; k += 1) {
      // 0, 1: Enden der Kante gegen die Linie. 2, 3: Enden der Linie gegen die Kante.
      const aufLinie = k < 2;
      const px = k === 0 ? seg.ax : k === 1 ? seg.bx : k === 2 ? ax : bx;
      const py = k === 0 ? seg.ay : k === 1 ? seg.by : k === 2 ? ay : by;
      const ziel = aufLinie ? strahl : seg;
      let t = ((px - ziel.ax) * ziel.dx + (py - ziel.ay) * ziel.dy) / ziel.laengeQ;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const fx = ziel.ax + ziel.dx * t;
      const fy = ziel.ay + ziel.dy * t;
      const q = (px - fx) * (px - fx) + (py - fy) * (py - fy);
      if (q >= rand * rand || q < 1e-12) continue;
      // (qx,qy) auf der Linie des Balls, (ex,ey) auf der Kante.
      const qx = aufLinie ? fx : px;
      const qy = aufLinie ? fy : py;
      const ex = aufLinie ? px : fx;
      const ey = aufLinie ? py : fy;
      const d = Math.sqrt(q);
      const hier = bodenhoehe(hoehen, qx, qy);
      const drueben = bodenhoehe(hoehen, ex + ((ex - qx) / d) * STUFE_TAST, ey + ((ey - qy) / d) * STUFE_TAST);
      if (drueben - hier > schwelle) return true;
    }
  }
  return false;
}

/**
 * Welchen Kettenpunkt der Bot an einer Bahn mit Höhe anspielt — `lo` ist der
 * letzte, der frei in Sicht liegt (oder -1).
 *
 * Zwei Fälle, in denen der kein gutes Ziel ist (gemessen am 28.11.2026 an
 * einer Bahn mit dem Loch auf einem Plateau und der Rampe seitlich davor):
 *
 *   1. **Er liegt an einem Steilhang.** Ein Schlag, der dort ausrollen soll,
 *      rollt wieder hinunter — der Bot spielte die Rampe an, statt hinauf.
 *      Dann zählt der letzte Punkt DAVOR, an dem ein Ball liegen bleibt
 *      (unter der Haftgrenze): Von dort sieht er die Rampe hinauf bis aufs
 *      Plateau.
 *   2. **Er liegt keinen Schritt weit weg.** Das passiert am Fuß einer Stufe
 *      wie an einer Wasserkante: Der Ball liegt einen Radius davor, und fast
 *      jede Linie streift sie. Der Bot tippte den Ball dann in Zehntel-
 *      Schritten um die Ecke, vier Schläge lang. Also den Weg entlang, auch
 *      ungesehen, bis zum ersten Punkt, der eine Einheit weg ist und an dem
 *      ein Ball liegen bleibt — dieselbe Notlösung wie ohne jede Sicht.
 *
 * Das Ende der Kette (Loch oder Portal) bleibt, was es ist.
 */
function zielImGelaende(
  hoehen: readonly Hoehenteil[],
  feld: Wegfeld,
  kette: readonly number[],
  lo: number,
  x: number,
  y: number,
  g: number,
): number {
  const haftet = (i: number): boolean => {
    gefaelle(hoehen, zelleX(feld, kette[i]), zelleY(feld, kette[i]), GEFAELLE);
    const q = GEFAELLE[0] * GEFAELLE[0] + GEFAELLE[1] * GEFAELLE[1];
    // Hangabtrieb g · s / (1 + s²) gegen die Haftgrenze, ohne Wurzel: quadriert.
    return g * g * q <= HAFTGRENZE * HAFTGRENZE * (1 + q) * (1 + q);
  };
  const weit = (i: number): boolean => betrag(zelleX(feld, kette[i]) - x, zelleY(feld, kette[i]) - y) >= 1;
  const ende = kette.length - 1;
  let wahl = lo;
  if (wahl >= 0 && wahl < ende && !haftet(wahl)) {
    let flach = wahl - 1;
    while (flach >= 0 && !haftet(flach)) flach -= 1;
    if (flach >= 0 && weit(flach)) wahl = flach;
  }
  if (wahl >= 0 && wahl < ende && !weit(wahl)) {
    let i = wahl;
    while (i < ende && (!weit(i) || !haftet(i))) i += 1;
    wahl = i;
  }
  return wahl;
}

/** Keine Stufen — an jeder Bahn ohne Höhe. */
const KEINE_STUFEN: readonly Stufe[] = [];

/**
 * Was ein Rasterschritt in eine Zelle an der Unterkante einer Stufe kostet
 * (`unterStufe`), statt 1 — wie im Kreis eines Drehkreuzes.
 *
 * Seit dem 29.11.2026. Vorher kosteten diese Zellen 1 — ihre Mitte liegt bei
 * einer Kante auf dem Raster 0,25 E vor der Stufe —, und der kürzeste Weg
 * lief genau dort an der Unterkante entlang. `sichtFrei` verneinte jede
 * Linie dorthin (die Kapsel streift die Stufe), der Bot fiel auf die
 * Notlösung zurück und tippte den Ball in Schlägen von 1 bis 2 E die Kante
 * entlang (Wehrgang, Gang am Fasslager, Schatzinsel). Jetzt läuft der Weg
 * eine Reihe weiter draußen, einen Radius von der Stufe weg wie an einer
 * Wand. GESPERRT werden die Zellen nicht: Von der hohen Seite fällt der Ball
 * über die Kante, und der Rasterschritt hinunter führt genau durch diese
 * Reihe — als Wand gezählt, war hinter jeder Kante Schluss (die Testbahn
 * hatte so kein erreichbares Loch mehr). Erreichbar bleibt also dasselbe;
 * die Kosten lenken nur.
 */
const STUFE_SCHRITTE = 3;

/**
 * Liegt ein Ballmittelpunkt hier näher als einen Radius an der TIEFEN Seite
 * einer Stufe, die von dort eine Bande ist? Dann liegt dort kein Ball: Die
 * Physik schiebt ihn ab wie von einer Wand (`wandKontakteHoch`).
 */
function unterStufe(karte: Karte, stufen: readonly Stufe[], x: number, y: number, ballR: number): boolean {
  const hoehen = karte.hoehen;
  const schwelle = ballR * STUFE_ANTEIL;
  let hier = Number.NaN;
  for (let i = 0; i < stufen.length; i += 1) {
    const seg = stufen[i].seg;
    if (x < seg.minX - ballR || x > seg.maxX + ballR || y < seg.minY - ballR || y > seg.maxY + ballR) continue;
    let t = ((x - seg.ax) * seg.dx + (y - seg.ay) * seg.dy) / seg.laengeQ;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = seg.ax + seg.dx * t;
    const py = seg.ay + seg.dy * t;
    const dq = (px - x) * (px - x) + (py - y) * (py - y);
    // Mitte genau auf der Kante: kein Diesseits — der Boden dort entscheidet, wie in der Physik.
    if (dq >= ballR * ballR || dq < 1e-12) continue;
    const d = Math.sqrt(dq);
    if (Number.isNaN(hier)) hier = bodenhoehe(hoehen, x, y);
    const drueben = bodenhoehe(hoehen, px + ((px - x) / d) * STUFE_TAST, py + ((py - y) / d) * STUFE_TAST);
    if (drueben - hier > schwelle) return true;
  }
  return false;
}

/**
 * Welche Rasterschritte eine Stufe versperrt — je Zelle vier Bits, Bit `k`
 * für den Schritt zum Nachbarn `k` (rechts, unten, links, oben, wie im
 * Wegfeld). Gesperrt ist nur BERGAUF: Hinunter fällt der Ball, und das Feld
 * soll diesen Weg finden. `undefined`, wenn die Bahn keine Stufen hat.
 */
function stufenSperre(karte: Karte, spalten: number, zeilen: number, ballR: number): Uint8Array | undefined {
  const stufen = stufenVon(karte);
  if (stufen.length === 0) return undefined;
  const hoehen = karte.hoehen;
  const sperre = new Uint8Array(spalten * zeilen);
  const schwelle = ballR * STUFE_ANTEIL;
  for (let i = 0; i < stufen.length; i += 1) {
    const seg = stufen[i].seg;
    if (stufen[i].quer === 'x') {
      // Die Spalte links der Kante: ihre Mitte liegt davor, die der nächsten auf oder hinter ihr.
      const links = Math.ceil((seg.ax - RASTER / 2) / RASTER) - 1;
      if (links < 0 || links + 1 >= spalten) continue;
      for (let cy = 0; cy < zeilen; cy += 1) {
        const y = cy * RASTER + RASTER / 2;
        if (y < seg.minY || y > seg.maxY) continue;
        const sprung = bodenhoehe(hoehen, seg.ax + STUFE_TAST, y) - bodenhoehe(hoehen, seg.ax - STUFE_TAST, y);
        if (sprung > schwelle) sperre[cy * spalten + links] |= 1;
        else if (-sprung > schwelle) sperre[cy * spalten + links + 1] |= 4;
      }
    } else {
      const oben = Math.ceil((seg.ay - RASTER / 2) / RASTER) - 1;
      if (oben < 0 || oben + 1 >= zeilen) continue;
      for (let cx = 0; cx < spalten; cx += 1) {
        const x = cx * RASTER + RASTER / 2;
        if (x < seg.minX || x > seg.maxX) continue;
        const sprung = bodenhoehe(hoehen, x, seg.ay + STUFE_TAST) - bodenhoehe(hoehen, x, seg.ay - STUFE_TAST);
        if (sprung > schwelle) sperre[oben * spalten + cx] |= 2;
        else if (-sprung > schwelle) sperre[(oben + 1) * spalten + cx] |= 8;
      }
    }
  }
  return sperre;
}

/* --------------------------------------------------------------------------
 * Sichtlinie
 * ----------------------------------------------------------------------- */

/**
 * Kommt der Ball von (ax,ay) nach (bx,by), ohne irgendwo anzuecken?
 *
 * Kreis-Raycast: Der Ball ist keine Nadel, sein Weg ist eine Kapsel vom Radius
 * `BALL_R`. Wasser zählt als Hindernis — es ist keine Wand, aber der Weg
 * hindurch kostet einen Strafschlag und ist damit keine Sichtlinie.
 *
 * Ein Portal zählt genauso, und zwar aus demselben Grund: Wer hineinrollt,
 * kommt nicht an, sondern steht woanders. Ausgenommen ist allein das Portal,
 * in das der Bot ABSICHTLICH spielt (`zielPortal`) — das ist der Fall, in dem
 * die Wegkette am Portal endet. Ohne diese Unterscheidung spielte der Bot auf
 * `k23-portal-in-die-sandkammer` seinen Ball aus der Kammer wieder hinaus,
 * Schlag um Schlag, bis das Limit erreicht war.
 */
export function sichtFrei(
  karte: Karte,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  zielPortal: Zone | null = null,
  ballR: number = BALL_R,
): boolean {
  const strahl = segment(ax, ay, bx, by);
  const segmente = segmenteVon(karte);
  const grenze = ballR * ballR;
  for (let i = 0; i < segmente.length; i += 1) {
    const seg = segmente[i];
    if (
      seg.minX - ballR > strahl.maxX ||
      seg.maxX + ballR < strahl.minX ||
      seg.minY - ballR > strahl.maxY ||
      seg.maxY + ballR < strahl.minY
    ) {
      continue;
    }
    if (streckenAbstandQuadrat(seg, strahl) < grenze) return false;
  }
  for (let i = 0; i < karte.zonen.length; i += 1) {
    const zone = karte.zonen[i];
    if (zone.art === 'portal') {
      if (zone !== zielPortal && kreuztFlaeche(zone, strahl)) return false;
      continue;
    }
    if (zone.art === 'bumper') {
      // Ein Pilz ist eine runde Wand, die zurückschlägt — MIT Ballradius wie
      // jede Wand (seit dem 22.09.2026; vorher sah der Bot durch ihn hindurch).
      const grenzeBumper = zone.r + ballR;
      if (abstandQuadrat(strahl, zone.x, zone.y) < grenzeBumper * grenzeBumper) return false;
      continue;
    }
    if (zone.art !== 'wasser') continue;
    if (kreuztFlaeche(zone, strahl)) return false;
  }
  // Golf neu: Eine Stufe bergauf ist eine Bande. Die alten Bahnen haben keine Höhenteile.
  if (karte.hoehen !== undefined && stufeImWeg(karte, ax, ay, bx, by, ballR)) return false;
  return true;
}

/** Das Portal an dieser Stelle, oder `null`. */
function portalAn(karte: Karte, x: number, y: number): Zone | null {
  for (let i = 0; i < karte.zonen.length; i += 1) {
    const zone = karte.zonen[i];
    if (zone.art === 'portal' && istInZone(zone, x, y)) return zone;
  }
  return null;
}

/**
 * Schneidet die Strecke die Fläche?
 *
 * OHNE Ballradius, anders als bei den Wänden — und das ist kein Versehen:
 * Wasser und Portal lösen in `physik.ts` aus, wenn der MITTELPUNKT des Balls
 * in der Zone liegt, eine Wand dagegen berührt ihn schon einen Radius früher.
 * Mit Radius gerechnet sah ein Ball, der einen Radius vom Ufer entfernt zur
 * Ruhe kam, überhaupt nichts mehr: Jede Linie von ihm aus lief näher am
 * Wasser vorbei als erlaubt (k37, Sandbrücke).
 */
function kreuztFlaeche(
  zone: { x: number; y: number; w?: number; h?: number; r?: number },
  strahl: Segment,
): boolean {
  if (zone.r !== undefined) {
    return abstandQuadrat(strahl, zone.x, zone.y) < zone.r * zone.r;
  }
  const w = zone.w ?? 0;
  const h = zone.h ?? 0;
  // Rechteck: über seine vier Kanten. Der Fall „Strecke ganz im Rechteck" ist
  // damit nicht erfasst, kann aber nicht auftreten — der Ball steht nie im
  // Wasser, dort wird er sofort herausgeholt.
  const kanten: Segment[] = [
    segment(zone.x, zone.y, zone.x + w, zone.y),
    segment(zone.x + w, zone.y, zone.x + w, zone.y + h),
    segment(zone.x + w, zone.y + h, zone.x, zone.y + h),
    segment(zone.x, zone.y + h, zone.x, zone.y),
  ];
  for (let i = 0; i < 4; i += 1) {
    // Abstand genau null heißt „die beiden Strecken kreuzen sich" — so ist
    // `streckenAbstandQuadrat` gebaut. Das ist hier die ganze Prüfung.
    if (streckenAbstandQuadrat(kanten[i], strahl) <= 0) return true;
  }
  return false;
}

/* --------------------------------------------------------------------------
 * Entfernungsfeld
 * ----------------------------------------------------------------------- */

export interface Wegfeld {
  spalten: number;
  zeilen: number;
  /** 1 = befahrbar. */
  frei: Uint8Array;
  /** Schritte bis zum Loch, -1 = unerreichbar. */
  entfernung: Int32Array;
  /** Vorwärtskante eines Portals: Zielzelle, sonst -1. */
  portalZu: Int32Array;
  /**
   * Was der Schritt IN diese Zelle kostet: 1, im Kreis eines Drehkreuzes
   * `DREH_SCHRITTE` (seit dem 22.09.2026, siehe dort), an der Unterkante
   * einer Stufe `STUFE_SCHRITTE` (Golf neu, seit dem 29.11.2026).
   */
  kosten: Uint8Array;
  /** Zelle des Lochs. */
  lochZelle: number;
  /**
   * Golf neu: Schritte, die eine Stufe bergauf versperrt (`stufenSperre`) —
   * je Zelle Bit `k` für den Nachbarn `k`. Fehlt an jeder Bahn ohne Stufen.
   */
  sperre?: Uint8Array;
  /**
   * Golf neu, für die Vorwärtssuche (`vorwaerts`): Zielt ein Portal in ein
   * anderes, die Zellen, in die der Ball dort hinausrollt — je Zielzelle
   * (dem Wert in `portalZu`). Dieselbe Regel, nach der das Feld die
   * Entfernungen rechnet (siehe `wegfeld`). Fehlt, wenn kein Portal in ein
   * anderes zielt.
   */
  portalAusgang?: Map<number, number[]>;
}

const feldSpeicher = new Map<Karte, Wegfeld>();
/** Dasselbe ohne Drehkreuzkosten — das Feld des Anfängers, siehe `wegfeld`. */
const feldSpeicherSchlicht = new Map<Karte, Wegfeld>();
/** Felder für andere Ballradien (Fun-Modus), je Radius und Kundigkeit. */
const feldSpeicherRadius = new Map<string, Map<Karte, Wegfeld>>();

/** Liegt der Punkt innerhalb einer Wand der Karte (Rahmen ausgenommen — der liegt außerhalb)? */
function inWand(karte: Karte, x: number, y: number): boolean {
  for (let i = 0; i < karte.waende.length; i += 1) {
    const w = karte.waende[i];
    if (istRechteck(w)) {
      if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return true;
      continue;
    }
    const halb = w.dicke / 2;
    if (abstandQuadrat(segment(w.ax, w.ay, w.bx, w.by), x, y) <= halb * halb) return true;
  }
  return false;
}

function speicherFuer(kundig: boolean, ballR: number): Map<Karte, Wegfeld> {
  if (ballR === BALL_R) return kundig ? feldSpeicher : feldSpeicherSchlicht;
  const schluessel = `${kundig ? 'k' : 's'}${ballR}`;
  let speicher = feldSpeicherRadius.get(schluessel);
  if (speicher === undefined) {
    speicher = new Map<Karte, Wegfeld>();
    feldSpeicherRadius.set(schluessel, speicher);
  }
  return speicher;
}

function zelleIndex(feld: Wegfeld, x: number, y: number): number {
  let cx = Math.floor(x / RASTER);
  let cy = Math.floor(y / RASTER);
  if (cx < 0) cx = 0;
  else if (cx >= feld.spalten) cx = feld.spalten - 1;
  if (cy < 0) cy = 0;
  else if (cy >= feld.zeilen) cy = feld.zeilen - 1;
  return cy * feld.spalten + cx;
}

function zelleX(feld: Wegfeld, index: number): number {
  return (index % feld.spalten) * RASTER + RASTER / 2;
}

function zelleY(feld: Wegfeld, index: number): number {
  return Math.floor(index / feld.spalten) * RASTER + RASTER / 2;
}

/** Nächste befahrbare Zelle zu einem Punkt — der Ball kann am Rand liegen. */
function freieZelleBei(feld: Wegfeld, x: number, y: number): number {
  const start = zelleIndex(feld, x, y);
  if (feld.frei[start] === 1) return start;
  const sx = start % feld.spalten;
  const sy = Math.floor(start / feld.spalten);
  for (let r = 1; r <= 4; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        // Nur der Ring, nicht die schon geprüfte Fläche darin.
        if (dx > -r && dx < r && dy > -r && dy < r) continue;
        const cx = sx + dx;
        const cy = sy + dy;
        if (cx < 0 || cy < 0 || cx >= feld.spalten || cy >= feld.zeilen) continue;
        const i = cy * feld.spalten + cx;
        if (feld.frei[i] === 1) return i;
      }
    }
  }
  return -1;
}

/**
 * Baut das Entfernungsfeld einer Karte (einmal je Karte).
 *
 * Die Suche läuft VOM LOCH aus rückwärts. Das spart je Entscheidung eine
 * eigene Suche — von jeder Zelle aus geht es danach einfach bergab.
 *
 * Portale sind Einbahnkanten und werden umgedreht eingehängt: Sobald die
 * Suche den AUSGANG eines Portals erreicht, ist jede Zelle IM Portal einen
 * Schritt weiter entfernt. Eine Portalzelle trägt damit genau eine Bedeutung —
 * „hier hinein, und du stehst woanders" — und nie die eines Bodens: Die
 * Nachbarschaftssuche überspringt sie, und der Abstieg endet an ihr. Sonst
 * rechnet das Feld einen Weg mitten durch ein Portal hindurch, den es in der
 * Physik nicht gibt (k23: der Bot spielte seinen Ball aus der Sandkammer
 * durch das Ausgangsportal wieder hinaus, Schlag um Schlag bis zum Limit).
 *
 * Was der Ausgang ist, hängt davon ab, wo das Ziel liegt. Auf freiem Boden:
 * die Zielzelle selbst. In einem anderen Portal — so zielen alle Portalpaare,
 * jedes in die Mitte des anderen —: die freien Zellen RINGS UM dieses Portal.
 * Denn dort schützt `portalSperre` in der Physik den Ball, er rollt aus dem
 * Portal hinaus, statt sofort zurückzuspringen. Nimmt man stattdessen die
 * Zielzelle, wartet jedes Portal des Paars darauf, dass das andere zuerst
 * eine Entfernung bekommt, und keines bekommt je eine: Auf k23 und k30 war so
 * das Loch von keinem Abschlag aus erreichbar.
 *
 * `kundig = false` baut das Feld ohne Drehkreuzkosten (alle Schritte 1),
 * wie es bis zum 22.09.2026 für alle galt — die Kosten an Stufen (Golf neu)
 * bekommt auch der Anfänger, denn ohne sie kriecht er an der Kante entlang. Das ist das Feld des Anfängers:
 * Über 100 Saaten spielte er mit dem Umweg am Kreuz vorbei auf k37 um 0,16
 * und auf k39 um 0,09 Schläge SCHLECHTER — mit ±12 Grad trifft er die 2 E
 * schmale Randspur seltener, als er mitten durch das Kreuz kommt. Alle
 * anderen Stufen gewannen dort (k39 Genie 4,97 → 2,94). Erreichbar ist in
 * beiden Feldern genau dasselbe; Kosten sperren nichts.
 *
 * `ballR` ist der Ballradius des Lochs (seit dem 22.09.2026: Riesen- und
 * Miniball im Fun-Modus). Ein anderer Radius ist ein anderes Feld — ein
 * großer Ball passt durch weniger Lücken —, also ein eigener Speicher je
 * Radius. Der klassische Radius bleibt in den alten beiden.
 */
export function wegfeld(karte: Karte, kundig = true, ballR: number = BALL_R): Wegfeld {
  const speicher = speicherFuer(kundig, ballR);
  const fertig = speicher.get(karte);
  if (fertig !== undefined) return fertig;

  const spalten = Math.ceil(karte.breite / RASTER);
  const zeilen = Math.ceil(karte.hoehe / RASTER);
  const anzahl = spalten * zeilen;
  const feld: Wegfeld = {
    spalten,
    zeilen,
    frei: new Uint8Array(anzahl),
    entfernung: new Int32Array(anzahl).fill(-1),
    portalZu: new Int32Array(anzahl).fill(-1),
    kosten: new Uint8Array(anzahl).fill(1),
    lochZelle: 0,
  };

  const segmente = segmenteVon(karte);
  const grenzeQ = ballR * ballR;
  // Golf neu: Stufen sind von unten Banden (`unterStufe`). Die alten Bahnen haben keine.
  const stufen = hatHoehe(karte) ? stufenVon(karte) : KEINE_STUFEN;
  for (let i = 0; i < anzahl; i += 1) {
    const x = zelleX(feld, i);
    const y = zelleY(feld, i);
    if (x > karte.breite || y > karte.hoehe) continue;
    let frei = true;
    for (let s = 0; s < segmente.length; s += 1) {
      const seg = segmente[s];
      // Hüllenabfrage: liegt der Punkt weiter als ein Ballradius außerhalb der
      // Hülle, kann die Strecke ihn unmöglich berühren.
      if (
        x < seg.minX - ballR ||
        x > seg.maxX + ballR ||
        y < seg.minY - ballR ||
        y > seg.maxY + ballR
      ) {
        continue;
      }
      if (abstandQuadrat(seg, x, y) < grenzeQ) {
        frei = false;
        break;
      }
    }
    /*
     * Ein Mittelpunkt MITTEN in einer Wand ist weiter als ein Ballradius von
     * ihren Kanten entfernt, wenn der Ball klein genug ist — beim Miniball
     * (0,2 E) schon in jeder 1 E dicken Wand, deren Rasterpunkte 0,25 E von
     * der Kante liegen. Das Feld führte dann quer durch die Wand, und der Bot
     * spielte Schlag um Schlag gegen sie (k15, k24, k36: 0 % im Fun-Modus,
     * gemessen am 23.09.2026). Seitdem plant der Miniball zwar mit dem
     * klassischen Radius (`planRadius`), die Prüfung bleibt aber für jeden
     * anderen Radius stehen, den `wegfeld` bekommt. Nur für andere Radien:
     * Beim klassischen Ball bliebe sonst nicht jede Entscheidung dieselbe
     * (klassisch-gold.test.ts).
     */
    if (frei && ballR !== BALL_R && inWand(karte, x, y)) frei = false;
    if (frei) {
      for (let zi = 0; zi < karte.zonen.length; zi += 1) {
        const zone = karte.zonen[zi];
        if (zone.art === 'bumper' && kundig) {
          // Wie eine Wand: kein Mittelpunkt näher als ein Ballradius am Pilz.
          const dx = x - zone.x;
          const dy = y - zone.y;
          const grenze = zone.r + ballR;
          if (dx * dx + dy * dy < grenze * grenze) {
            frei = false;
            break;
          }
          continue;
        }
        if (zone.art !== 'wasser') continue;
        if (istInZone(zone, x, y)) {
          frei = false;
          break;
        }
      }
    }
    feld.frei[i] = frei ? 1 : 0;
    if (!frei) continue;
    for (let zi = 0; zi < karte.zonen.length; zi += 1) {
      const zone = karte.zonen[zi];
      if (!kundig || zone.art !== 'drehkreuz') continue;
      const r = zone.laenge / 2 + ballR;
      const dx = x - zone.x;
      const dy = y - zone.y;
      if (dx * dx + dy * dy < r * r) feld.kosten[i] = DREH_SCHRITTE;
    }
    if (stufen.length > 0 && feld.kosten[i] < STUFE_SCHRITTE && unterStufe(karte, stufen, x, y, ballR)) {
      feld.kosten[i] = STUFE_SCHRITTE;
    }
  }

  // Portale eintragen: je Portal seine Zellen (die Türen) und seine
  // Ausgangszellen (siehe Kopf der Funktion). `ausgangVon` dreht das um —
  // welche Portale werden fertig, sobald diese Zelle an der Reihe ist?
  const portale: { zellen: number[]; zone: ZonePortal }[] = [];
  for (let zi = 0; zi < karte.zonen.length; zi += 1) {
    const zone = karte.zonen[zi];
    if (zone.art !== 'portal') continue;
    const ziel = zelleIndex(feld, zone.ziel.x, zone.ziel.y);
    const zellen: number[] = [];
    for (let i = 0; i < anzahl; i += 1) {
      if (feld.frei[i] !== 1) continue;
      if (!istInZone(zone, zelleX(feld, i), zelleY(feld, i))) continue;
      feld.portalZu[i] = ziel;
      zellen.push(i);
    }
    portale.push({ zellen, zone });
  }
  const ausgangVon = new Map<number, number[]>();
  const merkeAusgang = (zelle: number, portal: number): void => {
    const liste = ausgangVon.get(zelle);
    if (liste === undefined) ausgangVon.set(zelle, [portal]);
    else if (!liste.includes(portal)) liste.push(portal);
  };
  for (let p = 0; p < portale.length; p += 1) {
    const zone = portale[p].zone;
    const zielPortal = portalAn(karte, zone.ziel.x, zone.ziel.y);
    if (zielPortal === null) {
      merkeAusgang(zelleIndex(feld, zone.ziel.x, zone.ziel.y), p);
      continue;
    }
    // Ziel in einem Portal: Ausgang sind die freien Bodenzellen rings um
    // dessen Zellen — dorthin rollt der Ball unter der Sperre hinaus.
    const q = portale.findIndex((eintrag) => eintrag.zone === zielPortal);
    const zellen = q >= 0 ? portale[q].zellen : [];
    const zielZelle = zelleIndex(feld, zone.ziel.x, zone.ziel.y);
    for (let i = 0; i < zellen.length; i += 1) {
      const cx = zellen[i] % spalten;
      const cy = (zellen[i] - cx) / spalten;
      for (let k = 0; k < 4; k += 1) {
        const nx = cx + (k === 0 ? 1 : k === 2 ? -1 : 0);
        const ny = cy + (k === 1 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= spalten || ny >= zeilen) continue;
        const n = ny * spalten + nx;
        if (feld.frei[n] !== 1 || feld.portalZu[n] >= 0) continue;
        merkeAusgang(n, p);
        if (feld.portalAusgang === undefined) feld.portalAusgang = new Map();
        const liste = feld.portalAusgang.get(zielZelle);
        if (liste === undefined) feld.portalAusgang.set(zielZelle, [n]);
        else if (!liste.includes(n)) liste.push(n);
      }
    }
  }
  const portalFertig = new Uint8Array(portale.length);

  // Golf neu: Stufen sperren Schritte bergauf (nur an Bahnen mit Höhe).
  const sperre = hatHoehe(karte) ? stufenSperre(karte, spalten, zeilen, ballR) : undefined;
  if (sperre !== undefined) feld.sperre = sperre;

  const start = freieZelleBei(feld, karte.loch[0], karte.loch[1]);
  feld.lochZelle = start;
  if (start >= 0) {
    /*
     * Eimer je Entfernung statt einer Warteschlange: Ein Nachbarschritt
     * kostet 1, ein Portal `PORTAL_SCHRITTE`. Mit einer gewöhnlichen
     * Breitensuche kostete das Portal ebenfalls 1 — und dann war auf k23 der
     * Rundweg durch BEIDE Portale (hinaus, drumherum, wieder hinein) genauso
     * kurz wie der Weg um das Ausgangsportal herum. Der Abstieg nahm ihn, der
     * Bot spielte aus der Sandkammer wieder hinaus. Weil jede Zelle ihre
     * Entfernung beim ersten Besuch bekommt und die Eimer in aufsteigender
     * Reihenfolge abgearbeitet werden, ist sie beim ersten Besuch schon die
     * kleinste; nachgebessert wird nichts.
     *
     * Seit dem 22.09.2026 kostet auch ein gewöhnlicher Schritt nicht mehr
     * überall 1 (Drehkreuz, siehe `DREH_SCHRITTE`). Dann stimmt „erster
     * Besuch ist der kürzeste" nicht mehr: Eine Zelle hinter dem Drehkreuz
     * wird zuerst QUER durch den Kreis erreicht und erst später, billiger,
     * außen herum. Also darf `lege` nachbessern, und wer aus einem Eimer
     * kommt, dessen Entfernung inzwischen kleiner ist, ist ein veralteter
     * Eintrag und wird übersprungen — der gewöhnliche Dijkstra mit Eimern. Wo
     * alle Schritte 1 kosten, kommt Zelle für Zelle dasselbe heraus wie vorher.
     */
    const eimer: number[][] = [];
    const lege = (zelle: number, d: number): void => {
      feld.entfernung[zelle] = d;
      const liste = eimer[d];
      if (liste === undefined) eimer[d] = [zelle];
      else liste.push(zelle);
    };
    lege(start, 0);
    for (let d = 0; d < eimer.length; d += 1) {
      const liste = eimer[d];
      if (liste === undefined) continue;
      for (let i = 0; i < liste.length; i += 1) {
        const c = liste[i];
        if (feld.entfernung[c] !== d) continue;
        const cx = c % spalten;
        const cy = (c - cx) / spalten;
        // Feste Reihenfolge der Nachbarn: rechts, unten, links, oben. Eine
        // andere Reihenfolge gäbe andere (gleich lange) Wege — und damit
        // andere Bot-Schläge auf zwei Geräten, wenn eines je umsortiert.
        for (let k = 0; k < 4; k += 1) {
          const nx = cx + (k === 0 ? 1 : k === 2 ? -1 : 0);
          const ny = cy + (k === 1 ? 1 : k === 3 ? -1 : 0);
          if (nx < 0 || ny < 0 || nx >= spalten || ny >= zeilen) continue;
          const n = ny * spalten + nx;
          if (feld.frei[n] !== 1) continue;
          // Die Suche läuft vom Loch weg, der Ball rollt von `n` nach `c` — in Gegenrichtung zu `k`.
          if (sperre !== undefined && (sperre[n] & (1 << ((k + 2) & 3))) !== 0) continue;
          const nd = d + feld.kosten[n];
          if (feld.entfernung[n] !== -1 && feld.entfernung[n] <= nd) continue;
          // Eine Portalzelle ist eine TÜR, kein Boden: Sie bekommt ihre
          // Entfernung ausschließlich über den Ausgang ihres Portals unten.
          if (feld.portalZu[n] >= 0) continue;
          lege(n, nd);
        }
        // Die erste Ausgangszelle, die an die Reihe kommt, ist die nächste am
        // Loch. Von jeder Zelle des Portals aus geht es von dort weiter.
        const fertig = ausgangVon.get(c);
        if (fertig === undefined) continue;
        for (let k = 0; k < fertig.length; k += 1) {
          const p = fertig[k];
          if (portalFertig[p] === 1) continue;
          portalFertig[p] = 1;
          const zellen = portale[p].zellen;
          for (let j = 0; j < zellen.length; j += 1) {
            if (feld.entfernung[zellen[j]] === -1) lege(zellen[j], d + PORTAL_SCHRITTE);
          }
        }
      }
    }
  }

  speicher.set(karte, feld);
  return feld;
}

/** Leert den Zwischenspeicher — nur für Messungen und Tests. */
export function vergissWegfelder(): void {
  feldSpeicher.clear();
  feldSpeicherSchlicht.clear();
  feldSpeicherRadius.clear();
}

/** Ist das Loch von diesem Punkt aus über das Raster überhaupt erreichbar? */
export function erreichbarVon(karte: Karte, x: number, y: number): boolean {
  const feld = wegfeld(karte);
  const c = freieZelleBei(feld, x, y);
  return c >= 0 && feld.entfernung[c] >= 0;
}

/**
 * Kommt ein Ball von (ax,ay) nach (bx,by) — vorwärts über das Raster, mit
 * allem, was das Wegfeld kennt (Wände, Wasser, Portale als Sprung, Stufen
 * nur bergab)?
 *
 * Golf neu, für die Bahnprüfung: `erreichbarVon` fragt, ob von einer Stelle
 * das LOCH erreichbar ist. Bei einer Kiste braucht es auch die andere
 * Richtung — auf einer Bahn mit Stufen kommt man von einem Podest hinunter
 * zum Loch, aber nicht unbedingt vom Abschlag hinauf.
 */
export function erreichbarZwischen(karte: Karte, ax: number, ay: number, bx: number, by: number): boolean {
  const feld = wegfeld(karte);
  const start = freieZelleBei(feld, ax, ay);
  const ziel = freieZelleBei(feld, bx, by);
  if (start < 0 || ziel < 0) return false;
  if (start === ziel) return true;
  return vorwaerts(feld, start, ziel) === null;
}

/**
 * Gruben: Rasterstellen, an die ein Ball von (ax,ay) aus rollen oder fallen
 * kann, von denen aber kein Weg zum Loch führt — eine Senke zwischen zwei
 * Podesten ohne Rampe hinaus, ein Graben hinter einer Kante. Geliefert wird
 * die Mitte jeder solchen Zelle (leer, wenn es keine gibt).
 *
 * Golf neu, für die Bahnprüfung (seit dem 29.11.2026, vorher nur im Test der
 * 18 Bahnen): `erreichbarVon` fragt nur Abschlag und Kisten, die Grube
 * dazwischen sieht es nicht — so war der erste Entwurf des Gipfels gebaut.
 * Eine Vorwärtssuche über das ganze Feld statt einer Suche je Stelle: Jede
 * erreichte Zelle ohne Entfernung zum Loch ist eine Grube.
 */
export function grubenVon(karte: Karte, ax: number, ay: number): [number, number][] {
  const feld = wegfeld(karte);
  const start = freieZelleBei(feld, ax, ay);
  if (start < 0) return [];
  const besucht = vorwaerts(feld, start, -1);
  const funde: [number, number][] = [];
  if (besucht === null) return funde;
  for (let c = 0; c < besucht.length; c += 1) {
    // Eine Portalzelle ist eine Tür, kein Ort, an dem ein Ball liegt.
    if (besucht[c] === 1 && feld.portalZu[c] < 0 && feld.entfernung[c] < 0) funde.push([zelleX(feld, c), zelleY(feld, c)]);
  }
  return funde;
}

/**
 * Breitensuche vorwärts über das Raster, wie ein Ball rollt (Wände, Wasser,
 * Portale als Sprung, Stufen nur bergab). `null`, sobald sie `ziel` findet;
 * sonst die besuchten Zellen (mit `ziel` -1 also alles, was erreichbar ist).
 */
function vorwaerts(feld: Wegfeld, start: number, ziel: number): Uint8Array | null {
  const besucht = new Uint8Array(feld.frei.length);
  const schlange: number[] = [start];
  besucht[start] = 1;
  for (let i = 0; i < schlange.length; i += 1) {
    const c = schlange[i];
    // Eine Portalzelle ist eine Tür: Von ihr geht es nur an ihr Ziel.
    if (feld.portalZu[c] >= 0) {
      const n = freieZelleBei(feld, zelleX(feld, feld.portalZu[c]), zelleY(feld, feld.portalZu[c]));
      if (n === ziel) return null;
      if (n >= 0 && besucht[n] === 0) {
        besucht[n] = 1;
        schlange.push(n);
      }
      /*
       * Am Ausgang rollt der Ball unter der Sperre aus dem Partnerportal
       * hinaus — in die freien Nachbarzellen dieses Portals, genau die, die
       * `wegfeld` als Ausgang nimmt. Bis zum 29.11.2026 stand hier jede freie
       * Zelle im 7 × 7-Raster um den Ausgang, auch hinter einer Mauer neben
       * dem Portal oder oben auf einer Stufe: Eine Kiste dort bestand die
       * Prüfung, ohne dass ein Ball je hinkam (Codex-Review).
       */
      const ausgaenge = feld.portalAusgang?.get(feld.portalZu[c]);
      if (ausgaenge !== undefined) {
        for (let k = 0; k < ausgaenge.length; k += 1) {
          const m = ausgaenge[k];
          if (besucht[m] === 1) continue;
          if (m === ziel) return null;
          besucht[m] = 1;
          schlange.push(m);
        }
      }
      continue;
    }
    const cx = c % feld.spalten;
    const cy = (c - cx) / feld.spalten;
    for (let k = 0; k < 4; k += 1) {
      const nx = cx + (k === 0 ? 1 : k === 2 ? -1 : 0);
      const ny = cy + (k === 1 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= feld.spalten || ny >= feld.zeilen) continue;
      const n = ny * feld.spalten + nx;
      if (feld.frei[n] !== 1 || besucht[n] === 1) continue;
      if (feld.sperre !== undefined && (feld.sperre[c] & (1 << k)) !== 0) continue;
      if (n === ziel) return null;
      besucht[n] = 1;
      schlange.push(n);
    }
  }
  return besucht;
}

/**
 * Der nächste Schritt bergab, oder -1.
 *
 * An einer Portalzelle endet der Weg: Dahinter liegt der Ball woanders, ein
 * weiterer Wegpunkt wäre durch die Wand gezielt. Der Schritt IN eine
 * Portalzelle ist dagegen ein gewöhnlicher Nachbarschritt — ihre Entfernung
 * ist ja gerade „hinein, und du bist am Ausgang".
 */
function abstieg(feld: Wegfeld, c: number): number {
  const d = feld.entfernung[c];
  if (d <= 0) return -1;
  if (feld.portalZu[c] >= 0) return -1;
  const cx = c % feld.spalten;
  const cy = (c - cx) / feld.spalten;
  for (let k = 0; k < 4; k += 1) {
    const nx = cx + (k === 0 ? 1 : k === 2 ? -1 : 0);
    const ny = cy + (k === 1 ? 1 : k === 3 ? -1 : 0);
    if (nx < 0 || ny < 0 || nx >= feld.spalten || ny >= feld.zeilen) continue;
    const n = ny * feld.spalten + nx;
    // Golf neu: Ein Nachbar mit passender Entfernung, zu dem es eine Stufe hinaufginge, ist kein Weg.
    if (feld.sperre !== undefined && (feld.sperre[c] & (1 << k)) !== 0) continue;
    if (feld.frei[n] === 1 && feld.entfernung[n] === d - feld.kosten[c]) return n;
  }
  return -1;
}

/* --------------------------------------------------------------------------
 * Probeschlag
 * ----------------------------------------------------------------------- */

/**
 * Zonenarten, deren Wirkung der Bot durch Probeschläge erfährt statt durch
 * eine eigene Rechnung.
 *
 * Seit dem 22.09.2026. Anlass war der Beschleuniger: Eine „genauere"
 * Kraftrechnung in der Ebene (Reibung plus Schub, Bahn für Bahn wie in
 * `bewege`) machte k04 von 1,00 auf 2,75 Schläge SCHLECHTER. Nachgemessen
 * zählte sie den Schub nicht doppelt — die Frage war falsch gestellt. Die
 * Halbierung suchte die kleinste Kraft, mit der der Ball die Strecke
 * „erreicht", und auf einer Schubbahn springt die Weite: Bei 0,220 bleibt
 * der Ball vor dem Beschleuniger liegen, bei 0,225 rutscht er hinein und wird
 * ganz hindurchgetragen. Die Suche fand genau diese Kante. Der Ball kam mit
 * 9 E/s am Loch vorbei, 2,4 E zu weit links (der Schub dreht die Bahn nach
 * oben, die Messrichtung sieht das nicht), und schlug hinten an die Wand.
 * Die alte Rasenrechnung traf dagegen mit 0,62 — nicht, weil sie richtig
 * rechnete, sondern weil der Ball von der Rückwand ins Loch zurückfiel. So
 * ist k04 gebaut, und so sind es die meisten Schubbahnen: Wand, Schub und
 * Loch zusammen ergeben den Weg, und keine Rechnung ohne Wände sieht ihn.
 *
 * Die Physik, die das kann, gibt es schon: `schritt`. Ein Probeschlag rechnet
 * den geplanten Schlag auf einer Kopie mit einem einzigen Ball bis zur Ruhe
 * durch — mit Wänden, Schub, Pilzen, Strudeln, Sprüngen und dem Drehkreuz in
 * GENAU der Stellung, die es in diesem Takt hat. Das ist kein Schummeln: Die
 * Bahn liegt offen vor jedem Spieler, und der Bot sieht dieselbe Karte, nur
 * eben rechnend. Andere Bälle bleiben außen vor wie beim Zielen auch.
 *
 * Aufgenommen wurde Art für Art, und nur, was gemessen keine Bahn schlechter
 * machte (Botprobe, 20 Saaten, Zweifelsfälle über 100 bis 400 Saaten):
 * Beschleuniger, Drehkreuz (die Probe sieht das Kreuz in der Stellung dieses
 * Takts — das ist das Timing), Strudel (Falle und Auswurf ergeben sich aus
 * der Ruhelage) und Sprungfeld. Der Bumper fehlt mit Absicht: Mit ihm in der
 * Liste spielte der Genie k16 in 2,55 statt 2,10 Schlägen — ein Abprall hängt
 * so empfindlich an der Richtung, dass die eine Probe des Genies einen
 * Schlag wählt, den schon 0,8 Grad Streuung verderben. Für ihn gilt nur die
 * Wand-Regel in `sichtFrei` und `wegfeld`. Ebenfalls gemessen und verworfen:
 * Sprungfelder als gerichtete Kanten im Wegfeld (wie Portale). Mit der
 * Portalkante (8 Schritte) nahm der Bot auf k19 den Sprung statt des Schubs,
 * 2,60 → 4,55; mit 24 Schritten verlor er auf k38 beim Experten 0,25 gegen
 * die Probe allein, und den Sprung über die Wasserzunge auf k26, für den die
 * Kante gedacht war, nahm er in keiner Fassung.
 */
const PROBE_ARTEN: ReadonlySet<Zone['art']> = new Set<Zone['art']>(['beschleuniger', 'drehkreuz', 'strudel', 'sprungfeld']);

/**
 * Längster Probeschlag in Takten (8 s). Ein Ball, der dann noch rollt, wird
 * dort bewertet, wo er gerade ist — auf den Bahnen, die Probeschläge
 * brauchen, liegt er nach dieser Zeit in aller Regel längst still.
 */
const PROBE_TAKTE = 160;

/**
 * Mit welchem Radius der Bot Sichtlinien und Wegfeld rechnet: mit dem des
 * Balls, aber nie kleiner als dem klassischen.
 *
 * Seit dem 23.09.2026, gemessen (Botprobe, 20 Saaten): Mit dem echten
 * Miniball-Radius (0,2 E) zielte der Bot auf Linien knapp an Wänden und
 * Drehkreuzen entlang, die ihm jede Streuung verdarb — k39 Genie 2,40 → 3,90,
 * k18 4,00 → 5,35, im Mittel 0,08 Schläge schlechter, als hätte er den
 * Miniball gar nicht bemerkt. Für den Riesenball gilt der echte Radius:
 * Dort wäre der kleinere eine Linie, die es nicht gibt.
 */
export function planRadius(p: Readonly<Physikwerte>): number {
  return p.ballR > BALL_R ? p.ballR : BALL_R;
}

/**
 * `PROBE_TAKTE` für diese Physikwerte: dieselben acht Sekunden Rollzeit. In
 * der Zeitlupe rollt ein Ball doppelt so viele Takte, die Probe also auch —
 * sonst bewertete sie ihn mitten im Lauf.
 */
function probeTakte(p: Readonly<Physikwerte>): number {
  if (p === KLASSISCHE_WERTE) return PROBE_TAKTE;
  return Math.ceil((PROBE_TAKTE * UNTERSCHRITTE * DT) / (p.unterschritte * p.dt));
}

/**
 * Was ein Strafschlag (Wasser) in der Bewertung kostet, in Rasterschritten.
 * 20 Schritte sind 10 E — ungefähr das, was ein Schlag an Weg gutmacht.
 */
const STRAFE_SCHRITTE = 20;

/** Aufschlag für eine Ruhelage ohne freien, nahen Blick aufs Loch (5 E), siehe `bewerteProbe`. */
const SICHT_STRAFE = 10;

/**
 * Kraftstufen des ersten Durchgangs, als Vielfache der geplanten Kraft, und
 * Richtungsversätze des zweiten, in Hundertstelgrad.
 *
 * Angefangen hat es mit fünf Kraftstufen (dazu 0,65 und 1,5) und vier
 * Versätzen (dazu ±1,5 Grad). Über 100 Saaten auf allen sieben Schubbahnen
 * und drei Stufen gab die schmale Auswahl Schlag für Schlag dasselbe Mittel
 * oder ein besseres — bei knapp der halben Rechenzeit. Die Richtung ist
 * dagegen nicht verzichtbar: Ohne sie fiel k22 beim Standard-Bot von 2,12
 * wieder auf 2,54 zurück.
 */
const PROBE_KRAEFTE = [1, 0.8, 1.25];
const PROBE_WINKEL = [400, -400];

const KEINE_EREIGNISSE: readonly Ereignis[] = [];

/**
 * Liegt eine der `PROBE_ARTEN` so nah am geplanten Weg, dass sie den Schlag
 * verändern kann?
 *
 * Nur dann lohnen Probeschläge — und nur dann ändern sie etwas: Auf allen
 * anderen Schlägen bleibt der Bot Schlag für Schlag derselbe wie vorher. Der
 * Weg reicht vier Einheiten über das Ziel hinaus, weil ein Schub oder ein
 * Pilz dahinter den Ball noch zurückwerfen kann.
 */
function probeNoetig(
  karte: Karte,
  x: number,
  y: number,
  rx: number,
  ry: number,
  d: number,
  ballR: number = BALL_R,
): boolean {
  const weit = d + 4;
  const weg = segment(x, y, x + rx * weit, y + ry * weit);
  const rand = ballR + 0.5;
  for (let i = 0; i < karte.zonen.length; i += 1) {
    const zone = karte.zonen[i];
    if (!PROBE_ARTEN.has(zone.art)) continue;
    if (zone.art === 'beschleuniger' || zone.art === 'sprungfeld') {
      if (istInZone(zone, x, y)) return true;
      const kanten: Segment[] = [
        segment(zone.x, zone.y, zone.x + zone.w, zone.y),
        segment(zone.x + zone.w, zone.y, zone.x + zone.w, zone.y + zone.h),
        segment(zone.x + zone.w, zone.y + zone.h, zone.x, zone.y + zone.h),
        segment(zone.x, zone.y + zone.h, zone.x, zone.y),
      ];
      for (let k = 0; k < 4; k += 1) {
        if (streckenAbstandQuadrat(kanten[k], weg) < rand * rand) return true;
      }
      continue;
    }
    let r: number;
    if (zone.art === 'drehkreuz') r = zone.laenge / 2;
    else if (zone.art === 'bumper' || zone.art === 'strudel') r = zone.r;
    else continue;
    const grenze = r + rand;
    if (abstandQuadrat(weg, zone.x, zone.y) < grenze * grenze) return true;
  }
  return false;
}

/**
 * Rechnet einen Schlag mit der echten Physik durch, auf einer Kopie mit nur
 * diesem einen Ball. Liefert, wo er liegen bleibt, ob er eingelocht hat und
 * wie viele Schläge es gekostet hat (Wasser: zwei).
 */
function probeschlag(
  z: Partiezustand,
  sitz: number,
  karte: Karte,
  rx: number,
  ry: number,
  kraft: number,
): { eingelocht: boolean; x: number; y: number; schlaege: number } {
  const b = z.baelle[sitz];
  const ball: Ball = { ...b };
  // Golf neu: Die Probe fragt, wohin der Schlag rollt — nicht, ob ein Eisblock ihn schluckt.
  if (ball.eingefroren === true) ball.eingefroren = false;
  // Von Hand statt über `neuePartie`: Die zöge die Bahnwahl neu und legte
  // Zufallsströme an, die hier niemand braucht. Keine Bot-Sitze — sonst
  // entschiede in der Probe ein Bot, der selbst wieder probt.
  const probe: Partiezustand = {
    takt: z.takt,
    saat: z.saat,
    modus: z.modus,
    sitze: 1,
    botSitze: [],
    botStufe: z.botStufe,
    ausgestiegen: [],
    ausstiegTakt: [-1],
    loecher: 1,
    reihenfolge: [0],
    aktuell: {
      loch: 0,
      karte: 0,
      startTakt: z.aktuell.startTakt,
      endeTakt: -1,
      pauseBis: -1,
      // Dieselben Modifikatoren wie im Loch selbst — die Probe soll im Wind proben.
      mod: z.aktuell.mod,
      // Und dieselben Felder: Was schon eingesammelt ist, liegt auch in der Probe nicht.
      felderWeg: z.aktuell.felderWeg,
      // Ein liegender Klebefleck bremst auch in der Probe (Störschläge,
      // stoerschlag.ts). Der Probeball ist Sitz 0 — sein „befreit“-Bit wandert mit.
      ...(z.aktuell.klebe == null
        ? {}
        : {
            klebe: {
              ...z.aktuell.klebe,
              befreit: (z.aktuell.klebe.befreit >> sitz) & 1,
            },
          }),
    },
    baelle: [ball],
    ergebnis: [],
    fertig: false,
    zufall: z.zufall,
    botZufall: [0],
    botWartet: [-1],
    botDenkzeit: [0],
    letzterSchlagTakt: [z.takt],
    letzteEreignisse: [],
  };
  const karten = [karte];
  schritt(probe, [{ takt: z.takt, sitz: 0, nr: 0, art: 'schlag', rx, ry, kraft }], karten);
  const takte = probeTakte(physikwerte(z.aktuell.mod, karte));
  for (let t = 1; t < takte; t += 1) {
    if (probe.aktuell.endeTakt !== -1) break;
    if (ball.ruht && ball.flugTakte === 0) break;
    schritt(probe, KEINE_EREIGNISSE, karten);
  }
  return { eingelocht: ball.eingelocht, x: ball.x, y: ball.y, schlaege: ball.schlaege - b.schlaege };
}

/**
 * Bewertung eines Probeschlags: Rasterschritte bis zum Loch, kleiner ist
 * besser.
 *
 * Liegt das Loch von dort aus NICHT frei und nah, kommen `SICHT_STRAFE`
 * Schritte dazu. Gemessen am 22.09.2026 auf k22: Ohne diesen Aufschlag nahm
 * der Experte eine Ruhelage 2,6 E vom Loch, aber hinter dem Riegel, statt
 * einer 3,2 E entfernten mit freier Linie — und brauchte von dort zwei
 * Schläge statt einem. Das Raster misst den Weg, nicht, ob er mit einem
 * Schlag zu gehen ist.
 */
function bewerteProbe(
  karte: Karte,
  feld: Wegfeld,
  p: { eingelocht: boolean; x: number; y: number; schlaege: number },
  ballR: number = BALL_R,
): number {
  if (p.eingelocht) return -1;
  const c = freieZelleBei(feld, p.x, p.y);
  let weg = c >= 0 && feld.entfernung[c] >= 0 ? feld.entfernung[c] : 1_000_000;
  const lx = karte.loch[0];
  const ly = karte.loch[1];
  if (betrag(lx - p.x, ly - p.y) >= 12 || !sichtFrei(karte, p.x, p.y, lx, ly, null, ballR)) weg += SICHT_STRAFE;
  return weg + (p.schlaege - 1) * STRAFE_SCHRITTE;
}

/**
 * Der beste unter wenigen Probeschlägen rund um den geplanten.
 *
 * Erst die Kraft (drei Stufen), dann bei der besten Kraft die Richtung (zwei
 * Versätze) — fünf Kandidaten statt 3 × 3, und die Richtung lohnt sich erst,
 * wenn die Kraft stimmt. Der geplante Schlag steht vorn und gewinnt jeden
 * Gleichstand: Der Bot weicht nur ab, wenn die Probe etwas BESSERES zeigt.
 *
 * Ab „experte" abwärts wird jeder Kandidat fünfmal geprobt — auf der Linie,
 * je um die halbe Winkelstreuung links und rechts, und mit der halben
 * Kraftstreuung darüber und darunter — und das Mittel zählt (siehe
 * `streuBreite`). Der Genie probt jeden Kandidaten einmal.
 */
function besterProbeschlag(
  z: Partiezustand,
  sitz: number,
  karte: Karte,
  rx: number,
  ry: number,
  kraft: number,
): { rx: number; ry: number; kraft: number } {
  const ballR = planRadius(physikwerte(z.aktuell.mod, karte));
  const feld = wegfeld(karte, true, ballR);
  const breit = streuBreite(z.botStufe);
  const kraftBreit = STREUUNG[z.botStufe].kraft / 2;
  const probeWert = (sx: number, sy: number, k: number): number => {
    let kk = k;
    if (kk < KRAFT_MIN) kk = KRAFT_MIN;
    else if (kk > 1) kk = 1;
    return bewerteProbe(karte, feld, probeschlag(z, sitz, karte, sx, sy, kk), ballR);
  };
  const wertVon = (sx: number, sy: number, k: number): number => {
    const mitte = probeWert(sx, sy, k);
    if (breit === 0) return mitte;
    const links = dreheHundertstel(sx, sy, breit);
    const rechts = dreheHundertstel(sx, sy, -breit);
    return (
      (mitte +
        probeWert(links.x, links.y, k) +
        probeWert(rechts.x, rechts.y, k) +
        probeWert(sx, sy, k * (1 + kraftBreit)) +
        probeWert(sx, sy, k * (1 - kraftBreit))) /
      5
    );
  };
  let bestRx = rx;
  let bestRy = ry;
  let bestK = kraft;
  let bestWert = Number.POSITIVE_INFINITY;
  for (let i = 0; i < PROBE_KRAEFTE.length; i += 1) {
    let k = kraft * PROBE_KRAEFTE[i];
    if (k < KRAFT_MIN) k = KRAFT_MIN;
    else if (k > 1) k = 1;
    if (i > 0 && k === bestK) continue;
    const wert = wertVon(rx, ry, k);
    if (wert < bestWert) {
      bestWert = wert;
      bestK = k;
    }
    if (bestWert <= -1) break;
  }
  for (let i = 0; i < PROBE_WINKEL.length && bestWert > -1; i += 1) {
    // Ein Versatz, der kleiner ist als die eigene Streuung, ist keiner.
    if (PROBE_WINKEL[i] < breit && -PROBE_WINKEL[i] < breit) continue;
    const r = dreheHundertstel(rx, ry, PROBE_WINKEL[i]);
    const wert = wertVon(r.x, r.y, bestK);
    if (wert < bestWert) {
      bestWert = wert;
      bestRx = r.x;
      bestRy = r.y;
    }
  }
  return { rx: bestRx, ry: bestRy, kraft: bestK };
}

/**
 * Wie weit die Probe zur Seite schaut, in Hundertstelgrad: die halbe
 * Winkelstreuung der Stufe, ab „experte" abwärts; 0 heißt „nur die Linie".
 *
 * Seit dem 22.09.2026, gemessen: Mit nur einer Probe genau auf der Linie
 * wählten die schwächeren Stufen Schläge, die eine enge Stelle genau treffen —
 * auf k29 den 1,6 E schmalen Schlauch — und mit ihrer Streuung fast nie. Mit
 * drei Proben (nur die Richtung gestreut) blieb der Standard-Bot auf k04 über
 * 100 Saaten 0,05 Schläge hinter dem Plan zurück, mit fünf (Kraft dazu) nicht
 * mehr. Der Genie streut 0,8 Grad; für ihn ist die Linie die Wahrheit, und
 * fünf Proben statt einer wären dort nur Kosten.
 */
function streuBreite(stufe: Botstufe): number {
  const w = STREUUNG[stufe].winkel;
  return w >= 250 ? w / 2 : 0;
}

/* --------------------------------------------------------------------------
 * Power-ups (Fun-Modus, seit dem 23.09.2026)
 * ----------------------------------------------------------------------- */

/**
 * Kommt ein GEISTERBALL von (ax,ay) nach (bx,by)? Wände zählen nicht, er geht
 * durch sie — Wasser, Portale und Pilze bleiben, was sie sind (siehe
 * `sichtFrei`). Der Rahmen kann nicht im Weg sein: Beide Punkte liegen auf
 * der Bahn.
 */
function geistLinieFrei(karte: Karte, ax: number, ay: number, bx: number, by: number, ballR: number): boolean {
  const strahl = segment(ax, ay, bx, by);
  for (let i = 0; i < karte.zonen.length; i += 1) {
    const zone = karte.zonen[i];
    if (zone.art === 'wasser' || zone.art === 'portal') {
      if (kreuztFlaeche(zone, strahl)) return false;
    } else if (zone.art === 'bumper') {
      const grenze = zone.r + ballR;
      if (abstandQuadrat(strahl, zone.x, zone.y) < grenze * grenze) return false;
    }
  }
  // Golf neu: Durch Mauern geht er, eine Stufe hinauf nicht (physik.ts, `wandKontakteHoch`).
  if (karte.hoehen !== undefined && stufeImWeg(karte, ax, ay, bx, by, ballR)) return false;
  return true;
}

/** Wie `geistLinieFrei`, nach außen gereicht für die Fähigkeiten der Bots (bot-stoer.ts). */
export function geistWegFrei(karte: Karte, ax: number, ay: number, bx: number, by: number, ballR: number): boolean {
  return geistLinieFrei(karte, ax, ay, bx, by, ballR);
}

/** Wie weit ein Geisterball höchstens aufs Loch geschickt wird, in E — siehe `GEIST_ANTEIL`. */
export function geistReichweite(): number {
  return maximaleRollweite() * GEIST_ANTEIL;
}

/**
 * Wie weit der Bot einen Geisterball höchstens aufs Loch schickt: vier
 * Fünftel der größten Rollweite — weiter reicht ein Schlag nur mit voller
 * Kraft, und die trifft keinen Punkt mehr genau.
 */
const GEIST_ANTEIL = 0.8;

/**
 * Wie viel schlechter (in Rasterschritten) das Ziel eines Umwegs über ein Feld
 * sein darf. Sechs, nicht zwei: Das Wegfeld geht nur in vier Richtungen, zwei
 * Einheiten seitlich neben dem alten Ziel kosten dort schon vier Schritte,
 * auch wenn der Weg zum Loch in Wahrheit kaum länger ist.
 */
const UMWEG_SCHRITTE = 6;
/** Wie weit ein Feld höchstens neben der geplanten Linie liegt, in E. */
const UMWEG_QUER = 2.5;

/**
 * Liegt ein freies Feld so nah am geplanten Weg, dass der Bot es mitnimmt?
 *
 * „Auf dem Weg" heißt hier: Der Bot schlägt statt auf (zx,zy) so weit wie
 * geplant, aber genau durch die Mitte des Feldes — und nimmt das nur, wenn
 * der neue Endpunkt frei in Sicht liegt und im Wegfeld höchstens
 * `UMWEG_SCHRITTE` weiter vom Loch als der alte. Ein Feld hinter dem Ziel
 * oder quer über die Bahn holt er nicht: Das kostet einen Schlag, und kein
 * Power-up bringt einen ganzen zurück. Liefert den neuen Zielpunkt oder
 * `null`.
 */
export function umwegUeberFeld(
  z: Partiezustand,
  sitz: number,
  karte: Karte,
  b: Ball,
  zx: number,
  zy: number,
  ballR: number,
): { x: number; y: number } | null {
  const felder = felderVon(z.aktuell.mod);
  if (felder.length === 0) return null;
  const dx = zx - b.x;
  const dy = zy - b.y;
  const d = betrag(dx, dy);
  if (d < 1) return null;
  const feld = wegfeld(karte, z.botStufe !== 'anfaenger', ballR);
  const zielZelle = freieZelleBei(feld, zx, zy);
  if (zielZelle < 0 || feld.entfernung[zielZelle] < 0) return null;
  let bestWeg = feld.entfernung[zielZelle] + UMWEG_SCHRITTE;
  let beste: { x: number; y: number } | null = null;
  for (let i = 0; i < felder.length; i += 1) {
    if (feldWeg(z.aktuell.felderWeg, i)) continue;
    // Ein Störfeld, das er nicht aufnehmen darf (er führt, oder er hatte
    // seinen schon), wäre ein Umweg für nichts (stoerschlag.ts).
    if (istStoerart(felder[i].powerup) && !darfStoerAufnehmen(z, sitz)) continue;
    const fx = felder[i].x - b.x;
    const fy = felder[i].y - b.y;
    const df = betrag(fx, fy);
    if (df < 0.5 || df > d - 0.5) continue;
    const quer = (fx * dy - fy * dx) / d;
    if (quer > UMWEG_QUER || quer < -UMWEG_QUER) continue;
    const r = normiere(fx, fy);
    const ex = b.x + r.x * d;
    const ey = b.y + r.y * d;
    if (!sichtFrei(karte, b.x, b.y, ex, ey, null, ballR)) continue;
    const c = freieZelleBei(feld, ex, ey);
    if (c < 0 || feld.entfernung[c] < 0 || feld.entfernung[c] > bestWeg) continue;
    bestWeg = feld.entfernung[c];
    beste = { x: ex, y: ey };
  }
  return beste;
}

/**
 * Golf neu: Liegt eine Kiste so nah am geplanten Weg, dass der Bot sie
 * mitnimmt? Dieselbe Regel wie `umwegUeberFeld` für die gewürfelten Felder —
 * genau durch die Kiste, so weit wie geplant, und nur, wenn der neue
 * Endpunkt frei in Sicht liegt und kaum weiter vom Loch. Nur mit leerer
 * Hand: Mit voller rollte er über die Kiste hinweg (faehigkeit.ts).
 */
export function umwegUeberKiste(
  z: Partiezustand,
  karte: Karte,
  b: Ball,
  zx: number,
  zy: number,
  ballR: number,
): { x: number; y: number } | null {
  const kisten = karte.kisten;
  if (kisten === undefined || z.aktuell.kistenBis === undefined || b.hand !== null) return null;
  const dx = zx - b.x;
  const dy = zy - b.y;
  const d = betrag(dx, dy);
  if (d < 1) return null;
  const feld = wegfeld(karte, z.botStufe !== 'anfaenger', ballR);
  const zielZelle = freieZelleBei(feld, zx, zy);
  if (zielZelle < 0 || feld.entfernung[zielZelle] < 0) return null;
  let bestWeg = feld.entfernung[zielZelle] + UMWEG_SCHRITTE;
  let beste: { x: number; y: number } | null = null;
  for (let i = 0; i < kisten.length; i += 1) {
    if (!kisteDa(z, i)) continue;
    const fx = kisten[i][0] - b.x;
    const fy = kisten[i][1] - b.y;
    const df = betrag(fx, fy);
    if (df < 0.5 || df > d - 0.5) continue;
    const quer = (fx * dy - fy * dx) / d;
    if (quer > UMWEG_QUER || quer < -UMWEG_QUER) continue;
    const r = normiere(fx, fy);
    const ex = b.x + r.x * d;
    const ey = b.y + r.y * d;
    if (!sichtFrei(karte, b.x, b.y, ex, ey, null, ballR)) continue;
    const c = freieZelleBei(feld, ex, ey);
    if (c < 0 || feld.entfernung[c] < 0 || feld.entfernung[c] > bestWeg) continue;
    bestWeg = feld.entfernung[c];
    beste = { x: ex, y: ey };
  }
  return beste;
}

/*
 * Der Umweg zu einem STÖRFELD (Fun-Modus, seit dem 23.09.2026, Version 10).
 *
 * Anlass (#222, golf-stoerprobe.ts): Bots lösten etwa in jedem 15. bis 30.
 * Loch einen Störschlag aus. Je Loch lag gut ein Störfeld, eingesammelt
 * wurden 10–22 % davon, weil der Bot nur mitnahm, was genau auf seiner Linie
 * lag (`umwegUeberFeld`). Wer ein Störfeld aufnehmen darf, liegt aber zurück —
 * und für genau den sind die Störschläge gebaut (Gummiband, stoerschlag.ts).
 * Ihm ist ein Feld einen kleinen Umweg wert:
 *
 *   - seitlich bis `STOER_QUER` plus `STOER_WINKEL` mal die Strecke bis zum
 *     Feld neben der geplanten Linie, statt fest `UMWEG_QUER`,
 *   - auch HINTER dem geplanten Ziel, solange der Schlag es noch sicher
 *     erreicht (vier Fünftel der Rollweite, wie `GEIST_ANTEIL`),
 *   - der Endpunkt im Wegfeld bis `STOER_SCHRITTE` weiter vom Loch statt
 *     `UMWEG_SCHRITTE`. Geprüft wird ein Schlag so lang wie geplant und,
 *     wenn der verdeckt ist oder zu viel kostet, einer, der einen Schritt
 *     hinter dem Feld endet,
 *   - auch mit Turbo, Magnet oder Geist in der Hand: Die wirken mit genau
 *     diesem Schlag und sind danach aus dem Halt (`wendeSchlagAn`) — frei,
 *     wenn der Ball über das Feld rollt. Nicht mit einem Schild (es würde
 *     ersetzt) und nicht mit einem Störschlag (er hat ja schon einen),
 *   - nur, solange ein Führender das Loch noch spielt: Die Bots zielen nur
 *     auf Führende (bot-stoer.ts), danach wäre der Umweg für nichts.
 *
 * Gewöhnliche Felder behandelt weiter `umwegUeberFeld`, Zeile für Zeile wie
 * vorher. Die Zahlen sind gemessen (golf-stoerprobe.ts, 500 Saaten je Stufe):
 * Jeder Umweg kostet den, der ohnehin zurückliegt, und das macht den Abstand
 * zwischen Erstem und Letztem GRÖSSER — genau gegen das Gummiband. Weiter
 * gefasst (24 Schritte, 45 Grad, dazu lange Putts über ein Feld) fielen mehr
 * Störschläge, aber der Abstand lag in allen vier Stufen höher. Mit diesen
 * Zahlen kosten die Umwege keine Stufe mehr als 0,01 Schläge je Ball und Loch
 * (Spalte „nur Umweg").
 */
const STOER_QUER = 4;
const STOER_WINKEL = 0.75;
const STOER_SCHRITTE = 16;

/** Spielt noch ein Führender (außer diesem Sitz) dieses Loch? */
export function fuehrerImSpiel(z: Partiezustand, sitz: number): boolean {
  for (let s = 0; s < z.baelle.length; s += 1) {
    if (s === sitz || !fuehrt(z, s)) continue;
    const t = z.baelle[s];
    if (t.dabei && !t.eingelocht && t.fertigTakt === -1) return true;
  }
  return false;
}

/** Wie `umwegUeberFeld`, nur für Störfelder und großzügiger — siehe oben. Exportiert für die Tests. */
export function umwegZuStoerfeld(
  z: Partiezustand,
  sitz: number,
  karte: Karte,
  b: Ball,
  zx: number,
  zy: number,
  ballR: number,
): { x: number; y: number } | null {
  const felder = felderVon(z.aktuell.mod);
  if (felder.length === 0) return null;
  if (b.halt !== null && EINSATZ[b.halt] !== 'schlag') return null;
  if (!darfStoerAufnehmen(z, sitz) || !fuehrerImSpiel(z, sitz)) return null;
  const dx = zx - b.x;
  const dy = zy - b.y;
  const d = betrag(dx, dy);
  if (d < 1) return null;
  const feld = wegfeld(karte, z.botStufe !== 'anfaenger', ballR);
  const zielZelle = freieZelleBei(feld, zx, zy);
  if (zielZelle < 0 || feld.entfernung[zielZelle] < 0) return null;
  const weitest = maximaleRollweite() * GEIST_ANTEIL;
  let bestWeg = feld.entfernung[zielZelle] + STOER_SCHRITTE;
  let beste: { x: number; y: number } | null = null;
  for (let i = 0; i < felder.length; i += 1) {
    if (feldWeg(z.aktuell.felderWeg, i) || !istStoerart(felder[i].powerup)) continue;
    const fx = felder[i].x - b.x;
    const fy = felder[i].y - b.y;
    const df = betrag(fx, fy);
    if (df < 0.5 || df + 1 > weitest) continue;
    // Vor dem Ball, nicht seitlich hinter ihm.
    const laengs = (fx * dx + fy * dy) / d;
    if (laengs < 0.5) continue;
    const quer = (fx * dy - fy * dx) / d;
    const querGrenze = STOER_QUER + laengs * STOER_WINKEL;
    if (quer > querGrenze || quer < -querGrenze) continue;
    const r = normiere(fx, fy);
    // Erst so lang wie geplant (mindestens einen Schritt über das Feld
    // hinaus, sonst bliebe der Ball am Rand davor liegen), dann kurz dahinter.
    const kurz = df + 1;
    const voll = kurz > d ? kurz : d;
    for (let v = 0; v < 2; v += 1) {
      const lang = v === 0 ? voll : kurz;
      if (v === 1 && kurz >= voll) break;
      const ex = b.x + r.x * lang;
      const ey = b.y + r.y * lang;
      if (ex < 0 || ey < 0 || ex > karte.breite || ey > karte.hoehe) continue;
      if (!sichtFrei(karte, b.x, b.y, ex, ey, null, ballR)) continue;
      const c = freieZelleBei(feld, ex, ey);
      if (c < 0 || feld.entfernung[c] < 0 || feld.entfernung[c] > bestWeg) continue;
      bestWeg = feld.entfernung[c];
      beste = { x: ex, y: ey };
      break;
    }
  }
  return beste;
}

/*
 * Für die Störschläge der Bots (bot-stoer.ts): Wege und Weiten, die der Bot
 * ohnehin rechnet, hier nach außen gereicht statt ein zweites Mal gebaut.
 */

/** Weg von (x,y) zum Loch in E über das Wegfeld, oder -1, wenn es keinen gibt. */
export function wegZumLoch(karte: Karte, kundig: boolean, ballR: number, x: number, y: number): number {
  const feld = wegfeld(karte, kundig, ballR);
  const c = freieZelleBei(feld, x, y);
  if (c < 0 || feld.entfernung[c] < 0) return -1;
  return feld.entfernung[c] * RASTER;
}

/**
 * Der Punkt `schritte` Rasterschritte weiter auf dem Weg zum Loch — endet der
 * Weg früher (am Loch, an einem Portal), sein letzter Punkt. `null`, wenn es
 * von hier keinen Weg gibt oder schon kein Schritt mehr geht.
 */
export function wegVoraus(
  karte: Karte,
  kundig: boolean,
  ballR: number,
  x: number,
  y: number,
  schritte: number,
): { x: number; y: number } | null {
  const feld = wegfeld(karte, kundig, ballR);
  let c = freieZelleBei(feld, x, y);
  if (c < 0 || feld.entfernung[c] < 0) return null;
  let n = 0;
  for (; n < schritte; n += 1) {
    const weiter = abstieg(feld, c);
    if (weiter < 0) break;
    c = weiter;
  }
  if (n === 0) return null;
  return { x: zelleX(feld, c), y: zelleY(feld, c) };
}

/** Wie weit ein Ball mit Anfangstempo `v` (E/s) auf freiem Rasen rollt — aus derselben Tabelle wie `kraftFuerDistanz`. */
export function weiteBeiTempo(v: number): number {
  const t = tabelle();
  let k = (v / V_MAX) * TABELLE_STUFEN;
  if (k <= 0) return 0;
  if (k >= TABELLE_STUFEN) return t[TABELLE_STUFEN];
  const lo = Math.floor(k);
  k -= lo;
  return t[lo] + (t[lo + 1] - t[lo]) * k;
}

/* --------------------------------------------------------------------------
 * Entscheidung
 * ----------------------------------------------------------------------- */

export interface Botschlag {
  rx: number;
  ry: number;
  kraft: number;
}

/**
 * Wie lange der Bot vor einem Schlag nachdenkt, in Takten.
 *
 * In der Immunphase zweimal ziehen und das Größere nehmen: Am Abschlag liegen
 * alle Bälle gleichzeitig still, und ohne die zweite Ziehung liegen die
 * Startschläge dichter beieinander, als es aussehen soll.
 */
export function zieheDenkzeit(
  zufall: number,
  immunphase: boolean,
): { takte: number; zufall: number } {
  const a = ganzzahl(zufall, 20, 45);
  if (!immunphase) return { takte: a.wert, zufall: a.zustand };
  const b = ganzzahl(a.zustand, 20, 45);
  return { takte: a.wert > b.wert ? a.wert : b.wert, zufall: b.zustand };
}

/**
 * Der Schlag eines Bots — oder `null`, wenn er nichts findet.
 *
 * Gibt den Zufallszustand mit zurück, statt ihn zu verstecken: Er gehört in
 * den Partiezustand, sonst überlebt er das Rückspulen nicht. Das ist die eine
 * Abweichung von der Signatur in der Spezifikation, und sie ist notwendig.
 */
export function botEntscheidung(
  z: Partiezustand,
  sitz: number,
  karte: Karte,
  zufall: number,
): { schlag: Botschlag | null; zufall: number } {
  const b = z.baelle[sitz];
  const lochX = karte.loch[0];
  const lochY = karte.loch[1];
  const zumLoch = betrag(lochX - b.x, lochY - b.y);
  // Die Physik DIESES Lochs — im klassischen Modus `KLASSISCHE_WERTE`, und dann
  // ist jede Zeile unten dieselbe wie vor dem Fun-Modus.
  const p = physikwerte(z.aktuell.mod, karte);
  const ballR = planRadius(p);
  /*
   * Was der Ball hält, wirkt mit genau diesem Schlag (Fun-Modus, powerup.ts),
   * also plant der Bot damit: mit Turbo die größere Höchstkraft und den
   * halben Zeitschritt, mit dem die Physik den Turbo-Ball rechnet, dazu der
   * weitere Blick die Kette entlang; mit dem Geisterball gerade durch die
   * Wand, wenn das Loch verbaut ist. Magnet und Schild ändern nichts am
   * Plan — der Magnet hilft von selbst, das Schild wartet.
   */
  const halt = b.halt;
  const turbo = halt === 'turbo';
  const pPlan = turbo ? turboWerte(p) : p;
  const vmax = turbo ? V_MAX * TURBO_FAKTOR : V_MAX;

  let zielX = lochX;
  let zielY = lochY;
  let aufsLoch = false;
  let insPortal = false;

  if (zumLoch < 12 && sichtFrei(karte, b.x, b.y, lochX, lochY, null, ballR)) {
    aufsLoch = true;
  } else if (
    halt === 'geist' &&
    zumLoch < maximaleRollweite() * GEIST_ANTEIL &&
    geistLinieFrei(karte, b.x, b.y, lochX, lochY, ballR)
  ) {
    aufsLoch = true;
  } else {
    const feld = wegfeld(karte, z.botStufe !== 'anfaenger', ballR);
    const start = freieZelleBei(feld, b.x, b.y);
    let gefunden = false;
    if (start >= 0 && feld.entfernung[start] >= 0) {
      // Erst die Kette ablaufen, ganz ohne Sichtprüfung — ein Abstieg im
      // Entfernungsfeld kostet vier Feldzugriffe.
      const kette: number[] = [];
      let c = start;
      // Der Anfänger schaut auch mit Turbo nicht weiter: Mit ±12 Grad trifft er
      // den fernen Kettenpunkt seltener, als er gewinnt (Probe, 20 Saaten).
      const kettenLaenge = turbo && z.botStufe !== 'anfaenger' ? MAX_KETTE_TURBO : MAX_KETTE;
      for (let i = 0; i < kettenLaenge; i += 1) {
        const n = abstieg(feld, c);
        if (n < 0) break;
        kette.push(n);
        c = n;
        // Am Portal endet die Kette — `abstieg` liefert dort -1, der nächste
        // Durchlauf bricht ab.
      }
      /*
       * Den letzten noch sichtbaren Kettenpunkt BINÄR suchen statt die Kette
       * Punkt für Punkt abzulaufen.
       *
       * Sichtbarkeit ist entlang der Kette praktisch immer eine Vorsilbe: Was
       * nah liegt, sieht man; hinter der Ecke nicht mehr. Aus bis zu 50
       * Kreis-Raycasts werden so sechs — und genau diese Raycasts waren in der
       * Messung die Spitze im 99. Perzentil, weil alle acht Bots im selben
       * Takt denken können.
       */
      /*
       * Endet die Kette an einem Portal, ist GENAU DIESES Portal das Ziel und
       * damit kein Hindernis — jedes andere bleibt eines (siehe `sichtFrei`).
       */
      let zielPortal: Zone | null = null;
      if (kette.length > 0) {
        const letzte = kette[kette.length - 1];
        if (feld.portalZu[letzte] >= 0) {
          zielPortal = portalAn(karte, zelleX(feld, letzte), zelleY(feld, letzte));
        }
      }
      let lo = -1;
      let hi = kette.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        const px = zelleX(feld, kette[m]);
        const py = zelleY(feld, kette[m]);
        if (sichtFrei(karte, b.x, b.y, px, py, zielPortal, ballR)) lo = m;
        else hi = m - 1;
      }
      // Golf neu: An einer Bahn mit Höhe ist der letzte sichtbare Punkt nicht immer ein Ziel.
      if (karte.hoehen !== undefined && kette.length > 0) {
        lo = zielImGelaende(karte.hoehen, feld, kette, lo, b.x, b.y, schwerkraftVon(z.aktuell.mod));
      }
      if (lo >= 0) {
        zielX = zelleX(feld, kette[lo]);
        zielY = zelleY(feld, kette[lo]);
        gefunden = true;
        // Der letzte sichtbare Punkt ist die Portalzelle selbst: Dann in die
        // MITTE des Portals, nicht auf die Rastermitte am Rand der Scheibe —
        // und mit Tempo, damit der Ball am Ausgang herausrollt (siehe
        // `PORTAL_TEMPO`). Die Mitte liegt höchstens einen Portalradius neben
        // der geprüften Zelle; ist sie doch verdeckt, bleibt die Zelle.
        if (zielPortal !== null && lo === kette.length - 1) {
          insPortal = true;
          if (sichtFrei(karte, b.x, b.y, zielPortal.x, zielPortal.y, zielPortal, ballR)) {
            zielX = zielPortal.x;
            zielY = zielPortal.y;
          }
        }
      } else if (kette.length > 0) {
        /*
         * Ein Weg, aber kein einziger Punkt davon in Sicht: Das passiert dem
         * Ball an einer Wasserkante. Er liegt dort einen Ballradius vom Wasser
         * entfernt, und damit läuft JEDE Linie von ihm aus näher am Wasser
         * vorbei, als `sichtFrei` durchgehen lässt.
         *
         * Blind aufs Loch zu halten ist hier das Schlechteste, was er tun
         * kann: Auf `k37-portalkarussell` liegt zwischen Sandbrücke und Loch
         * der ganze Graben — der Bot hat sich so bis zum Schlaglimit ins
         * Wasser gespielt. Also den Weg entlang, auch ungesehen; der erste
         * Kettenpunkt, der weit genug weg liegt, um eine Richtung zu geben.
         */
        let i = 0;
        while (
          i < kette.length - 1 &&
          betrag(zelleX(feld, kette[i]) - b.x, zelleY(feld, kette[i]) - b.y) < 1
        ) {
          i += 1;
        }
        zielX = zelleX(feld, kette[i]);
        zielY = zelleY(feld, kette[i]);
        gefunden = true;
      }
      // Endet die Kette am Loch und liegt es frei, wird direkt eingelocht statt
      // auf die Rastermitte daneben zu spielen.
      if (gefunden && betrag(zielX - lochX, zielY - lochY) < 1 && sichtFrei(karte, b.x, b.y, lochX, lochY, null, ballR)) {
        aufsLoch = true;
      }
    }
    if (!gefunden && !aufsLoch) {
      // Kein Weg gefunden (eingeklemmt, Karte kaputt): trotzdem Richtung Loch,
      // ein Schlag bringt den Ball zumindest von der Stelle.
      aufsLoch = true;
    }
  }

  if (aufsLoch) {
    zielX = lochX;
    zielY = lochY;
  } else if (!insPortal) {
    // Wer zurückliegt, holt ein Störfeld auch mit einem kleinen Umweg
    // (`umwegZuStoerfeld`). Sonst nimmt er ein Feld am Weg mit — nur mit
    // leerer Hand, sonst tauschte er.
    let umweg = umwegZuStoerfeld(z, sitz, karte, b, zielX, zielY, ballR);
    if (umweg === null && halt === null) umweg = umwegUeberFeld(z, sitz, karte, b, zielX, zielY, ballR);
    // Golf neu: an einer Bahn mit Kisten stattdessen eine Kiste am Weg, mit leerer Hand.
    if (umweg === null && z.aktuell.kistenBis !== undefined) umweg = umwegUeberKiste(z, karte, b, zielX, zielY, ballR);
    if (umweg !== null) {
      zielX = umweg.x;
      zielY = umweg.y;
    }
  }

  let dx = zielX - b.x;
  let dy = zielY - b.y;
  let d = betrag(dx, dy);
  if (d < 0.3) {
    // Ziel praktisch unter dem Ball: aufs Loch halten, sonst würde `normiere`
    // eine willkürliche Richtung liefern.
    dx = lochX - b.x;
    dy = lochY - b.y;
    d = betrag(dx, dy);
    if (d < 0.3) return { schlag: null, zufall };
  }

  const richtung = normiere(dx, dy);
  // Aufs Loch ein Stück über das Ziel hinaus: Ein Schlag, der genau am Loch
  // ausrollt, bleibt in der Hälfte der Fälle einen Zentimeter davor liegen.
  const plan = aufsLoch ? d + 0.35 : d;
  const tempo = insPortal ? PORTAL_TEMPO : 0;
  let schlagRx = richtung.x;
  let schlagRy = richtung.y;
  let kraftRein: number;
  // Golf neu: An einer Bahn mit Höhe rechnet der Plan den Hang mit — bergauf
  // mehr Kraft, am Querhang vorhalten, auf demselben Weg wie gegen den Wind.
  const hoch = hatHoehe(karte);
  if (p.windStaerke > 0 || hoch) {
    // Im Wind hält der Bot quer vor und rechnet die Kraft mit Rücken- oder
    // Gegenwind (Fun-Modus, siehe `zielImWind`). Ohne das trüge der Wind
    // jeden Putt um eine halbe Einheit am Loch vorbei.
    const g = hoch ? schwerkraftVon(z.aktuell.mod) : 0;
    const imWind = zielImWind(karte, pPlan, b.x, b.y, richtung.x, richtung.y, plan, tempo, vmax, g);
    schlagRx = imWind.rx;
    schlagRy = imWind.ry;
    kraftRein = imWind.kraft;
  } else {
    kraftRein = kraftFuerStrecke(karte, b.x, b.y, richtung.x, richtung.y, plan, tempo, pPlan, vmax);
  }

  // Liegt eine Zone am Weg, die der Plan nicht kennt, entscheiden
  // Probeschläge (siehe `PROBE_ARTEN`). Die Streuung kommt danach — der Bot
  // wählt den Schlag, den er meint, und verzieht ihn dann wie jeder andere.
  let kraftPlan = kraftRein;
  //
  // Der Anfänger probt nicht. Gemessen am 22.09.2026 über 100 Saaten: Mit
  // Probeschlägen spielte er auf k12, k22 und k34 um 0,06 bis 0,09 Schläge
  // SCHLECHTER, während der Experte auf k12 von 2,61 auf 2,00 fiel. Bei ±12
  // Grad und ±20 % Kraft trifft er die engere Linie, die die Probe findet,
  // seltener als die grobe — und dass ein Anfänger die Zonen nicht liest,
  // ist ohnehin, was man von ihm erwartet.
  //
  // Golf neu: An einer Bahn mit Höhe probt er IMMER. Der Plan kennt den Hang,
  // aber weder Stufen noch Flüge noch die Landung dahinter — ob der Ball oben
  // bleibt, von der Kante fällt oder die Rampe wieder herunterrollt, zeigt
  // nur die echte Physik.
  if (z.botStufe !== 'anfaenger' && (hoch || probeNoetig(karte, b.x, b.y, richtung.x, richtung.y, plan, ballR))) {
    const wahl = besterProbeschlag(z, sitz, karte, schlagRx, schlagRy, kraftRein);
    schlagRx = wahl.rx;
    schlagRy = wahl.ry;
    kraftPlan = wahl.kraft;
  }

  const streu = STREUUNG[z.botStufe];
  const w = ganzzahl(zufall, -streu.winkel, streu.winkel);
  const k = bruch(w.zustand, -streu.kraft, streu.kraft);
  const gedreht = dreheHundertstel(schlagRx, schlagRy, w.wert);
  let kraft = kraftPlan * (1 + k.wert);
  if (kraft < KRAFT_MIN) kraft = KRAFT_MIN;
  else if (kraft > 1) kraft = 1;

  return {
    schlag: { rx: gedreht.x, ry: gedreht.y, kraft },
    zufall: k.zustand,
  };
}

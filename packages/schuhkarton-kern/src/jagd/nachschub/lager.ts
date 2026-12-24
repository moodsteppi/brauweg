/**
 * Das Lager und alles, was lose herumliegt.
 *
 * Entscheidet, WAS kommt; WIE es kommt, entscheiden die vier Wege. Dazu führt es die losen Teile: fallen, liegen, blinken und
 * verschwinden, aufheben und ablegen.
 *
 * Für andere Regelteile:
 * - naechstesTeil(), ziehe(): was als Nächstes über einen Weg kommt. Gezogen ist noch nicht gekommen, das meldet der Weg mit
 *   nachschubKam(), sobald das Teil da ist.
 * - wirfAb(): legt ein Teil in die Arena, aber nie dorthin, wo niemand hinkommt (Sims, Glas, Automat, Schreibtisch).
 * - aufheben(), ablegen(): Taschen und Hände. imTempo(): eine Wartezeit, im Endspurt kürzer.
 *
 * Aktionen: { art: 'tun', an: true } hebt ein großes Teil auf oder legt das getragene ab. Steht in der Reihenfolge der
 *   Aktionen ganz hinten, bekommt also nur, was sonst niemand wollte. Kleine Teile und Knöpfe nimmt schritt() beim
 *   Drüberlaufen.
 * Schreibt: teile (vy, y, liegt, seit, entfernen), Mensch.tasche/haende/knoepfe. nachschub.lager schreibt nachschubKam().
 * Meldet: teilGenommen, teilAbgelegt. Zahlen: TEIL, LAGER.
 *
 * Teile mit `wagen` führt zug.ts; hier werden sie nur aufgehoben.
 */
import { INNEN, KNOPF_PLAETZE, RAND, flaecheUnter, hoeheAuf, istFrei, klemme } from '../arena.js';
import { wirdGefuehrt } from '../bewegung.js';
import type { Aktion, Flaeche, Kontext, Mensch, NachschubWeg, Punkt3, RegelteilFabrik, Teil, TeilArt, Teilsicht, Welt } from '../typen.js';
import { beweglicheFlaechen, entferneTeil, legeTeil, menschAnSitz } from '../welt.js';
import { BAUWERK, KLAPPE, LAGER, MENSCH, RUNDE, TEIL, istGross, istKlein } from '../werte.js';

/** Fehlt einer Baustelle genau ein Teil, kommt es so viel leichter. Gehört nach LAGER in werte.ts, dort fehlt die Zahl noch. */
export const VORAUSSCHAU = 3;
/** Spiel für die Rundung beim Vergleichen von Zeiten und Höhen. */
const EPS = 1e-6;

// ---------------------------------------------------------------- Was kommt

/** Eine Wartezeit des Nachschubs; im Endspurt geht alles so viel schneller, wie RUNDE.endspurtFaktor sagt. */
export const imTempo = (welt: Welt, sekunden: number): number => sekunden / (welt.uhr.phase === 'endspurt' ? RUNDE.endspurtFaktor : 1);

/** Knöpfe zählen nicht: Sie sind Währung, und der Automat hält ihre Zahl selbst klein. */
const zaehltAlsLose = (t: Teil): boolean => t.art !== 'knopf';
/** Wie viel noch hineinpasst, samt dem, was schon auf dem Weg ist: Ein volles Päckchen liegt gleich auch am Boden. */
function platz(welt: Welt): number {
  const { klappen, automat } = welt.nachschub;
  return TEIL.hoechstensLose - welt.teile.filter(zaehltAlsLose).length - klappen.reduce((n, k) => n + k.teile.length, 0) - (automat.arbeitet ? 1 : 0);
}

/** Was so lange nicht kam, dass es bis zum nächsten Päckchen zu spät wäre; das Älteste zuerst. */
function ueberfaellig(welt: Welt): TeilArt[] {
  const { gekommenUm } = welt.nachschub.lager, um = (art: TeilArt): number => gekommenUm[art] ?? 0;
  return LAGER.dringend.filter((art) => welt.zeit + KLAPPE.alle - um(art) > LAGER.hoechstensWarten + EPS).sort((a, b) => um(a) - um(b));
}

/** Was einer offenen Baustelle als Einziges fehlt, wenn alle hineinlegen, was sie bei sich haben. */
function letzteFehlende(welt: Welt): Set<TeilArt> {
  const dabei = welt.menschen.flatMap((f): TeilArt[] => [...f.tasche, ...(f.haende ? [f.haende] : [])]);
  const letzte = new Set<TeilArt>();
  for (const b of welt.baustellen) {
    const fehlt = (Object.entries(BAUWERK[b.art].teile) as [TeilArt, number][])
      .flatMap(([art, n]) => Array.from({ length: Math.max(0, n - (b.drin[art] ?? 0) - dabei.filter((d) => d === art).length) }, () => art));
    if (fehlt.length === 1) letzte.add(fehlt[0]!);
  }
  return letzte;
}

/**
 * Womit gerade zu rechnen ist, als Anteile von 1. `vorher` kommt nicht noch einmal. Weil jede Stufe mindestens vier Arten hat,
 * bleiben immer drei übrig: Die Vorausschau macht ein Teil wahrscheinlich, aber nie sicher.
 */
export function chancen(welt: Welt, vorher?: TeilArt): Map<TeilArt, number> {
  const letzte = letzteFehlende(welt);
  const arten = LAGER.stufen.filter((s) => welt.zeit >= s.ab - EPS).flatMap((s) => s.teile).filter((art) => art !== vorher);
  const gewicht = (art: TeilArt): number => (letzte.has(art) ? VORAUSSCHAU : 1);
  const summe = arten.reduce((n, art) => n + gewicht(art), 0);
  return new Map(arten.map((art) => [art, gewicht(art) / summe]));
}

/**
 * Zieht bis zu `anzahl` Teile für einen Weg, nie zweimal hintereinander dasselbe. Weniger oder nichts, wenn die Arena voll ist.
 *
 * Überfälliges geht vor, auch in eine volle Arena (dann weicht das Älteste): Eine Arena voller Klammern hilft niemandem. Das gilt
 * nur für Klappe und Zug, die sofort liefern. Beim Automaten ist nur das Angebot gezogen, und in der Tasche des Alien läge das
 * Brett womöglich bis zum Schluss.
 *
 * `vorher` ist, was über diesen Weg zuletzt kam; tasche.ts nennt stattdessen, was dort als Letztes wartet.
 */
export function ziehe(k: Kontext, weg: NachschubWeg, anzahl: number, vorher: TeilArt | undefined = k.welt.nachschub.lager.zuletzt[weg]): TeilArt[] {
  const { welt } = k, gezogen: TeilArt[] = [], frei = weg === 'tasche' ? Infinity : platz(welt);
  const muss = weg === 'klappe' || weg === 'zug' ? ueberfaellig(welt) : [];
  while (gezogen.length < anzahl) {
    const offen = muss.filter((art) => !gezogen.includes(art));
    if (offen.length === 0 && gezogen.length >= frei) break;
    const art = offen.find((a) => a !== vorher) ?? wuerfle(chancen(welt, vorher), k.zufall());
    gezogen.push(art);
    vorher = art;
  }
  return gezogen;
}
function wuerfle(aus: Map<TeilArt, number>, wurf: number): TeilArt {
  let letzte: TeilArt | undefined;
  for (const [art, chance] of aus) {
    letzte = art;
    wurf -= chance;
    if (wurf < 0) break;
  }
  return letzte!;
}

/**
 * Zieht das nächste Teil für einen Weg, nach Stufe und Sicherungen. null = gerade nichts, dann kommt über diesen Weg nichts
 * (Arena voll). Zählt noch nicht als gekommen: Das meldet der Weg mit nachschubKam(), sobald das Teil wirklich daliegt.
 */
export const naechstesTeil = (k: Kontext, weg: NachschubWeg): TeilArt | null => ziehe(k, weg, 1)[0] ?? null;

// ---------------------------------------------------------------- Was herumliegt

/** Von Glas und Automat rutscht ein Teil zur Mitte der Arena hin herunter: Dort oben käme niemand daran. */
function rutscheAb(teil: Teil): void {
  const f = flaecheUnter(teil.x, teil.z, teil.y);
  if (!f || !(f.id.startsWith('glas-') || f.id === 'automat')) return;
  teil.x = f.x + (f.x < (INNEN.x0 + INNEN.x1) / 2 ? 1 : -1) * (f.b / 2 + MENSCH.radius);
}

/** Zu viel auf einmal, etwa wenn jemand mit vollen Taschen gefangen wird: Dann weicht, was am längsten liegt. */
function machePlatz(welt: Welt): void {
  const lose = welt.teile.filter(zaehltAlsLose), zuViel = lose.length - TEIL.hoechstensLose;
  if (zuViel <= 0) return;
  // Stabil sortiert: Bei gleichem Alter weicht das mit der kleineren Nummer.
  for (const t of lose.filter((l) => l.wagen === null).sort((a, b) => a.seit - b.seit).slice(0, zuViel)) entferneTeil(welt, t.id);
}

/** Wirft ein Teil in die Arena. Auf dem Sims und dem Schreibtisch wäre es verloren, deshalb fällt es immer davor. Meldet nichts. */
export function wirfAb(welt: Welt, art: TeilArt, ort: Punkt3): Teil {
  const rand = RAND.breite + MENSCH.radius / 2;
  const teil = legeTeil(welt, art, { x: klemme(ort.x, INNEN.x0 + rand, INNEN.x1 - rand), y: ort.y, z: klemme(ort.z, INNEN.z0 + rand, INNEN.z1 - rand) });
  rutscheAb(teil);
  machePlatz(welt);
  return teil;
}

/** Ein Takt für ein loses Teil. Auch was liegt, wird geprüft: Der Wagen fährt weg, die Rampe wird abgerissen, der Korb steigt. */
function falle(teil: Teil, flaechen: readonly Flaeche[], dt: number): void {
  if (!teil.liegt) rutscheAb(teil);
  const boden = flaecheUnter(teil.x, teil.z, teil.y + (teil.liegt ? MENSCH.stufe : 0), flaechen), hoehe = boden ? hoeheAuf(boden, teil.x, teil.z) : 0;
  if (teil.liegt && hoehe >= teil.y - EPS) { teil.y = hoehe; return; }
  teil.liegt = false;
  teil.vy -= MENSCH.schwerkraft * dt;
  if (teil.art === 'ballon') teil.vy = Math.max(teil.vy, -MENSCH.fallBallon);
  teil.y += teil.vy * dt;
  if (teil.y > hoehe) return;
  teil.y = hoehe;
  teil.vy = 0;
  teil.liegt = true;
}

/** Ein Knopf auf seinem Platz wartet, bis ihn jemand holt. Verlorene Knöpfe verschwinden wie alles andere. */
const wartetAufPlatz = (t: Teil): boolean => t.art === 'knopf' && KNOPF_PLAETZE.some((p) => p.x === t.x && p.z === t.z);

function vergiss(welt: Welt): void {
  for (const t of [...welt.teile]) {
    if (!t.liegt || t.wagen !== null) continue;
    if (wartetAufPlatz(t)) t.seit = welt.zeit;
    else if (welt.zeit >= t.seit + TEIL.verschwindetNach - EPS) entferneTeil(welt, t.id);
  }
}

// ---------------------------------------------------------------- Taschen und Hände

const abstand = (f: Mensch, t: Teil): number => Math.hypot(f.x - t.x, f.z - t.z);
const inReichweite = (f: Mensch, t: Teil, weit: number): boolean => abstand(f, t) <= weit && Math.abs(f.y - t.y) <= TEIL.reichweiteHoehe;
const kannZugreifen = (f: Mensch): boolean => f.ort === 'arena' && !wirdGefuehrt(f) && f.benommen <= 0;
/** Ist in Tasche, Hand oder Knopfbeutel noch Platz für diese Art? */
export const hatPlatzFuer = (f: Mensch, art: TeilArt): boolean =>
  art === 'knopf' ? f.knoepfe < TEIL.hoechstensKnoepfe : istKlein(art) ? f.tasche.length < TEIL.taschenplaetze : f.haende === null;

/** Nimmt ein loses Teil an sich, auch vom fahrenden Wagen. false = kein Platz dafür. Die Reichweite prüft der Aufrufer. */
export function aufheben(k: Kontext, f: Mensch, teil: Teil): boolean {
  const { art } = teil;
  if (!hatPlatzFuer(f, art) || !entferneTeil(k.welt, teil.id)) return false;
  if (art === 'knopf') f.knoepfe++;
  else if (istGross(art)) f.haende = art;
  else f.tasche.push(art);
  k.melde({ art: 'teilGenommen', mensch: f.id, teil: art, x: teil.x, y: teil.y, z: teil.z });
  return true;
}

/** Legt das große Teil vor die Füße; ist dort kein ebener Boden, dann genau hier. Beim Klettern fällt es herunter. */
export function ablegen(k: Kontext, f: Mensch): boolean {
  const art = f.haende;
  if (!art) return false;
  const flaechen = beweglicheFlaechen(k.welt), weit = 2 * MENSCH.radius;
  const vorn = { x: f.x + Math.sin(f.winkel) * weit, y: f.y, z: f.z + Math.cos(f.winkel) * weit };
  const boden = flaecheUnter(vorn.x, vorn.z, f.y + EPS, flaechen);
  const eben = f.amBoden && boden !== null && Math.abs(hoeheAuf(boden, vorn.x, vorn.z) - f.y) <= EPS && istFrei(vorn.x, vorn.y, vorn.z, flaechen);
  const ort = eben ? vorn : { x: f.x, y: f.y, z: f.z };
  f.haende = null;
  legeTeil(k.welt, art, ort);
  machePlatz(k.welt);
  k.melde({ art: 'teilAbgelegt', teil: art, ...ort });
  return true;
}

function naechster<T>(liste: readonly T[], weit: (t: T) => number): T | undefined {
  return liste.reduce<T | undefined>((bester, t) => (bester === undefined || weit(t) < weit(bester) ? t : bester), undefined);
}

/** Kleines und Knöpfe nimmt, wer am nächsten ist; sonst bekäme bei Gleichzeitigkeit immer die erste Figur alles. */
function sammleKleines(k: Kontext): void {
  const wache = k.welt.menschen.filter(kannZugreifen);
  for (const t of k.welt.teile) {
    if (!t.liegt || istGross(t.art)) continue;
    const f = naechster(wache.filter((m) => inReichweite(m, t, TEIL.reichweite) && hatPlatzFuer(m, t.art)), (m) => abstand(m, t));
    if (f) aufheben(k, f, t);
  }
}

export const lager: RegelteilFabrik = () => {
  return {
    name: 'lager',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, flaechen = beweglicheFlaechen(welt);
      for (const t of welt.teile) if (t.wagen === null) falle(t, flaechen, dt);
      sammleKleines(k);
      vergiss(welt);
      machePlatz(welt);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (aktion.art !== 'tun' || !aktion.an || !f || !kannZugreifen(f)) return false;
      if (f.haende) return ablegen(k, f);
      // Am Seil und im Hochziehen sind beide Hände beschäftigt.
      if (f.klettertAn !== null || f.hochzug) return false;
      const teil = naechster(k.welt.teile.filter((t) => t.liegt && istGross(t.art) && inReichweite(f, t, TEIL.reichweiteTun)), (t) => abstand(f, t));
      return teil !== undefined && aufheben(k, f, teil);
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

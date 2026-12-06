/**
 * Der Bot.
 *
 * Er bekommt NICHTS ausser der gefilterten Sicht (game-api) und sieht damit
 * genau so viel wie ein Mensch. Bei diesem Spiel ist das keine Formalie: Auf
 * dem Partiezustand saehe er den Zettel des Gegners, und ein Bietspiel gegen
 * jemanden, der die Gebote kennt, ist keines.
 *
 * Er gibt seine ganze Runde in EINEM Zug ab — ein Umlauf je Runde, sonst
 * saesse der Mensch vor einem Brett, auf dem waehrend der Bedenkzeit des Bots
 * nichts passiert.
 *
 * Seit dem 06.12.2026 (Gebote-Modell) verteilt er Kacheln statt Felder. Er
 * denkt in Vorhaben — Einnehmen, Erobern, Verteidigen/Verstaerken —, jedes
 * mit Preis und Wert, und nimmt die besten, bis das Kontingent aufgebraucht
 * ist. Was er ueber den Gegner weiss, ist dasselbe wie ein Mensch: wo dessen
 * Rand liegt und wie viele Kacheln er hat. Daraus schaetzt er, wo es eine
 * Kachel mehr braucht.
 *
 * ZUFALL: Ein reines Bietspiel gegen einen Bot, der immer gleich bietet, ist
 * nach drei Partien geloest — man legt einfach eine Kachel mehr, wo er immer
 * eine legt. Deshalb streut er seine Bewertung ein wenig. Der Zufall kommt
 * aus der Sicht selbst (Rundennummer, Sitz, Brett) und damit mittelbar aus
 * der Saat der Partie: Dieselbe Partie ergibt denselben Bot (Grundsatz 1),
 * zwei Partien ergeben verschiedene.
 *
 * Seit der zweiten Regelrunde (06.12.2026, abends) nutzt er auch die neuen
 * Wege: KETTE (ein freies Feld hinter einem, das er einnimmt — aber nur, wo
 * das vordere Feld nicht strittig ist, sonst sind die Kacheln dahinter
 * verschenkt), BRUECKENBAU (eine Kachel auf einen Fluss, wenn die zweite
 * nicht mehr in die Runde passt; der Preis in der Sicht kennt den eigenen
 * Fortschritt) und UEBERSCHUSS (eine Kachel mehr auf ein freies Feld fern
 * vom Gegner macht es sofort Stufe 2 — lohnend unter einem Haus).
 *
 * Die Spielstaerke (`level`) wertet er nicht aus — ausdruecklich erlaubt (siehe
 * BotLevel in game-api).
 */

import { FLUSS, istBegehbar } from './karte.js';
import type { EilandAktion } from './partie.js';
import type { EilandSicht } from './sicht.js';

/** Orthogonale Nachbarn — dieselbe Rechnung wie im Zustand, nur auf der Sicht. */
function nachbarn(platz: number, spalten: number, zeilen: number): number[] {
  const x = platz % spalten;
  const y = Math.floor(platz / spalten);
  const raus: number[] = [];
  if (x > 0) raus.push(platz - 1);
  if (x < spalten - 1) raus.push(platz + 1);
  if (y > 0) raus.push(platz - spalten);
  if (y < zeilen - 1) raus.push(platz + spalten);
  return raus;
}

/**
 * Ein kleiner Zufallsgenerator, gesaet aus der Sicht.
 *
 * FNV ueber Runde, Sitz und Besitz, dann mulberry32. Der Besitz geht mit ein,
 * damit zwei Partien, die in derselben Runde stehen, nicht dieselbe Streuung
 * bekommen; die Rundennummer, damit sie innerhalb einer Partie wechselt.
 */
function streuung(sicht: EilandSicht, ich: number): () => number {
  let h = 0x811c9dc5;
  const misch = (n: number): void => {
    h ^= n & 0xff;
    h = Math.imul(h, 0x01000193);
  };
  misch(sicht.runde);
  misch(sicht.runde >> 8);
  misch(ich);
  sicht.besitzer.forEach((b, i) => misch((b === null ? 7 : b) * 31 + i));
  sicht.ornament.forEach((o, i) => misch(o === null ? 0 : i));
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Vorhaben {
  readonly platz: number;
  /** Kacheln, die er dafuer legen will. */
  readonly kacheln: number;
  readonly wert: number;
  /** Nur bei einem Kettenfeld: das vordere Feld, das dafuer auf dem Zettel stehen muss. */
  readonly anker?: number;
}

export function botZug(sicht: EilandSicht): EilandAktion {
  const { spalten, zeilen, gelaende, ornament, bauwerk, besitzer } = sicht;
  const ich = sicht.ich ?? 0;
  const gegner = Object.keys(sicht.kontingent)
    .map(Number)
    .filter((s) => s !== ich);
  const meinBudget = sicht.kontingent[ich] ?? 1;
  const ihrBudget = Math.max(0, ...gegner.map((s) => sicht.kontingent[s] ?? 0));
  const zufall = streuung(sicht, ich);

  const istGegner = (p: number): boolean => {
    const wem = besitzer[p];
    return wem !== null && wem !== undefined && wem !== ich;
  };
  const amGegner = (p: number): boolean =>
    nachbarn(p, spalten, zeilen).some((n) => istGegner(n));
  const freiesLand = (p: number): boolean =>
    besitzer[p] === null && istBegehbar(gelaende[p]);
  const haus = (p: number): boolean =>
    (ornament[p] !== null && ornament[p] !== undefined) ||
    (bauwerk[p] !== null && bauwerk[p] !== undefined);
  /** Wie viel freies Land um ein Feld liegt: Wachstum, das es eroeffnet. */
  const offenheit = (p: number): number =>
    nachbarn(p, spalten, zeilen).filter((n) => freiesLand(n)).length;

  /*
   * GEDAECHTNIS: Was in der letzten Runde auf jedem Feld lag. Ohne das
   * verbeissen sich zwei Bots: Beide greifen das Haus des anderen mit drei
   * an und verstaerken das eigene mit drei, Runde fuer Runde, und nichts
   * aendert sich, bis die Notbremse zieht (in der Simulation jede vierte
   * Partie). Mit Gedaechtnis rechnet er damit, dass der andere wieder so viel
   * legt wie zuletzt — ein Angriff gegen eine Verteidigung, die er sich nicht
   * leisten kann, unterbleibt, und die Verstaerkung kommt durch.
   */
  const zuletzt = new Map<number, Readonly<Record<number, number>>>();
  for (const f of sicht.letzte?.felder ?? []) zuletzt.set(f.platz, f.gebote);
  const zuletztVon = (p: number, wer: (s: number) => boolean): number => {
    let hoch = 0;
    for (const [s, n] of Object.entries(zuletzt.get(p) ?? {})) if (wer(Number(s))) hoch = Math.max(hoch, n);
    return hoch;
  };

  const vorhaben: Vorhaben[] = [];

  /*
   * EINNEHMEN. Ein Haus schlaegt alles: Es ist eine Kachel mehr in JEDER
   * folgenden Runde. Grenzt das Feld an den Gegner, kann er mitbieten — dann
   * eine Kachel mehr als noetig, sonst endet es im Gleichstand (umkaempft),
   * und bei einem umkaempften erst recht.
   */
  for (const p of sicht.waehlbar) {
    const grund = sicht.preis[p] ?? 1;
    const strittig = amGegner(p) || sicht.umkaempft[p] === true;
    let wert = 3 + offenheit(p);
    if (haus(p)) wert += 30;
    if (strittig) wert += 2; // Was er nicht nimmt, nimmt der andere.
    const extra = strittig ? (haus(p) && ihrBudget >= 2 ? 2 : 1) : 0;
    vorhaben.push({ platz: p, kacheln: grund + extra, wert });
    /*
     * UEBERSCHUSS: Ein Haus abseits der Front gleich mit zwei Kacheln — ohne
     * Gegengebot ist es dann sofort Stufe 2 und fuer immer seins. Nicht auf
     * einem Fluss (Bruecken werden nie Stufe 2) und nicht, wo der Gegner
     * mitbieten kann: Dort ist die zweite Kachel ohnehin schon eingeplant.
     */
    if (haus(p) && !strittig && gelaende[p] !== FLUSS) {
      vorhaben.push({ platz: p, kacheln: grund + 1, wert: wert + 8 });
    }
    /*
     * BRUECKENBAU: Ein Fluss kostet zwei. Eine Kachel darauf bleibt als
     * Fortschritt liegen — so kommt er auch dann ueber den Fluss, wenn in
     * dieser Runde nur eine uebrig ist. Etwas weniger wert als die ganze
     * Bruecke, damit er sie nicht absichtlich streckt.
     */
    if (grund >= 2 && !strittig) {
      vorhaben.push({ platz: p, kacheln: 1, wert: (wert * 0.6) / grund });
    }
  }

  /*
   * KETTE: ein freies Feld hinter einem Randziel. Lohnend, wo dahinter ein
   * Haus liegt oder viel offenes Land. Nur an einem vorderen Feld, das er
   * sicher bekommt — nicht strittig, kein Fluss ohne eigene Planung —, und
   * nur als Zusatz: Die Kacheln dahinter verfallen, wenn das vordere Feld
   * scheitert.
   */
  const kette = new Map<number, number[]>();
  for (const [platz, anker] of Object.entries(sicht.kette ?? {})) kette.set(Number(platz), [...anker]);
  for (const [p, anker] of kette) {
    if (amGegner(p) || sicht.umkaempft[p] === true) continue;
    const sichererAnker = anker.find(
      (a) => freiesLand(a) && !amGegner(a) && sicht.umkaempft[a] !== true && (sicht.preis[a] ?? 1) === 1,
    );
    if (sichererAnker === undefined) continue;
    let wert = 2 + offenheit(p);
    if (haus(p)) wert += 30;
    vorhaben.push({ platz: p, kacheln: sicht.preis[p] ?? 1, wert, anker: sichererAnker });
  }

  /*
   * EROBERN. Ein erobertes Feld zaehlt doppelt — eines mehr fuer ihn, eines
   * weniger fuer den anderen. Ein Haus des Gegners verteidigt der mit einiger
   * Wahrscheinlichkeit; dort plant er eine Kachel Gegenwehr ein. Bruecken
   * sind billig und deshalb das bevorzugte Ziel.
   */
  for (const p of sicht.angreifbar) {
    const grund = sicht.preis[p] ?? 2;
    let wert = 4 + offenheit(p);
    if (haus(p)) wert += 30;
    if (sicht.bruecke[p]) wert += 2;
    const geschaetzt = haus(p) && ihrBudget >= 2 ? 1 : 0;
    const gegenwehr = Math.max(geschaetzt, zuletztVon(p, (s) => s === besitzer[p]));
    vorhaben.push({ platz: p, kacheln: grund + gegenwehr, wert });
  }

  /*
   * VERTEIDIGEN UND VERSTAERKEN. Zwei Kacheln auf ein eigenes Feld tun
   * beides: Kommt kein Angriff, ist es fuer immer sicher; kommt einer, muss
   * er mehr als drei bringen. Lohnend ist das an der Front und unter einem
   * Haus — mitten im eigenen Land waere es verschenkt. Eine Bruecke laesst
   * sich nicht verstaerken, nur halten: eine Kachel mehr, als der Gegner
   * vermutlich legt.
   */
  for (const p of sicht.verstaerkbar) {
    const front = amGegner(p);
    const naheFront =
      front || nachbarn(p, spalten, zeilen).some((n) => freiesLand(n) && amGegner(n));
    // Wer hier zuletzt angegriffen hat, tut es vermutlich wieder: Gleich
    // viel dagegen haelt (Widerstand 1 + Verteidigung, Bruecke ohne die 1).
    const angriffZuletzt = zuletztVon(p, (s) => s !== ich);
    if (sicht.bruecke[p]) {
      if (!front) continue;
      /*
       * Eine Bruecke zu halten kostet jede Runde aufs Neue, und sie bringt
       * nie mehr als ein Feld. Verteidigt wird sie darum nur, wo zuletzt
       * angegriffen wurde oder ein Haus steht — sonst verbraucht die Front
       * aus Bruecken jede Kachel, die ins Freie gehoert (in der Simulation
       * war das jede dritte gesetzte Kachel).
       */
      if (!haus(p) && angriffZuletzt === 0) continue;
      const kacheln = Math.max(1, angriffZuletzt);
      vorhaben.push({ platz: p, kacheln, wert: haus(p) ? 30 : 4 });
      continue;
    }
    let wert = 0;
    if (haus(p)) wert += front ? 34 : naheFront ? 16 : 4;
    if (front) wert += 5;
    else if (naheFront) wert += 1.5;
    if (wert <= 0) continue;
    // Gegen ein grosses Kontingent reichen zwei nicht: Dann ein Haus mit drei.
    const kacheln = Math.max(front && haus(p) && ihrBudget >= 4 ? 3 : 2, angriffZuletzt);
    vorhaben.push({ platz: p, kacheln, wert });
  }

  /*
   * Auswahl nach Wert je Kachel, mit etwas Streuung. Was nicht mehr ganz
   * passt, faellt aus — ein halb bezahltes Vorhaben bewirkt hier nichts.
   */
  const gereiht = vorhaben
    .map((v) => ({ ...v, schluessel: (v.wert / v.kacheln) * (0.75 + 0.5 * zufall()) }))
    .sort((a, b) => b.schluessel - a.schluessel || a.platz - b.platz);

  /*
   * Je Feld zaehlt nur das erste (beste) Vorhaben; ein Kettenfeld wartet,
   * bis sein vorderes Feld auf dem Zettel steht — deshalb mehrere Durchlaeufe,
   * solange sich etwas tut.
   */
  const zettel = new Map<number, number>();
  let rest = meinBudget;
  const erledigt = new Set<Vorhaben>();
  for (let weiter = true; weiter; ) {
    weiter = false;
    for (const v of gereiht) {
      if (erledigt.has(v) || zettel.has(v.platz)) continue;
      if (v.kacheln <= 0 || v.kacheln > rest) continue;
      if (v.anker !== undefined && !zettel.has(v.anker)) continue;
      zettel.set(v.platz, v.kacheln);
      erledigt.add(v);
      rest -= v.kacheln;
      weiter = v.anker === undefined; // Ein neues vorderes Feld kann eine Kette freigeben.
      if (weiter) break;
    }
  }

  /*
   * Uebrige Kacheln verfallen sonst. Erst zusaetzlich auf strittige
   * Vorhaben (eine mehr gewinnt einen Gleichstand), dann auf eigene
   * Frontfelder als Verteidigung.
   */
  const verstaerke = (plaetze: readonly number[]): void => {
    for (const p of plaetze) {
      if (rest <= 0) return;
      zettel.set(p, (zettel.get(p) ?? 0) + 1);
      rest--;
    }
  };
  const strittig = [...zettel.keys()].filter((p) => amGegner(p)).sort((a, b) => a - b);
  verstaerke(strittig);
  if (rest > 0) {
    verstaerke(sicht.verstaerkbar.filter((p) => amGegner(p) && !zettel.has(p)));
  }
  if (rest > 0) verstaerke(strittig);

  // Kein Haus, kein Wert: Sicherheitsnetz, falls die Liste oben leer blieb.
  if (zettel.size === 0 && sicht.waehlbar.length > 0 && rest > 0) {
    const p = [...sicht.waehlbar].sort(
      (a, b) => (sicht.preis[a] ?? 1) - (sicht.preis[b] ?? 1) || a - b,
    )[0]!;
    if ((sicht.preis[p] ?? 1) <= rest) zettel.set(p, sicht.preis[p] ?? 1);
  }

  const felder: number[] = [];
  for (const [p, n] of [...zettel].sort((a, b) => a[0] - b[0])) {
    for (let i = 0; i < n; i++) felder.push(p);
  }
  // Eine leere Liste ist das Passen.
  return { typ: 'plan', felder };
}

/**
 * Eine Partie BroChess: wer welche Farbe hat, die Stellung, die
 * Wiederholungen und das Ende.
 *
 * Die Regeln der Figuren stehen in brett.ts. Hier steht, was ueber eine
 * einzelne Stellung hinausgeht — und das ist genau das, was man einer
 * Stellung nicht ansieht: wie oft sie schon da war.
 */

import {
  type Farbe,
  START_FEN,
  type Stellung,
  type Umwandlung,
  UMWANDLUNGEN,
  ausFen,
  feldIndex,
  feldName,
  imSchach,
  kannMattsetzen,
  legaleZuege,
  sanVon,
  stellungsSchluessel,
  ungenuegendesMaterial,
  wendeAn,
} from './brett.js';
import {
  type GeheimZug,
  type SecretDameStand,
  aktiv,
  imSchachGeheim,
  legaleZuegeGeheim,
  neuerStand,
  notationGeheim,
  schlaegtKoenig,
  standNachZug,
  waehlbar,
  waehle,
  wahlFertig,
  wendeAnGeheim,
} from './geheim.js';
import {
  type DreiSchachStand,
  dreiSchachErreicht,
  dreiSchachSchluessel,
  kannSchachGeben,
  neuerDreiSchachStand,
  nurKoenige,
  zaehleSchach,
} from './dreischach.js';
import { zugErreichtHuegel } from './huegel.js';
import {
  type NebelStand,
  nebelZuege,
  neuerNebelStand,
  schlaegtKoenigNebel,
  schluesselNebel,
  standNachZugNebel,
} from './nebel.js';
import { nummerAusSaat, nummerVon, startFen960 } from './chess960.js';
import { type BroChessRegeln, modusVon, schachRegelVon, zeitkontrolle, zufallAufgeloest } from './regeln.js';

export interface BroChessZug {
  readonly type: 'zug';
  /** Feldname wie "e2". */
  readonly von: string;
  readonly nach: string;
  /** Nur beim Bauernzug auf die letzte Reihe, dort aber Pflicht. */
  readonly umwandlung?: Umwandlung;
}

/**
 * Aufgeben, seit dem 22.10.2026. Mit einer Schachuhr wartet sonst jemand,
 * der verloren steht, eine Stunde lang auf sein eigenes Zeitende.
 *
 * Jederzeit erlaubt, auch wenn der Gegner am Zug ist — die Plattform prueft
 * `currentActor` beim Handeln nicht (siehe CLAUDE.md, Eiland), und am Brett
 * gibt man ja auch auf, waehrend der andere ueberlegt.
 */
export interface BroChessAufgabe {
  readonly type: 'aufgeben';
}

/**
 * Secret Dame: Wahl der geheimen Dame, seit dem 02.11.2026. Je Seite genau
 * einmal, vor dem ersten Zug, und beide Seiten waehlen GLEICHZEITIG —
 * `currentActor` nennt trotzdem einen Sitz (den ersten, der noch waehlen
 * muss), damit Zugzeit und Verlassen-Regel greifen (seit dem 13.11.2026 auch die
 * Bot-Uebernahme, `botAction` waehlt mit); geprueft wird beim
 * Waehlen nur, ob dieser Sitz schon gewaehlt hat (wie Eiland, CLAUDE.md).
 */
export interface BroChessWahl {
  readonly type: 'wahl';
  /** Feld einer eigenen Figur ausser dem König, etwa "b1". */
  readonly feld: string;
}

export type BroChessAktion = BroChessZug | BroChessAufgabe | BroChessWahl;

/**
 * Wie die Partie endete.
 *
 * Remis gibt es in vier Formen. Die 50-Zuege-Regel und die dreifache
 * Wiederholung greifen hier von selbst, ohne dass jemand sie beanspruchen
 * muss: Ein Anspruch waere eine eigene Aktion samt Knopf, und am Handy
 * uebersieht man ihn — die Partie liefe dann ins Leere weiter.
 */
export type Ausgang =
  | 'matt'
  | 'patt'
  | 'fuenfzigZuege'
  | 'wiederholung'
  | 'material'
  /** Zeit ueberschritten. Mit Sieger null: Remis, weil der Gegner nicht mattsetzen koennte. */
  | 'zeit'
  | 'aufgabe'
  /** Drei-Schach: Der Sieger hat dem Gegner zum dritten Mal Schach gegeben. */
  | 'dreiSchach'
  /** Koenig des Huegels: Der Sieger hat seinen König auf d4, e4, d5 oder e5 gezogen. */
  | 'huegel'
  /** Nebelschach: Der Sieger hat den König des Gegners geschlagen (es gibt kein Schach). */
  | 'koenigGeschlagen';

export interface Ende {
  readonly ausgang: Ausgang;
  /** Sitz des Siegers, null bei Remis. */
  readonly sieger: number | null;
}

export interface BroChessPartie {
  readonly regeln: BroChessRegeln;
  /** Sitz, der Weiss spielt. Der andere spielt Schwarz. */
  readonly weissSitz: number;
  readonly stellung: Stellung;
  /** Wie oft jede Stellung schon auf dem Brett stand (Schluessel aus brett.ts). */
  readonly wiederholungen: Readonly<Record<string, number>>;
  readonly letzterZug: { readonly von: string; readonly nach: string } | null;
  readonly ende: Ende | null;
  readonly verlassen: readonly number[];
  /**
   * Gespielte Zuege in Kurzschrift (SAN), in Reihenfolge. Seit dem 22.10.2026,
   * fuer die Zugliste am Brett — aus der Stellung allein laesst sie sich
   * nicht zurueckrechnen.
   */
  readonly verlauf: readonly string[];
  /**
   * Restzeit je Sitz (Index = Sitz) bis zum Beginn des laufenden Zuges, oder
   * null ohne Schachuhr. Wie viel vom laufenden Zug schon weg ist, weiss
   * nur die Plattform (`schachuhr` in game-api) — sie bucht es ab, bevor der
   * Zug gilt.
   */
  readonly uhr: { readonly restMs: readonly number[] } | null;
  /**
   * Nur im Modus 'secretDame': die beiden geheimen Damen und was mit ihnen
   * geschah (geheim.ts). Fehlt im normalen Modus ganz — dann bleibt die
   * Partie, was sie vorher war, auch im Snapshot.
   */
  readonly secretDame?: SecretDameStand;
  /**
   * Nur im Modus 'dreiSchach': wie oft jede Farbe schon Schach gegeben hat
   * (dreischach.ts). Fehlt sonst ganz, wie `secretDame`.
   */
  readonly dreiSchach?: DreiSchachStand;
  /**
   * Nur im Modus 'chess960': die Nummer der Grundstellung (0 bis 959, 518 ist
   * die klassische). Fehlt sonst ganz, wie `secretDame`. Die Stellung selbst
   * traegt die Turmlinien (`Stellung.chess960`); die Nummer ist nur zum Zeigen.
   */
  readonly chess960?: { readonly nummer: number };
  /**
   * Nur im Modus 'nebel': was jede Sicht von den Zuegen sehen darf und was
   * genommen wurde (nebel.ts). Fehlt sonst ganz, wie `secretDame`.
   */
  readonly nebel?: NebelStand;
}

/**
 * `startFen` ist fuer die Tests da: Eine Stellung von Hand aufzubauen hiesse,
 * zwanzig Zuege dorthin zu spielen. Der Tisch nimmt immer die Grundstellung.
 */
export function erstellePartie(
  gewaehlt: BroChessRegeln,
  seed: number,
  startFen: string = START_FEN,
): BroChessPartie {
  /*
   * Die Spielart „Spezial" schickt 'zufall' — hier wird daraus EIN Modus, und
   * nur der steht danach im Regelsatz der Partie. Sicht, Bot und Zuege lesen
   * ihn von dort und muessen von 'zufall' nichts wissen.
   */
  const regeln = zufallAufgeloest(gewaehlt, seed);
  /*
   * Chess960: Die Nummer folgt aus der Saat (chess960.ts). Eine ausdruecklich
   * uebergebene `startFen` (Tests) geht vor; ihre Nummer wird aus der
   * Grundreihe gelesen, -1 fuer eine Stellung, die keine der 960 ist.
   */
  const ist960 = modusVon(regeln) === 'chess960';
  const nummer960 = ist960 ? nummerAusSaat(seed) : -1;
  const stellung = ausFen(ist960 && startFen === START_FEN ? startFen960(nummer960) : startFen);
  /*
   * Wer Weiss spielt, entscheidet die Saat und nicht die Sitzordnung: Sitz 0
   * ist der, der den Tisch aufgemacht hat, und der zoege sonst immer zuerst.
   */
  const weissSitz = Math.abs(Math.trunc(seed)) % 2;
  const dreiSchach = modusVon(regeln) === 'dreiSchach' ? neuerDreiSchachStand() : undefined;
  return {
    regeln,
    weissSitz,
    stellung,
    wiederholungen: { [wiederholungsSchluessel(stellung, dreiSchach)]: 1 },
    letzterZug: null,
    ende: null,
    verlassen: [],
    verlauf: [],
    uhr: (() => {
      const kontrolle = zeitkontrolle(regeln);
      return kontrolle ? { restMs: [kontrolle.bedenkzeitMs, kontrolle.bedenkzeitMs] } : null;
    })(),
    ...(modusVon(regeln) === 'secretDame' ? { secretDame: neuerStand(schachRegelVon(regeln)) } : {}),
    ...(dreiSchach ? { dreiSchach } : {}),
    ...(modusVon(regeln) === 'nebel' ? { nebel: neuerNebelStand() } : {}),
    ...(ist960
      ? {
          chess960: {
            nummer:
              startFen === START_FEN
                ? nummer960
                : nummerVon(stellung.brett.slice(0, 8).map((f) => f.toUpperCase()).join('')),
          },
        }
      : {}),
  };
}

/**
 * Der Zug, den der Bildschirm als „zuletzt gezogen" zeigt. Gleich der Aktion —
 * ausser bei der Chess960-Rochade: Dort heisst das Ziel der Aktion „eigener
 * Turm", der König landet aber auf c oder g. Gezeigt (und gegleitet) wird die
 * Landung des Koenigs. Steht er dort schon, bewegt sich nur der Turm; dann ist
 * es dessen Zug — sonst hiesse es „g1 nach g1" und der Turm spraenge unmarkiert.
 */
function anzeigeZug(
  stellung: Stellung,
  zug: { von: number; nach: number },
  aktion: { von: string; nach: string },
): { von: string; nach: string } {
  const figur = stellung.brett[zug.von]!;
  const rochade = stellung.chess960 !== undefined && stellung.brett[zug.nach] === (figur === 'K' ? 'R' : figur === 'k' ? 'r' : null);
  if (!rochade) return { von: aktion.von, nach: aktion.nach };
  const reihe = Math.floor(zug.von / 8) * 8;
  const kurz = zug.nach > zug.von;
  const koenigsZiel = reihe + (kurz ? 6 : 2);
  if (koenigsZiel === zug.von) return { von: aktion.nach, nach: feldName(reihe + (kurz ? 5 : 3)) };
  return { von: aktion.von, nach: feldName(koenigsZiel) };
}

/** Schluessel fuer die Wiederholungszaehlung; im Drei-Schach mit den Zaehlern (dreischach.ts). */
function wiederholungsSchluessel(stellung: Stellung, dreiSchach: DreiSchachStand | undefined): string {
  const schluessel = stellungsSchluessel(stellung);
  return dreiSchach ? dreiSchachSchluessel(schluessel, dreiSchach) : schluessel;
}

/** Laeuft noch die Wahl der geheimen Damen? Im normalen Modus nie. */
export function wahlLaeuft(partie: BroChessPartie): boolean {
  return partie.secretDame !== undefined && !wahlFertig(partie.secretDame);
}

export function farbeVonSitz(partie: BroChessPartie, sitz: number): Farbe {
  return sitz === partie.weissSitz ? 'w' : 'b';
}

export function sitzVonFarbe(partie: BroChessPartie, farbe: Farbe): number {
  return farbe === 'w' ? partie.weissSitz : 1 - partie.weissSitz;
}

export function amZug(partie: BroChessPartie): number | null {
  if (partie.ende) return null;
  const stand = partie.secretDame;
  if (stand && !wahlFertig(stand)) {
    // Beide waehlen gleichzeitig; genannt wird Weiss, solange Weiss noch offen ist.
    return sitzVonFarbe(partie, stand.w.zustand === 'offen' ? 'w' : 'b');
  }
  return sitzVonFarbe(partie, partie.stellung.amZug);
}

/** Alle legalen Zuege der Seite am Zug, im Secret-Dame-Modus mit den Damenzuegen. */
function legaleZuegeDerPartie(partie: BroChessPartie): GeheimZug[] {
  if (partie.secretDame) return legaleZuegeGeheim(partie.stellung, partie.secretDame);
  // Nebelschach: nur die Gangart, kein Schach (nebel.ts).
  if (partie.nebel) return nebelZuege(partie.stellung).map((z) => ({ ...z, dame: false }));
  return legaleZuege(partie.stellung).map((z) => ({ ...z, dame: false }));
}

/** Steht die Seite am Zug im Schach — im Secret-Dame-Modus nach der Regel des Tisches? */
export function schachInPartie(partie: BroChessPartie): boolean {
  // Im Nebel gibt es kein Schach, nicht einmal als Anzeige.
  if (partie.nebel) return false;
  return partie.secretDame
    ? imSchachGeheim(partie.stellung, partie.secretDame)
    : imSchach(partie.stellung);
}

/**
 * Alles, was `legalActions` anbietet: waehrend der Wahl die Figuren, die der
 * Sitz waehlen darf (jeder Sitz, der noch nicht gewaehlt hat — gleichzeitig),
 * danach die Zuege wie `erlaubteZuege`.
 */
export function erlaubteAktionen(partie: BroChessPartie, sitz: number): (BroChessZug | BroChessWahl)[] {
  const stand = partie.secretDame;
  if (stand && !wahlFertig(stand)) {
    if (partie.ende || (sitz !== 0 && sitz !== 1)) return [];
    const farbe = farbeVonSitz(partie, sitz);
    if (stand[farbe].zustand !== 'offen') return [];
    const wahl: BroChessWahl[] = [];
    for (let feld = 0; feld < 64; feld += 1) {
      if (waehlbar(partie.stellung, farbe, feld)) wahl.push({ type: 'wahl', feld: feldName(feld) });
    }
    return wahl;
  }
  return erlaubteZuege(partie, sitz);
}

/**
 * Jeder legale Zug als Aktion; leer, wenn der Sitz nicht dran ist.
 *
 * Aufgeben steht bewusst NICHT darin: Die Liste beantwortet „welche Zuege
 * gehen?", und der Bildschirm hebt aus ihr die Zielfelder hervor. Ein
 * Eintrag ohne Feld darin waere fuer jeden, der sie durchgeht, eine Falle —
 * und Aufgeben geht immer, das muss niemand nachschlagen.
 */
export function erlaubteZuege(partie: BroChessPartie, sitz: number): BroChessZug[] {
  if (amZug(partie) !== sitz || wahlLaeuft(partie)) return [];
  return legaleZuegeDerPartie(partie).map((zug) => ({
    type: 'zug',
    von: feldName(zug.von),
    nach: feldName(zug.nach),
    ...(zug.umwandlung ? { umwandlung: zug.umwandlung } : {}),
  }));
}

/** Wie endet die Partie in dieser Stellung — oder gar nicht? */
function endeNach(stellung: Stellung, wiederholt: number, zieher: number): Ende | null {
  /*
   * Matt und Patt zuerst: Setzt der Zug, der die 50-Zuege-Grenze erreicht,
   * zugleich matt, gilt das Matt (FIDE 9.3).
   */
  if (legaleZuege(stellung).length === 0) {
    return imSchach(stellung)
      ? { ausgang: 'matt', sieger: zieher }
      : { ausgang: 'patt', sieger: null };
  }
  if (wiederholt >= 3) return { ausgang: 'wiederholung', sieger: null };
  if (stellung.halbzugUhr >= 100) return { ausgang: 'fuenfzigZuege', sieger: null };
  if (ungenuegendesMaterial(stellung.brett)) return { ausgang: 'material', sieger: null };
  return null;
}

export function fuehreAus(
  partie: BroChessPartie,
  sitz: number,
  aktion: BroChessAktion,
): BroChessPartie {
  if (partie.ende) throw new Error('Partie ist zu Ende');
  if (typeof aktion !== 'object' || aktion === null) throw new Error('Unbekannte Aktion');
  if (aktion.type === 'aufgeben') {
    if (sitz !== 0 && sitz !== 1) throw new Error('Sitz gibt es nicht');
    return { ...partie, ende: { ausgang: 'aufgabe', sieger: 1 - sitz } };
  }
  if (aktion.type === 'wahl') return waehleGeheimeDame(partie, sitz, aktion);
  if (partie.secretDame) return zieheGeheim(partie, sitz, aktion);
  if (partie.nebel) return zieheNebel(partie, sitz, aktion);
  if (amZug(partie) !== sitz) throw new Error('Nicht am Zug');
  if (aktion.type !== 'zug') throw new Error('Unbekannte Aktion');
  const von = feldIndex(aktion.von);
  const nach = feldIndex(aktion.nach);
  if (von < 0 || nach < 0) throw new Error('Feld gibt es nicht');
  if (aktion.umwandlung !== undefined && !UMWANDLUNGEN.includes(aktion.umwandlung)) {
    throw new Error('Umwandlung gibt es nicht');
  }

  /*
   * Gesucht wird der Zug in der Liste der legalen, statt ihn einzeln zu
   * pruefen: Dann gibt es genau eine Stelle, die weiss, was erlaubt ist, und
   * `legalActions` und `act` koennen nicht auseinanderlaufen. Ein Bauernzug
   * auf die letzte Reihe ohne Umwandlung findet so nichts und wird abgewiesen.
   */
  const zug = legaleZuege(partie.stellung).find(
    (z) => z.von === von && z.nach === nach && z.umwandlung === aktion.umwandlung,
  );
  if (!zug) throw new Error('Zug nicht erlaubt');

  const stellung = wendeAn(partie.stellung, zug);
  // Drei-Schach: Gibt dieser Zug Schach, zaehlt er fuer den, der zieht.
  const dreiSchach = partie.dreiSchach
    ? zaehleSchach(partie.dreiSchach, partie.stellung.amZug, imSchach(stellung))
    : undefined;
  const schluessel = wiederholungsSchluessel(stellung, dreiSchach);
  const wiederholt = (partie.wiederholungen[schluessel] ?? 0) + 1;

  // Der Zuschlag kommt NACH dem Zug (Fischer, FIDE 6.1): Er gehoert zum Zug
  // und ist darum Regel des Moduls, nicht Messung der Plattform.
  const kontrolle = zeitkontrolle(partie.regeln);
  const uhr =
    partie.uhr && kontrolle
      ? { restMs: partie.uhr.restMs.map((ms, s) => (s === sitz ? ms + kontrolle.zuschlagMs : ms)) }
      : partie.uhr;

  return {
    ...partie,
    stellung,
    wiederholungen: { ...partie.wiederholungen, [schluessel]: wiederholt },
    letzterZug: anzeigeZug(partie.stellung, zug, aktion),
    ende: dreiSchach
      ? endeNachDreiSchach(stellung, dreiSchach, wiederholt, sitz)
      : modusVon(partie.regeln) === 'huegel'
        ? endeNachHuegel(stellung, zugErreichtHuegel(partie.stellung.brett[von]!, nach), wiederholt, sitz)
        : endeNach(stellung, wiederholt, sitz),
    verlauf: [...partie.verlauf, sanVon(partie.stellung, zug)],
    uhr,
    ...(dreiSchach ? { dreiSchach } : {}),
  };
}

/**
 * Wie `endeNach`, im Modus 'dreiSchach'. Matt geht vor (auch wenn das Matt
 * zugleich das dritte Schach ist — gewonnen ist beides, und Matt ist der
 * staerkere Grund), dann das dritte Schach, und zwar VOR Wiederholung und
 * 50-Zuege-Regel: Der Zug, der das dritte Schach gibt, gewinnt, auch wenn er
 * zugleich eine Grenze erreicht. Zu wenig Material gibt es erst, wenn nur die
 * Könige stehen (dreischach.ts, `kannSchachGeben`).
 */
function endeNachDreiSchach(
  stellung: Stellung,
  stand: DreiSchachStand,
  wiederholt: number,
  zieher: number,
): Ende | null {
  if (legaleZuege(stellung).length === 0) {
    return imSchach(stellung)
      ? { ausgang: 'matt', sieger: zieher }
      : { ausgang: 'patt', sieger: null };
  }
  // Der Zieher ist die Seite, die NICHT mehr am Zug ist.
  const zieherFarbe = stellung.amZug === 'w' ? 'b' : 'w';
  if (dreiSchachErreicht(stand, zieherFarbe)) return { ausgang: 'dreiSchach', sieger: zieher };
  if (wiederholt >= 3) return { ausgang: 'wiederholung', sieger: null };
  if (stellung.halbzugUhr >= 100) return { ausgang: 'fuenfzigZuege', sieger: null };
  if (nurKoenige(stellung.brett)) return { ausgang: 'material', sieger: null };
  return null;
}

/**
 * Wie `endeNach`, im Modus 'huegel'. Matt geht vor (ein Zug des Koenigs auf
 * den Huegel kann durch Abzugsschach zugleich matt setzen; Matt ist der
 * staerkere Grund), dann der Huegel, und zwar VOR Patt, Wiederholung und
 * 50-Zuege-Regel: Der Zug, der den Huegel erreicht, gewinnt, auch wenn er
 * zugleich den Gegner ohne Zug stehen laesst oder eine Grenze erreicht. „Zu wenig Material" gibt es nie — ein
 * nackter König kann immer noch zum Huegel laufen (huegel.ts).
 */
function endeNachHuegel(
  stellung: Stellung,
  erreichtHuegel: boolean,
  wiederholt: number,
  zieher: number,
): Ende | null {
  const keinZug = legaleZuege(stellung).length === 0;
  if (keinZug && imSchach(stellung)) return { ausgang: 'matt', sieger: zieher };
  // Der Huegel geht auch vor Patt: Der Sieger ist derselbe Koenig, der Zug war
  // legal, und der Bot (SucheHuegel.wert) wertet ihn ebenso als Sieg — stuende
  // hier zuerst das Patt, widersprachen sich Regel und Bot.
  if (erreichtHuegel) return { ausgang: 'huegel', sieger: zieher };
  if (keinZug) return { ausgang: 'patt', sieger: null };
  if (wiederholt >= 3) return { ausgang: 'wiederholung', sieger: null };
  if (stellung.halbzugUhr >= 100) return { ausgang: 'fuenfzigZuege', sieger: null };
  return null;
}

/**
 * Ein Zug im Nebelschach. Gesucht wird er in `nebelZuege`, derselben Liste wie
 * `legalActions`; ein Schach gibt es nicht, also bleibt der eigene König
 * stehen, wo er steht, und wer ihn nicht schuetzt, verliert ihn.
 */
function zieheNebel(partie: BroChessPartie, sitz: number, aktion: BroChessAktion): BroChessPartie {
  const stand = partie.nebel!;
  if (amZug(partie) !== sitz) throw new Error('Nicht am Zug');
  if (aktion.type !== 'zug') throw new Error('Unbekannte Aktion');
  const von = feldIndex(aktion.von);
  const nach = feldIndex(aktion.nach);
  if (von < 0 || nach < 0) throw new Error('Feld gibt es nicht');
  if (aktion.umwandlung !== undefined && !UMWANDLUNGEN.includes(aktion.umwandlung)) {
    throw new Error('Umwandlung gibt es nicht');
  }
  const zug = nebelZuege(partie.stellung).find(
    (z) => z.von === von && z.nach === nach && z.umwandlung === aktion.umwandlung,
  );
  if (!zug) throw new Error('Zug nicht erlaubt');

  const stellung = wendeAn(partie.stellung, zug);
  const standDanach = standNachZugNebel(stand, partie.stellung, zug, stellung);
  const schluessel = schluesselNebel(stellung);
  const wiederholt = (partie.wiederholungen[schluessel] ?? 0) + 1;

  const kontrolle = zeitkontrolle(partie.regeln);
  const uhr =
    partie.uhr && kontrolle
      ? { restMs: partie.uhr.restMs.map((ms, s) => (s === sitz ? ms + kontrolle.zuschlagMs : ms)) }
      : partie.uhr;

  return {
    ...partie,
    stellung,
    wiederholungen: { ...partie.wiederholungen, [schluessel]: wiederholt },
    letzterZug: { von: aktion.von, nach: aktion.nach },
    ende: endeNachNebel(stellung, schlaegtKoenigNebel(partie.stellung, zug), wiederholt, sitz),
    // Die volle Zugliste; was davon jemand sieht, entscheidet die Sicht (sicht.ts) mit `nebel.zuege`.
    verlauf: [...partie.verlauf, standDanach.zuege[standDanach.zuege.length - 1]!.san],
    uhr,
    nebel: standDanach,
  };
}

/**
 * Wie `endeNach`, im Nebelschach. Der Koenigsschlag geht vor allem anderen.
 * Matt gibt es nicht; wer keinen Zug hat (alle Figuren blockiert), steht
 * patt — Remis. „Zu wenig Material" gibt es nie: Auch ein nackter König kann
 * den Gegner schlagen, wenn der sich ihm nähert.
 */
function endeNachNebel(
  stellung: Stellung,
  koenigGeschlagen: boolean,
  wiederholt: number,
  zieher: number,
): Ende | null {
  if (koenigGeschlagen) return { ausgang: 'koenigGeschlagen', sieger: zieher };
  if (nebelZuege(stellung).length === 0) return { ausgang: 'patt', sieger: null };
  if (wiederholt >= 3) return { ausgang: 'wiederholung', sieger: null };
  if (stellung.halbzugUhr >= 100) return { ausgang: 'fuenfzigZuege', sieger: null };
  return null;
}

function waehleGeheimeDame(partie: BroChessPartie, sitz: number, aktion: BroChessWahl): BroChessPartie {
  const stand = partie.secretDame;
  if (!stand) throw new Error('Unbekannte Aktion');
  if (sitz !== 0 && sitz !== 1) throw new Error('Sitz gibt es nicht');
  const farbe = farbeVonSitz(partie, sitz);
  if (stand[farbe].zustand !== 'offen') throw new Error('Schon gewaehlt');
  const feld = feldIndex(aktion.feld);
  if (feld < 0) throw new Error('Feld gibt es nicht');
  if (!waehlbar(partie.stellung, farbe, feld)) throw new Error('Diese Figur ist nicht waehlbar');
  return { ...partie, secretDame: waehle(stand, partie.stellung, farbe, feld) };
}

/** Ein Zug im Secret-Dame-Modus. Der normale Modus bleibt in `fuehreAus` selbst. */
function zieheGeheim(partie: BroChessPartie, sitz: number, aktion: BroChessAktion): BroChessPartie {
  const stand = partie.secretDame!;
  if (!wahlFertig(stand)) throw new Error('Erst waehlen beide ihre geheime Dame');
  if (amZug(partie) !== sitz) throw new Error('Nicht am Zug');
  if (aktion.type !== 'zug') throw new Error('Unbekannte Aktion');
  const von = feldIndex(aktion.von);
  const nach = feldIndex(aktion.nach);
  if (von < 0 || nach < 0) throw new Error('Feld gibt es nicht');
  if (aktion.umwandlung !== undefined && !UMWANDLUNGEN.includes(aktion.umwandlung)) {
    throw new Error('Umwandlung gibt es nicht');
  }
  // Wie im normalen Modus: dieselbe Liste wie `legalActions`, damit beide nicht auseinanderlaufen.
  const zug = legaleZuegeGeheim(partie.stellung, stand).find(
    (z) => z.von === von && z.nach === nach && z.umwandlung === aktion.umwandlung,
  );
  if (!zug) throw new Error('Zug nicht erlaubt');

  const stellung = wendeAnGeheim(partie.stellung, zug);
  const halbzug = partie.verlauf.length + 1;
  const standDanach = standNachZug(stand, partie.stellung, zug, halbzug);
  const schluessel = stellungsSchluessel(stellung);
  const wiederholt = (partie.wiederholungen[schluessel] ?? 0) + 1;

  const kontrolle = zeitkontrolle(partie.regeln);
  const uhr =
    partie.uhr && kontrolle
      ? { restMs: partie.uhr.restMs.map((ms, s) => (s === sitz ? ms + kontrolle.zuschlagMs : ms)) }
      : partie.uhr;

  /*
   * Secret Dame, Regel A: Die verdeckte Dame hat den König geschlagen. Das ist
   * kein eigener Ausgang (Entscheidung B im Team-Raum 03.11.2026, e81180e0 — der Client kennt nur
   * die vorhandenen), sondern 'matt': Der Gegner stand im Schach, das unter
   * Regel A nur nicht gemeldet wurde, und hat es nicht abgewehrt. Sieger ist,
   * wer den König schlägt. 'aufgabe' oder 'zeit' würden eine Handlung bzw.
   * die Uhr behaupten, die es nicht gab.
   */
  const koenigFaellt = schlaegtKoenig(partie.stellung, zug);
  // Das Ereignis macht den Königsschlag am Tisch lesbar, ohne dass es dafür einen eigenen Ausgang gibt.
  const standEnde: SecretDameStand = koenigFaellt
    ? {
        ...standDanach,
        ereignisse: [
          ...standDanach.ereignisse,
          { art: 'koenigGeschlagen', farbe: partie.stellung.amZug, feld: feldName(zug.nach), halbzug },
        ],
      }
    : standDanach;
  const ende: Ende | null = koenigFaellt
    ? { ausgang: 'matt', sieger: sitz }
    : endeNachGeheim(stellung, standDanach, wiederholt, sitz);
  /*
   * Das Schachzeichen nach der Regel des Tisches, nicht nach `sanVon`: Unter
   * Regel A zaehlt die verdeckte Dame nicht, und ein „+" in der Zugliste,
   * die beide sehen, verriete sie.
   */
  const zeichen =
    ende?.ausgang === 'matt' ? '#' : !ende && imSchachGeheim(stellung, standDanach) ? '+' : '';

  return {
    ...partie,
    stellung,
    wiederholungen: { ...partie.wiederholungen, [schluessel]: wiederholt },
    letzterZug: { von: aktion.von, nach: aktion.nach },
    ende,
    verlauf: [...partie.verlauf, notationGeheim(partie.stellung, zug) + zeichen],
    uhr,
    secretDame: standEnde,
  };
}

/**
 * Wie `endeNach`, aber mit den Zuegen und dem Schach der geheimen Damen.
 * Ungenuegendes Material gibt es nicht, solange noch eine geheime Dame auf
 * dem Brett steht: Ein einsamer Laeufer, der heimlich Dame ist, setzt matt.
 */
function endeNachGeheim(
  stellung: Stellung,
  stand: SecretDameStand,
  wiederholt: number,
  zieher: number,
): Ende | null {
  if (legaleZuegeGeheim(stellung, stand).length === 0) {
    return imSchachGeheim(stellung, stand)
      ? { ausgang: 'matt', sieger: zieher }
      : { ausgang: 'patt', sieger: null };
  }
  if (wiederholt >= 3) return { ausgang: 'wiederholung', sieger: null };
  if (stellung.halbzugUhr >= 100) return { ausgang: 'fuenfzigZuege', sieger: null };
  if (!aktiv(stand.w) && !aktiv(stand.b) && ungenuegendesMaterial(stellung.brett)) {
    return { ausgang: 'material', sieger: null };
  }
  return null;
}

/** Restzeit des Sitzes vor seinem laufenden Zug, null ohne Schachuhr oder nach dem Ende. */
export function restzeit(partie: BroChessPartie, sitz: number): number | null {
  if (!partie.uhr || partie.ende) return null;
  return partie.uhr.restMs[sitz] ?? null;
}

/**
 * Die Plattform bucht verbrauchte Zeit ab (`schachuhr` in game-api). Ist das
 * Konto leer, ist die Partie aus: verloren auf Zeit — oder Remis, wenn der
 * Gegner mit seinem Material nie mattsetzen koennte (FIDE 6.9).
 */
export function verbraucheZeit(partie: BroChessPartie, sitz: number, ms: number): BroChessPartie {
  if (!partie.uhr || partie.ende) return partie;
  const rest = Math.max(0, (partie.uhr.restMs[sitz] ?? 0) - Math.max(0, ms));
  const uhr = { restMs: partie.uhr.restMs.map((alt, s) => (s === sitz ? rest : alt)) };
  if (rest > 0) return { ...partie, uhr };
  const gegner = 1 - sitz;
  const gegnerFarbe = farbeVonSitz(partie, gegner);
  return {
    ...partie,
    uhr,
    ende: {
      ausgang: 'zeit',
      sieger:
        kannMattsetzen(partie.stellung.brett, gegnerFarbe) ||
        // Huegel: Der König des Gegners kann immer noch dorthin laufen.
        modusVon(partie.regeln) === 'huegel' ||
        // Nebel: Jeder Zug kann den König schlagen, auch der eines nackten Königs.
        partie.nebel !== undefined ||
        // Drei-Schach: Wer noch eine Figur hat, kann noch dreimal Schach geben.
        (partie.dreiSchach !== undefined && kannSchachGeben(partie.stellung.brett, gegnerFarbe)) ||
        (partie.secretDame !== undefined && aktiv(partie.secretDame[gegnerFarbe]))
          ? gegner
          : null,
    },
  };
}

/**
 * Sieg zwei Punkte, Remis einen, Niederlage keinen — die alte Schachwertung
 * mal zwei, damit es ganze Zahlen bleiben. Die Trophaeen haengen ohnehin am
 * Platz (game-api, Grundsatz 3); bei Remis teilen sich beide Platz 1.
 */
export function platzierungen(
  partie: BroChessPartie,
): { seat: number; points: number; place: number; left: boolean }[] {
  const sieger = partie.ende?.sieger ?? null;
  const remis = partie.ende !== null && sieger === null;
  return [0, 1].map((seat) => {
    const gewonnen = sieger === seat;
    return {
      seat,
      points: gewonnen ? 2 : remis ? 1 : 0,
      place: sieger === null || gewonnen ? 1 : 2,
      left: partie.verlassen.includes(seat),
    };
  });
}

export function markiereVerlassen(partie: BroChessPartie, sitz: number): BroChessPartie {
  if (partie.verlassen.includes(sitz)) return partie;
  return { ...partie, verlassen: [...partie.verlassen, sitz] };
}

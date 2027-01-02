/**
 * Eiland als Spielmodul der Plattform.
 *
 * Einzige Stelle, an der Plattform und Engine einander kennen.
 *
 * Es gibt hier keine Schaupause (`interludeMs`), obwohl eine Runde mit einer
 * Aufloesung endet, die man gerne saehe. Der Grund ist handfest: Die Plattform
 * setzt die Frist einer Schaupause nur zurueck, wenn zwischendurch jemand am
 * Zug war (siehe scheduleInterlude in runtime/party.ts). Ein Spiel, dessen
 * Runden ohne Zugfolge aufeinanderfolgen, wuerde deshalb ab der zweiten Runde
 * mit einer laengst abgelaufenen Frist rechnen. Die Aufloesung zeigt der
 * Client aus `sicht.letzte` — sie ist Zeichnung und kein Zustand, genau wie
 * bei Filler das Wandern der Flaeche.
 *
 * Eine RUNDENFRIST gibt es dagegen seit dem 07.09.2026 (`phaseMs`), und sie
 * loest dasselbe Problem, das der Schaupause im Weg stand, auf dem dafuer
 * gebauten Weg: Weil hier keine Phase zwischen zwei Runden liegt, nennt das
 * Modul zusaetzlich `phaseKey` — die Rundennummer. An deren Wechsel erkennt
 * die Plattform die neue Runde, statt am null-Durchgang, den es hier nie gibt.
 */

import type {
  ConfigProblem,
  CreatePartyOptions,
  GameMeta,
  GameModule,
  PartyStanding,
} from '@brauweg/game-api';

import { botZug } from './bot.js';
import {
  type EilandAktion,
  type EilandPartie,
  amZug,
  erlaubteZuege,
  erstellePartie,
  fristAbgelaufen,
  fuehreAus,
  markiereVerlassen,
  platzierungen,
} from './partie.js';
import {
  DEFAULT_REGELN,
  type EilandRegeln,
  SEAT_COUNTS,
  mitFrist,
  pruefeRegeln,
  rotationSize,
  suggestedRounds,
  RUNDENFRIST_HOECHST_MS,
} from './regeln.js';
import { type EilandSicht, sichtFuer, zuschauerSicht } from './sicht.js';
import { SPIELARTEN } from './spielarten.js';

/**
 * Format des Partie-Snapshots. Steigt, sobald sich der gespeicherte Aufbau
 * aendert. Der Server kennt den Inhalt nicht, muss einen unlesbaren Snapshot
 * aber als Fehler erkennen koennen, statt ihn falsch zu deuten.
 */
const SNAPSHOT_VERSION = 5;

type GespeichertePartie = EilandPartie & { readonly v: number };

const meta: GameMeta = {
  // Nur noch die offene Karte — siehe spielarten.ts.
  spielarten: SPIELARTEN,
  id: 'eiland',
  nameKey: 'game.eiland',
  availability: 'playable',
  seatCounts: SEAT_COUNTS,
  rotationSize: () => rotationSize(),
  suggestedRounds: () => suggestedRounds(),
  /**
   * Ein eingenommenes Feld ist keine gelegte Karte. Zaehlte es als solche,
   * fuellte eine einzige Partie die Kartenaufgabe des Tages mit einem halben
   * Hundert Treffern — dieselbe Ueberlegung wie bei Filler, Feldherr und
   * Mememory.
   */
  xpBasisZaehltKarten: false,
  /*
   * Laenger als jede Rundenfrist, die ein Regelsatz setzen darf (Vorgabe 60
   * Sekunden). Den Deckel auf die Runde setzt allein `phaseMs`. Mit den 60
   * Sekunden der Plattform liefen beide Uhren gleichzeitig ab, und gewann die
   * Zugzeit, fuellte ein Bot den Zettel des Menschen aus, statt dass die Runde
   * mit einem leeren endet.
   */
  zugzeitMs: RUNDENFRIST_HOECHST_MS + 10_000,
};

export const eiland: GameModule<EilandPartie, EilandAktion, EilandSicht, EilandRegeln> = {
  meta,
  /**
   * 2 seit dem 1. September 2026, wenige Stunden nach der 1. Zwei Aenderungen
   * auf einmal, weil zwischen ihnen kein Deploy lag: Aus drei Aktionen (Feld
   * waehlen, zuruecknehmen, abgeben) ist eine geworden — der fertige Zettel —,
   * und die Sicht traegt jetzt die Spielart. Ein Client der Fassung 1 schickt
   * Aktionen, die es nicht mehr gibt, und muss deshalb abgewiesen werden,
   * statt mitten in der Partie zu scheitern.
   *
   * NICHT erhoeht am 2. September fuer die Bauwerke: Die Sicht bekam nur ein
   * Feld dazu, das ein aelterer Client schlicht nicht liest. Eine neue
   * Fassung wuerfe jeden offenen Tab aus der Partie — fuer eine Zeichnung.
   */
  protocolVersion: 2,

  defaultConfig: () => DEFAULT_REGELN,

  validateConfig(config: unknown, seats: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = pruefeRegeln(config);
    if (probleme.length > 0) return probleme;

    if (!SEAT_COUNTS.includes(seats)) {
      probleme.push({ path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' });
    }
    return probleme;
  },

  createParty({ config, seats, seed, seedHex, botSeats }: CreatePartyOptions<EilandRegeln>) {
    const sitze = Array.from({ length: seats }, (_, i) => i);
    /*
     * Die Hexkette, wenn es sie gibt: Aus einem 32-Bit-Seed liesse sich der
     * Hausnachschub nachrechnen — wo das naechste Haus erscheint (siehe
     * baueZufall in karte.ts).
     */
    /*
     * `mitFrist`: Ein Tisch, der VOR dem 07.09.2026 aufgemacht wurde, hat
     * seinen Regelsatz ohne `rundenMs` in der Datenbank stehen. Er startet
     * trotzdem — nur eben ohne Deckel auf der Runde, und das faellt niemandem
     * auf, solange beide Spieler abgeben.
     */
    return erstellePartie(mitFrist(config), sitze, seedHex ?? seed, botSeats);
  },

  act: (partie, sitz, aktion) => fuehreAus(partie, sitz, aktion),

  currentActor: (partie) => amZug(partie),

  legalActions: (partie, sitz) => erlaubteZuege(partie, sitz),

  isFinished: (partie) => partie.fertig,

  /**
   * Der Deckel auf die Runde.
   *
   * Anders als die Schaupause laeuft diese Frist, WAEHREND gewaehlt wird —
   * dafuer gibt es sie (siehe `phaseMs` in game-api). Die Plattform misst,
   * dieses Paket nennt nur die Dauer.
   *
   * Sie hoert nie auf: Bis auf das Partieende ist hier IMMER Rundenphase. Das
   * ist der Unterschied zu Tafelrunde, wo die Kampfphase zwischen zwei
   * Vorbereitungen null liefert — und der Grund, warum das Modul zusaetzlich
   * `phaseKey` nennt.
   */
  phaseMs: (partie) => (partie.fertig ? null : partie.regeln.rundenMs),

  /**
   * Die Rundennummer als Merkmal der Phase.
   *
   * Ohne sie erkennt die Plattform hier keine neue Runde: Die letzte Abgabe
   * loest Aufloesung und naechste Runde in EINEM Schritt aus, `phaseMs` liefert
   * dazwischen nie null, und die Frist der ersten Runde liefe bis zum
   * Partieende weiter (siehe `phaseKey` in game-api und `schedulePhase` in
   * runtime/party.ts).
   */
  phaseKey: (partie) => partie.runde,

  advancePhase: (partie) => fristAbgelaufen(partie),

  standings: (partie): PartyStanding[] => platzierungen(partie),

  markLeft: (partie, sitz) => markiereVerlassen(partie, sitz),

  viewFor: (partie, sitz) => sichtFuer(partie, sitz),

  spectatorView: (partie) => zuschauerSicht(partie),

  botAction(sicht) {
    if (sicht.zuschauer) throw new Error('Bot darf nicht auf Zuschauersicht laufen');
    return botZug(sicht);
  },

  /**
   * Grundlage der Erfahrungspunkte: gehaltene Felder je Sitz.
   *
   * Nicht die Rundenzahl — die ist fuer beide gleich, egal wie gut gespielt
   * wurde. Das Land ist das, was man tatsaechlich erarbeitet hat.
   */
  xpBasis: (partie) => ({ ...partie.punkte }),

  serialize: (partie) => ({ v: SNAPSHOT_VERSION, ...partie }),

  /*
   * Von Hand und nicht ueber den `snapshotCodec` aus game-api: Den gibt es auf
   * `main` (noch) nicht, und ein Modul, das je nach Zweig anders aussieht,
   * waere beim naechsten Uebernehmen die erste Fehlerquelle. Es sind drei
   * Zeilen — die Ersparnis waere kleiner als der Unterschied.
   */
  deserialize(roh) {
    const snap = roh as GespeichertePartie;
    if (!Number.isInteger(snap.v) || snap.v < 1 || snap.v > SNAPSHOT_VERSION) {
      throw new Error(
        `Snapshot-Version ${snap.v} wird nicht unterstuetzt (erwartet ${SNAPSHOT_VERSION})`,
      );
    }
    const { v, ...rest } = snap;
    let alt = rest as EilandPartie;
    /*
     * Version 1 kannte die Spielart nicht — es gab nur eine. Sie hier
     * nachzutragen ist deshalb kein Raten: Jede Partie aus dieser Fassung
     * wurde im Nebel gespielt. Abzuweisen waere der falsche Weg; ein Deploy
     * darf keine laufende Partie brechen.
     */
    // (Seit Version 5 gibt es nur noch `klar`; der Nachtrag steht unten.)
    /*
     * Bis Version 2 verschwand ein eingesammeltes Ornament von der Karte.
     * Eine laufende Partie aus dieser Zeit bekommt eine leere Bauwerk-Liste:
     * Was vor dem Deploy eingesammelt wurde, laesst sich nicht mehr
     * nachzeichnen — und eine Karte ohne die alten Bauwerke ist immer noch
     * dieselbe Partie, ein abgewiesener Snapshot waere es nicht.
     */
    if (v < 3) alt = { ...alt, bauwerk: alt.gelaende.map(() => null) };
    /*
     * Bis Version 3 kannte ein Kampf keinen Einsatz. Die letzte Rundenmeldung
     * einer laufenden Partie bekommt leere Einsaetze nachgetragen — sie ist
     * nur Zeichnung, und der Client liest `einsatz` ohne Netz.
     */
    if (v < 4 && alt.letzte) {
      const letzte = alt.letzte;
      alt = {
        ...alt,
        letzte: {
          ...letzte,
          reserve: letzte.reserve ?? {},
          kaempfe: letzte.kaempfe.map((k) => ({ ...k, einsatz: k.einsatz ?? [] })),
        },
      };
    }
    /*
     * Version 5 (06.12.2026) ist das Gebote-Modell: Stufen, Umkaempft,
     * Bruecken, Kacheln statt Felder, kein Muenzwurf mehr. Eine Partie, die
     * den Deploy im Snapshot ueberlebt, wird UMGEZOGEN und nicht beendet —
     * das geht verlustfrei, weil der alte Stand eine Teilmenge des neuen ist:
     * Jedes besetzte Feld ist ein eingenommenes (Stufe 1), es gab weder
     * Umkaempftes noch Bruecken (Fluesse kamen erst mit derselben Fassung),
     * und das Einkommen sind die Haeuser auf eigenem Land, die frueher
     * `gesammelt` hiessen. Zwei Dinge fallen weg: der Zettel der laufenden
     * Runde (er war nach den alten Regeln gefuellt — mit Vorstoessen ueber
     * mehrere Felder, die es nicht mehr gibt; abgeben muss man neu) und die
     * letzte Rundenmeldung (ohne `felder`, die der Bildschirm jetzt liest).
     * Ein Tisch, der mitten in der Partie abstuerzt, waere schlimmer als
     * eine Runde, die man noch einmal abgibt.
     */
    if (v < 5) {
      const { kaempfe: _k, kampfZeiger: _z, ...ohneMuenzen } = alt as EilandPartie & {
        kaempfe?: unknown;
        kampfZeiger?: unknown;
      };
      const sitze = Object.keys(alt.punkte).map(Number);
      const wahl: Record<number, readonly number[]> = {};
      const bereit: Record<number, boolean> = {};
      const gesammelt: Record<number, number> = {};
      for (const s of sitze) {
        wahl[s] = [];
        bereit[s] = false;
        gesammelt[s] = 0;
      }
      alt.besitzer.forEach((wem, platz) => {
        if (wem !== null && alt.bauwerk[platz] !== null && gesammelt[wem] !== undefined) {
          gesammelt[wem]!++;
        }
      });
      alt = {
        ...ohneMuenzen,
        stufe: alt.besitzer.map((b) => (b === null ? 0 : 1)),
        umkaempft: alt.besitzer.map(() => false),
        bruecke: alt.besitzer.map(() => false),
        wahl,
        bereit,
        gesammelt,
        letzte: null,
      };
    }
    /*
     * Bis Version 4 gab es Nebel und Grautoene, aber keine Fluesse. Eine
     * laufende Partie spielt offen weiter (es gab laut Niklas keine
     * Nebeltische mehr, aber ein Deploy darf keine Partie brechen), ohne
     * Fluss — ihr Gelaende kennt keinen.
     */
    if (v < 5) {
      const { grau: _grau, ...ohneGrau } = alt as EilandPartie & { grau?: unknown };
      const { sichtweite: _sw, ...regeln } = ohneGrau.regeln as EilandRegeln & { sichtweite?: unknown };
      alt = {
        ...ohneGrau,
        flussRichtungen: ohneGrau.gelaende.map(() => 0),
        regeln: { ...regeln, variante: 'klar' },
      };
    }
    /*
     * Und die Rundenfrist (seit dem 07.09.2026): Eine Partie, die den Deploy
     * im Snapshot ueberlebt, soll ihren Deckel bekommen und nicht bis zum Ende
     * ohne Frist weiterlaufen. Ohne Versionssprung, weil ein fehlendes Feld
     * hier keine andere Partie ist, sondern dieselbe ohne Deckel (siehe
     * `mitFrist`).
     */
    return { ...alt, regeln: mitFrist(alt.regeln) };
  },
};

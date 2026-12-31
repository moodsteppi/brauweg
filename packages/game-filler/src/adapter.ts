/**
 * Filler als Spielmodul der Plattform.
 *
 * Einzige Stelle, an der Plattform und Engine einander kennen.
 *
 * Es gibt hier keine Schaupause (`interludeMs`): Ein Zug ist ein Tipp auf eine
 * Farbe, und danach ist der andere dran. Was der Client an Bewegung zeigt —
 * das Wandern der Flaeche —, ist Zeichnung und keine Regel; ein Zustand
 * dafuer waere ein Zustand zu viel.
 */

import type {
  ConfigProblem,
  CreatePartyOptions,
  GameMeta,
  GameModule,
  PartyStanding,
} from '@brauweg/game-api';

import {
  type FillerAktion,
  type FillerPartie,
  amZug,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  markiereVerlassen,
  platzierungen,
} from './partie.js';
import {
  DEFAULT_REGELN,
  type FillerRegeln,
  SEAT_COUNTS,
  SITZE_NUR_MIT_REGELSATZ,
  erlaubteSitze,
  farbzahl,
  pruefeRegeln,
  rotationSize,
  suggestedRounds,
} from './regeln.js';
import { type FillerSicht, sichtFuer, zuschauerSicht } from './sicht.js';
import { SPIELARTEN } from './spielarten.js';
import { suchZug } from './suchbot.js';

/**
 * Format des Partie-Snapshots. Steigt, sobald sich der gespeicherte Aufbau
 * aendert. Der Server kennt den Inhalt nicht, muss einen unlesbaren Snapshot
 * aber als Fehler erkennen koennen, statt ihn falsch zu deuten.
 */
const SNAPSHOT_VERSION = 6;

/**
 * Was ein Snapshot bis Fassung 5 trug und heute anders heisst: das Ja/Nein
 * "in diesem Zug schon gemauert" statt der Zahl `mauernDiesenZug`.
 */
type GespeichertePartie = FillerPartie & {
  readonly v: number;
  readonly mauerDiesenZug?: boolean;
};

const meta: GameMeta = {
  // Nebel, Klar, Build, Extreme — siehe spielarten.ts.
  spielarten: SPIELARTEN,
  id: 'filler',
  nameKey: 'game.filler',
  availability: 'playable',
  seatCounts: SEAT_COUNTS,
  sitzeNurMitRegelsatz: SITZE_NUR_MIT_REGELSATZ,
  rotationSize: () => rotationSize(),
  suggestedRounds: () => suggestedRounds(),
  /**
   * Ein erobertes Feld ist keine gelegte Karte. Zaehlte es als solche, fuellte
   * eine einzige Partie die Kartenaufgabe des Tages mit einem halben Hundert
   * Treffern — dieselbe Ueberlegung wie bei Feldherr und Mememory.
   */
  xpBasisZaehltKarten: false,
  /**
   * 90 statt der 60 Sekunden der Plattform (Wunsch Niklas, 06.11.2026). Ein
   * Zug in Extreme sind bis zu zwei Mauern UND eine Farbe auf 132 Feldern —
   * die 60 Sekunden liefen mitten im Abwaegen ab, und dann zog der Bot.
   * Fuer das ganze Spiel und nicht nur fuer Extreme, weil die Zugzeit in
   * der Meta steht und nicht im Regelsatz.
   */
  zugzeitMs: 90_000,
};

export const filler: GameModule<FillerPartie, FillerAktion, FillerSicht, FillerRegeln> = {
  meta,
  /**
   * 2 seit dem 31. August 2026: Die Sicht traegt die Spielart (`variante`).
   * Ein Client der Version 1 kaeme damit nicht durcheinander — er zeichnet
   * einfach, was in der Sicht steht, und das ist in der offenen Spielart
   * vollstaendig —, aber er koennte sie nirgends benennen.
   *
   * 3 seit dem 1. September 2026: Die Spielart `build` und mit ihr die
   * Barrieren in Sicht und Aktion. Ein aelterer Client kann an einem
   * Build-Tisch nicht sinnvoll mitspielen — er zeichnet keine Waende und
   * kaeme so zu Zuegen, die der Server abweist.
   *
   * 4 seit dem 1. September 2026, abends: Eine Mauer beendet den Zug nicht
   * mehr — man baut einmal je Zug und faerbt danach trotzdem. Sicht und
   * Aktion sehen unveraendert aus, das VERHALTEN ist ein anderes: Ein Client
   * der Version 3 erwartet nach dem Mauern den Gegner am Zug und zeigt
   * seinen eigenen Spielzug als fremden an.
   *
   * 5 seit dem 6. September 2026: Die Spielart `extreme` und mit ihr die
   * Sternfelder (`sterne`) in der Sicht. Ein Client der Version 4 zeichnete
   * keinen Stern und wuesste nicht, warum der Gegner ploetzlich zwei Punkte
   * und eine Mauer mehr hat.
   *
   * Version 6 seit dem 06.11.2026: der Bildschirm, der `mauernJeZug`,
   * `mauernDiesenZug` und `mauerPause` anzeigt (Extreme auf 12 x 11, bis zu
   * zwei Mauern je Zug, Pause danach). Die Sicht selbst kam schon einen Tag
   * vorher mit dem Spielkern; hochgesetzt wurde erst mit dem Bildschirm,
   * sonst laege der Client eine Version zurueck, ohne dass ihm etwas fehlt.
   * Ein Client der 5 darf weiter beitreten — er spielt richtig, erklaert
   * nur die Pause nicht.
   */
  protocolVersion: 6,

  defaultConfig: () => DEFAULT_REGELN,

  validateConfig(config: unknown, seats: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = pruefeRegeln(config);
    if (probleme.length > 0) return probleme;

    const regeln = config as FillerRegeln;
    /*
     * Nach Spielart und nicht nach `SEAT_COUNTS`: Extreme geht zu zweit und
     * zu viert, alles andere nur zu zweit, zu dritt nichts (regeln.ts).
     */
    if (!erlaubteSitze(regeln).includes(seats)) {
      probleme.push({ path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' });
    }
    /*
     * Jeder Sitz sperrt eine Farbe. Blieben danach weniger als zwei uebrig,
     * waere der Zug keine Entscheidung mehr, sondern eine Pflicht — und bei
     * genau einer verbleibenden Farbe zoege die Partie sich selbst zu Ende.
     */
    /*
     * Zu viert gilt drei statt zwei: Die zwei, die zu zweit uebrig bleiben,
     * sind eine echte Wahl zwischen zwei Seiten des eigenen Gebiets — zu
     * viert grenzt man an drei Gegner, und die gesperrten Farben liegen
     * ueberall am Rand. Ein Extreme-Tisch mit ausdruecklich sechs Farben
     * (vor dem 23.09.2026 aufgemacht) bleibt deshalb ein Zweiertisch.
     */
    // Mit der Sitzzahl: Extreme zu viert hat seit dem 06.12.2026 neun Farben.
    if (farbzahl(regeln, seats) - seats < (seats > 2 ? 3 : 2)) {
      probleme.push({ path: 'farben', messageKey: 'ruleset.zuWenigFarben', severity: 'error' });
    }
    return probleme;
  },

  createParty({ config, seats, seed, seedHex }: CreatePartyOptions<FillerRegeln>) {
    const sitze = Array.from({ length: seats }, (_, i) => i);
    /*
     * Die Hexkette, wenn es sie gibt. Bei Filler ist das keine Vorsicht,
     * sondern Bedingung: Aus einem 32-Bit-Seed laesst sich das ganze Brett
     * nachrechnen, und dann ist vom Nebel nichts mehr uebrig (siehe
     * baueZufall in partie.ts).
     */
    /*
     * Wer zu zweit anfaengt, lost die Saat (seit dem 07.12.2026, Niklas:
     * gegen den Bot fing immer derselbe an — der Ersteller sitzt stets auf 0).
     * Das letzte Bit der Hexkette bzw. des Seeds; mehr als dieses eine Bit
     * verraet die Reihenfolge ueber das Brett nicht.
     */
    const bit = seedHex ? Number.parseInt(seedHex.slice(-1), 16) & 1 : seed & 1;
    const anfang = seats === 2 ? sitze[bit] : undefined;
    return erstellePartie(config, sitze, seedHex ?? seed, anfang);
  },

  act: (partie, sitz, aktion) => fuehreAus(partie, sitz, aktion),

  currentActor: (partie) => amZug(partie),

  legalActions: (partie, sitz) => erlaubteZuege(partie, sitz),

  isFinished: (partie) => partie.fertig,

  standings: (partie): PartyStanding[] => platzierungen(partie),

  markLeft: (partie, sitz) => markiereVerlassen(partie, sitz),

  viewFor: (partie, sitz) => sichtFuer(partie, sitz),

  spectatorView: (partie) => zuschauerSicht(partie),

  botAction(sicht) {
    if (sicht.zuschauer) throw new Error('Bot darf nicht auf Zuschauersicht laufen');
    /*
     * Der Suchbot (seit dem 06.12.2026), nicht mehr der Grundbot aus bot.ts:
     * Der rechnet nur einen Zug weit und zieht aus derselben Lage immer
     * dasselbe. Die Spielstaerke (`level`) wertet auch der Suchbot nicht
     * aus — "normal" ist hier die volle Staerke, siehe suchbot.ts.
     */
    return suchZug(sicht);
  },

  /**
   * Grundlage der Erfahrungspunkte: eroberte Felder je Sitz.
   *
   * Nicht die Zugzahl — die ist fuer beide fast gleich, egal wie gut gespielt
   * wurde. Die Felder sind das, was man tatsaechlich erarbeitet hat.
   */
  xpBasis: (partie) => ({ ...partie.punkte }),

  serialize: (partie) => ({ v: SNAPSHOT_VERSION, ...partie }),

  deserialize(roh) {
    const snap = roh as GespeichertePartie;
    if (![SNAPSHOT_VERSION, 5, 4, 3, 2, 1].includes(snap.v)) {
      throw new Error(
        `Snapshot-Version ${snap.v} wird nicht unterstuetzt (erwartet ${SNAPSHOT_VERSION})`,
      );
    }
    const { v, mauerDiesenZug: altesJaNein, ...rest } = snap;
    const alt = rest as FillerPartie;
    /**
     * Version 1 kannte die Spielart nicht — es gab nur eine. Sie hier
     * nachzutragen ist deshalb kein Raten: Jede Partie aus dieser Fassung
     * wurde im Nebel gespielt. Abzuweisen waere der falsche Weg; ein Deploy
     * darf keine laufende Partie brechen.
     */
    /*
     * Barrieren nachruesten: Fassung 1 und 2 kannten sie nicht, also hatte
     * keine dieser Partien welche — der leere Stapel ist die Wahrheit und
     * kein Notbehelf.
     */
    const nachgeruestet = {
      ...alt,
      /*
       * `mauerDiesenZug` gab es bis Fassung 3 nicht — dort beendete eine
       * Mauer den Zug, es konnte also nie einen halb fertigen Zug geben.
       * Die Null ist deshalb die Wahrheit und kein Notbehelf. Fassung 4 und 5
       * trugen es als Ja/Nein; bei hoechstens einer Mauer je Zug ist "ja"
       * genau eine.
       */
      mauernDiesenZug: alt.mauernDiesenZug ?? (altesJaNein ? 1 : 0),
      // Bis Fassung 5 gab es nur eine Mauer je Zug und damit nie eine Pause.
      mauerPause: alt.mauerPause ?? [],
      // Aufgeben gibt es seit dem 06.11.2026; vorher hat niemand aufgegeben.
      aufgegeben: alt.aufgegeben ?? null,
      /*
       * `autoEnde` (seit dem 23.11.2026) wird bewusst NICHT nachgeruestet:
       * Es ist optional, und eine Partie ohne das Feld hat schlicht kein
       * automatisches Ende erlebt. Ein `[]` hiesse etwas anderes. Eine
       * laufende Altpartie bekommt es beim naechsten Zug, wenn es greift.
       */
      // Fassung 4 kannte keine Sterne; keine dieser Partien hatte welche.
      sterne: alt.sterne ?? [],
      barrieren: alt.barrieren ?? [],
      barrierenUebrig:
        alt.barrierenUebrig ??
        Object.fromEntries(Object.keys(alt.punkte).map((sitz) => [sitz, 0])),
      regeln: { ...alt.regeln, barrieren: alt.regeln.barrieren ?? 0 },
    };
    if (v === 1) {
      return { ...nachgeruestet, regeln: { ...nachgeruestet.regeln, variante: 'nebel' } };
    }
    return nachgeruestet;
  },
};

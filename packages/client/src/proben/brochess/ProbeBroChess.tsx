import { useState } from 'react';

import { setzeSprachwahl, t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { istSprache } from '../../i18n/sprachen';
import { Brett, ergebnis, statusText } from '../../minispiele/brochess/Brett';
import { Kronen } from '../../minispiele/brochess/Kronen';
import stil from '../../minispiele/brochess/BroChess.module.css';
import {
  figurName,
  regelText,
  frischesEreignis,
  meldung,
  wahlHinweis,
} from '../../minispiele/brochess/geheim';
import type { BroChessSicht, BroChessZug, SecretDameSicht } from '../../minispiele/brochess/sicht';
import { SpezialModiAuswahl } from '../../minispiele/brochess/SpezialModi';
import { type ModusWahl, waehleModus } from '../../minispiele/brochess/modusliste';
import '../../screens/hub-neu.css';
import '../../screens/spiel-einstieg.css';

/**
 * Probe unter `/probe/brochess`: das ECHTE Brett mit festen Stellungen, ohne
 * Server und ohne Anmeldung.
 *
 * Die Zuege sind von Hand aus dem Regelkern abgeschrieben und bewusst nur
 * eine Handvoll — der Client kennt keine Schachregel und soll hier auch
 * keine lernen. Ein Klick auf einen Zug fuehrt ihn nicht aus, sondern zeigt,
 * was an den Server ginge. Die Stellungen bleiben dafuer stehen, wie sie
 * sind: Hier sieht man Aussehen und Bedienung an, nicht die Partie.
 *
 * `?fall=<schluessel>` oeffnet gleich einen Fall — fuer die Sichtprobe, die
 * nicht klicken kann. Seit dem 04.11.2026 gibt es dazu die Faelle von
 * Secret Dame (spielart, figurenwahl, wahl-wartet, aufdecken, war-dame,
 * koenigsschlag); `spielart` zeigt die Wahl vor der Partie statt eines Bretts.
 * Rahmen, Meldung und Fuss sind hier nachgestellt, weil der echte Tisch
 * einen Server braucht — die Bausteine darin (Brett, SpezialModiAuswahl, Saetze
 * aus geheim.ts) sind die echten.
 *
 * `?sprache=de|en` stellt die Sprache vor dem ersten Zeichnen um — fuer
 * Vorher-Nachher-Bilder der Uebersetzung. Ohne die Angabe lief die Probe
 * immer in der eingestellten Sprache, und am 06.11.2026 belegten beide
 * Sichtproben der englischen Fassung deshalb nur das Deutsche. Die festen
 * Texte der Probe selbst (Titel, Auswahl, „Ginge an den Server") bleiben
 * deutsch: Sie gehoeren nicht zum Spiel.
 */

// Auf Modulebene, also beim Laden der Probe und vor ihrem ersten Zeichnen.
// `setzeSprachwahl` merkt sich die Wahl im Geraet (`brauweg.sprache`) und
// setzt `lang` am Dokument. Die Probe laeuft auf derselben Herkunft wie die
// App — ohne das Zuruecklegen stellte ein Aufruf mit `?sprache=en` die App im
// selben Browser dauerhaft auf Englisch um (wie in proben/sprache-tische).
const SPRACHE = new URLSearchParams(window.location.search).get('sprache');
if (istSprache(SPRACHE)) {
  const SPEICHER = 'brauweg.sprache';
  let vorher: string | null = null;
  try {
    vorher = localStorage.getItem(SPEICHER);
  } catch {
    // Gesperrter Speicher: dann gibt es auch nichts zu verstellen.
  }
  setzeSprachwahl(SPRACHE);
  try {
    if (vorher === null) localStorage.removeItem(SPEICHER);
    else localStorage.setItem(SPEICHER, vorher);
  } catch {
    // s. o.
  }
}

/** Figurenteil einer FEN → 64 Felder, a1 zuerst (wie `brett` in der Sicht). */
/** Rang 5 bis 8 komplett: so sieht Weiß nach dem Anfangszug nur seine Hälfte. */
const NEBEL_OBEN: string[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].flatMap((d) => ['5', '6', '7', '8'].map((r) => d + r));

function brettAus(figuren: string): string[] {
  const brett: string[] = Array.from({ length: 64 }, () => '');
  figuren.split('/').forEach((reihe, i) => {
    let linie = 0;
    for (const zeichen of reihe) {
      if (/\d/.test(zeichen)) linie += Number(zeichen);
      else brett[(7 - i) * 8 + linie++] = zeichen;
    }
  });
  return brett;
}

const z = (von: string, nach: string, umwandlung?: BroChessZug['umwandlung']): BroChessZug => ({
  type: 'zug',
  von,
  nach,
  ...(umwandlung ? { umwandlung } : {}),
});

interface Fall {
  schluessel: string;
  titel: string;
  sicht: BroChessSicht;
  zuege: BroChessZug[];
  /** Secret Dame: Felder, die zur Wahl stehen, und die vorgemerkte Figur. */
  wahl?: { felder: string[]; vorgemerkt: string | null };
}

const GRUND = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

/** Was die Probe nicht zeigt: keine Uhr, keine Zugliste, nichts geschlagen. */
const OHNE: Pick<BroChessSicht, 'verlauf' | 'uhr' | 'geschlagen' | 'vorsprung' | 'vorab' | 'secretDame' | 'dreiSchach' | 'chess960' | 'huegel' | 'nebel'> = {
  verlauf: [],
  uhr: null,
  geschlagen: { w: [], b: [] },
  vorsprung: 0,
  vorab: {},
  secretDame: null,
  dreiSchach: null,
  chess960: null,
  huegel: null,
  nebel: null,
};

/** Secret Dame unter Regel A, noch nichts geschehen. */
const SD: SecretDameSicht = {
  regel: 'A',
  wahlLaeuft: false,
  gewaehlt: { w: true, b: true },
  meine: null,
  bekannt: { w: null, b: null },
  ereignisse: [],
  meineZuege: [],
};

/** Alle eigenen Figuren ausser dem König in der Grundstellung (Weiss). */
const WAHL_WEISS = [
  ...'abcdefgh'.split('').map((l) => `${l}2`),
  ...['a1', 'b1', 'c1', 'd1', 'f1', 'g1', 'h1'],
];

const FAELLE: Fall[] = [
  {
    // Aus dem Modul gespielt: 1.e4 e5 2.Lc4 Lc5 3.Lxf7+ Kxf7 4.Dh5+ Kf8 5.Dxe5 Lxf2+.
    // Weiss hat zweimal Schach gegeben, Schwarz einmal — Weiss steht im Schach.
    schluessel: 'drei-schach',
    titel: 'Drei-Schach: 2 zu 1, Weiß im Schach',
    sicht: {
      ...OHNE,
      verlauf: ['e4', 'e5', 'Bc4', 'Bc5', 'Bxf7+', 'Kxf7', 'Qh5+', 'Kf8', 'Qxe5', 'Bxf2+'],
      geschlagen: { w: ['b', 'p'], b: ['p', 'p'] },
      vorsprung: -2,
      dreiSchach: { gegeben: { w: 2, b: 1 }, ziel: 3 },
      zuschauer: false,
      fen: 'rnbq1knr/pppp2pp/8/4Q3/4P3/8/PPPP1bPP/RNB1K1NR w KQ - 0 6',
      brett: brettAus('rnbq1knr/pppp2pp/8/4Q3/4P3/8/PPPP1bPP/RNB1K1NR'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: true,
      letzterZug: { von: 'c5', nach: 'f2' },
      ende: null,
    },
    zuege: [z('e1', 'f1'), z('e1', 'f2'), z('e1', 'e2'), z('e1', 'd1')],
  },
  {
    // Aus dem Modul gespielt (Saat 200, Nummer 100): 1.Sg3 a6. Der König auf g1 darf auf den
    // eigenen Turm h1 ziehen — das ist die Rochade, er bleibt auf g1, der Turm geht nach f1.
    schluessel: 'chess960',
    titel: 'Chess960: Stellung 100, Rochade möglich',
    sicht: {
      ...OHNE,
      verlauf: ['Ng3', 'a6'],
      chess960: { nummer: 100 },
      zuschauer: false,
      fen: 'qbbnrnkr/1ppppppp/p7/8/8/6N1/PPPPPPPP/QBBNR1KR w HEhe - 0 2',
      brett: brettAus('qbbnrnkr/1ppppppp/p7/8/8/6N1/PPPPPPPP/QBBNR1KR'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: { von: 'a7', nach: 'a6' },
      ende: null,
    },
    zuege: [z('g1', 'h1'), z('g1', 'f1'), z('e1', 'f1'), z('g3', 'h5'), z('g3', 'f5')],
  },
  {
    // Weiß: König auf e3, darf nach d4 und e4 (beides frei) — Schwarz hat nur den Turm auf a8.
    schluessel: 'huegel',
    titel: 'König des Hügels: Weiß zieht den König in die Mitte',
    sicht: {
      ...OHNE,
      huegel: { felder: ['d4', 'e4', 'd5', 'e5'] },
      zuschauer: false,
      fen: 'r3k3/8/8/8/8/4K3/3PP3/8 w - - 0 1',
      brett: brettAus('r3k3/8/8/8/8/4K3/3PP3/8'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
    },
    zuege: [z('e3', 'd4'), z('e3', 'e4'), z('e3', 'f4'), z('e3', 'f3'), z('e3', 'f2'), z('d2', 'd3'), z('d2', 'd4'), z('e2', 'e4')],
  },
  {
    // Weiß sieht nur die eigenen Figuren und deren Reichweite: Rang 5 bis 8 liegen im Nebel.
    schluessel: 'nebel',
    titel: 'Nebelschach: Weiß sieht nur die eigene Hälfte',
    sicht: {
      ...OHNE,
      nebel: { verborgen: NEBEL_OBEN },
      verlauf: ['e4', '…'],
      zuschauer: false,
      fen: '8/8/8/8/4P3/4K3/3P4/8 w - - 0 2',
      brett: brettAus('8/8/8/8/4P3/4K3/3P4/8'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
    },
    zuege: [z('e3', 'd3'), z('e3', 'f3'), z('e3', 'f4'), z('e3', 'd4'), z('e4', 'e5'), z('d2', 'd3'), z('d2', 'd4')],
  },
  {
    schluessel: 'nebel-sieg',
    titel: 'Nebelschach: Sieg durch Königsschlag (alles aufgedeckt)',
    sicht: {
      ...OHNE,
      nebel: { verborgen: [] },
      zuschauer: false,
      fen: '8/8/8/8/4K3/8/3PP3/8 b - - 0 1',
      brett: brettAus('8/8/8/8/4K3/8/3PP3/8'),
      amZug: 'b',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: { von: 'e3', nach: 'e4' },
      ende: { ausgang: 'koenigGeschlagen', sieger: 0 },
    },
    zuege: [],
  },
  {
    schluessel: 'huegel-sieg',
    titel: 'König des Hügels: Sieg durch den Hügel',
    sicht: {
      ...OHNE,
      huegel: { felder: ['d4', 'e4', 'd5', 'e5'] },
      zuschauer: false,
      fen: 'r3k3/8/8/8/4K3/8/3PP3/8 b - - 1 1',
      brett: brettAus('r3k3/8/8/8/4K3/8/3PP3/8'),
      amZug: 'b',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: { von: 'e3', nach: 'e4' },
      ende: { ausgang: 'huegel', sieger: 0 },
    },
    zuege: [],
  },
  {
    schluessel: 'grund',
    titel: 'Grundstellung, Weiß am Zug',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: `${GRUND} w KQkq - 0 1`,
      brett: brettAus(GRUND),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
    },
    zuege: [
      ...'abcdefgh'.split('').flatMap((l) => [z(`${l}2`, `${l}3`), z(`${l}2`, `${l}4`)]),
      z('b1', 'a3'),
      z('b1', 'c3'),
      z('g1', 'f3'),
      z('g1', 'h3'),
    ],
  },
  {
    schluessel: 'schach',
    titel: 'Schach - Schwarz spielt, Blick von unten',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: 'rnbqkbnr/ppp2ppp/3p4/1B2p3/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 3',
      brett: brettAus('rnbqkbnr/ppp2ppp/3p4/1B2p3/4P3/8/PPPP1PPP/RNBQK1NR'),
      amZug: 'b',
      meineFarbe: 'b',
      weissSitz: 1,
      schach: true,
      letzterZug: { von: 'f1', nach: 'b5' },
      ende: null,
    },
    zuege: [z('c7', 'c6'), z('b8', 'c6'), z('b8', 'd7'), z('c8', 'd7'), z('d8', 'd7'), z('e8', 'e7')],
  },
  {
    schluessel: 'umwandlung',
    titel: 'Umwandlung',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: '8/1P4k1/8/8/8/8/6K1/8 w - - 0 1',
      brett: brettAus('8/1P4k1/8/8/8/8/6K1/8'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
    },
    zuege: [
      z('b7', 'b8', 'q'),
      z('b7', 'b8', 'r'),
      z('b7', 'b8', 'b'),
      z('b7', 'b8', 'n'),
      z('g2', 'f1'),
      z('g2', 'g1'),
      z('g2', 'h1'),
      z('g2', 'f2'),
      z('g2', 'h2'),
      z('g2', 'f3'),
      z('g2', 'g3'),
      z('g2', 'h3'),
    ],
  },
  {
    schluessel: 'matt',
    titel: 'Matt (Narrenmatt)',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
      brett: brettAus('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR'),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: true,
      letzterZug: { von: 'd8', nach: 'h4' },
      ende: { ausgang: 'matt', sieger: 1 },
    },
    zuege: [],
  },
  {
    schluessel: 'patt',
    titel: 'Patt',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',
      brett: brettAus('7k/5Q2/6K1/8/8/8/8/8'),
      amZug: 'b',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: { von: 'f5', nach: 'f7' },
      ende: { ausgang: 'patt', sieger: null },
    },
    zuege: [],
  },
  {
    schluessel: 'figurenwahl',
    titel: 'Secret Dame: eigene Figur wählen',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: `${GRUND} w KQkq - 0 1`,
      brett: brettAus(GRUND),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
      secretDame: { ...SD, wahlLaeuft: true, gewaehlt: { w: false, b: true } },
    },
    zuege: [],
    wahl: { felder: WAHL_WEISS, vorgemerkt: 'g1' },
  },
  {
    schluessel: 'wahl-wartet',
    titel: 'Secret Dame: gewählt, Gegner wählt noch',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: `${GRUND} w KQkq - 0 1`,
      brett: brettAus(GRUND),
      amZug: 'w',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: null,
      ende: null,
      secretDame: {
        ...SD,
        wahlLaeuft: true,
        gewaehlt: { w: true, b: false },
        meine: { zustand: 'verdeckt', feld: 'g1', grundfigur: 'n' },
      },
    },
    zuege: [],
  },
  {
    // 1.e4 e5 2.Nf3 Nc6 3.Nf3xf7+ — der Springer zieht wie eine Dame und ist aufgedeckt.
    schluessel: 'aufdecken',
    titel: 'Secret Dame: Gegner deckt auf (Schwarz)',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: 'r1bqkbnr/pppp1Npp/2n5/4p3/4P3/8/PPPP1PPP/RNBQKB1R b KQkq - 0 3',
      brett: brettAus('r1bqkbnr/pppp1Npp/2n5/4p3/4P3/8/PPPP1PPP/RNBQKB1R'),
      amZug: 'b',
      meineFarbe: 'b',
      weissSitz: 0,
      schach: true,
      letzterZug: { von: 'f3', nach: 'f7' },
      ende: null,
      verlauf: ['e4', 'e5', 'Nf3', 'Nc6', 'Nf3xf7+'],
      geschlagen: { w: [], b: ['p'] },
      vorsprung: 1,
      secretDame: {
        ...SD,
        meine: { zustand: 'verdeckt', feld: 'f8', grundfigur: 'b' },
        bekannt: { w: { zustand: 'aufgedeckt', feld: 'f7', grundfigur: 'n' }, b: null },
        ereignisse: [{ art: 'aufgedeckt', farbe: 'w', feld: 'f7', grundfigur: 'n', halbzug: 5 }],
      },
    },
    zuege: [z('e8', 'f7'), z('f8', 'f7')],
  },
  {
    // 1.e4 d5 2.exd5 — der Bauer auf d5 war die verdeckte Dame von Schwarz.
    schluessel: 'war-dame',
    titel: 'Secret Dame: verdeckte Dame geschlagen',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2',
      brett: brettAus('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR'),
      amZug: 'b',
      meineFarbe: 'w',
      weissSitz: 0,
      schach: false,
      letzterZug: { von: 'e4', nach: 'd5' },
      ende: null,
      verlauf: ['e4', 'd5', 'exd5'],
      geschlagen: { w: [], b: ['p'] },
      vorsprung: 1,
      secretDame: {
        ...SD,
        meine: { zustand: 'verdeckt', feld: 'b1', grundfigur: 'n' },
        bekannt: { w: null, b: { zustand: 'geschlagen', feld: null, grundfigur: 'p' } },
        ereignisse: [{ art: 'verdecktGeschlagen', farbe: 'b', feld: 'd5', grundfigur: 'p', halbzug: 3 }],
      },
    },
    zuege: [],
  },
  {
    // Regel A: 1.e4 d5 2.Nc3 a6 3.Nb5 Nf6 4.Nb5xe8 — Schwarz sah kein Schach, der König faellt.
    schluessel: 'koenigsschlag',
    titel: 'Secret Dame: Königsschlag (Regel A)',
    sicht: {
      ...OHNE,
      zuschauer: false,
      fen: 'rnbqNb1r/1pp1pppp/p4n2/3p4/4P3/8/PPPP1PPP/R1BQKBNR b KQ - 0 4',
      brett: brettAus('rnbqNb1r/1pp1pppp/p4n2/3p4/4P3/8/PPPP1PPP/R1BQKBNR'),
      amZug: 'b',
      meineFarbe: 'b',
      weissSitz: 1,
      schach: false,
      letzterZug: { von: 'b5', nach: 'e8' },
      ende: { ausgang: 'matt', sieger: 1 },
      verlauf: ['e4', 'd5', 'Nc3', 'a6', 'Nb5', 'Nf6', 'Nb5xe8#'],
      secretDame: {
        ...SD,
        meine: { zustand: 'verdeckt', feld: 'c8', grundfigur: 'b' },
        bekannt: { w: { zustand: 'aufgedeckt', feld: 'e8', grundfigur: 'n' }, b: null },
        ereignisse: [
          { art: 'aufgedeckt', farbe: 'w', feld: 'e8', grundfigur: 'n', halbzug: 7 },
          { art: 'koenigGeschlagen', farbe: 'w', feld: 'e8', halbzug: 7 },
        ],
      },
    },
    zuege: [],
  },
];

/** „b1" → 1: Feldnummer wie im `brett` der Sicht (a1 zuerst). */
const feldNr = (name: string): number => (Number(name[1]) - 1) * 8 + (name.charCodeAt(0) - 97);

/** Kein Brett, sondern die Wahl vor der Partie. */
const SPIELART = 'spielart';

/** `?modus=dreiSchach` waehlt in der Modus-Auswahl einen anderen Modus vor (Sichtprobe). */
function modusAusAdresse(): string {
  return new URLSearchParams(window.location.search).get('modus') ?? 'secretDame';
}

function fallAusAdresse(): string {
  return new URLSearchParams(window.location.search).get('fall') ?? 'grund';
}

export function ProbeBroChess(): React.JSX.Element {
  const [schluessel, setSchluessel] = useState(fallAusAdresse);
  const [gesendet, setGesendet] = useState<string | null>(null);
  const [spielart, setSpielart] = useState<ModusWahl>(() => waehleModus(modusAusAdresse()));
  const fall = FAELLE.find((f) => f.schluessel === schluessel) ?? FAELLE[0]!;
  const [vorgemerkt, setVorgemerkt] = useState<string | null>(fall.wahl?.vorgemerkt ?? null);
  const nameVon = (f: 'w' | 'b'): string => (f === 'w' ? 'Anna' : 'Bert');
  const status = statusText(fall.sicht, nameVon);
  const aus = ergebnis(fall.sicht, nameVon);
  const hinweis = wahlHinweis(fall.sicht, nameVon);
  const frisch = frischesEreignis(fall.sicht);
  const sd = fall.sicht.secretDame;
  const drei = fall.sicht.dreiSchach;
  // Wie die Spielerleisten am Tisch, nur Name und Kronen — oben der Gegner.
  const leiste = (farbe: 'w' | 'b'): React.JSX.Element | null =>
    drei && (
      <div className={stil.leiste}>
        <span className={stil.leisteText}>
          <strong>
            {nameVon(farbe)}
            <Kronen drei={drei} farbe={farbe} />
          </strong>
        </span>
      </div>
    );
  const unten = fall.sicht.meineFarbe ?? 'w';

  return (
    // Rahmen über die volle Seitenbreite nur für die Sichtprobe: Der Tisch ist fest
    // positioniert (#root hat 0 px Höhe) und bei 1400 px nur 480 px breit.
    <div data-probe-seite style={{ width: "100%", minHeight: "100vh" }}>
    <div className={`spe ${stil.tisch}`}>
      <header className={stil.kopf}>
        <div className={stil.kopfTitel}>
          <h1>BroChess - Probe</h1>
          {sd && schluessel !== SPIELART && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.secretDame'), regel: regelText(sd.regel).kurz })}
            </span>
          )}
          {fall.sicht.chess960 && schluessel !== SPIELART && (
            <>
              <span className={stil.kopfModus}>
                {tf('brochess.kopfModus', {
                  modus: t('brochess.chess960'),
                  regel: tf('brochess.chess960.kopf', { nummer: fall.sicht.chess960.nummer }),
                })}
              </span>
              <span className={stil.kopfRegel}>{t('brochess.chess960.rochade')}</span>
            </>
          )}
          {fall.sicht.nebel && schluessel !== SPIELART && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.nebel'), regel: t('brochess.nebel.kopf') })}
            </span>
          )}
          {fall.sicht.huegel && schluessel !== SPIELART && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.huegel'), regel: t('brochess.huegel.kopf') })}
            </span>
          )}
          {drei && schluessel !== SPIELART && (
            <span className={stil.kopfModus}>
              {tf('brochess.kopfModus', { modus: t('brochess.dreiSchach'), regel: t('brochess.dreiSchach.kopf') })}
            </span>
          )}
        </div>
        <select style={{ maxWidth: '45%', marginLeft: 'auto' }}
          value={schluessel}
          onChange={(e) => {
            const neu = e.target.value;
            setSchluessel(neu);
            setGesendet(null);
            setVorgemerkt(FAELLE.find((f) => f.schluessel === neu)?.wahl?.vorgemerkt ?? null);
          }}
        >
          {FAELLE.map((f) => (
            <option key={f.schluessel} value={f.schluessel}>
              {f.titel}
            </option>
          ))}
          <option value={SPIELART}>Spezial-Modi: Auswahl</option>
        </select>
      </header>
      {schluessel === SPIELART ? (
        <div className={stil.probeSpielart}>
          <SpezialModiAuswahl wahl={spielart} onWahl={setSpielart} />
        </div>
      ) : (
        <>
          <div className={stil.mitte}>
            {frisch && (
              <p
                className={`${stil.meldung} ${
                  frisch.art === 'koenigGeschlagen' || frisch.art === 'verdecktGeschlagen' ? stil.meldungRot : ''
                }`}
                role="status"
              >
                {meldung(frisch, fall.sicht.meineFarbe, nameVon)}
              </p>
            )}
            {leiste(unten === 'w' ? 'b' : 'w')}
            <Brett
              sicht={fall.sicht}
              zuege={fall.zuege}
              onZug={(zug) => setGesendet(`${zug.von}-${zug.nach}${zug.umwandlung ? ` = ${zug.umwandlung}` : ''}`)}
              wahl={fall.wahl ? { felder: fall.wahl.felder, vorgemerkt, onTipp: setVorgemerkt } : undefined}
            />
            {leiste(unten)}
          </div>
          <footer className={stil.fuss}>
            {aus ? (
              <div className={`${stil.ergebnis} ${stil[`ergebnis_${aus.art}`] ?? ''}`} role="status">
                <strong>{aus.titel}</strong>
                {aus.grund && <span>{aus.grund}</span>}
              </div>
            ) : (
              <p className={`${stil.status} ${status.art === 'schach' ? stil.statusSchach : ''}`}>
                {hinweis ?? status.text}
              </p>
            )}
            {fall.wahl ? (
              <button
                type="button"
                className="hb-kn is-gold is-haupt is-breit"
                disabled={!vorgemerkt}
                onClick={() => setGesendet(`wahl ${vorgemerkt}`)}
              >
                {vorgemerkt
                  ? `♛︎ ${tf('brochess.wahl.bestaetigen', { figur: figurName(fall.sicht.brett[feldNr(vorgemerkt)] ?? ''), feld: vorgemerkt })}`
                  : t('brochess.wahl.erstAntippen')}
              </button>
            ) : (
              <p className="hb-klein">
                {gesendet ? `Ginge an den Server: ${gesendet}` : 'Figur antippen, dann Ziel.'}
              </p>
            )}
          </footer>
        </>
      )}
    </div>
    </div>
  );
}

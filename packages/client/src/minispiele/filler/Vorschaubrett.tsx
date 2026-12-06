import { GRAUTOENE, farbeVon, farbzahlAus } from './farben';
import { nachbarAn } from './nachbarn';
import type { Variante } from './sicht';

/**
 * Die Vorschau im Menue: ein kleines Brett je Spielart, im Slot ihrer Kachel.
 *
 * Kein Screenshot und keine Simulation, sondern ein festes Muster, das je
 * Spielart anders gezeichnet wird — Nebel grau bis auf den eigenen Rand,
 * Build voller Waende, Extreme mit sieben Farben und drei Sternen. Wer
 * die Spielarten zum ersten Mal sieht, soll am Bild erkennen, was der
 * Schalter tut, bevor er einen Tisch aufmacht.
 */
const VORSCHAU_SPALTEN = 8;
const VORSCHAU_ZEILEN = 5;
/** Farbmuster: kein Feld traegt die Farbe seines linken oder oberen Nachbarn. */
function vorschauFarbe(platz: number, farbzahl: number): number {
  const x = platz % VORSCHAU_SPALTEN;
  const y = Math.floor(platz / VORSCHAU_SPALTEN);
  return (x * 3 + y * 5 + Math.floor(x / 3)) % farbzahl;
}
/** Das eigene Gebiet unten links: drei Felder, wie nach dem ersten Zug. */
const VORSCHAU_EIGEN = new Set([32, 33, 24]);
const VORSCHAU_FREMD = new Set([7, 6, 15]);
/*
 * Zu viert (seit dem 06.12.2026 eine eigene Kachel „Zu viert" auf der
 * Startseite): Die beiden anderen Ecken sind ebenfalls besetzt, in Gruen und
 * Orange — so erkennt man am Bild, dass es vier Gegner-Ecken gibt, ohne dass
 * die Kachel es dazuschreiben muss.
 */
const VORSCHAU_VIER_OL = new Set([0, 1, 8]);
const VORSCHAU_VIER_UR = new Set([39, 38, 31]);
const VORSCHAU_STERNE = [12, 27, 21];
/**
 * Build zeigt sechs Waende, so viele wie ein Spieler dort hat (seit dem
 * 06.12.2026; vorher vierzehn fuer damals zehn Mauern — auf dem 80 px kleinen
 * Brett im Modus-Dialog war das ein Gitter). Extreme nur drei, damit die
 * Sterne zu sehen bleiben.
 */
const VORSCHAU_WAENDE_BUILD: [number, number][] = [
  [9, 10],
  [10, 18],
  [12, 13],
  [13, 21],
  [29, 30],
  [14, 22],
];
const VORSCHAU_WAENDE_EXTREME: [number, number][] = [
  [25, 26],
  [18, 26],
  [13, 14],
];

/**
 * Dicke einer Wand als Anteil der Feldgroesse. Relativ und nicht in Pixeln:
 * Dasselbe Brett steht im Menue rund 160 px breit und im Modus-Dialog der
 * Startseite nur 80 px — eine feste 5-px-Wand war dort halb so dick wie ein
 * Feld (Niklas, 06.12.2026).
 */
const WAND_ANTEIL = 0.26;

export function Vorschaubrett({
  variante,
  vorgabe,
  vier = false,
}: {
  variante: Variante;
  /** Regelsatz des Moduls, sobald er da ist — fuer die Farbzahl. */
  vorgabe: Record<string, unknown> | null;
  /** Vier besetzte Ecken (Extreme zu viert). */
  vier?: boolean;
}): React.JSX.Element {
  const farbzahl = farbzahlAus(vorgabe, variante, vier ? 4 : 2);
  const nebel = variante === 'nebel';
  const mauern = variante === 'build' || variante === 'extreme';
  /*
   * Build: ein Stern in der Startecke des Gegners — der Ausgleich fuer den
   * Nachziehenden (Startfeld als Stern, +1 Punkt und +1 Mauer, seit dem
   * 06.12.2026). Extreme: die verstreuten Sterne des grossen Bretts.
   */
  const sterne =
    variante === 'extreme' ? new Set(VORSCHAU_STERNE) : variante === 'build' ? new Set([7]) : new Set<number>();
  /* Im Nebel sichtbar: das eigene Gebiet und dessen Nachbarn. */
  const sichtbar = new Set<number>();
  for (const p of VORSCHAU_EIGEN) {
    sichtbar.add(p);
    const n = nachbarAn(p, 'oben', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const r = nachbarAn(p, 'rechts', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const l = nachbarAn(p, 'links', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    const u = nachbarAn(p, 'unten', VORSCHAU_SPALTEN, VORSCHAU_ZEILEN);
    for (const x of [n, r, l, u]) if (x !== null) sichtbar.add(x);
  }
  const breite = 100 / VORSCHAU_SPALTEN;
  const hoehe = 100 / VORSCHAU_ZEILEN;
  // Kein aria-hidden hier: Das setzt der Kachel-Slot, und der Name der
  // Kachel ist ihr Titel — ein Brett aus 40 Feldern gibt nichts vorzulesen.
  return (
    <div
      className="fl-vorschau-brett"
      data-variante={variante}
      style={{ gridTemplateColumns: `repeat(${VORSCHAU_SPALTEN}, 1fr)` }}
    >
        {Array.from({ length: VORSCHAU_SPALTEN * VORSCHAU_ZEILEN }, (_, platz) => {
          const eigen = VORSCHAU_EIGEN.has(platz);
          const ol = vier && VORSCHAU_VIER_OL.has(platz);
          const ur = vier && VORSCHAU_VIER_UR.has(platz);
          const fremd = VORSCHAU_FREMD.has(platz) || ol || ur;
          const verdeckt = nebel && !sichtbar.has(platz);
          const farbe = eigen ? 0 : ol ? 1 : ur ? 6 : fremd ? 3 : vorschauFarbe(platz, farbzahl);
          return (
            <span
              key={platz}
              className="fl-vorschau-feld"
              data-eigen={eigen ? '' : undefined}
              data-fremd={fremd && !verdeckt ? '' : undefined}
              style={{
                background: verdeckt
                  ? (GRAUTOENE[(platz * 7) % GRAUTOENE.length] ?? GRAUTOENE[0])
                  : farbeVon(farbe),
              }}
            >
              {sterne.has(platz) && <i className="fl-stern" />}
            </span>
          );
        })}
        {mauern &&
          (variante === 'build' ? VORSCHAU_WAENDE_BUILD : VORSCHAU_WAENDE_EXTREME).map(([a, b]) => {
            const quer = b - a === VORSCHAU_SPALTEN;
            const links = a % VORSCHAU_SPALTEN;
            const oben = Math.floor(a / VORSCHAU_SPALTEN);
            const stil = quer
              ? {
                  left: `${links * breite}%`,
                  top: `${oben * hoehe + hoehe}%`,
                  width: `${breite}%`,
                  height: `${hoehe * WAND_ANTEIL}%`,
                }
              : {
                  left: `${links * breite + breite}%`,
                  top: `${oben * hoehe}%`,
                  height: `${hoehe}%`,
                  width: `${breite * WAND_ANTEIL}%`,
                };
            return <span key={`${a}:${b}`} className="fl-wand" data-quer={quer ? '' : undefined} style={stil} />;
          })}
    </div>
  );
}

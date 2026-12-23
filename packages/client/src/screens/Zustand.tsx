/**
 * Laden, Fehler und Leer in einem Kleid (23.12.2026).
 *
 * Bis dahin baute jeder Reiter seine Zustände selbst: Der Shop zeigte einen
 * roten Kasten mit unterstrichenem Wort, die Sammlung nackten Text, in dem man
 * „Erneut versuchen" nicht als Knopf erkannte, der Cup einen eigenen Goldknopf.
 * Drei Sprachen für dieselbe Lage — deshalb steht die Form jetzt hier und die
 * Seite bringt nur noch ihren Satz mit.
 *
 * Bewusst ohne eigene i18n-Schlüssel: Was fehlt und was der Knopf tut, weiß nur
 * die Seite. Ein allgemeines „Etwas ging schief" hilft niemandem.
 *
 * Die Knöpfe sind die des Hubs (`hb-kn`), deshalb gehört der Baustein unter
 * eine `.hb`- oder `.spe`-Wurzel.
 */
import './zustand.css';

/** Der Satz bleibt lesbar: Ruhige Flächen allein sagen einem Vorleser nichts. */
export function Laedt({ text, plaetze = 3 }: { text: string; plaetze?: number }): React.JSX.Element {
  return (
    <div className="zst zst-laedt" role="status">
      <div className="zst-plaetze" aria-hidden="true">
        {Array.from({ length: plaetze }, (_, i) => <i key={i} />)}
      </div>
      <p>{text}</p>
    </div>
  );
}

/**
 * Ein Satz und ein Knopf.
 *
 * `meldung` ist die leisere Fassung für „ging nicht, weggetippt" (etwa ein
 * gescheiterter Kauf): kein Goldknopf, weil es nichts zu wiederholen gibt, und
 * sie klebt oben — wer ganz unten kauft, sähe sie sonst nie.
 */
export function Fehler({ text, knopf, onKnopf, meldung = false }: {
  text: string; knopf: string; onKnopf: () => void; meldung?: boolean;
}): React.JSX.Element {
  return (
    <div className={`zst zst-fehler${meldung ? ' ist-meldung' : ''}`} role="alert">
      <p>{text}</p>
      <button type="button" className={`hb-kn ${meldung ? 'is-zweit' : 'is-gold'}`} onClick={onKnopf}>{knopf}</button>
    </div>
  );
}

/** Nichts da, und das ist in Ordnung: kein Alarm, kein Knopf. */
export function Leer({ text }: { text: string }): React.JSX.Element {
  return <p className="zst zst-leer">{text}</p>;
}

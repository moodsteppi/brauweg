import { regelBild } from '../regelbilder';

/**
 * Die Bausteine des Regel-Blatts in der Spielwahl („Regeln auswählen“).
 *
 * Robin, 06.12.2026: Das Blatt war ein Durcheinander aus Chips, Auswahllisten
 * und grauen Häkchen — je Spiel anders. Jetzt hat jede Einstellung dieselbe
 * Form: ein Abschnitt mit Zeichen und Überschrift, darin entweder Kacheln
 * (Spielart, Kurs, Regeln) oder eine Reihe Chips (Zahlen und kurze Wahlen).
 * Die Regelkacheln tragen dieselben Zeichen wie früher die Tischerstellung
 * (`regelbilder.ts`) — ein Schwein erkennt man schneller als „Schweinchen“.
 *
 * Auswahllisten (`<select>`) gibt es hier bewusst keine mehr: Auf dem Handy
 * öffnen sie ein Systemmenü, das nicht nach dem Spiel aussieht, und man sieht
 * nicht, was es sonst noch gäbe.
 */

export function Abschnitt({
  zeichen,
  titel,
  rechts,
  ohneKopf = false,
  children,
}: {
  zeichen: string;
  titel: string;
  /**
   * Keine sichtbare Überschrift — der Titel bleibt als Name des Abschnitts für
   * Vorleser. Farbduell nutzt das für die Spielart (Niklas, 06.12.2026): Die
   * Kacheln tragen dort ihr eigenes Brett und stehen direkt unter dem Spielnamen.
   */
  ohneKopf?: boolean;
  /** Kleine Angabe rechts in der Überschrift, z. B. „5 von 12 an“. */
  rechts?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="sg-einst" aria-label={titel}>
      {!ohneKopf && (
        <h3>
          <span className="sg-einst-zeichen" aria-hidden="true">
            {zeichen}
          </span>
          {titel}
          {rechts && <small>{rechts}</small>}
        </h3>
      )}
      {children}
    </section>
  );
}

export interface Wahl<T extends string | number> {
  readonly wert: T;
  readonly name: string;
  readonly gesperrt?: boolean;
}

/** Eine Reihe Chips, genau einer ist an — für Zahlen und kurze Wahlen. */
export function Chipwahl<T extends string | number>({
  label,
  werte,
  wert,
  onWahl,
}: {
  label: string;
  werte: readonly Wahl<T>[];
  wert: T;
  onWahl: (wert: T) => void;
}): React.JSX.Element {
  return (
    <div className="sg-chips sg-einst-chips" role="radiogroup" aria-label={label}>
      {werte.map((w) => (
        <button
          key={String(w.wert)}
          type="button"
          role="radio"
          aria-checked={w.wert === wert}
          data-an={w.wert === wert || undefined}
          disabled={w.gesperrt}
          onClick={() => onWahl(w.wert)}
        >
          {w.name}
        </button>
      ))}
    </div>
  );
}

export interface Kachel {
  readonly id: string;
  readonly name: string;
  /** Ein Bild (Spielart, Insel) — sonst steht das Zeichen. */
  readonly bild?: string | null;
  /**
   * Ein gezeichnetes Bild statt Datei oder Zeichen — Farbduell legt hier sein
   * Vorschaubrett hinein (Niklas, 06.12.2026: „das Bild von unten jeweils an
   * die Stelle der Icons"). Gewinnt vor `bild` und `zeichen`.
   */
  readonly vorschau?: React.ReactNode;
  readonly zeichen?: string;
  /** Kleine Zeile darunter, z. B. Par und Sterne. */
  readonly unter?: React.ReactNode;
  readonly gesperrt?: boolean;
}

/** Kacheln, genau eine ist gewählt — Spielart, Kurs. */
export function Kachelwahl({
  label,
  kacheln,
  gewaehlt,
  onWahl,
}: {
  label: string;
  kacheln: readonly Kachel[];
  gewaehlt: string | undefined;
  onWahl: (id: string) => void;
}): React.JSX.Element {
  return (
    <div className="sg-einst-kacheln" role="radiogroup" aria-label={label}>
      {kacheln.map((k) => {
        const an = k.id === gewaehlt;
        return (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={an}
            aria-label={k.name}
            className="sg-einst-kachel"
            data-an={an || undefined}
            data-bild={k.bild || k.vorschau ? '' : undefined}
            disabled={k.gesperrt}
            onClick={() => onWahl(k.id)}
          >
            {k.vorschau ? (
              <span className="sg-einst-kachel-vorschau" aria-hidden="true">
                {k.vorschau}
              </span>
            ) : k.bild ? (
              <span className="sg-einst-kachel-bild" style={{ backgroundImage: `url(${k.bild})` }} aria-hidden="true" />
            ) : (
              <span className="sg-einst-kachel-zeichen" aria-hidden="true">
                {k.zeichen ?? '🎲'}
              </span>
            )}
            <strong>{k.name}</strong>
            {k.unter && <small>{k.unter}</small>}
            <span className="sg-einst-haken" aria-hidden="true">
              ✓
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface Regel {
  /** Schlüssel für das Zeichen in `regelbilder.ts`. */
  readonly key: string;
  readonly name: string;
  readonly an: boolean;
}

/** Ja/Nein-Regeln als Kacheln mit Zeichen, an/aus durch Antippen. */
export function Regelkacheln({
  regeln,
  onUmschalten,
}: {
  regeln: readonly Regel[];
  onUmschalten: (key: string, an: boolean) => void;
}): React.JSX.Element {
  return (
    <div className="sg-einst-regeln">
      {regeln.map((r) => (
        <button
          key={r.key}
          type="button"
          className="sg-einst-regel"
          aria-pressed={r.an}
          data-an={r.an || undefined}
          onClick={() => onUmschalten(r.key, !r.an)}
        >
          <span className="sg-einst-regel-zeichen" aria-hidden="true">
            {regelBild(r.key)}
          </span>
          {r.name}
          <span className="sg-einst-haken" aria-hidden="true">
            ✓
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * Ein Zeichen für Spielarten ohne eigenes Bild. Die Stufen heißen in allen
 * Spielen gleich, deshalb reicht eine Liste nach Kennung; alles andere
 * bekommt den Würfel — sichtbar allgemein statt leer.
 */
const ART_ZEICHEN: Readonly<Record<string, string>> = {
  anfaenger: '🐣',
  leicht: '🐣',
  normal: '🙂',
  standard: '⭐',
  mittel: '🙂',
  hart: '🔥',
  profi: '🎓',
  experte: '🎓',
  chaos: '🌀',
  kurz: '⚡',
  lang: '⏳',
  klassisch: '🏛️',
  klar: '☀️',
  nebel: '🌫️',
  build: '🧱',
  extreme: '💥',
  fun: '🎉',
};

export function artZeichen(id: string): string {
  return ART_ZEICHEN[id] ?? '🎲';
}

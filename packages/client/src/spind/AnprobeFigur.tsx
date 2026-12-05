import { LobbyFigur } from '../startseite/LobbyFigur';
import { LEINWAND_2D, bild2D, type Emote } from '../startseite/lobby';
import { ebenenVon } from './sets';

/**
 * Der eigene Pinguin mit seinen Teilen — für Spind und Profil.
 *
 * Seit den Sets (Robin, 05.12.2026) ist das immer der gemalte Grundpinguin,
 * und die Teile liegen als ganze Ebenen darüber (`spind/sets.ts`). Bis dahin
 * legte diese Stelle die gezeichneten Hüte und Brillen des Kleiderschranks
 * über die Figur, ausgerichtet an den Augen des **3D**-Blatts — die Bühne zeigt
 * aber längst die 2D-Bilder mit anderer Leinwand. Daher saßen Brille und Hut
 * versetzt, und die Kappe des Grundpinguins blieb darunter stehen (Robin:
 * „ganz versetzt, wenn man die ranmacht“).
 */
export function AnprobeFigur({
  emote = 'stand',
  hoehe,
  teile,
  onFertig,
}: {
  emote?: Emote;
  /** CSS-Höhe wie bei `LobbyFigur`. */
  hoehe: string;
  /** Getragene bzw. anprobierte Teile (Katalogkennungen). */
  teile: readonly string[];
  onFertig?: () => void;
}): React.JSX.Element {
  return <LobbyFigur figur="basis" emote={emote} hoehe={hoehe} teile={teile} onFertig={onFertig} />;
}

/**
 * Nur der Kopf des Grundpinguins mit seinen Teilen — statt eines festen
 * Porträts, das ja keinen Hut kennt. Dieselben Ebenen wie die Figur, als
 * Hintergrund vergrößert und auf den Kopf geschoben: Die Leinwand ist
 * 720 × 900, gezeigt wird das Quadrat x 105–615, y 20–530 (Kopf samt Hut).
 */
export function PinguinKopf({ teile, className }: { teile: readonly string[]; className?: string }): React.JSX.Element {
  const ebenen = [...ebenenVon(teile), bild2D('basis', 'stand')];
  const ausschnitt = 510;
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        aspectRatio: '1',
        backgroundImage: ebenen.map((u) => `url(${u})`).join(', '),
        // Breite der Leinwand im Verhältnis zum Ausschnitt; die Lage in Prozent
        // ist Versatz / (Bildgröße − Ausschnitt), siehe Kopf der Funktion.
        backgroundSize: `${((LEINWAND_2D_PIXEL.breite / ausschnitt) * 100).toFixed(1)}% auto`,
        backgroundPosition: `${((105 / (LEINWAND_2D_PIXEL.breite - ausschnitt)) * 100).toFixed(1)}% ${((20 / (LEINWAND_2D_PIXEL.hoehe - ausschnitt)) * 100).toFixed(1)}%`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
}

/** Die ausgelieferten 2D-Bilder sind 720 × 900 (dasselbe Seitenverhältnis wie `LEINWAND_2D`). */
const LEINWAND_2D_PIXEL = { breite: 720, hoehe: (720 * LEINWAND_2D.hoehe) / LEINWAND_2D.breite } as const;

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import './tisch-regeln.css';

/**
 * Der Regelknopf oben am Tisch und das Blatt, das er öffnet — für die Tische,
 * die kein eigenes Regelwerk haben (Schwimmen, Bauernskat, DreckBro; Tom,
 * 06.12.2026: „ja alles rein“). Mau-Mau hat dasselbe schon länger
 * (`minispiele/maumau/Regelwerk.tsx`); dieses Blatt sieht gleich aus, hängt
 * aber nicht an der Mau-Mau-Tischklasse, weil Bauernskat und DreckBro eine
 * andere Wurzel haben und das Mau-Mau-Blatt dort ungestylt mitten im Tisch
 * stünde.
 *
 * Der Inhalt kommt vom jeweiligen Spiel und liest den Regelsatz aus der
 * Sicht, wo es einen gibt: So sagt das Blatt nie etwas anderes als der Tisch.
 */
export function RegelKnopf({ onClick, label = t('tisch.regeln.knopf') }: { onClick: () => void; label?: string }): React.JSX.Element {
  return (
    <button type="button" className="tr-knopf" onClick={onClick}>
      {label}
    </button>
  );
}

export function RegelBlattTisch({
  titel,
  onClose,
  schliessen = t('tisch.regeln.verstanden'),
  children,
}: {
  titel: string;
  onClose: () => void;
  schliessen?: string;
  children: ReactNode;
}): React.JSX.Element {
  // Per Portal an <body>: Die Tische liegen in Containern mit transform, und
  // darin bezieht sich `position: fixed` auf den Container statt aufs
  // Fenster. In der iOS-Hülle stand das Blatt deshalb unten über den Rand,
  // „Verstanden" war nicht erreichbar (Simulator, 06.12.2026).
  return createPortal(
    <div className="tr-schleier" role="dialog" aria-modal="true" aria-label={titel} onClick={onClose}>
      <div className="tr-blatt" onClick={(e) => e.stopPropagation()}>
        <h2>{titel}</h2>
        <div className="tr-inhalt">{children}</div>
        <button type="button" className="primary" onClick={onClose}>
          {schliessen}
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Ein runder Knopf, den man auch halten kann. Der Finger bleibt gefangen: Rutscht der Daumen, reißt das Halten nicht ab. */
import type { PointerEvent, ReactNode } from 'react';

export function Halteknopf({ klasse, stand, gesperrt, onDruck, children, ...daten }: {
  klasse: string;
  /** 0 bis 1: der Ring außen herum. null = kein Ring. */
  stand: number | null;
  gesperrt?: boolean;
  onDruck: (an: boolean) => void;
  children: ReactNode;
  'aria-label'?: string;
  'data-tat'?: string;
}): ReactNode {
  const runter = (e: PointerEvent<HTMLButtonElement>): void => {
    if (e.button > 0) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    onDruck(true);
  };
  const hoch = (): void => onDruck(false);
  return (
    <button type="button" className={klasse} aria-disabled={gesperrt || undefined} {...daten}
      onPointerDown={runter} onPointerUp={hoch} onPointerCancel={hoch} onLostPointerCapture={hoch}
      onClick={(e) => { if (e.detail === 0) { onDruck(true); hoch(); } }}>
      {stand !== null && <Ring stand={stand} />}
      {children}
    </button>
  );
}

export const Ring = ({ stand }: { stand: number }): ReactNode => (
  <svg className="skj-ring" viewBox="0 0 100 100" aria-hidden="true">
    <circle className="skj-ring-bahn" cx="50" cy="50" r="46" />
    <circle className="skj-ring-stand" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - stand }} />
  </svg>
);

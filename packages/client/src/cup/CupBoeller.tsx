import { tf } from '../i18n/einsetzen';

/**
 * Der Tagesstand eines Spiels als Böller: gezündet = Runde gespielt, offen =
 * noch frei (Tom, 27.12.2026: „sofort sehen, ob man seine drei Tagesrunden
 * schon hat"). Gezündet und offen unterscheiden sich in der Form (Funke, volle
 * Fläche gegen gestrichelten Umriss), nicht nur in der Farbe.
 */
export function CupBoeller({ n, von }: { n: number; von: number }): React.JSX.Element {
  return (
    <span className="cup-boeller" role="img" aria-label={tf('cup.stand.aria', { n, von })}>
      {Array.from({ length: von }, (_, i) =>
        i < n ? (
          <svg key={i} viewBox="0 0 16 26" aria-hidden="true">
            <path d="M8 10q-.5-3 1.500-4" fill="none" stroke="#e8c48a" strokeWidth="1.600" strokeLinecap="round" />
            <path d="M10.500 0l1.100 2.900 2.900-1-1.500 2.700 2.500 1.700-3.100.4.300 3-2.200-2.100-2.200 2.100.3-3-3.100-.4L8 4.600 6.500 1.900l2.900 1z" fill="#ffc83d" />
            <rect x="3" y="10" width="10" height="15" rx="2" fill="#ff6f52" stroke="#0c2f33" strokeWidth="1.200" />
            <path d="M3.600 13.200h8.800M3.600 21.800h8.800" stroke="#fff1cf" strokeWidth="2" />
          </svg>
        ) : (
          <svg key={i} viewBox="0 0 16 26" aria-hidden="true">
            <rect x="3" y="10" width="10" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.500" strokeDasharray="2.600 1.900" />
          </svg>
        ),
      )}
    </span>
  );
}

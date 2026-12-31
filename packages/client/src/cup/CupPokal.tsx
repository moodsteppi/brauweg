import { useId } from 'react';
import './cup-pokal.css';

/** Unter dieser Größe verschwimmen „27" und Einzelfunken; dann die einfache Fassung. */
const AUSFUEHRLICH_AB = 28;

/**
 * Der Silvesterpokal (Tom, 27.12.2026): goldener Pokal mit der 27, statt der
 * Henkel links und rechts eine Rakete, die nach unten Funken sprüht. Das
 * Zeichen für Cup-Pokale überall im Cup und am Partie-Ende — die Trophäen der
 * Plattform sind etwas anderes. Gezeichnet, in zwei Fassungen: groß mit allen
 * Einzelheiten, neben den Zahlen mit dickeren Formen.
 */
export function CupPokal({ groesse = 24, className = '' }: { groesse?: number; className?: string }): React.JSX.Element {
  const gold = `g${useId().replace(/:/g, '')}`;
  const gross = groesse >= AUSFUEHRLICH_AB;
  return (
    <svg className={`cup-pokal ${className}`} width={groesse} height={groesse} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gold} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff1b0" />
          <stop offset=".45" stopColor="#f5c02e" />
          <stop offset="1" stopColor="#b9780f" />
        </linearGradient>
      </defs>
      {gross ? <Ausfuehrlich gold={`url(#${gold})`} /> : <Einfach gold={`url(#${gold})`} />}
    </svg>
  );
}

const SEITEN = ['', 'translate(64 0) scale(-1 1)'];

function Ausfuehrlich({ gold }: { gold: string }): React.JSX.Element {
  return (
    <>
      {SEITEN.map((spiegel) => (
        <g key={spiegel} transform={spiegel}>
          {/* Haltebänder: So hängt die Rakete am Pokal, wo sonst der Henkel säße. */}
          <path d="M9 19h10M9 29h12" stroke="#4a2400" strokeWidth="4.600" strokeLinecap="round" />
          <path d="M9 19h10M9 29h12" stroke="#f5c02e" strokeWidth="2" strokeLinecap="round" />
          <g stroke="#4a2400" strokeWidth="1.800" strokeLinejoin="round">
            <path d="M4.500 30.500L1.200 38l3.300-1zM12.500 30.500L15.800 38l-3.300-1z" fill="#e2503a" />
            <path d="M4.500 15h8v22h-8z" fill="#fff1cf" />
            <path d="M4.500 21h8v5h-8zM4.500 31.500h8V37h-8z" fill="#ff6f52" stroke="none" />
            <path d="M4.500 15h8v22h-8z" fill="none" />
            <path d="M8.500 3.500C12 7.500 13.800 11 13.800 15.500H3.200C3.200 11 5 7.500 8.500 3.500z" fill="#ff6f52" />
          </g>
          <path d="M7 9.500c-.8 1.300-1.300 2.500-1.500 3.800" stroke="#ffd0c2" strokeWidth="1.500" strokeLinecap="round" fill="none" />
          <path d="M8.500 39.500l2.800 4.500-2.800 5-2.800-5z" fill="#ffc83d" stroke="#c4571a" strokeWidth="1.200" strokeLinejoin="round" />
          <g fill="#ffc83d">
            <circle className="cup-funke" cx="4" cy="48" r="1.500" />
            <circle className="cup-funke" cx="13" cy="50" r="1.700" />
            <circle className="cup-funke" cx="8.500" cy="54" r="1.500" />
            <circle className="cup-funke" cx="4.500" cy="58" r="1.200" />
            <circle className="cup-funke" cx="12" cy="59.500" r="1.200" />
          </g>
        </g>
      ))}
      <g stroke="#4a2400" strokeWidth="2.200" strokeLinejoin="round">
        <path d="M17.500 9h29v10c0 12.500-6 20-14.500 20S17.500 31.500 17.500 19z" fill={gold} />
        <path d="M28 38.500h8l1.200 9H26.800z" fill={gold} />
        <path d="M21.500 47.500h21l3 9.500h-27z" fill={gold} />
        <path d="M16 5.500h32v5H16z" fill="#ffe08a" />
      </g>
      <path d="M21.200 15c.2 6 1.500 11 4.200 15" stroke="#fff" strokeWidth="2.200" strokeLinecap="round" fill="none" opacity=".75" />
      <path d="M25 20c0-4.400 6.200-4.400 6.200 0 0 3.300-4.300 4.900-6.200 8.500h6.600M34.300 17.300h6.400c-2.400 3.400-3.500 6.500-3.900 11.200" fill="none" stroke="#c4422a" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

function Einfach({ gold }: { gold: string }): React.JSX.Element {
  return (
    <>
      {SEITEN.map((spiegel) => (
        <g key={spiegel} transform={spiegel}>
          <path d="M8.500 1.500C13 7 15 11 15 17v21H2V17c0-6 2-10 6.500-15.500z" fill="#ff6f52" stroke="#4a2400" strokeWidth="3" strokeLinejoin="round" />
          <path d="M3.500 20h10v8h-10z" fill="#fff1cf" />
          <path d="M8.500 41.500l4.500 7-4.500 7-4.500-7z" fill="#ffc83d" />
          <circle cx="8.500" cy="60.500" r="2.600" fill="#ffc83d" />
        </g>
      ))}
      <g stroke="#4a2400" strokeWidth="3" strokeLinejoin="round">
        <path d="M18.500 6h27v14c0 12-5 19-13.500 19S18.500 32 18.500 20z" fill={gold} />
        <path d="M27.500 38h9v10h-9z" fill={gold} />
        <path d="M21 48h22v11H21z" fill={gold} />
      </g>
      <path d="M24 12c0 7 1 12 3.500 16" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" fill="none" opacity=".8" />
    </>
  );
}

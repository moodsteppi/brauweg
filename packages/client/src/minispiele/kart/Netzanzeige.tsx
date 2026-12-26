/**
 * Netz-Anzeige im Online-Kartrennen: eine kleine Ecke mit Ping, Alter des letzten Funks je Mitspieler,
 * Zittern und Aussetzern (Robin, 08.12.2026: beim Rennen mit Freunden sah jeder einen anderen Stand, und
 * niemand konnte sagen, ob es am Netz liegt).
 *
 * **Nur auf staging und dev** (Webseite oder App gegen deren Server) und lokal, nie in der Produktion: Sie ist
 * ein Messwerkzeug, kein Teil des Spiels.
 */
import { useEffect, useState } from 'react';

import { apiBase } from '../../laufzeit';
import { istTestumgebung } from '../../testumgebung';
import type { Funk, NetzStand } from './funk';

/** Läuft diese Ausgabe gegen staging, dev (oder lokal)? Dieselbe Weiche wie die Beispielsiedlung in Brosiedler. */
export function netzAnzeigeAn(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return istTestumgebung(apiBase ? new URL(apiBase).hostname : window.location.hostname);
  } catch {
    return false;
  }
}

/** Farbe nach Güte: grün, gelb, rot. */
function guete(ms: number | null, gut: number, schlecht: number): string {
  if (ms === null) return '#bbb';
  return ms <= gut ? '#8ef08e' : ms <= schlecht ? '#ffd36b' : '#ff7a6b';
}

export function Netzanzeige({ funk, namen }: { funk: Funk | null; namen: readonly string[] }): React.JSX.Element | null {
  const [stand, setStand] = useState<NetzStand | null>(null);
  useEffect(() => {
    if (!funk) return;
    const t = setInterval(() => setStand(funk.netzStand()), 400);
    return () => clearInterval(t);
  }, [funk]);
  if (!stand) return null;
  return (
    <div
      data-netzanzeige=""
      style={{
        position: 'absolute',
        top: 'calc(max(10px, env(safe-area-inset-top)) + 70px)',
        right: 'max(12px, env(safe-area-inset-right))',
        padding: '4px 8px',
        borderRadius: 8,
        background: 'rgba(0, 0, 0, 0.5)',
        color: '#fff',
        font: '600 11px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        pointerEvents: 'none',
        textAlign: 'right',
        zIndex: 5,
      }}
    >
      <div>
        Ping <b style={{ color: guete(stand.ping, 80, 160) }}>{stand.ping ?? '–'}</b>
        {stand.pingRoh !== null && <span style={{ opacity: 0.6 }}> ({stand.pingRoh})</span>} ms
      </div>
      {stand.mitspieler.map((m) => (
        <div key={m.sitz}>
          {(namen[m.sitz] ?? `Sitz ${m.sitz + 1}`).slice(0, 10)}{' '}
          <b style={{ color: guete(m.alter, 60, 150) }}>{m.alter ?? '–'}</b> alt · ±{m.zittern} · P{m.puffer}
          {m.laufzeit !== null && <> · L{m.laufzeit}</>}
          {m.aussetzer > 0 && <span style={{ color: '#ff7a6b' }}> · {m.aussetzer}✕</span>}
        </div>
      ))}
    </div>
  );
}

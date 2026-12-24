/**
 * Schutz gegen den leeren Bildschirm.
 *
 * Warum es das gibt: Robin landete am 30.11.2026 auf dem Handy immer wieder
 * auf einer leeren, dunklen Fläche statt auf der Startseite. Bis dahin hing
 * die ganze App ohne Fehlergrenze an `createRoot`. Wirft irgendein Bildschirm
 * beim Zeichnen, hängt React den GANZEN Baum ab — übrig bleibt nur der
 * Seitenhintergrund (`--bg`), ohne Knopf, ohne Hinweis, und auch das
 * Rückmelde-Widget ist weg.
 *
 * Der häufigste Auslöser ist dabei gar kein Programmfehler: Nach jedem Deploy
 * tragen die nachgeladenen Teile (`lazy(() => import(…))`) neue Dateinamen.
 * Eine Seite, die vorher geöffnet war — am Handy bleibt die Startseite
 * stundenlang im Hintergrund liegen —, fragt beim nächsten Wechsel nach den
 * alten Namen, bekommt nichts, und das `lazy` wirft. In der Nacht zum
 * 30.11. gingen zwanzig Merges nach staging, also zwanzig solcher Wechsel.
 *
 * Darum zwei Dinge:
 * 1. Ein Nachladefehler lädt die Seite EINMAL neu (danach stimmen die Namen
 *    wieder). Die Sperre in der Sitzung verhindert eine Schleife, falls die
 *    Datei wirklich fehlt.
 * 2. Jeder andere Fehler zeigt eine Fläche mit „Neu laden" und dem
 *    Fehlertext, damit ein Screenshot reicht, um ihn zu finden.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';

import { t } from './i18n';

const SPERRE = 'brauweg.neugeladen';
/** Innerhalb dieser Zeit wird nicht ein zweites Mal von selbst neu geladen. */
const SPERRFRIST_MS = 30_000;

/** Erkennt die Meldungen, mit denen Safari, Chrome und Firefox einen fehlenden Teil melden. */
export function istNachladefehler(fehler: unknown): boolean {
  const text = fehler instanceof Error ? `${fehler.name} ${fehler.message}` : String(fehler ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    text,
  );
}

/**
 * Lädt einmal neu und gibt zurück, ob es das getan hat. Ein zweiter Versuch
 * innerhalb der Sperrfrist unterbleibt — dann fehlt die Datei wirklich, und
 * eine Schleife aus Neuladen wäre schlimmer als die Fehlerfläche.
 */
export function einmalNeuLaden(jetzt = Date.now(), laden: () => void = () => window.location.reload()): boolean {
  let zuletzt = 0;
  try {
    zuletzt = Number(sessionStorage.getItem(SPERRE) ?? 0);
  } catch {
    // Privater Modus ohne Speicher: lieber gar nicht von selbst neu laden.
    return false;
  }
  if (jetzt - zuletzt < SPERRFRIST_MS) return false;
  try {
    sessionStorage.setItem(SPERRE, String(jetzt));
  } catch {
    return false;
  }
  laden();
  return true;
}

/** Einmal beim Start: Vite meldet fehlende vorgeladene Teile über dieses Ereignis. */
export function horcheAufNachladefehler(): void {
  window.addEventListener('vite:preloadError', (ereignis) => {
    if (einmalNeuLaden()) ereignis.preventDefault();
  });
}

interface Zustand {
  fehler: unknown;
}

export class Schirmschutz extends Component<{ children: ReactNode }, Zustand> {
  override state: Zustand = { fehler: null };

  static getDerivedStateFromError(fehler: unknown): Zustand {
    return { fehler: fehler ?? new Error(t('app.fehler.unbekannt')) };
  }

  override componentDidCatch(fehler: unknown, info: ErrorInfo): void {
    // In die Konsole, damit `aufzeichnung.ts` ihn mitschreibt, wo sie läuft.
    console.error('Schirmschutz:', fehler, info.componentStack);
    if (istNachladefehler(fehler)) einmalNeuLaden();
  }

  override render(): ReactNode {
    const { fehler } = this.state;
    if (!fehler) return this.props.children;
    const text = fehler instanceof Error ? fehler.message : String(fehler);
    return (
      // Bewusst ohne eigene CSS-Datei: Wenn schon das Nachladen scheitert,
      // darf die Fehlerfläche selbst nichts nachladen müssen.
      <div
        role="alert"
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1rem',
          padding: '1.5rem',
          textAlign: 'center',
          color: '#f3e6c8',
        }}
      >
        <p style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>{t('app.fehler')}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            padding: '0.8rem 2rem',
            fontSize: '1.05rem',
            fontWeight: 700,
            borderRadius: '0.8rem',
            border: '2px solid #8a5a2b',
            background: '#f0b33c',
            color: '#3b2410',
          }}
        >
          {t('app.neuLaden')}
        </button>
        <p style={{ fontSize: '0.75rem', opacity: 0.6, margin: 0, maxWidth: '22rem', wordBreak: 'break-word' }}>
          {text.slice(0, 300)}
        </p>
      </div>
    );
  }
}

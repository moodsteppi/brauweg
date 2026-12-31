import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { zahl } from '../i18n';
import { mitEdelsteinen } from '../laufzeit';
import { pcZoom } from '../pc-gross';
import './zuflug.css';

/**
 * Neue Trophäen, Münzen und Edelsteine fliegen in den Kopf der Startseite
 * (Robin, 07.12.2026): „+9“ ploppt auf zwei Drittel der Bildschirmhöhe auf,
 * dann fliegen die Symbole einzeln zu ihrer Anzeige oben, und die Zahl dort
 * zählt mit jedem Treffer hoch.
 *
 * Woher der Zuwachs kommt, ist egal (Runde, Kiste, Kauf): Gemerkt wird der
 * Stand, den der Kopf zuletzt GEZEIGT hat, je Konto im localStorage. Liegt
 * der echte Stand darüber, sobald die Startseite zu sehen ist, fliegt die
 * Differenz. Weniger (ausgegeben) springt sofort. Beim allerersten Mal gibt
 * es nichts zu vergleichen — dann wird nur gemerkt.
 *
 * Solange ein Blatt offen ist (z. B. das Öffnen einer Kiste), wartet der Flug:
 * Er soll zu sehen sein, nicht hinter dem Blatt verpuffen.
 */

export type ZuflugArt = 'trophaeen' | 'muenzen' | 'edelsteine';
export type KopfStand = Record<ZuflugArt, number>;

const ARTEN: readonly ZuflugArt[] = ['trophaeen', 'muenzen', 'edelsteine'];
export const ZUFLUG_BILD: Record<ZuflugArt, string> = {
  trophaeen: '/hub/symbol-pokal.webp',
  muenzen: '/hub/symbol-muenze.webp',
  edelsteine: '/hub/symbol-edelstein.webp',
};

/** Wie viele Symbole fliegen: eins je Einheit bei kleinen Beträgen, nie mehr als zehn. */
export function anzahlFlieger(zuwachs: number): number {
  return Math.max(1, Math.min(10, Math.round(zuwachs)));
}

/** Die Zahl im Kopf, nachdem `angekommen` von `gesamt` Symbolen gelandet sind. */
export function zwischenstand(von: number, nach: number, angekommen: number, gesamt: number): number {
  if (angekommen >= gesamt) return nach;
  return von + Math.round(((nach - von) * angekommen) / gesamt);
}

function lesen(schluessel: string): KopfStand | null {
  try {
    const roh = JSON.parse(localStorage.getItem(schluessel) ?? 'null') as Partial<KopfStand> | null;
    if (!roh || ARTEN.some((a) => typeof roh[a] !== 'number')) return null;
    return roh as KopfStand;
  } catch {
    return null;
  }
}

function schreiben(schluessel: string, stand: KopfStand): void {
  try {
    localStorage.setItem(schluessel, JSON.stringify(stand));
  } catch {
    // Privater Modus: dann fliegt es eben beim nächsten Mal nicht.
  }
}

function blattOffen(): boolean {
  return document.hidden || !!document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]');
}

/** Ohne Bewegung (Einstellung des Geräts, oder kein `animate` wie in jsdom) springt die Zahl einfach. */
function ruhig(): boolean {
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Flug = { art: ZuflugArt; von: number; nach: number; nr: number };

/**
 * `werte`: der echte Stand. `aktiv`: Die Startseite mit dem Kopf ist gerade zu
 * sehen. Liefert, was der Kopf anzeigen soll, und die Ebene mit dem Flug.
 */
export function useZuflug(werte: KopfStand, aktiv: boolean, konto: string): { anzeige: KopfStand; ebene: React.ReactNode } {
  const schluessel = `brauweg.kopfstand.${konto}`;
  const gezeigt = useRef<KopfStand | null>(null);
  if (gezeigt.current === null) {
    const alt = lesen(schluessel);
    // Gesunkenes gilt sofort; Gestiegenes bleibt beim alten Stand, bis es geflogen ist.
    gezeigt.current = alt ? { trophaeen: Math.min(alt.trophaeen, werte.trophaeen), muenzen: Math.min(alt.muenzen, werte.muenzen), edelsteine: Math.min(alt.edelsteine, werte.edelsteine) } : { ...werte };
    schreiben(schluessel, gezeigt.current);
  }
  const [anzeige, setAnzeige] = useState<KopfStand>(() => ({ ...gezeigt.current! }));
  const [flug, setFlug] = useState<Flug | null>(null);
  const [nochmal, setNochmal] = useState(0);

  const festhalten = (art: ZuflugArt, wert: number): void => {
    gezeigt.current = { ...gezeigt.current!, [art]: wert };
    schreiben(schluessel, gezeigt.current);
    setAnzeige((a) => ({ ...a, [art]: wert }));
  };

  useEffect(() => {
    for (const art of ARTEN) if (werte[art] < gezeigt.current![art]) festhalten(art, werte[art]);
    // Ohne Edelsteine im Kopf (App) hat der Flug kein Ziel: nur den Stand
    // merken. Sonst stünde das „+10" mit Edelstein kurz da, bis er das merkt.
    if (!mitEdelsteinen() && werte.edelsteine > gezeigt.current!.edelsteine) festhalten('edelsteine', werte.edelsteine);
    if (!aktiv || flug) return;
    const art = ARTEN.find((a) => werte[a] > gezeigt.current![a]);
    if (!art) return;
    if (ruhig()) {
      for (const a of ARTEN) if (werte[a] > gezeigt.current![a]) festhalten(a, werte[a]);
      return;
    }
    if (blattOffen()) {
      const warte = window.setTimeout(() => setNochmal((n) => n + 1), 500);
      return () => window.clearTimeout(warte);
    }
    setFlug({ art, von: gezeigt.current![art], nach: werte[art], nr: Date.now() });
    // festhalten hängt nur am Schlüssel, der sich mit dem Konto nicht ändert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werte.trophaeen, werte.muenzen, werte.edelsteine, aktiv, flug, nochmal]);

  const ebene = flug ? (
    <Flugbahn
      key={flug.nr}
      flug={flug}
      onTreffer={(wert) => setAnzeige((a) => ({ ...a, [flug.art]: wert }))}
      onFertig={() => {
        festhalten(flug.art, flug.nach);
        setFlug(null);
      }}
    />
  ) : null;
  return { anzeige, ebene };
}

/** Wann die Symbole nach dem Aufploppen losfliegen und wie dicht hintereinander. */
const START_MS = 600;
const ABSTAND_MS = 85;
const FLUG_MS = 720;

function Flugbahn({ flug, onTreffer, onFertig }: { flug: Flug; onTreffer: (wert: number) => void; onFertig: () => void }): React.JSX.Element {
  const ebene = useRef<HTMLDivElement>(null);
  const melden = useRef({ onTreffer, onFertig });
  melden.current = { onTreffer, onFertig };

  useEffect(() => {
    const huelle = ebene.current;
    const ziel = document.querySelector<HTMLElement>(`[data-zuflug="${flug.art}"]`);
    const zielBild = ziel?.querySelector('img') ?? ziel;
    if (!huelle || !ziel || !zielBild) {
      melden.current.onFertig();
      return;
    }
    const uhren: number[] = [];
    const flieger: Animation[] = [];
    const gesamt = anzahlFlieger(flug.nach - flug.von);
    let angekommen = 0;
    // Gemessen wird in Bildschirmpixeln, gesetzt im gezoomten Body: am PC
    // also durch den Zoom teilen (pc-gross.ts).
    const z = pcZoom();
    const r = zielBild.getBoundingClientRect();
    const zx = (r.left + r.width / 2) / z;
    const zy = (r.top + r.height / 2) / z;
    const sx = window.innerWidth / 2 / z;
    const sy = (window.innerHeight * 2) / 3 / z;
    for (let i = 0; i < gesamt; i++) {
      uhren.push(
        window.setTimeout(() => {
          const bild = document.createElement('img');
          bild.src = ZUFLUG_BILD[flug.art];
          bild.alt = '';
          bild.className = 'zf-flieger';
          huelle.append(bild);
          // Erst ein kleiner Sprung zur Seite, dann im Bogen nach oben — nicht alle auf einer Linie.
          const seite = (i % 2 ? 1 : -1) * (24 + ((i * 37) % 50));
          const bogen = sx + seite + (zx - sx) * 0.15;
          const a = bild.animate(
            [
              { transform: `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(0.5)`, opacity: 0 },
              { transform: `translate(${bogen}px, ${sy - 50}px) translate(-50%, -50%) scale(1.15)`, opacity: 1, offset: 0.22 },
              { transform: `translate(${zx}px, ${zy}px) translate(-50%, -50%) scale(0.75)`, opacity: 1 },
            ],
            { duration: FLUG_MS, easing: 'cubic-bezier(0.45, 0, 0.8, 0.5)', fill: 'forwards' },
          );
          flieger.push(a);
          a.onfinish = () => {
            bild.remove();
            angekommen += 1;
            melden.current.onTreffer(zwischenstand(flug.von, flug.nach, angekommen, gesamt));
            ziel.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
            if (angekommen === gesamt) uhren.push(window.setTimeout(() => melden.current.onFertig(), 250));
          };
        }, START_MS + i * ABSTAND_MS),
      );
    }
    return () => {
      uhren.forEach((u) => window.clearTimeout(u));
      flieger.forEach((a) => a.cancel());
      huelle.querySelectorAll('.zf-flieger').forEach((b) => b.remove());
    };
  }, [flug]);

  return createPortal(
    <div className="zf-ebene" ref={ebene} aria-hidden="true">
      <div className="zf-plus" data-art={flug.art}>
        <img src={ZUFLUG_BILD[flug.art]} alt="" />+{zahl(flug.nach - flug.von)}
      </div>
    </div>,
    document.body,
  );
}

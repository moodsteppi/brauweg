/**
 * Der Kaufflug: Wer im Laden kauft, sieht die Einheit von der Karte auf ihren
 * Platz fliegen, statt dass sie dort einfach auftaucht (Robin, 03.12.2026:
 * „wie die Einheit sich dann auf deine Bank bewegt, praktisch da so
 * rübergeschoben wird und nicht einfach so spawnt").
 *
 * WOHIN, SAGT DER SERVER, NICHT DIESE DATEI. Der Flug startet erst, wenn die
 * neue Sicht da ist, und landet dort, wo die Einheit jetzt WIRKLICH steht
 * (`landeplatz`: der Unterschied zwischen alter und neuer Aufstellung). Eine
 * Vorhersage wie „erster freier Bankplatz" waere eine zweite Fassung der
 * Kaufregel im Client (CLAUDE.md) und laege beim Verschmelzen falsch. Die
 * Wartezeit auf den Server faellt nicht auf: Im selben Augenblick
 * verschwindet die Karte aus dem Laden, und der Flug beginnt genau dort.
 *
 * Die Einheit auf dem Zielplatz ist waehrend des Flugs unsichtbar
 * (`landetAuf` an der Bank) und erscheint, wenn der Flieger ankommt — sonst
 * stuende sie zweimal da. Beim Verschmelzen steht die Einheit schon vorher auf
 * ihrem Platz; dann fliegt die Kopie nur hin, versteckt wird nichts.
 *
 * Nur Anzeige: Faellt der Flug aus (kein `animate`, reduzierte Bewegung,
 * Zielplatz nicht im Bild), ist die Einheit einfach da wie vorher.
 */

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { Einheit } from '../sicht';
import { type Aufstellung, type Ort, ortSchluessel } from '../zuege';
import { rechteckImLayout } from '../../../pc-gross';
import { Figur } from './grafik';
import stil from './neu.module.css';

/** Wie lange der Flug dauert. Kurz genug, dass der naechste Kauf nicht wartet. */
export const KAUFFLUG_MS = 420;

/** Ein Kauf zaehlt nur so lange als offen — danach landet nichts mehr. */
const OFFEN_MS = 3000;

interface Rechteck {
  readonly x: number;
  readonly y: number;
  readonly breite: number;
  readonly hoehe: number;
}

export interface Flug {
  readonly nr: number;
  readonly einheitId: string;
  readonly quelle: Rechteck;
  readonly ziel: Ort;
  /** War der Zielplatz vorher leer? Dann ist die Einheit bis zur Landung versteckt. */
  readonly verstecken: boolean;
}

/**
 * Wo die gekaufte Einheit jetzt steht — der Unterschied zweier Aufstellungen.
 *
 * Zuerst ein Bankplatz, der vorher leer war und jetzt die Einheit traegt (der
 * gewoehnliche Kauf). Sonst ein Platz auf Bank oder Feld, an dem die Einheit
 * neu ist oder eine Stufe hoeher steht (der Kauf, der verschmilzt). Null, wenn
 * sich keine solche Stelle findet — dann fliegt nichts.
 */
export function landeplatz(
  vorher: Aufstellung,
  jetzt: Aufstellung,
  id: string,
): { ort: Ort; warLeer: boolean } | null {
  for (let platz = 0; platz < jetzt.bank.length; platz++) {
    if (!vorher.bank[platz] && jetzt.bank[platz]?.id === id) return { ort: { bereich: 'bank', platz }, warLeer: true };
  }
  for (const bereich of ['brett', 'bank'] as const) {
    const neu = bereich === 'bank' ? jetzt.bank : jetzt.brett;
    const alt = bereich === 'bank' ? vorher.bank : vorher.brett;
    for (let platz = 0; platz < neu.length; platz++) {
      const k = neu[platz];
      if (!k || k.id !== id) continue;
      const war = alt[platz];
      if (!war || war.id !== id || war.stufe < k.stufe) return { ort: { bereich, platz }, warLeer: !war };
    }
  }
  return null;
}

function bewegungAus(): boolean {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

/**
 * Merkt sich den Kauf und macht daraus einen Flug, sobald die neue Aufstellung
 * da ist. Abgeleitet WAEHREND des Renderns und nicht in einem Effekt: So ist
 * der Zielplatz schon im ersten Bild mit der neuen Einheit versteckt — ein
 * Effekt kaeme ein Bild zu spaet, und die Einheit blitzte kurz auf.
 */
export function useKaufflug(eigenes: Aufstellung | null): {
  flug: Flug | null;
  starte: (ladenplatz: number, einheitId: string | null) => void;
  gelandet: () => void;
} {
  const [offen, setOffen] = useState<{ id: string; quelle: Rechteck; seit: number } | null>(null);
  const [stand, setStand] = useState(eigenes);
  const [flug, setFlug] = useState<Flug | null>(null);
  const nr = useRef(0);

  if (stand !== eigenes) {
    setStand(eigenes);
    if (offen && stand && eigenes && Date.now() - offen.seit < OFFEN_MS) {
      const landung = landeplatz(stand, eigenes, offen.id);
      if (landung) {
        nr.current += 1;
        setFlug({
          nr: nr.current,
          einheitId: offen.id,
          quelle: offen.quelle,
          ziel: landung.ort,
          verstecken: landung.warLeer && landung.ort.bereich === 'bank',
        });
        setOffen(null);
      }
    }
  }

  const starte = useCallback((ladenplatz: number, einheitId: string | null): void => {
    if (!einheitId || bewegungAus()) return;
    const karte = document.querySelector(`[data-ladenplatz="${ladenplatz}"]`);
    if (!karte) return;
    // Layout-Pixel: Der Flieger steht im (am PC gezoomten) Baum.
    const r = rechteckImLayout(karte);
    if (r.width === 0 || r.height === 0) return;
    setOffen({ id: einheitId, quelle: { x: r.left, y: r.top, breite: r.width, hoehe: r.height }, seit: Date.now() });
  }, []);

  const gelandet = useCallback(() => setFlug(null), []);

  return { flug, starte, gelandet };
}

/**
 * Der Flieger selbst: dieselbe Figur wie auf der Bank, fest auf dem Zielplatz
 * aufgebaut und von der Ladenkarte aus dorthin gezogen — gross und leicht
 * angehoben am Anfang, auf Bankgroesse am Ende. Gerechnet wird mit
 * `transform`, damit nichts das Layout anfasst.
 */
export function Kaufflug({
  flug,
  einheit,
  onGelandet,
}: {
  flug: Flug;
  einheit: Einheit | undefined;
  onGelandet: () => void;
}): React.JSX.Element | null {
  const flieger = useRef<HTMLDivElement | null>(null);
  const [ziel, setZiel] = useState<Rechteck | null>(null);

  useLayoutEffect(() => {
    const platz = document.querySelector(`[data-ziel="${ortSchluessel(flug.ziel)}"]`);
    const r = platz ? rechteckImLayout(platz) : undefined;
    if (!r || r.width === 0) {
      onGelandet();
      return;
    }
    setZiel({ x: r.left, y: r.top, breite: r.width, hoehe: r.height });
  }, [flug.nr]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = flieger.current;
    if (!ziel || !el) return;
    if (typeof el.animate !== 'function') {
      onGelandet();
      return;
    }
    const q = flug.quelle;
    const dx = q.x + q.breite / 2 - (ziel.x + ziel.breite / 2);
    const dy = q.y + q.hoehe / 2 - (ziel.y + ziel.hoehe / 2);
    // Die Karte ist groesser als der Bankplatz: Der Flieger startet in
    // Kartengroesse und schrumpft im Flug, hoechstens auf das Doppelte begrenzt.
    const gross = Math.min(2, Math.max(1, q.hoehe / ziel.hoehe / 1.6));
    const animation = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${gross})`, opacity: 0.6 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 12}px) scale(${(gross + 1) / 2})`, opacity: 1, offset: 0.5 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      ],
      { duration: KAUFFLUG_MS, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)', fill: 'forwards' },
    );
    animation.onfinish = () => onGelandet();
    animation.oncancel = () => onGelandet();
    return () => animation.cancel();
  }, [ziel]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ziel || !einheit) return null;
  return (
    <div
      ref={flieger}
      className={stil.kaufflug}
      style={{ left: ziel.x, top: ziel.y, width: ziel.breite, height: ziel.hoehe }}
      aria-hidden="true"
    >
      <div className={`${stil.einheit} ${flug.ziel.bereich === 'bank' ? stil.bankEinheit : ''}`.trim()}>
        <Figur einheit={einheit} klasse={stil.feldFigur} />
      </div>
    </div>
  );
}

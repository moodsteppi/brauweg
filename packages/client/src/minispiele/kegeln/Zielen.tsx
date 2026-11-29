/**
 * Die Wurfgeste.
 *
 * - **Ziehen und loslassen** (irgendwo auf der Wurffläche): Wie eine Schleuder.
 *   Je weiter man nach unten zieht, desto schneller rollt die Kugel; zieht
 *   man nach links, rollt sie nach rechts. Die gepunktete Bahn in der Halle
 *   zeigt die ganze Zeit, wohin es geht. Loslassen wirft, zurück unter den
 *   Startpunkt (kaum gezogen) bricht ab.
 * - **Drall**: der geschwungene Regler. In der Mitte rastet er auf 0 ein.
 *   Drall ist ein eigener Regler und nicht Teil der Ziehgeste, weil drei
 *   Größen in einem Zug sich nicht mehr gezielt einstellen lassen — getestet
 *   im Kopf mit dem Daumen am Handy: Richtung und Kraft gehen, eine Kurve
 *   dazu verzieht beides.
 * - **Startpunkt**: die Kugel unten seitlich verschieben.
 *
 * Tastatur: ← → Richtung, ↑ ↓ Kraft, A/D Drall, Q/E Startpunkt, Leertaste wirft.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { GRENZE, type WurfEingabe } from '@brauweg/game-kegeln/bahn';

export interface ZielenProps {
  aktiv: boolean;
  /** Letzte Einstellung dieses Spielers (bleibt zwischen den Würfen stehen). */
  vorgabe: WurfEingabe;
  onAendern: (e: WurfEingabe) => void;
  onWerfen: (e: WurfEingabe) => void;
  /** Kompakt für das BroRemote-Handy (ohne Halle dahinter). */
  controller?: boolean;
}

const klemme = (n: number, max: number, min = -max) => Math.max(min, Math.min(max, Math.round(n))) + 0;
export const VORGABE: WurfEingabe = { x: 160, richtung: -10, kraft: 560, drall: -300 };

function brumm(ms: number): void {
  try { navigator.vibrate?.(ms); } catch { /* manche Browser werfen ohne Nutzergeste */ }
}

export function Zielen({ aktiv, vorgabe, onAendern, onWerfen, controller = false }: ZielenProps): React.JSX.Element {
  const [e, setE] = useState<WurfEingabe>(vorgabe);
  const [zug, setZug] = useState<{ x0: number; y0: number; dx: number; dy: number; r0: number } | null>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  const eRef = useRef(e); eRef.current = e;
  const melde = useRef(onAendern); melde.current = onAendern;

  useEffect(() => { setE(vorgabe); }, [vorgabe]);
  useEffect(() => { if (aktiv) melde.current(e); }, [e, aktiv]);

  const setze = useCallback((teil: Partial<WurfEingabe>) => setE((alt) => ({ ...alt, ...teil })), []);

  // --- Ziehen
  const runter = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!aktiv) return;
    (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
    setZug({ x0: ev.clientX, y0: ev.clientY, dx: 0, dy: 0, r0: eRef.current.richtung });
  };
  const bewegen = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!zug || !aktiv) return;
    const b = flaeche.current?.getBoundingClientRect();
    const breite = b?.width ?? 360, hoehe = b?.height ?? 400;
    const dx = ev.clientX - zug.x0, dy = ev.clientY - zug.y0;
    setZug({ ...zug, dx, dy });
    // Schleuder: nach unten = Kraft, seitlich = Richtung (gegenläufig, fein in der Mitte)
    const seit = -dx / (breite * 0.5);
    const richtung = klemme(zug.r0 + Math.sign(seit) * Math.pow(Math.abs(seit), 1.35) * 330, GRENZE.richtung);
    const kraft = klemme(Math.max(0, dy) / (hoehe * (controller ? 0.55 : 0.42)) * 1000, GRENZE.kraft, 0);
    setze({ richtung, kraft });
  };
  const hoch = () => {
    if (!zug) return;
    const gezogen = zug.dy > 24;
    setZug(null);
    if (gezogen && aktiv) { brumm(25); onWerfen(eRef.current); }
  };

  // --- Tastatur
  useEffect(() => {
    if (!aktiv) return;
    const taste = (ev: KeyboardEvent) => {
      if (ev.target instanceof HTMLInputElement) return;
      const a = eRef.current;
      const m: Record<string, Partial<WurfEingabe>> = {
        ArrowLeft: { richtung: klemme(a.richtung - 6, GRENZE.richtung) }, ArrowRight: { richtung: klemme(a.richtung + 6, GRENZE.richtung) },
        ArrowUp: { kraft: klemme(a.kraft + 40, GRENZE.kraft, 0) }, ArrowDown: { kraft: klemme(a.kraft - 40, GRENZE.kraft, 0) },
        a: { drall: klemme(a.drall - 50, GRENZE.drall) }, d: { drall: klemme(a.drall + 50, GRENZE.drall) },
        q: { x: klemme(a.x - 20, GRENZE.x) }, e: { x: klemme(a.x + 20, GRENZE.x) },
      };
      if (m[ev.key]) { ev.preventDefault(); setze(m[ev.key]!); }
      if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); onWerfen(a); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [aktiv, onWerfen, setze]);

  const kraftProzent = Math.round(e.kraft / 10);
  const drallText = Math.abs(e.drall) < 60 ? 'gerade' : e.drall < 0 ? `Kurve nach links ${Math.round(-e.drall / 10)} %` : `Kurve nach rechts ${Math.round(e.drall / 10)} %`;
  return (
    <div className={`kg-zielen${controller ? ' ist-controller' : ''}${aktiv ? '' : ' ist-aus'}`}>
      <div
        ref={flaeche}
        className={`kg-wurfflaeche${zug ? ' zieht' : ''}`}
        onPointerDown={runter}
        onPointerMove={bewegen}
        onPointerUp={hoch}
        onPointerCancel={() => setZug(null)}
        role="application"
        aria-label="Wurffläche: nach unten ziehen und loslassen"
      >
        {zug ? (
          <svg className="kg-zugpfeil" aria-hidden="true">
            <line x1={zug.x0 - (flaeche.current?.getBoundingClientRect().left ?? 0)} y1={zug.y0 - (flaeche.current?.getBoundingClientRect().top ?? 0)}
              x2={zug.x0 + zug.dx - (flaeche.current?.getBoundingClientRect().left ?? 0)} y2={zug.y0 + zug.dy - (flaeche.current?.getBoundingClientRect().top ?? 0)} />
            <circle cx={zug.x0 - (flaeche.current?.getBoundingClientRect().left ?? 0)} cy={zug.y0 - (flaeche.current?.getBoundingClientRect().top ?? 0)} r="10" />
          </svg>
        ) : aktiv ? <p className="kg-hinweis">Nach unten ziehen und loslassen</p> : null}
        <div className="kg-kraft" aria-label={`Kraft ${kraftProzent} %`}><i style={{ height: `${kraftProzent}%` }} /><b>{kraftProzent}</b></div>
      </div>
      <div className="kg-regler">
        <label className="kg-drall">
          <span>Drall <small>{drallText}</small></span>
          <input type="range" min={-GRENZE.drall} max={GRENZE.drall} step={10} value={e.drall} disabled={!aktiv}
            onChange={(ev) => { const v = Number(ev.target.value); setze({ drall: Math.abs(v) < 80 ? 0 : v }); }} />
          <em aria-hidden="true"><i>⤺</i><i>⤻</i></em>
        </label>
        <label className="kg-start">
          <span>Startpunkt</span>
          <input type="range" min={-GRENZE.x} max={GRENZE.x} step={10} value={e.x} disabled={!aktiv}
            onChange={(ev) => setze({ x: Number(ev.target.value) })} />
        </label>
      </div>
    </div>
  );
}

/**
 * Die Wurfgeste: die Kugel mit dem Finger nach oben wischen (Robin, 02.12.2026).
 *
 * Wo der Finger aufsetzt, liegt die Kugel (sie rutscht beim Aufsetzen mit);
 * wie schnell er nach oben fliegt, ist die Kraft; wie schräg, die Richtung;
 * ein Bogen im Wisch gibt Drall. Die Rechnung steht in `wisch.ts`.
 *
 * Es gibt bewusst keine Linie, keine Regler und keine Tastatur mehr: Damit
 * ließ sich dieselbe perfekte Einstellung immer wieder werfen, und Strikes
 * waren reproduzierbar. Jetzt entscheidet die Hand.
 */
import { useEffect, useRef, useState } from 'react';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { startAus, wischAuswerten, type Punkt } from './wisch';
import { pcZoom } from '../../pc-gross';

export interface ZielenProps {
  aktiv: boolean;
  /** Letzter Wurf dieses Spielers: Dort liegt die Kugel, bis der Finger aufsetzt. */
  vorgabe: WurfEingabe;
  /** Während der Finger liegt: wo die Kugel liegt (nur `x` ändert sich). */
  onAendern: (e: WurfEingabe) => void;
  onWerfen: (e: WurfEingabe) => void;
  /** Kompakt für das BroRemote-Handy (ohne Halle dahinter). */
  controller?: boolean;
}

export const VORGABE: WurfEingabe = { x: 0, richtung: 0, kraft: 560, drall: 0 };

/** Merker, ob die Wurfanleitung schon einmal gezeigt wurde (pro Gerät; v2 = Wischen). */
const COACH_MERKER = 'brauweg.kegeln.coach.v2';
function coachGesehen(): boolean {
  try { return localStorage.getItem(COACH_MERKER) === '1'; } catch { return true; }
}
function coachMerken(): void {
  try { localStorage.setItem(COACH_MERKER, '1'); } catch { /* privates Fenster: dann eben jedes Mal */ }
}

function brumm(ms: number): void {
  try { navigator.vibrate?.(ms); } catch { /* manche Browser werfen ohne Nutzergeste */ }
}

const HINWEIS: Record<'kurz' | 'langsam' | 'runter', string> = {
  kurz: 'Länger wischen: von unten bis über die Mitte',
  langsam: 'Schwungvoller wischen, dann rollt sie',
  runter: 'Nach oben wischen, Richtung Kegel',
};

export function Zielen({ aktiv, vorgabe, onAendern, onWerfen, controller = false }: ZielenProps): React.JSX.Element {
  const flaeche = useRef<HTMLDivElement>(null);
  // Anleitung beim allerersten Wurf: eine Hand zeigt den Wisch, bis zum ersten echten Wurf.
  const [coach, setCoach] = useState(() => !coachGesehen());
  const [spur, setSpur] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const finger = useRef<{ id: number; punkte: Punkt[]; links: number; oben: number; breite: number; hoehe: number } | null>(null);
  const vorgabeRef = useRef(vorgabe); vorgabeRef.current = vorgabe;
  const melde = useRef(onAendern); melde.current = onAendern;

  useEffect(() => { if (!hinweis) return; const t = setTimeout(() => setHinweis(null), 2200); return () => clearTimeout(t); }, [hinweis]);
  useEffect(() => { if (!aktiv) { finger.current = null; setSpur(null); } }, [aktiv]);

  const masse = () => {
    const b = flaeche.current?.getBoundingClientRect();
    return { links: b?.left ?? 0, oben: b?.top ?? 0, breite: b?.width ?? 360, hoehe: b?.height ?? 400 };
  };
  // Punkte in Bildschirmpixeln, die Spur-SVG zeichnet in Layout-Pixeln (PC-Zoom, pc-gross.ts).
  const spurAus = (p: readonly Punkt[]) => { const z = pcZoom(); return p.slice(-24).map((q) => `${(q.x / z).toFixed(1)},${(q.y / z).toFixed(1)}`).join(' '); };

  const runter = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!aktiv || finger.current) return;
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    // Maße beim Aufsetzen festhalten: Ändert sich das Layout während des Wischs, rechnet der Wurf trotzdem im selben Rahmen.
    const m = masse();
    const p = { x: ev.clientX - m.links, y: ev.clientY - m.oben, t: ev.timeStamp };
    finger.current = { id: ev.pointerId, punkte: [p], links: m.links, oben: m.oben, breite: m.breite, hoehe: m.hoehe };
    setHinweis(null);
    // Die Kugel rutscht dorthin, wo der Finger aufsetzt.
    melde.current({ ...vorgabeRef.current, x: startAus(p.x, m.breite) });
  };
  const bewegen = (ev: React.PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || ev.pointerId !== f.id || !aktiv) return;
    // Zwischenpunkte, die der Browser zusammengefasst hat, mitnehmen: Das Tempo am Ende wird genauer.
    const alle = typeof ev.nativeEvent.getCoalescedEvents === 'function' ? ev.nativeEvent.getCoalescedEvents() : [];
    for (const e of alle.length ? alle : [ev.nativeEvent]) f.punkte.push({ x: e.clientX - f.links, y: e.clientY - f.oben, t: e.timeStamp });
    // Begrenzen, aber den Aufsetzpunkt behalten: Er ist Startpunkt und Anfang der Richtung (codex-Befund).
    if (f.punkte.length > 1500) f.punkte.splice(1, f.punkte.length - 1500);
    setSpur(spurAus(f.punkte));
  };
  const hoch = (ev: React.PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || ev.pointerId !== f.id) return;
    f.punkte.push({ x: ev.clientX - f.links, y: ev.clientY - f.oben, t: ev.timeStamp });
    finger.current = null;
    setSpur(null);
    if (!aktiv) return;
    const r = wischAuswerten(f.punkte, f.breite, f.hoehe);
    if (!r.ok) { setHinweis(HINWEIS[r.grund]); return; }
    brumm(25);
    if (coach) { coachMerken(); setCoach(false); }
    onWerfen(r.eingabe);
  };
  const abbrechen = (ev?: React.PointerEvent<HTMLDivElement>) => {
    // Nur der Finger, der wischt, bricht ab; ein zweiter Finger stört nicht.
    if (ev && finger.current && ev.pointerId !== finger.current.id) return;
    finger.current = null; setSpur(null);
  };

  return (
    <div className={`kg-zielen${controller ? ' ist-controller' : ''}${aktiv ? '' : ' ist-aus'}`}>
      <div
        ref={flaeche}
        className={`kg-wurfflaeche${spur ? ' zieht' : ''}`}
        onPointerDown={runter}
        onPointerMove={bewegen}
        onPointerUp={hoch}
        onPointerCancel={abbrechen}
        onLostPointerCapture={abbrechen}
        role="application"
        aria-label="Wurffläche: die Kugel nach oben wischen"
        aria-describedby={aktiv && coach ? 'kg-coach' : undefined}
      >
        {spur && <svg className="kg-wischspur" aria-hidden="true"><polyline points={spur} /></svg>}
        {!spur && aktiv && coach ? (
          <div className="kg-coach" id="kg-coach" role="note">
            <div className="kg-coach-hand" aria-hidden="true"><span>👆</span></div>
            <ol>
              <li><b>Wischen</b> nach oben, Richtung Kegel: schneller = fester</li>
              <li><b>Schräg</b> wischen zielt, wo du aufsetzt, liegt die Kugel</li>
              <li><b>Im Bogen</b> wischen gibt Drall: Die Kugel dreht ein</li>
            </ol>
          </div>
        ) : !spur && aktiv ? <p className="kg-hinweis">{hinweis ?? 'Kugel nach oben wischen'}</p> : null}
      </div>
    </div>
  );
}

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

/** Merker, ob die Wurfanleitung schon einmal gezeigt wurde (pro Gerät). */
const COACH_MERKER = 'brauweg.kegeln.coach.v1';
function coachGesehen(): boolean {
  try { return localStorage.getItem(COACH_MERKER) === '1'; } catch { return true; }
}
function coachMerken(): void {
  try { localStorage.setItem(COACH_MERKER, '1'); } catch { /* privates Fenster: dann eben jedes Mal */ }
}

function brumm(ms: number): void {
  try { navigator.vibrate?.(ms); } catch { /* manche Browser werfen ohne Nutzergeste */ }
}

export function Zielen({ aktiv, vorgabe, onAendern, onWerfen, controller = false }: ZielenProps): React.JSX.Element {
  const [e, setE] = useState<WurfEingabe>(vorgabe);
  const [zug, setZug] = useState<{ x0: number; y0: number; dx: number; dy: number; r0: number } | null>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  // Anleitung beim allerersten Wurf: eine Hand zeigt die Schleuder, bis zum ersten echten Wurf.
  const [coach, setCoach] = useState(() => !coachGesehen());
  const eRef = useRef(e); eRef.current = e;
  const melde = useRef(onAendern); melde.current = onAendern;

  useEffect(() => { setE(vorgabe); }, [vorgabe]);
  useEffect(() => { if (aktiv) melde.current(e); }, [e, aktiv]);

  const setze = useCallback((teil: Partial<WurfEingabe>) => setE((alt) => ({ ...alt, ...teil })), []);

  // --- Ziehen: genau ein Finger (pointerId), der Wurf entsteht aus der Loslass-Position
  // selbst, nicht aus dem letzten gezeichneten Stand (codex-Befund: schnelle Züge warfen veraltet).
  const finger = useRef<{ id: number; x0: number; y0: number; r0: number } | null>(null);
  const ausZug = (x: number, y: number): Partial<WurfEingabe> | null => {
    const f = finger.current;
    if (!f) return null;
    const b = flaeche.current?.getBoundingClientRect();
    const breite = b?.width ?? 360, hoehe = b?.height ?? 400;
    const dx = x - f.x0, dy = y - f.y0;
    // Schleuder: nach unten = Kraft, seitlich = Richtung (gegenläufig, fein in der Mitte)
    const seit = -dx / (breite * 0.5);
    return {
      richtung: klemme(f.r0 + Math.sign(seit) * Math.pow(Math.abs(seit), 1.35) * 330, GRENZE.richtung),
      kraft: klemme(Math.max(0, dy) / (hoehe * (controller ? 0.55 : 0.42)) * 1000, GRENZE.kraft, 0),
    };
  };
  const runter = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!aktiv || finger.current) return;
    (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
    finger.current = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, r0: eRef.current.richtung };
    setZug({ x0: ev.clientX, y0: ev.clientY, dx: 0, dy: 0, r0: eRef.current.richtung });
  };
  const bewegen = (ev: React.PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || ev.pointerId !== f.id || !aktiv) return;
    setZug({ x0: f.x0, y0: f.y0, dx: ev.clientX - f.x0, dy: ev.clientY - f.y0, r0: f.r0 });
    const t = ausZug(ev.clientX, ev.clientY);
    if (t) setze(t);
  };
  const hoch = (ev: React.PointerEvent<HTMLDivElement>) => {
    const f = finger.current;
    if (!f || ev.pointerId !== f.id) return;
    const t = ausZug(ev.clientX, ev.clientY);
    const gezogen = ev.clientY - f.y0 > 24;
    finger.current = null;
    setZug(null);
    if (gezogen && aktiv && t) {
      const wurf = { ...eRef.current, ...t };
      setE(wurf);
      brumm(25);
      if (coach) { coachMerken(); setCoach(false); }
      onWerfen(wurf);
    }
  };
  const abbrechen = (ev?: React.PointerEvent<HTMLDivElement>) => {
    // Nur der Finger, der zieht, bricht ab; ein zweiter Finger stört nicht.
    if (ev && finger.current && ev.pointerId !== finger.current.id) return;
    finger.current = null; setZug(null);
  };
  useEffect(() => { if (!aktiv) { finger.current = null; setZug(null); } }, [aktiv]);

  // --- Tastatur
  useEffect(() => {
    if (!aktiv) return;
    const taste = (ev: KeyboardEvent) => {
      // Nicht auf Knöpfen, Reglern oder Eingabefeldern: Enter dort gehört dem Element.
      if (ev.target instanceof HTMLElement && ev.target.closest('button, input, select, textarea, a')) return;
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
  const drallWert = Math.abs(e.drall) < 60 ? 'gerade' : e.drall < 0 ? `◀ ${Math.round(-e.drall / 10)} %` : `${Math.round(e.drall / 10)} % ▶`;
  const startWert = Math.abs(e.x) < 15 ? 'Mitte' : `${Math.round(Math.abs(e.x) / 10)} cm ${e.x < 0 ? 'links' : 'rechts'}`;
  return (
    <div className={`kg-zielen${controller ? ' ist-controller' : ''}${aktiv ? '' : ' ist-aus'}`}>
      <div
        ref={flaeche}
        className={`kg-wurfflaeche${zug ? ' zieht' : ''}`}
        onPointerDown={runter}
        onPointerMove={bewegen}
        onPointerUp={hoch}
        onPointerCancel={abbrechen}
        onLostPointerCapture={abbrechen}
        role="application"
        aria-label="Wurffläche: nach unten ziehen und loslassen"
        aria-describedby={aktiv && coach ? 'kg-coach' : undefined}
      >
        {zug ? (
          <svg className="kg-zugpfeil" aria-hidden="true">
            <line x1={zug.x0 - (flaeche.current?.getBoundingClientRect().left ?? 0)} y1={zug.y0 - (flaeche.current?.getBoundingClientRect().top ?? 0)}
              x2={zug.x0 + zug.dx - (flaeche.current?.getBoundingClientRect().left ?? 0)} y2={zug.y0 + zug.dy - (flaeche.current?.getBoundingClientRect().top ?? 0)} />
            <circle cx={zug.x0 - (flaeche.current?.getBoundingClientRect().left ?? 0)} cy={zug.y0 - (flaeche.current?.getBoundingClientRect().top ?? 0)} r="10" />
          </svg>
        ) : aktiv && coach ? (
          <div className="kg-coach" id="kg-coach" role="note">
            <div className="kg-coach-hand" aria-hidden="true"><span>👆</span></div>
            <ol>
              <li><b>Ziehen</b> nach unten wie eine Schleuder: weiter = schneller</li>
              <li><b>Seitlich</b> zielt: nach links ziehen rollt nach rechts</li>
              <li><b>Loslassen</b> wirft. Drall und Start stellst du unten ein</li>
            </ol>
          </div>
        ) : aktiv ? <p className="kg-hinweis">Nach unten ziehen und loslassen</p> : null}
        <div className="kg-kraft" aria-label={`Kraft ${kraftProzent} %`}><i style={{ height: `${kraftProzent}%` }} /><b>{kraftProzent}</b></div>
      </div>
      {/* Eigene Schieber statt der Browser-Regler (Robin: „die 2 Einstellknöpfe unten sind noch unschön“). */}
      <div className="kg-regler">
        <label className="kg-karte-regler kg-drall">
          <span className="kg-regler-kopf">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-7 5-12 13-12" /><path d="m15 4 3 3-3 3" /></svg>
            <b>Drall</b><em>{drallWert}</em>
          </span>
          <input className="kg-schieber kg-schieber-drall" type="range" min={-GRENZE.drall} max={GRENZE.drall} step={10} value={e.drall} disabled={!aktiv}
            aria-label={`Drall: ${drallText}`}
            onChange={(ev) => { const v = Number(ev.target.value); setze({ drall: Math.abs(v) < 80 ? 0 : v }); }} />
          <span className="kg-regler-fuss" aria-hidden="true"><i>links</i><i>gerade</i><i>rechts</i></span>
        </label>
        <label className="kg-karte-regler kg-start">
          <span className="kg-regler-kopf">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="10" cy="10" r="1" /><circle cx="13" cy="9.5" r="1" /><circle cx="12" cy="12.5" r="1" /></svg>
            <b>Start</b><em>{startWert}</em>
          </span>
          <input className="kg-schieber kg-schieber-start" type="range" min={-GRENZE.x} max={GRENZE.x} step={10} value={e.x} disabled={!aktiv}
            aria-label={`Startpunkt: ${startWert}`}
            onChange={(ev) => setze({ x: Number(ev.target.value) })} />
          <span className="kg-regler-fuss" aria-hidden="true"><i>links</i><i>Mitte</i><i>rechts</i></span>
        </label>
      </div>
    </div>
  );
}

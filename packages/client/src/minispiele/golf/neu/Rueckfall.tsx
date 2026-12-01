/**
 * Der Rückfall der 3D-Bühne: eine schlichte Draufsicht, wenn es kein WebGL
 * gibt oder der Grafikkontext verloren geht („Context Lost" — am Handy
 * passiert das, wenn der Grafikspeicher knapp wird oder die App lange im
 * Hintergrund lag).
 *
 * Gezeichnet wird mit dem Zeichner des alten Golfs (`zeichnen.ts`): Der kann
 * jede Zonenart, die Bälle und den Zielpfeil, und er ist seit Monaten
 * erprobt. Darüber legt diese Datei nur, was er nicht kennt — die Höhenteile
 * der neuen Bahnen als Schattierung und Linien, und die Kisten.
 *
 * **Dasselbe Zielen.** Die Eingabe gehört dem Aufrufer (`Zielwissen`:
 * Winkel, Kraft, Übersicht); hier wird sie nur anders gezeigt — als Pfeil am
 * Ball statt als Kamera hinter ihm. Geschlagen wird über denselben Weg.
 *
 * **Dieselbe Partie.** Die Draufsicht treibt die Quelle genauso an wie die
 * 3D-Bühne (`quelle.vor`) und liest dieselben Ballorte. Sie rechnet nichts.
 */

import { Component, type ReactNode, useEffect, useRef } from 'react';

import { vorschau } from '../eingabe';
import { Kamera } from '../kamera';
import type { Karte } from '../karte';
import { MAX_ZUG, type Partiezustand } from '../physik';
import { type Bildauftrag, type Zielbild, Zeichner } from '../zeichnen';
import type { Zielwissen } from './Buehne';
import { winkelZum } from './kamera3d';
import type { Buehnenquelle } from './quelle';
import { type Zielkreis, kisteDa, kistenort, kistenzahl, zielkreis } from './zustandslese';

let webglDa: boolean | null = null;

/**
 * Kann dieses Gerät WebGL? Einmal je Seite geprüft, BEVOR die Bühne ihre
 * Leinwand baut — ein gescheiterter Aufbau hinterlässt sonst eine leere
 * Fläche und einen Fehler in der Konsole statt einer spielbaren Bahn.
 */
export function hatWebgl(): boolean {
  if (webglDa !== null) return webglDa;
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') ?? probe.getContext('webgl')) as WebGLRenderingContext | null;
    webglDa = gl !== null;
    // Den Probekontext gleich zurückgeben: Browser halten nur eine Handvoll, und die Bühne braucht sofort einen.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglDa = false;
  }
  return webglDa;
}

/** Nur für Tests: die gemerkte Antwort vergessen. */
export function vergissWebgl(): void {
  webglDa = null;
}

/**
 * Wickelt den Bau des Renderers so ein, dass ein Scheitern gemeldet wird.
 *
 * Der Vortest (`hatWebgl`) läuft auf einer eigenen Leinwand: Er kann
 * gelingen, und der Kontext der eigentlichen Leinwand scheitert trotzdem —
 * etwa, weil der Browser schon an seiner Höchstzahl an Kontexten ist. Die
 * Leinwand von `@react-three/fiber` baut ihren Renderer in einem
 * ungefangenen `async`-Aufruf; ein Fehler dort erreicht keine Fehlergrenze
 * und hinterließe eine leere Fläche. Deshalb meldet der Bauer selbst, bevor
 * er den Fehler weiterwirft.
 */
export function fehlerfest<A, R>(bauen: (a: A) => R, onFehler: (fehler: unknown) => void): (a: A) => R {
  return (a) => {
    try {
      return bauen(a);
    } catch (fehler) {
      onFehler(fehler);
      throw fehler;
    }
  };
}

/**
 * Fehlergrenze um die 3D-Leinwand. `@react-three/fiber` wirft einen Fehler
 * aus der Szene an der Leinwand nach außen weiter; ohne Grenze risse er die
 * ganze Partie mit. So steht stattdessen die Draufsicht, und gespielt wird
 * weiter.
 */
export class Leinwandwache extends Component<{ onFehler: (fehler: unknown) => void; children: ReactNode }, { kaputt: boolean }> {
  override state = { kaputt: false };

  static getDerivedStateFromError(): { kaputt: boolean } {
    return { kaputt: true };
  }

  override componentDidCatch(fehler: unknown): void {
    this.props.onFehler(fehler);
  }

  override render(): ReactNode {
    // Bis der Aufrufer auf die Draufsicht umschaltet, lieber nichts als eine halbe Szene.
    return this.state.kaputt ? null : this.props.children;
  }
}

const VORSCHAU_PUNKTE = 14;

/** Die Höhenteile und Kisten über dem fertigen Bild — im Bildschirmraum, mit der Abbildung des Zeichners. */
function zeichneHoehe(ctx: CanvasRenderingContext2D, zeichner: Zeichner, karte: Karte, zustand: Partiezustand): void {
  const px = (x: number): number => zeichner.zuBildX(x);
  const py = (y: number): number => zeichner.zuBildY(y);
  const einheit = Math.abs(px(1) - px(0));
  for (const t of karte.hoehen ?? []) {
    if (t.art === 'huegel') {
      // Hügel hell, Mulde dunkel, zur Mitte hin am stärksten.
      const v = ctx.createRadialGradient(px(t.x), py(t.y), 0, px(t.x), py(t.y), t.r * einheit);
      const ton = t.hoch >= 0 ? '255,255,255' : '0,0,0';
      v.addColorStop(0, `rgba(${ton},${Math.min(0.4, 0.14 + Math.abs(t.hoch) * 0.16)})`);
      v.addColorStop(1, `rgba(${ton},0)`);
      ctx.fillStyle = v;
      ctx.beginPath();
      ctx.arc(px(t.x), py(t.y), t.r * einheit, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${ton},0.3)`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    const x = px(t.x);
    const y = py(t.y);
    const w = t.w * einheit;
    const h = t.h * einheit;
    if (t.art === 'plateau') {
      ctx.fillStyle = t.hoch >= 0 ? `rgba(255,255,255,${Math.min(0.3, 0.08 + t.hoch * 0.07)})` : `rgba(0,0,0,${Math.min(0.3, 0.08 - t.hoch * 0.07)})`;
      ctx.fillRect(x, y, w, h);
    } else {
      // Rampe: Verlauf von unten nach oben und Pfeile bergauf.
      const nachX = t.nach === 'o' ? 1 : t.nach === 'w' ? -1 : 0;
      const nachY = t.nach === 's' ? 1 : t.nach === 'n' ? -1 : 0;
      const mx = x + w / 2;
      const my = y + h / 2;
      const v = ctx.createLinearGradient(mx - (nachX * w) / 2, my - (nachY * h) / 2, mx + (nachX * w) / 2, my + (nachY * h) / 2);
      const hell = (wert: number): string => (wert >= 0 ? `rgba(255,255,255,${Math.min(0.3, 0.04 + wert * 0.07)})` : `rgba(0,0,0,${Math.min(0.3, 0.04 - wert * 0.07)})`);
      v.addColorStop(0, hell(t.von));
      v.addColorStop(1, hell(t.bis));
      ctx.fillStyle = v;
      ctx.fillRect(x, y, w, h);
      // Die Pfeile zeigen bergauf.
      const auf = t.bis >= t.von ? 1 : -1;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      const lang = Math.abs(nachX) * w + Math.abs(nachY) * h;
      for (let i = 1; i <= 3; i += 1) {
        const d = (i / 4 - 0.5) * lang;
        const cx = mx + nachX * d;
        const cy = my + nachY * d;
        const a = einheit * 0.32;
        ctx.beginPath();
        ctx.moveTo(cx - nachX * auf * a * 0.5 - nachY * a, cy - nachY * auf * a * 0.5 - nachX * a);
        ctx.lineTo(cx + nachX * auf * a * 0.5, cy + nachY * auf * a * 0.5);
        ctx.lineTo(cx - nachX * auf * a * 0.5 + nachY * a, cy - nachY * auf * a * 0.5 + nachX * a);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(20,28,23,0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  }

  // Die festen Kisten der neuen Bahnen (die gewürfelten Felder des alten Fun-Modus malt der Zeichner selbst).
  if (karte.kisten !== undefined && karte.kisten.length > 0) {
    const ort: [number, number] = [0, 0];
    const anzahl = kistenzahl(zustand, karte);
    for (let i = 0; i < anzahl; i += 1) {
      if (!kisteDa(zustand, karte, i)) continue;
      kistenort(zustand, karte, i, ort);
      const g = einheit * 0.62;
      ctx.fillStyle = '#9a6a35';
      ctx.strokeStyle = '#e2b25a';
      ctx.lineWidth = Math.max(1.5, einheit * 0.08);
      ctx.beginPath();
      ctx.rect(px(ort[0]) - g / 2, py(ort[1]) - g / 2, g, g);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.font = `900 ${Math.round(g * 0.8)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', px(ort[0]), py(ort[1]) + g * 0.05);
    }
  }
}

export function Rueckfall({
  quelle,
  karte,
  sitz,
  farben,
  ziel,
}: {
  quelle: Buehnenquelle;
  karte: Karte;
  sitz: number;
  farben: readonly string[];
  ziel: React.MutableRefObject<Zielwissen>;
}): React.JSX.Element {
  const leinwand = useRef<HTMLCanvasElement>(null);
  // Die Farben als Schlüssel und nicht als Feld: Der Aufrufer reicht oft bei jedem Bild ein neues Feld mit denselben Farben.
  const farbschluessel = farben.join('|');

  useEffect(() => {
    const el = leinwand.current;
    if (!el) return undefined;
    const zeichner = new Zeichner(el);
    zeichner.setzeFarben(farbschluessel.split('|'));
    if (!zeichner.bereit) return undefined;
    const kamera = new Kamera();
    const pfad: number[] = [];
    const ort: [number, number] = [0, 0];
    const zielbild: Zielbild = { x: 0, y: 0, rx: 1, ry: 0, kraft: 0, bahn: pfad };
    const kreis: Zielkreis = { x: 0, y: 0, r: 1, art: 'bombe' };
    const ohneBahn: number[] = [];
    /* Der „Vortakt" für den Zeichner. Er überblendet selbst zwischen zwei
       Takten; die weichen Ballorte hat aber schon die Quelle. Also bekommt er
       sie als Vortakt und einen Anteil von fast null — dann malt er genau
       dorthin, wo auch die 3D-Bühne den Ball zeigt. */
    let scheinFuer: Partiezustand | null = null;
    let schein: Partiezustand | null = null;
    let lagVorher = true;
    let zuletzt = performance.now();
    let bild = 0;

    const male = (jetzt: number): void => {
      const dt = Math.min(100, Math.max(0, jetzt - zuletzt));
      zuletzt = jetzt;
      quelle.vor(dt);
      const z = quelle.zustand();
      zeichner.nimmEffekte(quelle.effekte);
      const wissen = ziel.current;

      if (scheinFuer !== z || schein === null || schein.baelle.length !== z.baelle.length) {
        scheinFuer = z;
        schein = { ...z, baelle: z.baelle.map((b) => ({ ...b })) };
      }
      schein.aktuell = z.aktuell;
      for (let s = 0; s < z.baelle.length; s += 1) {
        quelle.ort(s, ort);
        schein.baelle[s].x = ort[0];
        schein.baelle[s].y = ort[1];
      }

      const eigen = z.baelle[sitz];
      quelle.ort(sitz, ort);
      const darf = quelle.darfSchlagen(sitz);
      // Kommt der Ball zur Ruhe, zeigt der Pfeil zuerst zum Loch — wie die Kamera der 3D-Bühne.
      if (eigen && darf && !lagVorher && !wissen.zieht) wissen.winkel = winkelZum(eigen.x, eigen.y, karte.loch[0], karte.loch[1]);
      lagVorher = darf;

      /* Zielt der Finger eine Fähigkeit, gibt es keinen Schlag und also keine
         Bahn: Der Pfeil zeigt die Richtung, der Kreis des alten Zeichners
         (`stoer`, wie beim Störschlag im alten Golf), wo sie wirkt. */
      const faehig = wissen.zieht && zielkreis(z, karte, sitz, wissen.zieltFaehigkeit, wissen.winkel, wissen.kraft, kreis);
      const zeigen = faehig || (darf && wissen.zieht && wissen.kraft > 0 && !wissen.zieltFaehigkeit);
      if (zeigen) {
        if (faehig) {
          zielbild.bahn = ohneBahn;
          zielbild.stoer = kreis;
        } else {
          vorschau(z, sitz, Math.cos(wissen.winkel), Math.sin(wissen.winkel), wissen.kraft, quelle.karten, pfad, VORSCHAU_PUNKTE);
          zielbild.bahn = pfad;
          zielbild.stoer = undefined;
        }
        zielbild.x = ort[0];
        zielbild.y = ort[1];
        zielbild.rx = Math.cos(wissen.winkel);
        zielbild.ry = Math.sin(wissen.winkel);
        zielbild.kraft = wissen.kraft;
      }

      zeichner.messe();
      const blick = kamera.schritt(karte, ort[0], ort[1], zeigen ? wissen.kraft * MAX_ZUG : 0, wissen.uebersicht, zeichner.seitenverhaeltnis, dt);
      const auftrag: Bildauftrag = {
        karte,
        zustand: z,
        vorher: schein,
        anteil: 1e-6,
        blick,
        eigenerSitz: sitz,
        ziel: zeigen ? zielbild : null,
        uhrMs: jetzt,
        uebersicht: wissen.uebersicht,
      };
      zeichner.zeichne(auftrag);
      const ctx = el.getContext('2d');
      if (ctx) zeichneHoehe(ctx, zeichner, karte, z);
      bild = window.requestAnimationFrame(male);
    };
    bild = window.requestAnimationFrame(male);
    return () => window.cancelAnimationFrame(bild);
  }, [quelle, karte, sitz, farbschluessel, ziel]);

  return <canvas ref={leinwand} style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none' }} />;
}

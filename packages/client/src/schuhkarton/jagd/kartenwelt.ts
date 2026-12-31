/**
 * Die echte Welt von oben, für die Karte auf dem Startbildschirm (oberflaeche/Kartenschau.tsx): dasselbe Haus, dieselben Dinge und derselbe Garten wie im Spiel, aber
 * ohne eine Runde. Hier steht nur, wie man darauf schaut. Was es zu sehen gibt, sagen allein die Modelle: Was dort dazukommt, steht auch hier.
 *
 * Nur per `import()` laden: Daran hängt three.js. Einen Takt gibt es nicht; gezeichnet wird ein Bild, wenn sich etwas ändert, und sonst nie.
 */
import { Color, DirectionalLight, HemisphereLight, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer, type Material, type Mesh } from 'three';

import { DINGE, MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';

import type { Guete } from '../modelle/schnittstellen';
import { JAGDMODELLE } from './modelle/auswahl';
import type { Flaeche } from './oberflaeche/kartenzoom';

export interface Kartenwelt {
  /** Zeigt im nächsten Bild genau dieses Stück Boden, so groß wie der Kasten. */
  zeige(ausschnitt: Flaeche): void;
  entsorgen(): void;
}
export interface Weltvorgabe {
  halter: HTMLElement;
  guete: Guete;
  /** Alles, was man je zu sehen bekommt; danach richtet sich die Sonne. */
  plan: Flaeche;
  /** Wie viel schon steht, 0 bis 1. Die 1 kommt mit dem ersten Bild: Erst dann gibt es etwas zu sehen. */
  melde: (anteil: number) => void;
  /** Abgebrochen wird zwischen zwei Stücken. Dann ist alles schon wieder aufgeräumt, und es kommt `null`. */
  signal: AbortSignal;
}

/**
 * Meter über dem Boden, mit entsprechend engem Blickwinkel: So steht fast alles senkrecht. Ganz ohne Fluchtpunkt geht es nicht, die gemalten Kanten rechnen damit
 * (linienstoff in stil-haus.ts), und noch höher schienen sie durch das hindurch, was sie verdeckt.
 */
const HOCH = 160;
/** So hoch und so tief ragt etwas, das noch ins Bild gehört. */
const SCHICHT = { oben: 45, unten: 25 } as const;
/** Passt der Ausschnitt in diesen Umkreis (Meter), kommen Feinheiten und kleine Schatten dazu, die über das ganze Haus nur flimmerten. */
const FEINHEITEN = 44;
/** Der Rasen jenseits von allem. */
const RASEN = '#a8cf7c';

const pause = (): Promise<void> => new Promise((weiter) => { setTimeout(weiter, 30); });

/** Baut Stück für Stück, damit der Browser dazwischen zum Zeichnen kommt. Wirft, wenn das Gerät kein WebGL kann. */
export async function baueKartenwelt({ halter, guete, plan, melde, signal }: Weltvorgabe): Promise<Kartenwelt | null> {
  const fein = guete === 'hoch', weg: (() => void)[] = [];
  const entsorgen = (): void => { while (weg.length > 0) weg.pop()!(); };
  try {
    const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    weg.push(() => { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, fein ? 2 : 1.5));
    renderer.shadowMap.enabled = fein;
    renderer.shadowMap.type = PCFShadowMap;

    // Himmel und Sonne wie im Spiel (szene.ts), nur scheint sie auf alles zugleich.
    const szene = new Scene(), sonne = new DirectionalLight('#fff3da', 2), mitte = { x: plan.x + plan.b / 2, z: plan.z + plan.t / 2 };
    szene.background = new Color(RASEN);
    sonne.position.set(mitte.x - 10, 52, mitte.z + 15);
    sonne.target.position.set(mitte.x, 0, mitte.z);
    sonne.castShadow = fein;
    sonne.shadow.mapSize.setScalar(2048);
    Object.assign(sonne.shadow, { bias: -0.0006, normalBias: 0.03 });
    Object.assign(sonne.shadow.camera, { left: -plan.b / 2, right: plan.b / 2, top: plan.t / 2, bottom: -plan.t / 2, near: 1, far: 110 });
    szene.add(sonne, sonne.target, new HemisphereLight('#ffffff', '#c9b48c', 1.6));
    weg.push(() => sonne.dispose());

    const modelle = [
      () => {
        const haus = JAGDMODELLE.haus({ guete });
        // Der Blick des Alien: Die Wände sind abgeschnitten, und nichts Hohes steht vor dem, was darunter liegt. Sein Licht fehlt hier, also ist es überall hell.
        haus.ansicht('alien');
        haus.aktualisieren(0);
        return haus;
      },
      () => {
        const dinge = JAGDMODELLE.dinge({ guete });
        dinge.stelle({ dinge: DINGE.map(({ nr, x, z }) => ({ nr, x, z, lage: 'steht', von: { x, z }, seit: 0 })), werkzeuge: [], zeit: 0, hand: () => null, gemeint: [] });
        dinge.aktualisieren(0);
        return dinge;
      },
    ];
    for (const [i, baue] of modelle.entries()) {
      melde((i + 1) / (modelle.length + 2));
      await pause();
      if (signal.aborted) { entsorgen(); return null; }
      const m = baue();
      weg.push(() => m.entsorgen());
      // Was auf den Boden gemalt ist, zuerst, wie im Spiel.
      m.gruppe.traverse((o) => { const s = (o as Mesh).material as Material | undefined; if (s?.transparent && !s.depthWrite) o.renderOrder = -2; });
      szene.add(m.gruppe);
    }

    const kamera = new PerspectiveCamera(10, 1, HOCH - SCHICHT.oben, HOCH + SCHICHT.unten);
    kamera.matrixAutoUpdate = false;
    let da: Flaeche | null = null, bild = 0, breit = 0, hoch = 0, erstes = true;
    const zeichne = (): void => {
      bild = 0;
      const b = halter.clientWidth, h = halter.clientHeight;
      if (!da || b === 0 || h === 0) return;
      if (b !== breit || h !== hoch) { breit = b; hoch = h; renderer.setSize(b, h); }
      const x = da.x + da.b / 2, z = da.z + da.t / 2;
      kamera.position.set(x, HOCH, z);
      // Genau nach unten, Norden oben.
      kamera.rotation.set(-Math.PI / 2, 0, 0);
      kamera.updateMatrix();
      // Wie nah etwas ist, messen die Modelle an `position` (raumblick.ts). Der Blick selbst steht schon in der Matrix.
      if (Math.hypot(da.b, da.t) / 2 < FEINHEITEN) kamera.position.y = MAUER.hoehe + 2;
      kamera.fov = (Math.atan(da.t / 2 / HOCH) * 360) / Math.PI;
      kamera.aspect = da.b / da.t;
      kamera.updateProjectionMatrix();
      renderer.render(szene, kamera);
      if (erstes) { erstes = false; melde(1); }
    };
    const frage = (): void => { bild ||= requestAnimationFrame(zeichne); };
    // Holt das Handy sich die Grafikkarte zurück, baut three alles neu auf, gezeichnet wäre es damit noch nicht.
    renderer.domElement.addEventListener('webglcontextrestored', frage);
    weg.push(() => { cancelAnimationFrame(bild); renderer.domElement.removeEventListener('webglcontextrestored', frage); });
    halter.append(renderer.domElement);
    return { zeige(ausschnitt) { da = ausschnitt; frage(); }, entsorgen };
  } catch (e) {
    entsorgen();
    throw e;
  }
}

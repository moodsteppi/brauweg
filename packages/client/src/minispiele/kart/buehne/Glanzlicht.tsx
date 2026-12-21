/**
 * Licht und Nachbearbeitung des Kartrennens: der Look „weich & glänzend"
 * (Grafik-Plan G1, Robin 06.12.2026). Maßstab ist das Zielbild
 * `entwuerfe/kartrennen/roh/z2-rennen-ziel.png`: goldene Stunde, satte
 * Farben, Kontrast, Glanz auf Lack und Messing, farbige weiche Schatten.
 *
 * Robin fand die erste Probe „komisch hell". Ursache waren drei Dinge, die
 * sich addierten: viel Füll- und Halbkugellicht (Schatten kaum dunkler als
 * Sonne), ein heller Dunst ab 110 Einheiten (alles in der Ferne milchig) und
 * ACES, das helle Flächen entsättigt. Deshalb jetzt: weniger Füllicht, das
 * dafür kühl-violett (Schatten werden farbig statt grau), Dunst warm und
 * später, Tonemapping „Neutral" (hält die Farbtöne) und ein Farbpass mit
 * S-Kurve und Split-Toning (Lichter orange, Tiefen violett).
 *
 * Was sonst noch drinsteckt (Mobil-Recherche, sortiert nach Wirkung):
 * - Sonne mit echtem Schatten, deren Schattenkasten dem eigenen Kart folgt —
 *   ein enger Kasten statt der ganzen Strecke, wie in Spielen üblich.
 * - Umgebungskarte aus Lichtflächen (PMREM, einmal gerechnet): Lack und
 *   Messing glänzen, statt flach zu wirken.
 * - Bloom in halber Auflösung mit hoher Schwelle: nur, was wirklich leuchtet
 *   (Funken, Schub, Scheinwerfer), nicht jede helle Wand.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Vector2,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import type { Rennen } from '../rennen';
import type { Abendhimmel } from './Himmel';
import { leistung } from './Leistung';
import { QUALITAET } from './qualitaet';

/** Alle Stellschrauben der Stimmung an einem Ort — eine Welt mit anderem Licht bekommt ein eigenes Objekt. */
export interface Stimmung {
  belichtung: number;
  sonne: { farbe: string; staerke: number; von: [number, number, number] };
  /** Kühles Füllicht: färbt die Schatten. */
  fuell: { farbe: string; staerke: number };
  halbkugel: { oben: string; unten: string; staerke: number };
  /** Stärke der Umgebungskarte (Glanz auf Lack und Messing). */
  glanz: number;
  dunst: { farbe: string; von: number; bis: number };
  /** Kuppel und Tönung des gemalten Panoramas (es ist mittagsblau gemalt). */
  himmel: Abendhimmel;
  bloom: { staerke: number; radius: number; schwelle: number };
  /** `korn`: Filmkorn (nur der Abend), sonst 0. */
  farbe: { saett: number; kurve: number; warm: number; kuehl: number; vignette: number; korn?: number };
  /** Abend: Mit dieser Farbe wird alles Gemalte (unbeleuchtet) multipliziert, siehe `Abendlicht.tsx`. */
  nacht?: string;
}

export const GOLDENE_STUNDE: Stimmung = {
  belichtung: 1.0,
  sonne: { farbe: '#ffcc8c', staerke: 3.1, von: [-34, 26, 22] },
  fuell: { farbe: '#c0b8e0', staerke: 0.55 },
  halbkugel: { oben: '#ffd2a0', unten: '#4b5a34', staerke: 0.45 },
  glanz: 0.55,
  dunst: { farbe: '#e0a888', von: 150, bis: 520 },
  himmel: { oben: '#5d6fc0', mitte: '#eaa6b4', horizont: '#ffc488', sonne: '#ffb060', richtung: [-34, 10, 22] },
  bloom: { staerke: 0.5, radius: 0.5, schwelle: 1.0 },
  farbe: { saett: 1.12, kurve: 0.38, warm: 0.035, kuehl: 0.02, vignette: 0.36 },
};

/**
 * Piratenbucht (07.12.2026): Sonnenuntergang über dem Meer, wie das gemalte
 * Panorama der Golf-Bucht. Die Sonne steht tief und sehr warm, der Dunst hat
 * die rosige Farbe des gemalten Horizonts und setzt spät ein — der
 * Totenkopffelsen soll vom Start aus zu sehen sein.
 */
const SONNENUNTERGANG: Stimmung = {
  belichtung: 1.0,
  sonne: { farbe: '#ffb070', staerke: 3.0, von: [-40, 20, 26] },
  fuell: { farbe: '#b8a8e8', staerke: 0.6 },
  halbkugel: { oben: '#ffc8a8', unten: '#5a6a48', staerke: 0.5 },
  glanz: 0.65,
  dunst: { farbe: '#e9a2a0', von: 200, bis: 820 },
  himmel: { oben: '#6a5cb8', mitte: '#f0a0b0', horizont: '#ffbe8a', sonne: '#ffa050', richtung: [-40, 8, 26] },
  bloom: { staerke: 0.45, radius: 0.5, schwelle: 1.05 },
  farbe: { saett: 1.12, kurve: 0.36, warm: 0.03, kuehl: 0.025, vignette: 0.34 },
};

/**
 * Zum Abstimmen im Browser: `?licht={"belichtung":0.9,…}` überschreibt Teile
 * der Stimmung — nur im Entwicklungsserver, damit niemand draußen ein
 * kaputtes Bild per Link bekommt.
 */
function mitProbe(s: Stimmung): Stimmung {
  if (!import.meta.env.DEV || typeof window === 'undefined') return s;
  const roh = new URLSearchParams(window.location.search).get('licht');
  if (!roh) return s;
  try {
    const p = JSON.parse(roh) as Record<string, unknown>;
    const neu = { ...s } as Record<string, unknown>;
    for (const [k, v] of Object.entries(p)) {
      const alt = neu[k];
      neu[k] = v && typeof v === 'object' && !Array.isArray(v) && alt && typeof alt === 'object' ? { ...alt, ...v } : v;
    }
    return neu as unknown as Stimmung;
  } catch {
    return s;
  }
}

export const STIMMUNG = mitProbe(GOLDENE_STUNDE);
export const ABENDROT = mitProbe(SONNENUNTERGANG);

/**
 * Bergwerk (07.12.2026): dieselbe goldene Stunde, aber klare Bergluft. Der
 * Dunst setzt später ein, sonst verschwänden der gemalte Kulissenring und die
 * Hänge in einer rosa Wand, bevor man sie sieht.
 */
export const BERGLUFT = mitProbe({ ...GOLDENE_STUNDE, dunst: { farbe: '#dba491', von: 220, bis: 900 } });

/**
 * Burghof seit dem Kulissenring (07.12.): Der Ring steht auf dem Kamm gut 330 aus der Mitte. Mit dem alten Dunst
 * (150–520) wäre er fast weiß verschwunden; weiter hinaus gezogen bleibt er als dunstige Hügelkette lesbar.
 */
export const LANDLUFT = mitProbe({ ...GOLDENE_STUNDE, dunst: { ...GOLDENE_STUNDE.dunst, von: 190, bis: 760 } });

/**
 * Sofies Bauernhof (08.12.2026): Spätsommer-Nachmittag, wie mit Robin abgesprochen — nicht die goldene Stunde
 * der anderen Karten. Die Sonne steht noch hoch genug, dass die Scheune kurze, satte Schatten wirft, das Licht
 * ist warmgelb statt orange, der Himmel klar blau mit hellem, leicht goldenem Dunst am Horizont (Erntestaub).
 * Ohne das wirkte der Hof wie am Abend: rosa Himmel über einem Maisfeld passt nicht zur Mittagspause der Kühe.
 */
export const SPAETSOMMER: Stimmung = mitProbe({
  belichtung: 1.02,
  sonne: { farbe: '#ffe2a8', staerke: 3.2, von: [-30, 42, 20] },
  fuell: { farbe: '#b8cbe8', staerke: 0.55 },
  halbkugel: { oben: '#cfe0f4', unten: '#5a6a36', staerke: 0.5 },
  glanz: 0.5,
  dunst: { farbe: '#e8dcb8', von: 200, bis: 780 },
  himmel: { oben: '#3f74c8', mitte: '#8ab8e4', horizont: '#efe2bc', sonne: '#fff0c4', richtung: [-30, 26, 20] },
  bloom: { staerke: 0.3, radius: 0.45, schwelle: 1.25 },
  farbe: { saett: 1.12, kurve: 0.36, warm: 0.04, kuehl: 0.015, vignette: 0.3 },
});

/**
 * Göttingen (09.12.2026, Robins Wahl: „sonniger Sommertag“): Mittagssonne statt Spätsommer — höher, weißer und
 * kräftiger als bei Sofie, der Himmel tiefblau bis zum Horizont, kaum Dunst. Der Horizont bleibt hell-bläulich statt
 * goldgelb, sonst wirkte die Stadt wie im August-Abendlicht. Schatten kurz und satt.
 */
export const SOMMERTAG: Stimmung = mitProbe({
  belichtung: 1.04,
  sonne: { farbe: '#fff4dc', staerke: 3.5, von: [-24, 58, 18] },
  fuell: { farbe: '#b4cdf0', staerke: 0.6 },
  halbkugel: { oben: '#cfe3fa', unten: '#5c7a38', staerke: 0.55 },
  glanz: 0.55,
  dunst: { farbe: '#d6e6f4', von: 240, bis: 900 },
  himmel: { oben: '#2f6cd0', mitte: '#76b0ea', horizont: '#d9ebf6', sonne: '#fff6d8', richtung: [-24, 40, 18] },
  bloom: { staerke: 0.28, radius: 0.45, schwelle: 1.3 },
  farbe: { saett: 1.14, kurve: 0.34, warm: 0.02, kuehl: 0.02, vignette: 0.26 },
});

/**
 * Burghof am Abend (Versuch `?abend`, Robin 07.12.2026): blaue Stunde statt goldener. Die Sonne ist gerade
 * weg und färbt nur noch den Horizont, das Licht kommt kühl vom Himmel — dagegen stehen warm die Laternen
 * und Fenster (`Abendlicht.tsx`). Der Dunst ist blau-violett und setzt früh ein: Er trennt Nah und Fern,
 * und in ihm stehen die Lichtkegel. Bloom früher und weicher, damit Laternen und Fenster einen Hof haben.
 */
export const BURG_ABEND: Stimmung = mitProbe({
  belichtung: 0.92,
  sonne: { farbe: '#ff8a52', staerke: 0.7, von: [-40, 14, 26] },
  fuell: { farbe: '#5068c0', staerke: 0.35 },
  halbkugel: { oben: '#5466b0', unten: '#20241c', staerke: 0.55 },
  glanz: 0.3,
  dunst: { farbe: '#3e4474', von: 30, bis: 400 },
  himmel: { oben: '#18204c', mitte: '#56508e', horizont: '#e88a62', sonne: '#ff7a44', richtung: [-40, 5, 26], nacht: '#5a6294' },
  bloom: { staerke: 1.1, radius: 0.7, schwelle: 0.72 },
  farbe: { saett: 1.05, kurve: 0.42, warm: 0.05, kuehl: 0.1, vignette: 0.55, korn: 0.035 },
  nacht: '#5a6294',
});

/**
 * Weihnachtsmarkt (09.12.2026, Robins Wahl: „verschneite Altstadt bei Abendlicht“): blaue Stunde wie der Burghof
 * bei Nacht, aber heller — Schnee wirft das Himmelslicht zurück, darum ist die Halbkugel unten hell statt erdig,
 * und das letzte Licht kommt rosa vom Horizont. Warm sind nur Fenster, Laternen, Kerzen und Lichterketten.
 * Der Dunst ist blau-violett und setzt früh ein: Die Häuserschlucht verliert sich darin, statt am Ende abzubrechen.
 */
export const WINTERABEND: Stimmung = mitProbe({
  belichtung: 1.0,
  sonne: { farbe: '#ffb7a0', staerke: 1.1, von: [-40, 18, 26] },
  fuell: { farbe: '#7f95e0', staerke: 0.55 },
  halbkugel: { oben: '#7c8ed8', unten: '#dfe6f6', staerke: 0.85 },
  glanz: 0.45,
  dunst: { farbe: '#4a5290', von: 45, bis: 430 },
  himmel: { oben: '#1c2458', mitte: '#5e5a9e', horizont: '#e9a0a0', sonne: '#ffb08c', richtung: [-40, 5, 26], nacht: '#7c84bc' },
  // Bloom 1,0 → 0,8 (12.12.2026): Laternen, Ketten und Fenster blendeten auf Dauer; der Hof bleibt, nur weicher.
  bloom: { staerke: 0.8, radius: 0.65, schwelle: 0.78 },
  farbe: { saett: 1.08, kurve: 0.38, warm: 0.05, kuehl: 0.08, vignette: 0.45, korn: 0.02 },
  nacht: '#7c84bc',
});

/**
 * Eisberg-Gletscher (09.12.2026, Cup 3): Polardämmerung. Die Sonne liegt rosa-apricot knapp über dem Meer, darüber ein
 * tiefes Türkisblau mit Polarlichtern (Gletscherwelt). Heller als der Winterabend — der Schnee wirft das Himmelslicht
 * zurück, die Schattenseiten werden kräftig blau, und das Eis soll glänzen (mehr Umgebungsglanz). Der Dunst ist
 * kühles Blaugrün und setzt spät ein: Der Gletscher soll vom Dorf aus als Ziel zu sehen sein.
 */
export const POLARNACHT: Stimmung = mitProbe({
  belichtung: 1.05,
  sonne: { farbe: '#ffc2a2', staerke: 1.9, von: [-30, 14, 34] },
  fuell: { farbe: '#7fb0ea', staerke: 0.6 },
  halbkugel: { oben: '#86b4ea', unten: '#e6f0fa', staerke: 0.95 },
  glanz: 0.7,
  dunst: { farbe: '#5f8cc0', von: 90, bis: 620 },
  himmel: { oben: '#10244e', mitte: '#3a6a9e', horizont: '#f0b0a0', sonne: '#ffb894', richtung: [-30, 4, 34], nacht: '#9cb4e0' },
  bloom: { staerke: 0.8, radius: 0.6, schwelle: 0.85 },
  farbe: { saett: 1.1, kurve: 0.36, warm: 0.03, kuehl: 0.08, vignette: 0.4, korn: 0.015 },
  nacht: '#a9bde4',
});

/**
 * Wolkeninsel (06.12.2026): heller Mittag hoch über dem Wolkenmeer. Der Dunst
 * hat die Farbe des Horizonts und setzt spät ein — man soll die Wolkenburg
 * vom Start aus sehen, und das Wolkenmeer läuft nahtlos in den Himmel über.
 * Die Halbkugel ist unten hell: Das Licht kommt von den Wolken zurück.
 */
export const WOLKENTAG: Stimmung = mitProbe({
  belichtung: 1.0,
  sonne: { farbe: '#fff0d8', staerke: 3.0, von: [-30, 40, 18] },
  fuell: { farbe: '#c4d8ff', staerke: 0.6 },
  halbkugel: { oben: '#d2e8ff', unten: '#f4ead6', staerke: 0.6 },
  glanz: 0.6,
  dunst: { farbe: '#e4eff9', von: 240, bis: 950 },
  himmel: { oben: '#3c78d2', mitte: '#8cc0ee', horizont: '#e4eff9', sonne: '#fff2cc', richtung: [-30, 22, 18] },
  // Schwach und erst spät: Das sonnige Wolkenmeer ist überall hell, mit dem Burghof-Glühen wurde alles milchig.
  bloom: { staerke: 0.22, radius: 0.4, schwelle: 1.4 },
  farbe: { saett: 1.1, kurve: 0.34, warm: 0.02, kuehl: 0.025, vignette: 0.28 },
});

/**
 * Farbpass nach dem Tonemapping (also im Bildraum): Sättigung, eine weiche
 * S-Kurve statt linearem Kontrast (der hätte Lichter abgeschnitten),
 * Split-Toning und eine Vignette, die zum Rand hin warm abdunkelt.
 */
const Farbkorrektur = {
  uniforms: {
    tDiffuse: { value: null },
    saett: { value: 1 },
    kurve: { value: 0 },
    warm: { value: 0 },
    kuehl: { value: 0 },
    vignette: { value: 0 },
    korn: { value: 0 },
    zeit: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saett; uniform float kurve; uniform float warm; uniform float kuehl; uniform float vignette; uniform float korn; uniform float zeit;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saett);
      c.rgb = clamp(c.rgb, 0.0, 1.0);
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), kurve);
      float h = smoothstep(0.25, 0.85, l);
      c.rgb += vec3(0.9, 0.35, -0.55) * warm * h;
      c.rgb += vec3(-0.25, -0.35, 0.9) * kuehl * (1.0 - h) * smoothstep(0.0, 0.25, l);
      float d = distance(vUv, vec2(0.5)) * 1.15;
      c.rgb *= mix(vec3(1.0), vec3(0.78, 0.62, 0.6), vignette * smoothstep(0.4, 0.95, d) * 2.0);
      // Filmkorn, jedes Bild neu (sonst klebt es wie Schmutz auf dem Glas), in den Tiefen etwas stärker.
      if (korn > 0.0) {
        float n = fract(sin(dot(gl_FragCoord.xy + zeit * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        c.rgb += n * korn * (1.2 - l);
      }
      gl_FragColor = c;
    }`,
};

function Nachbearbeitung({ s }: { s: Stimmung }): null {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    // Bloom in halber Auflösung: der größte Spartrick auf dem Handy.
    const bloom = new UnrealBloomPass(new Vector2(size.width / 2, size.height / 2), s.bloom.staerke, s.bloom.radius, s.bloom.schwelle);
    c.addPass(bloom);
    c.addPass(new OutputPass());
    const farbe = new ShaderPass(Farbkorrektur);
    for (const [k, v] of Object.entries(s.farbe)) farbe.uniforms[k]!.value = v;
    c.addPass(farbe);
    return { c, bloom, farbe };
  }, [gl, scene, camera, size.width, size.height, s]);
  const dpr = useThree((z) => z.viewport.dpr);
  useEffect(() => {
    composer.c.setPixelRatio(gl.getPixelRatio());
    composer.c.setSize(size.width, size.height);
    return () => composer.c.dispose();
  }, [composer, gl, size, dpr]);
  // Priorität 1: Ab jetzt zeichnet der Composer, nicht mehr R3F selbst.
  // Das Leuchten schaltet Qualitätsstufe bzw. Leistungswächter ab (G6), ohne den Composer neu zu bauen.
  useFrame((_, dt) => {
    composer.bloom.enabled = leistung.bloom;
    composer.farbe.uniforms.zeit!.value = (composer.farbe.uniforms.zeit!.value + dt) % 100;
    composer.c.render();
  }, 1);
  return null;
}

/**
 * Schatten an und Panorama aus dem Tonemapping: Alles Feste wirft und
 * empfängt Schatten. Modelle laden nach, deshalb läuft der Durchgang ein paar
 * Mal in den ersten Sekunden.
 */
function SchattenAn(): null {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const an = (): void =>
      scene.traverse((o: Object3D) => {
        if (!(o instanceof Mesh)) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m) return;
        // Das gemalte Panorama ist schon fertig belichtet — das Tonemapping würde es ein zweites Mal verwaschen.
        if (m.type === 'MeshBasicMaterial') {
          m.toneMapped = false;
          return;
        }
        // Glut, Funken und Wolken (transparent/additiv) werfen keinen Schatten.
        if (m.transparent) return;
        o.receiveShadow = true;
        // Ferne Bäume und Häuser (Kachelschar) bleiben ohne Wurf: Ihr Schatten fiele kaum ins Bild,
        // aber jede Kachel im Schattenkasten würde ein zweites Mal gezeichnet (G6).
        if (!o.userData.keinSchatten) o.castShadow = true;
      });
    const t = [setTimeout(an, 500), setTimeout(an, 2500), setTimeout(an, 6000)];
    return () => t.forEach(clearTimeout);
  }, [scene]);
  return null;
}

/**
 * Umgebungskarte aus ein paar leuchtenden Flächen, einmal gerendert.
 * drei's `<Environment>` mit Kindern stürzt hier ab („Hooks can only be used
 * within the Canvas"), weil sein Portal eine eigene Fiber-Kopie erwischt —
 * der PMREM-Weg kommt ohne Portal aus und kostet pro Bild nichts.
 */
function Umgebung({ staerke }: { staerke: number }): null {
  const { gl, scene } = useThree();
  useEffect(() => {
    const raum = new Scene();
    // Innen ein Abendblau — Lack spiegelt so Himmel, tiefe Sonne und Wiese.
    raum.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color('#6a78b0'), side: BackSide })));
    const flaeche = (farbe: string, st: number, pos: [number, number, number], gr: [number, number]): void => {
      const m = new Mesh(new PlaneGeometry(gr[0], gr[1]), new MeshBasicMaterial({ color: new Color(farbe).multiplyScalar(st) }));
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      raum.add(m);
    };
    flaeche('#ffc080', 4.5, [-14, 6, 10], [16, 6]); // tiefe Sonne, orange, schräg
    flaeche('#f0b8c8', 1.4, [0, 19, 0.01], [36, 36]); // Abendhimmel
    flaeche('#5f7a3c', 0.7, [0, -19, 0.01], [36, 36]); // Wiese
    flaeche('#ffffff', 3, [14, 7, -12], [5, 5]); // Glanzpunkt
    const pmrem = new PMREMGenerator(gl);
    const rt = pmrem.fromScene(raum, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = staerke;
    return () => {
      scene.environment = null;
      rt.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, staerke]);
  return null;
}

/** Ausschnitt der Leinwand in CSS-Pixeln, y von unten (wie gl.setViewport). */
export interface Ausschnitt {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Aufteilung für den geteilten Bildschirm (BroRemote, Robin 06.12.2026: „Fernseher mit PC,
 * Handys sind Controller“): einer voll, zwei übereinander wie bei Kart-Spielen am Fernseher
 * üblich, drei und vier im Viereck (bei drei zeigt das vierte Feld die Führung).
 */
export function ausschnitte(anzahl: number, breite: number, hoehe: number): Ausschnitt[] {
  if (anzahl <= 1) return [{ x: 0, y: 0, w: breite, h: hoehe }];
  const h2 = Math.floor(hoehe / 2);
  if (anzahl === 2) return [{ x: 0, y: hoehe - h2, w: breite, h: h2 }, { x: 0, y: 0, w: breite, h: hoehe - h2 }];
  const b2 = Math.floor(breite / 2);
  return [
    { x: 0, y: hoehe - h2, w: b2, h: h2 },
    { x: b2, y: hoehe - h2, w: breite - b2, h: h2 },
    { x: 0, y: 0, w: b2, h: hoehe - h2 },
    { x: b2, y: 0, w: breite - b2, h: hoehe - h2 },
  ].slice(0, anzahl);
}

/**
 * Geteilter Bildschirm: Je Ausschnitt eine eigene Kamera und eine eigene Nachbearbeitung
 * (Leuchten, Farbkorrektur), gezeichnet nacheinander in dieselbe Leinwand. Vor jedem
 * Ausschnitt springt die Sonne samt Schattenkasten zu dessen Kart — sonst hätten alle außer
 * dem ersten keinen Schatten unter sich (der Kasten ist nur 68 breit).
 */
export function GeteilteSicht({ rennen, s, kameras, fahrer }: { rennen: React.RefObject<Rennen>; s: Stimmung; kameras: readonly PerspectiveCamera[]; fahrer: readonly number[] }): null {
  const { gl, scene, size } = useThree();
  const dpr = useThree((z) => z.viewport.dpr);
  const teile = useMemo(() => ausschnitte(kameras.length, size.width, size.height), [kameras.length, size.width, size.height]);
  const composer = useMemo(
    () =>
      kameras.map((kamera, i) => {
        const t = teile[i]!;
        kamera.aspect = t.w / Math.max(1, t.h);
        kamera.updateProjectionMatrix();
        const c = new EffectComposer(gl);
        c.addPass(new RenderPass(scene, kamera));
        const bloom = new UnrealBloomPass(new Vector2(t.w / 2, t.h / 2), s.bloom.staerke, s.bloom.radius, s.bloom.schwelle);
        c.addPass(bloom);
        c.addPass(new OutputPass());
        const farbe = new ShaderPass(Farbkorrektur);
        for (const [k, v] of Object.entries(s.farbe)) farbe.uniforms[k]!.value = v;
        c.addPass(farbe);
        return { c, bloom, farbe };
      }),
    [gl, scene, kameras, teile, s],
  );
  useEffect(() => {
    for (const [i, { c }] of composer.entries()) {
      c.setPixelRatio(gl.getPixelRatio());
      c.setSize(teile[i]!.w, teile[i]!.h);
    }
    return () => composer.forEach(({ c }) => c.dispose());
  }, [composer, gl, teile, dpr]);
  const sonne = useRef<DirectionalLight | null>(null);
  useFrame(() => {
    if (!sonne.current) scene.traverse((o) => { if (!sonne.current && o instanceof DirectionalLight && o.castShadow) sonne.current = o; });
    const r = rennen.current;
    gl.setScissorTest(true);
    composer.forEach(({ c, bloom, farbe }, i) => {
      farbe.uniforms.zeit!.value = (farbe.uniforms.zeit!.value + 1 / 60) % 100;
      const k = r.fahrer[fahrer[i] ?? 0]?.kart;
      const l = sonne.current;
      if (k && l) {
        l.position.set(k.x + s.sonne.von[0], k.y + s.sonne.von[1], k.z + s.sonne.von[2]);
        l.target.position.set(k.x, k.y, k.z);
        l.target.updateMatrixWorld();
      }
      const t = teile[i]!;
      gl.setViewport(t.x, t.y, t.w, t.h);
      gl.setScissor(t.x, t.y, t.w, t.h);
      bloom.enabled = leistung.bloom;
      c.render();
    });
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);
  return null;
}

export function Glanzlicht({ rennen, s = STIMMUNG, geteilt = false }: { rennen: React.RefObject<Rennen>; s?: Stimmung; geteilt?: boolean }): React.JSX.Element {
  const sonne = useRef<DirectionalLight>(null);
  const ziel = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const l = sonne.current;
    if (!l) return;
    const k = rennen.current.fahrer[rennen.current.ich]!.kart;
    // Tiefe Sonne von schräg hinten links; der Schattenkasten wandert mit dem Kart.
    l.position.set(k.x + s.sonne.von[0], k.y + s.sonne.von[1], k.z + s.sonne.von[2]);
    ziel.position.set(k.x, k.y, k.z);
    ziel.updateMatrixWorld();
  });
  return (
    <>
      <primitive object={ziel} />
      <directionalLight
        ref={sonne}
        color={s.sonne.farbe}
        intensity={s.sonne.staerke}
        target={ziel}
        castShadow={QUALITAET.schatten > 0}
        shadow-mapSize={[QUALITAET.schatten || 512, QUALITAET.schatten || 512]}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={34}
        shadow-camera-bottom={-34}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <ambientLight color={s.fuell.farbe} intensity={s.fuell.staerke} />
      <hemisphereLight args={[s.halbkugel.oben, s.halbkugel.unten, s.halbkugel.staerke]} />
      <Umgebung staerke={s.glanz} />
      <SchattenAn />
      {/* Geteilt zeichnet GeteilteSicht je Ausschnitt mit eigener Nachbearbeitung. */}
      {!geteilt && <Nachbearbeitung s={s} />}
    </>
  );
}

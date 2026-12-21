/**
 * BroLegends, Bühne: der Boden (Tom, 18.12.2026: „die Map muss noch viel besser werden — nutz Higgsfield").
 *
 * Früher lag das gemalte Kartenbild als eine Textur auf der Fläche: rund 15 Bildpunkte je Meter, aus der Nähe
 * weich. Jetzt mischt der Boden vier gekachelte Bilder — Schnee, Pflaster, Eis, Waldboden — nach einer Maske, die
 * `kern/kartenbild.ts` aus denselben Formen malt wie die Karte selbst. Die Kacheln wiederholen sich alle 12 bis
 * 19 m und sind darum aus jeder Nähe scharf; wo was liegt, bestimmt weiter die Karte.
 *
 * - **Übergänge:** Die Maske läuft weich aus, und der Shader verschiebt die Kante nach der Helligkeit der Kachel:
 *   Am Rand der Lane stehen einzelne Steine aus dem Schnee, die Fugen sind schon zugeweht; der Waldboden franst
 *   an seinen Schneeflecken aus. Keine gerade Linie, kein Verlauf.
 * - **Auflage:** Was auf dem Boden liegt — Schatten, Stege, Turmsockel, Teamfarben, Ladenlinie — malt
 *   `maleAuflage` auf eine durchsichtige Leinwand; sie liegt über den Kacheln.
 * - **Scholle:** Die Fläche hat die Form der Scholle (rundes Rechteck) und endet an ihrer Kante — das bewegte
 *   Meer der Kulisse reicht bis ans Eis. Den Saum aus blankem Eis und die dunkle Kante rechnet der Shader. Die
 *   Tipps nimmt weiter das ganze Rechteck entgegen (eine unsichtbare Fläche), auch die aufs Wasser.
 * - **Zeichen:** das Runensiegel in der Drachengrube (pulsiert) und die gemeißelte Platte unter jedem Nexus, in
 *   Teamfarbe getönt.
 *
 * Kosten: ein Zeichenaufruf für den Boden mit sieben Texturzugriffen je Bildpunkt (deckend, ohne Verwerfen von
 * Bildpunkten), drei für die Zeichen. Geräte mit weniger als acht Textureinheiten und jedes, dem eine Kachel
 * fehlt, bekommen den alten, nur gemalten Boden (`einfach`) — und ebenso ein Gerät, das die Bühne nicht flüssig
 * schafft: `Grund` misst kurz nach dem Start die Bildrate und schaltet einmal zurück, wenn sie zu niedrig ist.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, DataTexture, LinearFilter, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, type Texture } from 'three';

import { HALB_X, HALB_Z, LAGER, NEXUS } from '../kern/karte';
import { BILD_X, BILD_Z, SCHOLLE, maleAuflage, maleKarte, maleMaske } from '../kern/kartenbild';
import { feineMaus, useKartenbild } from './kartenbilder';

/** Eine Textur aus einer einzigen Farbe (sRGB): steht da, solange das richtige Bild noch lädt. */
function farbfleck(rot: number, gruen: number, blau: number): DataTexture {
  const t = new DataTexture(new Uint8Array([rot, gruen, blau, 255]), 1, 1);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Halbe Ausdehnung der Scholle bis zur Kante (mit Schneerand und Eissaum) und der Radius ihrer Ecken. */
const KANTE_X = HALB_X + SCHOLLE.rand + SCHOLLE.saum;
const KANTE_Z = HALB_Z + SCHOLLE.rand + SCHOLLE.saum;
const KANTE_ECKE = SCHOLLE.ecke + SCHOLLE.saum;

/**
 * Die Fläche der Scholle: ein Rechteck mit runden Ecken, flach in x/y gebaut (der Aufrufer legt es hin). Die
 * Texturkoordinaten laufen wie beim alten Rechteck über das ganze Kartenbild — so passen Maske und Auflage.
 */
function schollenform(): ShapeGeometry {
  const x = KANTE_X - KANTE_ECKE;
  const y = KANTE_Z - KANTE_ECKE;
  const form = new Shape();
  form.moveTo(-x, -KANTE_Z);
  form.lineTo(x, -KANTE_Z);
  form.absarc(x, -y, KANTE_ECKE, -Math.PI / 2, 0, false);
  form.lineTo(KANTE_X, y);
  form.absarc(x, y, KANTE_ECKE, 0, Math.PI / 2, false);
  form.lineTo(-x, KANTE_Z);
  form.absarc(-x, y, KANTE_ECKE, Math.PI / 2, Math.PI, false);
  form.lineTo(-KANTE_X, -y);
  form.absarc(-x, -y, KANTE_ECKE, Math.PI, Math.PI * 1.5, false);
  const g = new ShapeGeometry(form, 20);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / (BILD_X * 2) + 0.5, uv.getY(i) / (BILD_Z * 2) + 0.5);
  uv.needsUpdate = true;
  return g;
}

/** Was der Boden-Shader von außen bekommt. Die Werte tauscht `Grund` aus, sobald ein Bild geladen ist. */
interface Bodenwerte {
  uMaske: { value: Texture };
  uSchnee: { value: Texture };
  uPflaster: { value: Texture };
  uEis: { value: Texture };
  uWald: { value: Texture };
}

const BODEN_KOPF = /* glsl */ `
uniform sampler2D uMaske;
uniform sampler2D uSchnee;
uniform sampler2D uPflaster;
uniform sampler2D uEis;
uniform sampler2D uWald;

float hellig( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
// Wie viel von einer Fläche hier liegt: der Wert der Maske, am Rand um den Schub verschoben (die Helligkeit der
// Kachel) — aber nur dort, wo die Maske überhaupt etwas hat. Weit draußen bleibt es bei null.
float anteil( float m, float schub ) { return smoothstep( 0.34, 0.66, m + schub * smoothstep( 0.0, 0.3, m ) ); }
vec3 nachLinear( vec3 c ) { return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) ); }
`;

/**
 * Der Kern: statt „Farbe = Textur" die vier Kacheln nach der Maske schichten, die Auflage darüber, die Kante der
 * Scholle rechnen. `vMapUv` läuft über das ganze Kartenbild; daraus wird der Ort in Metern.
 */
const BODEN_FARBE = /* glsl */ `
vec2 ort = ( vMapUv - 0.5 ) * vec2( ${(BILD_X * 2).toFixed(1)}, ${(-BILD_Z * 2).toFixed(1)} );
vec3 maske = texture2D( uMaske, vMapUv ).rgb;

// Jede Kachel in ihrer eigenen Größe und ein wenig gedreht: So fallen die Wiederholungen nicht aufeinander.
vec3 schnee = texture2D( uSchnee, mat2( 0.883, 0.469, -0.469, 0.883 ) * ort / 19.0 ).rgb;
// Dieselbe Schneekachel noch einmal, sehr groß: helle und schattige Felder, die die Wiederholung brechen.
float wolke = texture2D( uSchnee, ort.yx / 67.0 + 0.37 ).g;
vec3 pflaster = texture2D( uPflaster, ort / 12.0 ).rgb;
vec3 eis = texture2D( uEis, mat2( 0.921, -0.391, 0.391, 0.921 ) * ort / 16.0 ).rgb;
vec3 wald = texture2D( uWald, ort / 15.0 ).rgb;

schnee *= vec3( 0.955, 0.985, 1.035 ) * ( 0.72 + 0.34 * wolke );
float hSchnee = hellig( schnee );
vec3 boden = schnee;

// Waldboden: dunkle Erde hält sich am Rand am längsten, seine Schneeflecken gehen zuerst im Schnee auf.
wald = mix( wald, vec3( 0.44, 0.55, 0.65 ), 0.30 ) * 1.6;
float wWald = anteil( maske.b, ( 0.42 - hellig( wald ) ) * 0.8 + ( wolke - 0.72 ) * 0.9 );
boden = mix( boden, wald, wWald );

// Eis: Am Ufer liegt Schnee auf dem Eis, wo die Schneekachel hell ist.
eis = mix( eis, vec3( 0.42, 0.72, 0.78 ), 0.22 );
float wEis = anteil( maske.g, ( 0.55 - hSchnee ) * 1.3 + ( 0.2 - hellig( eis ) ) * 0.5 );
boden = mix( boden, eis, wEis );

// Pflaster: Am Rand stehen die Steine einzeln aus dem Schnee, die dunklen Fugen sind zuerst zugeweht.
float hPflaster = hellig( pflaster );
pflaster *= vec3( 1.05, 1.0, 0.94 ) * 1.34;
float wLane = anteil( maske.r, ( hPflaster - 0.27 ) * 1.5 );
boden = mix( boden, pflaster, wLane );

// Die Scholle: Abstand zur Kante des runden Rechtecks (unter null liegt man auf dem Eis). Außen der blanke Saum,
// an der Kante selbst wird das Eis dunkel — es hat Dicke.
vec2 ecke = abs( ort ) - vec2( ${(KANTE_X - KANTE_ECKE).toFixed(2)}, ${(KANTE_Z - KANTE_ECKE).toFixed(2)} );
float kante = length( max( ecke, 0.0 ) ) + min( max( ecke.x, ecke.y ), 0.0 ) - ${KANTE_ECKE.toFixed(2)};
float saum = smoothstep( ${(-SCHOLLE.saum - 0.9).toFixed(2)}, ${(-SCHOLLE.saum + 0.5).toFixed(2)}, kante + ( 0.55 - hSchnee ) * 3.0 );
boden = mix( boden, mix( eis, vec3( 0.50, 0.80, 0.90 ), 0.5 ), saum );
boden *= 1.0 - 0.5 * smoothstep( -0.45, 0.0, kante );

// Die Auflage: vormultipliziert gemalt (so bleiben ihre weichen Ränder beim Filtern sauber), hier entpackt.
vec4 auflage = texture2D( map, vMapUv );
boden = mix( boden, nachLinear( auflage.rgb / max( auflage.a, 0.004 ) ), auflage.a );

diffuseColor.rgb *= boden;
`;

function bodenMaterial(auflage: Texture, werte: Bodenwerte): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map: auflage });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, werte);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${BODEN_KOPF}`).replace('#include <map_fragment>', BODEN_FARBE);
  };
  return m;
}

/**
 * Die Messung für schwache Geräte: ab `MESS_AB` Sekunden nach dem ersten Bild (vorher laden Modelle und Shader,
 * das ruckelt auf jedem Gerät) über `MESS_DAUER` Sekunden. Liegt ein Bild im Mittel über `ZU_LANGSAM` — unter 25
 * Bildern je Sekunde, also auch unter den 30 des Stromsparmodus —, bekommt das Gerät den gemalten Boden. Bilder
 * über einer Sekunde zählen nicht: Da lag die App im Hintergrund.
 */
const MESS_AB = 4;
const MESS_DAUER = 6;
const ZU_LANGSAM = 0.04;

/** Runensiegel und Basisplatten liegen knapp über dem Boden, unter allem anderen, was durchsichtig ist. */
const ZEICHEN_HOEHE = 0.025;
const DRACHE = LAGER.find((l) => l.typ === 'drache')!;
/** Kantenlänge der Flächen (m): Das Siegel füllt die Grube (Radius 6), die Platte reicht bis kurz vor den Brunnen. */
const SIEGEL_BREIT = 15;
const PLATTE_BREIT = 18.6;
/** Die Platte ist grauer Stein; die Teamfarbe tönt sie nur — sie soll Stein bleiben, kein Leuchtfeld werden. */
const PLATTENTON = ['#bcd4ff', '#ffc4b8'] as const;

function Zeichen(): React.JSX.Element {
  const siegel = useKartenbild('drachensiegel', 'zeichen');
  const platte = useKartenbild('basisplatte', 'zeichen');
  const puls = useRef({ value: 0 });
  const siegelMaterial = useMemo(() => {
    if (!siegel) return null;
    const m = new MeshBasicMaterial({ map: siegel, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uPuls = puls.current;
      // Nur was leuchtet, pulsiert: die Runen, nicht der Stein dazwischen. Der Stein ist im Bild fast schwarz —
      // ein Hauch Nachtblau hebt ihn an, damit ein dunkler Pinguin darauf nicht verschwindet.
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPuls;').replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        float glut = smoothstep( 0.12, 0.6, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );
        diffuseColor.rgb = diffuseColor.rgb * ( 1.0 + uPuls * glut ) + vec3( 0.045, 0.05, 0.105 ) * ( 1.0 - glut );
        `,
      );
    };
    return m;
  }, [siegel]);
  useEffect(() => () => siegelMaterial?.dispose(), [siegelMaterial]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    puls.current.value = 0.28 + Math.sin(t * 1.4) * 0.22 + Math.sin(t * 3.1) * 0.05;
  });
  return (
    <>
      {siegelMaterial ? (
        <mesh rotation-x={-Math.PI / 2} position={[DRACHE.x, ZEICHEN_HOEHE, DRACHE.z]} renderOrder={-2} material={siegelMaterial}>
          <planeGeometry args={[SIEGEL_BREIT, SIEGEL_BREIT]} />
        </mesh>
      ) : null}
      {platte
        ? NEXUS.map((n, team) => (
            // Um die Hochachse gedreht, damit beide Teams ihre Platte gleich herum sehen.
            <mesh key={team} rotation={[-Math.PI / 2, 0, team === 0 ? 0 : Math.PI]} position={[n.x, ZEICHEN_HOEHE, n.z]} renderOrder={-2}>
              <planeGeometry args={[PLATTE_BREIT, PLATTE_BREIT]} />
              <meshLambertMaterial map={platte} color={PLATTENTON[team as 0 | 1]} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
            </mesh>
          ))
        : null}
    </>
  );
}

/**
 * Der Boden der Karte samt Zeichen. `onBoden` meldet einen Tipp als Weltpunkt; `einfach` erzwingt den alten,
 * nur gemalten Boden (im Schaukasten zum Vergleich und für schwache Geräte).
 */
export function Grund({ onBoden, einfach = false }: { onBoden?: (x: number, z: number, taste: number, maus: boolean) => void; einfach?: boolean }): React.JSX.Element {
  const gl = useThree((s) => s.gl);
  const schnee = useKartenbild('schnee', 'kachel');
  const pflaster = useKartenbild('pflaster', 'kachel');
  const eis = useKartenbild('eis', 'kachel');
  const wald = useKartenbild('waldboden', 'kachel');
  // Zu langsam für die Kacheln? Einmal gemessen, dann bleibt es dabei (siehe MESS_AB).
  const [lahm, setLahm] = useState(false);
  const messung = useRef({ zeit: 0, summe: 0, bilder: 0, fertig: false });
  useFrame((_, dt) => {
    const m = messung.current;
    if (m.fertig || dt > 1) return;
    m.zeit += dt;
    if (m.zeit < MESS_AB) return;
    m.summe += dt;
    m.bilder += 1;
    if (m.zeit < MESS_AB + MESS_DAUER) return;
    m.fertig = true;
    if (m.summe / m.bilder > ZU_LANGSAM) setLahm(true);
  });
  // Der Boden braucht sechs Texturen auf einmal: Wer das nicht kann, wem eine Kachel fehlt oder wer zu langsam
  // ist, bekommt das gemalte Bild.
  const schlicht = einfach || lahm || gl.capabilities.maxTextures < 8 || schnee === null || pflaster === null || eis === null || wald === null;
  // Am Rechner schaut man näher und auf mehr Bildpunkte: Dort darf die Auflage doppelt so fein sein.
  const fein = !schlicht && feineMaus() && gl.capabilities.maxTextureSize >= 4096;

  const leinwand = useMemo(() => {
    const c = document.createElement('canvas');
    if (schlicht) maleKarte(c, 1536, 2048);
    else maleAuflage(c, fein ? 3072 : 1536, fein ? 4096 : 2048);
    const t = new CanvasTexture(c);
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    if (schlicht) t.colorSpace = SRGBColorSpace;
    // Die Auflage bleibt vormultipliziert und ohne Farbraum: Der Shader entpackt sie selbst (siehe BODEN_FARBE).
    else t.premultiplyAlpha = true;
    return t;
  }, [schlicht, fein, gl]);
  useEffect(() => () => leinwand.dispose(), [leinwand]);

  const maske = useMemo(() => {
    if (schlicht) return null;
    const c = document.createElement('canvas');
    maleMaske(c, 768, 1024);
    const t = new CanvasTexture(c);
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
    return t;
  }, [schlicht]);
  useEffect(() => () => maske?.dispose(), [maske]);

  // Platzhalter in der mittleren Farbe jeder Kachel, bis das Bild da ist — der Boden steht sofort.
  const flecken = useMemo(() => ({ schnee: farbfleck(224, 223, 224), pflaster: farbfleck(140, 149, 166), eis: farbfleck(88, 133, 144), wald: farbfleck(96, 113, 132) }), []);
  useEffect(
    () => () => {
      for (const f of Object.values(flecken)) f.dispose();
    },
    [flecken],
  );
  const werte = useMemo<Bodenwerte | null>(
    () => (maske ? { uMaske: { value: maske }, uSchnee: { value: flecken.schnee }, uPflaster: { value: flecken.pflaster }, uEis: { value: flecken.eis }, uWald: { value: flecken.wald } } : null),
    [maske, flecken],
  );
  // Sobald eine Kachel geladen ist, tauscht sie ihren Platzhalter aus — der Shader liest dieselben Fächer weiter.
  useEffect(() => {
    if (!werte) return;
    werte.uSchnee.value = schnee ?? flecken.schnee;
    werte.uPflaster.value = pflaster ?? flecken.pflaster;
    werte.uEis.value = eis ?? flecken.eis;
    werte.uWald.value = wald ?? flecken.wald;
  }, [werte, flecken, schnee, pflaster, eis, wald]);
  const material = useMemo(() => (werte ? bodenMaterial(leinwand, werte) : new MeshLambertMaterial({ map: leinwand })), [leinwand, werte]);
  useEffect(() => () => material.dispose(), [material]);
  const form = useMemo(() => (schlicht ? null : schollenform()), [schlicht]);
  useEffect(() => () => form?.dispose(), [form]);

  const tipp = onBoden
    ? (e: ThreeEvent<PointerEvent>): void => {
        e.stopPropagation();
        onBoden(e.point.x, e.point.z, e.button, e.pointerType === 'mouse');
      }
    : undefined;
  return (
    <>
      {form ? (
        <>
          <mesh rotation-x={-Math.PI / 2} material={material} geometry={form} />
          {/* Die Tipps nimmt das ganze Rechteck entgegen, wie früher — auch die aufs Wasser neben der Scholle. */}
          <mesh rotation-x={-Math.PI / 2} visible={false} onPointerDown={tipp}>
            <planeGeometry args={[BILD_X * 2, BILD_Z * 2]} />
          </mesh>
        </>
      ) : (
        <mesh rotation-x={-Math.PI / 2} material={material} onPointerDown={tipp}>
          <planeGeometry args={[BILD_X * 2, BILD_Z * 2]} />
        </mesh>
      )}
      <Zeichen />
    </>
  );
}

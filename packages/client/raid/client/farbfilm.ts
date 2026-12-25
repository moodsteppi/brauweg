// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/farbfilm.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Farbfilm: Tonabbildung und Farbabstimmung für einen Blick wie durch eine Kamera statt durch einen Malkasten.
// Warum nicht ACES: die Kurve dreht kräftige Grün- und Blautöne in Richtung Neon – Laub, Rasen und Himmel sahen wie bemalt aus.
// Hier: AgX (three) als Kurve, davor Laub Richtung Oliv und Himmel etwas blasser, danach wieder etwas Kontrast und Farbe.
// Sitzt als „CustomToneMapping“ im Shader-Baustein von three, wirkt also mit und ohne Verdeckungspass (Handy) gleich und kostet keinen
// eigenen Durchlauf. Vergleich: ?altefarben.
import * as THREE from 'three';

/** Belichtung mittags und in tiefer Nacht (rundebild.ts blendet dazwischen). Der Film liest daran ab, wie weit die Nacht ist: diese Zahl gibt
 *  three ohnehin jedem Programm mit, so wirkt die Blende mit und ohne Zwischenbild (Handy) gleich und braucht keine eigene Leitung */
export const BELICHTUNG_TAG = 0.56, BELICHTUNG_NACHT = 0.62;

const FILM = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  // Nachts zurück zur alten Kurve: AgX hebt die Tiefen an, ein Himmel fast ohne Licht wurde so zu grauem Schleier und die Nacht doppelt so hell
  float nacht = smoothstep( FILM_NACHT_AB, FILM_NACHT_GANZ, toneMappingExposure );
  if ( nacht >= 1.0 ) return ACESFilmicToneMapping( color );
  vec3 dunkel = nacht > 0.0 ? ACESFilmicToneMapping( color ) : vec3( 0.0 );
  float hell = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  // wie grün bzw. blau ist der Bildpunkt (0 = grau)?
  float gruen = clamp( ( color.g - max( color.r, color.b ) ) / ( color.g + 1e-4 ), 0.0, 1.0 );
  float blau = clamp( ( color.b - max( color.r, color.g ) ) / ( color.b + 1e-4 ), 0.0, 1.0 );
  color = mix( color, hell * vec3( 1.02, 1.0, 0.62 ), 0.42 * smoothstep( 0.04, 0.5, gruen ) );
  color = mix( color, hell * vec3( 0.90, 1.0, 1.22 ), 0.30 * smoothstep( 0.15, 0.7, blau ) );
  color = AgXToneMapping( color * FILM_BELICHTUNG );
  // AgX ist flach gedacht (für die Nachbearbeitung): Kontrast um Mittelgrau und Farbe zurückgeben, in Anzeigehelligkeit gerechnet
  vec3 a = pow( max( color, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );
  a = mix( a, a * a * ( 3.0 - 2.0 * a ), FILM_KONTRAST );
  float g = dot( a, vec3( 0.2126, 0.7152, 0.0722 ) );
  a = mix( vec3( g ), a, FILM_FARBE );
  // Schatten eine Spur kühl, Lichter eine Spur warm – wie Sonne und Himmelslicht auf einem Foto
  a += ( 1.0 - g ) * ( 1.0 - g ) * vec3( -0.006, 0.0, 0.010 ) + g * g * vec3( 0.010, 0.003, -0.012 );
  return mix( pow( clamp( a, 0.0, 1.0 ), vec3( 2.2 ) ), dunkel, nacht );
}`;

/** Belichtung bei einer Dunkelheit von 0 (Tag) bis 1 (tiefe Nacht), als Zahl für den Shader */
const beiNacht = (d: number) => THREE.MathUtils.lerp(BELICHTUNG_TAG, BELICHTUNG_NACHT, d).toFixed(4);

/** Dunst deckt nie ganz: ferne Türme und Dächer bleiben als blasser Umriss vor dem Himmel stehen, statt in reiner Dunstfarbe (die nie genau die
 *  des Himmels ist) als Pappschild dazustehen. Der dichte Nebel der Seuche (Dichte 0,012, rundebild.ts) deckt weiter voll. */
export const DUNST_ZEILE = 'float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );';
export function dunstDeckeln() {
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(DUNST_ZEILE, `${DUNST_ZEILE} fogFactor *= mix( 0.62, 1.0, smoothstep( 0.0075, 0.0115, fogDensity ) );`);
}

/** vor dem ersten Zeichnen aufrufen: danach übersetzte Programme kennen den Baustein. nachbild: grafik/nachbild.ts gibt danach selbst noch
 *  Kontrast und Farbe dazu – dann hier entsprechend weniger, sonst wird es doppelt kräftig und zu dunkel */
export function filmEinlegen(renderer: THREE.WebGLRenderer, params: URLSearchParams, nachbild = false) {
  if (params.has('altefarben')) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
  dunstDeckeln();
  const alt = 'vec3 CustomToneMapping( vec3 color ) { return color; }', stueck = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!stueck.includes(alt)) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; } // three geändert: lieber die alte Kurve als gar keine
  THREE.ShaderChunk.tonemapping_pars_fragment = stueck.replace(alt, FILM.replace('FILM_BELICHTUNG', nachbild ? '1.55' : '1.4').replace('FILM_KONTRAST', nachbild ? '0.58' : '0.82').replace('FILM_FARBE', nachbild ? '0.90' : '1.02')
    .replace('FILM_NACHT_AB', beiNacht(0.3)).replace('FILM_NACHT_GANZ', beiNacht(0.9)));
  renderer.toneMapping = THREE.CustomToneMapping;
}

// Wolken und Dunst für den Himmel von three. Dessen eigene Wolken sind 50-mal dunkler als der Himmel dahinter (für andere Belichtungen
// gedacht) und liegen als graublauer Schleier darüber; hier: Haufenwolken mit heller Sonnenseite und grauem Bauch, zum Horizont Dunst.
const WOLKEN = /* glsl */ `
      {
        float tag = smoothstep( -0.02, 0.30, vSunDirection.y ), hoch = max( direction.y, 0.0 );
        texColor *= mix( 1.0, HIMMEL_HELL, tag ); HIMMEL_ZAHM
        vec3 dunst = vec3( 0.86, 0.95, 1.06 ) * ( 0.80 + 0.35 * pow( max( cosTheta, 0.0 ), 4.0 ) );
        texColor = mix( texColor, dunst, tag * ( HIMMEL_DUNST * pow( 1.0 - hoch, 5.0 ) ) );
        if ( hoch > 0.015 && tag > 0.0 ) {
          vec2 p = direction.xz / ( hoch + 0.10 ) * 1.35 + time * vec2( 0.0040, 0.0022 ), zurSonne = normalize( vSunDirection.xz + 1e-4 ) * 0.10;
          float n = ffFbm( p ) + 0.42 * ffFbm( p * 2.7 + 5.3 ), m = ffFbm( p + zurSonne ) + 0.42 * ffFbm( ( p + zurSonne ) * 2.7 + 5.3 );
          float dicke = smoothstep( WOLKE_AB, WOLKE_AB + 0.30, n ), licht = clamp( 0.62 + ( n - m ) * 2.4 - 0.30 * smoothstep( WOLKE_AB + 0.2, WOLKE_AB + 0.6, n ), 0.0, 1.0 );
          vec3 wolke = mix( vec3( 0.62, 0.68, 0.77 ), vec3( 1.75, 1.68, 1.58 ), licht );
          wolke = mix( wolke, dunst, 0.65 * pow( 1.0 - hoch, 6.0 ) ); // ferne Wolken versinken im Dunst
          texColor = mix( texColor, wolke, dicke * tag * 0.92 * smoothstep( 0.015, 0.10, hoch ) );
        }
      }
`;

const FF_RAUSCHEN = /* glsl */ `
float ffZufall( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float ffRauschen( vec2 p ) { vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( ffZufall( i ), ffZufall( i + vec2( 1.0, 0.0 ) ), u.x ), mix( ffZufall( i + vec2( 0.0, 1.0 ) ), ffZufall( i + vec2( 1.0, 1.0 ) ), u.x ), u.y ); }
float ffFbm( vec2 p ) { float r = 0.0, a = 0.5; for ( int i = 0; i < 4; i ++ ) { r += a * ffRauschen( p ); a *= 0.5; p = p * 2.0 + 17.0; } return r; }
`;

/** Himmel wie an einem Sommertag in Göttingen; `time` des Materials lässt die Wolken ziehen. volumen: Wolken kommen aus wolken.ts, hier nur Blau und Dunst */
export function himmelStimmen(himmel: THREE.Mesh, params: URLSearchParams, volumen = false) {
  const material = himmel.material as THREE.ShaderMaterial;
  if (params.has('altefarben') || !material.uniforms.cloudCoverage) return;
  const von = material.fragmentShader.indexOf('// Clouds'), bis = material.fragmentShader.indexOf('gl_FragColor', von); if (von < 0 || bis < 0) return;
  // Rückweg 23.12.: eigenes Rauschen statt fbm() aus three – three 0.187 (Werkstatt) hat fbm(p, drift), 0.185 (brauweg) fbm(p); mit dem
  // falschen Aufruf übersetzte der Himmel nicht und blieb schwarz, auch wenn der Zweig hier (volumen) nie läuft
  const vor = material.fragmentShader.indexOf('void main()'); if (vor < 0) return;
  material.fragmentShader = material.fragmentShader.slice(0, vor) + FF_RAUSCHEN + material.fragmentShader.slice(vor);
  material.fragmentShader = material.fragmentShader.slice(0, von + FF_RAUSCHEN.length) + WOLKEN.replaceAll('WOLKE_AB', '0.70').replace('hoch > 0.015 && tag > 0.0', volumen ? 'false' : 'hoch > 0.015 && tag > 0.0').replace('HIMMEL_HELL', volumen ? '1.2' : '1.75')
    .replace('HIMMEL_DUNST', volumen ? '0.03 + 0.66' : '0.10 + 0.72').replace('HIMMEL_ZAHM', volumen ? 'texColor = texColor / ( 1.0 + 0.28 * max( texColor.r, max( texColor.g, texColor.b ) ) );' : '') + material.fragmentShader.slice(bis + FF_RAUSCHEN.length);
  himmel.onBeforeRender = () => { material.uniforms.time.value = performance.now() / 1000; };
}

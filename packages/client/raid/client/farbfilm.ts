// Farbfilm: Tonabbildung und Farbabstimmung für einen Blick wie durch eine Kamera statt durch einen Malkasten.
// Warum nicht ACES: die Kurve dreht kräftige Grün- und Blautöne in Richtung Neon – Laub, Rasen und Himmel sahen wie bemalt aus.
// Hier: AgX (three) als Kurve, davor Laub Richtung Oliv und Himmel etwas blasser, danach wieder etwas Kontrast und Farbe.
// Sitzt als „CustomToneMapping“ im Shader-Baustein von three, wirkt also mit und ohne Verdeckungspass (Handy) gleich und kostet keinen
// eigenen Durchlauf. Vergleich: ?altefarben.
import * as THREE from 'three';

const FILM = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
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
  return pow( clamp( a, 0.0, 1.0 ), vec3( 2.2 ) );
}`;

/** vor dem ersten Zeichnen aufrufen: danach übersetzte Programme kennen den Baustein. nachbild: grafik/nachbild.ts gibt danach selbst noch
 *  Kontrast und Farbe dazu – dann hier entsprechend weniger, sonst wird es doppelt kräftig und zu dunkel */
export function filmEinlegen(renderer: THREE.WebGLRenderer, params: URLSearchParams, nachbild = false) {
  if (params.has('altefarben')) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; }
  const alt = 'vec3 CustomToneMapping( vec3 color ) { return color; }', stueck = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!stueck.includes(alt)) { renderer.toneMapping = THREE.ACESFilmicToneMapping; return; } // three geändert: lieber die alte Kurve als gar keine
  THREE.ShaderChunk.tonemapping_pars_fragment = stueck.replace(alt, FILM.replace('FILM_BELICHTUNG', nachbild ? '1.55' : '1.4').replace('FILM_KONTRAST', nachbild ? '0.42' : '0.66').replace('FILM_FARBE', nachbild ? '1.02' : '1.16'));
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
          float n = fbm( p ) + 0.42 * fbm( p * 2.7 + 5.3 ), m = fbm( p + zurSonne ) + 0.42 * fbm( ( p + zurSonne ) * 2.7 + 5.3 );
          float dicke = smoothstep( WOLKE_AB, WOLKE_AB + 0.30, n ), licht = clamp( 0.62 + ( n - m ) * 2.4 - 0.30 * smoothstep( WOLKE_AB + 0.2, WOLKE_AB + 0.6, n ), 0.0, 1.0 );
          vec3 wolke = mix( vec3( 0.62, 0.68, 0.77 ), vec3( 1.75, 1.68, 1.58 ), licht );
          wolke = mix( wolke, dunst, 0.65 * pow( 1.0 - hoch, 6.0 ) ); // ferne Wolken versinken im Dunst
          texColor = mix( texColor, wolke, dicke * tag * 0.92 * smoothstep( 0.015, 0.10, hoch ) );
        }
      }
`;

/** Himmel wie an einem Sommertag in Göttingen; `time` des Materials lässt die Wolken ziehen. volumen: Wolken kommen aus wolken.ts, hier nur Blau und Dunst */
export function himmelStimmen(himmel: THREE.Mesh, params: URLSearchParams, volumen = false) {
  const material = himmel.material as THREE.ShaderMaterial;
  if (params.has('altefarben') || !material.uniforms.cloudCoverage) return;
  const von = material.fragmentShader.indexOf('// Clouds'), bis = material.fragmentShader.indexOf('gl_FragColor', von); if (von < 0 || bis < 0) return;
  material.fragmentShader = material.fragmentShader.slice(0, von) + WOLKEN.replaceAll('WOLKE_AB', '0.70').replace('hoch > 0.015 && tag > 0.0', volumen ? 'false' : 'hoch > 0.015 && tag > 0.0').replace('HIMMEL_HELL', volumen ? '1.2' : '1.75')
    .replace('HIMMEL_DUNST', volumen ? '0.03 + 0.66' : '0.10 + 0.72').replace('HIMMEL_ZAHM', volumen ? 'texColor = texColor / ( 1.0 + 0.28 * max( texColor.r, max( texColor.g, texColor.b ) ) );' : '') + material.fragmentShader.slice(bis);
  himmel.onBeforeRender = () => { material.uniforms.time.value = performance.now() / 1000; };
}

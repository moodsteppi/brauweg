// Schatten: Hauswände wieder im Schattenpass, dazu eine zweite, ferne Karte (22.12.2026).
// Eigener Ordner, damit der Abgleich aus der Werkstatt (nach_broweg.py) die Datei nicht überschreibt – Einhängestellen: README.md.
import * as THREE from 'three';

/** Nur im Schattenpass sichtbar: Stellvertreter der Hauswände (stadt.ts) */
export const SCHATTEN_EBENE = 1;
/** Was auch weit weg Schatten wirft: Hauswände und Dächer, nichts Bewegtes (die ferne Karte wird nur selten gezeichnet) */
export const FERN_EBENE = 2;

const FERN_HALB = 380, FERN_KARTE = 2048;

// Zwei Sonnenlichter mit Schatten heißt hier immer: 0 = Sonne mit naher Karte, 1 = schwarzes Hilfslicht, das nur die ferne Karte trägt.
// So bekommen alle Materialien Karte und Koordinaten von three geschenkt; nur diese eine Lichtschleife ist ausgetauscht. Das Hilfslicht
// selbst wird nicht berechnet. Am Rand der nahen Karte geht die eine weich in die andere über, sonst liefe eine Schattenkante mit.
const FERN_LICHT = /* glsl */ `
#if ( NUM_DIR_LIGHTS == 2 ) && defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS == 2 )
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	if ( directLight.visible && receiveShadow ) {
		vec2 nahRand = abs( vDirectionalShadowCoord[ 0 ].xy / vDirectionalShadowCoord[ 0 ].w * 2.0 - 1.0 );
		float fernAnteil = smoothstep( 0.86, 0.98, max( nahRand.x, nahRand.y ) ), sonneFrei = 1.0;
		if ( fernAnteil < 1.0 ) sonneFrei = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
		if ( fernAnteil > 0.0 ) sonneFrei = mix( sonneFrei, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), fernAnteil );
		directLight.color *= sonneFrei;
	}
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
`;

export class Schatten {
  private fern: THREE.DirectionalLight | null = null;
  private stand = { x: Infinity, z: Infinity, zeit: -Infinity, kacheln: -1, richtung: new THREE.Vector3() };

  /** Vor dem ersten Übersetzen aufrufen: die Zahl der Lichter steckt in jedem Programm. */
  constructor(renderer: THREE.WebGLRenderer, szene: THREE.Scene, fern: boolean) {
    if (fern) {
      const anker = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', stueck = THREE.ShaderChunk.lights_fragment_begin;
      if (stueck.includes(anker)) {
        THREE.ShaderChunk.lights_fragment_begin = stueck.replace(anker, FERN_LICHT);
        const l = this.fern = new THREE.DirectionalLight(0x000000, 0);
        l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
        l.shadow.mapSize.set(FERN_KARTE, FERN_KARTE); l.shadow.bias = -0.0012; l.shadow.normalBias = 1.2; l.shadow.radius = 1.5;
        const c = l.shadow.camera; c.left = c.bottom = -FERN_HALB; c.right = c.top = FERN_HALB; c.near = 10; c.far = 1700;
        szene.add(l, l.target);
      } else console.warn('[grafik] three hat die Lichtschleife geändert – ohne Fernschatten');
    }
    // three (0.185) prüft im Schattenpass die Ebenen der HAUPTkamera, nicht die der Schattenkamera. Die Stellvertreter der Hauswände
    // liegen auf einer eigenen Ebene und fehlten deshalb seit dem 20.12. in der Karte: Kein Haus warf mehr Schatten, nur noch Dächer
    // und Figuren. Darum bekommt die Hauptkamera die Ebene genau für die Dauer des Schattenpasses.
    const sm = renderer.shadowMap as THREE.WebGLShadowMap & { render(l: THREE.Light[], s: THREE.Scene, k: THREE.Camera): void };
    const pass = sm.render;
    sm.render = (lichter, s, kamera) => {
      const maske = kamera.layers.mask, f = this.fern;
      try {
        if (f && f.shadow.needsUpdate && lichter.includes(f)) {
          const wollte = sm.needsUpdate; // der Pass löscht den Merker, der nahe braucht ihn gleich noch
          kamera.layers.set(FERN_EBENE); sm.needsUpdate = true;
          pass.call(sm, [f], s, kamera);
          sm.needsUpdate = wollte; kamera.layers.mask = maske;
        }
        kamera.layers.enable(SCHATTEN_EBENE);
        pass.call(sm, f ? lichter.filter((l) => l !== f) : lichter, s, kamera);
      } finally { kamera.layers.mask = maske; }
    };
  }

  /** Ferne Karte nachführen: erst nach 60 m Weg, spürbar gewanderter Sonne oder neuen Kacheln, höchstens alle 0,7 s */
  folgen(x: number, y: number, z: number, richtung: THREE.Vector3, kacheln: number) {
    const f = this.fern, s = this.stand;
    if (!f) return;
    const jetzt = performance.now() / 1000;
    const noetig = Math.hypot(x - s.x, z - s.z) > 60 || kacheln !== s.kacheln || richtung.dot(s.richtung) < 0.99995; // ~0,6°
    if (!noetig || (jetzt - s.zeit < 0.7 && s.x !== Infinity)) return;
    s.x = x; s.z = z; s.zeit = jetzt; s.kacheln = kacheln; s.richtung.copy(richtung);
    f.target.position.set(x, y, z);
    f.position.copy(richtung).multiplyScalar(800).add(f.target.position);
    f.shadow.needsUpdate = true;
  }
}

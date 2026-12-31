// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/explosion.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
﻿// Gepoolte Explosionen in Three-Weltkoordinaten (y oben).
import * as THREE from 'three';

const zufall = (min: number, max: number) => min + Math.random() * (max - min);
const oben = new THREE.Vector3(0, 1, 0);
const ecken = new THREE.PlaneGeometry(1, 1);

function billboardGeometrie() {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(ecken.index);
  geo.setAttribute('position', ecken.attributes.position);
  return geo;
}
const rauschen = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

class Schwung {
  pos = new THREE.Vector3();
  v = new THREE.Vector3();
  winkel = new THREE.Vector3();
  dreh = new THREE.Vector3();
  radius = .2;
  liegt = false;

  starten(pos: THREE.Vector3, radius: number) {
    this.pos.copy(pos);
    this.radius = radius;
    this.winkel.set(0, 0, 0);
    this.dreh.set(zufall(-9, 9), zufall(-9, 9), zufall(-9, 9));
    this.liegt = false;
  }

  schritt(dt: number, hoehe: Explosionen['hoehe']) {
    if (this.liegt) return false;
    this.v.y -= 19 * dt;
    this.pos.addScaledVector(this.v, dt);
    this.winkel.addScaledVector(this.dreh, dt);
    const boden = (hoehe?.(this.pos.x, this.pos.z) ?? 0) + this.radius;
    if (this.pos.y > boden || this.v.y > 0) return false;
    const aufprall = this.v.y < -3;
    this.pos.y = boden;
    this.v.y *= -.32;
    this.v.x *= .48;
    this.v.z *= .48;
    this.dreh.multiplyScalar(.62);
    this.liegt = this.v.y < .65 && Math.hypot(this.v.x, this.v.z) < .45;
    return aufprall;
  }
}

class Brocken extends Schwung {
  farbe = new THREE.Color();
  groesse = new THREE.Vector3();
  basis = new THREE.Quaternion();
  alter = Infinity;
  warten = 0;
  staub = false;
  fassade = false;
}

class Wolke {
  pos = new THREE.Vector3();
  v = new THREE.Vector3();
  farbe = new THREE.Color();
  alter = Infinity;
  dauer = 0;
  groesse = 0;
  saat = 0;
  art = 0;
}

/** 23.12.: alle Wolken (Rauch, Staub, Feuerball, Funken, Blitz) in EINEM Netz mit einem Material – vorher drei Netze mit eigenem
 *  Material und eigener Mischart. Vormultiplizierte Farbe (Quelle 1, Ziel 1 − Alpha) mischt beides in einem Aufruf: Alpha > 0 deckt wie
 *  normales Mischen, Alpha 0 addiert (Funken, Blitz). Die Bereiche liegen in Zeichenreihenfolge hintereinander im Puffer: erst Rauch und
 *  Staub, dann Feuer, dann Funken – so liegt das Feuer wie vorher über dem Rauch, ohne dass drei Netze sortiert werden müssen. */
class Wolken {
  readonly teile: Wolke[];
  readonly netz: THREE.Mesh;
  private daten: THREE.InstancedBufferAttribute;
  private ort: THREE.InstancedBufferAttribute;
  private farben: THREE.InstancedBufferAttribute;
  private zug: THREE.InstancedBufferAttribute;
  private anfang: number[] = [];
  private naechste: number[] = [];

  constructor(private bereiche: number[]) {
    let zahl = 0;
    for (const n of bereiche) { this.anfang.push(zahl); this.naechste.push(0); zahl += n; }
    this.teile = Array.from({ length: zahl }, () => new Wolke());
    const geo = billboardGeometrie();
    this.daten = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.ort = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.farben = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.zug = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('daten', this.daten).setAttribute('ort', this.ort).setAttribute('ton', this.farben).setAttribute('zug', this.zug);
    geo.instanceCount = 0;
    this.netz = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      // d.w = Art: 0 Rauch, 1 Staub (flach, Druckwelle), 2 Feuerball, 3 Funke (in Flugrichtung gestreckt), 4 Blitz
      vertexShader: `
        attribute vec3 ort, ton, zug;
        attribute vec4 daten;
        varying vec4 d;
        varying vec3 farbe;
        varying vec2 p;
        varying float nah;
        void main() {
          d = daten;
          farbe = ton;
          p = position.xy * 2.;
          vec4 blick = modelViewMatrix * vec4(ort, 1.);
          if (d.w == 3.) {
            // Funke: Streifen entlang der Flugrichtung im Bild (Länge mit dem Tempo), quer so dick wie die Größe
            vec3 v = (modelViewMatrix * vec4(zug, 0.)).xyz;
            vec2 r = length(v.xy) > .001 ? normalize(v.xy) : vec2(0., 1.);
            float lang = d.x * (1. + min(length(v) * .12, 4.));
            blick.xy += r * position.y * lang + vec2(-r.y, r.x) * position.x * d.x;
          } else {
            blick.xy += position.xy * d.x * vec2(d.w == 1. ? 1.65 : 1., d.w == 1. ? .62 : 1.);
          }
          // nah an der Kamera ausblenden: Rauch direkt vor der Linse macht sonst das ganze Bild grau
          nah = smoothstep(.6, 3.2, -blick.z);
          gl_Position = projectionMatrix * blick;
        }`,
      fragmentShader: `
        varying vec4 d;
        varying vec3 farbe;
        varying vec2 p;
        varying float nah;
        ${rauschen}
        void main() {
          float t = d.y;
          float addiert = 0.;
          vec3 rgb = farbe;
          float alpha;
          if (d.w > 3.5) {
            // Blitz: heller Kern, weicher Hof, nach t = 1 (höchstens 0,12 s) weg
            float r = length(p);
            float kern = 1. - smoothstep(0., .55, r), hof = 1. - smoothstep(.1, 1., r);
            rgb = mix(farbe, vec3(1., .97, .9), kern) * (1.6 + 2.4*kern);
            alpha = (kern * .9 + hof * hof * .45) * (1. - t) * (1. - t);
            addiert = 1.;
          } else if (d.w > 2.5) {
            float r = length(p * vec2(1.8, 1.));
            float form = 1. - smoothstep(.15, .9, r);
            rgb = mix(farbe, vec3(1., .9, .55), form * (1.-t));
            alpha = form * (1.-t*t);
            addiert = 1.;
          } else {
            float n = noise(p*3.4 + d.z + vec2(0., t)) * .58
                    + noise(p*9. + d.z - t*1.6) * .30 + noise(p*21. - d.z)*.12;
            float r = length(p) + (n-.5)*.62;
            float form = 1. - smoothstep(.25, .98, r);
            if (d.w < 2.) {
              rgb *= mix(.5, 1.35, n) * (1. - .32*p.y);
              alpha = form * (.55 + n*.45) * smoothstep(0., .065, t)
                    * (1.-smoothstep(.48, 1., t));
            } else {
              float hitze = 1.-r - t*.87 + (n-.5)*.43;
              rgb = mix(vec3(.085, .009, .004), farbe, smoothstep(.03, .47, hitze));
              rgb = mix(rgb, vec3(1., .93, .57), smoothstep(.38, .79, hitze));
              alpha = (1.-smoothstep(.53, .98, r)) * (1.-smoothstep(.38, 1., t));
            }
          }
          alpha *= (1.-smoothstep(.85, 1., length(p))) * nah;
          gl_FragColor = vec4(rgb, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha * (1. - addiert));
        }`,
    }));
    this.netz.frustumCulled = false;
    this.netz.renderOrder = 2;
  }

  /** bereich: 0 Rauch/Staub, 1 Feuer, 2 Funken/Blitz */
  setzen(bereich: number, pos: THREE.Vector3, art: number, groesse: number, dauer: number, farbe: THREE.Color, warten = 0) {
    const zahl = this.bereiche[bereich];
    const w = this.teile[this.anfang[bereich] + this.naechste[bereich]];
    this.naechste[bereich] = (this.naechste[bereich] + 1) % zahl;
    w.pos.copy(pos);
    w.v.set(0, 0, 0);
    w.farbe.copy(farbe);
    w.groesse = groesse;
    w.dauer = dauer;
    w.art = art;
    w.alter = -warten;
    w.saat = zufall(0, 60);
    return w;
  }

  leeren() { for (const t of this.teile) t.alter = Infinity; }

  aktualisieren(dt: number, hoehe: Explosionen['hoehe']) {
    let n = 0;
    for (const w of this.teile) {
      if (w.alter >= w.dauer) continue;
      const schritt = Math.max(0, dt + Math.min(0, w.alter));
      w.alter += dt;
      if (w.alter < 0 || w.alter >= w.dauer) continue;
      const t = w.alter / w.dauer;
      w.pos.addScaledVector(w.v, schritt);
      if (w.art === 1) {
        w.v.multiplyScalar(Math.exp(-.65 * schritt));
        w.pos.y = Math.max(w.pos.y, (hoehe?.(w.pos.x, w.pos.z) ?? 0) + .25);
      }
      if (w.art === 3) { w.v.y -= 14 * schritt; w.v.multiplyScalar(Math.exp(-.9 * schritt)); }
      const mass = w.art < 2 ? .48 + 1.18 * Math.sqrt(t)
        : w.art === 2 ? .40 + .76 * Math.sqrt(t) : w.art === 3 ? 1 - .75 * t : .55 + .45 * Math.sqrt(t);
      this.ort.setXYZ(n, w.pos.x, w.pos.y, w.pos.z);
      this.farben.setXYZ(n, w.farbe.r, w.farbe.g, w.farbe.b);
      this.zug.setXYZ(n, w.v.x, w.v.y, w.v.z);
      this.daten.setXYZW(n++, w.groesse * mass, t, w.saat, w.art);
    }
    (this.netz.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.netz.visible = n > 0;
    if (n) this.ort.needsUpdate = this.farben.needsUpdate = this.daten.needsUpdate = this.zug.needsUpdate = true;
  }
}

class Schadenszeichen {
  pos = new THREE.Vector3();
  alter = Infinity;
  groesse = 0;
  art = 0;
  breite = 0;
  winkel = 0;
}

/** Helligkeit der Schadensflecken (unbeleuchteter Shader): 1 am Tag, nachts dunkler – setzt Explosionen.helligkeit */
const zeichenHell = { value: 1 };
/** Laufzeit für das Flackern des glimmenden Brandflecks */
const zeichenZeit = { value: 0 };
/** 23.12.: Boden- und Wandzeichen in EINEM Netz (vorher zwei mit gleichem Material). daten = (Wert, Art, Saat);
 *  Art 0 Brandfleck, 1 Feuerschein am Boden, 2 Wandschaden, 3 Druckwelle, 4 Glut im Brandfleck, 5 Schleimfleck (Bläher) */
function zeichenNetz(zahl: number) {
  const geo = billboardGeometrie();
  const daten = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('daten', daten);
  const netz = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uHell: zeichenHell, uZeit: zeichenZeit },
    vertexShader: `
      attribute vec3 daten;
      varying vec3 d;
      varying vec2 p;
      void main() {
        p = position.xy*2.;
        d = daten;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 d;
      varying vec2 p;
      uniform float uHell, uZeit;
      ${rauschen}
      void main() {
        float n = noise(p*5. + d.z)*.65 + noise(p*15.)*.35;
        float r = length(p);
        float art = floor(d.y + .5);
        if (art == 2.) {
          float winkel = atan(p.y, p.x);
          float rand = r + .055*sin(winkel*5. + d.z) + .04*sin(winkel*9. + d.z*1.7) + .025*sin(winkel*19. + d.z*.3) + (n-.5)*.3;
          // 12.12. spät: statt flachem dunklem Stern freigelegtes Mauerwerk mit Tiefe – außen Ruß, gezackte helle Putzbruchkante,
          // innen Ziegel im Verband (Schatten unter der oberen Putzlippe = Vertiefung), in der Mitte durchgebrochen (schwarz)
          float deckung = 1.-smoothstep(.84,.98,rand);
          float russ = 1.-smoothstep(.45,.98,rand);
          float innen = 1.-smoothstep(.57,.61,rand);
          float putzkante = smoothstep(.55,.60,rand) * (1.-smoothstep(.62,.71,rand));
          vec2 q = p*vec2(5.,13.); q.x += mod(floor(q.y),2.)*.5;
          vec2 f = fract(q);
          float fuge = clamp(step(f.x,.07)+step(f.y,.13), 0., 1.);
          vec3 ziegel = mix(vec3(.46,.20,.14), vec3(.62,.31,.21), noise(floor(q)*1.7+d.z)) * (.72+.28*n);
          vec3 mauer = mix(ziegel, vec3(.50,.47,.42)*(.8+.2*n), fuge);
          float schatten = smoothstep(.15,.58,rand) * smoothstep(-.3,.7,p.y);
          mauer *= 1.-.7*schatten;
          float durch = 1.-smoothstep(.20,.33,rand+.12*(n-.5)-.05*p.y);
          mauer = mix(mauer, vec3(.025,.02,.018), durch);
          vec3 aussen = mix(vec3(.07,.055,.045), vec3(.80,.76,.70)*(.82+.18*n), putzkante);
          float aussenA = max(russ*(.55+.25*n), putzkante*.95);
          gl_FragColor = vec4(mix(aussen, mauer, innen) * uHell, mix(aussenA, 1., innen) * deckung * smoothstep(-.05,.12,d.x+p.y));
        } else if (art == 1.) {
          float schein = (1.-smoothstep(0.,.94,r+(n-.5)*.28)) * (1.-d.x);
          gl_FragColor = vec4(1., .48+.26*schein, .13, schein*.78);
        } else if (art == 3.) {
          // Druckwelle: heller Staubring, läuft in 0,4 s nach außen und verblasst
          float ring = smoothstep(.62, .86, r + (n-.5)*.12) * (1.-smoothstep(.86, .99, r + (n-.5)*.08));
          gl_FragColor = vec4(vec3(.78,.72,.62) * (.75+.25*n) * max(uHell, .45), ring * (1.-d.x) * (1.-d.x) * .62);
        } else if (art == 4.) {
          // Glut im Brandfleck: Flecken glimmen orange und flackern, d.x = Restglut 1 … 0
          float g = noise(p*7. + d.z) * .7 + noise(p*19. - d.z) * .3;
          float flacker = .75 + .25*sin(uZeit*9. + g*14. + d.z);
          float glut = smoothstep(.56, .78, g) * (1.-smoothstep(.25, .75, r + (n-.5)*.3));
          gl_FragColor = vec4(vec3(1., .36, .06) * (1.2 + .8*glut) * flacker, glut * d.x * flacker);
        } else if (art == 5.) {
          float form = 1.-smoothstep(.28,.92,r+(n-.5)*.5);
          float glanz = smoothstep(.62, .9, noise(p*9. + d.z));
          gl_FragColor = vec4(mix(vec3(.16,.19,.05), vec3(.42,.5,.16), glanz) * uHell, form*d.x*(.55+n*.3));
        } else {
          float form = 1.-smoothstep(.28,.92,r+(n-.5)*.45);
          gl_FragColor = vec4(.065,.043,.028,form*d.x*(.52+n*.38));
        }
      }`,
  }), zahl);
  netz.count = 0;
  netz.frustumCulled = false;
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.renderOrder = 1;
  return { netz, daten };
}

const funkenfarbe = new THREE.Color(0xffa43d);
const truemmerfarben = [0x93908a, 0x9f4e3b, 0x353b3e, 0xb9d8e1].map(farbe => new THREE.Color(farbe));
/** Auto (12.12. spät): roter Lack, verkohltes Blech, Reifen, Glas, Chrom – Teile flach wie Blech */
export const AUTOTEILE = [0x8e1f17, 0x2a2b2c, 0x141414, 0xb9d8e1, 0x8f9396, 0x5a1a14].map(farbe => new THREE.Color(farbe));
const fensterglas = new THREE.Color(0x33444d);
const staubgrau = new THREE.Color(0x978577);
const lichtgelb = new THREE.Color(0xffc079);
// Bläher (13.12.): faulige Gaswolke statt Feuer – gelbgrüner Kern, olivgrüner Schwaden, schmutziger Staub
const giftkern = new THREE.Color(0x9fd23a), giftschwaden = new THREE.Color(0x4d5a22), giftstaub = new THREE.Color(0x7a7a4a);

/** 23.12.: drei Sorten, sichtbar verschieden in Größe und Farbe (Schaden, Reichweite und Zeiten rechnet der Server – hier nur Bild).
 *  Granate: kurzer gelbweißer Blitz, kompakter orangegelber Ball, viele schnelle Funken, hellgrauer Pulverrauch, Pflastersplitter.
 *  Auto: größer, oranger Blitz, rollender rotoranger Ball, der länger brennt, schwarzer Ölrauch hoch hinauf, Blechfetzen.
 *  Bläher: kein Feuer – fahlgrüner Blitz, Gasball, olivgrüner Schwaden bleibt tief, keine Funken, Schleimfleck statt Brandfleck. */
interface Sorte {
  groesse: number;
  blitz: THREE.Color; blitzGroesse: number; blitzDauer: number;
  licht: number; lichtFarbe: THREE.Color; nachglut: number; nachglutDauer: number;
  feuer: THREE.Color; feuerZahl: number; feuerDauer: [number, number]; feuerGroesse: [number, number];
  rauch: THREE.Color; rauchZahl: number; rauchDauer: [number, number]; auftrieb: number;
  staub: THREE.Color; welle: number;
  funken: number; funkenTempo: number;
  glut: number; schleim: boolean;
}
const SORTEN: Record<'granate' | 'auto' | 'gift', Sorte> = {
  granate: {
    groesse: .95, blitz: new THREE.Color(0xfff0c8), blitzGroesse: 5.2, blitzDauer: .09,
    licht: 1, lichtFarbe: new THREE.Color(0xffc58a), nachglut: 34, nachglutDauer: .75,
    feuer: new THREE.Color(0xff7a1e), feuerZahl: 17, feuerDauer: [.4, .7], feuerGroesse: [2.6, 3.5],
    rauch: new THREE.Color(0x4a443d), rauchZahl: 56, rauchDauer: [6, 8.5], auftrieb: 1,
    staub: staubgrau, welle: 8.5, funken: 90, funkenTempo: 1.1, glut: 3.5, schleim: false,
  },
  auto: {
    groesse: 1.2, blitz: new THREE.Color(0xffb060), blitzGroesse: 6.8, blitzDauer: .12,
    licht: 1.1, lichtFarbe: new THREE.Color(0xff9a50), nachglut: 60, nachglutDauer: 1.4,
    feuer: new THREE.Color(0xff4e10), feuerZahl: 26, feuerDauer: [.75, 1.25], feuerGroesse: [3, 4.2],
    rauch: new THREE.Color(0x1d1a19), rauchZahl: 76, rauchDauer: [10, 14], auftrieb: 1.35,
    staub: new THREE.Color(0x857565), welle: 11, funken: 48, funkenTempo: .8, glut: 7, schleim: false,
  },
  gift: {
    groesse: .9, blitz: new THREE.Color(0xc9ef7a), blitzGroesse: 3.6, blitzDauer: .08,
    licht: .25, lichtFarbe: new THREE.Color(0xb8e070), nachglut: 0, nachglutDauer: .5,
    feuer: giftkern, feuerZahl: 15, feuerDauer: [.45, .8], feuerGroesse: [2.6, 3.4],
    rauch: giftschwaden, rauchZahl: 46, rauchDauer: [6, 9], auftrieb: .55,
    staub: giftstaub, welle: 6.5, funken: 0, funkenTempo: 0, glut: 0, schleim: true,
  },
};

export class Explosionen {
  readonly gruppe = new THREE.Group();
  wackeln: ((staerke: number) => void) | null = null;
  hoehe: ((x: number, z: number) => number) | null = null;
  /** Teilchenmenge je Explosion (Handy 0,5: halb so viele Rauch-/Feuer-/Glutteile und Trümmer – Überzeichnung kostet dort am meisten) */
  dichte = 1;
  /** Tageshelligkeit für die Schadensflecken an Wand und Boden (0..1); nachts leuchtet das Nachglühen stärker */
  set helligkeit(h: number) { zeichenHell.value = h; this.tag = h; }

  /** das eine Punktlicht (Handy: nimmt haupt.ts heraus) – Blitz, danach Nachglühen des Feuerballs */
  private licht = new THREE.PointLight(0xffc079, 0, 25);
  private tag = 1;
  private blitz = 0;
  private blitzDauer = .12;
  private blitzkraft = 0;
  private glut = 0;
  private glutDauer = 1;
  private glutkraft = 0;
  private zeit = 0;
  /** Bereiche: Rauch/Staub, Feuer, Funken/Blitz */
  private wolken = new Wolken([640, 160, 288]);
  /** Bodenzeichen: breite = Lebensdauer in s (Brandfleck 55, Schein 0,52, Druckwelle 0,42, Glut je Sorte) */
  private bodenzeichen = Array.from({ length: 96 }, () => new Schadenszeichen());
  private bodenNr = 0;
  private wandzeichen = Array.from({ length: 48 }, () => new Schadenszeichen());
  private zeichen = zeichenNetz(96 + 48);
  private wandNr = 0;
  private hauston = new THREE.Color();
  private farbe = new THREE.Color();
  /** gerade Plätze: flache Teile (Fassade, Blech, Glas, Platten) im Quadernetz, ungerade: Brocken im Steinnetz */
  private brocken = Array.from({ length: 640 }, () => new Brocken());
  private brockenNr = 0;
  private netze: THREE.InstancedMesh[];
  private modell = new THREE.Object3D();
  private zusaetzlich = Array.from({ length: 24 }, () => ({
    objekt: null as THREE.Object3D | null,
    schwung: new Schwung(),
    basis: new THREE.Quaternion(),
  }));
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private c = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private kasten = new THREE.Box3();
  private euler = new THREE.Euler();

  constructor() {
    // Lochraster blendet opake Instanzen aus, ohne sie transparent zu sortieren.
    const lochraster: THREE.Material['onBeforeCompile'] = shader => {
      shader.vertexShader = 'attribute float sicht; varying float deckung;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndeckung = sicht;');
      shader.fragmentShader = 'varying float deckung;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
        #include <alphatest_fragment>
        float raster = fract(dot(mod(gl_FragCoord.xy, 4.), vec2(.5, .25)) + floor(gl_FragCoord.x / 2.) * .0625);
        if (deckung <= raster) discard;
      `);
    };
    // 23.12.: zwei Trümmernetze statt vier (Quader für flache Teile, ein unregelmäßiger Stein für Brocken)
    const kapazitaet = this.brocken.length / 2;
    this.netze = Array.from({ length: 2 }, (_, i) => {
      const geo = i === 0 ? new THREE.BoxGeometry(1, 1, 1) : new THREE.DodecahedronGeometry(.63);
      const p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j), y = p.getY(j), z = p.getZ(j);
        p.setXYZ(j, x + .19 * y, y + .17 * z, z * (1 + x * .58));
      }
      geo.computeVertexNormals();
      if (i === 0) {
        const kanten = [1.32, 1.12, 1.24, 1.19, 1, 1.26];
        geo.setAttribute('color', new THREE.Float32BufferAttribute(
          kanten.flatMap(hell => Array<number>(12).fill(hell)), 3));
      }
      geo.setAttribute('sicht', new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet), 1).setUsage(THREE.DynamicDrawUsage));
      const material = new THREE.MeshStandardMaterial(i === 0 ? { roughness: .88, vertexColors: true } : { roughness: .94 });
      material.onBeforeCompile = lochraster;
      const netz = new THREE.InstancedMesh(geo, material, kapazitaet);
      netz.count = 0;
      netz.frustumCulled = false;
      netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      netz.setColorAt(0, this.farbe.set(1, 1, 1)); // Farbpuffer von Anfang an, sonst übersetzt die erste Explosion neu
      return netz;
    });
    // Zwei Trümmernetze, ein Wolkennetz, ein Zeichennetz: höchstens vier Zeichenaufrufe, egal wie viele Explosionen laufen.
    this.gruppe.add(...this.netze, this.wolken.netz, this.zeichen.netz, this.licht);
  }

  /** Lichtschein einer fliegenden Rakete: nutzt das eine feste Licht, solange kein Blitz und kein Nachglühen läuft */
  schein(ort: THREE.Vector3 | null): void {
    if (this.blitz > 0 || this.glut > 0 || !ort) return;
    this.licht.position.copy(ort); this.licht.distance = 9; this.licht.intensity = 6; this.licht.color.copy(lichtgelb);
  }

  /** alles Laufende sofort weg (nach dem Vorwärmen hinter dem Ladebildschirm: kein Brandfleck/keine Trümmer am Startpunkt) */
  leeren(): void {
    this.wolken.leeren();
    for (const b of this.brocken) b.alter = Infinity;
    for (const z of this.bodenzeichen) z.alter = Infinity;
    for (const z of this.wandzeichen) z.alter = Infinity;
    this.blitz = this.glut = 0; this.licht.intensity = 0;
  }

  /** 19.12. Abend: Staubstoß beim Stampfen des Riesen – kein Feuer, kein Blitz: flacher Staubring, der nach außen läuft,
   *  dazu ein paar Pflastersplitter */
  staubstoss(pos: THREE.Vector3, teile: THREE.Color[] = truemmerfarben): void {
    for (let i = 0, n = Math.round(28 * this.dichte); i < n; i++) {
      const winkel = i * 2.4 + zufall(0, .3);
      this.b.set(Math.cos(winkel), 0, Math.sin(winkel));
      this.a.copy(pos).addScaledVector(this.b, zufall(.4, 1.4));
      this.a.y = (this.hoehe?.(this.a.x, this.a.z) ?? pos.y) + zufall(.15, .45);
      this.wolken.setzen(0, this.a, 1, zufall(.9, 1.7), zufall(1.6, 2.6), staubgrau, zufall(0, .12)) // 19.12.: im Clip deckte der Staub das halbe Bild zu
        .v.copy(this.b).multiplyScalar(zufall(4.5, 7.5)).setY(zufall(.1, .5));
    }
    for (let i = 0, n = Math.round(22 * this.dichte); i < n; i++) if (!this.brockenSetzen(pos, zufall(.05, .14), teile[i % teile.length], 0, i % 3 === 0, false)) break;
  }

  explosion(pos: THREE.Vector3, staerke = 1, getroffen?: THREE.Object3D[], teile: THREE.Color[] = truemmerfarben, gift = false): void {
    const blech = teile !== truemmerfarben;
    if (!Number.isFinite(staerke) || staerke <= 0) return;
    const s = THREE.MathUtils.clamp(staerke, .15, 5);
    // Auto = Autoteile; Molotow und Granate/Rakete teilen sich die Granaten-Sorte (Molotow ist klein, s = 0,35)
    const sorte = SORTEN[gift ? 'gift' : teile === AUTOTEILE ? 'auto' : 'granate'];
    const massstab = Math.sqrt(s) * sorte.groesse;
    const boden = this.hoehe?.(pos.x, pos.z) ?? 0;
    this.wackeln?.(s);

    // 1. Blitz (0–0,12 s): Licht und ein heller Kern – höchstens 0,12 s, danach Nachglühen des Feuerballs
    this.licht.position.copy(pos);
    this.licht.distance = 22 * Math.sqrt(s);
    this.licht.color.copy(sorte.lichtFarbe);
    this.blitzDauer = sorte.blitzDauer + .03;
    this.blitz = this.blitzDauer;
    this.blitzkraft = 510 * s * sorte.licht;
    this.glutDauer = sorte.nachglutDauer;
    this.glut = this.glutDauer;
    this.glutkraft = sorte.nachglut * s;
    this.licht.intensity = this.blitzkraft;
    this.wolken.setzen(2, pos, 4, sorte.blitzGroesse * massstab, sorte.blitzDauer, sorte.blitz);

    // 2. Feuerball: Kern zuerst, Ränder zeitversetzt
    for (let i = 0, n = Math.round(sorte.feuerZahl * this.dichte); i < n; i++) {
      const winkel = i * 2.4;
      const radius = i === 0 ? 0 : zufall(.45, 1.4);
      this.a.copy(pos).addScaledVector(this.b.set(Math.cos(winkel)*radius,
        zufall(-.35, .9), Math.sin(winkel)*radius), massstab);
      this.wolken.setzen(1, this.a, 2, zufall(...sorte.feuerGroesse) * massstab, zufall(...sorte.feuerDauer), sorte.feuer, i === 0 ? 0 : zufall(0, .13))
        .v.set(Math.cos(winkel)*radius, zufall(.8, 2.4) * sorte.auftrieb, Math.sin(winkel)*radius).multiplyScalar(massstab);
    }
    // 3. Rauch: der Kopf steigt schneller als die darunter zeitversetzt aufquellende Säule.
    for (let i = 0, n = Math.round(sorte.rauchZahl * this.dichte); i < n; i++) {
      const kopf = i < sorte.rauchZahl * .45;
      const winkel = i * 2.4;
      const radius = kopf ? zufall(.7, 1.5) : zufall(.08, .68);
      this.a.copy(pos).addScaledVector(this.b.set(Math.cos(winkel)*radius,
        zufall(.05, 1.45), Math.sin(winkel)*radius), massstab);
      this.wolken.setzen(0, this.a, 0, (kopf ? zufall(3.2, 4.8) : zufall(2.3, 3.9)) * massstab,
        zufall(...sorte.rauchDauer), sorte.rauch, kopf ? zufall(.18, .64) : zufall(.25, 1.1))
        .v.set(.29 + Math.cos(winkel)*radius*.16, (kopf ? zufall(.57, .81) : zufall(.17, .57)) * sorte.auftrieb,
          -.13 + Math.sin(winkel)*radius*.16).multiplyScalar(massstab);
    }
    // 4. Druckwelle: heller Ring am Boden, dahinter Staub, der flach nach außen rollt
    this.zeichenSetzen(pos, sorte.welle * massstab, 3);
    for (let i = 0, n = Math.round(32 * this.dichte); i < n; i++) {
      const winkel = i * 2.4;
      this.b.set(Math.cos(winkel), 0, Math.sin(winkel));
      this.a.copy(pos).addScaledVector(this.b, zufall(.8, 2.4) * massstab);
      this.a.y = (this.hoehe?.(this.a.x, this.a.z) ?? boden) + zufall(.29, .64) * massstab;
      this.wolken.setzen(0, this.a, 1, zufall(2.2, 3.9) * massstab, zufall(4, 6.5), sorte.staub, zufall(.05, .3))
        .v.copy(this.b).multiplyScalar(zufall(3, 5.5) * massstab).setY(zufall(.09, .41));
    }
    // 5. Funken: Streifen in Flugrichtung, einige ziehen eine dünne Rauchspur
    for (let i = 0, n = Math.round(sorte.funken * this.dichte); i < n; i++) {
      this.b.set(zufall(-13, 13), zufall(2, 15), zufall(-13, 13)).multiplyScalar(massstab * sorte.funkenTempo);
      const dauer = zufall(.27, 1.06);
      this.wolken.setzen(2, pos, 3, zufall(.05, .14) * massstab, dauer, funkenfarbe).v.copy(this.b);
      if (i >= 14) continue;
      for (let j = 1; j <= 6; j++) {
        const zeit = dauer * j / 7;
        this.a.copy(pos).addScaledVector(this.b, zeit);
        this.a.y -= 7 * zeit * zeit;
        if (this.a.y <= (this.hoehe?.(this.a.x, this.a.z) ?? 0)) break;
        this.wolken.setzen(0, this.a, 0, zufall(.20, .40) * massstab, zufall(.65, 1.2), sorte.rauch, zeit)
          .v.set(.24, .38, -.12);
      }
    }
    // 6. Trümmer: die großen staubt es beim Aufprall
    for (let i = 0, n = Math.round(92 * this.dichte); i < n; i++) {
      const art = i % teile.length;
      const flach = blech ? art !== 2 : art >= 2;
      const b = this.brockenSetzen(pos, zufall(.09, .43) * massstab * (blech ? .85 : 1), teile[art], 0, flach, false);
      if (!b) break;
      if (blech) { b.groesse.z *= art === 2 ? .45 : .12; if (art === 0 || art === 5) b.groesse.x *= 1.6; } // Blechfetzen flach und länglich, Reifenstücke dicker
      else if (art >= 2) b.groesse.z *= .24;
      b.staub = !gift && b.groesse.y > .2;
      b.v.set(zufall(-12, 12), zufall(2, 14), zufall(-12, 12)).multiplyScalar(massstab);
    }
    // 7. Fleck: Brandfleck mit kurz glimmender Glut (Bläher: Schleimfleck), Feuerschein am Boden
    this.zeichenSetzen(pos, 5.4 * massstab, sorte.schleim ? 5 : 0);
    this.zeichenSetzen(pos, 7 * massstab, 1);
    if (sorte.glut > 0) this.zeichenSetzen(pos, 3.4 * massstab, 4, sorte.glut);
    for (const objekt of getroffen ?? []) {
      const platz = this.zusaetzlich.find(e => e.objekt === objekt) ?? this.zusaetzlich.find(e => !e.objekt);
      if (!platz) break;
      platz.objekt = objekt;
      objekt.getWorldPosition(this.a);
      objekt.getWorldQuaternion(platz.basis);
      this.kasten.setFromObject(objekt).getSize(this.b);
      platz.schwung.starten(this.a, Math.max(.15, this.b.y * .5));
      this.b.subVectors(this.a, pos).setY(0);
      if (this.b.lengthSq() < .001) this.b.set(.7, 0, 1);
      platz.schwung.v.copy(this.b.normalize().multiplyScalar(5 * Math.sqrt(s))).setY(9 * Math.sqrt(s));
      platz.schwung.dreh.multiplyScalar(.6);
    }
  }

  fassadeBrechen(mitte: THREE.Vector3, normale: THREE.Vector3, breite: number, hoehe: number, farbe: THREE.ColorRepresentation): void {
    if (!Number.isFinite(breite) || !Number.isFinite(hoehe) || breite <= 0 || hoehe <= 0) return;
    this.a.copy(normale).setY(0);
    if (this.a.lengthSq() === 0) this.a.set(0, 0, 1);
    this.a.normalize();
    this.b.crossVectors(oben, this.a);

    const spalten = THREE.MathUtils.clamp(Math.ceil(breite / .75), 3, 10);
    const reihen = THREE.MathUtils.clamp(Math.ceil(hoehe / .62), 3, 10);
    const dx = breite / spalten, dy = hoehe / reihen;
    const ton = this.hauston.set(farbe);
    const winkel = Math.atan2(this.a.x, this.a.z);
    this.q.setFromAxisAngle(oben, winkel);
    const schonBeschaedigt = this.wandzeichen.some(z => z.pos.distanceToSquared(mitte) < .0025
      && Math.cos(z.winkel - winkel) > .999 && z.breite === breite && z.groesse === hoehe);
    if (!schonBeschaedigt) {
      const z = this.wandzeichen[this.wandNr++ % this.wandzeichen.length];
      z.pos.copy(mitte).addScaledVector(this.a, .016);
      z.winkel = winkel;
      z.breite = breite;
      z.groesse = hoehe;
      z.alter = 0;
    }
    for (let y = 0; y < reihen; y++) {
      for (let x = 0; x < spalten; x++) {
        const quer = (x + .5 - spalten / 2) * dx;
        const senkrecht = hoehe / 2 - (y + .5) * dy;
        if (Math.hypot(quer / breite, senkrecht / hoehe) > zufall(.39, .51)) continue;
        this.c.copy(mitte).addScaledVector(this.b, quer + zufall(-.2,.2)*dx).addScaledVector(this.a, .09);
        this.c.y += senkrecht;
        const scheibe = Math.random() < .13;
        const warten = y / (reihen - 1) * 2.35 + zufall(0, .15);
        const b = this.brockenSetzen(this.c, Math.min(dx, dy), scheibe ? fensterglas : ton, warten, true, true);
        if (!b) continue;
        const dicke = Math.min(dx, dy) * (scheibe ? .07 : zufall(.21, .53));
        b.groesse.set(dx * zufall(.32, .94), dy * zufall(.37, .98), dicke);
        b.radius = Math.min(b.groesse.x, b.groesse.y) * .37;
        b.basis.copy(this.q);
        b.staub = !scheibe;
        b.v.copy(this.a).multiplyScalar(zufall(1.1, 3.6)).addScaledVector(this.b, zufall(-1.3, 1.3));
        b.v.y = zufall(-.95, .6);
      }
    }
    for (let i = 0; i < 30; i++) {
      this.c.copy(mitte).addScaledVector(this.b, zufall(-.49, .49) * breite).addScaledVector(this.a, zufall(.15, 1.3));
      this.c.y = (this.hoehe?.(this.c.x, this.c.z) ?? 0) + zufall(.23, .62);
      this.wolken.setzen(0, this.c, 1, zufall(1.6, 3.6), zufall(5, 8), ton, zufall(.54, 2.9))
        .v.copy(this.a).multiplyScalar(zufall(1.3, 3.6)).addScaledVector(this.b, zufall(-1.4, 1.4)).setY(zufall(.08, .36));
    }
    this.wackeln?.(.35);
  }

  /** flach: Quadernetz (gerade Plätze), sonst Steinnetz; fassade: Platz, der länger hält (Fassaden fallen zeitversetzt) */
  private brockenSetzen(pos: THREE.Vector3, groesse: number, farbe: THREE.Color, warten: number, flach: boolean, fassade: boolean) {
    for (let i = 0; i < this.brocken.length; i++) {
      const nr = this.brockenNr++ % this.brocken.length;
      const b = this.brocken[nr];
      if ((nr % 2 === 0) !== flach || b.alter < 22) continue;
      b.starten(pos, groesse * .49);
      b.groesse.set(groesse * zufall(.7, 1.4), groesse, groesse * zufall(.55, 1.35));
      b.farbe.copy(farbe).multiplyScalar(zufall(.72, 1.12));
      b.basis.identity();
      b.alter = 0;
      b.warten = warten;
      b.staub = fassade;
      b.fassade = fassade;
      return b;
    }
  }

  private zeichenSetzen(pos: THREE.Vector3, groesse: number, art: number, dauer = 0) {
    const z = this.bodenzeichen[this.bodenNr++ % this.bodenzeichen.length];
    z.pos.copy(pos);
    z.pos.y = (this.hoehe?.(pos.x, pos.z) ?? 0) + (art === 0 || art === 5 ? .014 : art === 4 ? .022 : .035);
    z.alter = 0;
    z.groesse = groesse;
    z.art = art;
    z.breite = dauer || (art === 1 ? .52 : art === 3 ? .42 : 55);
    z.winkel = zufall(0, 6.283);
  }

  aktualisieren(dt: number): void {
    if (!Number.isFinite(dt) || dt < 0) return;
    const physik = Math.min(dt, .15);
    const schritte = Math.max(1, Math.ceil(physik * 90));
    const tick = physik / schritte;
    this.zeit += dt;
    zeichenZeit.value = this.zeit % 1000;
    this.blitz = Math.max(0, this.blitz - dt);
    this.glut = Math.max(0, this.glut - dt);
    // Licht: Blitz fällt in 0,12–0,15 s quadratisch ab; danach flackert das Nachglühen des Feuerballs (nachts stärker, Tag kaum sichtbar)
    const nacht = 1 - THREE.MathUtils.clamp((this.tag - .22) / .78, 0, 1);
    const rest = this.glut / this.glutDauer;
    this.licht.intensity = this.blitzkraft * (this.blitz / this.blitzDauer) ** 2
      + (this.glut > 0 ? this.glutkraft * (.35 + .65 * nacht) * rest * rest * (.82 + .18 * Math.sin(this.zeit * 37) * Math.sin(this.zeit * 23)) : 0);

    for (const netz of this.netze) netz.count = 0;
    const m = this.modell;
    for (let i = 0; i < this.brocken.length; i++) {
      const b = this.brocken[i];
      if (b.alter >= 22) continue;
      b.alter += dt;
      if (b.alter >= 22) continue;
      if (b.alter < b.warten) continue;
      const bewegung = Math.min(physik, b.alter - b.warten);
      for (let j = 0; j < schritte && !b.liegt && bewegung > 0; j++) {
        if (b.schritt(bewegung / schritte, this.hoehe) && b.staub) {
          // Aufprall: Fassadenstücke werfen eine Staubwolke in Hausfarbe, Explosionstrümmer einen kleinen Staubstoß
          this.a.copy(b.pos);
          if (b.fassade) this.wolken.setzen(0, this.a, 1, zufall(.75, 1.55), zufall(6, 8), b.farbe)
            .v.set(b.v.x * .62 + .32, zufall(.28, .53), b.v.z * .62);
          else this.wolken.setzen(0, this.a, 1, zufall(.45, .85) * (1 + b.groesse.y), zufall(1.3, 2.1), staubgrau)
            .v.set(b.v.x * .4, zufall(.35, .7), b.v.z * .4);
          b.staub = false;
        }
      }
      m.position.copy(b.pos);
      m.quaternion.copy(b.basis).multiply(this.q.setFromEuler(this.euler.setFromVector3(b.winkel)));
      m.scale.copy(b.groesse);
      m.updateMatrix();
      const netz = this.netze[i % 2];
      netz.setMatrixAt(netz.count, m.matrix);
      netz.setColorAt(netz.count, b.farbe);
      (netz.geometry.getAttribute('sicht') as THREE.InstancedBufferAttribute)
        .setX(netz.count++, 1 - THREE.MathUtils.smoothstep(b.alter, 20, 22));
    }
    for (const netz of this.netze) {
      netz.visible = netz.count > 0;
      if (netz.count) {
        netz.instanceMatrix.needsUpdate = true;
        if (netz.instanceColor) netz.instanceColor.needsUpdate = true;
        netz.geometry.getAttribute('sicht').needsUpdate = true;
      }
    }

    for (const eintrag of this.zusaetzlich) {
      const { objekt, schwung, basis } = eintrag;
      if (!objekt) continue;
      for (let j = 0; j < schritte && !schwung.liegt; j++) schwung.schritt(tick, this.hoehe);
      this.a.copy(schwung.pos);
      this.q.setFromEuler(this.euler.setFromVector3(schwung.winkel)).multiply(basis);
      if (objekt.parent) {
        objekt.parent.worldToLocal(this.a);
        this.q.premultiply(objekt.parent.getWorldQuaternion(this.modell.quaternion).invert());
      }
      objekt.position.copy(this.a);
      objekt.quaternion.copy(this.q);
      if (schwung.liegt) eintrag.objekt = null;
    }

    const { netz, daten } = this.zeichen;
    netz.count = 0;
    for (const z of this.bodenzeichen) {
      z.alter += dt;
      const dauer = z.breite;
      if (!(z.alter < dauer)) continue;
      const t = z.alter / dauer;
      m.position.copy(z.pos);
      m.rotation.set(-Math.PI / 2, 0, z.winkel);
      const wachsen = z.art === 1 ? .48 + .52 * t : z.art === 3 ? .25 + .75 * Math.sqrt(t) : 1;
      m.scale.setScalar(z.groesse * wachsen);
      m.updateMatrix();
      netz.setMatrixAt(netz.count, m.matrix);
      const wert = z.art === 1 || z.art === 3 ? t : z.art === 4 ? (1 - t) * (1 - t) : 1 - THREE.MathUtils.smoothstep(t, .7, 1);
      daten.setXYZ(netz.count++, wert, z.art, z.pos.x + z.pos.z);
    }
    for (const z of this.wandzeichen) {
      if (!Number.isFinite(z.alter)) continue;
      z.alter = Math.min(2.5, z.alter + dt);
      m.position.copy(z.pos);
      m.rotation.set(0, z.winkel, 0);
      m.scale.set(z.breite, z.groesse, 1);
      m.updateMatrix();
      netz.setMatrixAt(netz.count, m.matrix);
      daten.setXYZ(netz.count++, z.alter / 2.5 * 2.2 - 1.05, 2, z.pos.x + z.pos.z);
    }
    netz.visible = netz.count > 0;
    if (netz.count) netz.instanceMatrix.needsUpdate = daten.needsUpdate = true;

    this.wolken.aktualisieren(dt, this.hoehe);
  }
}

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

class Wolken {
  readonly teile: Wolke[];
  readonly netz: THREE.Mesh;
  private daten: THREE.InstancedBufferAttribute;
  private ort: THREE.InstancedBufferAttribute;
  private farben: THREE.InstancedBufferAttribute;
  private naechste = 0;

  constructor(zahl: number, additiv: boolean) {
    this.teile = Array.from({ length: zahl }, () => new Wolke());
    const geo = billboardGeometrie();
    this.daten = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.ort = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.farben = new THREE.InstancedBufferAttribute(new Float32Array(zahl * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('daten', this.daten).setAttribute('ort', this.ort).setAttribute('ton', this.farben);
    geo.instanceCount = 0;
    this.netz = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        attribute vec3 ort, ton;
        attribute vec4 daten;
        varying vec4 d;
        varying vec3 farbe;
        varying vec2 p;
        void main() {
          d = daten;
          farbe = ton;
          p = position.xy * 2.;
          vec4 blick = modelViewMatrix * vec4(ort, 1.);
          blick.xy += position.xy * d.x * vec2(d.w == 1. ? 1.65 : 1., d.w == 1. ? .62 : 1.);
          gl_Position = projectionMatrix * blick;
        }`,
      fragmentShader: `
        varying vec4 d;
        varying vec3 farbe;
        varying vec2 p;
        ${rauschen}
        void main() {
          float t = d.y;
          float n = noise(p*3.4 + d.z + vec2(0., t)) * .58
                  + noise(p*9. + d.z - t*1.6) * .30 + noise(p*21. - d.z)*.12;
          float r = length(p) + (n-.5)*.62;
          float form = 1. - smoothstep(.25, .98, r);
          vec3 rgb = farbe;
          float alpha;
          if (d.w < 2.) {
            rgb *= mix(.5, 1.35, n) * (1. - .32*p.y);
            alpha = form * (.55 + n*.45) * smoothstep(0., .065, t)
                  * (1.-smoothstep(.48, 1., t));
          } else if (d.w == 2.) {
            float hitze = 1.-r - t*.87 + (n-.5)*.43;
            rgb = mix(vec3(.085, .009, .004), farbe, smoothstep(.03, .47, hitze));
            rgb = mix(rgb, vec3(1., .93, .57), smoothstep(.38, .79, hitze));
            alpha = (1.-smoothstep(.53, .98, r)) * (1.-smoothstep(.38, 1., t));
          } else {
            rgb = mix(farbe, vec3(1., .86, .32), form * (1.-t));
            alpha = form * (1.-t);
          }
          gl_FragColor = vec4(rgb, alpha * (1.-smoothstep(.85, 1., length(p))));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.netz.frustumCulled = false;
    this.netz.renderOrder = additiv ? 3 : 2;
  }

  setzen(pos: THREE.Vector3, art: number, groesse: number, dauer: number, farbe: THREE.Color, warten = 0) {
    const w = this.teile[this.naechste];
    this.naechste = (this.naechste + 1) % this.teile.length;
    w.pos.copy(pos);
    w.farbe.copy(farbe);
    w.groesse = groesse;
    w.dauer = dauer;
    w.art = art;
    w.alter = -warten;
    w.saat = zufall(0, 60);
    return w;
  }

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
      if (w.art === 3) w.v.y -= 14 * schritt;
      const mass = w.art < 2 ? .48 + 1.18 * Math.sqrt(t)
        : w.art === 2 ? .40 + .76 * Math.sqrt(t) : 1 - .75 * t;
      this.ort.setXYZ(n, w.pos.x, w.pos.y, w.pos.z);
      this.farben.setXYZ(n, w.farbe.r, w.farbe.g, w.farbe.b);
      this.daten.setXYZW(n++, w.groesse * mass, t, w.saat, w.art);
    }
    (this.netz.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.netz.visible = n > 0;
    if (n) this.ort.needsUpdate = this.farben.needsUpdate = this.daten.needsUpdate = true;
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
function zeichenNetz() {
  const geo = billboardGeometrie();
  const daten = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('daten', daten);
  const netz = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uHell: zeichenHell },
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
      uniform float uHell;
      ${rauschen}
      void main() {
        float n = noise(p*5. + d.z)*.65 + noise(p*15.)*.35;
        float r = length(p);
        if (d.y > 1.5) {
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
        } else if (d.y > .5) {
          float schein = (1.-smoothstep(0.,.94,r+(n-.5)*.28)) * (1.-d.x);
          gl_FragColor = vec4(1., .48+.26*schein, .13, schein*.78);
        } else {
          float form = 1.-smoothstep(.28,.92,r+(n-.5)*.45);
          gl_FragColor = vec4(.065,.043,.028,form*d.x*(.52+n*.38));
        }
      }`,
  }), 48);
  netz.count = 0;
  netz.frustumCulled = false;
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.renderOrder = 1;
  return { netz, daten };
}

const rauchgrau = new THREE.Color(0x322c29);
const feuerfarbe = new THREE.Color(0xff6313);
const funkenfarbe = new THREE.Color(0xffa43d);
const truemmerfarben = [0x93908a, 0x9f4e3b, 0x353b3e, 0xb9d8e1].map(farbe => new THREE.Color(farbe));
/** Auto (12.12. spät): roter Lack, verkohltes Blech, Reifen, Glas, Chrom – Teile flach wie Blech */
export const AUTOTEILE = [0x8e1f17, 0x2a2b2c, 0x141414, 0xb9d8e1, 0x8f9396, 0x5a1a14].map(farbe => new THREE.Color(farbe));
const fensterglas = new THREE.Color(0x33444d);
const staubgrau = new THREE.Color(0x978577);
// Bläher (13.12.): faulige Gaswolke statt Feuer – gelbgrüner Kern, olivgrüner Schwaden, schmutziger Staub
const giftkern = new THREE.Color(0x9fd23a), giftschwaden = new THREE.Color(0x4d5a22), giftstaub = new THREE.Color(0x7a7a4a);

export class Explosionen {
  readonly gruppe = new THREE.Group();
  wackeln: ((staerke: number) => void) | null = null;
  hoehe: ((x: number, z: number) => number) | null = null;
  /** Teilchenmenge je Explosion (Handy 0,5: halb so viele Rauch-/Feuer-/Glutteile und Trümmer – Überzeichnung kostet dort am meisten) */
  dichte = 1;
  /** Tageshelligkeit für die Schadensflecken an Wand und Boden (0..1) */
  set helligkeit(h: number) { zeichenHell.value = h; }

  private licht = new THREE.PointLight(0xffc079, 0, 25);
  private blitz = 0;
  private blitzkraft = 0;
  private rauch = new Wolken(640, false);
  private feuer = new Wolken(128, false);
  private glut = new Wolken(256, true);
  private bodenzeichen = Array.from({ length: 48 }, () => new Schadenszeichen());
  private boden = zeichenNetz();
  private bodenNr = 0;
  private wandzeichen = Array.from({ length: 48 }, () => new Schadenszeichen());
  private wand = zeichenNetz();
  private wandNr = 0;
  private hauston = new THREE.Color();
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
    const material = new THREE.MeshStandardMaterial({ roughness: .94 });
    // Lochraster blendet opake Instanzen aus, ohne sie transparent zu sortieren.
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float sicht; varying float deckung;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ndeckung = sicht;');
      shader.fragmentShader = 'varying float deckung;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', `
        #include <alphatest_fragment>
        float raster = fract(dot(mod(gl_FragCoord.xy, 4.), vec2(.5, .25)) + floor(gl_FragCoord.x / 2.) * .0625);
        if (deckung <= raster) discard;
      `);
    };
    const kapazitaet = this.brocken.length / 4;
    this.netze = Array.from({ length: 4 }, (_, i) => {
      const geo = i === 0 ? new THREE.BoxGeometry(1, 1, 1)
        : i === 1 ? new THREE.DodecahedronGeometry(.63)
          : i === 2 ? new THREE.IcosahedronGeometry(.64) : new THREE.BoxGeometry(1, 1, 1);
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
      const brockenMaterial = i === 0 ? new THREE.MeshStandardMaterial({ roughness: .88, vertexColors: true }) : material;
      brockenMaterial.onBeforeCompile = material.onBeforeCompile;
      const netz = new THREE.InstancedMesh(geo, brockenMaterial, kapazitaet);
      netz.count = 0;
      netz.frustumCulled = false;
      netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return netz;
    });
    this.feuer.netz.renderOrder = 2.5;
    // Vier Tr?mmerformen, drei Partikelnetze und zwei Decal-Netze.
    this.gruppe.add(...this.netze, this.rauch.netz, this.feuer.netz, this.glut.netz, this.boden.netz, this.wand.netz, this.licht);
  }

  /** Lichtschein einer fliegenden Rakete: nutzt das eine feste Licht, solange kein Blitz läuft */
  schein(ort: THREE.Vector3 | null): void {
    if (this.blitz > 0 || !ort) return;
    this.licht.position.copy(ort); this.licht.distance = 9; this.licht.intensity = 6;
  }

  /** alles Laufende sofort weg (nach dem Vorwärmen hinter dem Ladebildschirm: kein Brandfleck/keine Trümmer am Startpunkt) */
  leeren(): void {
    for (const w of [this.rauch, this.feuer, this.glut]) for (const t of w.teile) t.alter = Infinity;
    for (const b of this.brocken) b.alter = Infinity;
    for (const z of this.bodenzeichen) z.alter = Infinity;
    for (const z of this.wandzeichen) z.alter = Infinity;
    this.blitz = 0; this.licht.intensity = 0;
  }

  /** 19.12. Abend: Staubstoß beim Stampfen des Riesen – kein Feuer, kein Blitz: flacher Staubring, der nach außen läuft,
   *  dazu ein paar Pflastersplitter */
  staubstoss(pos: THREE.Vector3, teile: THREE.Color[] = truemmerfarben): void {
    for (let i = 0, n = Math.round(28 * this.dichte); i < n; i++) {
      const winkel = i * 2.4 + zufall(0, .3);
      this.b.set(Math.cos(winkel), 0, Math.sin(winkel));
      this.a.copy(pos).addScaledVector(this.b, zufall(.4, 1.4));
      this.a.y = (this.hoehe?.(this.a.x, this.a.z) ?? pos.y) + zufall(.15, .45);
      this.rauch.setzen(this.a, 1, zufall(.9, 1.7), zufall(1.6, 2.6), staubgrau, zufall(0, .12)) // 19.12.: im Clip deckte der Staub das halbe Bild zu
        .v.copy(this.b).multiplyScalar(zufall(4.5, 7.5)).setY(zufall(.1, .5));
    }
    for (let i = 0, n = Math.round(22 * this.dichte); i < n; i++) if (!this.brockenSetzen(pos, zufall(.05, .14), teile[i % teile.length], 0, false)) break;
  }

  explosion(pos: THREE.Vector3, staerke = 1, getroffen?: THREE.Object3D[], teile: THREE.Color[] = truemmerfarben, gift = false): void {
    const blech = teile !== truemmerfarben;
    if (!Number.isFinite(staerke) || staerke <= 0) return;
    const s = THREE.MathUtils.clamp(staerke, .15, 5);
    this.licht.position.copy(pos);
    this.licht.distance = 22 * Math.sqrt(s);
    this.blitz = .18;
    this.blitzkraft = 510 * s * (gift ? 0.25 : 1);
    this.licht.intensity = this.blitzkraft;
    this.wackeln?.(s);

    const massstab = Math.sqrt(s);
    for (let i = 0, n = Math.round(19 * this.dichte); i < n; i++) {
      const winkel = i * 2.4;
      const radius = i === 0 ? 0 : zufall(.45, 1.4);
      this.a.copy(pos).addScaledVector(this.b.set(Math.cos(winkel)*radius,
        zufall(-.35, .9), Math.sin(winkel)*radius), massstab);
      this.feuer.setzen(this.a, 2, zufall(2.8, 3.8) * massstab, zufall(.52, .87), gift ? giftkern : feuerfarbe, zufall(0, .13))
        .v.set(Math.cos(winkel)*radius, zufall(.8, 2.4), Math.sin(winkel)*radius).multiplyScalar(massstab);
    }
    // Der Kopf steigt schneller als die darunter zeitversetzt aufquellende S?ule.
    for (let i = 0, n = Math.round(66 * this.dichte); i < n; i++) {
      const kopf = i < 30;
      const winkel = i * 2.4;
      const radius = kopf ? zufall(.7, 1.5) : zufall(.08, .68);
      this.a.copy(pos).addScaledVector(this.b.set(Math.cos(winkel)*radius,
        zufall(.05, 1.45), Math.sin(winkel)*radius), massstab);
      this.rauch.setzen(this.a, 0, (kopf ? zufall(3.2, 4.8) : zufall(2.3, 3.9)) * massstab,
        zufall(8, 11), gift ? giftschwaden : rauchgrau, kopf ? zufall(.18, .64) : zufall(.25, 1.1))
        .v.set(.29 + Math.cos(winkel)*radius*.16, kopf ? zufall(.57, .81) : zufall(.17, .57),
          -.13 + Math.sin(winkel)*radius*.16).multiplyScalar(massstab);
    }
    for (let i = 0, n = Math.round(32 * this.dichte); i < n; i++) {
      const winkel = i * 2.4;
      this.b.set(Math.cos(winkel), 0, Math.sin(winkel));
      this.a.copy(pos).addScaledVector(this.b, zufall(.8, 2.4) * massstab);
      this.a.y = (this.hoehe?.(this.a.x, this.a.z) ?? 0) + zufall(.29, .64) * massstab;
      this.rauch.setzen(this.a, 1, zufall(2.4, 4.3) * massstab, zufall(4, 7), gift ? giftstaub : staubgrau, zufall(.09, .43))
        .v.copy(this.b).multiplyScalar(zufall(2.5, 5) * massstab).setY(zufall(.09, .41));
    }
    for (let i = 0, n = Math.round((gift ? 0 : 78) * this.dichte); i < n; i++) {
      this.b.set(zufall(-13, 13), zufall(2, 15), zufall(-13, 13)).multiplyScalar(massstab);
      const dauer = zufall(.27, 1.06);
      this.glut.setzen(pos, 3, zufall(.07, .23) * massstab, dauer, funkenfarbe).v.copy(this.b);
      if (i >= 14) continue;
      for (let j = 1; j <= 6; j++) {
        const zeit = dauer * j / 7;
        this.a.copy(pos).addScaledVector(this.b, zeit);
        this.a.y -= 7 * zeit * zeit;
        if (this.a.y <= (this.hoehe?.(this.a.x, this.a.z) ?? 0)) break;
        this.rauch.setzen(this.a, 0, zufall(.20, .40) * massstab, zufall(.65, 1.2), rauchgrau, zeit)
          .v.set(.24, .38, -.12);
      }
    }
    for (let i = 0, n = Math.round(92 * this.dichte); i < n; i++) {
      const art = i % teile.length;
      const b = this.brockenSetzen(pos, zufall(.09, .43) * massstab * (blech ? .85 : 1), teile[art], 0, false);
      if (!b) break;
      if (blech) { b.groesse.z *= art === 2 ? .45 : .12; if (art === 0 || art === 5) b.groesse.x *= 1.6; } // Blechfetzen flach und länglich, Reifenstücke dicker
      else if (art >= 2) b.groesse.z *= .24;
      b.v.set(zufall(-12, 12), zufall(2, 14), zufall(-12, 12)).multiplyScalar(massstab);
    }
    this.zeichenSetzen(pos, 5.4 * massstab, 0);
    this.zeichenSetzen(pos, 7 * massstab, 1);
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
        const b = this.brockenSetzen(this.c, Math.min(dx, dy), scheibe ? fensterglas : ton, warten, true);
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
      this.rauch.setzen(this.c, 1, zufall(1.6, 3.6), zufall(5, 8), ton, zufall(.54, 2.9))
        .v.copy(this.a).multiplyScalar(zufall(1.3, 3.6)).addScaledVector(this.b, zufall(-1.4, 1.4)).setY(zufall(.08, .36));
    }
    this.wackeln?.(.35);
  }

  private brockenSetzen(pos: THREE.Vector3, groesse: number, farbe: THREE.Color, warten: number, staub: boolean) {
    // Fassadenbrocken verwenden Quader mit aufgehellten Bruchfl?chen.
    for (let i = 0; i < this.brocken.length; i++) {
      const nr = this.brockenNr++ % this.brocken.length;
      const b = this.brocken[nr];
      if ((nr % 4 === 0) !== staub || b.alter < 22) continue;
      b.starten(pos, groesse * .49);
      b.groesse.set(groesse * zufall(.7, 1.4), groesse, groesse * zufall(.55, 1.35));
      b.farbe.copy(farbe).multiplyScalar(zufall(.72, 1.12));
      b.basis.identity();
      b.alter = 0;
      b.warten = warten;
      b.staub = staub;
      return b;
    }
  }

  private zeichenSetzen(pos: THREE.Vector3, groesse: number, art: number) {
    const z = this.bodenzeichen[this.bodenNr++ % this.bodenzeichen.length];
    z.pos.copy(pos);
    z.pos.y = (this.hoehe?.(pos.x, pos.z) ?? 0) + (art ? .035 : .014);
    z.alter = 0;
    z.groesse = groesse;
    z.art = art;
  }

  aktualisieren(dt: number): void {
    if (!Number.isFinite(dt) || dt < 0) return;
    const physik = Math.min(dt, .15);
    const schritte = Math.max(1, Math.ceil(physik * 90));
    const tick = physik / schritte;
    this.blitz = Math.max(0, this.blitz - dt);
    this.licht.intensity = this.blitzkraft * (this.blitz / .18) ** 2;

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
          this.a.copy(b.pos);
          this.rauch.setzen(this.a, 1, zufall(.75, 1.55), zufall(6, 8), b.farbe)
            .v.set(b.v.x * .62 + .32, zufall(.28, .53), b.v.z * .62);
          b.staub = false;
        }
      }
      m.position.copy(b.pos);
      m.quaternion.copy(b.basis).multiply(this.q.setFromEuler(this.euler.setFromVector3(b.winkel)));
      m.scale.copy(b.groesse);
      m.updateMatrix();
      const netz = this.netze[i % 4];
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

    const { netz, daten } = this.boden;
    netz.count = 0;
    for (const z of this.bodenzeichen) {
      z.alter += dt;
      const dauer = z.art ? .52 : 55;
      if (z.alter >= dauer) continue;
      const t = z.alter / dauer;
      m.position.copy(z.pos);
      m.rotation.set(-Math.PI / 2, 0, 0);
      m.scale.setScalar(z.groesse * (z.art ? .48 + .52 * t : 1));
      m.updateMatrix();
      netz.setMatrixAt(netz.count, m.matrix);
      daten.setXYZ(netz.count++, z.art ? t : 1 - THREE.MathUtils.smoothstep(t, .7, 1), z.art, z.pos.x + z.pos.z);
    }
    netz.visible = netz.count > 0;
    if (netz.count) netz.instanceMatrix.needsUpdate = daten.needsUpdate = true;
    const wand = this.wand;
    wand.netz.count = 0;
    for (const z of this.wandzeichen) {
      if (!Number.isFinite(z.alter)) continue;
      z.alter = Math.min(2.5, z.alter + dt);
      m.position.copy(z.pos);
      m.rotation.set(0, z.winkel, 0);
      m.scale.set(z.breite, z.groesse, 1);
      m.updateMatrix();
      wand.netz.setMatrixAt(wand.netz.count, m.matrix);
      wand.daten.setXYZ(wand.netz.count++, z.alter / 2.5 * 2.2 - 1.05, 2, z.pos.x + z.pos.z);
    }
    wand.netz.visible = wand.netz.count > 0;
    if (wand.netz.count) wand.netz.instanceMatrix.needsUpdate = wand.daten.needsUpdate = true;

    this.feuer.aktualisieren(dt, this.hoehe);
    this.rauch.aktualisieren(dt, this.hoehe);
    this.glut.aktualisieren(dt, this.hoehe);
  }
}


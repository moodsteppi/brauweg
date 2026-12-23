// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/stimmung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
﻿import * as THREE from 'three';

const rauschen = /* glsl */ `
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
  }
  float wolke(vec2 p) {
    return .57*noise(p) + .28*noise(p*2.03) + .15*noise(p*4.11);
  }
`;

const flamme = /* glsl */ `
  float y = uvTeil.y;
  vec2 p = vec2(uvTeil.x*4.0, y*4.3-zeit*3.1) + keim;
  float n = wolke(p);
  float schlank = mix(.36,.028,pow(y,.76));
  float biege = y*(noise(vec2(y*2.1-zeit*2.3,keim))-.42)*.65;
  float abstand = abs(uvTeil.x-.5-biege)+(n-.5)*.24;
  float deckung = 1.0-smoothstep(schlank*.52,schlank+.045,abstand);
  float spitze = 1.0-smoothstep(.64,.99,y+(n-.5)*.36);
  float kern = (1.0-smoothstep(0.0,schlank*.87,abstand))*pow(1.0-y,.49);
  vec3 farbe = mix(vec3(1.0,.068,.003),vec3(1.0,.47,.026),smoothstep(.05,.46,kern+n*.22));
  farbe = mix(farbe,vec3(1.0,.93,.62),smoothstep(.43,.86,kern));
  gl_FragColor = vec4(farbe,deckung*spitze*smoothstep(0.0,.12,y)*kraft*mix(.89,1.0,nacht));
`;

const rauch = /* glsl */ `
  vec2 p = uvTeil-.5;
  float n = wolke(uvTeil*5.2+vec2(keim,keim*.47)-vec2(.09,.18)*zeit);
  float rand = 1.0-smoothstep(.18,.5,length(p)+(n-.54)*.28);
  vec3 russ = mix(vec3(.012,.008,.006),vec3(.135,.119,.105),kraft*.82+n*.18);
  russ *= mix(1.0,.55,nacht);
  // am Tag von der Sonne beleuchtet: grauer statt fast schwarz (sonst schimmert der blaue Himmel durch und der Rauch wirkt bläulich)
  // 13.12. spät: .34 war vor hellen Fassaden unsichtbar (nur vor Himmel ein Fleck) – mittelgrau und tagsüber etwas dichter
  russ = mix(russ, vec3(.15,.142,.135)*(.8+n*.4), (1.0-nacht)*.75);
  gl_FragColor = vec4(russ,min(1.0,rand*smoothstep(.20,.68,n)*.76*(1.0-pow(kraft,3.0))*mix(1.3,1.0,nacht)));
`;

const funke = /* glsl */ `
  float punkt = 1.0-smoothstep(.03,.46,length(uvTeil-.5));
  gl_FragColor = vec4(mix(vec3(.95,.12,.005),vec3(1.0,.80,.36),kraft),punkt*kraft);
`;

const lichtfleck = /* glsl */ `
  float rand = max(0.0,1.0-length(uvTeil-.5)*2.0);
  gl_FragColor = vec4(1.0,.24,.036,rand*rand*kraft);
`;

const glut = /* glsl */ `
  float rand = 1.0-smoothstep(.19,.5,length(uvTeil-.5));
  float n = wolke(uvTeil*14.0+keim);
  float rot = smoothstep(.34,.77,n)*(.85+.15*sin(zeit*3.0+n*19.0));
  gl_FragColor = vec4(mix(vec3(.12,.008,.003),vec3(.86,.074,.006),rot),rand*.83);
`;

function stapel(fragment: string, boden: boolean, reihenfolge: number, additiv = false) {
  const basis = new THREE.PlaneGeometry(1, 1);
  const geometrie = new THREE.InstancedBufferGeometry();
  geometrie.setIndex(basis.index);
  geometrie.setAttribute('position', basis.attributes.position);
  geometrie.setAttribute('uv', basis.attributes.uv);
  basis.dispose();
  const material = new THREE.ShaderMaterial({
    uniforms: { zeit: { value: 0 }, nacht: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 mitte;
      attribute vec4 daten;
      varying vec2 uvTeil;
      varying float kraft, keim;
      void main() {
        uvTeil = uv;
        keim = daten.z;
        kraft = daten.w;
        vec2 versatz = position.xy*daten.xy;
        ${boden
          ? 'vec4 blick = modelViewMatrix*vec4(mitte+vec3(versatz.x,0.0,-versatz.y),1.0);'
          : 'vec4 blick = modelViewMatrix*vec4(mitte,1.0); blick.xy += versatz;'}
        gl_Position = projectionMatrix*blick;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float zeit, nacht;
      varying vec2 uvTeil;
      varying float kraft, keim;
      ${rauschen}
      void main() {
        ${fragment}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: boden ? THREE.DoubleSide : THREE.FrontSide,
    forceSinglePass: true,
  });
  const netz = new THREE.Mesh(geometrie, material);
  netz.frustumCulled = false;
  netz.renderOrder = reihenfolge;
  let mitte: THREE.InstancedBufferAttribute;
  let daten: THREE.InstancedBufferAttribute;
  let kapazitaet = 0;
  let anzahl = 0;
  return {
    netz,
    anfangen(bedarf: number, zeit: number, nacht: number) {
      if (bedarf > kapazitaet) {
        kapazitaet = Math.max(bedarf, kapazitaet * 2);
        // Beim Vergrößern die bisherigen GPU-Puffer freigeben.
        geometrie.dispose();
        mitte = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet * 3), 3).setUsage(THREE.DynamicDrawUsage);
        daten = new THREE.InstancedBufferAttribute(new Float32Array(kapazitaet * 4), 4).setUsage(THREE.DynamicDrawUsage);
        geometrie.setAttribute('mitte', mitte);
        geometrie.setAttribute('daten', daten);
      }
      material.uniforms.zeit.value = zeit;
      material.uniforms.nacht.value = nacht;
      anzahl = 0;
    },
    schreiben(x: number, y: number, z: number, b: number, h: number, keim: number, kraft: number) {
      mitte.setXYZ(anzahl, x, y, z);
      daten.setXYZW(anzahl++, b, h, keim, kraft);
    },
    abschliessen() {
      geometrie.instanceCount = anzahl;
      netz.visible = anzahl > 0;
      if (anzahl === 0) return;
      mitte.clearUpdateRanges();
      daten.clearUpdateRanges();
      mitte.addUpdateRange(0, anzahl * 3);
      daten.addUpdateRange(0, anzahl * 4);
      mitte.needsUpdate = daten.needsUpdate = true;
    },
  };
}

function nebelfeld(schichten: number, lichtzahl: number) {
  const basis = new THREE.PlaneGeometry(64, 54, 16, 14).rotateX(-Math.PI / 2);
  const geometrie = new THREE.InstancedBufferGeometry();
  geometrie.setIndex(basis.index);
  geometrie.setAttribute('position', basis.attributes.position);
  geometrie.setAttribute('uv', basis.attributes.uv);
  const lagen = new Float32Array(schichten);
  for (let i = 0; i < schichten; i++) lagen[i] = .12 + 1.76 * i / (schichten - 1);
  geometrie.setAttribute('lage', new THREE.InstancedBufferAttribute(lagen, 1));
  geometrie.instanceCount = schichten;
  const uniforme = {
    mitte: { value: new THREE.Vector2() },
    zeit: { value: 0 },
    nacht: { value: 0 },
    dichte: { value: 0 },
    drinnen: { value: 0 },
    feuer: { value: Array.from({ length: lichtzahl }, () => new THREE.Vector4()) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforme,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: /* glsl */ `
      uniform vec2 mitte;
      uniform float zeit;
      attribute float lage;
      varying vec2 ort, feld;
      varying float hoehe;
      void main() {
        ort = position.xz + mitte;
        feld = uv*2.0-1.0;
        float welle = sin(ort.x*.24 + ort.y*.13 - zeit*.31 + lage*2.1)
                    * cos(ort.y*.33 + zeit*.19 - lage*1.6);
        hoehe = clamp(lage + welle*.23, .06, 1.99);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(ort.x,position.y+hoehe,ort.y,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float zeit, nacht, dichte, drinnen;
      uniform vec2 mitte;
      uniform vec4 feuer[${lichtzahl}];
      varying vec2 ort, feld;
      varying float hoehe;
      ${rauschen}
      void main() {
        vec2 p = ort*vec2(.14,.28)+vec2(-zeit*.11,zeit*.055)+hoehe*.43;
        float band = wolke(p+vec2(0.0,wolke(p*.52)*1.3));
        float rand = 1.0-smoothstep(.54,1.0,max(abs(feld.x),abs(feld.y)));
        float waerme = 0.0;
        for (int i=0; i<${lichtzahl}; i++) {
          float naehe = max(0.0,1.0-distance(ort,feuer[i].xy)/max(.01,feuer[i].z));
          waerme += naehe*naehe*feuer[i].w;
        }
        vec3 farbe = mix(vec3(.36,.39,.42),vec3(.05,.066,.092),nacht);
        farbe = mix(farbe,vec3(.65,.20,.045),min(.68,waerme));
        float alpha = rand*smoothstep(.33,.75,band)*exp(-hoehe*.73)*dichte;
        alpha *= 1.0-smoothstep(1.05,2.0,hoehe);
        // 23.12.: im Haus kein Bodennebel um den Spieler (lag als blaues Tuch in Gaststuben)
        float blick = smoothstep(.15+drinnen*11.0,1.5+drinnen*16.0,length(ort-mitte));
        gl_FragColor = vec4(farbe,alpha*blick);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const netz = new THREE.Mesh(geometrie, material);
  netz.frustumCulled = false;
  netz.renderOrder = 22;
  return { netz, uniforme, gitter: basis.attributes.position };
}

interface Feuerstelle {
  pos: THREE.Vector3;
  groesse: number;
  keim: number;
  flackern: number;
  abstand: number;
}

interface Rauchball {
  x: number;
  y: number;
  z: number;
  breite: number;
  keim: number;
  alter: number;
  tiefe: number;
}

export class Stimmung {
  readonly gruppe = new THREE.Group();
  nebel = .65;
  nacht = 1;
  drinnen = false;
  /** Wetter (wetter.ts): Faktor auf den Bodennebel, 1 = klar */
  dunst = 1;
  hoehe: ((x: number, z: number) => number) | null = null;

  private readonly feuerstellen = new Map<number, Feuerstelle>();
  private readonly freieFeuer: Feuerstelle[] = [];
  private readonly nachNahe: Feuerstelle[] = [];
  private readonly lichter: THREE.PointLight[];
  private readonly flammen = stapel(flamme, false, 24);
  private readonly rauch = stapel(rauch, false, 23);
  private readonly funken = stapel(funke, false, 25);
  private readonly lichtflecken = stapel(lichtfleck, true, 21, true);
  private readonly glut = stapel(glut, true, 20);
  private readonly schwaden: ReturnType<typeof nebelfeld>;
  private readonly stapel: ReturnType<typeof stapel>[];
  private readonly rauchpool: Rauchball[] = [];
  private readonly rauchfolge: Rauchball[] = [];
  private readonly blick = new THREE.Vector3();
  private readonly gitterBei = new THREE.Vector3(1e9, 0, 1e9);
  private readonly richtung = new THREE.Vector3();
  private readonly inverseGruppe = new THREE.Matrix4();
  private zeit = 0;
  private letzteId = 0;

  constructor(private readonly handy: boolean) {
    // Handy ohne Punktlichter (wie bei den Explosionen: jedes Licht kostet in jedem Pixel); dort leuchtet nur der Lichtfleck am Boden
    this.lichter = Array.from({ length: handy ? 0 : 4 }, () => new THREE.PointLight(0xff9a42, 0, 0, 2));
    this.schwaden = nebelfeld(handy ? 4 : 7, handy ? 4 : 8);
    this.stapel = [this.flammen, this.rauch, this.funken, this.lichtflecken, this.glut];
    for (const { netz } of this.stapel) {
      netz.visible = false;
      this.gruppe.add(netz);
    }
    this.schwaden.netz.visible = false;
    this.gruppe.add(this.schwaden.netz, ...this.lichter);
  }

  /** Liefert die Id einer neuen Feuerstelle. */
  feuer(pos: THREE.Vector3, groesse = 1): number {
    const id = ++this.letzteId;
    const stelle = this.freieFeuer.pop() ?? { pos: new THREE.Vector3(), groesse: 1, keim: 0, flackern: 0, abstand: 0 };
    stelle.pos.copy(pos);
    stelle.groesse = Math.max(.05, groesse);
    stelle.keim = (id * .61803398875 % 1) * 31;
    this.feuerstellen.set(id, stelle);
    return id;
  }

  /** 20.12.: nächste Feuerstelle zur Weltlage (Three-Koordinaten x, z) – fürs Knistern */
  naechstesFeuer(x: number, z: number): { x: number; z: number; groesse: number; d: number } | null {
    let best: { x: number; z: number; groesse: number; d: number } | null = null;
    for (const s of this.feuerstellen.values()) {
      const d = Math.hypot(s.pos.x - x, s.pos.z - z);
      if (!best || d < best.d) best = { x: s.pos.x, z: s.pos.z, groesse: s.groesse, d };
    }
    return best;
  }

  /** 19.12.: Feuer verschieben (brennender Zombie) */
  feuerSetzen(id: number, pos: THREE.Vector3): void { this.feuerstellen.get(id)?.pos.copy(pos); }

  feuerWeg(id: number): void {
    const stelle = this.feuerstellen.get(id);
    if (!stelle) return;
    this.feuerstellen.delete(id);
    this.freieFeuer.push(stelle);
  }

  aktualisieren(dt: number, kamera: THREE.Camera): void {
    this.zeit += Math.max(0, dt);
    const zeit = this.zeit;
    const nacht = THREE.MathUtils.clamp(this.nacht, 0, 1);
    this.gruppe.worldToLocal(kamera.getWorldPosition(this.blick));
    kamera.getWorldDirection(this.richtung).transformDirection(this.inverseGruppe.copy(this.gruppe.matrixWorld).invert());
    const zungenzahl = this.handy ? 3 : 5;
    const ballzahl = this.handy ? 10 : 18;
    const funkenzahl = this.handy ? 12 : 27;
    const anzahl = this.feuerstellen.size;
    this.flammen.anfangen(anzahl * zungenzahl, zeit, nacht);
    this.rauch.anfangen(anzahl * ballzahl, zeit, nacht);
    this.funken.anfangen(anzahl * funkenzahl, zeit, nacht);
    this.lichtflecken.anfangen(anzahl, zeit, nacht);
    this.glut.anfangen(anzahl, zeit, nacht);
    this.nachNahe.length = 0;
    this.rauchfolge.length = 0;

    for (const stelle of this.feuerstellen.values()) {
      const { pos: { x, y, z }, groesse: g, keim } = stelle;
      const flackern = .86 + .09 * Math.sin(zeit * 13 + keim) + .09 * Math.sin(zeit * 21 - keim * 2)
        + .08 * Math.sin(zeit * 6 + keim);
      // 13.12.: ferne Feuer ganz auslassen (24 Tonnen in der Stadt, je ~50 Teilchen – kostete ~0,5 ms je Bild)
      stelle.abstand = stelle.pos.distanceToSquared(this.blick);
      if (stelle.abstand > (this.handy ? 150 * 150 : 250 * 250)) continue;
      const grund = this.hoehe?.(x, z) ?? y;
      const glutHoehe = Math.max(grund, y);
      stelle.flackern = flackern;
      this.nachNahe.push(stelle);
      this.glut.schreiben(x, glutHoehe + .026, z, 1.6 * g, 1.42 * g, keim, 1);

      for (let i = 0; i < zungenzahl; i++) {
        const phase = keim + i * 2.4;
        const radius = i === 0 ? 0 : .38 * g;
        const hoehe = g * (i === 0 ? 2.65 : 1.65) * (flackern + .16 * Math.sin(zeit * 8 + phase));
        this.flammen.schreiben(x + Math.cos(phase) * radius, glutHoehe + hoehe * .46,
          z + Math.sin(phase) * radius, g * (i === 0 ? 1.88 : 1.27), hoehe, phase, i === 0 ? 1 : .86);
      }

      // Gleichmäßig versetzte Lebenszyklen halten die Säule zwischen den Emissionen geschlossen.
      for (let i = 0; i < ballzahl; i++) {
        const phase = keim + i * 1.73;
        const alter = (zeit / 10.5 + i / ballzahl + keim) % 1;
        const hoehe = 24 * Math.min(1.15, Math.sqrt(g)) * alter;
        const ballindex = this.rauchfolge.length;
        const ball = this.rauchpool[ballindex] ??= { x: 0, y: 0, z: 0, breite: 0, keim: 0, alter: 0, tiefe: 0 };
        ball.x = x + alter * (8.5 + 2.4 * Math.sin(zeit * .48 + phase)) + .29 * Math.sin(alter * 12 + keim);
        ball.y = glutHoehe + .78 * g + hoehe;
        ball.z = z - alter * (4.5 + 2.7 * Math.cos(zeit * .41 + phase));
        ball.breite = 1.85 * g + alter * (6.4 + 1.9 * Math.sin(phase));
        ball.keim = phase;
        ball.alter = alter;
        ball.tiefe = ball.x * this.richtung.x + ball.y * this.richtung.y + ball.z * this.richtung.z;
        this.rauchfolge.push(ball);
      }

      for (let i = 0; i < funkenzahl; i++) {
        const phase = keim + i * 2.399963;
        const alter = (zeit * (.47 + .1 * Math.sin(phase)) + i / funkenzahl + keim) % 1;
        const streuung = g * (.21 + alter * (1.05 + .9 * Math.sin(phase * 2)));
        const fx = x + Math.cos(phase) * streuung + alter * 1.05;
        const fz = z + Math.sin(phase) * streuung - alter * .5;
        const fy = glutHoehe + g * (.37 + alter * (3.4 + 1.9 * Math.cos(phase)));
        if (fy <= grund) continue; // Boden unter dem Feuer reicht (vorher Höhenabfrage je Funke)
        const groesse = .043 + .046 * (1 + Math.sin(phase)) * (1 - alter);
        this.funken.schreiben(fx, fy, fz, groesse, groesse * 1.7, phase, (1 - alter) ** 1.2);
      }
    }

    this.rauchfolge.sort((a, b) => b.tiefe - a.tiefe);
    for (const b of this.rauchfolge) this.rauch.schreiben(b.x, b.y, b.z, b.breite, b.breite * .88, b.keim, b.alter);

    this.nachNahe.sort((a, b) => a.abstand - b.abstand);
    for (let i = 0; i < this.lichter.length; i++) {
      const licht = this.lichter[i];
      const stelle = this.nachNahe[i];
      licht.intensity = stelle ? (34 + 105 * nacht) * stelle.groesse ** 1.55 * stelle.flackern : 0;
      if (stelle) {
        licht.position.copy(stelle.pos);
        licht.position.y = Math.max(licht.position.y, this.hoehe?.(licht.position.x, licht.position.z) ?? licht.position.y)
          + 1.23 * stelle.groesse;
        licht.distance = 6.5 + 6.7 * stelle.groesse;
      }
    }
    for (let i = this.lichter.length; i < this.nachNahe.length; i++) { // nur die nahen (ferne Feuer übersprungen)
      const { pos, groesse, keim, flackern } = this.nachNahe[i];
      const grund = this.hoehe?.(pos.x, pos.z) ?? pos.y;
      this.lichtflecken.schreiben(pos.x, grund + .035, pos.z, 7.5 * groesse, 7.5 * groesse, keim,
        flackern * (.19 + .52 * nacht));
    }
    for (const stapel of this.stapel) stapel.abschliessen();

    const { netz, uniforme, gitter } = this.schwaden;
    netz.visible = this.nebel > 0;
    if (!netz.visible) return;
    uniforme.mitte.value.set(this.blick.x, this.blick.z);
    uniforme.zeit.value = zeit;
    uniforme.nacht.value = nacht;
    uniforme.drinnen.value += ((this.drinnen ? 1 : 0) - uniforme.drinnen.value) * Math.min(1, dt * 4);
    // Abgleich 23.12.: tagsüber wie brauweg (.045), nachts wie die Werkstatt (.47 statt .68, Laternenlicht soll durchkommen)
    uniforme.dichte.value = THREE.MathUtils.clamp(this.nebel, 0, 1) * (.045 + .425 * nacht) * (this.handy ? 1.5 : 1) * this.dunst;
    for (let i = 0; i < uniforme.feuer.value.length; i++) {
      const stelle = this.nachNahe[i];
      const wert = uniforme.feuer.value[i];
      if (stelle) wert.set(stelle.pos.x, stelle.pos.z, 4.7 * stelle.groesse, stelle.flackern * (.32 + .59 * nacht));
      else wert.set(0, 0, 0, 0);
    }
    if (Math.abs(this.blick.x - this.gitterBei.x) + Math.abs(this.blick.z - this.gitterBei.z) > 0.6) { // nur nach Bewegung
      this.gitterBei.copy(this.blick);
      for (let i = 0; i < gitter.count; i++) {
        gitter.setY(i, this.hoehe?.(gitter.getX(i) + this.blick.x, gitter.getZ(i) + this.blick.z) ?? 0);
      }
      gitter.needsUpdate = true;
    }
  }
}


/**
 * Die Raketen der Inkursion: Flugkörper mit Flamme, durchgehende Rauchspuren, Starts, Abfänge und Treffer. Zeiten und Bahnen kommen allein aus verlauf.ts, der Platz im Kasten aus rahmen.ts.
 * Drei Aufrufe: die Körper (ein kleines Netz je Rakete), die Spuren (ein Band je Rakete) und alles, was leuchtet oder qualmt (Rechtecke zur Kamera). Alles rechnet die Grafikkarte aus `u`,
 * rückwärts läuft es also genau zurück. `uFunk` lässt nur die Flammen flackern.
 *
 * Start- und Trefferfeuer reiten auf der Erde mit (`uErde`), und die Bahn bekommt am Anfang den Weg dazu, den diese Erde zwischen Start und Ende noch macht: Die Punkte in verlauf.ts gelten für das Ende.
 */
import { BufferAttribute, BufferGeometry, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';

import { RAHMEN, RAHMEN_PUNKTE } from './rahmen';
import { HALBMESSER } from './shader';
import { ABGEFANGEN, ACHSE, FLUEGE, halberAbstand, PHASE, RAKETEN, type Flug } from './verlauf';

const R = HALBMESSER;
/** Feiner oder gröber, die Zahl der Raketen bleibt. `glieder`: Stücke je Spur; der Rest sind Rechtecke je Rakete. */
export const FEINHEIT = { hoch: { glieder: 40, ring: 9, ball: 7, wolke: 11, auswurf: 9, splitter: 8 }, niedrig: { glieder: 18, ring: 5, ball: 4, wolke: 6, auswurf: 4, splitter: 4 } } as const;
/** So lange nach dem Treffer stehen Wolke und Spur. */
const NACHLAUF = 0.095;
/** Bis hierher hat sich aller Rauch verzogen: Danach gehört das Bild dem glühenden Körper, grauer Dunst läge nur als Fleck davor. */
const RAUCHFREI = 0.7;
export const SICHTBAR = { von: PHASE.raketen.von, bis: RAUCHFREI } as const;

const zufall = (i: number, was: number): number => { const s = Math.sin(i * 78.233 + was * 37.719) * 43758.5453; return s - Math.floor(s); };
const zahl = (x: number): string => x.toFixed(4);

/** Was jede Rakete mitbringt, in jedem der drei Netze gleich. `aVersatz`: um so viel stand ihre Start-Erde beim Start anders als am Ende der Bahn. */
function flugdaten(fluege: readonly Flug[], jeFlug: number): Record<string, InstancedBufferAttribute> {
  const n = fluege.length * jeFlug;
  const feld = (breite: number, werte: (f: Flug) => readonly number[]): InstancedBufferAttribute => {
    const a = new Float32Array(n * breite);
    fluege.forEach((f, i) => { const w = werte(f); for (let j = 0; j < jeFlug; j++) a.set(w, (i * jeFlug + j) * breite); });
    return new InstancedBufferAttribute(a, breite);
  };
  return {
    aA: feld(3, (f) => f.a), aAuf: feld(3, (f) => f.auf), aAb: feld(3, (f) => f.ab), aB: feld(3, (f) => f.b),
    aZeit: feld(4, (f) => [f.start, f.ende, f.art === 'abgefangen' ? ABGEFANGEN : 1, f.staerke]),
    // Wo Start- und Ziel-Erde am Ende der Bahn standen, auf der Achse gemessen.
    aMehr: feld(4, (f) => { const h = halberAbstand(f.ende), seite = f.von === 0 ? -1 : 1; return [f.hell, f.von, seite * h, seite * (halberAbstand(f.start) - h)]; }),
  };
}

const GEMEINSAM = /* glsl */ `
  attribute vec3 aA; attribute vec3 aAuf; attribute vec3 aAb; attribute vec3 aB; attribute vec4 aZeit; attribute vec4 aMehr;
  uniform float uU; uniform float uFunk;
  const vec3 ACHSE = vec3(${ACHSE.map(zahl).join(', ')});
  const vec3 SONNE = normalize(vec3(-0.75, 0.45, 0.35));
  ${RAHMEN}
  /** Die Bahn aus verlauf.ts (\`aufBahn\`), am Anfang um den Weg ihrer Erde versetzt. */
  vec3 bahn(float t) {
    float s = 1.0 - t;
    return s * s * s * aA + 3.0 * s * s * t * aAuf + 3.0 * s * t * t * aAb + t * t * t * aB + ACHSE * aMehr.w * s * s;
  }
  vec3 richtung(float t) { return normalize(bahn(min(t + 0.01, 1.0)) - bahn(max(t - 0.01, 0.0)) + vec3(1e-5)); }
  /** Anteil der Bahn, an dem der Kopf gerade ist; eine abgefangene kommt nur bis aZeit.z. */
  float kopf(float u) { return aZeit.z * clamp((u - aZeit.x) / max(aZeit.y - aZeit.x, 1e-4), 0.0, 1.0); }`;

/** Ein Band längs der Bahn: x läuft von hinten (0) zum Kopf (1), y quer. */
function band(glieder: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), ort = new Float32Array((glieder + 1) * 6), index: number[] = [];
  for (let i = 0; i <= glieder; i++) ort.set([i / glieder, -1, 0, i / glieder, 1, 0], i * 6);
  for (let i = 0; i < glieder; i++) { const a = 2 * i; index.push(a, a + 2, a + 3, a, a + 3, a + 1); }
  g.setAttribute('position', new BufferAttribute(ort, 3));
  g.setIndex(index);
  return g;
}
/** Ein schlanker Körper entlang x: Spitze bei 1, Heck bei −1. */
function geschoss(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), e = [[1, 0, 0], [0.35, 1, 0], [0.35, 0, 1], [0.35, -1, 0], [0.35, 0, -1], [-1, 0.75, 0], [-1, 0, 0.75], [-1, -0.75, 0], [-1, 0, -0.75]], index: number[] = [];
  for (let i = 0; i < 4; i++) { const a = 1 + i, b = 1 + ((i + 1) % 4), c = 5 + i, d = 5 + ((i + 1) % 4); index.push(0, a, b, a, c, d, a, d, b); }
  g.setAttribute('position', new BufferAttribute(new Float32Array(e.flat()), 3));
  g.setIndex(index);
  return g;
}

const ART = { kern: 0, schein: 1, startfeuer: 2, ring: 3, ball: 4, wolke: 5, auswurf: 6, blitz: 7, abfang: 8, splitter: 9 } as const;

/** Die Rechtecke einer Rakete: was sie ist (`aTeil`: Art, das wievielte, von wie vielen, Zufall). */
function teile(fein: boolean): InstancedBufferGeometry {
  const n = FEINHEIT[fein ? 'hoch' : 'niedrig'], werte: number[] = [], fluege: Flug[] = [];
  for (const f of FLUEGE) {
    const liste: [number, number][] = [[ART.kern, 1], [ART.schein, 1], [ART.startfeuer, 1], [ART.ring, n.ring]];
    if (f.art === 'treffer') liste.push([ART.blitz, 1], [ART.wolke, n.wolke], [ART.ball, n.ball], [ART.auswurf, n.auswurf]);
    else liste.push([ART.abfang, 1], [ART.splitter, n.splitter]);
    for (const [art, wie] of liste) for (let i = 0; i < wie; i++) { werte.push(art, i, wie, zufall(f.nr * 97 + i, art)); fluege.push(f); }
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, a] of Object.entries(flugdaten(fluege, 1))) g.setAttribute(name, a);
  g.setAttribute('aTeil', new InstancedBufferAttribute(new Float32Array(werte), 4));
  g.instanceCount = fluege.length;
  return g;
}

export class Raketen {
  readonly netze: readonly [Mesh<InstancedBufferGeometry, ShaderMaterial>, Mesh<InstancedBufferGeometry, ShaderMaterial>, Mesh<InstancedBufferGeometry, ShaderMaterial>];

  /** `werte`: die Werte der Scheiben, daraus `uMitte`, `uHalb`, `uErde`, `uGross`, `uU` und `uFunk`. */
  constructor(fein: boolean, werte: ShaderMaterial['uniforms']) {
    const uniforms = { uMitte: werte.uMitte!, uHalb: werte.uHalb!, uErde: werte.uErde!, uGross: werte.uGross!, uU: werte.uU!, uFunk: werte.uFunk! };
    const glieder = FEINHEIT[fein ? 'hoch' : 'niedrig'].glieder;
    // Vormultipliziert: Deckung null ist reines Leuchten, Deckung eins Rauch, der verdeckt.
    const durchsichtig = { uniforms, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2 } as const;
    const mit = (g: InstancedBufferGeometry): InstancedBufferGeometry => { for (const [name, a] of Object.entries(flugdaten(FLUEGE, 1))) g.setAttribute(name, a); g.instanceCount = RAKETEN; return g; };

    // Ohne Tiefe zu schreiben und zuletzt: Körper und Flamme liegen beide an der Glasscheibe, und um deren winzigen Unterschied stritten sie sich in waagerechten Streifen.
    const koerper = new Mesh(mit(geschoss()), new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `varying vec3 vWelt; varying float vHinten;
        ${GEMEINSAM}
        void main() {
          float t = kopf(uU), mass;
          bool fliegt = uU > aZeit.x && uU < aZeit.y;
          vec3 vor = richtung(t), quer = normalize(cross(vor, vec3(0.31, 0.12, 0.94))), hoch = cross(vor, quer);
          // Von weitem nur ein Strich in der Flamme, sonst sähe der Schwarm nach Pfeilen aus.
          float nah = 1.0 - smoothstep(2.4, 4.8, length(cameraPosition - uMitte));
          vec3 p = bahn(t) + (vor * position.x * 0.22 + (quer * position.y + hoch * position.z) * 0.05) * mix(0.3, 1.0, nah);
          vWelt = inDieWelt(p, mass);
          vHinten = 0.5 - 0.5 * position.x;
          gl_Position = fliegt && verdeckt(bahn(t)) < 0.5 ? projectionMatrix * viewMatrix * vec4(vWelt, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vWelt; varying float vHinten;
        ${RAHMEN_PUNKTE}
        void main() {
          gl_FragDepth = tiefeVorDemGlas(vWelt);
          vec3 n = normalize(cross(dFdx(vWelt), dFdy(vWelt)));
          vec3 c = vec3(0.16, 0.17, 0.2) + vec3(0.7, 0.72, 0.78) * abs(dot(n, normalize(vec3(-0.6, 0.6, 0.5))));
          // Vom eigenen Feuer am Heck angestrahlt.
          c += vec3(1.5, 0.6, 0.12) * vHinten * vHinten;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    koerper.name = 'planetenraketen';

    const spur = new Mesh(mit(band(glieder)), new ShaderMaterial({
      ...durchsichtig,
      vertexShader: /* glsl */ `varying float vQuer; varying float vAlter; varying float vWeg; varying float vDa; varying float vSonnig; varying vec3 vWelt;
        ${GEMEINSAM}
        /** Wo die Spur beim Anteil \`s\` liegt: Je älter der Rauch, desto weiter hat ihn der Wirbel verweht. */
        vec3 rauchort(float s, float alter) {
          float weit = min(alter * 7.0, 0.42), w = s * 8.0 + aA.x * 3.1;
          vec3 wirbel = vec3(sin(w) + 0.25 * sin(w * 1.8 + aB.y), cos(w * 1.3 + aA.y) + 0.2 * sin(w * 1.9), sin(w * 0.8 + aB.x)) * weit * 0.34;
          return bahn(s) + wirbel + QUER_WEG * alter * 2.2;
        }
        void main() {
          float spitze = kopf(uU), hinten = 1.0 - position.x;
          // Vorn dichter gestuft: Dort ist die Spur dünn und biegt sich sichtbar.
          float s = spitze * (1.0 - pow(hinten, 1.5));
          float dauer = aZeit.y - aZeit.x, alter = uU - (aZeit.x + s / aZeit.z * dauer);
          float ds = max(spitze, 0.05) * 0.012, mass;
          vec3 hier = inDieWelt(rauchort(s, alter), mass), weiter = inDieWelt(rauchort(min(s + ds, 1.0), alter), mass), davor = inDieWelt(rauchort(max(s - ds, 0.0), alter), mass);
          vec3 seite = normalize(cross(weiter - davor, cameraPosition - hier) + vec3(1e-7));
          // Läuft die Spur auf das Auge zu, hat das Band keine Seite mehr und klappte zu spitzen Sternen um: Dort wird es schmal und blass.
          float quer = smoothstep(0.12, 0.5, length(cross(normalize(weiter - davor + vec3(1e-7)), normalize(cameraPosition - hier))));
          float dick = (0.02 + min(alter * 5.0, 0.24)) * mix(0.15, 1.0, quer);
          vec3 welt = hier + seite * position.y * dick * mass;
          vQuer = position.y; vAlter = alter; vWeg = s * 60.0 + aA.z * 7.0;
          vec3 rechts = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vSonnig = dot(seite, normalize(oben * 0.6 - rechts * 0.8));
          vDa = (uU > aZeit.x && spitze > 0.005 ? 1.0 : 0.0) * (1.0 - verdeckt(rauchort(s, alter))) * mix(0.25, 1.0, quer) * (1.0 - smoothstep(${(RAUCHFREI - 0.06).toFixed(3)}, ${RAUCHFREI.toFixed(3)}, uU));
          vWelt = welt;
          gl_Position = projectionMatrix * viewMatrix * vec4(welt, 1.0);
        }`.replace(/QUER_WEG/g, 'normalize(vec3(-0.8199, 0.4717, 0.12))'),
      fragmentShader: /* glsl */ `varying float vQuer; varying float vAlter; varying float vWeg; varying float vDa; varying float vSonnig; varying vec3 vWelt;
        ${RAHMEN_PUNKTE}
        float wuerfel(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1, 0)), f.x), mix(wuerfel(i + vec2(0, 1)), wuerfel(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          gl_FragDepth = tiefeVorDemGlas(vWelt);
          float r = abs(vQuer), alt = max(vAlter, 0.0);
          float flocken = rausch(vec2(vWeg * 0.9, vQuer * 1.8 + 5.0)) * 0.65 + rausch(vec2(vWeg * 2.7, vQuer * 4.0)) * 0.35;
          float zerfasert = smoothstep(0.02, 0.07, alt);
          float frisch = exp(-alt / 0.045) * (1.0 - smoothstep(0.06, ${NACHLAUF.toFixed(3)}, alt)) * 0.82;
          float deckt = (1.0 - smoothstep(0.35, 1.0, r + (flocken - 0.5) * (0.35 + zerfasert))) * frisch * vDa;
          // Hinten dunkler Rauch, zur Sonne hin hell gesäumt; gleich hinter der Flamme glüht er und leuchtet selbst.
          float saum = smoothstep(-0.2, 1.0, vQuer * vSonnig);
          vec3 rauch = mix(vec3(0.42, 0.4, 0.42), vec3(0.15, 0.13, 0.16), smoothstep(0.0, 0.035, alt)) + vec3(0.62, 0.55, 0.47) * saum * (0.6 + 0.4 * flocken);
          rauch += vec3(1.1, 0.42, 0.08) * exp(-alt / 0.007);
          vec3 glut = vec3(1.6, 1.05, 0.5) * exp(-alt / 0.0032) * (1.0 - r * r) * vDa;
          gl_FragColor = vec4(rauch * deckt + glut, deckt);
        }`,
    }));
    spur.name = 'planetenspuren';

    const feuer = new Mesh(teile(fein), new ShaderMaterial({
      ...durchsichtig,
      vertexShader: /* glsl */ `attribute vec4 aTeil; varying vec2 vEck; varying float vArt; varying float vDa; varying float vAlter; varying float vZufall; varying float vHell; varying vec3 vWelt;
        ${GEMEINSAM}
        const float R = ${R.toFixed(1)};
        void main() {
          int art = int(aTeil.x + 0.5);
          float los = aTeil.w, los2 = fract(los * 17.13), los3 = fract(los * 71.7);
          float seite = aMehr.y < 0.5 ? -1.0 : 1.0;
          // Start und Ziel auf den Erden, wie sie JETZT stehen.
          vec3 von = uErde[int(aMehr.y + 0.5)] + (aA - ACHSE * aMehr.z), nach = uErde[1 - int(aMehr.y + 0.5)] + (aB + ACHSE * aMehr.z);
          vec3 p = vec3(0.0); float gross = 0.0, da = 0.0, alter = 0.0, t = kopf(uU);
          bool fliegt = uU > aZeit.x && uU < aZeit.y;
          float zuckt = 1.0 + 0.22 * sin(uFunk * 37.0 + los * 40.0);
          // Flach auf dem Boden liegende Rechtecke bekommen zwei Richtungen; alle anderen schauen zur Kamera.
          vec3 flachA = vec3(0.0), flachB = vec3(0.0);
          if (art <= ${ART.schein}) {
            p = bahn(t) - richtung(t) * (art == ${ART.kern} ? 0.16 : 0.2);
            gross = (art == ${ART.kern} ? 0.12 : 0.3) * zuckt; da = fliegt ? 1.0 : 0.0;
          } else if (art == ${ART.startfeuer}) {
            alter = uU - aZeit.x; p = von + normalize(aA - ACHSE * aMehr.z) * 0.12;
            gross = 0.5; da = step(0.0, alter) * exp(-alter / 0.011);
          } else if (art == ${ART.ring}) {
            // Der Startrauch läuft flach auseinander: jeder Ballen anders groß, anders schnell, weich.
            alter = uU - aZeit.x;
            vec3 n = normalize(aA - ACHSE * aMehr.z), e1 = normalize(cross(n, vec3(0.3, 0.2, 0.93))), e2 = cross(n, e1);
            float w = (aTeil.y + los) / aTeil.z * 6.2832, lauf = 1.0 - exp(-max(alter, 0.0) / 0.022);
            p = von + n * (0.05 + 0.1 * los3 * lauf) + (e1 * cos(w) + e2 * sin(w)) * (0.04 + (0.25 + 0.7 * los2) * lauf);
            gross = (0.1 + 0.45 * los3) * (0.35 + lauf);
            da = step(0.0, alter) * (1.0 - smoothstep(0.02, 0.075, alter));
            flachA = e1; flachB = e2;
          } else if (art >= ${ART.ball} && art <= ${ART.blitz}) {
            alter = uU - aZeit.y;
            vec3 n = normalize(aB + ACHSE * aMehr.z), e1 = normalize(cross(n, vec3(0.3, 0.2, 0.93))), e2 = cross(n, e1);
            // Kleine kleiner, große gut doppelt so groß: Man soll den Unterschied sehen.
            float g = clamp((aZeit.w - 0.35) / 0.65, 0.0, 1.0), stark = 0.32 + 1.75 * g * g, w = los * 6.2832, auf = 1.0 - exp(-max(alter, 0.0) / 0.018), da0 = step(0.0, alter);
            // Beim Stoß gehen die Erden ineinander; was darauf stand, vergeht.
            float vorbei = 1.0 - smoothstep(${PHASE.stoss.toFixed(3)}, ${(PHASE.stoss + 0.04).toFixed(3)}, uU);
            if (art == ${ART.ball}) {
              // Nach dem Kern rollt der Feuerball: Die Ballen wälzen sich nach außen und unten um.
              float roll = clamp(alter / 0.04, 0.0, 1.0);
              vec3 raus = (e1 * cos(w) + e2 * sin(w)) * (0.4 + 0.6 * los2) + n * (0.5 * cos(roll * 3.0 + los3 * 3.0));
              p = nach + n * (0.06 + auf * 0.3 * stark) + raus * auf * 0.3 * stark;
              gross = (0.08 + 0.24 * auf + 0.08 * los3 * roll) * stark;
              da = smoothstep(0.002, 0.006, alter) * (1.0 - smoothstep(0.022, 0.05, alter)) * vorbei;
            } else if (art == ${ART.wolke}) {
              // Unten der Stiel, oben der Hut: Er steigt senkrecht zur Oberfläche, also mit der Rundung der Kugel.
              float hoehe = (aTeil.y + 0.5) / aTeil.z, hut = smoothstep(0.45, 0.7, hoehe), spaet = max(alter - 0.012, 0.0);
              float hoch = (1.0 - exp(-spaet / 0.03)) * stark * (0.12 + 0.95 * min(hoehe * 1.6, 1.0));
              p = nach + n * hoch + (e1 * cos(w) + e2 * sin(w)) * (0.03 + hut * 0.42 * stark * (0.5 + 0.5 * auf) + los2 * 0.06 * stark);
              gross = (0.07 + 0.16 * hut + 0.08 * los3) * stark * (0.7 + min(spaet * 9.0, 0.7));
              da = smoothstep(0.012, 0.03, alter) * (1.0 - smoothstep(0.055, ${NACHLAUF.toFixed(3)}, alter)) * vorbei;
              alter = spaet;
            } else if (art == ${ART.auswurf}) {
              float zeit = clamp(alter / 0.045, 0.0, 1.0), weit = (0.25 + 0.8 * los2) * stark, hoch = (0.6 + 1.0 * los3) * stark;
              p = nach + (e1 * cos(w) + e2 * sin(w)) * weit * zeit + n * hoch * zeit * (1.7 - 1.5 * zeit);
              gross = (0.025 + 0.03 * los3) * (0.6 + 0.4 * stark); da = da0 * (1.0 - smoothstep(0.6, 1.0, zeit)) * step(alter, 0.045);
            } else {
              // Der weißgelbe Kern. Voll blitzen nur die hellen (verlauf.ts hält sie auseinander), die anderen glimmen nur auf.
              p = nach + n * 0.14 * stark;
              gross = (aMehr.x > 0.5 ? 1.5 : 0.6) * stark; da = da0 * exp(-alter / 0.007) * (aMehr.x > 0.5 ? 1.0 : 0.55);
            }
          } else {
            alter = uU - aZeit.y;
            vec3 ort = bahn(aZeit.z), vor = richtung(aZeit.z);
            if (art == ${ART.abfang}) { p = ort; gross = 0.8; da = step(0.0, alter) * exp(-alter / 0.008); }
            else {
              vec3 streu = vec3(los, los2, los3) - 0.5;
              p = ort + (vor * (1.4 + 2.2 * los2) + streu * 2.6) * (max(alter, 0.0) / 0.05);
              gross = 0.03 + 0.04 * los3; da = step(0.0, alter) * (1.0 - smoothstep(0.02, 0.055, alter));
            }
          }
          // Nach der Implosion ist nichts mehr da.
          da *= 1.0 - step(${PHASE.implosion.toFixed(3)}, uU);
          da *= 1.0 - verdeckt(p);
          float mass;
          bool flach = dot(flachA, flachA) > 0.0;
          vec3 welt = inDieWelt(p + (flachA * position.x + flachB * position.y) * gross, mass);
          // Zur Kamera gedreht: die Ecke liegt entlang ihrer Rechts- und Hochachse.
          if (!flach) welt += (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y) * gross * mass;
          vWelt = welt;
          vec4 ort = projectionMatrix * viewMatrix * vec4(welt, 1.0);
          vEck = position.xy; vArt = aTeil.x; vDa = da; vAlter = alter; vZufall = los; vHell = aMehr.x;
          gl_Position = da > 0.002 ? ort : vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform float uFunk; varying vec2 vEck; varying float vArt; varying float vDa; varying float vAlter; varying float vZufall; varying float vHell; varying vec3 vWelt;
        ${RAHMEN_PUNKTE}
        float wuerfel(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1, 0)), f.x), mix(wuerfel(i + vec2(0, 1)), wuerfel(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          gl_FragDepth = tiefeVorDemGlas(vWelt);
          int art = int(vArt + 0.5);
          float r = length(vEck), rand = 1.0 - smoothstep(0.85, 1.0, r);
          vec3 c = vec3(0.0); float deckt = 0.0;
          if (art == ${ART.kern}) c = (vec3(1.8, 1.7, 1.4) * exp(-r * r * 9.0) + vec3(1.0, 0.6, 0.15) * exp(-r * r * 3.0)) * vDa;
          else if (art == ${ART.schein}) c = vec3(1.0, 0.45, 0.1) * exp(-r * r * 4.5) * 0.55 * vDa;
          else if (art == ${ART.startfeuer}) c = (vec3(1.0, 0.55, 0.16) * exp(-r * r * 4.0) * 0.8 + vec3(1.0, 0.92, 0.7) * exp(-r * r * 22.0)) * vDa;
          else if (art == ${ART.ring}) {
            float w = rausch(vEck * 1.8 + vZufall * 20.0) * 0.65 + rausch(vEck * 4.5 - vZufall * 11.0) * 0.35;
            deckt = exp(-r * r * 2.6) * rand * smoothstep(0.15, 0.75, w + (1.0 - r) * 0.35) * vDa * 0.62;
            // Von unten, also aus der Mitte des Starts, orange angestrahlt.
            c = (mix(vec3(0.2, 0.18, 0.18), vec3(0.52, 0.48, 0.45), w) + vec3(1.0, 0.42, 0.08) * exp(-max(vAlter, 0.0) / 0.018) * (1.0 - 0.6 * r)) * deckt;
          } else if (art == ${ART.ball}) {
            // Zerfranster Rand und dunkle Schlieren, die durch die Glut rollen; unten am hellsten.
            float w = rausch(vEck * 2.4 + vZufall * 9.0 + vec2(0.0, -vAlter * 90.0)), fein_ = rausch(vEck * 6.0 - vZufall * 4.0 + vec2(vAlter * 70.0, -vAlter * 110.0));
            float kern = (1.0 - smoothstep(0.5, 0.92, r + (w - 0.5) * 0.9 + (fein_ - 0.5) * 0.45)) * rand * vDa;
            float unten = smoothstep(0.7, -0.7, vEck.y);
            float schliere = smoothstep(0.48, 0.72, fein_ * 0.6 + w * 0.4) * smoothstep(0.004, 0.022, vAlter);
            vec3 glut = mix(vec3(0.5, 0.07, 0.015), vec3(1.35, 0.52, 0.06), exp(-vAlter / 0.022));
            glut = mix(glut, vec3(1.7, 1.35, 0.7), unten * exp(-vAlter / 0.014) * 0.8);
            glut = mix(glut, vec3(0.09, 0.04, 0.035), schliere * (1.0 - unten * 0.6));
            c = glut * kern; deckt = kern * 0.86;
          } else if (art == ${ART.wolke}) {
            float w = rausch(vEck * 2.0 + vZufall * 20.0) * 0.65 + rausch(vEck * 4.8 - vZufall * 7.0 + vec2(0.0, -vAlter * 40.0)) * 0.35;
            deckt = (1.0 - smoothstep(0.45, 0.95, r + (w - 0.5) * 1.3)) * vDa * 0.9 * rand;
            float unten = smoothstep(0.5, -0.8, vEck.y), innen = smoothstep(0.52, 0.8, rausch(vEck * 3.5 + vZufall * 31.0));
            c = (vec3(0.075, 0.055, 0.06) * (0.6 + w) + vec3(0.46, 0.4, 0.37) * smoothstep(0.0, 0.9, dot(vEck, vec2(-0.7, 0.6))) * w
              // Von innen glimmt er noch, von unten leuchtet das Feuer hinein.
              + vec3(1.25, 0.4, 0.05) * (innen * 0.8 + unten * 0.5) * exp(-max(vAlter, 0.0) / 0.026)) * deckt;
          } else if (art == ${ART.auswurf}) c = vec3(1.4, 0.7, 0.2) * exp(-r * r * 4.0) * vDa;
          else if (art == ${ART.blitz}) c = (vec3(1.0, 0.72, 0.4) * exp(-r * r * 5.0) * 0.75 + vec3(1.3, 1.25, 1.1) * exp(-r * r * 40.0)) * rand * vDa;
          else if (art == ${ART.abfang}) {
            // Greller Stern zwischen den Welten.
            float strahl = exp(-abs(vEck.x * vEck.y) * 90.0) * (1.0 - r);
            c = (vec3(0.85, 0.92, 1.2) * exp(-r * r * 12.0) * 1.6 + vec3(0.6, 0.75, 1.0) * max(strahl, 0.0) * 0.8) * rand * vDa;
          } else c = vec3(1.25, 0.9, 0.55) * exp(-r * r * 4.0) * vDa * (0.7 + 0.3 * sin(uFunk * 20.0 + vZufall * 50.0));
          gl_FragColor = vec4(c, deckt);
        }`,
    }));
    feuer.name = 'planetenfeuer';

    this.netze = [koerper, spur, feuer];
    // Ohne Freiblick (freiblick.ts): Flammen und Rauch zwischen Auge und Figur zerfielen sonst in Rasterpunkte. `bleibtFest` allein nähme nur die Durchsicht am Arm.
    this.netze.forEach((n, i) => { n.material.userData.ohneFreiblick = true; n.frustumCulled = false; n.raycast = () => {}; n.renderOrder = i === 0 ? 5 : 3 + i; });
    this.stelle(0);
  }
  /** Zu sehen nur, solange Raketen oder ihr Rauch unterwegs sind. */
  stelle(u: number): void { for (const n of this.netze) n.visible = u > SICHTBAR.von && u < SICHTBAR.bis; }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); n.material.dispose(); } }
}

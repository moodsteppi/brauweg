/**
 * Die Technik am kleinen Planeten: der silberne Rahmen um die Scheiben, die Zierkante der Platte und darunter die Konsole voller Knöpfe, Lichter und Bildschirme. Alles EIN Netz mit eigenem Programm,
 * also ein Zeichenaufruf: Das Silber spiegelt ein gerechnetes Zimmer, und jedes Licht blinkt allein aus seiner Farbe, einer Zahl je Ecke und der Zeit. Keine einzige Lampe der Szene.
 *
 * Heil laufen die Lichter mit `uZeit`. Während der Inkursion hängen sie an `uU`: Sie werden hektisch und rot, fallen bei der Implosion kurz aus und laufen beim Zurückdrehen rückwärts.
 * Rahmenteile, die dem Alien von oben die Sicht nähmen, verschwinden für es (`oben`), wie das Gelenk gleichen Namens im Haus.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { KONSOLE, KLETTERKABEL } from '@brauweg/schuhkarton-kern/jagd/technik';
import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { kabelteile } from './kabel';
import { LEISTE, SOCKEL } from './tisch';
import { PHASE } from './verlauf';

const P = PLANETARIUM;
/** Halbe Breite der Konsole und bis wohin sie reicht: dicht unter die Platte. */
export const KONSOLENMASS = { halb: KONSOLE.halb, hoehe: KONSOLE.hoehe - 0.006 } as const;

export const ART = { silber: 0, licht: 1, schirm: 2, uhr: 3, lack: 4, metall: 5, kabel: 6, griff: 7 } as const;
const SILBER = '#dfe4ea', TAFEL = '#3a404c', SCHWARZ = '#14161b';

/** Sammelt Teile zu einem Netz. `daten`: bei Lichtern (Phase, Takt, Laufnummer, Länge der Reihe), bei Schirmen und Uhren (u, v, Phase, 0). */
export class Teilesammler {
  private readonly ort: number[] = [];
  private readonly normale: number[] = [];
  private readonly farbe: number[] = [];
  private readonly art: number[] = [];
  private readonly daten: number[] = [];
  private readonly obenWeg: number[] = [];
  private readonly index: number[] = [];

  /** `lang`: bei Kabeln je Ecke die Länge vom Anfang, sie ersetzt die erste Zahl. */
  nimm(g: BufferGeometry, lage: Matrix4, farbe: string, art: number, daten: readonly number[] = [0, 0, 0, 0], oben: boolean | number = false, lang?: readonly number[]): void {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv'), c = new Color(farbe).convertLinearToSRGB(), v = new Vector3(), dreh = new Matrix4().extractRotation(lage), ab = this.art.length;
    const flaeche = art === ART.schirm || art === ART.uhr;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(lage); this.ort.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix4(dreh); this.normale.push(v.x, v.y, v.z);
      this.farbe.push(c.r, c.g, c.b); this.art.push(art); this.obenWeg.push(Number(oben));
      this.daten.push(...(flaeche ? [uv.getX(i), uv.getY(i), daten[0]!, 0] : lang ? [lang[i]!, daten[1]!, daten[2]!, daten[3]!] : daten));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(ab + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.index.push(ab + i);
    g.dispose();
  }
  geometrie(): BufferGeometry {
    const g = new BufferGeometry(), setze = (name: string, w: number[], n: number): void => { g.setAttribute(name, new BufferAttribute(new Float32Array(w), n)); };
    setze('position', this.ort, 3); setze('normal', this.normale, 3); setze('aFarbe', this.farbe, 3); setze('aArt', this.art, 1); setze('aDaten', this.daten, 4); setze('aOben', this.obenWeg, 1);
    g.setIndex(this.index);
    return g;
  }
}

/** So dünn sieht das Alien das Kletterkabel (Halbmesser): wie den Faden der Zahnseide im Bad. */
const ALIENFADEN = 0.06;
/** Das Programm für alles hier, auch den Hebel. Braucht `uMitte`, `uZeit`, `uU`, `uFunk`, `uSog` und `uOben`. */
export function technikstoff(uniforms: ShaderMaterial['uniforms']): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aFarbe; attribute float aArt; attribute vec4 aDaten; attribute float aOben;
      uniform float uOben;
      varying vec3 vWelt; varying vec3 vNormale; varying vec3 vFarbe; varying float vArt; varying vec4 vDaten;
      void main() {
        // aOben 1: fürs Alien weg. aOben 2 (der Kern des Kletterkabels): fürs Alien nur so dick wie die Zahnseide, sonst verdeckte er, wer daran hängt.
        vec3 ort = position - normal * (aOben > 1.5 && uOben > 0.5 ? ${(KLETTERKABEL.radius - ALIENFADEN).toFixed(3)} : 0.0);
        vec4 welt = modelMatrix * vec4(ort, 1.0);
        vWelt = welt.xyz; vNormale = normalize(mat3(modelMatrix) * normal); vFarbe = aFarbe; vArt = aArt; vDaten = aDaten;
        gl_Position = aOben > 0.5 && aOben < 1.5 && uOben > 0.5 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * welt;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uMitte; uniform float uZeit; uniform float uU; uniform float uFunk; uniform float uSog;
      varying vec3 vWelt; varying vec3 vNormale; varying vec3 vFarbe; varying float vArt; varying vec4 vDaten;

      float wuerfel(float x) { return fract(sin(x * 91.7) * 43758.5453); }
      /** Das gespiegelte Zimmer: unten warmes Holz, ein heller Saum am Horizont, darüber die Wand und ein kühles Deckenlicht mit zwei Fenstern. */
      vec3 zimmer(vec3 r) {
        vec3 c = mix(vec3(0.28, 0.27, 0.32), vec3(0.62, 0.6, 0.64), smoothstep(-0.9, -0.06, r.y));
        // Ein dunkles Band darunter: Erst der harte Wechsel macht aus Grau Chrom.
        c *= 1.0 - 0.55 * smoothstep(-0.5, -0.32, r.y) * (1.0 - smoothstep(-0.22, -0.1, r.y));
        c = mix(c, vec3(0.96, 0.94, 0.9), smoothstep(-0.08, 0.02, r.y));
        c = mix(c, vec3(0.42, 0.4, 0.56), smoothstep(0.08, 0.42, r.y));
        c = mix(c, vec3(0.8, 0.86, 1.0), smoothstep(0.55, 0.95, r.y));
        float wo = atan(r.x, r.z);
        c += vec3(0.75, 0.8, 0.9) * (smoothstep(0.9, 1.0, cos(wo - 2.4)) + 0.6 * smoothstep(0.93, 1.0, cos(wo + 0.9))) * smoothstep(0.0, 0.25, r.y) * (1.0 - smoothstep(0.5, 0.8, r.y));
        return c;
      }
      /** Wie die Technik gerade läuft: x die Zeit, y wie aufgeregt (0 bis 1), z 0 bei der Implosion. */
      vec3 lauf() {
        float los = step(0.0001, uU);
        return vec3(mix(uZeit, uU * 90.0, los), smoothstep(0.08, 0.6, uU), 1.0 - step(${(PHASE.implosion - 0.006).toFixed(3)}, uU) * (1.0 - step(${(PHASE.ring + 0.012).toFixed(3)}, uU)));
      }
      /** Was vom Planeten her leuchtet: ruhig bläulich, in der Inkursion Blitze und Glut. */
      vec3 planet() {
        float wild = smoothstep(0.18, 0.4, uU), zuckt = step(0.72, wuerfel(floor(uFunk * 7.0) + 3.0)) * step(0.45, uU);
        vec3 glut = mix(vec3(0.95, 0.5, 0.18), vec3(1.25, 0.24, 0.08), uSog) * (0.8 + 0.2 * sin(uFunk * 9.0)) + vec3(0.6, 0.65, 0.8) * zuckt * 0.5;
        return mix(vec3(0.16, 0.26, 0.5), glut, wild);
      }

      void main() {
        vec3 n = normalize(vNormale), v = normalize(cameraPosition - vWelt), r = reflect(-v, n);
        vec3 zumPlanet = uMitte - vWelt; float weit = length(zumPlanet); zumPlanet /= weit;
        float vomPlanet = max(dot(n, zumPlanet), 0.0) / (1.0 + weit * weit * 0.28);
        vec3 licht = vec3(0.3, 0.3, 0.36) + vec3(0.62, 0.6, 0.55) * max(dot(n, normalize(vec3(-0.45, 0.75, -0.5))), 0.0) + vec3(0.1, 0.14, 0.24) * max(n.x, 0.0);
        vec3 c;
        int art = int(vArt + 0.5);
        if (art == ${ART.silber}) {
          float fresnel = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          c = zimmer(r) * vFarbe * (0.94 + 0.3 * fresnel);
          // Scharfe Glanzkanten und das Licht vom Planeten darin.
          c += vec3(1.0, 0.98, 0.94) * pow(max(dot(r, normalize(vec3(-0.45, 0.75, -0.5))), 0.0), 60.0) * 1.1;
          c += planet() * (vomPlanet * 1.3 + pow(max(dot(r, zumPlanet), 0.0), 10.0) * 0.8) * (0.3 + 0.7 * smoothstep(0.0, 0.3, uU));
        } else if (art == ${ART.licht}) {
          vec3 t = lauf();
          float takt = vDaten.y * (1.0 + 2.2 * t.y), an;
          // Eine Reihe läuft durch, ein einzelnes blinkt in seinem eigenen Takt.
          if (vDaten.w > 0.5) an = 1.0 - smoothstep(0.6, 2.2, mod(t.x * (1.2 + 2.0 * t.y) * vDaten.y - vDaten.z, vDaten.w));
          else an = step(0.42, fract(t.x * takt * 0.45 + vDaten.x)) * step(0.12, wuerfel(floor(t.x * takt * 0.2 + vDaten.x * 7.0) + vDaten.x));
          vec3 ton = mix(vFarbe, vec3(1.0, 0.16, 0.1), t.y * step(wuerfel(vDaten.x * 13.0), t.y));
          c = ton * (0.22 + 1.05 * an * t.z) + vec3(0.5) * an * t.z * pow(max(dot(n, v), 0.0), 6.0) * 0.35;
        } else if (art == ${ART.schirm}) {
          vec3 t = lauf(); vec2 q = vDaten.xy; float phase = vDaten.z * 6.28;
          vec3 ton = mix(vec3(0.25, 1.0, 0.55), vec3(1.0, 0.28, 0.12), t.y);
          float gitter = step(0.94, fract(q.x * 8.0)) + step(0.94, fract(q.y * 5.0));
          float kurve = 0.5 + (0.17 + 0.1 * t.y) * sin(q.x * (9.0 + 8.0 * t.y) + t.x * 2.2 + phase) + 0.07 * sin(q.x * 31.0 - t.x * 3.0 + phase) + t.y * 0.22 * (wuerfel(floor(q.x * 22.0 + floor(t.x * 5.0))) - 0.5);
          c = vec3(0.015, 0.04, 0.035) + ton * gitter * 0.08 + ton * (1.0 - smoothstep(0.015, 0.05, abs(q.y - kurve))) * 1.1 + ton * 0.05;
          c *= t.z * (0.85 + 0.15 * sin(q.y * 140.0));
          float rahmen = step(min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)), 0.035);
          c = mix(c + zimmer(r) * 0.05, vec3(0.06, 0.07, 0.09), rahmen);
        } else if (art == ${ART.uhr}) {
          vec3 t = lauf(); vec2 q = vDaten.xy - vec2(0.5, 0.42); float weg = length(vDaten.xy - 0.5);
          float w = atan(q.x, q.y);
          c = vec3(0.92, 0.9, 0.82) * licht;
          float teil = step(0.85, fract(w * 6.0)) * step(0.27, length(q)) * step(length(q), 0.36) * step(abs(w), 1.2);
          c = mix(c, vec3(0.1), teil);
          c = mix(c, vec3(0.8, 0.12, 0.08), step(0.6, w) * step(w, 1.2) * step(0.36, length(q)) * step(length(q), 0.41));
          // Der Zeiger zittert ruhig in der Mitte und schlägt in der Inkursion in den roten Bereich.
          float zeiger = (mix(-0.5 + 0.18 * sin(t.x * 0.7 + vDaten.z * 9.0), 0.95 + 0.2 * sin(t.x * 4.0 + vDaten.z * 20.0), t.y) + 0.04 * sin(t.x * 11.0 + vDaten.z)) * t.z + (1.0 - t.z) * -1.15;
          vec2 spitz = vec2(sin(zeiger), cos(zeiger));
          float ab = abs(q.x * spitz.y - q.y * spitz.x);
          c = mix(c, vec3(0.75, 0.08, 0.06), (1.0 - smoothstep(0.012, 0.022, ab)) * step(0.0, dot(q, spitz)) * step(length(q), 0.37));
          c = mix(c, vec3(0.1), step(length(q), 0.05));
          // Ring aus Silber und draußen die Tafel.
          c = mix(c, zimmer(r) * vec3(0.9), step(0.43, weg));
          c = mix(c, vec3(0.05, 0.055, 0.07), step(0.5, weg));
          c += zimmer(r) * 0.06 * step(weg, 0.43);
        } else if (art == ${ART.lack}) {
          c = vFarbe * licht * 1.05 + zimmer(r) * 0.09 + vec3(1.0) * pow(max(dot(r, normalize(vec3(-0.45, 0.75, -0.5))), 0.0), 30.0) * 0.45;
          c += planet() * vomPlanet * 0.5 * vFarbe;
        } else if (art == ${ART.kabel}) {
          vec3 t = lauf();
          c = vFarbe * licht * 0.95 + zimmer(r) * 0.06 + vec3(1.0) * pow(max(dot(r, normalize(vec3(-0.45, 0.75, -0.5))), 0.0), 18.0) * 0.22;
          // Ab und zu läuft ein Puls von der Konsole weg; in der Inkursion öfter und rot, beim Zurückdrehen zu ihr zurück.
          float weg = mod(vDaten.x - t.x * (3.2 + 2.0 * t.y) - vDaten.y * 31.0, mix(17.0, 6.0, t.y));
          float puls = exp(-pow((weg - 0.6) / 0.28, 2.0));
          c += mix(vec3(0.3, 0.85, 1.0), vec3(1.0, 0.25, 0.1), t.y) * puls * t.z;
        } else if (art == ${ART.griff}) {
          vec3 t = lauf();
          // Leuchtet leise und atmet, damit man den Weg hinauf sieht.
          c = vFarbe * (0.62 + 0.28 * sin(uZeit * 1.6 - vDaten.y * 6.0)) + vec3(0.25) * pow(max(dot(n, v), 0.0), 4.0);
          c = mix(c, vec3(1.0, 0.3, 0.15) * 0.7, t.y * 0.6);
        } else {
          c = vFarbe * licht + zimmer(r) * 0.16 + planet() * vomPlanet * 0.5;
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

const zufall = (i: number, was: number): number => { const s = Math.sin(i * 127.1 + was * 311.7) * 43758.5453; return s - Math.floor(s); };
const LICHTER = ['#5cff8a', '#ffd14a', '#4fd6ff', '#ff5a4a', '#e07bff', '#ffffff'] as const, LACKE = ['#d8443a', '#e6b53d', '#3f8fd0', '#46a86a', '#e9e4d6', '#c96aa8', '#24262c'] as const;

/** Eine Seite der Konsole: `s` läuft quer, `y` hoch, `t` aus der Wand heraus. */
function seite(t: Teilesammler, nr: number, fein: boolean): void {
  const H = KONSOLENMASS.halb, basis = new Matrix4().makeRotationY((nr * Math.PI) / 2).setPosition(P.x, 0, P.z);
  const lage = (s: number, y: number, tief: number, dreh?: Matrix4): Matrix4 => { const m = basis.clone().multiply(new Matrix4().makeTranslation(s, y, H + tief)); return dreh ? m.multiply(dreh) : m; };
  const liegend = new Matrix4().makeRotationX(Math.PI / 2), ecken = fein ? 6 : 5;
  let z = nr * 997;
  const los = (): number => zufall(++z, nr + 1);
  const kasten = (s: number, y: number, tief: number, b: number, h: number, d: number, farbe: string, art: number = ART.lack, daten?: number[], dreh?: Matrix4): void => t.nimm(new BoxGeometry(b, h, d), lage(s, y, tief, dreh), farbe, art, daten);
  // Mantel und Deckel, kein Boden: Der liegt immer an der Wand.
  const rund = (s: number, y: number, tief: number, r: number, d: number, farbe: string, art: number = ART.lack, daten?: number[]): void => {
    t.nimm(new CylinderGeometry(r * 0.86, r, d, ecken, 1, true), lage(s, y, tief, liegend), farbe, art, daten);
    t.nimm(new CircleGeometry(r * 0.86, ecken), lage(s, y, tief + d / 2), farbe, art, daten);
  };
  const licht = (s: number, y: number, r: number, farbe: string, daten: number[]): void => { t.nimm(new CircleGeometry(r * 1.45, ecken), lage(s, y, 0.022), SILBER, ART.silber); rund(s, y, 0.032, r, 0.022, farbe, ART.licht, daten); };

  const spalten = 4, reihen = 4, unten = 0.24, b = (2 * H - 0.16) / spalten, h = (KONSOLENMASS.hoehe - unten - 0.14) / reihen;
  // Jede Seite hat alles, nur an anderer Stelle.
  const arten = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 0, 1, 5, 7].map((a, i) => ({ a, w: zufall(i, nr * 31 + 5) })).sort((x, y) => x.w - y.w).map((x) => x.a);
  for (let reihe = 0; reihe < reihen; reihe++) for (let spalte = 0; spalte < spalten; spalte++) {
    const s = -H + 0.08 + b * (spalte + 0.5), y = unten + h * (reihe + 0.5), art = arten[reihe * spalten + spalte]!;
    kasten(s, y, 0.006, b - 0.045, h - 0.04, 0.012, (reihe + spalte) % 2 ? TAFEL : '#464c59', ART.metall);
    if (art === 0) {
      // Runde und eckige Knöpfe.
      const nx = fein ? 4 : 3;
      for (let i = 0; i < nx; i++) for (let j = 0; j < 2; j++) {
        const x = s + ((i + 0.5) / nx - 0.5) * (b - 0.12), q = y + (j - 0.5) * h * 0.4, farbe = LACKE[Math.floor(los() * LACKE.length)]!;
        if ((i + j + reihe) % 3 === 0) { kasten(x, q, 0.022, 0.085, 0.085, 0.02, SCHWARZ); kasten(x, q, 0.045, 0.062, 0.062, 0.028, farbe); } else { rund(x, q, 0.022, 0.048, 0.02, SILBER, ART.silber); rund(x, q, 0.052, 0.035, 0.045, farbe); }
      }
    } else if (art === 1) {
      // Reihen, die durchlaufen, darunter Einzellichter.
      const wie = fein ? 9 : 6, farbe = LICHTER[Math.floor(los() * 4)]!, tempo = 0.7 + los() * 0.8;
      for (let i = 0; i < wie; i++) licht(s + ((i + 0.5) / wie - 0.5) * (b - 0.1), y + h * 0.22, fein ? 0.019 : 0.024, farbe, [los(), tempo, i, wie]);
      for (let i = 0; i < (fein ? 10 : 6); i++) { const je = fein ? 5 : 3; licht(s + (((i % je) + 0.5) / je - 0.5) * (b - 0.14), y - h * 0.05 - Math.floor(i / je) * h * 0.22, 0.026, LICHTER[Math.floor(los() * LICHTER.length)]!, [los(), 0.5 + los() * 1.4, 0, 0]); }
    } else if (art === 2) {
      t.nimm(new BoxGeometry(b - 0.1, h - 0.09, 0.03), lage(s, y, 0.022), SCHWARZ, ART.lack);
      // Nur die Vorderseite ist der Schirm.
      t.nimm(flach(b - 0.13, h - 0.12), lage(s, y, 0.04), SCHWARZ, ART.schirm, [los(), 0, 0, 0]);
    } else if (art === 3) {
      for (const dx of [-0.25, 0.25]) t.nimm(flach(Math.min(b * 0.44, h - 0.08), Math.min(b * 0.44, h - 0.08)), lage(s + dx * b, y + 0.01, 0.022), SILBER, ART.uhr, [los(), 0, 0, 0]);
    } else if (art === 4) {
      // Kippschalter, jeder mit seinem Lämpchen darüber.
      const wie = fein ? 5 : 3;
      for (let i = 0; i < wie; i++) {
        const x = s + ((i + 0.5) / wie - 0.5) * (b - 0.1), oben = los() > 0.5 ? 1 : -1;
        kasten(x, y - h * 0.08, 0.02, 0.055, 0.11, 0.016, SCHWARZ);
        t.nimm(new CylinderGeometry(0.014, 0.02, 0.1, 6), lage(x, y - h * 0.08 + oben * 0.03, 0.065, new Matrix4().makeRotationX(Math.PI / 2 - oben * 0.5)), SILBER, ART.silber);
        licht(x, y + h * 0.27, 0.02, LICHTER[Math.floor(los() * 4)]!, [los(), 0.4 + los(), 0, 0]);
      }
    } else if (art === 5) {
      // Schieber in ihren Schlitzen und daneben ein großer Drehschalter.
      for (let i = 0; i < 3; i++) { const x = s - b * 0.28 + i * 0.1, wo = (los() - 0.5) * (h - 0.18); kasten(x, y, 0.016, 0.018, h - 0.11, 0.008, SCHWARZ); kasten(x, y + wo, 0.04, 0.07, 0.04, 0.045, LACKE[Math.floor(los() * LACKE.length)]!); }
      const x = s + b * 0.2, w = (los() - 0.5) * 3;
      rund(x, y, 0.02, 0.13, 0.018, SILBER, ART.silber); rund(x, y, 0.052, 0.09, 0.05, SCHWARZ);
      kasten(x - Math.sin(w) * 0.05, y + Math.cos(w) * 0.05, 0.082, 0.018, 0.08, 0.008, '#f4efe2', ART.lack, undefined, new Matrix4().makeRotationZ(w));
    } else if (art === 6) {
      // Lüftungsgitter.
      kasten(s, y, 0.014, b - 0.14, h - 0.1, 0.006, SCHWARZ);
      const wie = fein ? 7 : 4;
      for (let i = 0; i < wie; i++) kasten(s, y + ((i + 0.5) / wie - 0.5) * (h - 0.13), 0.03, b - 0.15, 0.02, 0.022, SILBER, ART.silber, undefined, new Matrix4().makeRotationX(0.5));
    } else {
      // Buchsen, aus denen die Kabel kommen.
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
        const x = s + (i - 1) * b * 0.27, q = y + (j - 0.5) * h * 0.4;
        rund(x, q, 0.026, 0.06, 0.028, SILBER, ART.silber); rund(x, q, 0.046, 0.036, 0.016, SCHWARZ);
        if (los() > 0.55) { rund(x, q, 0.085, 0.032, 0.07, LACKE[Math.floor(los() * LACKE.length)]!); licht(x + 0.075, q + 0.05, 0.012, LICHTER[0], [los(), 1.2, 0, 0]); }
      }
    }
  }
  // Oben eine Leuchtleiste, die ganz herumläuft, unten ein Sockel.
  const leiste = fein ? 28 : 16;
  for (let i = 0; i < leiste; i++) kasten(-H + 0.1 + ((i + 0.5) / leiste) * (2 * H - 0.2), KONSOLENMASS.hoehe - 0.075, 0.012, (2 * H - 0.2) / leiste - 0.02, 0.035, 0.024, '#4fd6ff', ART.licht, [zufall(i, nr), 1, i + nr * leiste, leiste]);
  kasten(0, 0.13, 0.008, 2 * H - 0.05, 0.16, 0.016, SCHWARZ, ART.metall);
}
/** Ein Rechteck zur Seite +z, mit Koordinaten von 0 bis 1. */
function flach(b: number, h: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-b / 2, -h / 2, 0, b / 2, -h / 2, 0, b / 2, h / 2, 0, -b / 2, h / 2, 0]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Rahmen, Zierkante und Konsole. */
export function technikteile(fein: boolean): BufferGeometry {
  const t = new Teilesammler(), H = KONSOLENMASS.halb, h = KONSOLENMASS.hoehe;
  const gefast = (b: number, hoch: number, tief: number, x: number, y: number, q: number, farbe: string = SILBER, art: number = ART.silber, oben = false): void =>
    t.nimm(new RoundedBoxGeometry(b, hoch, tief, 1, Math.min(b, hoch, tief) * 0.32), new Matrix4().makeTranslation(P.x + x, y, P.z + q), farbe, art, undefined, oben);

  // Silberne Kanten um den Körper der Konsole; der selbst ist aus Pappe (tisch.ts) und gehört damit zum Haus wie jedes Möbel.
  for (const x of [-1, 1]) for (const q of [-1, 1]) gefast(0.13, h - 0.004, 0.13, x * H, h / 2, q * H);
  for (const s of [-1, 1]) for (const y of [0.05, h - 0.035]) { gefast(2 * H + 0.08, 0.07, 0.09, 0, y, s * (H + 0.012)); gefast(0.09, 0.066, 2 * H - 0.05, s * (H + 0.012), y, 0); }
  for (let nr = 0; nr < 4; nr++) seite(t, nr, fein);

  // Die Zierkante der Platte, knapp außen davor.
  const T = P.tisch + 0.012;
  for (const s of [-1, 1]) { gefast(2 * T + 0.05, 0.1, 0.05, 0, P.boden - P.platte / 2, s * T, SILBER, ART.silber, true); gefast(0.05, 0.096, 2 * T - 0.05, s * T, P.boden - P.platte / 2, 0, SILBER, ART.silber, true); }
  // Die Fassung, in der die Scheiben stehen.
  for (const s of [-1, 1]) {
    gefast(2 * LEISTE, SOCKEL, 2 * P.glas, s * (P.glas - LEISTE), P.boden + SOCKEL / 2, 0, SILBER, ART.silber, true);
    gefast(2 * P.glas - 4 * LEISTE, SOCKEL - 0.004, 2 * LEISTE, 0, P.boden + (SOCKEL - 0.004) / 2, s * (P.glas - LEISTE), SILBER, ART.silber, true);
  }
  // Pfosten und Deckelrahmen sieht auch das Alien: Sie sind so dünn, dass sie ihm nichts verstellen, und ohne sie wüsste es nicht, dass dort ein Kasten steht.
  const ab = P.boden + SOCKEL, hoch = P.hoehe - ab;
  for (const x of [-1, 1]) for (const q of [-1, 1]) {
    gefast(LEISTE, hoch + 0.016, LEISTE, x * (P.glas - LEISTE / 2), ab - 0.02 + (hoch + 0.016) / 2, q * (P.glas - LEISTE / 2));
    t.nimm(new SphereGeometry(0.075, fein ? 12 : 8, fein ? 8 : 5), new Matrix4().makeTranslation(P.x + x * (P.glas - LEISTE / 2), P.hoehe + 0.05, P.z + q * (P.glas - LEISTE / 2)), SILBER, ART.silber);
  }
  for (const s of [-1, 1]) {
    gefast(LEISTE + 0.006, LEISTE, 2 * P.glas - 2 * LEISTE, s * (P.glas - LEISTE / 2), P.hoehe - LEISTE / 2, 0);
    gefast(2 * P.glas - 2 * LEISTE, LEISTE - 0.004, LEISTE + 0.006, 0, P.hoehe - LEISTE / 2 - 0.002, s * (P.glas - LEISTE / 2));
  }
  // Der Bock für den Hebel; die Stange darauf bewegt sich (hebel.ts).
  for (const s of [-1, 1]) t.nimm(new RoundedBoxGeometry(0.16, 0.12, 0.035, 1, 0.012), new Matrix4().makeTranslation(P.hebel.x, P.boden + 0.08, P.hebel.z + s * 0.085), SILBER, ART.silber);
  // Die Platte darunter steht auf dem Papierkreis der Sabotage (maschinen.ts, 3,4 cm hoch) und muss deutlich darüber hinausragen: Auf gleicher Höhe flackern beide.
  t.nimm(new RoundedBoxGeometry(0.24, 0.06, 0.22, 1, 0.012), new Matrix4().makeTranslation(P.hebel.x, P.boden + 0.03, P.hebel.z), SILBER, ART.silber);
  // Das Schild an der Seite zur Tür.
  t.nimm(new RoundedBoxGeometry(1.1, 0.2, 0.02, 1, 0.008), new Matrix4().makeTranslation(P.x, P.boden - P.platte + 0.15, P.z - P.tisch - 0.05), SILBER, ART.silber, undefined, true);
  for (const [u, y] of [[-0.4, -0.04], [0.4, 0.04]] as const) t.nimm(new CylinderGeometry(0.026, 0.026, 0.014, 8), new Matrix4().makeTranslation(P.x + u, P.boden - P.platte + 0.15 + y, P.z - P.tisch - 0.064).multiply(new Matrix4().makeRotationX(Math.PI / 2)), SCHWARZ, ART.lack, undefined, true);
  return t.geometrie();
}

export class Technik {
  readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  /** Die Kabel (kabel.ts), mit demselben Werkstoff. */
  readonly kabel: Mesh<BufferGeometry, ShaderMaterial>;
  /** `werte`: die Werte der Scheiben (`uMitte`, `uZeit`, `uU`, `uFunk`, `uSog`) und `uOben`. */
  constructor(fein: boolean, werte: ShaderMaterial['uniforms']) {
    this.netz = new Mesh(technikteile(fein), technikstoff(werte));
    this.netz.name = 'planetentechnik';
    this.netz.raycast = () => {};
    this.netz.geometry.computeBoundingSphere();
    this.kabel = new Mesh(kabelteile(fein), this.netz.material);
    this.kabel.name = 'planetenkabel';
    this.kabel.raycast = () => {};
    this.kabel.geometry.computeBoundingSphere();
  }
  entsorgen(): void { this.netz.geometry.dispose(); this.kabel.geometry.dispose(); this.netz.material.dispose(); }
}

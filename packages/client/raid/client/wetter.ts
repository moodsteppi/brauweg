// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/wetter.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Wetter (Aufgabe 7e89eec3, an Toms Wolken angeschlossen 23.12.): klar → bedeckt → leichter Regen in ruhigen Übergängen, dazu ferne
// Rauchsäulen und nachts Feuerschein am Horizont. Wolken, Mond und Sterne macht wolken.ts, Staub, Asche und Blätter apokalypse/luft.ts –
// hier entsteht davon nichts, das Wetter stellt nur Deckung und Grau der Wolken (Wolken.wetterstufe), Bodennässe und Bodendunst.
// Der Verlauf hängt allein an Rundenzeit und Startzahl (wetterplan.ts): alle Spieler sehen dasselbe, ohne neues Feld im Netz.
// Kosten: zwei Zeichenaufrufe (Horizont; Regen nur, solange es regnet), am Handy 420 Regentropfen.
// Abschalten: ?ohnewetter. Proben: ?wetter=klar|bedeckt|regen hält das Wetter fest (werkzeug/proben/wetterbild.cjs).
import * as THREE from 'three';
import type { RundeInfo } from '../../../raid-kern/src/protokoll.ts';
import { tonwerk } from './klang.ts';
import type { Stimmung } from './stimmung.ts';
import { anteil, lage, wetterBei, wetterSaat, type Wetterlage } from './wetterplan.ts';
import type { Wolken } from './wolken.ts';

const FEST: Record<string, number> = { klar: 0, bedeckt: 1, regen: 2 };
const SAEULEN = 6;

/** Feuerschein der brennenden Stadt (nachts) und ferne Rauchsäulen: ein Band am Horizont hinter allem, vor Himmel und Wolken */
function horizont() {
  const uniforme = { uZeit: { value: 0 }, uNacht: { value: 0 }, uRegen: { value: 0 }, uDunst: { value: new THREE.Color() } };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforme, transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false, side: THREE.BackSide, forceSinglePass: true,
    vertexShader: 'varying vec3 vR; void main() { vR = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z *= 0.999998; }',
    fragmentShader: /* glsl */ `
      uniform float uZeit, uNacht, uRegen; uniform vec3 uDunst; varying vec3 vR;
      float zufall(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(zufall(i), zufall(i + vec2(1, 0)), f.x), mix(zufall(i + vec2(0, 1)), zufall(i + 1.0), f.x), f.y); }
      void main() {
        vec3 d = normalize(vR); float h = max(d.y, 0.0), az = atan(d.x, d.z);
        // Feuerschein: warmes Band, je Himmelsrichtung verschieden stark, langsam pulsierend; cos/sin statt az, damit im Süden keine Naht steht
        float brand = .42 + .58 * smoothstep(.25, .85, rausch(vec2(cos(az), sin(az)) * 2.3 + 7.0 + uZeit * .02)) * (.85 + .15 * sin(uZeit * .7 + az * 5.0));
        float schein = exp(-h * 3.4) * brand * smoothstep(.35, .9, uNacht) * .24 * (1.0 - .4 * uRegen) * (1.0 - smoothstep(.28, .5, h)); // flach genug, dass er über die Dächer reicht
        vec4 s = vec4(1.3, .30, .05, schein); // satt statt hell: heller kippt es im Tonemapping ins Braune
        // die nächste Rauchsäule in dieser Richtung: vom Wind gebeugt, unten nachts glühend
        float w = az - h * h * 2.5, teil = 6.28318 / ${SAEULEN}.0, i = floor(w / teil), fi = mod(i, ${SAEULEN}.0), mitte = (i + .5 + .3 * sin(fi * 7.3)) * teil;
        float hoch = .20 + .16 * fract(fi * .618 + .3), q = (w - mitte) / (.010 + h * .26 + .002 * fi);
        if (abs(q) < 1.5 && h < hoch * 1.1) {
          vec2 p = vec2(q * 1.4 + fi * 3.1, h * 42.0 - uZeit * .12); float wirbel = rausch(p) * .55 + rausch(p * 2.1 + 4.0) * .3 + rausch(p * 4.3) * .15;
          float a = (1.0 - smoothstep(.3, 1.0, abs(q) + (wirbel - .5) * .9)) * smoothstep(-.012, .004, d.y) * (1.0 - smoothstep(hoch * .35, hoch, h + (wirbel - .5) * .05));
          a *= mix(.62, .6, uNacht) * (1.0 - uRegen * .45);
          // weit weg: der Dunst des Tages liegt davor, sonst stünden schwarze Striche am Himmel
          vec3 rauch = mix(mix(vec3(.17, .155, .15), uDunst * .55, .4), vec3(.012, .011, .012), uNacht) * (.75 + .5 * wirbel) + vec3(.95, .3, .07) * uNacht * exp(-h * 60.0) * .8;
          float A = a + s.a * (1.0 - a); s = vec4((rauch * a + s.rgb * s.a * (1.0 - a)) / max(A, 1e-4), A);
        }
        if (s.a < .003) discard;
        // Der PC mischt linear in ein Zwischenbild und tönt danach, das Handy tönt hier und mischt fertig auf den Schirm. Volle Farbe tönen und
        // dann abschwächen ergab dort Braun statt Dunkelrot. Darum nachts die Deckung vor der Tonkurve einrechnen (am PC dasselbe Ergebnis);
        // tags bleibt es beim Mischen danach, sonst sähen die Rauchsäulen am Handy anders aus
        float vor = mix(1.0, s.a, uNacht), deck = s.a;
        #ifdef TONE_MAPPING // nur beim Zeichnen auf den Schirm gesetzt: dort fehlt der Kontrast des Zwischenbilds, das Nachtblau dahinter machte Violett daraus
          float durch = 1.0 - schein; durch *= durch; deck = 1.0 - (1.0 - s.a) * durch * durch;
        #endif
        gl_FragColor = vec4(s.rgb * vor, deck);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= s.a / vor;
      }`,
  });
  // nur das Band von 2 Grad unter bis 30 Grad über dem Horizont: darüber ist nichts zu sehen und nichts zu bezahlen
  const oben = THREE.MathUtils.degToRad(60), netz = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 6, 0, Math.PI * 2, oben, THREE.MathUtils.degToRad(92) - oben), material);
  netz.name = 'wetter-horizont'; netz.frustumCulled = false; netz.matrixAutoUpdate = false; netz.renderOrder = -4; // nach den Wolken (-5), vor Feuer, Rauch und Glas
  return { netz, uniforme };
}

/** Dachkarte: 32 × 32 Felder zu 1 m um die Kamera mit der Höhe, unter der es trocken bleibt. Wandert mit (umlaufende Adressen), je Bild
 *  werden nur wenige Felder neu gerechnet. So fällt im Haus kein Regen, durch Fenster und Tür sieht man ihn draußen trotzdem. */
const DACH_N = 32, FREI = -1e4;
class Dachkarte {
  private daten = new Float32Array(DACH_N * DACH_N).fill(FREI);
  private fuer = new Int32Array(DACH_N * DACH_N * 2).fill(0x7fffffff);
  readonly textur = new THREE.DataTexture(this.daten, DACH_N, DACH_N, THREE.RedFormat, THREE.FloatType);
  constructor(private hoehe: (x: number, z: number) => number) { this.textur.needsUpdate = true; }
  /** x, z in three-Koordinaten; höchstens `zahl` Felder rechnen (das erste Mal alle) */
  nachziehen(x: number, z: number, zahl: number) {
    const x0 = Math.floor(x) - DACH_N / 2, z0 = Math.floor(z) - DACH_N / 2; let neu = 0;
    for (let j = 0; j < DACH_N && neu < zahl; j++) for (let i = 0; i < DACH_N && neu < zahl; i++) {
      const wx = x0 + i, wz = z0 + j, k = (((wz % DACH_N) + DACH_N) % DACH_N) * DACH_N + (((wx % DACH_N) + DACH_N) % DACH_N);
      if (this.fuer[k * 2] === wx && this.fuer[k * 2 + 1] === wz) continue;
      this.fuer[k * 2] = wx; this.fuer[k * 2 + 1] = wz; this.daten[k] = this.hoehe(wx + 0.5, wz + 0.5); neu++;
    }
    if (neu) this.textur.needsUpdate = true;
  }
}

const sicht4 = new THREE.Vector4();
/** Regentropfen in einem Kasten um die Kamera, der mitwandert (Lage im Eckpunktprogramm: an der Welt fest, an den Kastenrändern umgeschlagen) */
function regentropfen(anzahl: number, radius: number, hoehe: number, dach: THREE.Texture, deckung: number) {
  const basis = new THREE.PlaneGeometry(1, 1), geometrie = new THREE.InstancedBufferGeometry(), keime = new Float32Array(anzahl * 4);
  geometrie.setIndex(basis.index); for (const k of ['position', 'uv']) geometrie.setAttribute(k, basis.attributes[k]);
  for (let i = 0; i < keime.length; i++) keime[i] = anteil(i + 99991);
  geometrie.setAttribute('keim', new THREE.InstancedBufferAttribute(keime, 4)); geometrie.instanceCount = 0;
  const uniforme = { uZeit: { value: 0 }, uNacht: { value: 0 }, uStaerke: { value: 0 }, uBild: { value: new THREE.Vector2(1, 1) }, uDach: { value: dach }, uKasten: { value: new THREE.Vector3(radius * 2, hoehe, radius * 2) } };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforme, transparent: true, depthWrite: false, fog: false, forceSinglePass: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uZeit; uniform vec3 uKasten; uniform highp sampler2D uDach; attribute vec4 keim; varying vec2 vUv; varying float vAbstand;
      void main() {
        vUv = uv; vec3 v = vec3(1.4, -9.5 - keim.w * 2.0, .56), w = keim.xyz * uKasten + v * uZeit, ecke = cameraPosition - uKasten * vec3(.5, .45, .5);
        w = ecke + mod(w - ecke, uKasten);
        ivec2 feld = ivec2(mod(floor(w.xz), ${DACH_N}.0));
        if (w.y < texelFetch(uDach, feld, 0).r) { vAbstand = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // unter Dach
        vec4 blick = viewMatrix * vec4(w, 1.0); vAbstand = -blick.z;
        vec3 achse = normalize((viewMatrix * vec4(v, 0.0)).xyz), quer = normalize(cross(achse, normalize(blick.xyz))); // Strich längs der Fallrichtung
        blick.xyz += quer * position.x * .02 * (1.0 + vAbstand * .06) + achse * position.y * (.5 + keim.y * .35);
        gl_Position = projectionMatrix * blick;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNacht, uStaerke; uniform vec2 uBild; uniform vec3 uKasten; varying vec2 vUv; varying float vAbstand;
      void main() {
        float weit = uKasten.x * .5, sicht = smoothstep(.5, 1.5, vAbstand) * (1.0 - smoothstep(weit * .55, weit, vAbstand)), quer = length(gl_FragCoord.xy / uBild - .5);
        sicht *= mix(.45, 1.0, smoothstep(.06, .22, quer)); // um das Fadenkreuz dünner: dort sucht man den Gegner
        float a = (1.0 - abs(vUv.x * 2.0 - 1.0)) * smoothstep(0.0, .35, vUv.y) * (1.0 - smoothstep(.6, 1.0, vUv.y)) * ${deckung.toFixed(2)} * sicht * uStaerke;
        if (a < .004) discard;
        gl_FragColor = vec4(mix(vec3(.95, .98, 1.04), vec3(.16, .17, .21), uNacht), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const netz = new THREE.Mesh(geometrie, material); netz.name = 'wetter-regen'; netz.frustumCulled = false; netz.matrixAutoUpdate = false; netz.renderOrder = 31; netz.visible = false;
  netz.onBeforeRender = (r) => { r.getCurrentViewport(sicht4); uniforme.uBild.value.set(sicht4.z, sicht4.w); };
  return { netz, uniforme, anzahl };
}

/** Leises Regenrauschen aus dem Rauschpuffer des Spiels: draußen offen, drinnen dumpf und halb so laut. Läuft nur, solange es regnet */
class Regenklang {
  private lauf: { q: AudioBufferSourceNode[]; tief: BiquadFilterNode; g: GainNode } | null = null;
  private stumm = 0;
  setzen(dt: number, regen: number, drinnen: boolean) {
    const w = tonwerk(); if (!w || w.ctx.state !== 'running') return;
    const { ctx } = w, t = ctx.currentTime;
    if (regen > 0.02) this.stumm = 0; else if (!this.lauf || (this.stumm += dt) > 3) { if (this.lauf) { for (const q of this.lauf.q) q.stop(); this.lauf.g.disconnect(); this.lauf = null; } return; }
    if (!this.lauf) {
      const hoch = ctx.createBiquadFilter(), tief = ctx.createBiquadFilter(), g = ctx.createGain(); hoch.type = 'highpass'; hoch.frequency.value = 380; tief.type = 'lowpass'; tief.frequency.value = drinnen ? 620 : 5200; tief.Q.value = 0.3; g.gain.value = 0;
      hoch.connect(tief).connect(g).connect(w.haupt);
      // zwei verschieden schnelle Schleifen: der Puffer ist nur 2 s lang, allein hörte man ihn sich wiederholen
      const q = [1, 0.77].map((r, i) => { const s = ctx.createBufferSource(); s.buffer = w.rauschen; s.loop = true; s.playbackRate.value = r; s.connect(hoch); s.start(t, i * 0.7); return s; });
      this.lauf = { q, tief, g };
    }
    this.lauf.g.gain.setTargetAtTime(regen * (drinnen ? 0.045 : 0.05), t, 0.5); // drinnen nimmt schon der Tiefpass das meiste weg
    this.lauf.tief.frequency.setTargetAtTime(drinnen ? 620 : 5200, t, 0.18);
  }
}

export interface WetterAnschluss {
  handy: boolean;
  /** weniger Teilchen (Handy, Onboard) */
  sparsam: boolean;
  runde: RundeInfo | null;
  stimmung: Stimmung;
  wolken: Wolken | null;
  /** Höhe, unter der es an der Stelle (three x, z) trocken bleibt; FREI-Wert −1e4 = offener Himmel */
  dach: (x: number, z: number) => number;
}

export class Wetter {
  readonly gruppe = new THREE.Group();
  /** Probe: Bewegung anhalten (Bild mit und ohne Figur vergleichbar) */
  anhalten = false;
  jetzt: Wetterlage = lage(0);
  /** Bodennässe 0 … 1: kommt mit dem Regen, trocknet langsam */
  nass = 0;
  readonly saat: number;
  /** festgehaltenes Wetter (Probe) oder null */
  fest: number | null;
  private readonly an: WetterAnschluss | null;
  private readonly band = horizont();
  private readonly dach: Dachkarte;
  private readonly regen: ReturnType<typeof regentropfen>;
  private readonly klang = new Regenklang();
  private zeit = 0;
  private erstes = true;

  constructor(szene: THREE.Scene, an: WetterAnschluss, params: URLSearchParams) {
    this.saat = wetterSaat(an.runde); this.fest = FEST[params.get('wetter') ?? ''] ?? null; this.an = params.has('ohnewetter') ? null : an;
    this.dach = new Dachkarte(an.dach); this.regen = regentropfen(an.handy ? 420 : an.sparsam ? 600 : 1500, an.sparsam ? 8 : 13, an.sparsam ? 9 : 13, this.dach.textur, an.sparsam ? 0.42 : 0.3);
    if (!this.an) return;
    this.gruppe.name = 'wetter'; this.gruppe.add(this.band.netz, this.regen.netz); szene.add(this.gruppe);
  }

  /** je Bild nach Rundenbild und Stimmung, vor Wolken und Zeichnen. rundenzeit in s bei Tempo 1, null = keine Runde */
  schritt(dt: number, rundenzeit: number | null, nacht: number, kamera: THREE.Vector3, drinnen: boolean) {
    const an = this.an; if (!an) return;
    if (!this.anhalten) this.zeit += dt;
    const ziel = this.fest !== null ? lage(this.fest) : rundenzeit !== null ? wetterBei(rundenzeit, this.saat) : lage(0), erstes = this.erstes, sofort = erstes || this.fest !== null; this.erstes = false;
    // weich nachgeführt: ein Sprung der Uhr (Beitritt mitten in der Runde) soll nicht hart umschalten
    const j = this.jetzt = lage(this.jetzt.stufe + (ziel.stufe - this.jetzt.stufe) * (sofort ? 1 : Math.min(1, dt * 1.5)));
    const nassZiel = Math.min(1, j.regen * 1.5); this.nass += (nassZiel - this.nass) * (sofort ? 1 : Math.min(1, dt * (nassZiel > this.nass ? 0.2 : 0.03)));
    if (an.wolken) { an.wolken.wetterstufe = j.stufe; this.band.uniforme.uDunst.value.copy(an.wolken.dunst); }
    an.stimmung.dunst = 1 + 0.2 * j.regen * (1 - nacht); // nachts liegt schon dichter Nebel: mehr davon verschluckt Gegner
    const b = this.band.uniforme; b.uZeit.value = this.zeit; b.uNacht.value = nacht; b.uRegen.value = j.regen;
    const r = this.regen, u = r.uniforme; r.netz.visible = j.regen > 0.02;
    if (r.netz.visible) {
      this.dach.nachziehen(kamera.x, kamera.z, erstes ? 1e9 : Math.min(12, Math.ceil(dt * 360))); // ein Feld kostet bis 0,03 ms; Sprinten braucht rund 250 Felder je Sekunde
      u.uZeit.value = this.zeit % 1000; u.uNacht.value = nacht; u.uStaerke.value = Math.min(1, j.regen * 1.4); (r.netz.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(r.anzahl * Math.min(1, j.regen * 1.2));
    }
    this.klang.setzen(dt, j.regen, drinnen);
  }

  beschreibung() { const j = this.jetzt; return `${j.stufe < 0.5 ? 'klar' : j.stufe < 1.5 ? 'bedeckt' : 'regen'} ${j.stufe.toFixed(2)} nass ${this.nass.toFixed(2)}`; }
}

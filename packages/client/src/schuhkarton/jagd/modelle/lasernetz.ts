/**
 * Das Netz der Weltraumspinne im Spinnentunnel, im Bild: fünf Ebenen aus Laserfäden, jede mit einer anderen Lücke (netzform.ts), an leuchtenden Seidentröpfchen an den Ziegeln verankert.
 *
 * Jeder Faden ist ein Strich von A nach B, den die Grafikkarte zur Kamera dreht: innen hell, außen ein breiter, durchsichtiger Saum. Alle zusammen sind ein Zeichenaufruf, ohne Licht und
 * ohne Nachleuchten. Wo sie hängen, wird hier gerechnet und nicht dort: Dieselben Punkte misst netzprobe.test.ts gegen den Umriss der Figuren. Ist niemand in der Nähe, steht alles still.
 */
import { Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';

import { NETZMITTE, ebeneVor, ebeneX, netzoffen } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import type { MenschId, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme, mische, stufe } from '../../modelle/mensch/rechnen';
import type { Netzlage } from '../netzbild';
import { bauscht, faeden, fadenlinie, netzpunkt, SPEICHEN, speiche, type Faden } from '../netzform';
import { gangboden } from './gangbogen';

export interface Netzgast extends Punkt { mensch: MenschId; netz?: Netzlage | null }

/** Halbe Breite (m) eines Fadens mit Saum: am Rand der Lücke kräftiger als dahinter, an den Ziegeln ein Tropfen. */
const DICK = { rand: 0.034, faden: 0.021, speiche: 0.025, tropfen: 0.05 } as const;
/** So weit offen steht eine Ebene, vor der niemand wartet, und so viel geht sie dabei hin und her. */
const RUHE = { offen: 0.66, atmet: 0.12 } as const;
/** So weit (m) schwingt sie längs des Gangs nach, so schnell und so lange. */
const NACH = { weit: 0.085, schnell: 19, zaeh: 3.4 } as const;
/** Für die Kreatur, wer auf ihr sitzt, und den Flitzer geht sie ganz auf: Ab hier (m) fängt es an, und so nah ist sie offen. */
const GROSS = { ab: 1.7, ganz: 0.95 } as const;
/** So schnell (je Sekunde) folgt sie, und so schnell klingt ein Blitz ab. */
const FOLGT = 26, WEICHT = 17, ERLISCHT = 3.2;
/** Wie deutlich eine Ebene ist, solange man selbst vor einer anderen steht, und für alle, die nur zuschauen. */
const DECKT = { naechste: 0.34, weiter: 0.24, hinten: 0.22, fremd: 0.9 } as const;
const TEILE = { speiche: 2, ring: 3 } as const;

interface Strich { nr: number; f: Faden; teil: number; teile: number; /** An welcher Speiche, für den Blitz. */ bei: number }
interface Ebene { offen: number; weicht: number; /** Nachschwingen: Stärke und seit wann. */ stark: number; seit: number; blitz: number; bei: number }

export class Lasernetz {
  readonly netz: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly striche: Strich[] = [];
  private readonly tropfen: { nr: number; i: number }[] = [];
  private readonly a: InstancedBufferAttribute;
  private readonly b: InstancedBufferAttribute;
  private readonly art: InstancedBufferAttribute;
  private readonly ebenen: Ebene[] = Array.from({ length: NETZ.ebenen }, () => ({ offen: RUHE.offen, weicht: 0, stark: 0, seit: 9, blitz: 0, bei: 0 }));
  private gaeste: readonly Netzgast[] = [];
  private grosse: readonly Punkt[] = [];
  private ich: MenschId | null = null;
  private readonly war = new Map<MenschId, string>();
  private uhr = 0;
  private steht = false;

  /** So deutlich ist jede Ebene gerade zu sehen, 0 bis 1. */
  private readonly deckt: number[] = Array.from({ length: NETZ.ebenen }, () => DECKT.fremd);

  /** `sanft`: Wer es ruhig mag, dem schwingt und flackert nichts nach. */
  constructor(private readonly sanft = false) {
    for (let nr = 0; nr < NETZ.ebenen; nr++) for (const f of faeden(nr)) {
      const ring = f.a[1] === f.b[1], teile = f.rand ? 1 : ring ? TEILE.ring : TEILE.speiche;
      for (let teil = 0; teil < teile; teil++) this.striche.push({ nr, f, teil, teile, bei: f.a[0] });
      if (!ring) this.tropfen.push({ nr, i: f.a[0] });
    }
    const n = this.striche.length + this.tropfen.length, form = new InstancedBufferGeometry();
    form.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    form.setIndex([0, 1, 2, 0, 2, 3]);
    const neu = (je: number): InstancedBufferAttribute => new InstancedBufferAttribute(new Float32Array(n * je), je).setUsage(DynamicDrawUsage);
    form.setAttribute('aA', (this.a = neu(3)));
    form.setAttribute('aB', (this.b = neu(3)));
    // Halbe Breite, Helligkeit, Deckung.
    form.setAttribute('aArt', (this.art = neu(3)));
    form.instanceCount = n;
    const stoff = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uKern: { value: new Color('#fff1ff') }, uFaden: { value: new Color('#ff5be1') }, uSaum: { value: new Color('#8a2be8') } },
      vertexShader: /* glsl */ `
        attribute vec3 aA, aB; attribute vec3 aArt; varying vec3 vOrt; varying vec2 vHell;
        void main() {
          vec3 a = (modelViewMatrix * vec4(aA, 1.0)).xyz, b = (modelViewMatrix * vec4(aB, 1.0)).xyz, weg = b - a;
          float lang = length(weg), dick = aArt.x;
          vec3 laengs = lang > 1e-4 ? weg / lang : vec3(1.0, 0.0, 0.0), blick = normalize(-(a + b)), quer = cross(laengs, blick);
          // Schaut man genau daran entlang, hat ein Strich keine Seite mehr; dann ist jede recht.
          quer = length(quer) > 1e-3 ? normalize(quer) : vec3(0.0, 1.0, 0.0);
          float u = mix(-dick, lang + dick, position.x);
          // Aus der Ferne nie dünner als ein Bildpunkt, sonst flimmert es.
          float breit = max(dick, 0.0022 * -a.z);
          vOrt = vec3(u / dick, position.y, lang / dick); // Dicht vor der Linse läge ein Faden quer über dem ganzen Bild, und weit hinten hängen sie alle übereinander.
          vHell = vec2(aArt.y, aArt.z * smoothstep(0.35, 1.5, -a.z) * mix(1.0, 0.5, smoothstep(3.0, 7.0, -a.z)));
          gl_Position = projectionMatrix * vec4(a + laengs * u + quer * position.y * breit, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uKern, uFaden, uSaum; varying vec3 vOrt; varying vec2 vHell;
        void main() {
          // Erst hier: Zwischen den Ecken gerechnet, wären die runden Enden überall.
          float d = length(vec2(max(max(-vOrt.x, vOrt.x - vOrt.z), 0.0), vOrt.y));
          if (d > 1.0) discard;
          float kern = 1.0 - smoothstep(0.14, 0.3, d), faden = 1.0 - smoothstep(0.34, 0.52, d), saum = (1.0 - d) * (1.0 - d);
          vec3 farbe = mix(mix(uSaum, uFaden, faden), uKern, max(kern, clamp(vHell.x - 1.0, 0.0, 1.0) * faden));
          gl_FragColor = vec4(farbe, vHell.y * max(faden * min(1.0, 0.5 + 0.5 * vHell.x), saum * 0.75 * min(1.6, vHell.x)));
          #include <colorspace_fragment>
        }`,
    });
    this.netz = new Mesh(form, stoff);
    Object.assign(this.netz, { name: 'lasernetz', frustumCulled: false, renderOrder: 3 });
    this.lege();
  }

  /** `grosse`: wo gerade die Kreatur oder der Flitzer ist. `ich`: Warten zwei vor derselben Ebene, schwingt sie im eigenen Bild für einen selbst. */
  setze(gaeste: readonly Netzgast[], grosse: readonly Punkt[], ich: MenschId | null): void { this.gaeste = gaeste; this.grosse = grosse; this.ich = ich; }
  /** Nur zu sehen, wo der Tunnel zu sehen ist: Von oben liegt ein Deckel darauf. */
  zeige(an: boolean): void { this.netz.visible = an; }
  neu(): void { this.war.clear(); for (const e of this.ebenen) Object.assign(e, { offen: RUHE.offen, weicht: 0, stark: 0, seit: 9, blitz: 0 }); this.steht = false; }

  aktualisieren(dt: number): void {
    this.uhr += dt;
    const da = this.gaeste.filter((g) => g.netz), ruhig = da.length === 0 && this.grosse.every((g) => Math.abs(g.x - ebeneX(2)) > 2 * NETZ.abstand + GROSS.ab || Math.abs(g.z - NETZMITTE) > 1);
    if (!this.netz.visible) return;
    let regt = !ruhig;
    for (const [nr, e] of this.ebenen.entries()) {
      let offen = RUHE.offen + (this.sanft ? 0 : RUHE.atmet * Math.sin(this.uhr * 1.9 + nr * 1.3)), weicht = 0, vor = -1, genau = false;
      for (const { mensch, netz } of da) {
        const n = netz!, eben = ebeneVor(n), u = n.dauer > 0 ? n.seit / n.dauer : 0, rang = mensch === this.ich ? 1 : 0;
        if (n.lage === 'huscht') { weicht = Math.max(weicht, bauscht((nr - eben!) * n.hin, Math.min(1, u))); if (nr === eben && vor < 2) { offen = 1; vor = 2; genau = true; } }
        else if (n.lage === 'zurueck') { if (nr === ebeneVor({ platz: n.platz - n.hin, hin: n.hin })) weicht = Math.max(weicht, stufe(0, 0.16, u) * (1 - stufe(0.84, 1, u))); }
        else if (nr === eben && rang > vor) { offen = n.lage === 'steht' ? netzoffen(n.seit, n.folge) : 0.25; vor = rang; genau = n.lage === 'steht'; }
      }
      for (const g of this.grosse) if (Math.abs(g.z - NETZMITTE) < 1) weicht = Math.max(weicht, 1 - stufe(GROSS.ganz, GROSS.ab, Math.abs(g.x - ebeneX(nr))));
      e.offen += (offen - e.offen) * (1 - Math.exp(-(genau ? 2 : 1) * FOLGT * dt));
      e.weicht = weicht > e.weicht ? weicht : mische(weicht, e.weicht, Math.exp(-WEICHT * dt));
      e.seit += dt;
      e.blitz *= Math.exp(-ERLISCHT * dt);
      regt ||= e.weicht > 0.002 || e.blitz > 0.01 || e.seit < 1.6;
    }
    this.merke(da);
    this.blende(da, dt);
    // Ohne jemanden darin genügt ein Atemzug alle paar Bilder; die Fäden bewegen sich dann kaum.
    if (regt || !this.steht || (this.bilder = (this.bilder + 1) % 3) === 0) this.lege();
    this.steht = true;
  }
  private bilder = 0;

  /** Für einen selbst zählt nur die nächste Ebene: Die dahinter treten zurück, sonst sähe man vor lauter Fäden die Lücke nicht. */
  private blende(da: readonly Netzgast[], dt: number): void {
    const n = da.find((g) => g.mensch === this.ich)?.netz, eben = n ? ebeneVor(n) : null, u = n?.lage === 'huscht' ? n.seit / n.dauer : 0;
    for (let nr = 0; nr < this.deckt.length; nr++) {
      const vor = n && eben !== null ? (nr - eben) * n.hin : null, soll = vor === null ? DECKT.fremd : vor < 0 ? DECKT.hinten : vor === 0 ? 1 : vor === 1 ? mische(DECKT.naechste, 1, stufe(0.55, 1, u)) : DECKT.weiter / (vor - 1);
      this.deckt[nr] = soll + (this.deckt[nr]! - soll) * Math.exp(-11 * dt);
    }
  }

  /** Wer eben durch eine Ebene kam, hinter dem schwingt sie nach; wer hängenblieb, dessen Faden blitzt. */
  private merke(da: readonly Netzgast[]): void {
    for (const g of da) {
      const n = g.netz!, eben = ebeneVor(n), jetzt = `${n.lage} ${n.platz} ${n.hin} ${n.lage === 'huscht' && n.seit > n.dauer / 2 ? 2 : 1}`;
      if (this.war.get(g.mensch) === jetzt) continue;
      this.war.set(g.mensch, jetzt);
      if (eben === null) continue;
      const e = this.ebenen[eben]!;
      if (n.lage === 'huscht' && n.seit > n.dauer / 2) Object.assign(e, { stark: n.hin, seit: 0 });
      if (n.lage === 'zuckt' || n.lage === 'zurueck') Object.assign(e, { stark: 0.8 * n.hin, seit: 0, blitz: 1, bei: naechste(eben, 0, 0.72) });
    }
    if (this.war.size > da.length) for (const id of this.war.keys()) if (!da.some((g) => g.mensch === id)) this.war.delete(id);
  }

  private lege(): void {
    const { a, b, art } = this, A = a.array as Float32Array, B = b.array as Float32Array, C = art.array as Float32Array;
    let n = 0;
    /** So weit liegt ein Punkt gerade neben seiner Ebene: am meisten in der Mitte zwischen Lücke und Wand, an der Wand gar nicht. */
    const neben = (nr: number, q: number, y: number): number => {
      const e = this.ebenen[nr]!;
      if (this.sanft || e.seit > 1.6) return 0;
      const wand = klemme(Math.min(0.85 - Math.abs(q), 1.7 - y, y) / 0.3, 0, 1);
      return NACH.weit * e.stark * Math.exp(-NACH.zaeh * e.seit) * Math.sin(NACH.schnell * e.seit) * wand * (1 - e.weicht);
    };
    const setze = (nr: number, p: { q: number; y: number }, r: { q: number; y: number }, dick: number, hell: number): void => {
      const x = ebeneX(nr), boden = gangboden(x);
      A.set([x + neben(nr, p.q, p.y), boden + p.y, NETZMITTE + p.q], n * 3);
      B.set([x + neben(nr, r.q, r.y), boden + r.y, NETZMITTE + r.q], n * 3);
      C.set([dick, hell, this.deckt[nr]!], n * 3);
      n++;
    };
    let letzter: Faden | null = null, linie: ReturnType<typeof fadenlinie> = [];
    for (const s of this.striche) {
      const e = this.ebenen[s.nr]!;
      if (s.f !== letzter) { linie = fadenlinie(s.nr, s.f, e.offen, e.weicht, s.teile); letzter = s.f; }
      const fern = Math.abs(((s.bei - e.bei + 1.5 * SPEICHEN) % SPEICHEN) - SPEICHEN / 2), blitz = e.blitz * (0.45 + 1.6 * Math.max(0, 1 - fern / 2.2)) * (this.sanft ? 1 : 0.75 + 0.25 * Math.sin(this.uhr * 83 + s.bei));
      // Wenn sie offen ist, leuchtet ihr Rand: Daran sieht man den Augenblick, auch ohne auf den Ring zu schauen.
      const hell = (s.f.rand ? 0.85 + 0.5 * stufe(0.6, 1, e.offen) : 0.7) + blitz;
      setze(s.nr, linie[s.teil]!, linie[s.teil + 1]!, (s.f.rand ? DICK.rand : s.f.a[1] === s.f.b[1] ? DICK.faden : DICK.speiche) * (1 + 0.9 * blitz), hell);
    }
    for (const { nr, i } of this.tropfen) {
      const e = this.ebenen[nr]!, p = netzpunkt(nr, i, 0.985, e.offen, 0);
      setze(nr, p, { q: p.q, y: p.y - 0.014 }, DICK.tropfen * (0.85 + 0.3 * Math.abs(Math.sin(i * 7.7))), 1 + e.blitz);
    }
    a.needsUpdate = b.needsUpdate = art.needsUpdate = true;
  }
  entsorgen(): void { this.netz.geometry.dispose(); this.netz.material.dispose(); }
}
/** Die Speiche, deren Ende am Rand der Lücke dieser Stelle am nächsten ist. */
function naechste(nr: number, q: number, y: number): number {
  let beste = 0, weit = Infinity;
  for (let i = 0; i < SPEICHEN; i++) { const s = speiche(nr, i); if (s.aussen - s.innen < 0.05) continue; const p = netzpunkt(nr, i, 0, 0.5), d = Math.hypot(p.q - q, p.y - y); if (d < weit) { weit = d; beste = i; } }
  return beste;
}

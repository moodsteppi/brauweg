/**
 * Was bleibt, wenn das Alien jemanden gegen eine Wand wirft: eine Delle in seiner Form, ringsum abgeplatzter Putz und Risse, am Boden ein paar Brocken. Sie bleibt die ganze Runde.
 * An der Pappe des Schuhkartons bröckelt nichts, dort knickt es.
 *
 * Alle Dellen sind EIN Zeichenaufruf mit festem Vorrat, wie die Dellen der Faust im Boden (risse.ts). Die Form ist gezeichnet und liegt dicht vor der Wand, in Schichten: Umriss, Putz,
 * dunkler Rand, Grund. Wer darin steckt, schaut deshalb ganz heraus.
 *
 * Für das Alien sind die Wände abgeschnitten, und wer daran klebt, schwebte in der Luft. Solange er hängt und herunterkippt, steht dort deshalb wieder ein ausgezacktes Stück Wand hinter
 * ihm (`stuecke`). Von hinten sieht man hindurch: Dann stünde es zwischen dem Alien und ihm, und nur sein Rand und ein paar Striche sagen, dass da eine Wand ist.
 */
import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';

import { raumBei } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Delle, Wandhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE, lage, wuerfel } from '../../modelle/stil-haus';
import { tiefe } from '../ebene';
import { SCHNITT } from './formen';
import { KARTONSCHNITT } from './karton';

export interface Dellenmodell {
  gruppe: Group;
  /** `dellen`: alle dieser Runde. `klebt`: wer gerade hängt, auch wenn der Server seine Delle noch nicht gemeldet hat, und wie viel Wand er für das Alien braucht, 0 bis 1. `vonOben`: Die Wände sind abgeschnitten. */
  stelle: (dellen: readonly Delle[], klebt: readonly { halt: Wandhalt; wand: number }[], zeit: number, vonOben: boolean) => void;
  entsorgen: () => void;
}

/** Zu den Dellen der Runde kommt höchstens die eigene, die der Server noch nicht kennt, und je Alien eine frische. */
export const DELLEN_HOECHSTENS = WURF.dellen + 2;
const WACHSEN = 0.13;
/** Mitte der Form über den Füßen (m), und so weit liegen die Schichten vor der Wand. Weiter vorn als `vorn` ist nichts Flaches: Dort beginnt der Rücken. */
const MITTE = 0.64;
export const SCHICHT = { riss: 0.012, umriss: 0.016, putz: 0.021, rand: 0.027, grund: 0.033, tief: 0.039, vorn: 0.045 } as const;
/** Ton je Ecke: 0 Tinte, 1 ganz dunkel, 2 die Wand selbst, 3 der Putz darunter, 4 der Grund der Delle, 5 darin die hellere Stelle. */
const TINTE = 0, DUNKEL = 1, WAND = 2, PUTZ = 3, GRUND = 4, HELL = 5;
/** Was nur an der Wand zu sehen ist und was nur an der Pappe. */
const UEBERALL = 0, MAUER = 1, PAPPE = 2;
type P3 = readonly [number, number, number];

/** Der Körper, wie er in der Wand steckt: von, nach, halb so dick. Etwas größer als jede Figur, damit auch Mützen und breite Pinguine hineinpassen. */
const LEIB: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0.42, 0, 0.7, 0.2], [0, 0.94, 0, 1.0, 0.22], [0.12, 0.72, 0.52, 0.93, 0.09], [-0.12, 0.72, -0.54, 0.83, 0.09], [0.1, 0.4, 0.32, 0.04, 0.105], [-0.1, 0.4, -0.29, 0, 0.105],
];
/** So weit reicht der Umriss, um `mehr` vergrößert, in dieser Richtung von der Mitte aus. */
function umriss(w: number, mehr: number): number {
  const dx = Math.cos(w), dy = Math.sin(w);
  let weit = 0.1;
  for (let r = 0.1; r < 1.4; r += 0.015) {
    const x = dx * r, y = MITTE + dy * r;
    if (LEIB.some(([ax, ay, bx, by, d]) => { const ex = bx - ax, ey = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); return Math.hypot(x - ax - ex * u, y - ay - ey * u) < d + mehr; })) weit = r;
  }
  return weit;
}

class Zeichner {
  private readonly ort: number[] = [];
  private readonly art: number[] = [];
  private readonly index: number[] = [];
  /** `frei`: von beiden Seiten zu sehen. `boden`: Die Höhe zählt vom Fußboden und nicht von seinen Füßen. */
  ecke([x, y, z]: P3, ton: number, nur = UEBERALL, frei = 0, boden = 0): number { this.ort.push(x, y, z); this.art.push(ton, nur, frei, boden); return this.ort.length / 3 - 1; }
  /** Ein flaches Vieleck, von vorn gegen die Uhr. */
  flach(punkte: readonly P3[], ton: number, nur = UEBERALL, frei = 0, boden = 0): void {
    const nr = punkte.map((p) => this.ecke(p, ton, nur, frei, boden));
    for (let i = 1; i + 1 < nr.length; i++) this.index.push(nr[0]!, nr[i]!, nr[i + 1]!);
  }
  /** Ein Blatt um die Mitte. */
  blatt(n: number, weit: (w: number, i: number) => number, z: number, ton: number, nur = UEBERALL, dx = 0, dy = 0): void {
    const mitte = this.ecke([dx, MITTE + dy, z], ton, nur), ring = Array.from({ length: n }, (_, i) => { const w = (i / n) * 2 * Math.PI, r = weit(w, i); return this.ecke([Math.cos(w) * r + dx, MITTE + Math.sin(w) * r + dy, z], ton, nur); });
    ring.forEach((e, i) => this.index.push(mitte, e, ring[(i + 1) % n]!));
  }
  /** Ein Strich, der von `breit` auf `bis` dünner wird. */
  strich(a: readonly [number, number], b: readonly [number, number], breit: number, bis: number, z: number, ton: number, nur = UEBERALL): void {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    this.flach([[a[0] - nx * breit, a[1] - ny * breit, z], [b[0] - nx * bis, b[1] - ny * bis, z], [b[0] + nx * bis, b[1] + ny * bis, z], [a[0] + nx * breit, a[1] + ny * breit, z]], ton, nur);
  }
  dreieck(a: number, b: number, c: number): void { this.index.push(a, b, c); }
  viereck(a: number, b: number, c: number, d: number): void { this.index.push(a, b, c, a, c, d); }
  fertig(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.ort, 3));
    g.setAttribute('aTeil', new Float32BufferAttribute(this.art, 4));
    g.setIndex(this.index);
    return g;
  }
}

function delle(fein: boolean): BufferGeometry {
  const m = new Zeichner(), z = wuerfel(41), n = fein ? 64 : 40, auf = (w: number, r: number): [number, number] => [Math.cos(w) * r, MITTE + Math.sin(w) * r];
  const S = SCHICHT, zack = Array.from({ length: n }, () => z());
  // Risse, zuunterst: vom Rand nach außen, im Zickzack und immer dünner, mit Seitenästen.
  const risse = fein ? 11 : 8;
  for (let i = 0; i < risse; i++) {
    let w = ((i + 0.2 + z() * 0.5) / risse) * 2 * Math.PI, r = umriss(w, 0.02), breit = 0.024 + z() * 0.012;
    const weit = Math.min(1.42, r + 0.34 + z() * 0.42), teile = fein ? 4 : 3, schritt = (weit - r) / teile;
    for (let j = 0; j < teile; j++) {
      const w2 = w + (z() - 0.5) * 0.36, r2 = r + schritt, b2 = j === teile - 1 ? 0.003 : breit * 0.68;
      m.strich(auf(w, r), auf(w2, r2), breit, b2, S.riss, TINTE, MAUER);
      if (fein && j === 1) m.strich(auf(w2, r2), auf(w2 + (z() < 0.5 ? 0.3 : -0.3), r2 + 0.2), b2 * 0.8, 0.003, S.riss + 0.001, TINTE, MAUER);
      w = w2; r = r2; breit = b2;
    }
  }
  // Pappe reißt nicht, sie knickt: gerade Falze, auf der einen Seite dunkel, auf der anderen hell.
  for (let i = 0; i < 8; i++) {
    const w = ((i + 0.3 + z() * 0.4) / 8) * 2 * Math.PI, r = umriss(w, 0), a = auf(w, r), b = auf(w + (z() - 0.5) * 0.12, r + 0.42 + z() * 0.4), nx = -Math.sin(w) * 0.022, ny = Math.cos(w) * 0.022;
    m.strich([a[0] + nx, a[1] + ny], [b[0] + nx * 0.2, b[1] + ny * 0.2], 0.026, 0.004, S.riss, GRUND, PAPPE);
    m.strich([a[0] - nx, a[1] - ny], [b[0] - nx * 0.2, b[1] - ny * 0.2], 0.022, 0.004, S.riss + 0.001, HELL, PAPPE);
  }
  // Der abgeplatzte Putz ringsum, ausgezackt, mit Tinte umrandet.
  const platzt = (w: number, i: number): number => umriss(w, 0.07) + 0.02 + 0.15 * zack[i]! * (i % 2 ? 1 : 0.35);
  m.blatt(n, (w, i) => platzt(w, i) + 0.02, S.umriss, TINTE, MAUER);
  m.blatt(n, platzt, S.putz, PUTZ, MAUER);
  m.blatt(n, (w) => umriss(w, 0.075), S.umriss, TINTE, PAPPE);
  m.blatt(n, (w) => umriss(w, 0.055), S.putz, HELL, PAPPE);
  // Die Delle selbst. Ihr Grund sitzt etwas tiefer als der Rand: So liegt oben der Schatten der Kante darin, und unten fängt sie Licht.
  m.blatt(n, (w) => umriss(w, 0.025), S.rand, DUNKEL);
  m.blatt(n, (w) => umriss(w, -0.03), S.grund, GRUND, UEBERALL, 0.004, -0.03);
  m.blatt(fein ? 20 : 12, (w) => 0.26 + 0.05 * Math.sin(w * 3), S.tief, HELL, UEBERALL, 0.02, -0.12);
  // Fetzen, die vom Rand abstehen: an der Wand Tapete, am Karton die oberste Lage Pappe.
  for (let i = 0; i < (fein ? 9 : 6); i++) {
    const w = ((i + 0.6 * z()) / (fein ? 9 : 6)) * 2 * Math.PI, r = umriss(w, 0.06) + 0.1, b = 0.07 + z() * 0.05, vor = 0.05 + z() * 0.07, quer = (s: number, rr: number): [number, number] => [Math.cos(w) * rr - Math.sin(w) * s, MITTE + Math.sin(w) * rr + Math.cos(w) * s];
    const p = quer(-b, r + 0.12), q = quer(b, r + 0.12), sp = quer((z() - 0.5) * 0.06, r - 0.06);
    m.flach([[...p, S.putz + 0.004], [...q, S.putz + 0.004], [...sp, vor + 0.02]], TINTE, UEBERALL, 1);
    const innen = (a: readonly [number, number]): [number, number] => [a[0] * 0.8 + (p[0] + q[0] + sp[0]) / 15, a[1] * 0.8 + (p[1] + q[1] + sp[1]) / 15];
    m.flach([[...innen(p), S.putz + 0.012], [...innen(q), S.putz + 0.012], [...innen(sp), vor + 0.028]], WAND, UEBERALL, 1);
  }
  // Was herausgebrochen ist, liegt davor auf dem Boden: kleine Brocken, oben hell, an der Seite dunkel.
  for (let i = 0; i < (fein ? 12 : 7); i++) {
    const x = (z() - 0.5) * 1.5, vor = 0.16 + z() * 0.5, g = 0.035 + z() * 0.05, dreh = z() * 6.28, h = g * 0.9, e = (a: number, rr: number, y: number): P3 => [x + Math.cos(dreh + a) * rr, y, vor + Math.sin(dreh + a) * rr];
    const oben = [0, 1.7, 3.3, 4.8].map((a) => e(a, g * 0.75, h)), unten = [0, 1.7, 3.3, 4.8].map((a) => e(a, g, 0.02));
    m.flach([...oben].reverse(), PUTZ, MAUER, 1, 1);
    for (let k = 0; k < 4; k++) m.flach([unten[k]!, unten[(k + 1) % 4]!, oben[(k + 1) % 4]!, oben[k]!], k % 2 ? GRUND : TINTE, MAUER, 1, 1);
  }
  return m.fertig();
}

/** Das Stück Wand für das Alien: oben und an den Seiten ausgezackt, an der Bruchkante sieht man, wie dick es ist. Unten steht es auf der abgeschnittenen Mauer. */
function wandstueck(): BufferGeometry {
  const m = new Zeichner(), z = wuerfel(53), breit = 1.28, dick = 0.22, hoch = 1.72, rand: [number, number, number][] = [[breit, 0, 1]];
  // Gegen die Uhr: rechts hinauf, oben hinüber, links hinunter. Die Höhen zählen von den Füßen, nur die beiden unteren Ecken von der Mauer.
  for (const y of [0.3, 0.68, 1.02]) rand.push([breit + (z() - 0.65) * 0.3, y, 0]);
  for (let i = 0; i <= 8; i++) { const x = breit * (1 - i / 4) * 0.93; rand.push([x, hoch - 0.3 * Math.abs(x) ** 1.6 + (i % 2 ? 0.1 : -0.06) * (0.6 + z()), 0]); }
  for (const y of [1.02, 0.68, 0.3]) rand.push([-breit - (z() - 0.65) * 0.3, y, 0]);
  rand.push([-breit, 0, 1]);
  const mitte: P3 = [0, 0.7, 0];
  for (let i = 0; i + 1 < rand.length; i++) {
    const [ax, ay, ab] = rand[i]!, [bx, by, bb] = rand[i + 1]!;
    const nr = [m.ecke(mitte, WAND), m.ecke([ax, ay, 0], WAND, UEBERALL, 0, ab), m.ecke([bx, by, 0], WAND, UEBERALL, 0, bb)];
    m.dreieck(nr[0]!, nr[1]!, nr[2]!);
    // Die Bruchkante, mit Tinte abgesetzt, und davor ein schmaler Streifen, der auch von hinten zu sehen ist.
    const kante = (zv: number, zh: number, ton: number): void => m.viereck(m.ecke([ax, ay, zv], ton, UEBERALL, 1, ab), m.ecke([ax, ay, zh], ton, UEBERALL, 1, ab), m.ecke([bx, by, zh], ton, UEBERALL, 1, bb), m.ecke([bx, by, zv], ton, UEBERALL, 1, bb));
    kante(0, -0.03, TINTE); kante(-0.03, -dick, PUTZ);
    const ein = (x: number, y: number, b: number): readonly [number, number, number] => [x * 0.955, b ? y : 0.7 + (y - 0.7) * 0.95, b], [cx, cy, cb] = ein(ax, ay, ab), [dx, dy, db] = ein(bx, by, bb);
    m.viereck(m.ecke([ax, ay, 0.004], TINTE, UEBERALL, 1, ab), m.ecke([bx, by, 0.004], TINTE, UEBERALL, 1, bb), m.ecke([dx, dy, 0.004], TINTE, UEBERALL, 1, db), m.ecke([cx, cy, 0.004], TINTE, UEBERALL, 1, cb));
  }
  // Unten schließt sie an die Mauer an.
  m.dreieck(m.ecke(mitte, WAND), m.ecke([-breit, 0, 0], WAND, UEBERALL, 0, 1), m.ecke([breit, 0, 0], WAND, UEBERALL, 0, 1));
  return m.fertig();
}

/** Grundfarbe der Tapeten (stil-haus.ts), ohne ihr Muster. */
const WANDFARBE = { schlafzimmer: '#7fabb9', flur: '#dcb8a6', wohnzimmer: '#c9dcb4', kueche: '#f7e9c4', garage: '#a9a3b8', badezimmer: '#a9c9c4', heizraum: '#d9dccb', terrarien: '#4d4a72', wildgarten: '#c98f6a' } as const, PAPPFARBE = '#cda06c';
export const wandfarbe = (h: Wandhalt): string => (h.pappe ? PAPPFARBE : WANDFARBE[raumBei(h.x + h.nx * 0.2, h.z + h.nz * 0.2) ?? 'flur']);

const vec = (farbe: string): string => { const c = new Color(farbe); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
function stoffe(stueck: boolean): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uJetzt: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      attribute vec4 aTeil; // Ton, nur Mauer oder nur Pappe, frei, vom Boden
      attribute vec4 aArt;  // Zeitpunkt, Höhe der Füße, Pappe, wie weit das Stück Wand steht
      uniform float uJetzt;
      varying vec3 vFarbe;
      varying float vFrei;
      void main() {
        float t = clamp((uJetzt - aArt.x) / ${WACHSEN.toFixed(2)}, 0.0, 1.0), auf = 1.0 - (1.0 - t) * (1.0 - t), schnitt = mix(${SCHNITT.toFixed(2)}, ${KARTONSCHNITT.toFixed(2)}, aArt.z) - aArt.y;
        vec3 p = position;
        ${stueck ? 'if (aTeil.w > 0.5) p.y += schnitt;' : `
        // Die Brocken liegen erst da, wenn sie unten sind.
        if (aTeil.w > 0.5) p = vec3(p.x, p.y - aArt.y, p.z) * vec3(1.0, 1.0, step(0.35, uJetzt - aArt.x));
        else { p.xy = vec2(0.0, ${MITTE}) + (p.xy - vec2(0.0, ${MITTE})) * mix(0.3, 1.0, auf); p.z *= mix(0.6, 1.0, auf); }
        if (t <= 0.0 || (aTeil.y > 0.5 && abs(aTeil.y - 1.0 - aArt.z) > 0.5)) p = vec3(0.0, ${MITTE}, 0.0);`}
        // Für das Alien wächst und schrumpft beides mit dem Stück Wand aus der abgeschnittenen Mauer.
        if (p.y > schnitt) p.y = mix(schnitt, p.y, aArt.w);
        vec3 putz = mix(${vec('#efe3c8')}, mix(instanceColor, vec3(1.0), 0.4), aArt.z);
        vFarbe = aTeil.x < 0.5 ? ${vec(FARBE.tinte)} : aTeil.x < 1.5 ? instanceColor * 0.16 : aTeil.x < 2.5 ? instanceColor : aTeil.x < 3.5 ? putz : aTeil.x < 4.5 ? instanceColor * 0.36 : mix(instanceColor * 0.55, putz, aTeil.y > 0.5 ? 0.75 : 0.0);
        vFrei = aTeil.z;
        vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        q.xyz *= 1.0 - min(0.02, 0.003 / max(0.05, -q.z));
        gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vFarbe;
      varying float vFrei;
      void main() {
        if (!gl_FrontFacing && vFrei < 0.5) { ${stueck ? 'if (mod(gl_FragCoord.x + gl_FragCoord.y, 14.0) > 2.0) discard;' : 'discard;'} }
        gl_FragColor = vec4(vFarbe, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

interface Reihe { netz: InstancedMesh; art: InstancedBufferAttribute; stoff: ShaderMaterial }
function reihe(geometrie: BufferGeometry, name: string, stueck: boolean): Reihe {
  const art = new InstancedBufferAttribute(new Float32Array(DELLEN_HOECHSTENS * 4), 4), stoff = stoffe(stueck), netz = new InstancedMesh(geometrie, stoff, DELLEN_HOECHSTENS);
  geometrie.setAttribute('aArt', art);
  art.setUsage(DynamicDrawUsage);
  Object.assign(netz, { name, count: 0, frustumCulled: false, visible: false, raycast: () => {} });
  netz.setColorAt(0, new Color());
  return { netz, art, stoff };
}
const gleich = (a: Wandhalt, b: Wandhalt): boolean => a.nx === b.nx && a.nz === b.nz && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.1;

export function baueDellen(fein: boolean): Dellenmodell {
  const gruppe = new Group(), dellen = reihe(delle(fein), 'dellen', false), stuecke = reihe(wandstueck(), 'wandstuecke', true), m = new Matrix4(), c = new Color();
  gruppe.name = 'dellen';
  gruppe.add(dellen.netz, stuecke.netz);
  /** Wann jede zu sehen war: Meldet der Server die eigene nach, wächst sie nicht noch einmal. */
  let bekannt: Delle[] = [];
  const setze = ({ netz, art, stoff }: Reihe, liste: readonly { d: Delle; wand: number }[], zeit: number): void => {
    stoff.uniforms.uJetzt!.value = zeit;
    netz.visible = liste.length > 0;
    liste.forEach(({ d, wand }, i) => {
      netz.setMatrixAt(i, m.copy(lage(d.x, d.y - tiefe({ x: d.x + d.nx * 0.2, z: d.z + d.nz * 0.2 }), d.z, Math.atan2(d.nx, d.nz))));
      art.setXYZW(i, d.um, d.y, d.pappe ? 1 : 0, wand);
      netz.setColorAt(i, c.set(wandfarbe(d)));
    });
    netz.count = liste.length;
    if (liste.length > 0) netz.instanceMatrix.needsUpdate = netz.instanceColor!.needsUpdate = art.needsUpdate = true;
  };
  return {
    gruppe,
    stelle(alle, klebt, zeit, vonOben) {
      const neu = klebt.filter(({ halt }) => !alle.some((d) => gleich(d, halt))).map(({ halt }): Delle => ({ ...halt, um: zeit }));
      bekannt = [...alle, ...neu].slice(-DELLEN_HOECHSTENS).map((d) => { const alt = bekannt.find((e) => gleich(e, d)); return alt && alt.um <= zeit ? { ...d, um: Math.min(alt.um, d.um) } : d; });
      const mitWand = bekannt.map((d) => ({ d, wand: vonOben ? Math.max(0, ...klebt.filter(({ halt }) => gleich(halt, d)).map((k) => k.wand)) : 1 }));
      setze(dellen, mitWand.filter((e) => e.wand > 0), zeit);
      setze(stuecke, vonOben ? mitWand.filter((e) => e.wand > 0) : [], zeit);
    },
    entsorgen() { for (const { netz, stoff } of [dellen, stuecke]) { netz.geometry.dispose(); stoff.dispose(); netz.dispose(); } },
  };
}

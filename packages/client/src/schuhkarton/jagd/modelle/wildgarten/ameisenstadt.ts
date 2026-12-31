/**
 * Die Ameisenstadt unter dem Harzboden des Riesenbaums, alles zusammen: Erde, Häuser, Licht, Königin, Ameisen und das Harz darüber.
 *
 * Gezeichnet wird sie wie durch ein Fenster: als Allererstes im Bild, danach legt ein unsichtbarer Deckel die Höhe des Harzes darüber. So braucht der Rasen kein Loch, er
 * wird unter dem Deckel einfach nicht gemalt, und wer auf dem Harz steht, bleibt davor.
 */
import { CircleGeometry, DataTexture, Frustum, Group, Matrix4, MeshBasicMaterial, LinearFilter, Mesh, RGBAFormat, UnsignedByteType, Vector3, type Camera, type Object3D } from 'three';

import { BAUMLOCH, HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, type Guete } from '../../../modelle/stil-haus';
import { AUFZUG, boden, ROEHREN, STATUE, trittHoehe } from './ameisengrund';
import { baueKammern, Getriebe } from './ameisenbau';
import { backeLicht } from './ameisenlicht';
import { baueErde } from './ameisenerde';
import { ameisenstoffe, ameisenuniformen } from './ameisenstoff';
import { AMEISE, Ameisenschar, ANZUG } from './ameisentier';
import { BAUSTELLE, SEITE, Schwarmuhr } from './ameisenwelt';
import { baueGlas } from './ameisenglas';
import { baueBaumraum } from './baumraum';
import { baueKoenigin } from './koenigin';
import { alsWinkel, LAGE, LASTEN, SCHRITT, TRAEGER } from './schwarm';

/** So weit ist die Stadt der Runde voraus: Wer gleich hineinschaut, findet schon Straßen vor. */
const VORLAUF = 200;
/** Näher (m, von der Mitte des Baums) wird sie gezeichnet, und schon etwas weiter weg holt der Schwarm die Zeit auf. */
const SICHT = 9, REGT_SICH = 26;
/** So weit vor allem anderen im Bild kommt sie. */
const VOR_ALLEM = -40;

export interface Ameisenbild {
  /** Spielzeit in Sekunden. */ zeit: number;
  kamera: Camera;
  /** Fester Wert der Runde: Auf allen Geräten gleich, sonst liefe überall ein anderer Schwarm. */ startwert: number;
  /** Die eigene Figur im Bild; `null` fürs Alien. */ figur: Punkt3 | null;
}
export interface Ameisenstadt {
  gruppe: Group;
  stelle(b: Ameisenbild | null, dt: number): void;
  /** Es hat gerumst: jemand ist auf dem Harz gelandet, oder das Alien haut auf den Baum. Ort im Bild, `zeit` ist Spielzeit. */
  erschrecke(ort: Punkt3, zeit: number): void;
  /** 0 ruhig, 1 alle sind aufgeregt; für den Klang. */
  unruhe(): number;
  entsorgen(): void;
}
/** Örtlich zeigt +z zum Loch. */
export const DREHUNG = Math.atan2(Math.cos(BAUMLOCH.w), Math.sin(BAUMLOCH.w));
/** Bild → örtlich. */
export function insBau(p: Punkt3): Punkt3 { const x = p.x - RIESENBAUM.x, z = p.z - RIESENBAUM.z, c = Math.cos(DREHUNG), s = Math.sin(DREHUNG); return { x: x * c - z * s, y: p.y, z: x * s + z * c }; }

export function baueAmeisenstadt({ guete }: { guete: Guete }): Ameisenstadt {
  const fein = guete === 'hoch', gruppe = new Group(), stadt = new Group(), u = ameisenuniformen(), stoffe = ameisenstoffe(guete, u), licht = backeLicht();
  gruppe.name = 'ameisenstadt'; stadt.name = 'unten';
  gruppe.position.set(RIESENBAUM.x, 0, RIESENBAUM.z); gruppe.rotation.y = DREHUNG;
  gruppe.add(stadt);
  u.uLicht.value = licht.bild;
  const spurbild = new Uint8Array(SEITE * SEITE * 4), spur = new DataTexture(spurbild, SEITE, SEITE, RGBAFormat, UnsignedByteType);
  spur.magFilter = spur.minFilter = LinearFilter; spur.needsUpdate = true; u.uSpur.value = spur;
  const erde = baueErde(stadt, u, { grund: stoffe.grund, linien: stoffe.satz.stoffe[1]! }, fein);
  const kf = new Bastler(), orte = baueKammern(kf, fein), kammern = kf.fertig(stadt, guete, fein ? 0.55 : 0.72, stoffe.satz, orte), kb = new Bastler(), getriebe = new Getriebe(kb, fein), bewegt = kb.fertig(stadt, guete, fein ? 0.55 : 0.72, stoffe.satz);
  const koenigin = baueKoenigin(u, { flaechen: stoffe.satz.stoffe[0]!, linien: stoffe.satz.stoffe[1]! }, fein); stadt.add(koenigin.gruppe);
  const schar = new Ameisenschar(stadt, u, 420, fein);

  const glas = baueGlas(stadt, u, fein);

  // Der Deckel liegt ein paar Millimeter über dem Rasen und schreibt nur Tiefe. Reihenfolge: erst die Stadt, dann er, dann alles andere. Der Rasen darunter kommt nicht mehr durch.
  const deckel = new Mesh(new CircleGeometry(HARZBODEN.r + 0.1, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ colorWrite: false }));
  deckel.position.y = 0.004; deckel.name = 'harzdeckel'; deckel.renderOrder = VOR_ALLEM + 10; deckel.frustumCulled = false; deckel.raycast = () => {};
  gruppe.add(deckel);
  stadt.traverse((o: Object3D) => { if (o instanceof Mesh) { if (o.name === 'flecken') o.renderOrder = 3; o.renderOrder += VOR_ALLEM; o.castShadow = o.receiveShadow = false; } });

  const raum = baueBaumraum(gruppe, u, stoffe, guete);

  let uhr: Schwarmuhr | null = null, wurf: number | null = null, spurTakt = -1;
  const gang = new Float32Array(420), tonJe = new Float32Array(420 * 3).fill(-1), auge = new Vector3(), kegel = new Frustum(), m4 = new Matrix4(), schrecke: { ort: Punkt3; zeit: number }[] = [];

  function maleSpur(): void {
    const s = uhr!.schwarm; if (s.takt === spurTakt || s.takt % 3) return; spurTakt = s.takt;
    for (let c = 0; c < SEITE * SEITE; c++) { const o = c * 4, w = s.welle[c]!; spurbild[o] = s.futter[c]! * 255; spurbild[o + 1] = s.heim[c]! * 255; spurbild[o + 2] = w ? Math.max(0, 255 * (1 - (s.takt - w) / 16)) : 0; spurbild[o + 3] = 255; }
    spur.needsUpdate = true;
  }
  const roehre = ROEHREN[0]!.punkte;
  function imRohr(t: number, aus: number[]): void { const f = Math.min(0.9999, Math.max(0, t)) * (roehre.length - 1), i = Math.floor(f), r = f - i, p = roehre[i]!, q = roehre[i + 1]!; for (let e = 0; e < 3; e++) { aus[e] = p[e]! + (q[e]! - p[e]!) * r; aus[e + 3] = q[e]! - p[e]!; } }
  const o6 = [0, 0, 0, 0, 0, 0], o9 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  function maleSchar(dt: number): void {
    const s = uhr!.schwarm, t = uhr!.zwischen; schar.beginne();
    for (let i = 0; i < s.zahl; i++) {
      const lage = s.lage[i]!; if (lage === LAGE.draussen) continue;
      const x = s.vx[i]! + (s.x[i]! - s.vx[i]!) * t, z = s.vz[i]! + (s.z[i]! - s.vz[i]!) * t, dw = ((s.w[i]! - s.vw[i]! + 512) & 1023) - 512, w = alsWinkel(s.vw[i]! + dw * t), weg = Math.hypot(s.x[i]! - s.vx[i]!, s.z[i]! - s.vz[i]!);
      const g = AMEISE * s.gross[i]!, ziel = ANZUG[s.beruf[i]!]!, k = i * 3, sacht = tonJe[k]! < 0 ? 1 : 1 - Math.exp(-dt * 1.5);
      tonJe[k] = Math.max(0, tonJe[k]!) + (ziel.r - Math.max(0, tonJe[k]!)) * sacht; tonJe[k + 1] = Math.max(0, tonJe[k + 1]!) + (ziel.g - Math.max(0, tonJe[k + 1]!)) * sacht; tonJe[k + 2] = Math.max(0, tonJe[k + 2]!) + (ziel.b - Math.max(0, tonJe[k + 2]!)) * sacht;
      const c = { r: tonJe[k]!, g: tonJe[k + 1]!, b: tonJe[k + 2]! };
      let px = x, py = trittHoehe(x, z), pz = z, fx = Math.sin(w), fz = Math.cos(w), fy = 0, laeuft = weg > 0.004 ? 1 : 0;
      gang[i] = (gang[i]! + (weg / 0.42) * (dt * 12) * 16 * 0.42 / g * 0.32) % (Math.PI * 200);
      if (lage === LAGE.rohr) { imRohr(s.vt[i]! + (s.t[i]! - s.vt[i]!) * t, o6); [px, py, pz, fx, fy, fz] = o6 as [number, number, number, number, number, number]; py -= 0.07; laeuft = 1; gang[i] = (gang[i]! + dt * 22) % (Math.PI * 200); }
      else if (lage === LAGE.aufzug && !s.wartet(i)) { py = AUFZUG.unten + 0.05 + (AUFZUG.oben - AUFZUG.unten) * (s.vt[i]! + (s.t[i]! - s.vt[i]!) * t); const a = i * 2.4; px = AUFZUG.x + Math.sin(a) * 0.09; pz = AUFZUG.z + Math.cos(a) * 0.09; fx = Math.sin(a + 1); fz = Math.cos(a + 1); }
      else if (lage === LAGE.statue) {
        const o = o9; koenigin.klettere(s.vt[i]! + (s.t[i]! - s.vt[i]!) * t, s.platz[i]!, o); gang[i] = (gang[i]! + dt * 11) % (Math.PI * 200);
        schar.setze(o[0]!, o[1]!, o[2]!, g * 0.8, o[3]!, o[4]!, o[5]!, gang[i]!, o[6]!, o[7]!, o[8]!, 0.5, false, c, 1); continue;
      } else { const e = 0.07; fy = (trittHoehe(x + fx * e, z + fz * e) - trittHoehe(x - fx * e, z - fz * e)) / (2 * e); if (lage === LAGE.bruecke) py -= 0.05; }
      const l = Math.hypot(fx, fy, fz), hy = Math.hypot(fx, fz) / l, hx = (-fy * fx) / l, hz = (-fy * fz) / l;
      schar.setze(px, py, pz, g, fx, fy, fz, gang[i]!, hx, Math.max(0.1, hy), hz, s.kontakt[i]! ? 0.9 : 0, s.tut[i] === 1, c, laeuft);
      schar.trage(s.last[i]!, px, py, pz, g, fx, fy, fz, gang[i]!, hx, Math.max(0.1, hy), hz);
    }
    const LARVE = LASTEN.indexOf('larve');
    for (const l of s.larven) if (l.ort !== 1) schar.trage(LARVE, l.x, boden(l.x, l.z) - 0.055, l.z, AMEISE, Math.sin(l.heim[0] * 40), 0, Math.cos(l.heim[0] * 40), 0);
    // Was sie geschafft haben, liegt da: Blüten rings um den Sockel, und am Rand des Platzes wächst ein Turm aus Erde. Ist er fertig, fangen sie den nächsten an.
    const BLUETE = LASTEN.indexOf('bluete'), ERDE = LASTEN.indexOf('erde');
    for (let i = 0, n = Math.min(30, 6 + s.ertrag.blueten); i < n; i++) { const w = i * 2.39996, r = STATUE.r * 1.2 + 0.03 + (i % 3) * 0.035, x = STATUE.x + Math.sin(w) * r, z = STATUE.z + Math.cos(w) * r; schar.trage(BLUETE, x, boden(x, z) - 0.095, z, AMEISE * 0.95, Math.sin(w), 0, Math.cos(w), 0); }
    for (let i = 0, n = s.ertrag.erde % 72; i < n; i++) { const stock = Math.floor(i / 9), w = (i % 9) * 0.698 + stock * 0.35, r = 0.15 * (1 - stock * 0.075); schar.trage(ERDE, BAUSTELLE.x + Math.sin(w) * r, boden(BAUSTELLE.x, BAUSTELLE.z) - 0.075 + stock * 0.052, BAUSTELLE.z + Math.cos(w) * r, AMEISE, Math.sin(w), 0, Math.cos(w), 0); }
    schar.fertig();
  }

  return {
    gruppe,
    stelle(b, dt) {
      const naehe = b ? Math.hypot(b.kamera.position.x - RIESENBAUM.x, b.kamera.position.z - RIESENBAUM.z) : Infinity;
      gruppe.visible = naehe < SICHT;
      if (!b || naehe > REGT_SICH) return;
      // Wer draußen steht, sieht das Harz nur durch das Loch. Ist die eigene Figur drin, sieht man es immer: Dann gibt der Stamm den Blick frei.
      const k = insBau(b.kamera.position), drin = naehe < RIESENBAUM.r || (!!b.figur && Math.hypot(b.figur.x - RIESENBAUM.x, b.figur.z - RIESENBAUM.z) < RIESENBAUM.r), durchsLoch = k.z > 0 && Math.abs(k.x) < k.z * 0.9;
      stadt.visible = deckel.visible = drin || durchsLoch;
      if (wurf !== b.startwert) { wurf = b.startwert; uhr = new Schwarmuhr(b.startwert); }
      for (const e of schrecke.splice(0)) { const p = insBau(e.ort); raum.stoss(p.x, p.z, e.zeit); uhr!.schwarm.schrecke(p.x, p.z, e.zeit + VORLAUF); }
      uhr!.bis(b.zeit + VORLAUF, gruppe.visible ? 5 : 3);
      if (!gruppe.visible || !stadt.visible) return;
      gruppe.updateMatrixWorld(true);
      b.kamera.getWorldPosition(auge); const a = insBau(auge); u.uAuge.value.set(a.x, a.y, a.z);
      const un = uhr!.schwarm.unruhe;
      u.uZeit.value = b.zeit; u.uUnruhe.value = Math.min(1, un * 1.6); u.uKrone.value = 1 + 0.07 * Math.sin(b.zeit * 1.7) + 0.9 * u.uUnruhe.value;
      b.kamera.updateMatrixWorld(); kegel.setFromProjectionMatrix(m4.multiplyMatrices(b.kamera.projectionMatrix, b.kamera.matrixWorldInverse).multiply(gruppe.matrixWorld));
      kammern.siehe({ blick: kegel, frei: () => true, nah: (q) => q.center.distanceTo(u.uAuge.value) < (fein ? 7 : 4) + q.radius });
      glas.stelle(uhr!.schwarm.kabine((uhr!.schwarm.takt - 1 + uhr!.zwischen) * SCHRITT)); maleSpur(); maleSchar(dt);
      const s = uhr!.schwarm, br = s.brocken; getriebe.stelle(b.zeit, u.uUnruhe.value, s.quellen, br && { x: br.x, z: br.z, w: alsWinkel(br.w), getragen: br.traeger.length >= TRAEGER });
    },
    erschrecke(ort, zeit) { schrecke.push({ ort, zeit }); },
    unruhe: () => uhr?.schwarm.unruhe ?? 0,
    entsorgen() { raum.entsorgen(); glas.entsorgen(); erde.entsorgen(); kammern.entsorgen(); bewegt.entsorgen(); koenigin.entsorgen(); schar.entsorgen(); stoffe.entsorgen(); licht.bild.dispose(); spur.dispose(); deckel.geometry.dispose(); (deckel.material as MeshBasicMaterial).dispose(); },
  };
}

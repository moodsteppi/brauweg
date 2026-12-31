/**
 * Tropfstadt im Bild. Sie steht unter dem Badezimmerboden und wird nur gezeichnet, solange man selbst darin ist; das Haus gibt es dann nicht.
 *
 * Gebaut wird in drei Schritten: Höhle, Straßen und Maschinen gleich mit allen anderen Modellen, denn die sind immer gleich. Licht, Häuser und Käfer erst, wenn jemand in die Nähe
 * des Lochs kommt, in kleinen Stücken neben dem Spiel her (`bereite`): Wer nie hineingeht, zahlt dafür nichts.
 */
import { Frustum, Group, Matrix4, Vector3, type Bone, type Camera, type DirectionalLight, type HemisphereLight } from 'three';

import { AUFZUG, BAUPLAETZE, KANAL, KANALWASSER, PFLASTER, STADTEINGANG, stadtplan, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Stadtlage } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, type Fertig, type Guete } from '../../../modelle/stil-haus';
import { radtempo } from '../../klang/stadtklang';
import { ausStadtbild, hausumriss, imWeg, type Hindernis } from '../../stadtblick';
import { Fundstueck } from './fundstueck';
import { baueGrund } from './grund';
import { baueHaus } from './haeuser';
import { Kaeferschar } from './kaefer';
import { Kaeferleben } from './kaeferleben';
import { kramAn } from './laeden';
import { LAMPEN } from './lampen';
import { backeLicht, type Lichtraum } from './licht';
import { baueMarkt, BOOTE, Getriebe } from './markt';
import { HAEUSER_WEG, stadtstoffe, stadtuniformen } from './stoff';
import { baueWasser } from './wasser';

/** Wer gerade in der Stadt ist, wie er im Bild steht. */
export interface Besucher { id: number; ort: Punkt3; tempo: number; /** Fährt er gerade im Aufzug? */ faehrt: boolean }
export interface Stadtbild {
  zeit: number; lage: Stadtlage; /** Wie weit sie schon da ist, 0 bis 1. */ da: number;
  /** Die eigene Figur im Bild und die Kamera. */ figur: Punkt3; kamera: Camera; menschen: readonly Besucher[];
}
export interface Stadtmodell {
  gruppe: Group;
  /** Baut ein Stück weiter; `sofort` alles auf einmal. Darf in jedem Bild gerufen werden. */
  bereite(wurf: number, sofort?: boolean): void;
  stelle(b: Stadtbild | null, dt: number): void;
  /** Licht für alles, was nicht zur Stadt gehört, also die Menschen. `null`: wieder wie oben. */
  beleuchte(himmel: HemisphereLight, sonne: DirectionalLight): void;
  entsorgen(): void;
}

export function baueStadt({ guete }: { guete: Guete }): Stadtmodell {
  const fein = guete === 'hoch', gruppe = new Group(), u = stadtuniformen(), { satz, entsorgen: stoffeWeg } = stadtstoffe(guete, u);
  gruppe.name = 'stadt';
  gruppe.position.set(STADTEINGANG.x, -TORHOEHE, STADTEINGANG.z);
  gruppe.visible = false;
  const fertig: Fertig[] = [], ohne = fein ? 0.72 : 0.92;
  const kf = new Bastler(), grund = kf.gelenk('grund');
  kf.an(grund, () => { baueGrund(kf, fein); baueMarkt(kf, fein); });
  const fest = kf.fertig(gruppe, guete, ohne, satz, [grund]);
  const kb = new Bastler(), getriebe = new Getriebe(kb, fein), fundstueck = new Fundstueck(kb), bewegt = kb.fertig(gruppe, guete, ohne, satz);
  const wasser = baueWasser(u, fein);
  gruppe.add(...wasser.netze);
  fertig.push(fest, bewegt);
  for (const f of fertig) for (const n of f.netze) n.castShadow = n.receiveShadow = false;

  let bau: Generator<void, void> | null = null, wurfDa: number | null = null, licht: Lichtraum | null = null, haeuser: Fertig | null = null, schar: Kaeferschar | null = null, leben: Kaeferleben | null = null, kram: readonly Bone[] = [];
  function* baue(wurf: number): Generator<void, void> {
    if (!licht) { licht = yield* backeLicht(LAMPEN); u.uLicht.value = licht.bild; }
    // Je Haus ein Schritt, dann alle in drei Netze. Die alten bleiben stehen, bis die neuen da sind.
    const plan = stadtplan(wurf), k = new Bastler(), hier = k.gelenk('haeuser');
    // Je Haus ein Gelenk für die kleine Ware. Es verschiebt nichts, sein Ort sagt nur, wo sie liegt.
    const waren: Bone[] = [];
    for (const p of BAUPLAETZE) { const w = k.gelenk('kram'); w.position.set(p.x, p.y0 + 1, p.z); waren.push(w); kramAn(k, w); k.an(hier, () => baueHaus(k, p, plan[p.nr]!, fein)); yield; }
    const neu = k.fertig(gruppe, guete, ohne, satz, [hier, ...waren]);
    for (const n of neu.netze) n.castShadow = n.receiveShadow = false;
    if (haeuser) { haeuser.entsorgen(); gruppe.remove(...haeuser.netze); fertig.splice(fertig.indexOf(haeuser), 1); }
    fertig.push((haeuser = neu)); kram = waren;
    yield;
    schar ??= new Kaeferschar(gruppe, guete, u, fein ? 40 : 20);
    leben = new Kaeferleben(wurf, fein);
  }

  const kegel = new Frustum(), m = new Matrix4(), auge = new Vector3(), weg = new Map<number, { h: Hindernis; k: number }>();
  let rad = 0, deck: number = PFLASTER, hell = 1, zuletzt: number | null = null;
  const boote = BOOTE.map((b, i) => ({ x: (b.von + b.bis) / 2, hin: (i ? 1 : -1) as 1 | -1, dreh: i ? 0 : Math.PI, wartet: 0 }));

  function stelleWeg(kamera: Punkt3, figur: Punkt3, dt: number): void {
    const jetzt = imWeg(kamera, figur);
    for (const h of jetzt) if (!weg.has(h.nr)) weg.set(h.nr, { h, k: 0 });
    for (const [nr, e] of weg) { const da = jetzt.some((h) => h.nr === nr); e.k = Math.max(0, Math.min(1, e.k + (da ? dt : -dt) * 5)); if (e.k === 0 && !da) weg.delete(nr); }
    const alle = [...weg.values()].sort((a, b) => b.k - a.k);
    for (let i = 0; i < HAEUSER_WEG; i++) {
      const e = alle[i];
      if (!e) { u.uWegHoch.value[i]!.set(0, 0, 0); continue; }
      const [x0, x1, z0, z1, y0, y1] = hausumriss(e.h);
      u.uWeg.value[i]!.set(x0, x1, z0, z1); u.uWegHoch.value[i]!.set(y0, y1, e.k * 0.94);
    }
  }
  function stelleBoote(b: Stadtbild, dt: number): void {
    boote.forEach((l, i) => {
      const { von, bis, zeit } = BOOTE[i]!, dran = b.menschen.some((e) => { const o = ausStadtbild(e.ort); return o.z > KANAL.z0 - 0.3 && o.z < KANAL.z1 + 0.3 && o.y < 0.6 && (o.x - l.x) * l.hin > -0.3 && Math.abs(o.x - l.x) < 1.3; });
      if (!dran && l.wartet <= 0) { l.x += (l.hin * (bis - von) * dt) / zeit; if (l.x < von || l.x > bis) { l.x = Math.max(von, Math.min(bis, l.x)); l.hin = l.hin > 0 ? -1 : 1; l.wartet = 2.5; } }
      l.wartet = Math.max(0, l.wartet - dt);
      const soll = l.hin > 0 ? 0 : Math.PI;
      l.dreh += (soll - l.dreh) * (1 - Math.exp(-1.6 * dt));
    });
  }

  return {
    gruppe,
    bereite(wurf, sofort = false) {
      if (wurfDa !== wurf) { wurfDa = wurf; bau = baue(wurf); }
      if (!bau) return;
      do { if (bau.next().done) { bau = null; break; } } while (sofort);
    },
    stelle(b, dt) {
      gruppe.visible = b !== null && b.da > 0;
      if (!b) { zuletzt = null; return; }
      const { druck } = b.lage;
      u.uZeit.value = b.zeit; u.uDa.value = b.da;
      hell += (0.72 + druck * 0.7 + Math.sin(b.zeit * 7.3) * 0.012 - hell) * Math.min(1, dt * 3);
      u.uHell.value = hell;
      rad += dt * radtempo(druck);
      const k = b.kamera.getWorldPosition(auge), kl = ausStadtbild(k), f = ausStadtbild(b.figur);
      u.uAuge.value.set(kl.x, kl.y, kl.z); u.uFigur.value.set(f.x, f.y, f.z); u.uFrei.value = 1;
      stelleWeg(kl, f, zuletzt === null ? 1 : dt);
      stelleBoote(b, dt);
      const mit = b.menschen.find((e) => e.faehrt && Math.hypot(ausStadtbild(e.ort).x - AUFZUG.x, ausStadtbild(e.ort).z - AUFZUG.z) < 0.45), soll = mit ? ausStadtbild(mit.ort).y : deck > 2.4 ? TORHOEHE : PFLASTER;
      deck += (soll - deck) * (1 - Math.exp(-(mit ? 18 : 3) * dt));
      getriebe.stelle({ zeit: b.zeit, rad, deck, boote }, druck);
      const { fund, wurf } = b.lage, hat = fund && b.menschen.find((e) => e.id === fund.mensch);
      fundstueck.stelle({ zeit: b.zeit, wurf, fund, traeger: hat ? ausStadtbild(hat.ort) : null, auge: kl });
      b.kamera.updateMatrixWorld();
      kegel.setFromProjectionMatrix(m.multiplyMatrices(b.kamera.projectionMatrix, b.kamera.matrixWorldInverse).multiply(gruppe.matrixWorld));
      haeuser?.verstecke(kram.filter((w) => w.position.distanceTo(u.uAuge.value) > (fein ? 10.5 : 7.5)));
      for (const e of fertig) e.siehe({ blick: kegel, frei: () => true, nah: (s) => s.center.distanceTo(u.uAuge.value) < (fein ? 7 : 4) + s.radius });
      if (schar && leben) {
        const gaeste = b.menschen.map((e) => ({ id: e.id, ...ausStadtbild(e.ort), tempo: e.tempo, unruhe: b.lage.unruhe[e.id] ?? 0 }));
        leben.schritt(b.zeit, Math.min(0.1, dt), gaeste, boote.map((l) => ({ x: l.x, y: KANALWASSER - 0.02, z: (KANAL.z0 + KANAL.z1) / 2, dreh: l.dreh + Math.PI / 2 })));
        schar.zeige(leben.alle, gaeste.map((g) => ({ ...g, r: 0.42 })), u.uAuge.value, kegel, fein ? 9 : 5, fein ? 22 : 15);
      }
      zuletzt = b.zeit;
    },
    beleuchte(himmel, sonne) {
      const l = licht?.bei({ x: u.uFigur.value.x, y: u.uFigur.value.y + 0.8, z: u.uFigur.value.z }) ?? 0.4;
      himmel.intensity = 0.75 + l * 1.5 * hell; sonne.intensity = 0.35 + l * 0.7;
    },
    entsorgen() { for (const f of fertig) f.entsorgen(); wasser.entsorgen(); schar?.entsorgen(); licht?.bild.dispose(); stoffeWeg(); },
  };
}

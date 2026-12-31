/**
 * Tropfstadt im Bild. Sie liegt, wo sie hingehört, unter der Badewanne, und gehört zum Bad wie jedes andere Ding darin: Wer durch das Loch in der Front schaut, sieht wirklich
 * hinein, und wer drin steht, wirklich hinaus. Gezeichnet wird sie, sobald man etwas davon sehen kann; aus dem Bad nur, was durch das Loch passt.
 *
 * Gebaut wird in zwei Schritten: Hohlraum, Pflaster, Rohre und Maschinen gleich mit allen anderen Modellen, denn die sind immer gleich. Licht, Häuser und Käfer in kleinen Stücken neben dem
 * Spiel her (`bereite`), vom Anpfiff an. Bis jemand vor dem Loch steht, ist längst alles da.
 */
import { Frustum, Group, Matrix4, Plane, Vector3, type Bone, type Camera } from 'three';

import { BAUPLAETZE, KANAL, KANALWASSER, STADTEINGANG, stadtplan, STADTRAND, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Stadtlage } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, type Fertig, type Guete } from '../../../modelle/stil-haus';
import { radtempo } from '../../klang/stadtklang';
import { ausStadtbild, imWeg, type Hindernis } from '../../stadtblick';
import { Fundstueck } from './fundstueck';
import { baueGrund } from './grund';
import { baueAufbau, baueHaus } from './haeuser';
import { Kaeferschar } from './kaefer';
import { Kaeferleben } from './kaeferleben';
import { kramAn } from './laeden';
import { LAMPEN } from './lampen';
import { backeLicht, type Lichtraum } from './licht';
import { baueMarkt, BOOTE, Getriebe } from './markt';
import { FRONT_WEG, HAEUSER_WEG, stadtstoffe, stadtuniformen } from './stoff';
import { baueWasser } from './wasser';

/** Wer gerade in der Stadt ist, wie er im Bild steht. */
export interface Besucher { id: number; ort: Punkt3; tempo: number }
export interface Stadtbild {
  zeit: number; lage: Stadtlage;
  /** Die eigene Figur im Bild und die Kamera. */ figur: Punkt3; kamera: Camera; menschen: readonly Besucher[];
  /** Wie weit die Wannenfront gerade weg ist, 0: Sie steht (`Freiblick.anteil`). Die Rückseite, die zur Stadt gehört, löst sich mit ihr auf. */ frontWeg: number;
}
export interface Stadtmodell {
  gruppe: Group;
  /** Baut ein Stück weiter; `sofort` alles auf einmal. Darf in jedem Bild gerufen werden. */
  bereite(wurf: number, sofort?: boolean): void;
  /** `null`: Von hier ist nichts davon zu sehen. */
  stelle(b: Stadtbild | null, dt: number): void;
  /** Wie hell es dort ist, wo die eigene Figur steht, 1 ist so hell wie oben. Danach richtet sich das Licht auf allem, was nicht zur Stadt gehört, also auf den Menschen. */
  helligkeit(): number;
  entsorgen(): void;
}

export function baueStadt({ guete }: { guete: Guete }): Stadtmodell {
  const fein = guete === 'hoch', gruppe = new Group(), u = stadtuniformen(), { satz, entsorgen: stoffeWeg } = stadtstoffe(guete, u);
  gruppe.name = 'stadt';
  gruppe.position.set(STADTEINGANG.x, -TORHOEHE, STADTEINGANG.z);
  gruppe.visible = false;
  const fertig: Fertig[] = [], ohne = fein ? 0.72 : 0.92;
  // Jede Maschine und jedes Haus hat sein eigenes Gelenk, obwohl sich keines bewegt: So fällt weg, was hinter einem steht (siehe `fertig`). Für die Stadt sind die Stücke des Hauses zu groß.
  const kf = new Bastler(), grund = kf.gelenk('grund');
  kf.an(grund, () => baueGrund(kf, fein));
  const maschinen = baueMarkt(kf, fein), fest = kf.fertig(gruppe, guete, ohne, satz, [grund, ...maschinen]);
  const kb = new Bastler(), getriebe = new Getriebe(kb, fein), fundstueck = new Fundstueck(kb), bewegt = kb.fertig(gruppe, guete, ohne, satz);
  const wasser = baueWasser(u, fein);
  gruppe.add(...wasser.netze);
  fertig.push(fest, bewegt);
  for (const f of fertig) for (const n of f.netze) n.castShadow = n.receiveShadow = false;

  let bau: Generator<void, void> | null = null, wurfDa: number | null = null, licht: Lichtraum | null = null, haeuser: Fertig | null = null, schar: Kaeferschar | null = null, leben: Kaeferleben | null = null, kram: readonly Bone[] = [];
  function* baue(wurf: number): Generator<void, void> {
    if (!licht) { licht = yield* backeLicht(LAMPEN); u.uLicht.value = licht.bild; }
    // Je Haus ein Schritt, dann alle in drei Netze. Die alten bleiben stehen, bis die neuen da sind.
    const plan = stadtplan(wurf), k = new Bastler(), haus: Bone[] = [], waren: Bone[] = [];
    // Die kleine Ware hat noch ein eigenes. Sein Ort sagt nur, wo sie liegt.
    for (const p of BAUPLAETZE) { const w = k.gelenk('kram'); w.position.set(p.x, p.y0 + 1, p.z); waren.push(w); kramAn(k, w); const hier = k.gelenk('haus'); haus.push(hier); k.an(hier, () => { baueHaus(k, p, plan[p.nr]!, fein); baueAufbau(k, p, plan[p.nr]!, fein); }); yield; }
    const neu = k.fertig(gruppe, guete, fein ? 0.92 : 1.05, satz, [...haus, ...waren]);
    for (const n of neu.netze) n.castShadow = n.receiveShadow = false;
    if (haeuser) { haeuser.entsorgen(); gruppe.remove(...haeuser.netze); fertig.splice(fertig.indexOf(haeuser), 1); }
    fertig.push((haeuser = neu)); kram = waren;
    yield;
    schar ??= new Kaeferschar(gruppe, guete, u, fein ? 48 : 30);
    leben = new Kaeferleben(wurf, fein);
  }

  const kegel = new Frustum(), m = new Matrix4(), auge = new Vector3(), weg = new Map<number, { h: Hindernis; k: number }>();
  /** Die vier Kanten der Öffnung und ihre Fläche, örtlich: Aus dem Bad sieht man die Stadt nur dort hindurch. */
  const halb = STADTEINGANG.b / 2 + 0.02, ECKEN = [[-halb, TORHOEHE], [halb, TORHOEHE], [halb, TORHOEHE + STADTEINGANG.h], [-halb, TORHOEHE + STADTEINGANG.h]].map(([x, y]) => new Vector3(x, y, 0)), mitte = new Vector3(0, TORHOEHE + STADTEINGANG.h / 2, 0);
  const pforte = new Frustum(...Array.from({ length: 6 }, () => new Plane())), VOR = new Vector3(0, 0, 1);
  /** Vom Auge durch die Öffnung. Die sechste Ebene ist die fernste vom gewöhnlichen Blick, dahinter ist ohnehin Schluss. */
  function durchDieOeffnung(): Frustum {
    for (let i = 0; i < 4; i++) { const e = pforte.planes[i]!.setFromCoplanarPoints(u.uAuge.value, ECKEN[i]!, ECKEN[(i + 1) % 4]!); if (e.distanceToPoint(mitte) < 0) e.negate(); }
    pforte.planes[4]!.setFromNormalAndCoplanarPoint(VOR, ECKEN[0]!); pforte.planes[5]!.copy(kegel.planes[4]!);
    return pforte;
  }
  /** Ist von der Öffnung überhaupt etwas im Bild? */
  const oeffnungImBild = (): boolean => kegel.planes.every((e) => ECKEN.some((p) => e.distanceToPoint(p) >= 0));
  let rad = 0, hell = 1, druck: number | null = null, hier = 1;
  let zuletzt: number | null = null;
  const boote = BOOTE.map((b, i) => ({ x: (b.von + b.bis) / 2, hin: (i ? 1 : -1) as 1 | -1, dreh: i ? 0 : Math.PI, wartet: 0 }));

  function stelleWeg(kamera: Punkt3, figur: Punkt3, dt: number): void {
    const jetzt = imWeg(kamera, figur);
    for (const h of jetzt) if (!weg.has(h.nr)) weg.set(h.nr, { h, k: 0 });
    for (const [nr, e] of weg) { const da = jetzt.some((h) => h.nr === nr); e.k = Math.max(0, Math.min(1, e.k + (da ? dt : -dt) * 5)); if (e.k === 0 && !da) weg.delete(nr); }
    const alle = [...weg.values()].sort((a, b) => b.k - a.k);
    for (let i = 0; i < HAEUSER_WEG; i++) {
      const e = alle[i];
      if (!e) { u.uWegHoch.value[i]!.set(0, 0, 0); continue; }
      const [x0, x1, z0, z1, y0, y1] = e.h.umriss;
      // Steckt die Kamera selbst darin, bleibt gar nichts stehen: Sonst läge ein Punktraster über dem ganzen Bild.
      const darin = e.k === 1 && kamera.x > x0 - 0.1 && kamera.x < x1 + 0.1 && kamera.z > z0 - 0.1 && kamera.z < z1 + 0.1 && kamera.y > y0 - 0.1 && kamera.y < y1 + 0.1;
      u.uWeg.value[i]!.set(x0, x1, z0, z1); u.uWegHoch.value[i]!.set(y0, y1, darin ? 2 : e.k);
    }
  }
  function stelleBoote(b: Stadtbild, dt: number): void {
    boote.forEach((l, i) => {
      const { von, bis, zeit } = BOOTE[i]!, dran = b.menschen.some((e) => { const o = ausStadtbild(e.ort); return o.z > KANAL.z0 - 0.3 && o.z < KANAL.z1 + 0.3 && o.y < 0.6 && (o.x - l.x) * l.hin > -0.3 && Math.abs(o.x - l.x) < 1; });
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
      gruppe.visible = b !== null;
      if (!b) { zuletzt = null; return; }
      const k = b.kamera.getWorldPosition(auge), kl = ausStadtbild(k), f = ausStadtbild(b.figur), aussen = kl.z < 0;
      u.uAuge.value.set(kl.x, kl.y, kl.z); u.uFigur.value.set(f.x, f.y, f.z);
      gruppe.updateMatrixWorld(true); b.kamera.updateMatrixWorld();
      kegel.setFromProjectionMatrix(m.multiplyMatrices(b.kamera.projectionMatrix, b.kamera.matrixWorldInverse).multiply(gruppe.matrixWorld));
      // Dreht oben jemand den Hahn auf, kommt es hier erst nach und nach an: Das Rad nimmt Fahrt auf, die Laternen werden heller.
      druck = druck === null || zuletzt === null ? b.lage.druck : druck + (b.lage.druck - druck) * (1 - Math.exp(-0.9 * dt));
      rad += dt * radtempo(druck);
      u.uZeit.value = b.zeit; u.uFluss.value = (u.uFluss.value + dt * (0.12 + 0.75 * druck)) % 1000; u.uStrom.value = druck;
      hell = 0.74 + druck * 0.62 + Math.sin(b.zeit * 7.3) * 0.012; u.uHell.value = hell;
      const l = licht?.bei({ x: f.x, y: f.y + 0.8, z: f.z }) ?? 0.4; hier += (0.62 + Math.min(0.5, l * 0.55 * hell) - hier) * (zuletzt === null ? 1 : Math.min(1, dt * 5));
      // Durch die geschlossene Front sieht man nur, was hinter der Öffnung liegt; ist auch die nicht im Bild, gar nichts.
      if (aussen && b.frontWeg < 0.01 && !oeffnungImBild()) { gruppe.visible = false; zuletzt = b.zeit; return; }
      u.uFrei.value = f.z > 0.2 || !aussen ? 1 : 0;
      stelleWeg(kl, f, zuletzt === null ? 1 : dt);
      // Die Rückseite der Front: alles, was in der Wand steckt, bis dicht vor die Häuser, die daran lehnen.
      u.uWeg.value[FRONT_WEG]!.set(STADTRAND.x0 - 0.2, STADTRAND.x1 + 0.2, -0.2, STADTRAND.z0 + 0.06); u.uWegHoch.value[FRONT_WEG]!.set(-0.2, STADTRAND.decke + 0.3, Math.min(1, b.frontWeg));
      stelleBoote(b, dt);
      getriebe.stelle({ zeit: b.zeit, rad, boote }, druck);
      const { fund, wurf } = b.lage, hat = fund && b.menschen.find((e) => e.id === fund.mensch);
      fundstueck.stelle({ zeit: b.zeit, wurf, fund, traeger: hat ? ausStadtbild(hat.ort) : null, auge: kl });
      const blick = aussen && b.frontWeg < 0.01 ? durchDieOeffnung() : kegel;
      haeuser?.verstecke(kram.filter((w) => w.position.distanceTo(u.uAuge.value) > (fein ? 6.5 : 4.5)));
      for (const e of fertig) e.siehe({ blick, frei: () => true, nah: (s) => s.center.distanceTo(u.uAuge.value) < (fein ? 3.6 : 2.2) + s.radius });
      if (schar && leben) {
        const gaeste = b.menschen.map((e) => ({ id: e.id, ...ausStadtbild(e.ort), tempo: e.tempo, unruhe: b.lage.unruhe[e.id] ?? 0 }));
        leben.schritt(b.zeit, Math.min(0.1, dt), gaeste, boote.map((e) => ({ x: e.x, y: KANALWASSER - 0.02, z: (KANAL.z0 + KANAL.z1) / 2, dreh: e.dreh + Math.PI / 2 })));
        schar.zeige(leben.alle, gaeste.map((g) => ({ ...g, r: 0.42 })), u.uAuge.value, blick, fein ? 4.2 : 2.6, fein ? 16 : 10.5);
      }
      zuletzt = b.zeit;
    },
    helligkeit: () => hier,
    entsorgen() { for (const f of fertig) f.entsorgen(); wasser.entsorgen(); schar?.entsorgen(); licht?.bild.dispose(); stoffeWeg(); },
  };
}

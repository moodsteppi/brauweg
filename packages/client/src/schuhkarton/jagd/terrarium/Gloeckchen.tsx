/** Die Schale steht auf dem Deckel, und in ihr rollt eine Schelle. Wer den Deckel entriegeln will, hält sie waagerecht, bis alle Perlen leuchten; am Rand klingelt es. Unten hüpft die Kreatur vor Aufregung. */
import { useRef, type ReactNode } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';

import type { GloeckchenAufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Buehne, jetzt, useBau, useBilder, type Finger, type Ort } from '../minispiele/Buehne';
import type { Aufgabenteil } from './teil';
import { baueSchale, PERLEN, RUND } from './werkbank';

const { gloeckchen: Z } = KNACK, GRAD = 180 / Math.PI;
/** So weit (Einheiten) muss der Finger, bis sie ganz schief steht, und so schief ist das (Grad). */
const VOLL = 92, SCHIEF = 15;
/** So schnell folgt die Neigung den Pfeiltasten. */
const TASTEN = 7;
const TAKT = 1 / 18;

export function Gloeckchen({ tisch }: Aufgabenteil<GloeckchenAufgabe>): ReactNode {
  const teile = useBau(baueSchale, []), letztes = useRef(jetzt()), gesendet = useRef(-1), war = useRef<Stelle>([0, 0]), neigt = useRef<Ort>({ x: 0, y: 0 }), griff = useRef<{ ab: Ort; hier: Ort } | null>(null), zeigt = useRef<Ort>({ x: 0, y: 0 });
  const fehler = useRef(tisch.fehler()), krach = useRef<{ um: number; ort: Stelle } | null>(null), vorher = useRef<Stelle>([0, 0]), roll = useRef(new Quaternion()), stupst = useRef(-9), stiess = useRef(-1);
  const finger = useRef<Finger>({ runter: (o) => { griff.current = { ab: o, hier: o }; }, zieht: (o) => { if (griff.current) griff.current.hier = o; }, hoch: () => { griff.current = null; } });
  const vorn = (um: number): void => { fehler.current = tisch.fehler(); krach.current = { um, ort: vorher.current }; griff.current = null; neigt.current = { x: 0, y: 0 }; war.current = [0, 0]; };
  useBilder((um) => {
    const dt = Math.min(0.05, um - letztes.current);
    letztes.current = um;
    if (tisch.fehler() !== fehler.current) vorn(um);
    const g = griff.current, taste = tisch.richtung();
    const soll = g ? { x: (g.hier.x - g.ab.x) / VOLL, y: (g.hier.y - g.ab.y) / VOLL } : taste, lang = Math.max(1, Math.hypot(soll.x, soll.y)), k = g || taste.stick ? 1 : 1 - Math.exp(-TASTEN * dt);
    neigt.current = { x: neigt.current.x + (soll.x / lang - neigt.current.x) * k, y: neigt.current.y + (soll.y / lang - neigt.current.y) * k };
    if (tisch.frei()) {
      const n: Stelle = [Math.round(neigt.current.x * 1000) / 1000, Math.round(neigt.current.y * 1000) / 1000];
      if (um - gesendet.current >= TAKT && (n[0] !== war.current[0] || n[1] !== war.current[1])) {
        gesendet.current = um; war.current = n;
        if (tisch.tu({ spiel: 'gloeckchen', neigung: n, um: tisch.zeit() }) === 'fehler') vorn(um);
      }
    }
    const { aufgabe: a, fertig, gesperrt } = tisch.bild(), [ox, oy] = a.ort, dx = (ox - vorher.current[0]) * RUND.weit, dy = (oy - vorher.current[1]) * RUND.weit;
    // Der Stupser kommt von unten: Sie springt gegen den Deckel.
    const periode = Math.round((Z.stoesse * Z.stossAlle) * Z.jeSekunde);
    if (a.ab !== null && a.stoesse.some((s) => s.schritt === a.schritt % periode) && a.schritt !== stiess.current) { stiess.current = a.schritt; stupst.current = um; }
    const huepft = Math.max(0, 1 - (um - stupst.current) / 0.22) * 5;
    vorher.current = [ox, oy];
    tisch.laut(a.ab === null || fertig || gesperrt ? 0 : Math.min(1, Math.hypot(ox, oy)), 'klingelt');
    // Gezeigt wird, was die Hand tut, nicht erst, was der Server schon weiß.
    const z = zeigt.current, w = 1 - Math.exp(-24 * dt);
    zeigt.current = { x: z.x + (neigt.current.x - z.x) * w, y: z.y + (neigt.current.y - z.y) * w };
    const kipp = -zeigt.current.y * SCHIEF, wende = zeigt.current.x * SCHIEF, hoehe = (x: number, y: number): number => -(x * Math.sin(wende / GRAD) + y * Math.sin(-kipp / GRAD));
    teile.schale.setze(RUND.x, RUND.y, { kipp, wende, z: huepft });
    if (Math.hypot(dx, dy) < 30) roll.current.premultiply(dreht.setFromAxisAngle(achse.set(dy, dx, 0).normalize(), Math.hypot(dx, dy) / RUND.kugel));
    winkel.setFromQuaternion(roll.current, 'ZXY');
    const x = ox * RUND.weit, y = oy * RUND.weit, tief = hoehe(x, y) + huepft * 1.6;
    teile.schatten.setze(RUND.x + x, RUND.y + y, { z: 17 + hoehe(x, y) + huepft });
    teile.kugel.setze(RUND.x + x, RUND.y + y, { z: 17 + RUND.kugel + tief, dreh: -winkel.z * GRAD, kipp: winkel.x * GRAD, wende: winkel.y * GRAD });
    const da = fertig ? PERLEN : Math.floor((a.gehalten / Z.halten) * PERLEN);
    teile.perlen.forEach((p, i) => { if (i >= da) { p.weg(); return; } const v = (i / PERLEN) * 2 * Math.PI, px = Math.sin(v) * (RUND.r - 4), py = -Math.cos(v) * (RUND.r - 4); p.setze(RUND.x + px, RUND.y + py, { z: 41 + hoehe(px, py) + huepft }); });
    const q = krach.current && (um - krach.current.um) / 0.5;
    if (q !== null && q < 1) teile.klingelt.setze(RUND.x + krach.current!.ort[0] * RUND.weit, RUND.y + krach.current!.ort[1] * RUND.weit, { s: 0.6 + 0.7 * q, z: 40 }); else teile.klingelt.weg();
  });
  return <Buehne finger={finger.current} />;
}
const dreht = new Quaternion(), achse = new Vector3(), winkel = new Euler();

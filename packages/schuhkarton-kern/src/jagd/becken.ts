/**
 * Das Leben im großen Aquarium, soweit es die Runde angeht: wer auf welchem Fisch sitzt, wen eine Qualle erwischt und wohin die Druckwelle alle treibt. Wie man schwimmt, rechnet tauchen.ts,
 * wo Fische und Quallen sind, beckenleben.ts.
 *
 * Aktionen: { art: 'tun' } neben einem großen Fisch: festhalten (vorFisch). Losgelassen wird in der Bewegung, mit einem kurzen Druck.
 * - Reitet ihn jemand, ist der Fisch dort, wo der ist. Wer ihn herunterholt, nimmt ihm nur `taucht.fisch`; den Fisch schickt dieser Teil selbst zu seiner Runde zurück.
 * - Wollen zwei denselben, ist der erste schneller.
 * - Eine Qualle tut weh: Er zuckt, lässt alles los, auch Fisch und Schloss, und das Alien hört es wie einen Krachmacher.
 * - Haut die Faust an die Scheibe oder ins Wasser, läuft eine Druckwelle hindurch: Alle darin treiben einen Augenblick hilflos davon. Gerufen wird sie aus schlag.ts.
 *
 * Schreibt: welt.fische, Mensch.taucht, Mensch.lautBis. Meldet: fisch, stromschlag, druckwelle, laerm. Zahlen: TAUCHEN.
 */
import { BECKEN, QUALLENFELD } from './aquarium.js';
import { fischlage, imWasser, quallenlage, vorFisch } from './beckenleben.js';
import { unerreichbar } from './bewegung.js';
import { laermt } from './krach.js';
import type { Aktion, FischStand, Kontext, Mensch, MenschId, Punkt, Punkt3, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz } from './welt.js';
import { KRACH, TAUCHEN } from './werte.js';

/** So schnell, wie er schwimmt, aber nie ruckartig und nie endlos. */
const rueckweg = (nr: number, von: Punkt3, zeit: number): number => {
  const ziel = fischlage(nr, zeit), { zurueck, dauer } = TAUCHEN.fisch;
  return Math.round(Math.min(dauer.bis, Math.max(dauer.von, Math.hypot(ziel.x - von.x, ziel.y - von.y, ziel.z - von.z) / zurueck)) * 1000) / 1000;
};
/** Nimmt ihm alles aus der Hand: Schloss, Kiste und Fisch. Er selbst bleibt im Wasser. */
function reisseLos(f: Mensch): void {
  f.tutAn = null;
  f.knack = null;
  f.taucht!.fisch = null;
  if (f.zustand === 'knackt') f.zustand = 'taucht';
}

/** Alle im Wasser, die nah genug sind, treiben von `ort` weg und können einen Augenblick lang nichts tun. */
export function druckwelle(k: Kontext, ort: Punkt3): void {
  const { umkreis, nah, fern, hilflos } = TAUCHEN.welle;
  k.melde({ art: 'druckwelle', x: ort.x, y: ort.y, z: ort.z });
  for (const f of k.welt.menschen) {
    if (f.ort !== 'haus' || !f.taucht || unerreichbar(f) || k.welt.zeit < f.unangreifbarBis) continue;
    const dx = f.x - ort.x, dy = f.y - ort.y, dz = f.z - ort.z, d = Math.hypot(dx, dy, dz);
    if (d > umkreis) continue;
    const tempo = fern + (nah - fern) * (1 - d / umkreis), l = Math.max(d, 1e-3);
    reisseLos(f);
    Object.assign(f, { liegt: hilflos, aufrappeln: null, vx: (dx / l) * tempo, vy: (dy / l) * tempo, vz: (dz / l) * tempo, zustand: 'geworfen', amBoden: false });
    k.melde({ art: 'geworfen', mensch: f.id, x: f.x, y: f.y, z: f.z });
  }
}
/** Trifft die Faust hier das Aquarium? Von innen immer, von außen dicht vor den beiden Scheiben. */
export const amAquarium = (p: Punkt): boolean => Math.hypot(Math.max(0, BECKEN.x0 - p.x, p.x - BECKEN.x1), Math.max(0, BECKEN.z0 - p.z, p.z - BECKEN.z1)) <= TAUCHEN.welle.scheibe;

export const becken: RegelteilFabrik = () => {
  /** Wo ein gerittener Fisch zuletzt war. */
  const zuletzt = new Map<number, Punkt3>();
  /** So lange ist er nach einem Stromschlag vor dem nächsten sicher. */
  const sicher = new Map<MenschId, number>();

  function fuehre(k: Kontext, s: FischStand): void {
    const { welt } = k, f = s.reiter === null ? undefined : welt.menschen.find((m) => m.id === s.reiter);
    if (f && f.ort === 'haus' && f.taucht?.fisch === s.nr) { zuletzt.set(s.nr, { x: f.x, y: f.y + TAUCHEN.mitte, z: f.z }); return; }
    if (s.reiter !== null) {
      const von = zuletzt.get(s.nr) ?? fischlage(s.nr, welt.zeit);
      s.reiter = null;
      s.los = { x: von.x, y: von.y, z: von.z, seit: welt.zeit, dauer: rueckweg(s.nr, von, welt.zeit) };
    } else if (s.los && welt.zeit >= s.los.seit + s.los.dauer) s.los = null;
  }

  function quallen(k: Kontext, f: Mensch): void {
    const { welt } = k, { radius, zuckt, ruhe } = TAUCHEN.qualle, { x0, x1, y0, y1, z0, z1, anzahl } = QUALLENFELD, y = f.y + TAUCHEN.mitte;
    if (f.x < x0 - radius || f.x > x1 + radius || f.z < z0 - radius || f.z > z1 + radius || y < y0 - radius || y > y1 + radius || welt.zeit < (sicher.get(f.id) ?? 0)) return;
    for (let nr = 0; nr < anzahl; nr++) {
      const q = quallenlage(nr, welt.zeit), dx = f.x - q.x, dy = y - q.y, dz = f.z - q.z, d = Math.hypot(dx, dy, dz);
      if (d > radius) continue;
      if (f.taucht!.fisch !== null) k.melde({ art: 'fisch', was: 'weg', mensch: f.id, fisch: f.taucht!.fisch, x: f.x, y: f.y, z: f.z });
      reisseLos(f);
      const l = Math.max(d, 1e-3), stoss = TAUCHEN.qualle.stoss;
      Object.assign(f, { vx: (dx / l) * stoss, vy: (dy / l) * stoss, vz: (dz / l) * stoss, zustand: 'elektrisiert', amBoden: false, lautBis: Math.max(f.lautBis, welt.zeit + KRACH.laut) });
      f.taucht!.zuckt = zuckt;
      sicher.set(f.id, welt.zeit + zuckt + ruhe);
      k.melde({ art: 'stromschlag', mensch: f.id, qualle: nr, x: f.x, y: f.y, z: f.z });
      laermt(k, f);
      return;
    }
  }

  return {
    name: 'becken',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      for (const f of k.welt.menschen) if (f.ort === 'haus' && f.taucht && !unerreichbar(f)) quallen(k, f);
      for (const s of k.welt.fische) fuehre(k, s);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (aktion.art !== 'tun' || !f?.taucht || !imWasser(f)) return false;
      const nr = vorFisch(f, k.welt.fische, k.welt.zeit);
      // Wer schon an einem hängt, hat keine Hand frei; dass er dann auch keine Kiste anfasst, steht in tun.ts (sitzt).
      if (nr === null) return false;
      const s = k.welt.fische[nr]!;
      f.tutAn = null;
      f.knack = null;
      Object.assign(f.taucht, { fisch: nr, druck: TAUCHEN.tippt });
      Object.assign(f, { zustand: 'haengt_am_fisch', amBoden: false });
      s.reiter = f.id;
      s.los = null;
      zuletzt.set(nr, { x: f.x, y: f.y + TAUCHEN.mitte, z: f.z });
      k.melde({ art: 'fisch', was: 'auf', mensch: f.id, fisch: nr, x: f.x, y: f.y, z: f.z });
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

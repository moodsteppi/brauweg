/**
 * Die zwei Gläser: von außen aufmachen, von innen mithelfen, irgendwann von selbst aufgehen.
 *
 * Aktionen: { art: 'tun', an: true } neben einem besetzten Glas: tutAn = { art: 'glas', nr }, zustand 'befreit'.
 *   { art: 'zappeln' } von innen verkürzt das Befreien, aber nur, solange draußen jemand hilft: Sonst tippte man den ganzen
 *   Vorteil schon vorher zusammen.
 * Schreibt: glaeser (befreier, fortschritt, insassen), Mensch.imGlas/zappeln/unangreifbarBis. Hinaus mit versetze() aus
 *   welt.ts, neben das Glas an eine Stelle, die istFrei() bestätigt. Endgültig Gefangene bleiben drin.
 * Lässt der letzte Befreier los, beginnt das Befreien von vorn. Geht ein Glas auf, kommen alle zugleich heraus, auch wenn es
 *   von selbst aufging und einer erst kurz darin saß.
 * Meldet: befreit; `von` ist leer, wenn es nach k.zahlen.glasDauer von selbst aufging. Zahlen: GLASWERTE,
 *   MENSCH.unangreifbar.
 * Zusatz für die Anzeige (Sicht.zusatz.glas): `offenUm` je Glas die Sekunde, in der es von selbst aufgeht, sonst null.
 */
import { GLASMASS, INNEN, istFrei, klemme } from './arena.js';
import type { Aktion, Glas, Kontext, Mensch, MenschId, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { beweglicheFlaechen, menschAnSitz, menschVon, versetze } from './welt.js';
import { GLASWERTE, MENSCH } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;
const BREIT = 2 * MENSCH.radius;

/**
 * Die nächste Stelle auf dieser Höhe, an der eine Figur steht oder fällt, ohne in etwas zu stecken, in Ringen um `ort`.
 * `abstand`: Halbmesser des ersten Rings. `besetzt`: Dort steht schon jemand.
 */
export function freieStelle(welt: Welt, ort: Punkt3, abstand = 0, besetzt: readonly Punkt[] = []): Punkt3 {
  const flaechen = beweglicheFlaechen(welt), r = MENSCH.radius;
  const x = klemme(ort.x, INNEN.x0 + r, INNEN.x1 - r), z = klemme(ort.z, INNEN.z0 + r, INNEN.z1 - r);
  // Zuerst zur Mitte des Kartons hin: Dort ist Platz, hinter dem Glas kommt gleich die Wand.
  const vorn = Math.atan2((INNEN.x0 + INNEN.x1) / 2 - x, (INNEN.z0 + INNEN.z1) / 2 - z);
  for (let weit = abstand; weit <= INNEN.x1 - INNEN.x0; weit += r) {
    // So viele Figuren passen nebeneinander auf den Ring.
    const plaetze = weit > r ? Math.floor(Math.PI / Math.asin(r / weit)) : 1;
    for (let i = 0; i < plaetze; i++) {
      const seite = i % 2 ? (i + 1) / 2 : -i / 2, winkel = vorn + (seite * 2 * Math.PI) / plaetze;
      const p = { x: x + Math.sin(winkel) * weit, y: ort.y, z: z + Math.cos(winkel) * weit };
      if (istFrei(p.x, p.y, p.z, flaechen) && besetzt.every((b) => Math.hypot(b.x - p.x, b.z - p.z) >= BREIT - EPS)) return p;
    }
  }
  return { x, y: ort.y, z };
}

const zuBefreien = (welt: Welt, g: Glas): Mensch[] => g.insassen.map((id) => menschVon(welt, id)!).filter((f) => !f.endgueltig);
/** Auch von oben auf dem Deckel; auf den Stegen darüber ist man zu hoch. */
const reichtAn = (f: Mensch, g: Glas): boolean =>
  f.amBoden && f.y <= GLASMASS.hoehe + EPS && Math.hypot(f.x - g.x, f.z - g.z) - GLASMASS.radius <= GLASWERTE.reichweite;
/** Wann es von selbst aufgeht: sobald der Erste seine Zeit abgesessen hat. */
function offenUm({ welt, zahlen }: Kontext, g: Glas): number | null {
  const drin = zuBefreien(welt, g);
  return drin.length ? Math.min(...drin.map((f) => f.imGlasSeit)) + zahlen.glasDauer : null;
}

function oeffne(k: Kontext, g: Glas, von: readonly MenschId[]): void {
  const { welt } = k, hinaus = zuBefreien(welt, g), besetzt: Punkt[] = [];
  g.insassen = g.insassen.filter((id) => !hinaus.some((f) => f.id === id));
  for (const f of hinaus) {
    const ort = freieStelle(welt, { x: g.x, y: 0, z: g.z }, GLASMASS.radius + MENSCH.radius, besetzt);
    besetzt.push(ort);
    versetze(f, ort);
    f.imGlas = null;
    f.zappeln = 0;
    f.unangreifbarBis = welt.zeit + MENSCH.unangreifbar;
    k.melde({ art: 'befreit', mensch: f.id, glas: g.nr, von: [...von] });
  }
}

/** Niemand arbeitet mehr daran: Fortschritt und Tippen beginnen beim nächsten Mal von vorn. */
function vonVorn(welt: Welt, g: Glas): void {
  g.befreier = [];
  g.fortschritt = 0;
  for (const f of welt.menschen) if (f.imGlas === g.nr) f.zappeln = 0;
}

export const glas: RegelteilFabrik = () => {
  return {
    name: 'glas',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k;
      for (const g of welt.glaeser) {
        const amGlas = welt.menschen.filter((f) => f.tutAn?.art === 'glas' && f.tutAn.nr === g.nr);
        // Losgelaufen, gesprungen oder vom Wagen weggefahren: Den Zustand hat die Bewegung dann schon zurückgesetzt.
        const befreier = zuBefreien(welt, g).length ? amGlas.filter((f) => f.zustand === 'befreit' && reichtAn(f, g)) : [];
        for (const f of amGlas) if (!befreier.includes(f)) f.tutAn = null;
        g.befreier = befreier.map((f) => f.id);
        if (befreier.length) g.fortschritt += (dt * (1 + GLASWERTE.helfer * (befreier.length - 1))) / GLASWERTE.befreien;
        const um = offenUm(k, g);
        if (befreier.length && g.fortschritt >= 1 - EPS) oeffne(k, g, g.befreier);
        else if (um !== null && welt.zeit >= um - EPS) oeffne(k, g, []);
        else if (befreier.length) continue;
        for (const f of befreier) f.tutAn = null;
        vonVorn(welt, g);
      }
      // Auch nach dem Loslassen: runde.ts löscht nur tutAn, und die Bewegung lässt 'befreit' stehen, solange niemand läuft.
      for (const f of welt.menschen) if (f.zustand === 'befreit' && f.tutAn?.art !== 'glas') f.zustand = 'steht';
    },
    handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(welt, sitz);
      if (!f) return false;
      if (aktion.art === 'zappeln') {
        const g = f.imGlas === null ? undefined : welt.glaeser[f.imGlas];
        if (!g || !g.befreier.length) return false;
        // Der Vorteil gilt für das ganze Glas, nicht je Insasse.
        const offen = 1 - g.insassen.reduce<number>((summe, id) => summe + menschVon(welt, id)!.zappeln, 0);
        const mehr = Math.min(GLASWERTE.schritt / GLASWERTE.tippenHoechstens, offen);
        if (mehr <= EPS) return false;
        f.zappeln += mehr;
        g.fortschritt += (mehr * GLASWERTE.tippenHoechstens) / GLASWERTE.befreien;
        return true;
      }
      if (aktion.art !== 'tun' || !aktion.an) return false;
      const g = welt.glaeser.find((e) => reichtAn(f, e) && zuBefreien(welt, e).length > 0);
      if (!g) return false;
      f.tutAn = { art: 'glas', nr: g.nr };
      f.zustand = 'befreit';
      return true;
    },
    sicht(k: Kontext): Teilsicht | null { return { alle: { offenUm: k.welt.glaeser.map((g) => offenUm(k, g)) } }; },
  };
};

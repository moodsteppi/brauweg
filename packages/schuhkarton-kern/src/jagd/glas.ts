/**
 * Die zwei Gläser: von außen aufmachen, von innen mithelfen, irgendwann von selbst aufgehen.
 *
 * Von allein kommt man früher heraus, wenn man das Spiel im Glas gut spielt (glasspiel.ts): { art: 'glasschlag' } schlägt Risse hinein, und wer
 *   fehlerlos ist, spart GLASWERTE.spart der ganzen Zeit. Sitzen mehrere darin, zählen ihre Risse zusammen, mehr als das wird es nie.
 *
 * Aktionen: { art: 'tun' } neben einem besetzten Glas: tutAn = { art: 'glas', nr }, zustand 'befreit', bis er losläuft.
 *   Die guten Züge am Hebel zählt knacken.ts in `fortschritt`.
 *   { art: 'zappeln' } von innen verkürzt das Befreien, aber nur, solange draußen jemand hilft: Sonst tippte man den ganzen
 *   Vorteil schon vorher zusammen.
 * Schreibt: glaeser (befreier, fortschritt, risse, insassen), Mensch.imGlas/glasspiel/zappeln/unangreifbarBis. Hinaus mit versetze() aus
 *   welt.ts, neben das Glas an eine Stelle, die istFrei() bestätigt.
 * Läuft der letzte Befreier weg, beginnt das Befreien von vorn. Geht ein Glas auf, kommen alle zugleich heraus, auch wenn es
 *   von selbst aufging und einer erst kurz darin saß.
 * Meldet: riss, befreit; `von` ist leer, wenn es nach GLASWERTE.dauer von selbst aufging. Zahlen: GLASWERTE,
 *   MENSCH.unangreifbar.
 * Zusatz für die Anzeige (Sicht.zusatz.glas): `offenUm` je Glas die Sekunde, in der es von selbst aufgeht, sonst null.
 */
import { GLASLOECHER, GLASMASS, GRUND, INNEN, drinnen, istFrei, klemme } from './arena.js';
import { anteilImGlas, schlageGlas } from './glasspiel.js';
import { reichtAnsGlas, tippenOffen } from './tun.js';
import type { Aktion, Flaeche, Glas, Kontext, MenschId, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz, menschVon, versetze } from './welt.js';
import { GLASWERTE, KNACKEN, MENSCH } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;
const BREIT = 2 * MENSCH.radius;

/**
 * Die nächste Stelle auf dieser Höhe, an der eine Figur steht oder fällt, ohne in etwas zu stecken, in Ringen um `ort`.
 * Nie auf der anderen Seite der Außenwand. `fest`: woran man gerade stößt. `abstand`: Halbmesser des ersten Rings. `besetzt`: Dort steht schon jemand.
 * `hin`: In dieser Richtung zuerst, sonst zur Mitte des Hauses, denn dort ist Platz.
 */
export function freieStelle(fest: readonly Flaeche[], ort: Punkt3, abstand = 0, besetzt: readonly Punkt[] = [], hin: Punkt = { x: (INNEN.x0 + INNEN.x1) / 2, z: (INNEN.z0 + INNEN.z1) / 2 }): Punkt3 {
  const r = MENSCH.radius, im = drinnen(ort), rand = im ? INNEN : GRUND;
  const x = klemme(ort.x, rand.x0 + r, rand.x1 - r), z = klemme(ort.z, rand.z0 + r, rand.z1 - r);
  const vorn = Math.atan2(hin.x - x, hin.z - z);
  for (let weit = abstand; weit <= rand.x1 - rand.x0; weit += r) {
    // So viele Figuren passen nebeneinander auf den Ring.
    const plaetze = weit > r ? Math.floor(Math.PI / Math.asin(r / weit)) : 1;
    for (let i = 0; i < plaetze; i++) {
      const seite = i % 2 ? (i + 1) / 2 : -i / 2, winkel = vorn + (seite * 2 * Math.PI) / plaetze;
      const p = { x: x + Math.sin(winkel) * weit, y: ort.y, z: z + Math.cos(winkel) * weit };
      if (drinnen(p) === im && istFrei(p.x, p.y, p.z, fest) && besetzt.every((b) => Math.hypot(b.x - p.x, b.z - p.z) >= BREIT - EPS)) return p;
    }
  }
  return { x, y: ort.y, z };
}

/** Wann es von selbst aufgeht: sobald der Erste seine Zeit abgesessen hat. Sitzen alle drin, wartet niemand auf Hilfe, die nicht kommt. */
function offenUm({ welt }: Kontext, g: Glas): number | null {
  if (!g.insassen.length) return null;
  const drin = g.insassen.map((id) => menschVon(welt, id)!);
  const anteil = 1 - GLASWERTE.spart * g.risse, um = Math.min(...drin.map((f) => f.imGlasSeit)) + GLASWERTE.dauer * anteil, imHaus = welt.menschen.filter((f) => f.ort === 'haus');
  return imHaus.every((f) => f.imGlas !== null) ? Math.min(um, Math.max(...imHaus.map((f) => f.imGlasSeit)) + GLASWERTE.alleDrin * anteil) : um;
}

function oeffne(k: Kontext, g: Glas, von: readonly MenschId[]): void {
  const { welt } = k, hinaus = g.insassen.map((id) => menschVon(welt, id)!), besetzt: Punkt[] = [];
  g.insassen = [];
  g.risse = 0;
  // Auf die Seite, auf der das Loch ist: Ein Druck, und man ist weg.
  for (const f of hinaus) {
    const ort = freieStelle(k.fest, { x: g.x, y: 0, z: g.z }, GLASMASS.radius + MENSCH.radius, besetzt, GLASLOECHER[g.nr]!.a);
    besetzt.push(ort);
    versetze(f, ort);
    f.imGlas = null;
    f.glasspiel = null;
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
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      for (const g of welt.glaeser) {
        const amGlas = welt.menschen.filter((f) => f.tutAn?.art === 'glas' && f.tutAn.nr === g.nr);
        // Losgelaufen oder gesprungen: Den Zustand hat die Bewegung dann schon zurückgesetzt.
        const befreier = g.insassen.length ? amGlas.filter((f) => f.zustand === 'befreit' && reichtAnsGlas(f, g)) : [];
        for (const f of amGlas) if (!befreier.includes(f)) f.tutAn = null;
        g.befreier = befreier.map((f) => f.id);
        const um = offenUm(k, g);
        if (befreier.length && g.fortschritt >= 1 - EPS) oeffne(k, g, g.befreier);
        else if (um !== null && welt.zeit >= um - EPS) oeffne(k, g, []);
        else if (befreier.length) continue;
        for (const f of befreier) f.tutAn = null;
        vonVorn(welt, g);
      }
      // Die Bewegung lässt 'befreit' stehen, solange niemand läuft; fertig oder unterbrochen setzt es dieser Teil zurück.
      for (const f of welt.menschen) if (f.zustand === 'befreit' && f.tutAn?.art !== 'glas') f.zustand = 'steht';
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const { welt } = k, f = menschAnSitz(welt, sitz);
      if (!f) return false;
      if (aktion.art === 'zappeln') {
        const g = f.imGlas === null ? undefined : welt.glaeser[f.imGlas];
        if (!g || !g.befreier.length) return false;
        // `zappeln` ist der Anteil des Vorteils, der schon verbraucht ist.
        const mehr = Math.min(GLASWERTE.schritt / GLASWERTE.tippenHoechstens, tippenOffen(g.insassen.map((id) => menschVon(welt, id)!.zappeln)));
        if (mehr <= 0) return false;
        f.zappeln += mehr;
        g.fortschritt += mehr * GLASWERTE.tippenHoechstens;
        return true;
      }
      if (aktion.art === 'glasschlag') {
        const g = f.imGlas === null ? undefined : welt.glaeser[f.imGlas];
        if (!g || !f.glasspiel) return false;
        const urteil = schlageGlas(f.glasspiel, aktion.stelle, klemme(aktion.um, welt.zeit - KNACKEN.leitung, welt.zeit));
        if (urteil === 'nichts') return false;
        g.risse = Math.min(1, g.insassen.reduce<number>((summe, id) => summe + anteilImGlas(menschVon(welt, id)!.glasspiel), 0));
        k.melde({ art: 'riss', mensch: f.id, glas: g.nr, gut: urteil !== 'daneben' });
        return true;
      }
      if (aktion.art !== 'tun') return false;
      const g = welt.glaeser.find((e) => reichtAnsGlas(f, e) && e.insassen.length > 0);
      if (!g) return false;
      f.tutAn = { art: 'glas', nr: g.nr };
      f.zustand = 'befreit';
      return true;
    },
    sicht(k: Kontext): Teilsicht | null { return { alle: { offenUm: k.welt.glaeser.map((g) => offenUm(k, g)) } }; },
  };
};

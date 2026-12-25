/**
 * Durchgänge: welche diese Runde offen sind, aufdrücken und hindurch.
 *
 * Aktionen: { art: 'tun' } vor einem Durchgang. Ist er offen, geht es sofort los; den Weg führt ab da bewegung.ts (Lauffigur.gang).
 *   Klemmt er, drückt die Figur: tutAn = { art: 'ausgang', nr }, zustand 'drueckt', bis sie losläuft oder er offen ist. Wer beim
 *   Aufgehen drückt, geht gleich hindurch, sonst bräuchte es genau im gefährlichsten Augenblick noch einen Druck.
 * Schreibt: durchgaenge, Mensch.gang/tutAn/zustand. Der Fortschritt bleibt stehen, wenn jemand aufhört.
 * Meldet: durchgang, ausgangOffen. Entkommen meldet runde.ts, wenn die Bewegung am anderen Ende ankommt.
 * Ausgelost wird in start(): aus dem Startraum und aus dem Haus sind je DURCHGANG.offen... Wege möglich, der Rest ist versperrt.
 */
import { DURCHGAENGE } from './arena.js';
import { beginneGang } from './bewegung.js';
import { vorDurchgang } from './tun.js';
import type { Aktion, Kontext, Mensch, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz } from './welt.js';
import { DURCHGANG } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

/** Welche Durchgänge versperrt sind: So viele, dass `offen` übrig bleiben. */
function auslosen(nummern: readonly number[], offen: number, zufall: () => number): number[] {
  const rest = [...nummern];
  const zu: number[] = [];
  while (rest.length > offen) zu.push(...rest.splice(Math.floor(zufall() * rest.length), 1));
  return zu;
}

export const durchgang: RegelteilFabrik = () => {
  function gehe(k: Kontext, f: Mensch, nr: number, rueck: boolean): void {
    f.tutAn = null;
    k.melde({ art: 'durchgang', mensch: f.id, durchgang: nr, rueck, x: f.x, y: f.y, z: f.z });
    beginneGang(f, nr, rueck);
  }

  return {
    name: 'durchgang',
    start(k: Kontext): void {
      const { durchgaenge } = k.welt, nummern = (hinaus: boolean): number[] => DURCHGAENGE.filter((d) => d.hinaus === hinaus).map((d) => d.nr);
      for (const nr of [...auslosen(nummern(false), DURCHGANG.offenStart, k.zufall), ...auslosen(nummern(true), DURCHGANG.offenHaus, k.zufall)]) durchgaenge[nr]!.zustand = 'zu';
    },
    schritt(k: Kontext, dt: number): void {
      const { menschen, durchgaenge } = k.welt;
      for (const s of durchgaenge) {
        const daran = menschen.filter((f) => f.tutAn?.art === 'ausgang' && f.tutAn.nr === s.nr);
        // Losgelaufen oder betäubt: Den Zustand hat dann schon jemand anders gesetzt.
        const drueckt = s.zustand === 'klemmt' ? daran.filter((f) => f.zustand === 'drueckt') : [];
        for (const f of daran) if (!drueckt.includes(f)) f.tutAn = null;
        s.drueckt = drueckt.map((f) => f.id);
        if (!drueckt.length) continue;
        s.fortschritt = Math.min(1, s.fortschritt + (dt * (1 + DURCHGANG.helfer * (drueckt.length - 1))) / (DURCHGANG.aufdruecken[DURCHGAENGE[s.nr]!.art] * k.zahlen.klemmt));
        if (s.fortschritt < 1 - EPS) continue;
        s.zustand = 'offen';
        s.fortschritt = 1;
        s.drueckt = [];
        k.melde({ art: 'ausgangOffen', durchgang: s.nr, ...DURCHGAENGE[s.nr]!.a });
        for (const f of drueckt) gehe(k, f, s.nr, false);
      }
      for (const f of menschen) if (f.zustand === 'drueckt' && f.tutAn?.art !== 'ausgang') f.zustand = 'steht';
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      if (aktion.art !== 'tun' || !f) return false;
      const vor = vorDurchgang(f), stand = vor && k.welt.durchgaenge[vor.nr]!;
      if (!vor || !stand || stand.zustand === 'zu') return false;
      if (stand.zustand === 'offen') { gehe(k, f, vor.nr, vor.rueck); return true; }
      f.tutAn = { art: 'ausgang', nr: vor.nr };
      f.zustand = 'drueckt';
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

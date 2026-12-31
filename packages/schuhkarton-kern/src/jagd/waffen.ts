/**
 * Die Waffen, mit denen das Alien einen offenen Ausgang wieder zumacht. Je Ausgang eine eigene (WAFFE_FUER): Geht er auf, liegt sie im selben Takt am anderen Ende des
 * Hauses (WAFFENPLAETZE). Das Alien hebt sie auf wie ein Ding, trägt sie hin und spielt dort ihr Spiel.
 *
 * Aktionen: keine. Heben und Ablegen entscheidet alien-hand.ts (nimmWaffe, lassWaffe), das Anlegen und das Spiel führt pflicht.ts, und wenn es gewonnen ist, ruft es
 *   schliesse(). Wovor die Hand gerade steht und ob die Waffe dort passt, sagt tun.ts (vorOffenem, waffePasst).
 * Danach ist der Ausgang wieder verriegelt wie zuvor, nur etwas morscher (WAFFE.morsch), und die Waffe ist verbraucht. Schlüssel und Werkzeug verlieren die Menschen nicht: Beides
 *   gehört ohnehin allen (welt.schluessel, welt.werkzeuge), das Werkzeug muss nur noch einmal angesetzt werden. Dass sie ihn kennen, bleibt auch.
 * Wer beim Zumachen schon darin steckt, kommt heraus: Seinen Weg führt bewegung.ts, und das fragt nicht mehr, ob offen ist. Hinein geht ab dann keiner mehr.
 * Beim Weg durch die Luft (flieger.ts) ist nicht der Käfig der Ausgang, sondern das Loch im Rolltor. Die Kaugummikanone liegt da, sobald Loch und Seil da sind, man also wirklich
 *   hinauskäme, und verstopft nur das Loch (welt.flieger.gummi). Der Käfig bleibt offen, das Seil hängt.
 * Ein Ausgang ohne Eintrag in WAFFE_FUER bleibt offen. Jede Waffe trägt höchstens ein Alien; liegt sie, darf auch das andere sie nehmen. Mitgenommen wird sie überallhin,
 *   auch in den Garten: Unter ihr versteckt sich ja niemand.
 *
 * Schreibt: welt.waffen, alien.waffe, alien.griffPause, durchgaenge (zustand, auf, fortschritt, drin, riegel, geflickt), flieger.gummi. Meldet: waffeDa, waffeHoch, waffeHin, ausgangZu. Zahlen: WAFFE.
 */
import { AUSGAENGE, FLIEGERWEG, WAFFENPLAETZE, WAFFE_FUER, amHohenVorbei, ausgangOrt, bisKarton, freieSicht, istFrei } from './arena.js';
import { pause } from './alien-hand.js';
import { lochFrei } from './fliegerlage.js';
import type { Aktion, Kontext, Punkt, RegelteilFabrik, Teilsicht, WaffeStand, Welt } from './typen.js';
import { WAFFE } from './werte.js';

const EPS = 1e-6;
/** So viel Platz braucht sie ringsum, wo sie jemand hinlegt. */
const RADIUS = 0.7;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Die nächste, die hier auf dem Boden liegt. */
export const waffeBei = ({ waffen }: Pick<Welt, 'waffen'>, p: Punkt, umkreis: number): WaffeStand | null =>
  waffen.filter((w) => w.lage === 'liegt' && weit(w, p) <= umkreis && freieSicht(p, w)).sort((a, b) => weit(a, p) - weit(b, p))[0] ?? null;

export function nimmWaffe({ welt, melde }: Kontext, w: WaffeStand): void {
  w.lage = 'hand';
  w.seit = welt.zeit;
  welt.alien.waffe = { art: w.art, seit: welt.zeit };
  melde({ art: 'waffeHoch', waffe: w.art, x: w.x, y: 0, z: w.z });
}

/** Dort, wo die Hand ist, oder gleich daneben auf dem Boden: nicht auf einem Tisch und nicht im Schuhkarton, wo sie jemandem auf den Kopf fiele. */
function platzFuer({ fest }: Kontext, p: Punkt): Punkt {
  const geht = (q: Punkt): boolean => istFrei(q.x, 0, q.z, fest, RADIUS) && bisKarton(q) > RADIUS && weit(amHohenVorbei(q), q) < EPS;
  for (let r = 0; r <= 14; r += 0.5) {
    const teile = Math.max(1, Math.round(r * 8));
    for (let i = 0; i < teile; i++) {
      const w = (i / teile) * 2 * Math.PI, q = { x: p.x + Math.sin(w) * r, z: p.z + Math.cos(w) * r };
      if (geht(q)) return q;
    }
  }
  return { x: p.x, z: p.z };
}
const inDerHand = ({ waffen, alien }: Pick<Welt, 'waffen' | 'alien'>): WaffeStand | undefined => waffen.find((w) => w.art === alien.waffe?.art);

/** Aus der Hand auf den Boden. Ohne Waffe in der Hand geschieht nichts. */
export function lassWaffe(k: Kontext): void {
  const { welt } = k, a = welt.alien, w = inDerHand(welt);
  a.waffe = null;
  if (!w) return;
  Object.assign(w, platzFuer(k, a.hand), { lage: 'liegt', seit: welt.zeit });
  a.griffPause = Math.max(a.griffPause, pause(welt, WAFFE.ablegen));
  k.melde({ art: 'waffeHin', waffe: w.art, x: w.x, y: 0, z: w.z });
}

/** Das Spiel ist gewonnen: Der Ausgang ist zu und die Waffe aufgebraucht. */
export function schliesse(k: Kontext): void {
  const { welt } = k, w = inDerHand(welt);
  if (!w) return;
  if (w.durchgang === FLIEGERWEG.nr) welt.flieger.gummi = welt.zeit;
  else {
    const s = welt.durchgaenge[w.durchgang]!;
    s.zustand = 'verriegelt';
    s.riegel = Math.max(1, s.riegel - WAFFE.morsch);
    s.auf = s.fortschritt = 0;
    s.drin = false;
    s.geflickt = true;
  }
  welt.waffen = welt.waffen.filter((e) => e !== w);
  welt.alien.waffe = null;
  k.melde({ art: 'ausgangZu', durchgang: w.durchgang, ...ausgangOrt(w.durchgang) });
}

/** Käme man hier gerade hinaus? */
const istAuf = ({ durchgaenge, flieger }: Pick<Welt, 'durchgaenge' | 'flieger'>, nr: number): boolean => (nr === FLIEGERWEG.nr ? flieger.seil !== null && lochFrei(flieger) : durchgaenge[nr]!.zustand === 'offen');

export const waffen: RegelteilFabrik = () => {
  /** Ab wann es für einen Ausgang wieder eine gibt. */
  const wieder = new Map<number, number>();
  let gehoert = 0;

  return {
    name: 'waffen',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'ausgangZu') wieder.set(e.durchgang, e.um + WAFFE.wieder);
      for (const { nr, art } of [...AUSGAENGE, FLIEGERWEG]) {
        const waffe = WAFFE_FUER[art];
        if (!waffe || !istAuf(welt, nr) || welt.zeit < (wieder.get(nr) ?? 0) - EPS || welt.waffen.some((w) => w.durchgang === nr)) continue;
        const ort = WAFFENPLAETZE[waffe];
        welt.waffen.push({ art: waffe, durchgang: nr, x: ort.x, z: ort.z, lage: 'liegt', seit: welt.zeit });
        k.melde({ art: 'waffeDa', waffe, x: ort.x, y: 0, z: ort.z });
      }
      gehoert = k.letztesEreignis;
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    // Alles, was man davon sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

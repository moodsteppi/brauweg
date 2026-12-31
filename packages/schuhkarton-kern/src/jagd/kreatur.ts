/**
 * Die Kreatur aus dem Terrarium, halb Spinne, halb Fledermaus: das Haustier des Alien. Ist sie draußen, hört es nur noch sie und muss sie wieder einfangen.
 *
 * Der Reihe nach (KreaturLage): Sie sitzt in ihrem Glaskasten im Terrarium (`drin`). Hat jemand ihn lautlos geöffnet (terrarium.ts), klettert sie leise hinaus (`raus`), stupst die große Klappe auf und läuft dann durch alle Zimmer
 * (`frei`). Dort trippelt und fiept sie, und das Alien hört nichts anderes mehr (nurKreatur in welt.ts; wer Lärm meldet, fragt dort nach). Kommt ihr die Hand nahe, rennt sie weg und ist danach
 * kurz außer Atem. Packt sie eine Hand (alien-hand.ts), zappelt sie darin (`hand`) und schwebt dann in einer Blase heim (`heim`). Fängt sie niemand, hat sie nach KREATUR.frei genug und trottet
 * von selbst zurück (`muede`): Greifen kann man sie dann noch, aber das Alien hört wieder alles.
 *
 * Ihr Weg führt über feste Stellen im Haus (KREATURNETZ). Was lose herumliegt, hält sie nicht auf: Da hüpft sie hinüber. Wohin sie will, ist gelost; auf der Flucht nimmt sie die Stelle, die sie am weitesten
 * von der Hand wegbringt.
 *
 * Schreibt: welt.kreatur, alien.kreatur (wenn die Hand sie loslässt), alien.griffPause, welt.terrarium (die Klappe auf und zu, wieder bereit). Meldet: kreaturLos, kreaturLaut, kreaturMuede, kreaturDaheim.
 * kreaturGefangen meldet die Hand. Zahlen: KREATUR, TERRARIUMWERTE.pause. Orte: KREATURNETZ, KREATURPLATZ.
 */
import { pause } from './alien-hand.js';
import { KREATURNETZ, KREATURPLATZ, TERRARIUM, freieSicht, klemme } from './arena.js';
import { GLASHAUS, KLAPPE } from './biosphaere.js';
import { wellenweite } from './horchen.js';
import type { Kontext, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { ALIEN, HORCHEN, KREATUR, TERRARIUMWERTE } from './werte.js';

const { punkte: PUNKTE, kanten: KANTEN } = KREATURNETZ;
const EPS = 1e-6;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const NACHBARN: readonly (readonly number[])[] = PUNKTE.map((_, i) => KANTEN.filter((e) => e.includes(i)).map(([a, b]) => (a === i ? b : a)));
/** Draußen vor der großen Klappe: Hier kommt sie heraus, und von hier flattert sie wieder heim. */
const VOR_DER_KLAPPE = 0;

/** Der kürzeste Weg von Stelle zu Stelle, ohne die erste. */
export function weg(von: number, nach: number): number[] {
  const bis = PUNKTE.map(() => Infinity), ueber = PUNKTE.map(() => -1), offen = new Set(PUNKTE.keys());
  bis[von] = 0;
  while (offen.size > 0) {
    const i = [...offen].reduce((a, b) => (bis[b]! < bis[a]! ? b : a));
    if (i === nach) break;
    offen.delete(i);
    for (const n of NACHBARN[i]!) { const w = bis[i]! + weit(PUNKTE[i]!, PUNKTE[n]!); if (w < bis[n]!) { bis[n] = w; ueber[n] = i; } }
  }
  const strecke: number[] = [];
  for (let i = nach; i !== von && i >= 0; i = ueber[i]!) strecke.unshift(i);
  return strecke;
}

const zwischen = (a: Punkt3, b: Punkt3, t: number): Punkt3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const TOR = (KLAPPE.z0 + KLAPPE.z1) / 2;
/** Der Rand ihres Kastens, der Boden innen vor der Klappe und der davor. */
const RAND: Punkt3 = { x: TERRARIUM.x + 1, y: TERRARIUM.y + TERRARIUM.h, z: TERRARIUM.z + 0.85 }, DRINNEN: Punkt3 = { x: GLASHAUS.x1 - 1.1, y: 0, z: TOR }, DRAUSSEN: Punkt3 = { ...PUNKTE[VOR_DER_KLAPPE]!, y: 0 };
/** Bis zu diesen Anteilen: Sie wartet, bis der Deckel offen ist, zieht sich auf den Rand, schaut sich um, flattert über den Felsen hinunter und stupst die große Klappe auf. Den Rest läuft sie. */
export const HINAUS = { wartet: 0.2, klettert: 0.32, schaut: 0.46, flattert: 0.72, stupst: 0.82 } as const;
/** Wo sie ist, wenn vom Weg hinaus der Anteil `t` um ist. */
export function hinaus(t: number): Punkt3 {
  const { wartet, klettert, schaut, flattert, stupst } = HINAUS;
  if (t < wartet) return { ...KREATURPLATZ };
  if (t < klettert) return zwischen(KREATURPLATZ, RAND, (t - wartet) / (klettert - wartet));
  if (t < schaut) return { ...RAND };
  if (t >= flattert) return zwischen(DRINNEN, DRAUSSEN, Math.max(0, (t - stupst) / (1 - stupst)));
  const s = (t - schaut) / (flattert - schaut);
  return { ...zwischen(RAND, DRINNEN, s), y: RAND.y * (1 - s * s) + Math.sin(s * Math.PI) * 1.6 };
}
/** Heim in ihrer Blase: erst im Bogen über alles hinweg bis vor die Klappe, dann hindurch, über den Felsen und von oben in ihren Kasten. */
const VORN: Punkt3 = { x: GLASHAUS.x1 + 0.8, y: 1.4, z: TOR }, BOGEN: readonly [Punkt3, Punkt3] = [{ x: GLASHAUS.x1 - 3.1, y: 1, z: TOR }, { x: TERRARIUM.x + 0.8, y: 7.2, z: TERRARIUM.z + 0.25 }], DURCH = 0.55;
export function heimflug(von: Punkt3, t: number): Punkt3 {
  if (t < DURCH) {
    const s = t / DURCH, p = zwischen(von, VORN, s * s * (3 - 2 * s)), d = weit(von, VORN);
    return { ...p, y: p.y + Math.sin(Math.PI * s) * Math.min(von.x < GLASHAUS.x1 ? 7 : 5, d * 0.35) };
  }
  const s = (t - DURCH) / (1 - DURCH), a = (1 - s) ** 3, b = 3 * s * (1 - s) ** 2, c = 3 * s * s * (1 - s), d = s ** 3;
  const misch = (w: 'x' | 'y' | 'z'): number => a * VORN[w] + b * BOGEN[0][w] + c * BOGEN[1][w] + d * KREATURPLATZ[w];
  return { x: misch('x'), y: misch('y'), z: misch('z') };
}
/** Solange sie draußen herumläuft, lässt sie sich packen, auch wenn sie schon müde ist. */
export const kreaturGreifbar = ({ kreatur: { lage } }: Pick<Welt, 'kreatur'>): boolean => lage === 'frei' || lage === 'muede';

export const kreatur: RegelteilFabrik = () => {
  /** Von welcher Stelle des Netzes sie kommt, zu welcher sie gerade läuft und welche danach kommen. */
  let von = VOR_DER_KLAPPE, nach = VOR_DER_KLAPPE, strecke: number[] = [];
  /** Die Zimmer, die sie sich noch ansehen will. */
  let zimmer: number[] = [];
  let rennBis = 0, schnauftBis = 0, sitztBis = 0, lautUm = 0;
  /** Welche Schallwelle zuletzt über sie hinweglief, je Alien. */
  const gehoert = new Map<number, number>();

  /** Ein neues Ziel: der Reihe nach in jedes Zimmer, und erst wenn sie überall war, wieder von vorn. */
  function neuesZiel(k: Kontext): void {
    const viertel = (p: Punkt): number => (p.x > 34 ? 1 : 0) + (p.z > 23 ? 2 : 0);
    if (zimmer.length === 0) for (const nr of [0, 1, 2, 3]) zimmer.splice(Math.floor(k.zufall() * (zimmer.length + 1)), 0, nr);
    const hier = viertel(PUNKTE[nach]!), i = zimmer.findIndex((z) => z !== hier), dort = zimmer.splice(Math.max(0, i), 1)[0]!, waehlbar = PUNKTE.flatMap((p, nr) => (viertel(p) === dort && nr !== nach ? [nr] : []));
    strecke = weg(nach, waehlbar[Math.floor(k.zufall() * waehlbar.length)]!);
  }
  /** Die nächste Hand, die sie kommen sieht. */
  function hand({ aliens, kreatur: c }: Welt): Punkt | null {
    const nah = aliens.filter((a) => a.pflicht === null && weit(a.hand, c) <= KREATUR.erschrickt && freieSicht(a.hand, c)).sort((a, b) => weit(a.hand, c) - weit(b.hand, c))[0];
    return nah?.hand ?? null;
  }
  /** Wohin von dieser Stelle aus, wenn die Hand dort ist: am weitesten weg von ihr, und nicht an ihr vorbei. */
  function fluchtziel(ab: number, h: Punkt, ohne: number): number {
    const p = PUNKTE[ab]!, wert = (n: number): number => { const q = PUNKTE[n]!, l = weit(p, q) || 1, hin = ((q.x - p.x) * (p.x - h.x) + (q.z - p.z) * (p.z - h.z)) / (l * (weit(p, h) || 1)); return hin * 4 + Math.min(6, weit(q, h)) - (n === ohne ? 2 : 0); };
    return [...NACHBARN[ab]!].sort((a, b) => wert(b) - wert(a))[0]!;
  }
  function erschrickt(k: Kontext, h: Punkt): void {
    const { welt, welt: { kreatur: c } } = k;
    rennBis = welt.zeit + KREATUR.sprintet;
    schnauftBis = rennBis + KREATUR.schnauft;
    sitztBis = 0;
    // Mitten auf dem Weg kann sie nur weiter oder zurück.
    const zu = (n: number): number => { const q = PUNKTE[n]!; return (q.x - c.x) * (h.x - c.x) + (q.z - c.z) * (h.z - c.z); };
    if (von !== nach && zu(nach) > zu(von)) [von, nach] = [nach, von];
    strecke = [];
    laut(k, true);
  }
  function laut(k: Kontext, flitzt: boolean): void {
    const { x, y, z } = k.welt.kreatur;
    lautUm = k.welt.zeit + KREATUR.laut;
    k.melde({ art: 'kreaturLaut', flitzt, x, y, z });
  }
  /** Läuft bis zu so weit auf ihrem Weg. `true`: Sie ist an dessen Ende. */
  function laufe(k: Kontext, strecken: number, h: Punkt | null): boolean {
    const { kreatur: c } = k.welt;
    for (let rest = strecken; rest > EPS;) {
      const ziel = PUNKTE[nach]!, d = weit(c, ziel);
      if (d > EPS) c.winkel = Math.atan2(ziel.x - c.x, ziel.z - c.z);
      if (d > rest) { c.x += ((ziel.x - c.x) / d) * rest; c.z += ((ziel.z - c.z) / d) * rest; return false; }
      Object.assign(c, { x: ziel.x, z: ziel.z });
      rest -= d;
      const naechste = h ? fluchtziel(nach, h, von) : strecke.shift();
      if (h) strecke = [];
      if (naechste === undefined) return true;
      von = nach;
      nach = naechste;
    }
    return false;
  }
  function heim(k: Kontext): void {
    const { welt, welt: { kreatur: c } } = k, ort = { x: c.x, y: c.y, z: c.z };
    Object.assign(c, { lage: 'heim', seit: welt.zeit, von: ort, tempo: 0, flitzt: false, dauer: klemme(weit(ort, VORN) / KREATUR.fliegt + 1.5, KREATUR.flug.von, KREATUR.flug.bis) });
  }

  return {
    name: 'kreatur',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt, welt: { kreatur: c, terrarium } } = k, um = welt.zeit - c.seit;
      switch (c.lage) {
        case 'drin': return;
        case 'raus': {
          const t = Math.min(1, um / c.dauer), p = hinaus(t);
          if (Math.hypot(p.x - c.x, p.z - c.z) > EPS) c.winkel = Math.atan2(p.x - c.x, p.z - c.z);
          Object.assign(c, p);
          if (t >= HINAUS.stupst) terrarium.offen = true;
          if (t < 1) return;
          Object.assign(c, { lage: 'frei', seit: welt.zeit, y: 0 });
          von = nach = VOR_DER_KLAPPE;
          strecke = []; zimmer = [];
          rennBis = schnauftBis = sitztBis = 0;
          k.melde({ art: 'kreaturLos', x: c.x, y: c.y, z: c.z });
          laut(k, false);
          return;
        }
        case 'frei': {
          const h = hand(welt), rennt = welt.zeit < rennBis, schnauft = !rennt && welt.zeit < schnauftBis;
          if (um >= KREATUR.frei - EPS) {
            Object.assign(c, { lage: 'muede', seit: welt.zeit, flitzt: false });
            strecke = weg(nach, VOR_DER_KLAPPE);
            k.melde({ art: 'kreaturMuede', x: c.x, y: c.y, z: c.z });
            return;
          }
          if (h && !rennt && !schnauft) erschrickt(k, h);
          c.flitzt = welt.zeit < rennBis;
          c.tempo = c.flitzt ? KREATUR.rennt : schnauft ? KREATUR.keucht : welt.zeit < sitztBis ? 0 : KREATUR.trippelt;
          // Eine Welle, die über sie hinwegläuft, findet sie wie jeden, der laut ist.
          for (const a of welt.aliens) if (a.horcht && gehoert.get(a.nr) !== a.horcht.seit && wellenweite(a.horcht, welt.zeit) >= weit(a.horcht, c) && wellenweite(a.horcht, welt.zeit) < HORCHEN.weite) { gehoert.set(a.nr, a.horcht.seit); lautUm = 0; }
          if (welt.zeit >= lautUm) laut(k, false);
          if (c.tempo === 0) return;
          const vorher = nach;
          if (laufe(k, c.tempo * dt, c.flitzt ? h ?? welt.aliens[0]!.hand : null)) neuesZiel(k);
          if (nach !== vorher && !c.flitzt && !schnauft && k.zufall() < 1 / KREATUR.sitzt.nach) sitztBis = welt.zeit + KREATUR.sitzt.von + k.zufall() * (KREATUR.sitzt.bis - KREATUR.sitzt.von);
          return;
        }
        case 'muede':
          c.tempo = KREATUR.trottet;
          if (laufe(k, c.tempo * dt, null)) heim(k);
          return;
        case 'hand': {
          const a = welt.aliens.find((x) => x.kreatur !== null);
          // Geht das Alien reparieren, lässt es sie eben früher fliegen.
          if (!a || um >= KREATUR.hand - EPS || a.pflicht) {
            if (a) { a.kreatur = null; a.griffPause = Math.max(a.griffPause, pause(welt, ALIEN.entwischtPause / 2)); }
            heim(k);
            return;
          }
          Object.assign(c, { x: a.hand.x, y: Math.max(0, a.hand.y - 0.6), z: a.hand.z });
          return;
        }
        case 'heim': {
          const t = Math.min(1, um / c.dauer), p = heimflug(c.von, t);
          if (weit(p, c) > EPS) c.winkel = Math.atan2(p.x - c.x, p.z - c.z);
          Object.assign(c, p);
          if (t < 1) return;
          Object.assign(c, { ...KREATURPLATZ, lage: 'drin', seit: welt.zeit, winkel: 0, tempo: 0 });
          // Wer noch in der Klappe steht, rutscht nach der näheren Seite; hinaus geht es auch ohne sie.
          Object.assign(terrarium, { auf: 0, fortschritt: 0, offen: false, wieder: welt.zeit + TERRARIUMWERTE.pause });
          k.melde({ art: 'kreaturDaheim' });
        }
      }
    },
    handeln: () => false,
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

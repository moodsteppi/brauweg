/**
 * Die Kreatur aus dem Terrarium, halb Spinne, halb Fledermaus: das Haustier des Alien. Ist sie draußen, hört es nur noch sie und muss sie wieder einfangen.
 *
 * Der Reihe nach (KreaturLage): Sie sitzt in ihrem Glaskasten im Terrarium (`drin`). Hat jemand ihn lautlos geöffnet (terrarium.ts), klettert sie leise hinaus (`raus`), stupst die große Klappe auf und setzt sich davor
 * auf den Tisch (`wartet`): So bleibt Zeit, zu ihr zu kommen und aufzusteigen. Dabei ist sie ganz still, und keine Hand bekommt sie. Steigt jemand auf oder ist die Zeit um, hüpft sie vom Tisch und läuft durch alle Zimmer
 * (`frei`). Dort trippelt und fiept sie, und das Alien hört nichts anderes mehr (nurKreatur in welt.ts; wer Lärm meldet, fragt dort nach). Kommt ihr die Hand nahe, rennt sie weg und ist danach
 * kurz außer Atem. Packt sie eine Hand (alien-hand.ts), zappelt sie darin (`hand`) und schwebt dann in einer Blase heim (`heim`). Von selbst geht sie nie: Wer sie nicht fängt, hört bis zum
 * Ende der Runde nur sie.
 *
 * Ihr Weg führt über feste Stellen im Haus (KREATURNETZ). Was lose herumliegt, hält sie nicht auf: Da hüpft sie hinüber. Wohin sie will, ist gelost; auf der Flucht nimmt sie die Stelle, die sie am weitesten
 * von der Hand wegbringt.
 *
 * Kommt ihr ein Mensch nahe, ist sie neugierig: Sie wird langsam, setzt sich und schaut ihn freundlich an (RITT.neugier). Dann kann er aufspringen (reiten.ts), und solange er sitzt, läuft sie, wohin er will.
 * Wo auch immer er absteigt oder herunterfällt, von dort sucht sie ihren Weg zurück zu den festen Stellen: geradeaus, über alles hinweg, was dazwischen steht, und aus Garage und Bad durch die Tür (`zurueck`).
 *
 * Schreibt: welt.kreatur, alien.kreatur (wenn die Hand sie loslässt), alien.griffPause, welt.terrarium (die Klappe auf und zu, wieder bereit). Meldet: kreaturLos, kreaturLaut, kreaturDaheim.
 * kreaturGefangen meldet die Hand. Zahlen: KREATUR, TERRARIUMWERTE.pause. Orte: KREATURNETZ, KREATURPLATZ.
 */
import { pause } from './alien-hand.js';
import { KARTON, KREATURNETZ, KREATURPLATZ, TERRARIUM, freieSicht, imKarton, klemme, trifft } from './arena.js';
import { BADTUER, HEIZRAUM, HEIZTUER } from './badezimmer.js';
import { GLASHAUS, KLAPPE, VERSATZ } from './biosphaere.js';
import { GARAGENTOR, TUNNELLUKE, VERBINDUNG, bereichBei, imSpinnentunnel } from './grund.js';
import { wellenweite } from './horchen.js';
import { NACHBARN, weg } from './kreaturwege.js';
import { fuehre, reitknopf } from './reiten.js';
import { bodenUnter, rittkoerper, torhub } from './ritt.js';
import type { Aktion, Kontext, Mensch, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz } from './welt.js';
import { ALIEN, HORCHEN, KREATUR, RITT, TERRARIUMWERTE } from './werte.js';

const { punkte: PUNKTE } = KREATURNETZ;
const EPS = 1e-6;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Unten vor dem Tisch, gegenüber der großen Klappe: Hier kommt sie an, wenn sie herunterhüpft. */
const VOR_DEM_TISCH = 0;
/** In den Schuhkarton klettert sie nie. */
const UM_DEN_KARTON = { x0: KARTON.x0 - 0.7, x1: KARTON.x1 + 0.7, z0: KARTON.z0 - 0.7, z1: KARTON.z1 + 0.7 };

const zwischen = (a: Punkt3, b: Punkt3, t: number): Punkt3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const TOR = (KLAPPE.z0 + KLAPPE.z1) / 2;
/** Der Rand ihres Kastens, der Boden innen vor der Klappe und der davor. */
const RAND: Punkt3 = { x: TERRARIUM.x + 1, y: TERRARIUM.y + TERRARIUM.h, z: TERRARIUM.z + 0.85 }, DRINNEN: Punkt3 = { x: GLASHAUS.x1 - 1.1, y: VERSATZ.y, z: TOR };
/** Davor auf dem Tisch ist Platz für sie und für den, der aufsteigen will. */
export const WARTEPLATZ: Punkt3 = { x: GLASHAUS.x1 + 1.5, y: VERSATZ.y, z: TOR };
/** Bis zu diesen Anteilen: Sie wartet, bis der Deckel offen ist, zieht sich auf den Rand, schaut sich um, flattert über den Felsen hinunter und stupst die große Klappe auf. Den Rest läuft sie. */
export const HINAUS = { wartet: 0.2, klettert: 0.32, schaut: 0.46, flattert: 0.72, stupst: 0.82 } as const;
/** Wo sie ist, wenn vom Weg hinaus der Anteil `t` um ist. */
export function hinaus(t: number): Punkt3 {
  const { wartet, klettert, schaut, flattert, stupst } = HINAUS;
  if (t < wartet) return { ...KREATURPLATZ };
  if (t < klettert) return zwischen(KREATURPLATZ, RAND, (t - wartet) / (klettert - wartet));
  if (t < schaut) return { ...RAND };
  if (t >= flattert) return zwischen(DRINNEN, WARTEPLATZ, Math.max(0, (t - stupst) / (1 - stupst)));
  const s = (t - schaut) / (flattert - schaut);
  return { ...zwischen(RAND, DRINNEN, s), y: RAND.y + (DRINNEN.y - RAND.y) * s * s + Math.sin(s * Math.PI) * 1.6 };
}
/** Heim in ihrer Blase: erst im Bogen über alles hinweg bis vor die Klappe, dann hindurch, über den Felsen und von oben in ihren Kasten. */
const VORN: Punkt3 = { x: GLASHAUS.x1 + 0.8, y: VERSATZ.y + 1.4, z: TOR }, BOGEN: readonly [Punkt3, Punkt3] = [{ x: GLASHAUS.x1 - 3.1, y: VERSATZ.y + 1, z: TOR }, { x: TERRARIUM.x + 0.8, y: VERSATZ.y + 7.2, z: TERRARIUM.z + 0.25 }], DURCH = 0.55;
export function heimflug(von: Punkt3, t: number): Punkt3 {
  if (t < DURCH) {
    const s = t / DURCH, p = zwischen(von, VORN, s * s * (3 - 2 * s)), d = weit(von, VORN);
    return { ...p, y: p.y + Math.sin(Math.PI * s) * Math.min(von.x < GLASHAUS.x1 ? 7 : 5, d * 0.35) };
  }
  const s = (t - DURCH) / (1 - DURCH), a = (1 - s) ** 3, b = 3 * s * (1 - s) ** 2, c = 3 * s * s * (1 - s), d = s ** 3;
  const misch = (w: 'x' | 'y' | 'z'): number => a * VORN[w] + b * BOGEN[0][w] + c * BOGEN[1][w] + d * KREATURPLATZ[w];
  return { x: misch('x'), y: misch('y'), z: misch('z') };
}
/** Solange sie draußen herumläuft, lässt sie sich packen. Auf dem Tisch wartet sie noch: Dort bekommt sie niemand. */
export const kreaturGreifbar = ({ kreatur: { lage } }: Pick<Welt, 'kreatur'>): boolean => lage === 'frei';

export const kreatur: RegelteilFabrik = () => {
  /** Von welcher Stelle des Netzes sie kommt, zu welcher sie gerade läuft und welche danach kommen. */
  let von = VOR_DEM_TISCH, nach = VOR_DEM_TISCH, strecke: number[] = [];
  /** Die Zimmer, die sie sich noch ansehen will. */
  let zimmer: number[] = [];
  let rennBis = 0, schnauftBis = 0, sitztBis = 0, lautUm = 0;
  /** Über diese Stellen findet sie zu ihren Wegen zurück, nachdem ein Reiter sie woandershin gebracht hat. */
  let zurueck: Punkt[] = [], hatteReiter = false;
  /** So lange lässt sie sich von einem Menschen aufhalten, und danach so lange nicht wieder. */
  let bleibtBis = 0, sattBis = 0;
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
  /** Von wo sie gerade ist: durch die Tür, wenn sie in Garage, Bad oder Heizraum steckt, und dann zur nächsten festen Stelle im selben Zimmer. Aus dem Spinnentunnel läuft sie erst zu seiner Luke. */
  function findeZurueck(k: Kontext): void {
    const c = k.welt.kreatur, wo = bereichBei(c), tuer = wo === 'garage' ? GARAGENTOR : wo === 'bad' ? BADTUER : wo === 'heizraum' ? HEIZTUER : null, mitte = tuer ? (tuer.von + tuer.bis) / 2 : 0, luke = (TUNNELLUKE.von + TUNNELLUKE.bis) / 2;
    const davor = (tief: number): Punkt[] => (tuer ? [tuer.achse === 'x' ? { x: tuer.bei + tief, z: mitte } : { x: mitte, z: tuer.bei + tief }] : []);
    zurueck = [...(imSpinnentunnel(c) ? [{ x: luke, z: (VERBINDUNG.z0 + VERBINDUNG.z1) / 2 }, { x: luke, z: HEIZRAUM.z1 - 1 }] : []), ...davor(2.7), ...davor(-1.2)];
    const ab = zurueck.at(-1) ?? c, sichtbar = PUNKTE.map((p, nr) => ({ nr, w: weit(p, ab) })).filter(({ nr }) => freieSicht(ab, PUNKTE[nr]!) && !trifft(ab, PUNKTE[nr]!, UM_DEN_KARTON)).sort((a, b) => a.w - b.w)[0];
    von = nach = sichtbar?.nr ?? VOR_DEM_TISCH;
    zurueck.push(PUNKTE[von]!);
    strecke = [];
  }
  /** Ein Stück geradeaus auf dem Rückweg. Was im Weg steht, klettert sie hinauf und auf der anderen Seite wieder hinunter. */
  function laufeZurueck(k: Kontext, strecken: number): void {
    const { welt, welt: { kreatur: c } } = k, nah = rittkoerper(k.fest, welt.dinge, c);
    for (let rest = strecken; rest > EPS && zurueck.length > 0;) {
      const ziel = zurueck[0]!, d = weit(c, ziel), stueck = Math.min(rest, 0.1, d);
      if (d < 0.02 && c.y <= bodenUnter(c.x, c.y, c.z, nah) + 0.02) { Object.assign(c, ziel); zurueck.shift(); continue; }
      const p = d < EPS ? { x: c.x, z: c.z } : { x: c.x + ((ziel.x - c.x) / d) * stueck, z: c.z + ((ziel.z - c.z) / d) * stueck };
      if (d > 0.05) c.winkel = Math.atan2(ziel.x - c.x, ziel.z - c.z);
      // Auch wo sie nur noch fällt, braucht es Zeit: Sonst wäre sie das letzte Stück vom Tisch in einem einzigen Takt unten.
      rest -= Math.max(stueck, 0.08);
      const hub = torhub(c, p), dort = bodenUnter(p.x, 90, p.z, nah);
      // Unter einer Tischplatte läuft sie hindurch, vor allem anderen geht es erst hinauf.
      const oben = dort > c.y + hub + RITT.stufe && nah.some((f) => f.y > c.y + hub + RITT.stufe && f.y - f.dicke < c.y + hub + 1 && Math.abs(p.x - f.x) <= f.b / 2 && Math.abs(p.z - f.z) <= f.t / 2);
      if (oben) { c.y += 0.1; continue; }
      const boden = bodenUnter(p.x, c.y + hub + RITT.stufe, p.z, nah);
      Object.assign(c, { x: p.x, z: p.z, y: Math.max(boden, c.y + hub - 0.1) });
    }
  }
  /** Wer nahe genug steht, dass sie stehen bleibt. Vor der Hand hat sie dafür keine Zeit. */
  function besuch({ menschen, kreatur: c }: Welt): Mensch | null {
    return menschen.filter((f) => f.ort === 'haus' && !f.verdeckt && f.liegt <= 0 && !f.gang && !f.fahrt && !f.luftweg && f.zustand !== 'zappelt' && !imKarton(f) && Math.abs(f.y - c.y) <= RITT.hoch && weit(f, c) <= RITT.neugier.weit && freieSicht(f, c))
      .sort((a, b) => weit(a, c) - weit(b, c))[0] ?? null;
  }
  /** Jetzt geht es los. Ohne Reiter hüpft sie erst vom Tisch, mit einem läuft sie, wohin er will. */
  function los(k: Kontext): void {
    const { welt, welt: { kreatur: c } } = k;
    Object.assign(c, { lage: 'frei', seit: welt.zeit });
    von = nach = VOR_DEM_TISCH;
    strecke = []; zimmer = []; hatteReiter = false;
    zurueck = c.reiter === null ? [PUNKTE[VOR_DEM_TISCH]!] : [];
    rennBis = schnauftBis = sitztBis = bleibtBis = sattBis = 0;
    k.melde({ art: 'kreaturLos', x: c.x, y: c.y, z: c.z });
    laut(k, false);
  }
  function heim(k: Kontext): void {
    const { welt, welt: { kreatur: c } } = k, ort = { x: c.x, y: c.y, z: c.z };
    Object.assign(c, { lage: 'heim', reiter: null, seit: welt.zeit, von: ort, tempo: 0, flitzt: false, dauer: klemme(weit(ort, VORN) / KREATUR.fliegt + 1.5, KREATUR.flug.von, KREATUR.flug.bis) });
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
          Object.assign(c, { ...WARTEPLATZ, lage: 'wartet', seit: welt.zeit, dauer: KREATUR.wartet, tempo: 0 });
          return;
        }
        case 'wartet': {
          // Wer aufgesprungen ist, hat den Platz auf ihr sicher, aber ab da gelten die üblichen Regeln.
          if (c.reiter !== null || um >= c.dauer - EPS) { los(k); return; }
          const gast = besuch(welt);
          if (gast && weit(gast, c) > EPS) c.winkel = Math.atan2(gast.x - c.x, gast.z - c.z);
          return;
        }
        case 'frei': {
          // Eine Welle, die über sie hinwegläuft, findet sie wie jeden, der laut ist.
          for (const a of welt.aliens) if (a.horcht && gehoert.get(a.nr) !== a.horcht.seit && wellenweite(a.horcht, welt.zeit) >= weit(a.horcht, c) && wellenweite(a.horcht, welt.zeit) < HORCHEN.weite) { gehoert.set(a.nr, a.horcht.seit); lautUm = 0; }
          if (c.reiter !== null) {
            const wie = fuehre(k);
            if (wie === 'draussen') { heim(k); c.flattert = true; return; }
            if (welt.zeit >= lautUm) laut(k, false);
            if (wie === 'reitet') { zurueck = []; hatteReiter = true; return; }
          }
          // Ob er abstieg, herunterfiel oder gepackt wurde: Von hier aus läuft sie allein weiter, und wieder aufhalten lässt sie sich erst nach einer Weile.
          if (hatteReiter) { hatteReiter = false; sattBis = welt.zeit + RITT.neugier.satt; bleibtBis = 0; findeZurueck(k); }
          const h = hand(welt), rennt = welt.zeit < rennBis, schnauft = !rennt && welt.zeit < schnauftBis;
          if (h && !rennt && !schnauft) erschrickt(k, h);
          c.flitzt = welt.zeit < rennBis;
          c.tempo = c.flitzt ? KREATUR.rennt : schnauft ? KREATUR.keucht : welt.zeit < sitztBis ? 0 : KREATUR.trippelt;
          if (welt.zeit >= lautUm) laut(k, false);
          const gast = h || c.flitzt || zurueck.length > 0 || welt.zeit < sattBis ? null : besuch(welt);
          if (gast) {
            if (bleibtBis === 0) bleibtBis = welt.zeit + RITT.neugier.dauer;
            if (welt.zeit < bleibtBis) {
              if (weit(gast, c) > RITT.neugier.setztSich) c.tempo = RITT.neugier.schleicht; else { c.tempo = 0; c.winkel = Math.atan2(gast.x - c.x, gast.z - c.z); }
            } else { bleibtBis = 0; sattBis = welt.zeit + RITT.neugier.satt; }
          } else bleibtBis = 0;
          if (c.tempo === 0) return;
          if (zurueck.length > 0) { laufeZurueck(k, c.tempo * dt); return; }
          const vorher = nach;
          if (laufe(k, c.tempo * dt, c.flitzt ? h ?? welt.aliens[0]!.hand : null)) neuesZiel(k);
          if (nach !== vorher && !c.flitzt && !schnauft && k.zufall() < 1 / KREATUR.sitzt.nach) sitztBis = welt.zeit + KREATUR.sitzt.von + k.zufall() * (KREATUR.sitzt.bis - KREATUR.sitzt.von);
          return;
        }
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
          Object.assign(c, { ...KREATURPLATZ, lage: 'drin', seit: welt.zeit, winkel: 0, tempo: 0, flattert: false });
          // Wer noch in der Klappe steht, rutscht nach der näheren Seite; hinaus geht es auch ohne sie.
          Object.assign(terrarium, { auf: 0, fortschritt: 0, offen: false, wieder: welt.zeit + TERRARIUMWERTE.pause });
          k.melde({ art: 'kreaturDaheim' });
        }
      }
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      const f = menschAnSitz(k.welt, sitz);
      return aktion.art === 'tun' && f !== undefined && reitknopf(k, f);
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

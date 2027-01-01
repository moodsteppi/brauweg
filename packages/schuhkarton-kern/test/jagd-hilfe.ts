import { AUSGAENGE, BAD, BOEDEN, DURCHGAENGE, FARBWEG, GARAGE, DINGE, WERKZEUG_FUER, FEST, GRUND, KARTON, INNEN, STATIONEN, TIEFE, dingFlaeche, drinnen, festmacher, flaecheUnter, istFrei, istWildweg, kreisGegen, obersteFlaeche, unterkante } from '../src/jagd/arena.js';
import { BADLOECHER } from '../src/jagd/badezimmer.js';
import { BECKEN, imBecken } from '../src/jagd/badmoebel.js';
import { UMRISS, VERBINDUNG, imHeizraum, inVerbindung } from '../src/jagd/grund.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { einstiegRichtung } from '../src/jagd/einstieg.js';
import { Runde } from '../src/jagd/runde.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { MENSCHEN, type MenschStaerke } from '../src/jagd/bots/werte.js';
import { neueKnackaufgabe } from '../src/jagd/knack/index.js';
import { bedeckt } from '../src/jagd/knack/latten.js';
import { zeigt } from '../src/jagd/knack/merken.js';
import { gruen, zeigerOrt } from '../src/jagd/knack/schloss.js';
import { rittkoerper } from '../src/jagd/ritt.js';
import { ROHREBENE, imRohr, passtInsRohr } from '../src/jagd/rohre.js';
import { imTunnel, untenDrin } from '../src/jagd/tunnel.js';
import type { AusgangArt, Ausgangfarbe, DingStand, Eingabe, Ereignis, Flaeche, KnackArt, Knackaufgabe, KnackSicht, KnackZug, Lauffigur, Mensch, Menschenzahl, Punkt, Punkt3, Rechteck, SitzVorgabe, Pannenart } from '../src/jagd/typen.js';
import { zappellaengen } from '../src/jagd/tun.js';
import { pegelBei, schwimmhoehe } from '../src/jagd/wanne.js';
import { STADTEBENE, STADTFEST, STADTRAND, aufStadtgrund, imStadt } from '../src/jagd/stadt.js';
import { TERRARIENRAUM, TERRARIENTUER } from '../src/jagd/terrarienraum.js';
import { imWildgartenMit } from '../src/jagd/wildgarten.js';
import { menschAnSitz } from '../src/jagd/welt.js';
import { ALIEN, DT, KNACKFELD, MENSCH, RITT, TAKT, TRAGEN } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { falscherZugMehr } from './jagd-knack-hilfe.js';

/** Zu viert gibt es beides: fünf Plätze mit einem Alien, sechs mit zweien. */
export const sitze = (menschen: Menschenzahl, bot = false, aliens = menschen > 4 ? 2 : 1): SitzVorgabe[] => [
  ...Array.from({ length: aliens }, (_, i) => ({ rolle: 'alien' as const, name: i === 0 ? 'Alien' : 'Zweites Alien', bot })),
  ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot })),
];
/** Alle, die in den Garten vor dem Haus führen. Die drei aus dem Wildgarten führen gleich ganz hinaus (jagd-wildgarten). */
export const GARTENAUSGAENGE = AUSGAENGE.filter((d) => !istWildweg(d.nr));
/** Die Nummer dieses Ausgangs. */
export const ausgang = (art: AusgangArt | 'flieger'): number => DURCHGAENGE.find((d) => d.art === art)!.nr;
/** Alle haben, was es zum Ausbrechen braucht: die Schlüssel und das Werkzeug für jeden Ausgang, auch für einen, den der Test selbst aufmacht. Es steckt schon, nur die Schlösser sind noch zu. */
export function ruesteAus({ welt }: Runde): void {
  welt.schluessel.da = Math.max(welt.schluessel.da, welt.schluessel.noetig);
  welt.werkzeuge = AUSGAENGE.map((d, i) => ({ art: WERKZEUG_FUER[d.art as AusgangArt], farbe: (i % 3) as Ausgangfarbe, x: d.a.x, z: d.a.z, y: 0, gesehen: true, da: true }));
  for (const d of AUSGAENGE) welt.durchgaenge[d.nr]!.drin = true;
}
/** Ohne den Flitzer, sobald ein Test selbst spielt: Der steht sonst mal hier, mal da, und der große Knopf gälte plötzlich ihm. */
export function runde(menschen: Menschenzahl = 2, startwert = 7, bot = false, aliens?: number): Runde {
  const r = new Runde({ startwert, sitze: sitze(menschen, bot, aliens) });
  if (!bot) r.welt.flitzer = null;
  return r;
}
/** Alle Besetzungen, die es gibt: wie viele Menschen, wie viele Aliens. */
export const BESETZUNGEN: readonly (readonly [Menschenzahl, number])[] = [[1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]];
/** Mitten im Schuhkarton: Dort fängt jeder an, und dorthin trägt ihn das Alien. */
export const IM_KARTON: Punkt3 = { x: (KARTON.x0 + KARTON.x1) / 2, y: 0, z: (KARTON.z0 + KARTON.z1) / 2 };
/** Das Haus, wie es am Anfang der Runde steht: mit allen Tischen. */
export const HAUS: readonly Flaeche[] = festmacher()(runde().welt);
/** Eine Runde, in der das Alien schon da ist und so bald nichts kaputtgeht. */
export function rundeMitAlien(menschen: Menschenzahl = 2, startwert = 7): Runde {
  const r = runde(menschen, startwert);
  while (r.welt.alien.pflicht) r.schritt();
  return r;
}
/** Räumt alle Dinge aus dem Weg: für Tests, die freien Boden brauchen. */
export const raeumeAus = (r: Runde): void => { for (const d of r.welt.dinge) d.lage = 'fliegt', d.seit = Infinity; };
export const takte = (r: Runde, n: number): void => { for (let i = 0; i < n; i++) r.schritt(); };
/** Hält mit dem Stick auf diesen Durchgang zu. false: Dort geht es nirgends hinein. */
export function steuereHinein(r: Runde, f: Mensch, nr: number): boolean {
  const hin = einstiegRichtung(f, nr);
  return hin !== null && r.handeln(f.sitz, { art: 'laufen', ...hin, springen: false });
}
/** Läuft in diesen offenen Durchgang hinein und lässt den Stick dann los. false: Dort kommt er nicht hindurch. */
export function laufHinein(r: Runde, f: Mensch, nr: number): boolean {
  for (let i = 0; i < 2 * TAKT && f.gang?.nr !== nr && steuereHinein(r, f, nr); i++) r.schritt();
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false });
  return f.gang?.nr === nr;
}
/** Alles, was die Runde bisher gemeldet hat, soweit sie es sich noch merkt. */
export const gemeldet = <A extends Ereignis['art']>(r: Runde, art: A): Extract<Ereignis, { art: A }>[] =>
  (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt.map((g) => g.ereignis).filter((e): e is Extract<Ereignis, { art: A }> => e.art === art);

export type Griff = Parameters<typeof zappellaengen>[0];
/** So viele Sekunden nach dem Zupacken beginnt der Takt mit dieser Nummer, und ab wann sitzt darin ein Druck. */
export function taktAb(griff: Griff, nr: number): number { const naechster = zappellaengen(griff); let ab = 0; for (let i = 0; i < nr; i++) ab += naechster(); return ab; }
export const gruenAb = (griff: Griff, nr: number): number => taktAb(griff, nr) * TRAGEN.fenster + taktAb(griff, nr + 1) * (1 - TRAGEN.fenster);

/** Zeigt dorthin: Die Hand kommt von selbst und tut nichts. */
export const zeige = (r: Runde, { x, z }: Punkt): boolean => r.handeln(r.welt.alien.sitz, { art: 'hand', x, z });
/** Tippt dorthin: zugreifen, oder mit voller Hand dort loslassen. */
export const greife = (r: Runde, { x, z }: Punkt): boolean => r.handeln(r.welt.alien.sitz, { art: 'greifen', x, z });
export const schlage = (r: Runde): boolean => r.handeln(r.welt.alien.sitz, { art: 'schlag' });
/** Die Hand steht schon still über der Stelle, in Schwebehöhe. */
/** Stellt es vor das Kaputte und lässt es anfangen. Hinlaufen muss es sonst selbst. */
export function repariere(r: Runde, spiel: Pannenart): boolean {
  handUeber(r, STATIONEN[spiel]);
  return r.handeln(r.welt.alien.sitz, { art: 'reparieren', spiel });
}
export function handUeber(r: Runde, { x, z }: Punkt): void {
  r.welt.alien.hand = { x, y: (obersteFlaeche(x, z, HAUS)?.y ?? 0) + ALIEN.schweben, z };
  zeige(r, { x, z });
}

const ineinander = (a: Rechteck, b: Rechteck): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 - 1e-6 && Math.abs(a.z - b.z) < (a.t + b.t) / 2 - 1e-6;
const mitte = (r: { x0: number; x1: number; z0: number; z1: number }): Rechteck => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, b: r.x1 - r.x0, t: r.z1 - r.z0 });
const GARTEN = mitte(GRUND), UMRISSKASTEN = mitte(UMRISS);
/** Steht etwas ineinander, auf etwas oder draußen? */
export function falschGestellt(dinge: readonly DingStand[]): string | null {
  const da = dinge.filter((d) => d.lage !== 'gehoben' && d.lage !== 'kaputt').map((d) => dingFlaeche(d.nr, d));
  for (const [i, f] of da.entries()) {
    // Was im Garten wächst, bleibt dort, alles andere im Haus.
    const daheim = drinnen(DINGE[Number(f.id.slice(5))]!), ragt = [INNEN, GARAGE, BAD, TERRARIENRAUM].every((r) => f.x - f.b / 2 < r.x0 || f.x + f.b / 2 > r.x1 || f.z - f.t / 2 < r.z0 || f.z + f.t / 2 > r.z1);
    if (daheim ? ragt : !ineinander(f, GARTEN) || ineinander(f, UMRISSKASTEN)) return `${f.id} ragt hinaus`;
    const fest = FEST.find((k) => !BOEDEN.has(k) && unterkante(k) < f.y && ineinander(f, k));
    if (fest) return `${f.id} steht in ${fest.id}`;
    const anderes = da.find((g, j) => j > i && ineinander(f, g));
    if (anderes) return `${f.id} steht in ${anderes.id}`;
  }
  return null;
}

// ---------------------------------------------------------------- Knacken

/** Spielt fehlerlos und zügig: So schnell ist ein geübter Mensch, wenn er weiß, was kommt. */
export const GEUEBT: MenschStaerke = { ...MENSCHEN.schwer, ansehen: [0.15, 0.15], zug: [0.25, 0.25], verzieht: 0 };
export const knackSicht = (f: Mensch): KnackSicht | null => f.knack && f.tutAn && { ziel: f.tutAn, aufgabe: f.knack.aufgabe, nr: f.knack.nr, gesperrtBis: f.knack.gesperrtBis };
/** Setzt jemanden, der schon knackt, an dieses Spiel. */
export function gib(r: Runde, f: Mensch, art: KnackArt, zufall = zufallAus(5)): void {
  Object.assign(f.knack!, { aufgabe: neueKnackaufgabe(art, zufall, r.welt.zeit), seit: r.welt.zeit, gezaehlt: 0, gesperrtBis: 0 });
}
/** Ein Zug, der sicher danebengeht, oder null: Beim Schloss wartet der Aufrufer, bis der Zeiger draußen ist; beim Wischen, am Tresor und an der Wippe ist kein Zug für sich ein Fehler. */
export function falscherZug(a: Knackaufgabe, um: number): KnackZug | null {
  switch (a.art) {
    case 'schloss': { const { von, bis } = gruen(a); return [um, um - DT, um + DT].every((t) => { const z = zeigerOrt(a, t); return z < von || z > bis; }) ? { spiel: 'schloss', um } : null; }
    case 'latten': { const nr = a.bretter.findIndex((_, i) => !a.weg[i] && bedeckt(a, i)); return nr < 0 ? null : { spiel: 'latten', nr, um }; }
    case 'draht': return { spiel: 'draht', punkte: [a.spitze[0], a.spitze[1] < KNACKFELD.h / 2 ? 0 : KNACKFELD.h], um };
    case 'merken': return zeigt(a, um) ? null : { spiel: 'merken', feld: [0, 1, 2, 3].find((i) => !a.ziele.includes(i))!, um };
    default: return falscherZugMehr(a, um);
  }
}
/** Jeder dieser Sitze spielt fehlerlos, bis `fertig` gilt. Liefert die Takte, die es gedauert hat. */
export function knackeBis(r: Runde, wer: readonly number[], fertig: () => boolean, hoechstens = 1200): number {
  const haende = new Map(wer.map((sitz) => [sitz, neueKnackhand()])), zufall = zufallAus(3);
  for (let n = 0; n < hoechstens; n++) {
    if (fertig()) return n;
    for (const [sitz, hand] of haende) {
      const f = menschAnSitz(r.welt, sitz)!, s = knackSicht(f), zug = s && knackzug(hand, s, r.welt.zeit, GEUEBT, zufall);
      if (zug) r.handeln(sitz, { art: 'knack', nr: f.knack!.nr + 1, zug });
    }
    r.schritt();
  }
  throw new Error(`Nach ${hoechstens} Takten noch nicht so weit.`);
}

/** Ein Klotz auf dem Boden, zum Dagegenspringen. */
export const klotz = (x: number, z: number, h: number, breite = 2, unten = 0): Flaeche => ({ id: 'klotz', x, z, b: breite, t: breite, y: unten + h, dicke: h });
export const E = (x = 0, z = 0, springen = false): Eingabe => ({ x, z, springen });

/** Spielt eine Figur mit einer Eingabe je Takt durch und sammelt, was geschah. Ohne Tische; wer sie braucht, gibt sie als `zusatz`. */
export function spiele(start: Punkt3 | Lauffigur, n: number, eingabe: (takt: number, f: Lauffigur) => Eingabe, zusatz: readonly Flaeche[] = []): { f: Lauffigur; vorfaelle: Vorfall[]; verlauf: Lauffigur[] } {
  let f = 'zustand' in start ? start : neueLauffigur(start);
  const vorfaelle: Vorfall[] = [], verlauf: Lauffigur[] = [f], fest = [...FEST, ...zusatz];
  for (let i = 0; i < n; i++) {
    const s = menschSchritt(f, eingabe(i, f), DT, fest);
    f = s.figur;
    vorfaelle.push(...s.vorfaelle);
    verlauf.push(f);
  }
  return { f, vorfaelle, verlauf };
}

/** Steckt die Figur in etwas, steht sie unter dem Boden, aber weder im Tunnel noch im Rohr, oder jenseits des Zauns? Meldet den Grund oder null. */
export function fehlerhaft(f: Lauffigur, zusatz: readonly Flaeche[] = [], fest: readonly Flaeche[] = [...FEST, ...zusatz], dinge: readonly DingStand[] = []): string | null {
  for (const [name, wert] of Object.entries(f)) if (typeof wert === 'number' && !Number.isFinite(wert)) return `${name} ist ${wert}`;
  // Im Durchgang führt ihn der Weg durch Wand und Boden, und zum Farbeimer steigt er schon im Rohr an der Wand hinauf.
  if (f.gang) return f.y < -TIEFE - 1e-6 && !(f.gang.nr === FARBWEG.nr ? imRohr(f.y) : f.y === ROHREBENE) ? `tiefer als der Tunnel: ${f.y}` : null;
  if (imRohr(f.y)) return f.y !== ROHREBENE || !passtInsRohr(f.x, f.z) ? `im Blech: ${f.x} ${f.y} ${f.z}` : null;
  // Nach Tropfstadt läuft man einfach hinein. Sie liegt tief unter allem auf ihrer eigenen Ebene, mit eigenem Rand und eigenen Häusern.
  if (imStadt(f.y)) {
    if (f.y < STADTEBENE - 1e-6 || f.y > STADTEBENE + STADTRAND.decke || !aufStadtgrund(f.x, f.z, MENSCH.radius - 1e-6)) return `neben der Stadt: ${f.x} ${f.y} ${f.z}`;
    return !f.hochzug && STADTFEST.some((k) => !istFrei(f.x, f.y + (f.amBoden ? 0.3 : 0.12 + Math.max(0, -f.vy) * DT), f.z, [k]) && !istFrei(f.x, f.y, f.z, [k])) ? `steckt in der Stadt: ${f.x} ${f.y} ${f.z}` : null;
  }
  if (untenDrin(f.y)) return Math.abs(f.y + TIEFE) > 1e-9 || !imTunnel(f.x, f.z) ? `in der Erde: ${f.x} ${f.y} ${f.z}` : null;
  if (f.y < -1e-6) return `unter dem Boden: ${f.y}`;
  const r = MENSCH.radius - 1e-6;
  // In Bad und Heizraum geht es je durch ein Loch unten in der Tür, zu den Terrarien durch eine offene, ganz ohne Durchgang. Wer um ihre Ecke biegt, ist ihr näher als eine Armlänge; dass er nicht darin steckt, prüft unten `fest`.
  const imLoch = f.z > GRUND.z1 - 1 && f.z < BAD.z0 + 1 && [...BADLOECHER, TERRARIENTUER].some((l) => f.x > l.von && f.x < l.bis);
  // Im Heizraum und im Spinnentunnel zwischen Bad und Garage halten ihn deren eigene Wände; dass er in keiner steckt, prüft unten `fest`.
  const imGang = imHeizraum(f) || (Math.abs(f.x - (VERBINDUNG.x0 + VERBINDUNG.x1) / 2) < (VERBINDUNG.x1 - VERBINDUNG.x0) / 2 + 1 && inVerbindung({ x: VERBINDUNG.x1 - 1, z: f.z }));
  if (!imLoch && !imWildgartenMit(f, r) && !imGang && [GRUND, GARAGE, BAD, TERRARIENRAUM].every((g) => f.x < g.x0 + r || f.x > g.x1 - r || f.z < g.z0 + r || f.z > g.z1 - r)) return `außerhalb: ${f.x} ${f.z}`;
  // In der Wanne trägt ihn das Wasser. Wer vom Rand hineinfällt, taucht erst unter und steigt dann auf, also gilt alles zwischen Grund und Wasserspiegel.
  if (f.schwimmt) { if (!imBecken(f.x, f.z) || f.y < BECKEN.grund - 1e-6 || f.y > schwimmhoehe(pegelBei(1)) + 1e-6) return `schwimmt neben dem Wasser: ${f.x} ${f.y} ${f.z}`; }
  else if (f.amBoden) {
    const boden = flaecheUnter(f.x, f.z, f.y + 1e-3, fest);
    // Wer reitet, den trägt Momo: Für sie sind auch Schuhe und Kartons Klötze, und ihre Beine reichen weiter als seine Füße.
    const traegt = !!f.ritt && rittkoerper(fest, dinge, f).some((k) => Math.abs(k.y - f.y) <= 1e-3 && kreisGegen(f.x, f.z, RITT.radius, k) !== null);
    if (!traegt && (!boden || Math.abs(boden.y - f.y) > 1e-3)) return `steht auf nichts: ${f.x} ${f.y} ${f.z}`;
  }
  // Wer zu klettern anfängt, während sein Rand noch über einer Stufe ist (Werkbank neben der Garagentreppe), hängt im ersten Augenblick ebenso.
  const amFuss = f.klettert !== null && f.y < 0.3;
  // Am Boden darf der Rand der Figur über eine Stufe ragen, die sie hinaufläuft. Beim Hinunterfallen ist ihr Rand noch kurz über
  // der Kante, bis der nächste Schritt sie danebenschiebt: stufeLuft und ein Takt Fall. Beim Hochfliegen stößt der Rand des Kopfs
  // genauso kurz von unten an eine Tischkante.
  if (!f.hochzug && !(f.vy > 0 && istFrei(f.x, f.y - (f.vy + (MENSCH.schwerkraft * DT) / 2) * DT + 1e-6, f.z, fest)) && fest.some((k) => !istFrei(f.x, f.y + (f.amBoden || amFuss ? 0.3 : 0.12 + Math.max(0, -f.vy) * DT), f.z, [k]) && !istFrei(f.x, f.y, f.z, [k]))) return `steckt in etwas: ${f.x} ${f.y} ${f.z}`;
  return null;
}

/**
 * Was beide Bots brauchen: Wege durch das Haus, über Möbel, durch Tunnel und Rohre und durch den Garten, dazu Zufall in Spannen.
 *
 * Das Netz hängt allein am festen Haus aus arena.ts und wird darum einmal je Programm gerechnet: eine Tafel, kein Zustand einer Runde.
 *   Das dauert, und so lange stünde auf dem Server jedes Spiel still. Darum geht es in kurzen Stücken (netzWeiter), und der Server fängt
 *   damit an, bevor jemand spielt; wer es früher braucht, rechnet den Rest am Stück (netz). Was sich bewegt (Tischbeine, Verstecke), rechnet jeder Bot in seiner `Lage` dazu, wenn das Alien etwas umstellt.
 */
import { ankunft, autoFlaeche, flitzerFlaeche, BADBODEN, BODEN, DURCHGAENGE, FEST, GANGBODEN, GARAGENBODEN, HOCHPLATTEN, MOEBEL, RUMPF, STEIGWEG, TERRARIENBODEN, TIEFE, dingBeine, dingFlaeche, festmacher, flaecheUnter, freieSicht, gangDauer, inMauer, istFrei as passt, liegtUeber, unterkante } from '../arena.js';
import { BADTEILE } from '../badmoebel.js';
import { ueberWasser } from '../beckenleben.js';
import { menschSchritt, neueLauffigur } from '../bewegung.js';
import { gedeckt } from '../deckung.js';
import { EIMERTEILE, eimerFlaeche } from '../eimerplatz.js';
import { rankeFlaeche } from '../fensterplatz.js';
import { GELAENDE, HINDERNISSE, TREPPE, imWasser } from '../grund.js';
import { gruenBei, gruenTempo } from '../gruen.js';
import { BIOSPHAERE, hinterGlas, inHoehle, klappenFlaeche } from '../biosphaere.js';
import { KRACHMACHER, krachBei } from '../krach.js';
import { imNetz } from '../lasernetz.js';
import { ROHREBENE, imRohr, passtInsRohr } from '../rohre.js';
import { imTunnel, lochBei, untenDrin } from '../tunnel.js';
import { aliensIn } from '../tun.js';
import type { Flaeche, Hausstand, Lauffigur, OffeneAufgabe, Punkt, Punkt3, Sicht, SpielArt } from '../typen.js';
import { nahWanne } from '../wanne.js';
import { WANNE } from '../badezimmer.js';
import { DT, GARTENWERTE, MENSCH, NETZ, ROHRWERTE, SCHWIMMEN, STURZ, TUNNELWERTE, lichtWeite } from '../werte.js';
import { BAUMPILZE, EICHHORNAST, PILZMASS } from '../wildgarten.js';
import { WILDBOEDEN, WILDTEILE } from '../wildflaechen.js';

import { blattreif } from './blatthand.js';
import { PLAETZE, TOR, schwimmzeit } from './schwimmer.js';
import { FLUCHT, WEGE, type Spanne } from './werte.js';

export const inSpanne = ([von, bis]: Spanne, zufall: number): number => von + (bis - von) * zufall;
/** Rechnet beim ersten Mal und merkt sich das Ergebnis. Nur für das, was allein aus dem festen Haus folgt, nie für eine Runde. */
function einmal<T>(rechne: () => T): () => T {
  let wert: T | null = null;
  return () => (wert ??= rechne());
}
/** Dasselbe für etwas, das länger dauert: `weiter` rechnet ein kurzes Stück und sagt, ob es fertig ist; `ganz` rechnet den Rest am Stück. */
function inStuecken<T>(rechne: () => Generator<void, T>): { weiter: () => boolean; ganz: () => T } {
  const bau = rechne();
  let stand: IteratorResult<void, T> | null = null;
  const weiter = (): boolean => (stand?.done ? true : (stand = bau.next()).done === true);
  return { weiter, ganz: () => { while (!weiter()); return stand!.value as T; } };
}
export const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const RICHTUNGEN: readonly Punkt[] = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];

// ---------------------------------------------------------------- Das feste Netz

export interface NetzKante {
  nach: number;
  /** `schwimmen`: im großen Aquarium, geführt von schwimmer.ts. */
  art: 'gehen' | 'springen' | 'fallen' | 'gang' | 'schwimmen';
  /** Sekunden. */
  kosten: number;
  /** In diese Richtung drückt er am Übergang; ohne Angabe zum Ziel hin. */
  richtung?: Punkt;
  /** Nummer des Durchgangs. */
  gang?: number;
}
export interface Knoten extends Punkt3 { nr: number; kanten: NetzKante[] }
/** Alle Kanten hintereinander, die von Knoten `nr` ab `ab[nr]`. Die Suche fasst jede an und liest sie von hier; über die Listen an den Knoten dauerte sie merklich länger. */
interface Kantentafel {
  ab: Int32Array;
  kanten: NetzKante[];
  nach: Int32Array;
  kosten: Float64Array;
  geht: Uint8Array;
  /** Was es kostet, dass er dort auf etwas tritt, das Töne macht. */
  krach: Float64Array;
}
/** Die Knoten allein, dazu je Zelle ihre Nummern. */
interface Raster { knoten: Knoten[]; zellen: number[][] }
export interface Netz extends Raster { tafel: Kantentafel }

const R = WEGE.raster, BREIT = Math.round((GELAENDE.x1 - GELAENDE.x0) / R), TIEF = Math.floor((GELAENDE.z1 - GELAENDE.z0) / R);
const mitteX = (i: number): number => GELAENDE.x0 + (i + 0.5) * R, mitteZ = (j: number): number => GELAENDE.z0 + (j + 0.5) * R;
const zelle = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / R)));
const spalte = (x: number): number => zelle(x - GELAENDE.x0, BREIT), zeile = (z: number): number => zelle(z - GELAENDE.z0, TIEF);

/**
 * Was in der Nähe einer Zelle steht, in derselben Reihenfolge wie in der ganzen Liste: Für jede Frage alles auf dem Grundstück durchzugehen,
 * kostete ein Vielfaches. `rand` ist so weit, wie die Frage höchstens reicht. Gemerkt je Kachel aus KACHEL × KACHEL Zellen.
 */
const KACHEL = 8;
function umgebung(alle: readonly Flaeche[], rand: number): (i: number, j: number) => readonly Flaeche[] {
  const gemerkt = new Map<number, readonly Flaeche[]>();
  return (i, j) => {
    const a = Math.floor(i / KACHEL), b = Math.floor(j / KACHEL), nr = a * TIEF + b;
    let hier = gemerkt.get(nr);
    if (!hier) {
      const x0 = GELAENDE.x0 + a * KACHEL * R - rand, x1 = x0 + KACHEL * R + 2 * rand, z0 = GELAENDE.z0 + b * KACHEL * R - rand, z1 = z0 + KACHEL * R + 2 * rand;
      gemerkt.set(nr, hier = alle.filter((f) => { const t = f.rund ? f.b : f.t; return f.x + f.b / 2 >= x0 && f.x - f.b / 2 <= x1 && f.z + t / 2 >= z0 && f.z - t / 2 <= z1; }));
    }
    return hier;
  };
}
/** Takte, die eine Sprungprobe höchstens dauert. */
const PROBE = 28;

/** Der Knoten, auf dem jemand hier steht, oder der nächste daneben auf derselben Höhe; -1, wenn keiner in der Nähe ist. `gilt`: Nur solche zählen. */
export function knotenBei({ knoten, zellen }: Raster, p: Punkt3, umkreis = 3, gilt: (k: Knoten) => boolean = () => true): number {
  const cx = spalte(p.x), cz = zeile(p.z);
  let beste = -1, wert = Infinity;
  for (let r = 0; r <= umkreis && (beste < 0 || r < 2); r++) {
    for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
      if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r || i < 0 || j < 0 || i >= BREIT || j >= TIEF) continue;
      for (const nr of zellen[i * TIEF + j]!) {
        const k = knoten[nr]!, hoch = Math.abs(k.y - p.y);
        if (hoch > 0.6) continue;
        const w = weit(k, p) + hoch * 2;
        if (w < wert && gilt(k)) { wert = w; beste = nr; }
      }
    }
  }
  return beste;
}

/**
 * Steht zwischen `p` und dem Knoten nichts? Der nächste Knoten kann hinter einer dünnen Wand liegen, etwa drinnen im Terrarium, während man außen an der Scheibe
 * steht: Dorthin liefe ein Bot ewig gegen das Glas.
 */
export function offenZu(p: Punkt3, k: Punkt3, fest: readonly Flaeche[]): boolean {
  const y = Math.max(p.y, k.y) + 0.02, n = Math.ceil(weit(p, k) / (R / 2));
  for (let i = 1; i < n; i++) if (!passt(p.x + ((k.x - p.x) * i) / n, y, p.z + ((k.z - p.z) * i) / n, fest)) return false;
  return true;
}

/** Springt von hier geradeaus und meldet, wo er oben ankommt. Mit denselben Regeln wie die echte Figur, darum stimmt es. */
export function springeProbe(netz: Raster, von: Knoten, richtung: Punkt, fest: readonly Flaeche[]): { nach: number; dauer: number } | null {
  // Meist springt er einen Schritt weiter ab, dann reicht es bis in die Hecke. Vor einem Abgrund läge die Kante da schon hinter ihm: Dort springt er aus dem Stand.
  return springeAb(netz, von, richtung, fest, 0) ?? springeAb(netz, von, richtung, fest, MENSCH.nachsicht);
}
/** So viele Takte darf es über alle Blätter dauern. */
const BLATTPROBE = 240;
function springeAb(netz: Raster, von: Knoten, richtung: Punkt, fest: readonly Flaeche[], nachsicht: number): { nach: number; dauer: number } | null {
  let f: Lauffigur = { ...neueLauffigur(von), nachsicht };
  // Hängt sie an einer Hecke, darf es länger dauern: Weiter weg kommt sie dabei nicht.
  // Über die Blätter der Liane geht es Sprung für Sprung (blatthand.ts), das dauert noch länger.
  for (let i = 1; i <= PROBE || ((f.klettert || f.hochzug) && i <= 5 * PROBE) || (f.blatt && i <= BLATTPROBE); i++) {
    f = menschSchritt(f, { ...richtung, springen: i < 4, ...(f.blatt && blattreif(f.blatt) ? { zieht: true } : {}) }, DT, fest).figur;
    if (!f.amBoden || i < 3) continue;
    // Da fiele er hinein.
    if (ueberLoch(f.x, f.y, f.z)) return null;
    if (f.y < von.y - MENSCH.stufe) return null;
    // Gelandet ist er erst an einem Knoten, zu dem er von dort auch hinkommt.
    const nach = knotenBei(netz, f, 1, (k) => offenZu(f, k, fest));
    return nach < 0 || nach === von.nr ? null : { nach, dauer: i * DT };
  }
  return null;
}

const ueberLoch = (x: number, y: number, z: number): boolean => Math.abs(y) < 0.05 && lochBei(x, z) !== null;

/** Hält nach jedem kurzen Stück an. */
function* baueNetz(): Generator<void, Netz> {
  const knoten: Knoten[] = [], zellen: number[][] = [], netz = { knoten, zellen };
  // Gefragt wird bis zwei Zellen weiter, und ein Sprung kommt höchstens so weit, wie man in der Zeit rennt, dazu Körper und Arme.
  const nah = umgebung(FEST, 2 * R + 1), imSprung = umgebung(FEST, PROBE * DT * MENSCH.tempo + 1.5), stufen = umgebung([BODEN, GARAGENBODEN, TERRARIENBODEN, GANGBODEN, ...MOEBEL, ...HOCHPLATTEN, ...RUMPF.filter((f) => !f.spitz), ...TREPPE, ...BIOSPHAERE.filter((f) => !f.spitz), ...HINDERNISSE.filter((h) => !h.spitz), ...EIMERTEILE.filter((f) => !f.spitz), BADBODEN, ...BADTEILE.filter((f) => !f.spitz && f.art !== 'wannengrund'), ...WILDBOEDEN, ...WILDTEILE.filter((f) => !f.spitz)], 0.1);
  for (let i = 0; i < BREIT; i++, yield) for (let j = 0; j < TIEF; j++) {
    /** Ohne alles, was das Alien bewegen kann. */
    const istFrei = (x: number, y: number, z: number): boolean => passt(x, y, z, nah(i, j)) && !ueberLoch(x, y, z);
    const x = mitteX(i), z = mitteZ(j), hier: number[] = [];
    for (const [da, y] of [[imTunnel, -TIEFE], [passtInsRohr, ROHREBENE]] as const) if (da(x, z)) { hier.push(knoten.length); knoten.push({ nr: knoten.length, x, y, z, kanten: [] }); }
    // Im Aquarium gibt es nur die Stelle hinter der Wasserhaut und die Plätze, die unten dazukommen.
    if (ueberWasser({ x, z }) && weit({ x, z }, TOR) > 0.75) { zellen.push(hier); continue; }
    const hoehen = new Set(stufen(i, j).filter((f) => liegtUeber(f, x, z)).map((f) => f.y));
    for (const y of [...hoehen].sort((a, b) => a - b)) {
      if (!istFrei(x, y, z)) continue;
      hier.push(knoten.length);
      knoten.push({ nr: knoten.length, x, y, z, kanten: [] });
    }
    zellen.push(hier);
  }
  const an = (i: number, j: number, y: number): Knoten | undefined =>
    (i < 0 || j < 0 || i >= BREIT || j >= TIEF ? undefined : zellen[i * TIEF + j]!.map((n) => knoten[n]!).find((k) => Math.abs(k.y - y) <= MENSCH.stufe));
  const amBoden = (a: Knoten, b: Knoten): number => { const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; return a.y >= 0.05 || b.y >= 0.05 ? 1 : imWasser(m.x, m.z) ? GARTENWERTE.waten : gruenTempo(m); };
  /** Durch das Lasernetz geht es Ebene für Ebene. Unten rennt er, im Rohr beeilt er sich, im Bach watet er, in der Badewanne paddelt er, und durch hohes Gras geht es langsamer. */
  const tempo = (a: Knoten, b: Knoten): number => imNetz({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }) && !untenDrin(a.y) ? NETZ.wegtempo : MENSCH.tempo * (nahWanne(a) && a.y < WANNE.rand - 1 ? SCHWIMMEN.tempo / MENSCH.tempo : imRohr(a.y) ? ROHRWERTE.schnell : untenDrin(a.y) ? TUNNELWERTE.schnell : amBoden(a, b));
  /** So hoch kommt man nur kletternd. */
  const oben = new Set([...MOEBEL, ...HOCHPLATTEN, ...HINDERNISSE, ...BADTEILE, ...WILDTEILE].filter((h) => h.griffig).map((h) => h.y));
  for (const k of knoten) {
    const i = spalte(k.x), j = zeile(k.z), unten = untenDrin(k.y), fest = nah(i, j), istFrei = (x: number, y: number, z: number): boolean => passt(x, y, z, fest) && !ueberLoch(x, y, z);
    if (k.nr % 100 === 0) yield;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const n = an(i + dx, j + dz, k.y);
      // Eine niedrige Stufe hinauf läuft er wie die Figur einfach. Schräg nur, wenn beide Seiten frei sind, sonst bliebe er an der Ecke hängen; und nie über eine dünne Stelle im Weg hinweg.
      if (n && (!dx || !dz || (an(i + dx, j, k.y) && an(i, j + dz, k.y))) && (unten ? (imRohr(k.y) ? passtInsRohr : imTunnel)((k.x + n.x) / 2, (k.z + n.z) / 2) : istFrei((k.x + n.x) / 2, Math.max(k.y, n.y), (k.z + n.z) / 2))) k.kanten.push({ nach: n.nr, art: 'gehen', kosten: (Math.hypot(dx, dz) * R) / tempo(k, n) });
    }
    // Im Lasernetz führt kein Sprung irgendwohin: Dort steht er gleich wieder auf seinem Platz.
    if (unten || imNetz(k, R)) continue;
    for (const r of RICHTUNGEN) {
      if (an(i + r.x, j + r.z, k.y)) continue;
      const lohnt = Array.from({ length: WEGE.sprungweite }, (_, n) => n + 1).some((n) => {
        const a = i + r.x * n, b = j + r.z * n;
        return a >= 0 && b >= 0 && a < BREIT && b < TIEF && zellen[a * TIEF + b]!.some((m) => knoten[m]!.y > k.y - MENSCH.stufe && (knoten[m]!.y <= k.y + 1.6 || oben.has(knoten[m]!.y)));
      });
      const probe = lohnt && springeProbe(netz, k, r, imSprung(i, j));
      if (probe) k.kanten.push({ nach: probe.nach, art: 'springen', kosten: probe.dauer + WEGE.springen, richtung: r });
      for (const n of [1, 2]) {
        const x = k.x + r.x * n * R, z = k.z + r.z * n * R;
        if (!istFrei(x, k.y, z)) break;
        const boden = flaecheUnter(x, z, k.y, fest)!, tief = k.y - boden.y, darunter = tief > MENSCH.stufe ? an(i + r.x * n, j + r.z * n, boden.y) : undefined;
        if (!darunter || !istFrei(x, k.y - 0.3, z)) continue;
        k.kanten.push({ nach: darunter.nr, art: 'fallen', kosten: (n * R) / MENSCH.tempo + Math.sqrt((2 * tief) / MENSCH.schwerkraft) + WEGE.fallen + (tief >= STURZ.ab ? STURZ.liegen : 0), richtung: r });
        break;
      }
    }
  }
  // Die Pilze am Riesenbaum stehen im Kreis, kein Sprung geht dort nach einer der vier Richtungen: Von jedem geradeaus zum nächsten, und vom letzten auf den Ast.
  for (const [i, ziel] of [...BAUMPILZE.slice(1), { ...EICHHORNAST.von, x: EICHHORNAST.von.x + 0.5 }].entries()) {
    const hier = BAUMPILZE[i]!;
    for (const k of knoten) {
      if (Math.abs(k.y - hier.y) > 0.05 || weit(k, hier) > PILZMASS.b / 2) continue;
      const l = weit(k, ziel), richtung = { x: (ziel.x - k.x) / l, z: (ziel.z - k.z) / l }, probe = springeProbe(netz, k, richtung, FEST);
      if (probe) k.kanten.push({ nach: probe.nach, art: 'springen', kosten: probe.dauer + WEGE.springen, richtung });
    }
    yield;
  }
  for (const d of DURCHGAENGE) {
    // Unter die Decke will kein Bot: Dort sitzt er sicher, und die Runde steht. Wer fliegt, geht am Seil hinauf (bots/flieger.ts).
    if (d.hinaus || d === STEIGWEG) continue;
    // Ein Loch hat keinen Knoten in der Mitte: hinein geht es vom Rand, und heraus kommt man daneben.
    const a = knotenBei(netz, d.a), b = knotenBei(netz, d.b, 1), kosten = gangDauer(d) + WEGE.gang;
    knoten[a]!.kanten.push({ nach: b, art: 'gang', kosten, gang: d.nr });
    // In den Schuhkarton hinein geht es nicht, und die Rutsche hinauf auch nicht.
    if (!d.karton && d.art !== 'rutsche') knoten[b]!.kanten.push({ nach: knotenBei(netz, ankunft(d, true)), art: 'gang', kosten, gang: d.nr });
  }
  const tor = knotenBei(netz, TOR, 1);
  for (const p of PLAETZE) {
    const nr = knoten.length, kosten = schwimmzeit(p);
    zellen[spalte(p.x) * TIEF + zeile(p.z)]!.push(nr);
    knoten.push({ nr, ...p, kanten: [{ nach: tor, art: 'schwimmen', kosten }] });
    knoten[tor]!.kanten.push({ nach: nr, art: 'schwimmen', kosten });
  }
  return { ...netz, tafel: yield* baueTafel(knoten) };
}
function* baueTafel(knoten: readonly Knoten[]): Generator<void, Kantentafel> {
  const laut = new Uint8Array(knoten.length), ab = new Int32Array(knoten.length + 1);
  for (const k of knoten) {
    if (k.nr % 1000 === 0) yield;
    if (krachBei(k, MENSCH.radius)) laut[k.nr] = 1;
    ab[k.nr + 1] = ab[k.nr]! + k.kanten.length;
  }
  const n = ab[knoten.length]!, t: Kantentafel = { ab, kanten: [], nach: new Int32Array(n), kosten: new Float64Array(n), geht: new Uint8Array(n), krach: new Float64Array(n) };
  for (const { nr, kanten } of knoten) {
    if (nr % 1000 === 0) yield;
    for (const k of kanten) {
      const e = t.kanten.push(k) - 1;
      t.nach[e] = k.nach; t.kosten[e] = k.kosten;
      t.geht[e] = k.art === 'gehen' ? 1 : 0;
      t.krach[e] = laut[k.nach] && !laut[nr] ? WEGE.krach : 0;
    }
  }
  return t;
}
/** `netzWeiter` rechnet ein kurzes Stück weiter; `true`, sobald das Netz steht. */
export const { weiter: netzWeiter, ganz: netz } = inStuecken(baueNetz);
const immerGedeckt = einmal(() => Uint8Array.from(netz().knoten, (k) => (untenDrin(k.y) || inMauer(k.x, k.z) || gruenBei(k) || inHoehle(k) ? 1 : 0)));

// ---------------------------------------------------------------- Was gerade wo steht

export interface Lage {
  /** Woran man stößt. */
  fest: readonly Flaeche[];
  /** Je Knoten: Hier steht ein Tischbein im Weg. */
  zu: Uint8Array;
  /** Je Knoten: Hier sieht ihn das Alien nicht, weil ein Ding, ein Mauseloch, der Boden oder etwas Grünes ihn verbirgt. */
  deckt: Uint8Array;
}
/** Rechnet nur neu, wenn sich etwas bewegt hat. Je Bot-Fabrik einer, wie festmacher(). */
export function lagemacher(): (stand: Hausstand) => Lage {
  const festFuer = festmacher();
  /** Die Werte vom letzten Mal, nicht der Stand selbst: Der ändert sich unter der Hand. */
  const da: (number | string)[] = [];
  let lage: Lage | null = null;
  return (stand) => {
    const { dinge, streiche, flitzer, pflanze, terrarium, eimer } = stand, auto = [...autoFlaeche(streiche), ...(flitzer?.lage === 'steht' ? [flitzerFlaeche(flitzer)] : []), ...(pflanze?.stufe === 'gewachsen' ? [rankeFlaeche()] : []), ...klappenFlaeche(terrarium), ...eimerFlaeche(eimer)];
    // Zahl für Zahl statt als ein langer Text: Gefragt wird je Bot und Takt.
    let n = 0, gleich = true;
    const merke = (wert: number | string): void => { if (da[n] !== wert) { da[n] = wert; gleich = false; } n++; };
    merke(auto.length);
    for (const a of auto) { merke(a.x); merke(a.z); }
    for (const d of dinge) { merke(d.lage); merke(d.x); merke(d.z); }
    if (da.length !== n) { da.length = n; gleich = false; }
    if (lage && gleich) return lage;
    const { knoten, zellen } = netz(), zu = new Uint8Array(knoten.length), deckt = immerGedeckt().slice();
    /** Alle Knoten in diesem Umkreis eines Grundrisses. */
    const um = (f: Flaeche, rand: number, tu: (k: Knoten) => void): void => {
      for (let i = spalte(f.x - f.b / 2 - rand); i <= spalte(f.x + f.b / 2 + rand); i++) for (let j = zeile(f.z - f.t / 2 - rand); j <= zeile(f.z + f.t / 2 + rand); j++) for (const nr of zellen[i * TIEF + j]!) tu(knoten[nr]!);
    };
    for (const a of auto) um(a, MENSCH.radius, (k) => { if (Math.abs(k.y - unterkante(a)) < 0.5 && Math.abs(k.x - a.x) < a.b / 2 + MENSCH.radius && Math.abs(k.z - a.z) < a.t / 2 + MENSCH.radius) zu[k.nr] = 1; });
    for (const d of dinge) {
      if (d.lage !== 'steht') continue;
      const f = dingFlaeche(d.nr, d);
      um(f, 0, (k) => { if (Math.abs(k.y) < 0.5 && liegtUeber(f, k.x, k.z)) deckt[k.nr] = 1; });
      for (const bein of dingBeine(d.nr, d)) um(bein, MENSCH.radius, (k) => { if (!untenDrin(k.y) && k.y < bein.y && Math.hypot(k.x - bein.x, k.z - bein.z) < bein.b / 2 + MENSCH.radius) zu[k.nr] = 1; });
    }
    return lage = { fest: festFuer(stand), zu, deckt };
  };
}

// ---------------------------------------------------------------- Suchen

export interface Suche {
  start: number;
  /** Diese Durchgänge hält er für versperrt. */
  zu: ReadonlySet<number>;
  /** Übergänge, die eben nicht klappten, als `von>nach`. */
  gesperrt: ReadonlySet<string>;
  /** Hier hängt eine Hand: In ihrem Licht wird offenes Gelände teuer, in ihrer Nähe sehr. Bis zu dem Rand, an dem er alles fallen lässt; sonst führte ihn der Weg am Licht entlang immer wieder hinein und zurück. */
  haende: readonly (Punkt & { licht: number })[];
  lage: Lage;
}
export interface Karte { dauer: Float64Array; ueber: (NetzKante | null)[]; von: Int32Array }
export const kennung = (von: number, nach: number): string => `${von}>${nach}`;

/** Wie lange es von hier zu jedem Knoten dauert (Dijkstra). Eine Suche beantwortet damit alle Fragen einer Entscheidung. */
export function sucheWege(n: Netz, s: Suche): Karte {
  const { knoten } = n, dauer = new Float64Array(knoten.length).fill(Infinity), von = new Int32Array(knoten.length).fill(-1);
  const ueber: (NetzKante | null)[] = new Array<NetzKante | null>(knoten.length).fill(null), fertig = new Uint8Array(knoten.length);
  const haufen: number[] = [], werte: number[] = [];
  const rein = (nr: number, w: number): void => {
    let i = haufen.length;
    while (i > 0) { const e = (i - 1) >> 1; if (werte[e]! <= w) break; haufen[i] = haufen[e]!; werte[i] = werte[e]!; i = e; }
    haufen[i] = nr; werte[i] = w;
  };
  const raus = (): number => {
    const oben = haufen[0]!, nr = haufen.pop()!, w = werte.pop()!, l = haufen.length;
    if (l > 0) {
      let i = 0;
      for (;;) { let k = 2 * i + 1; if (k >= l) break; if (k + 1 < l && werte[k + 1]! < werte[k]!) k++; if (werte[k]! >= w) break; haufen[i] = haufen[k]!; werte[i] = werte[k]!; i = k; }
      haufen[i] = nr; werte[i] = w;
    }
    return oben;
  };
  if (s.start < 0) return { dauer, ueber, von };
  const { kanten, ab, nach, kosten, geht, krach } = n.tafel, { zu, deckt } = s.lage;
  /** Je Knoten, wie viel teurer ihn die Hand macht; 0 heißt: noch nicht gefragt. Gefragt wird sonst einmal je Kante, achtmal so oft. */
  const teurer = new Float64Array(knoten.length);
  const wegenHand = (nr: number): number => {
    const z = knoten[nr]!;
    let mal = 1;
    for (const hand of s.haende) {
      // Die meisten Knoten liegen weit weg von ihr. Der Hauch dazu, damit an der Grenze allein der genaue Vergleich darunter entscheidet.
      const reicht = hand.licht + FLUCHT.vorsicht + 1e-6;
      if (Math.abs(z.x - hand.x) > reicht || Math.abs(z.z - hand.z) > reicht) continue;
      const d = deckt[nr] || hinterGlas(z) ? Infinity : weit(z, hand);
      if (d < hand.licht + FLUCHT.vorsicht && freieSicht(hand, z) && !gedeckt(hand, z)) mal = Math.max(mal, d < WEGE.handnah ? WEGE.unterHand : WEGE.gesehen);
    }
    return mal;
  };
  dauer[s.start] = 0;
  rein(s.start, 0);
  while (haufen.length) {
    const nr = raus();
    if (fertig[nr]) continue;
    fertig[nr] = 1;
    const hier = dauer[nr]!;
    for (let e = ab[nr]!; e < ab[nr + 1]!; e++) {
      const z = nach[e]!;
      if (fertig[z] || zu[z]) continue;
      if (!geht[e]) {
        const { gang } = kanten[e]!;
        if ((gang !== undefined && s.zu.has(gang)) || (s.gesperrt.size > 0 && s.gesperrt.has(kennung(nr, z)))) continue;
      }
      let w = kosten[e]!;
      if (s.haende.length > 0) w *= teurer[z] ||= wegenHand(z);
      w += krach[e]!;
      if (hier + w >= dauer[z]!) continue;
      dauer[z] = hier + w; von[z] = nr; ueber[z] = kanten[e]!;
      rein(z, hier + w);
    }
  }
  return { dauer, ueber, von };
}

export interface Wegstueck { von: number; kante: NetzKante }
/** Der Weg dorthin, Stück für Stück; leer, wenn es keinen gibt oder er schon da ist. */
export function wegNach({ ueber, von }: Karte, ziel: number): Wegstueck[] {
  const weg: Wegstueck[] = [];
  for (let n = ziel; n >= 0 && ueber[n]; n = von[n]!) weg.push({ von: von[n]!, kante: ueber[n]! });
  return weg.reverse();
}

/** Kommt man von hier geradeaus dorthin, ohne von der Fläche zu treten, anzustoßen oder unterwegs Krach zu machen? */
export function geradeFrei({ knoten, zellen }: Raster, { fest }: Lage, a: Punkt3, b: Punkt3): boolean {
  const n = Math.ceil(weit(a, b) / (R / 2)), leise = !krachBei(a, MENSCH.radius) && !krachBei(b, MENSCH.radius);
  // Im Haus steht sehr viel, an dieser Strecke fast nichts davon. Einmal aussortiert, muss nicht jede Stelle nach allem fragen.
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, rx = Math.abs(a.x - b.x) / 2 + MENSCH.radius, rz = Math.abs(a.z - b.z) / 2 + MENSCH.radius;
  const nah = fest.filter((f) => Math.abs(f.x - mx) < f.b / 2 + rx && Math.abs(f.z - mz) < f.t / 2 + rz);
  const laut = leise && n > 1 ? KRACHMACHER.filter((k) => Math.abs(k.x - mx) <= (k.r || k.b / 2) + rx + 0.01 && Math.abs(k.z - mz) <= (k.r || k.t / 2) + rz + 0.01) : [];
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    if (!zellen[spalte(x) * TIEF + zeile(z)]!.some((m) => Math.abs(knoten[m]!.y - b.y) < 0.1) || !passt(x, b.y, z, nah) || (laut.length > 0 && krachBei({ x, y: b.y, z }, MENSCH.radius, laut))) return false;
  }
  return true;
}

// ---------------------------------------------------------------- Das Alien repariert

/** Was die Bots von Abschnitt 8a lesen: die Stufe, und nur beim Alien selbst das Minispiel. */
export interface Pflichtblick {
  spiel: SpielArt;
  stufe: 'geht' | 'weg' | 'kommt';
  eigen?: { seit: number; nr: number; sperre: number; fertig: boolean; aufgabe: Spielblick | null };
}
export type Spielblick =
  | { art: 'kessel'; becher: { von: number; bis: number; tempo: number } | null; voll: number; anzahl: number; haeltSeit: number | null }
  | { art: 'fliege'; x: number; y: number; runde: number; anzahl: number; umkreis: number }
  | { art: 'suppe'; runden: number; anzahl: number; hast: number }
  | { art: 'kabel'; kabel: { farbe: string; form: string }[]; stecker: { farbe: string; form: string }[]; verbunden: (number | null)[] }
  | { art: 'socken'; socken: { farbe: string; muster: string; weg: boolean }[] }
  | OffeneAufgabe;
/**
 * Bewusst mit eigenem, engem Typ: Der Bot hängt nur an den Feldern, die er liest. Steht das Feld (noch) nicht in der Sicht,
 * ist das Alien eben immer da.
 */
export const pflichtVon = (alien: object): Pflichtblick | null => (alien as { pflicht?: Pflichtblick | null }).pflicht ?? null;
/** Wo gerade eine Hand ist und wie weit ihr Licht reicht. Wer weg ist, fehlt. */
export const handlichter = (s: Pick<Sicht, 'alien' | 'weitere'>): (Punkt & { licht: number })[] =>
  aliensIn(s).filter((a) => !pflichtVon(a)).map(({ hand, pannen }) => ({ x: hand.x, z: hand.z, licht: lichtWeite(pannen) }));

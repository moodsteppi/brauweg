/**
 * Die Hand: folgen, zupacken, danebengreifen, Dinge bewegen, loslassen.
 *
 * Ablauf eines Griffs: Tippen → gemeint ist, wer dort zu sehen ist, sonst das Ding darunter, sonst die leere Stelle → die Hand schießt hin,
 * einem Menschen hinterher → ANLAUF dorthin, wo er gleich ist, für alle sichtbar → sie packt zu: Ein Mensch, der JETZT dort ist, hängt in der Hand; ein Tisch auch,
 * ein Busch fliegt weg; sonst war es ein Fehlgriff.
 * Gehalten wird nichts. Mit voller Hand heißt Tippen: dorthin und loslassen. Über einem Glas lässt sie einen Menschen von allein los. Mit einem
 * Ding in der Hand fängt sie niemanden; nach dem Abstellen hat sie kurz Pause (dinge.ts).
 * Wer an einer Hecke hängt, hält sich fest: Das dauert länger, und lässt er rechtzeitig los, greift sie in die Ranken und hängt darin (rankenPause).
 * Zeigt der Finger in ein anderes Zimmer oder in den Garten, geht sie geradeaus über die Mauern hinweg; sehen und packen kann sie weiterhin nur,
 * wovon keine Mauer sie trennt. Ein Ding trägt sie nicht hinaus: Im Garten soll sich niemand verstecken können.
 *
 * Aktionen: { art: 'greifen', x, z }. { art: 'hand' } hat runde.ts schon in alien.handZiel übersetzt.
 * Schreibt: alien.hand, griff, ablage, anlauf, traegt, griffPause, fehlgriffBis; haelt und die Dinge über dinge.ts.
 * Meldet: griffAnlauf, fehlgriff, gegriffen. Hört auf: entwischt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts. Dass sie ihn loslassen will, sagt laesstLos().
 * Entwischt ihr jemand, egal wie, hat sie Pause: Sonst packte sie ihn im Fallen gleich wieder.
 * Zahlen: ALIEN, DINGWERTE, PANNE.
 */
import { DINGE, DINGMASS, GLASMASS, INNEN, WAND, amHohenVorbei, dingUnter, freieSicht, istFrei, klemme, kreisGegen, obersteFlaeche } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { HINDERNISSE } from './grund.js';
import { dingweise, hebe, stelleAb, wehe } from './dinge.js';
import { istWeg, siehtMensch } from './sicht.js';
import type { Aktion, Alien, Flaeche, Griff, Kontext, Mensch, Punkt, RegelteilFabrik, Stoerung, Teilsicht, Welt } from './typen.js';
import { loesen, menschVon } from './welt.js';
import { ALIEN, DINGWERTE, MENSCH, PANNE, STOERT } from './werte.js';

const EPS = 1e-6;
/** Zählt eine Pause herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert sie einen Takt zu lang. */
export const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);
/** Ist seit `seit` so viel Zeit vergangen? */
export const istUm = (welt: Welt, seit: number, dauer: number): boolean => welt.zeit >= seit + dauer - EPS;
/** Stört gerade eine Panne auf diese Art? */
export const stoert = ({ alien }: Pick<Welt, 'alien'>, wie: Stoerung): boolean => alien.pannen.some((p) => STOERT[p.spiel] === wie);
/** So lange dauert diese Pause der Hand, wenn gerade etwas an ihr klebt oder kitzelt. */
export const pause = (welt: Welt, sekunden: number): number => sekunden * (stoert(welt, 'zaeh') ? PANNE.zaeh : 1);

/** Kann die Hand gerade etwas Neues anfangen? Die Pausen prüft jeder selbst. */
export function handFrei({ alien: a }: Pick<Welt, 'alien'>): boolean {
  return !a.traegt && !a.anlauf && !a.haelt && !a.schlag;
}

const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Lässt die Hand jetzt los, was sie hält? Über einem Glas von allein, sonst dort, wohin getippt wurde. */
export function laesstLos({ alien: a, glaeser, zeit }: Welt): boolean {
  if (a.traegt && glaeser.some((g) => abstand(g, a.hand) <= GLASMASS.radius)) return true;
  return a.ablage !== null && (abstand(a.ablage, a.hand) <= ALIEN.ablegen || zeit - a.ablage.seit >= ALIEN.ablageFrist);
}

// ---------------------------------------------------------------- Bewegung

/**
 * Ein Takt der Hand: Sie beschleunigt und bremst mit ALIEN.handKraft, wird nie schneller als `tempo` und kommt genau
 * auf dem Ziel zur Ruhe, statt darüber hinauszuschwingen.
 */
export function handSchritt(ort: Punkt, v: Punkt, ziel: Punkt, dt: number, tempo: number = ALIEN.handTempo, kraft: number = ALIEN.handKraft): { ort: Punkt; v: Punkt } {
  const dx = ziel.x - ort.x, dz = ziel.z - ort.z, d = Math.hypot(dx, dz);
  if (d < 2e-3 && Math.hypot(v.x, v.z) <= kraft * dt) return { ort: { x: ziel.x, z: ziel.z }, v: { x: 0, z: 0 } };
  // Größtes Tempo, bei dem dieser Takt samt Bremsweg noch bis zum Ziel reicht: v·dt + v²/2a = d.
  const soll = Math.min(tempo, kraft * (Math.sqrt(dt * dt + (2 * d) / kraft) - dt)), f = d > 0 ? soll / d : 0;
  const ax = dx * f - v.x, az = dz * f - v.z, a = Math.hypot(ax, az), g = a > kraft * dt ? (kraft * dt) / a : 1;
  const neu = { x: v.x + ax * g, z: v.z + az * g };
  return { ort: { x: ort.x + neu.x * dt, z: ort.z + neu.z * dt }, v: neu };
}

/** Feiner als die Wand, sonst übersähe die Hand sie. */
const SCHRITTWEITE = WAND.dicke / 2;
/** In so vielen Schritten wird vorausgerechnet. */
const VORAUS = 4;
const flaechenHoehe = (p: Punkt, fest: readonly Flaeche[]): number => obersteFlaeche(p.x, p.z, fest)?.y ?? 0;

const imHaus = ({ x, z }: Punkt): Punkt => ({ x: klemme(x, INNEN.x0, INNEN.x1), z: klemme(z, INNEN.z0, INNEN.z1) });

// ---------------------------------------------------------------- Was die Hand bekommt

/** Wer sich versteckt, den darf auch das Zielen nicht verraten; deshalb fragen Zielen und Zupacken dasselbe. */
const greifbar = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'haus' && f.imGlas === null && !wirdGefuehrt(f) && !f.verdeckt && welt.zeit >= f.unangreifbarBis;

/** Der nächste greifbare Mensch, dessen Mitte höchstens `weite` von `p` weg ist. */
function naechster(welt: Welt, p: Punkt, weite: number, passt: (f: Mensch) => boolean = () => true): Mensch | null {
  let bester: Mensch | null = null;
  for (const f of welt.menschen) {
    const d = abstand(f, p);
    if (d > weite || !greifbar(welt, f) || !freieSicht(p, f) || !passt(f)) continue;
    bester = f;
    weite = d;
  }
  return bester;
}

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt = { x: 0, z: 0 };
  let vHoch = 0;
  let gehoert = 0;

  /** Die Stelle, zu der sie gerade will. */
  function zielVon(welt: Welt): Punkt {
    const a = welt.alien, ziel = a.schlag ?? a.anlauf ?? a.griff ?? a.ablage ?? a.handZiel;
    return a.haelt ? imHaus(ziel) : ziel;
  }

  function bewegen({ welt, fest }: Kontext, dt: number): void {
    const a = welt.alien, eilt = a.griff !== null || a.anlauf !== null, ziel = amHohenVorbei(zielVon(welt));
    const tempo = ALIEN.handTempo * (eilt ? ALIEN.sprint : 1) * (stoert(welt, 'langsam') ? PANNE.langsam : 1);
    const s = handSchritt(a.hand, v, ziel, dt, tempo, ALIEN.handKraft * (eilt ? 2 * ALIEN.sprint : 1));
    // Sie steigt vor der Kante, nicht erst darüber.
    const weg = abstand(ziel, s.ort), weit = Math.min(weg, tempo * ALIEN.voraus);
    let hoehe = flaechenHoehe(s.ort, fest);
    for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
      const t = Math.min(d, weit) / (weg || 1);
      hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }, fest));
    }
    // Was sie hält, hängt unter ihr und soll über die anderen Möbel hinweg.
    const last = a.haelt ? DINGMASS[DINGE[a.haelt.nr]!.art].h : 0;
    const h = handSchritt({ x: a.hand.y, z: 0 }, { x: vHoch, z: 0 }, { x: hoehe + ALIEN.schweben + last, z: 0 }, dt);
    vHoch = h.v.x;
    // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
    const frei = h.ort.x >= flaechenHoehe(s.ort, fest) + ALIEN.luft;
    v = frei ? s.v : { x: 0, z: 0 };
    a.hand = { x: frei ? s.ort.x : a.hand.x, y: h.ort.x, z: frei ? s.ort.z : a.hand.z };
  }

  function beginneAnlauf(k: Kontext, g: Griff): void {
    const { welt } = k, a = welt.alien, f = zuFassen(welt, g), ding = f ? null : dingUnter(g.x, g.z, welt.dinge, DINGWERTE.umkreis);
    // Ist der Gemeinte eben unter einen Tisch geschlüpft, nimmt sie den Tisch.
    const { x, z } = f ? landung(k, f, ALIEN.anlauf) : ding ?? g;
    // Der Schatten liegt auf der Fläche, auf der das Ziel steht.
    const y = f ? Math.max(0, f.y) : Math.max(0, flaechenHoehe({ x, z }, k.fest));
    // Am besetzten Glas lauern soll sich nicht lohnen.
    const lauert = !ding && welt.glaeser.some((e) => e.insassen.length > 0 && abstand(e, { x, z }) < ALIEN.lauerNaehe);
    a.griff = null;
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: ding ? DINGWERTE.anlauf : lauert ? ALIEN.anlaufLauern : f?.klettert ? ALIEN.anlaufKlettern : ALIEN.anlauf, ding: ding?.nr ?? null, mensch: f?.id ?? null };
    k.melde({ art: 'griffAnlauf', dauer: a.anlauf.dauer, x, y, z });
  }

  /** Wen dieser Griff meint, solange er noch zu sehen ist. */
  function zuFassen(welt: Welt, { mensch }: Pick<Griff, 'mensch'>): Mensch | null {
    const f = mensch === null ? undefined : menschVon(welt, mensch);
    return f && greifbar(welt, f) && siehtMensch(welt, f) ? f : null;
  }

  /** Wo er in `rest` Sekunden ist, wenn er so weiterläuft; vor der nächsten Wand ist Schluss. Wer umgeworfen ist, läuft nirgendhin. */
  function landung({ fest }: Kontext, f: Mensch, rest: number): Punkt {
    const weit = f.liegt > 0 ? 0 : f.tempo * rest;
    let ort: Punkt = f;
    for (let i = 1; i <= VORAUS && weit > 0; i++) {
      const p = { x: f.x + (Math.sin(f.winkel) * weit * i) / VORAUS, z: f.z + (Math.cos(f.winkel) * weit * i) / VORAUS };
      if (!istFrei(p.x, f.y + MENSCH.stufe, p.z, fest)) break;
      ort = p;
    }
    return { x: ort.x, z: ort.z };
  }

  /** Schlägt der Gemeinte einen Haken, rückt die Stelle ihm nach, aber nur ein Stück. */
  function folge(k: Kontext, p: NonNullable<Alien['anlauf']>, dt: number): void {
    const { welt } = k, f = zuFassen(welt, p);
    if (!f) return;
    const hin = landung(k, f, Math.max(0, p.seit + p.dauer - welt.zeit)), d = abstand(hin, p), t = d > 0 ? Math.min(1, (ALIEN.nachlauf * dt) / d) : 0;
    p.x += (hin.x - p.x) * t;
    p.z += (hin.z - p.z) * t;
    // In der Höhe rückt sie nicht nach: Wer sich fallen lässt, entgeht ihr.
  }

  function zupacken(k: Kontext, p: NonNullable<Alien['anlauf']>): void {
    const { welt } = k, a = welt.alien;
    a.anlauf = null;
    if (p.ding !== null) {
      // Es kann inzwischen weggeflogen oder zertrümmert sein.
      if (welt.dinge[p.ding]!.lage === 'steht') (dingweise(p.ding) === 'heben' ? hebe : wehe)(k, p.ding);
      return;
    }
    const mensch = naechster(welt, p, ALIEN.griffWeite + EPS, (f) => Math.abs(Math.max(0, f.y) - p.y) <= ALIEN.griffHoehe);
    if (mensch) {
      loesen(mensch);
      mensch.liegt = 0;
      mensch.zustand = 'zappelt';
      a.traegt = { id: mensch.id, seit: welt.zeit };
      k.melde({ art: 'gegriffen', mensch: mensch.id, x: mensch.x, y: mensch.y, z: mensch.z });
      return;
    }
    const ranken = p.mensch !== null && HINDERNISSE.some((h) => h.griffig && kreisGegen(p.x, p.z, MENSCH.radius + ALIEN.griffWeite, h) !== null), dauer = ranken ? ALIEN.rankenPause : ALIEN.fehlgriffPause;
    a.griffPause = pause(welt, dauer);
    a.fehlgriffBis = welt.zeit + dauer;
    k.melde({ art: 'fehlgriff', ranken, x: p.x, y: p.y, z: p.z });
  }

  return {
    name: 'alien-hand',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      if (a.anlauf) folge(k, a.anlauf, dt);
      // Dem Gemeinten hinterher, solange er zu sehen ist; danach dorthin, wo er zuletzt war.
      if (a.griff) { const f = zuFassen(welt, a.griff); if (f) { a.griff.x = f.x; a.griff.z = f.z; } }
      bewegen(k, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      // fangen.ts und pflicht.ts lassen los, wenn die Hand für diesen Takt schon dran war; die Pause zählt ab dem Entwischen.
      // Nicht, solange es weg ist: Die Pause wäre bis zur Rückkehr um und verriete bis dahin nur, dass jemand frei ist.
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'entwischt' && !istWeg(welt)) a.griffPause = Math.max(a.griffPause, zaehle(e.um + pause(welt, ALIEN.entwischtPause) - welt.zeit, 0));
      gehoert = k.letztesEreignis;
      if (a.haelt && (a.griff || laesstLos(welt))) stelleAb(k);
      if (!a.traegt && !a.haelt) a.ablage = null;
      if (a.anlauf) {
        if (istUm(welt, a.anlauf.seit, a.anlauf.dauer)) zupacken(k, a.anlauf);
        return;
      }
      if (!a.griff) return;
      if (istUm(welt, a.griff.seit, ALIEN.griffFrist)) { a.griff = null; return; }
      if (a.griffPause > 0 || !handFrei(welt) || abstand(a.griff, a.hand) > ALIEN.angekommen) return;
      beginneAnlauf(k, a.griff);
    },
    handeln({ welt }: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'greifen') return false;
      // Auf einen Schrank oder neben das Haus getippt: Gemeint ist die nächste Stelle, an die sie kommt. Sonst wartete sie davor.
      const a = welt.alien, { x, z } = amHohenVorbei(aktion), seit = welt.zeit;
      // Ausgeholt ist ausgeholt: Bis die Faust unten ist, zählt kein neuer Griff. Im Anlauf auch nicht, sonst flackerte bei hektischem Tippen ein Schatten nach dem anderen.
      if (a.schlag || a.anlauf) return false;
      const mensch = a.traegt ? null : naechster(welt, { x, z }, ALIEN.umkreis + MENSCH.radius, (f) => siehtMensch(welt, f))?.id ?? null;
      // Mit einem Tisch in der Hand auf den getippt, der darunter saß: Dann stellt sie ihn an Ort und Stelle ab und greift nach ihm, sobald sie darf.
      if (a.traegt || (a.haelt && mensch === null)) a.ablage = { ...(a.haelt ? imHaus({ x, z }) : { x, z }), seit };
      else a.griff = { x, z, seit, mensch };
      a.handZiel = { x, z };
      return true;
    },
    // Alles, was man von der Hand sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

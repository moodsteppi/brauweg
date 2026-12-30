/**
 * Die Hand: folgen, zupacken, danebengreifen, Dinge bewegen, loslassen.
 *
 * Um die Hand liegt der Fangkreis (ALIEN.griffWeite): Wer darin zu sehen ist, wenn sie zupackt, hängt in der Hand, der Nächste an der Mitte zuerst. Mehr
 * steckt nicht dahinter, damit der gezeichnete Kreis nie lügt.
 * Ablauf eines Griffs: Tippen → gemeint ist, wer dort zu sehen ist, sonst das Ding darunter, sonst die leere Stelle → ist er schon im Kreis, bleibt die
 * Hand, wo sie ist; sonst schießt sie hin, einem Menschen hinterher → ANLAUF: Der Kreis liegt jetzt fest auf dem Boden, für alle sichtbar, und die Hand kommt herunter → sie packt zu: Ein Mensch,
 * der JETZT noch darin und nicht versteckt ist, hängt in der Hand; ein Topf auch, ein Busch fliegt weg; sonst war es ein Fehlgriff.
 * Der Kreis liegt dort, wo die Hand ist, nicht dort, wo der Mensch ist: Wer ihr davonläuft, hat einen kleinen Vorsprung.
 * Gehalten wird nichts. Mit voller Hand heißt Tippen: dorthin und loslassen. Über dem Schuhkarton lässt sie einen Menschen von allein los; darin greift sie niemanden. Mit einem
 * Ding in der Hand fängt sie niemanden; nach dem Abstellen hat sie kurz Pause (dinge.ts).
 * Wer an einer Hecke hängt, hält sich fest: Das dauert länger, und lässt er rechtzeitig los, greift sie in die Ranken und hängt darin (rankenPause).
 * Zeigt der Finger in ein anderes Zimmer oder in den Garten, geht sie geradeaus durch die Wand wie ein Geist und ist so lange langsamer (geistern); sehen und
 * packen kann sie weiterhin nur, wovon keine Mauer sie trennt. In den Kleiderschrank langt sie von oben hinein und wühlt sich dort genauso langsam vor. Ein Ding trägt sie nicht hinaus: Im Garten soll sich niemand verstecken können.
 *
 * Aktionen: { art: 'greifen', x, z }. { art: 'hand' } hat runde.ts schon in alien.handZiel übersetzt.
 * Schreibt: alien.hand, griff, ablage, anlauf, traegt, griffPause, fehlgriffBis; haelt und die Dinge über dinge.ts.
 * Meldet: griffAnlauf, fehlgriff, gegriffen. Hört auf: entwischt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts. Dass sie ihn loslassen will, sagt laesstLos().
 * Entwischt ihr jemand, egal wie, hat sie Pause: Sonst packte sie ihn im Fallen gleich wieder.
 * Zahlen: ALIEN, DINGWERTE, PANNE.
 */
import { DINGE, DINGMASS, INNEN, PAPPE, amHohenVorbei, bisKarton, bremst, dingUnter, freieSicht, imKarton, istFrei, klemme, kreisGegen, obersteFlaeche } from './arena.js';
import { unerreichbar } from './bewegung.js';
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

/** Lässt die Hand jetzt los, was sie hält? Einen Menschen über dem Schuhkarton von allein, sonst dort, wohin getippt wurde. */
export function laesstLos({ alien: a, zeit }: Welt): boolean {
  if (a.traegt && bisKarton(a.hand) === 0) return true;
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

/** Feiner als die Pappe vom Schuhkarton, sonst übersähe die Hand sie. */
const SCHRITTWEITE = PAPPE.dicke / 2;
const flaechenHoehe = (p: Punkt, fest: readonly Flaeche[], hand: number): number => obersteFlaeche(p.x, p.z, fest, hand)?.y ?? 0;

const imHaus = ({ x, z }: Punkt): Punkt => ({ x: klemme(x, INNEN.x0, INNEN.x1), z: klemme(z, INNEN.z0, INNEN.z1) });

// ---------------------------------------------------------------- Was die Hand bekommt

/** Wer sich versteckt, den darf auch das Zielen nicht verraten; deshalb fragen Zielen und Zupacken dasselbe. */
const greifbar = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'haus' && !imKarton(f) && !unerreichbar(f) && !f.verdeckt && welt.zeit >= f.unangreifbarBis;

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
  /** Der Gemeinte stand beim Tippen schon im Kreis. */
  let bleibt = false;

  /** Die Stelle, zu der sie gerade will. */
  function zielVon(welt: Welt): Punkt {
    const a = welt.alien, ziel = a.schlag ?? a.anlauf ?? a.griff ?? a.ablage ?? a.handZiel;
    return a.haelt ? imHaus(ziel) : ziel;
  }

  /** So hoch ist der, den sie meint, sonst der Nächste, den sie um sich sieht: Steht er auf dem Tisch, geht sie darüber. Ohne beides sucht sie darunter. Was sie trägt, trägt sie über den Tisch, wenn es von dort kommt. */
  function suchhoehe(welt: Welt): number {
    const a = welt.alien, meint = a.anlauf ?? a.griff;
    if (a.traegt) return a.hand.y - ALIEN.luft;
    const f = (meint && zuFassen(welt, meint)) ?? (a.haelt ? null : naechster(welt, a.hand, ALIEN.umschau, (m) => siehtMensch(welt, m)));
    return Math.max(0, f?.y ?? 0);
  }

  function bewegen({ welt, fest }: Kontext, dt: number): void {
    const a = welt.alien, sucht = suchhoehe(welt), eilt = a.griff !== null || a.anlauf !== null, ziel = amHohenVorbei(zielVon(welt));
    const gebremst = bremst(a.hand), tempo = ALIEN.handTempo * (eilt ? ALIEN.sprint : 1) * (stoert(welt, 'langsam') ? PANNE.langsam : 1) * (gebremst ? ALIEN.geistern : 1);
    // In der Wand bremst sie sofort: Mit ihrer gewöhnlichen Kraft wäre sie halb hindurch, bevor man etwas davon merkt.
    const s = handSchritt(a.hand, v, ziel, dt, tempo, ALIEN.handKraft * (eilt || gebremst ? 2 * ALIEN.sprint : 1));
    // Sie steigt vor der Kante, nicht erst darüber.
    const weg = abstand(ziel, s.ort), weit = Math.min(weg, tempo * ALIEN.voraus);
    let hoehe = flaechenHoehe(s.ort, fest, sucht);
    for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
      const t = Math.min(d, weit) / (weg || 1);
      hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }, fest, sucht));
    }
    // Wer an einem Tischbein hängt, ist höher als der Boden darunter.
    if (weg < ALIEN.umschau && (a.griff ?? a.anlauf)?.mensch != null) hoehe = Math.max(hoehe, sucht);
    // Was sie hält, hängt unter ihr und soll über die anderen Möbel hinweg.
    const last = a.haelt ? DINGMASS[DINGE[a.haelt.nr]!.art].h : 0;
    const h = handSchritt({ x: a.hand.y, z: 0 }, { x: vHoch, z: 0 }, { x: hoehe + ALIEN.schweben + last, z: 0 }, dt);
    vHoch = h.v.x;
    // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
    const frei = h.ort.x >= flaechenHoehe(s.ort, fest, sucht) + ALIEN.luft;
    v = frei ? s.v : { x: 0, z: 0 };
    a.hand = { x: frei ? s.ort.x : a.hand.x, y: h.ort.x, z: frei ? s.ort.z : a.hand.z };
  }

  function beginneAnlauf(k: Kontext, g: Griff): void {
    const { welt } = k, a = welt.alien, f = zuFassen(welt, g), ding = f ? null : dingUnter(g.x, g.z, welt.dinge, DINGWERTE.umkreis);
    // Ist der Gemeinte eben unter einen Topf geschlüpft, nimmt sie den Topf.
    const { x, z } = f ? a.hand : ding ?? g;
    // Der Kreis liegt auf der Fläche, auf der das Ziel steht.
    const y = f ? Math.max(0, f.y) : Math.max(0, flaechenHoehe({ x, z }, k.fest, suchhoehe(welt)));
    a.griff = null;
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: ding ? DINGWERTE.anlauf : f?.klettert ? ALIEN.anlaufKlettern : ALIEN.anlauf, ding: ding?.nr ?? null, mensch: f?.id ?? null };
    k.melde({ art: 'griffAnlauf', dauer: a.anlauf.dauer, x, y, z });
  }

  /** Wen dieser Griff meint, solange er noch zu sehen ist. */
  function zuFassen(welt: Welt, { mensch }: Pick<Griff, 'mensch'>): Mensch | null {
    const f = mensch === null ? undefined : menschVon(welt, mensch);
    return f && greifbar(welt, f) && siehtMensch(welt, f) ? f : null;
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
      // Dem Gemeinten hinterher, solange er zu sehen ist; danach dorthin, wo er zuletzt war.
      if (a.griff && !bleibt) { const f = zuFassen(welt, a.griff); if (f) { a.griff.x = f.x; a.griff.z = f.z; } }
      bewegen(k, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      // fangen.ts und pflicht.ts lassen los, wenn die Hand für diesen Takt schon dran war; die Pause zählt ab dem Entwischen.
      // Nicht, solange es weg ist: Die Pause wäre bis zur Rückkehr um und verriete bis dahin nur, dass jemand frei ist.
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'entwischt' && !istWeg(welt)) a.griffPause = Math.max(a.griffPause, zaehle(e.um + pause(welt, ALIEN.entwischtPause) - welt.zeit, 0));
      gehoert = k.letztesEreignis;
      // Muss sie erst noch warten, ist er bis dahin längst woanders.
      if (a.griffPause > 0) bleibt = false;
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
      const f = a.traegt ? null : naechster(welt, { x, z }, ALIEN.griffWeite, (m) => siehtMensch(welt, m)), mensch = f?.id ?? null;
      // Mit einem Tisch in der Hand auf den getippt, der darunter saß: Dann stellt sie ihn an Ort und Stelle ab und greift nach ihm, sobald sie darf.
      if (a.traegt || (a.haelt && mensch === null)) a.ablage = { ...(a.haelt ? imHaus({ x, z }) : { x, z }), seit };
      else {
        // Was das Alien beim Tippen im Kreis sieht, gilt: Er bleibt liegen, wo er ist. Liefe sie ihm noch nach, käme vom Rand niemand mehr davon.
        bleibt = f !== null && a.griffPause === 0 && abstand(f, a.hand) <= ALIEN.griffWeite;
        a.griff = { ...(bleibt ? { x: a.hand.x, z: a.hand.z } : { x, z }), seit, mensch };
      }
      a.handZiel = { x, z };
      return true;
    },
    // Alles, was man von der Hand sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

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
 * Greift sie nach dem Pult mit dem Knopf für das Garagendach, drückt sie ihn nur (dach.ts).
 * Der Flitzer ist zu heben wie ein Ding, auch mit jemandem darin: Der hängt dann mit in der Hand (flitzer.ts). Steht er leer neben einem Menschen im Kreis, gilt der Griff dem Menschen.
 * Reitet jemand auf der Kreatur, hat sie ihn nur, wenn sie genau ihn trifft (RITT.genau); sonst bekommt sie das Tier, und er fliegt herunter (reiten.ts). Beide erreicht sie auch hoch an der Wand.
 * Eine Waffe (waffen.ts) hebt sie genauso auf, und mit ihr in der Hand heißt Tippen: dort ablegen. Liegt sie neben einem Menschen im Kreis, gilt der Griff dem Menschen.
 * Zeigt der Finger in ein anderes Zimmer oder in den Garten, geht sie geradeaus durch die Wand wie ein Geist und ist so lange langsamer (geistern); sehen und
 * packen kann sie weiterhin nur, wovon keine Mauer sie trennt. In den Kleiderschrank langt sie von oben hinein und wühlt sich dort genauso langsam vor. Ein Ding trägt sie nicht hinaus: Im Garten soll sich niemand verstecken können.
 *
 * Aktionen: { art: 'greifen', x, z }. { art: 'hand' } hat runde.ts schon in alien.handZiel übersetzt.
 * Schreibt: alien.hand, griff, ablage, anlauf, traegt, griffPause, fehlgriffBis; haelt und die Dinge über dinge.ts, den Flitzer über flitzer.ts, die Waffen über waffen.ts.
 * Meldet: griffAnlauf, fehlgriff, gegriffen. Hört auf: entwischt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts. Dass sie ihn loslassen will, sagt laesstLos().
 * Entwischt ihr jemand, egal wie, hat sie Pause: Sonst packte sie ihn im Fallen gleich wieder.
 * Zahlen: ALIEN, DINGWERTE, PANNE.
 */
import { DACHPULT, DINGE, DINGMASS, amHohenVorbei, bisKarton, dingUnter, freieSicht, imKarton, istFrei, kreisGegen } from './arena.js';
import { unerreichbar } from './bewegung.js';
import { drueckeDach } from './dach.js';
import { ausserReichweite } from './fliegerlage.js';
import { hinterGlas } from './biosphaere.js';
import { HINDERNISSE, drinnen } from './grund.js';
import { unerreicht } from './gruen.js';
import { WILDTEILE } from './wildflaechen.js';
import { dingweise, hebe, stelleAb, wehe } from './dinge.js';
import { flitzerBei, lassFlitzer, nimmFlitzer } from './flitzer.js';
import { DECKEL } from './aquarium.js';
import { amDeckelweg } from './beckenkoerper.js';
import { ueberWasser } from './beckenleben.js';
import { flaechenHoehe, handTakt, imHaus } from './handlauf.js';
import { PFLANZE } from './fensterplatz.js';
import { schuettle } from './pflanze.js';
import { kreaturGreifbar } from './kreatur.js';
import { wirfAb } from './reiten.js';
import { istWeg, siehtMensch, siehtStelle } from './sicht.js';
import type { Aktion, Alien, Griff, Kontext, Kreatur, Mensch, Punkt, RegelteilFabrik, Stoerung, Teilsicht, Welt } from './typen.js';
import { loesen, menschVon } from './welt.js';
import { lassWaffe, nimmWaffe, waffeBei } from './waffen.js';
import { ALIEN, DACH, DINGWERTE, FLITZER, MENSCH, PANNE, RITT, STOERT, WAFFE } from './werte.js';

const EPS = 1e-6;
/** Zählt eine Pause herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert sie einen Takt zu lang. */
export const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);
/** Ist seit `seit` so viel Zeit vergangen? */
export const istUm = (welt: Welt, seit: number, dauer: number): boolean => welt.zeit >= seit + dauer - EPS;
/** Stört gerade eine Panne auf diese Art? */
export const stoert = ({ pannen }: Pick<Welt, 'pannen'>, wie: Stoerung): boolean => pannen.some((p) => STOERT[p.spiel] === wie);
/** So lange dauert diese Pause der Hand, wenn gerade etwas an ihr klebt oder kitzelt. */
export const pause = (welt: Welt, sekunden: number): number => sekunden * (stoert(welt, 'zaeh') ? PANNE.zaeh : 1);

/** Kann die Hand gerade etwas Neues anfangen? Die Pausen prüft jeder selbst. */
export function handFrei({ alien: a }: Pick<Welt, 'alien'>): boolean {
  return !a.traegt && !a.anlauf && !a.haelt && !a.flitzer && !a.waffe && !a.schlag && !a.kreatur;
}

/** Darin verheddert sie sich: Hecken, Efeu und Holzstoß im Garten und das Spalier im Wildgarten. */
const RANKEN = [...HINDERNISSE, ...WILDTEILE].filter((h) => h.griffig);
const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Lässt die Hand jetzt los, was sie hält? Einen Menschen über dem Schuhkarton von allein, sonst dort, wohin getippt wurde. */
export function laesstLos({ alien: a, zeit }: Welt): boolean {
  if (a.traegt && bisKarton(a.hand) === 0) return true;
  return a.ablage !== null && (abstand(a.ablage, a.hand) <= ALIEN.ablegen || zeit - a.ablage.seit >= ALIEN.ablageFrist);
}

// ---------------------------------------------------------------- Was die Hand bekommt

/** Wer sich versteckt, den darf auch das Zielen nicht verraten; deshalb fragen Zielen und Zupacken dasselbe. In den Gang unter der dicken Hecke und in den hohlen Baum passt keine Hand. */
const greifbar = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'haus' && !imKarton(f) && !hinterGlas(f) && !unerreichbar(f) && !f.verdeckt && !unerreicht(f) && !ausserReichweite(f) && welt.zeit >= f.unangreifbarBis;

/** Der nächste greifbare Mensch, dessen Mitte höchstens `weite` von `p` weg ist. */
function naechster(welt: Welt, p: Punkt, weite: number, passt: (f: Mensch) => boolean = () => true): Mensch | null {
  let bester: Mensch | null = null;
  for (const f of welt.menschen) {
    const d = abstand(f, p);
    // Durch die Scheibe vom Aquarium greift sie nicht: Entweder sind beide im Wasser oder keiner. Wer oben auf dem Deckel steht, ist von überall zu packen.
    if (d > weite || !greifbar(welt, f) || (!!f.taucht !== ueberWasser(p) && !amDeckelweg(f)) || !freieSicht(p, f) || !passt(f)) continue;
    bester = f;
    weite = d;
  }
  return bester;
}

/** Seine Kreatur, wenn sie draußen ist, es sie hier sieht und sie höchstens `weite` von `p` weg ist. */
const kreaturBei = (welt: Welt, p: Punkt, weite: number): Kreatur | null => (kreaturGreifbar(welt) && abstand(welt.kreatur, p) <= weite && siehtStelle(welt, welt.kreatur) && freieSicht(p, welt.kreatur) ? welt.kreatur : null);

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt = { x: 0, z: 0 };
  let vHoch = 0;
  let gehoert = 0;
  /** Der Gemeinte stand beim Tippen schon im Kreis. */
  let bleibt = false;

  /** Die Stelle, zu der sie gerade will. */
  const zielVon = ({ alien: a }: Welt): Punkt => a.schlag ?? a.anlauf ?? a.griff ?? a.ablage ?? a.handZiel;

  /** So hoch ist der, den sie meint, sonst der Nächste, den sie um sich sieht: Steht er auf dem Tisch, geht sie darüber. Ohne beides sucht sie darunter. Was sie trägt, trägt sie über den Tisch, wenn es von dort kommt. */
  function suchhoehe(welt: Welt): number {
    const a = welt.alien, meint = a.anlauf ?? a.griff;
    // Im Wasser hält sie mit ihm die Höhe: Stiege sie, stieße sein Kopf an den Deckel vom Aquarium.
    if (a.traegt) return a.hand.y - (ueberWasser(a.hand) && a.hand.y < DECKEL.hoehe ? ALIEN.schweben : ALIEN.luft);
    const f = (meint && zuFassen(welt, meint)) ?? (a.haelt || a.flitzer || a.waffe ? null : naechster(welt, a.hand, ALIEN.umschau, (m) => siehtMensch(welt, m)));
    const tier = !f && a.griff?.kreatur && kreaturGreifbar(welt) ? welt.kreatur : null;
    return Math.max(0, f?.y ?? tier?.y ?? 0);
  }

  /** Wie sie sich bewegt, steht in handlauf.ts: Dieselbe Rechnung führt sie auf dem Gerät des Alien voraus. */
  function bewegen({ welt, fest }: Kontext, dt: number): void {
    const a = welt.alien, meint = a.anlauf ?? a.griff;
    const n = handTakt({ ort: a.hand, v, hoch: vHoch }, {
      ziel: zielVon(welt), eilt: meint !== null, langsam: stoert(welt, 'langsam'), last: a.haelt ? DINGMASS[DINGE[a.haelt.nr]!.art].h : a.flitzer ? FLITZER.hoehe : null, bewaffnet: a.waffe !== null,
      sucht: suchhoehe(welt), meint: meint?.mensch != null,
    }, fest, dt);
    a.hand = n.ort; v = n.v; vHoch = n.hoch;
  }

  function beginneAnlauf(k: Kontext, g: Griff): void {
    const { welt } = k, a = welt.alien, f = zuFassen(welt, g) ?? (g.kreatur ? kreaturBei(welt, a.hand, ALIEN.griffWeite) : null), auto = f ? null : flitzerBei(welt, g, FLITZER.radius + DINGWERTE.umkreis), waffe = f || auto ? null : waffeBei(welt, g, WAFFE.umkreis), ding = f || auto || waffe ? null : dingUnter(g.x, g.z, welt.dinge, DINGWERTE.umkreis);
    // Ist der Gemeinte eben unter einen Topf geschlüpft, nimmt sie den Topf.
    const { x, z } = f ? a.hand : auto ?? waffe ?? ding ?? g;
    // Der Kreis liegt auf der Fläche, auf der das Ziel steht.
    const y = f ? Math.max(0, f.y) : auto ? auto.y : Math.max(0, flaechenHoehe({ x, z }, k.fest, suchhoehe(welt)));
    a.griff = null;
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: ding || auto || waffe ? DINGWERTE.anlauf : f && 'klettert' in f && f.klettert ? ALIEN.anlaufKlettern : ALIEN.anlauf, ding: ding?.nr ?? null, mensch: f && 'id' in f ? f.id : null };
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
    const mensch = naechster(welt, p, ALIEN.griffWeite + EPS, (f) => Math.abs(Math.max(0, f.y) - p.y) <= ALIEN.griffHoehe && (!f.ritt || abstand(f, p) <= RITT.genau));
    if (mensch) {
      const faehrt = mensch.fahrt !== null;
      loesen(mensch);
      mensch.liegt = 0;
      mensch.aufrappeln = null;
      mensch.zustand = 'zappelt';
      a.traegt = { id: mensch.id, seit: welt.zeit };
      k.melde({ art: 'gegriffen', mensch: mensch.id, x: mensch.x, y: mensch.y, z: mensch.z });
      // Draußen zieht sie ihn vom Sitz, und das Auto rollt aus: Dort soll es stehen bleiben, damit es der Nächste nehmen kann.
      if (faehrt && drinnen(mensch)) nimmFlitzer(k, mensch);
      return;
    }
    const tier = kreaturBei(welt, p, ALIEN.griffWeite + EPS);
    if (tier && ((tier.reiter === null && tier.y < 1) || Math.abs(tier.y - p.y) <= ALIEN.griffHoehe)) {
      const reiter = tier.reiter === null ? undefined : menschVon(welt, tier.reiter);
      if (reiter) { const l = abstand(reiter, p); wirfAb(k, reiter, l > 0.1 ? { x: (reiter.x - p.x) / l, z: (reiter.z - p.z) / l } : { x: Math.sin(reiter.winkel), z: Math.cos(reiter.winkel) }); }
      tier.reiter = null;
      a.kreatur = { seit: welt.zeit };
      Object.assign(tier, { lage: 'hand', seit: welt.zeit, tempo: 0, flitzt: false });
      k.melde({ art: 'kreaturGefangen', x: tier.x, y: tier.y, z: tier.z });
      return;
    }
    const auto = flitzerBei(welt, p, ALIEN.griffWeite + EPS);
    if (auto && Math.abs(auto.y - p.y) <= ALIEN.griffHoehe) { nimmFlitzer(k, null); return; }
    // Hat inzwischen die andere Hand sie genommen, greift diese ins Leere.
    const waffe = p.mensch === null ? waffeBei(welt, p, WAFFE.umkreis) : null;
    if (waffe) { nimmWaffe(k, waffe); return; }
    // Ins Laub gegriffen: Wer darin steckt, ist danach eine Weile zu sehen (pflanze.ts). Auch, wenn er ihr eben erst hinein entwischt ist.
    if (schuettle(k, p)) { a.griffPause = pause(welt, PFLANZE.griffPause); return; }
    // Auf den Knopf für das Dach getippt. Hat sie dort jemanden gemeint und verfehlt, ist es ein Fehlgriff wie überall.
    if (p.mensch === null && abstand(p, DACHPULT) <= DACH.hand + EPS) {
      a.griffPause = pause(welt, DACH.griffPause);
      drueckeDach(k, null);
      return;
    }
    const ranken = p.mensch !== null && RANKEN.some((h) => kreisGegen(p.x, p.z, MENSCH.radius + ALIEN.griffWeite, h) !== null), dauer = ranken ? ALIEN.rankenPause : ALIEN.fehlgriffPause;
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
      if (a.griff && !bleibt) { const f = zuFassen(welt, a.griff) ?? (a.griff.kreatur && kreaturGreifbar(welt) && siehtStelle(welt, welt.kreatur) ? welt.kreatur : null); if (f) { a.griff.x = f.x; a.griff.z = f.z; } }
      bewegen(k, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      // fangen.ts und pflicht.ts lassen los, wenn die Hand für diesen Takt schon dran war; die Pause zählt ab dem Entwischen.
      // Nicht, solange es weg ist: Die Pause wäre bis zur Rückkehr um und verriete bis dahin nur, dass jemand frei ist.
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'entwischt' && !istWeg(welt)) a.griffPause = Math.max(a.griffPause, zaehle(e.um + pause(welt, ALIEN.entwischtPause) - welt.zeit, 0));
      gehoert = k.letztesEreignis;
      // Muss sie erst noch warten, ist er bis dahin längst woanders.
      if (a.griffPause > 0) bleibt = false;
      if (a.haelt && (a.griff || laesstLos(welt))) stelleAb(k);
      // Mit jemandem darin lässt sie erst den los (fangen.ts), im Takt danach das Auto.
      if (a.flitzer && !a.traegt && (a.griff || laesstLos(welt))) lassFlitzer(k);
      if (a.waffe && (a.griff || laesstLos(welt))) lassWaffe(k);
      if (!a.traegt && !a.haelt && !a.flitzer && !a.waffe) a.ablage = null;
      if (a.anlauf) {
        if (istUm(welt, a.anlauf.seit, a.anlauf.dauer)) zupacken(k, a.anlauf);
        return;
      }
      if (!a.griff) return;
      if (istUm(welt, a.griff.seit, ALIEN.griffFrist)) { a.griff = null; return; }
      if (a.griffPause > 0 || !handFrei(welt) || abstand(a.griff, a.hand) > ALIEN.angekommen) return;
      // Im Wasser und oben am Aquarium muss sie erst auf seine Höhe: Sonst griffe sie vom Grund bis zum Spiegel in einem Augenblick.
      const f = zuFassen(welt, a.griff);
      if (f && (f.taucht || amDeckelweg(f)) && Math.abs(a.hand.y - ALIEN.schweben - f.y) > ALIEN.griffHoehe) return;
      beginneAnlauf(k, a.griff);
    },
    handeln({ welt }: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'greifen') return false;
      // Auf einen Schrank oder neben das Haus getippt: Gemeint ist die nächste Stelle, an die sie kommt. Sonst wartete sie davor.
      const a = welt.alien, { x, z } = amHohenVorbei(aktion), seit = welt.zeit;
      // Ausgeholt ist ausgeholt: Bis die Faust unten ist, zählt kein neuer Griff. Im Anlauf auch nicht, sonst flackerte bei hektischem Tippen ein Schatten nach dem anderen.
      if (a.schlag || a.anlauf) return false;
      const f = a.traegt ? null : naechster(welt, { x, z }, ALIEN.griffWeite, (m) => siehtMensch(welt, m)), mensch = f?.id ?? null, tier = a.traegt || f ? null : kreaturBei(welt, { x, z }, ALIEN.griffWeite);
      // Mit einem Tisch in der Hand auf den getippt, der darunter saß: Dann stellt sie ihn an Ort und Stelle ab und greift nach ihm, sobald sie darf.
      if (a.traegt || ((a.haelt || a.flitzer || a.waffe) && mensch === null && !tier)) a.ablage = { ...(a.haelt || a.flitzer ? imHaus({ x, z }) : { x, z }), seit };
      else {
        // Was das Alien beim Tippen im Kreis sieht, gilt: Er bleibt liegen, wo er ist. Liefe sie ihm noch nach, käme vom Rand niemand mehr davon.
        bleibt = f !== null && a.griffPause === 0 && abstand(f, a.hand) <= ALIEN.griffWeite;
        a.griff = { ...(bleibt ? { x: a.hand.x, z: a.hand.z } : { x, z }), seit, mensch, ...(tier ? { kreatur: true } : {}) };
      }
      a.handZiel = { x, z };
      return true;
    },
    // Alles, was man von der Hand sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

/**
 * Kein Test, sondern das Werkzeug für jagd-ganze-runde.test.ts und jagd-wilde-runde.test.ts: ganze Runden aus lauter echten Teilen, nichts
 * ausgetauscht, nichts versetzt, gehandelt wird nur über handeln(). Zwei Dateien, damit sie nebeneinander laufen: Ein Bot denkt gründlich, eine Runde kostet Sekunden.
 *
 * Zwei Arten. Mit Bots wird gespielt, wie man es soll: horchen, stillhalten, sich verstecken, knacken, Dinge umstellen, fangen, ausbrechen, entkommen. In den wilden drückt jeder
 * Sitz abwechselnd Unsinn und lässt den Bot weiterspielen; das kommt an Stellen, an die kein Bot geht. In beiden gilt nach jedem Takt dasselbe (pruefeTakt).
 * Scheitert etwas, nennt die Meldung Startwert und Takt; damit läuft die Runde genauso noch einmal.
 *
 * Andere Startwerte: FANGJAGD_AB=61 FANGJAGD_RUNDEN=20 (je Besetzung).
 */
import assert from 'node:assert/strict';
import { DURCHGAENGE, KAESTEN, WAFFE_FUER, drinnen, festmacher, flitzerKoerper, imKarton, istFrei } from '../src/jagd/arena.js';
import { menschSchritt, wirdGefuehrt } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { istWeg } from '../src/jagd/sicht.js';
import type { Aktion, DingStand, DurchgangArt, Ereignis, EreignisInhalt, Flaeche, Mensch, Menschenzahl, MenschId, Sicht } from '../src/jagd/typen.js';
import { DT, DURCHGANG, FLITZER, GARTENWERTE, KARTONWERTE, MENSCH, RUNDE, TERRARIUMWERTE, zahlenFuer } from '../src/jagd/werte.js';
import { BOOTHOCH, bootflaechen, pegelBei } from '../src/jagd/wanne.js';
import { zufallAus } from '../src/zufall.js';
import { E, falschGestellt, fehlerhaft, runde } from './jagd-hilfe.js';

export const AB = Number(process.env.FANGJAGD_AB ?? 1);
export const runden = (sonst: number): number => Number(process.env.FANGJAGD_RUNDEN ?? sonst);
/** Ein Teil, das noch 0 bis 1 läuft, darf durch Rundung minimal darüber liegen. */
const EPS = 1e-6;

// ---------------------------------------------------------------- Was nach jedem Takt gilt

/** Nichts davon gehört zu dem, was im Haus geschieht; alles andere wäre ein Leck. Nur dass seine Kreatur unterwegs oder gefangen ist, erfährt es auch beim Reparieren. */
const DARF_WEG: ReadonlySet<EreignisInhalt['art']> = new Set(['panne', 'behoben', 'zumachen', 'ausgangZu', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'fehlstart', 'loch', 'abflug', 'ausbruch', 'entkommen', 'endspurt', 'verlaengerung', 'ende', 'kreaturLos', 'kreaturGefangen']);

function pruefeAbwesend(s: Sicht, wo: string): void {
  assert.deepEqual([s.menschen, s.zusatz], [[], {}], `${wo}: Das Alien ist weg und sieht etwas`);
  // Den Ausgang, vor dem es mit der Waffe steht, hat es vor Augen.
  const vorSich = (d: Sicht['durchgaenge'][number]): boolean => s.alien.waffe !== null && WAFFE_FUER[DURCHGAENGE[d.nr]!.art] === s.alien.waffe.art;
  assert.ok(s.durchgaenge.every((d) => vorSich(d) || (d.fortschritt === 0 && d.auf === 0 && (!DURCHGAENGE[d.nr]!.hinaus || d.zustand !== 'offen'))), `${wo}: Ausgänge`);
  assert.ok(s.kaesten.every((k) => k.fortschritt === 0 && k.auf === 0 && k.zustand !== 'offen') && s.spuren.every((p) => p === null), `${wo}: Kästchen und Spuren`);
  const { traegt, anlauf, haelt, flitzer, schlag, waffe, pflicht } = s.alien;
  // Nur die Waffe behält es in der Hand, und die auch nur, wenn es damit zumacht.
  assert.ok(waffe === null || waffe.art === pflicht?.spiel, `${wo}: Waffe`);
  assert.deepEqual(s.waffen, [], `${wo}: Waffen`);
  assert.deepEqual([traegt, anlauf, haelt, flitzer, schlag, s.flitzer], [null, null, null, null, null, null], `${wo}: Hand`);
  for (const e of s.ereignisse) assert.ok(DARF_WEG.has(e.art), `${wo}: erfährt ${e.art}`);
  // Wer ausbricht, das erfährt es auch dort, aber nicht länger.
  for (const a of s.ausbrecher) assert.ok(s.zeit - a.seit < GARTENWERTE.meldung + EPS, `${wo}: weiß zu lange, wo ${a.mensch} ist`);
}

function pruefeZahlen(r: Runde, wo: string): void {
  const { aliens, menschen, durchgaenge, kaesten, schluessel, dinge, waffen } = r.welt;
  const anteil = (n: number, was: string): void => assert.ok(n >= 0 && n <= 1 + EPS, `${wo}: ${was} ist ${n}`);
  for (const f of menschen) {
    anteil(f.zappeln, 'Zappeln');
    assert.ok(Number.isInteger(f.faenge) && f.faenge >= 0 && f.faenge <= KARTONWERTE.leben, `${wo}: ${f.faenge} Fänge`);
  }
  // Aus dem Schuhkarton führt neben der Leiter nie mehr als ein Weg, und sobald ein Gefangener darin sitzt, immer genau einer. Nur zwischen dem Startloch und dem ersten Fang ist keiner offen.
  const wege = durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.karton && d.zustand !== 'zu').map((d) => DURCHGAENGE[d.nr]!.art), ohneLeiter = wege.filter((art) => art !== 'leiter').length;
  assert.ok(wege.includes('leiter') && ohneLeiter <= 1 && (ohneLeiter === 1 || !menschen.some((f) => f.ort === 'haus' && !f.gang && imKarton(f))), `${wo}: Schuhkarton ${wege.join(' ')}`);
  for (const [art, staende] of [['ausgang', durchgaenge], ['kasten', kaesten]] as const) for (const d of staende) {
    anteil(d.fortschritt, `${art} ${d.nr}`);
    assert.ok(d.auf <= d.riegel, `${wo}: ${art} ${d.nr} hat ${d.auf} von ${d.riegel} Riegeln auf`);
    // Wen die Hand eben gepackt oder die Faust umgeworfen hat, der knackte in diesem Takt noch.
    for (const f of menschen) assert.equal(d.knackt.includes(f.id) && !wirdGefuehrt(f) && f.liegt <= 0, f.tutAn?.art === art && f.tutAn.nr === d.nr, `${wo}: Mensch ${f.id} an ${art} ${d.nr}`);
    if (d.zustand !== 'verriegelt' && d.zustand !== 'zu') assert.equal(d.knackt.length, 0);
  }
  const { terrarium: t, kreatur: c } = r.welt;
  anteil(t.fortschritt, 'Terrarium');
  assert.ok(t.knackt.length <= 1 && t.male <= TERRARIUMWERTE.jeRunde && (t.auf < t.riegel || c.lage !== 'drin'), `${wo}: Terrarium`);
  for (const f of menschen) assert.equal(t.knackt.includes(f.id) && !wirdGefuehrt(f) && f.liegt <= 0, f.tutAn?.art === 'terrarium', `${wo}: Mensch ${f.id} am Terrarium`);
  assert.equal(aliens.filter((a) => a.kreatur).length, c.lage === 'hand' ? 1 : 0, `${wo}: Kreatur ${c.lage}`);
  // Der gegrabene und der Käfig mit der Hakenkanone sind in jeder Runde da und zählen nicht zu denen, die gewürfelt werden.
  assert.equal(durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.hinaus && d.zustand !== 'zu').length, DURCHGANG.offenHaus + 2);
  // Jeder Schlüssel stammt aus genau einem Kästchen, und ohne alle ist kein Riegel an einem Ausgang auf.
  assert.equal(kaesten.filter((k) => k.zustand === 'offen').length, schluessel.da, `${wo}: Schlüssel`);
  assert.equal(kaesten.filter((k) => k.zustand !== 'leer').length, zahlenFuer(menschen.length as Menschenzahl).kaesten);
  if (schluessel.da < schluessel.noetig) assert.ok(durchgaenge.every((d) => d.auf === 0 || DURCHGAENGE[d.nr]!.karton), `${wo}: Ein Ausgang geht ohne Schlüssel auf`);
  assert.ok(aliens.every((a) => a.griffPause >= 0), `${wo}: Pausen`);
  // In einer Hand ist immer nur eins, ein Mensch oder ein Ding, und in zwei Händen nie dasselbe.
  assert.ok(aliens.every((a) => !(a.haelt && a.traegt)), `${wo}: Hand`);
  assert.deepEqual(dinge.filter((d) => d.lage === 'gehoben').map((d) => d.nr), aliens.flatMap((a) => (a.haelt ? [a.haelt.nr] : [])).sort((a, b) => a - b), `${wo}: gehoben`);
  // Je Ausgang höchstens eine Waffe, und nur, solange er offen ist; jede liegt oder ist in genau einer Hand, und dort ist sonst nichts.
  for (const w of waffen) assert.ok(durchgaenge[w.durchgang]!.zustand === 'offen' && WAFFE_FUER[DURCHGAENGE[w.durchgang]!.art] === w.art, `${wo}: ${w.art} ohne offenen Ausgang`);
  assert.equal(new Set(waffen.map((w) => w.durchgang)).size, waffen.length, `${wo}: zwei Waffen für einen Ausgang`);
  assert.deepEqual(waffen.filter((w) => w.lage === 'hand').map((w) => w.art).sort(), aliens.flatMap((a) => (a.waffe ? [a.waffe.art] : [])).sort(), `${wo}: Waffe in der Hand`);
  assert.ok(aliens.every((a) => !a.waffe || (!a.traegt && !a.haelt && !a.flitzer)), `${wo}: Hand mit Waffe`);
  const getragen = aliens.flatMap((a) => (a.traegt ? [a.traegt.id] : []));
  assert.equal(new Set(getragen).size, getragen.length, `${wo}: zwei Hände, ein Mensch`);
  // Ein Ding ist nur einmal kaputt, und daran sitzt höchstens eines.
  const dran = aliens.flatMap((a) => (a.pflicht ? [a.pflicht.spiel] : []));
  assert.equal(new Set(dran).size, dran.length, `${wo}: beide an derselben Reparatur`);
}

/** Genau einer sitzt darin oder keiner, und wo es ist, wissen Auto, Fahrer und Hand gleich. */
function pruefeFlitzer(r: Runde, fest: readonly Flaeche[], wo: string): void {
  const { flitzer: fl, menschen, aliens, dinge } = r.welt, halter = aliens.filter((a) => a.flitzer);
  assert.ok(fl, `${wo}: kein Flitzer`);
  assert.deepEqual(menschen.filter((f) => f.fahrt).map((f) => f.id), fl.fahrer === null ? [] : [fl.fahrer], `${wo}: Fahrer`);
  assert.equal(halter.length, fl.lage === 'hand' ? 1 : 0, `${wo}: Flitzer in der Hand`);
  assert.ok(halter.every((a) => !a.haelt && (a.traegt?.id ?? null) === fl.fahrer), `${wo}: Hand mit Flitzer`);
  if (fl.lage === 'hand') return;
  assert.ok(drinnen(fl) && fl.y >= -EPS && [fl.x, fl.y, fl.z, fl.winkel, fl.tempo].every(Number.isFinite), `${wo}: Flitzer bei ${fl.x} ${fl.y} ${fl.z}`);
  if (fl.lage === 'steht') assert.ok(istFrei(fl.x, fl.y, fl.z, flitzerKoerper(fest, dinge, fl).filter((f) => f.y > fl.y + MENSCH.stufe), FLITZER.radius - 0.05), `${wo}: Flitzer steckt bei ${fl.x} ${fl.y} ${fl.z}`);
  if (fl.lage === 'faehrt') { const f = menschen[fl.fahrer!]!; assert.deepEqual([fl.x, fl.y, fl.z], [f.x, f.y, f.z], `${wo}: fährt ohne ihn`); }
}

/** Kommt die Figur aus eigener Kraft weg? Gefragt mit derselben Bewegung wie im Spiel. */
const kommtWeg = (f: Mensch, fest: readonly Flaeche[], dinge: readonly DingStand[]): boolean => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => {
  const w = (i * Math.PI) / 4;
  let g = { ...f };
  for (let t = 0; t < 40; t++) {
    g = { ...g, ...menschSchritt(g, E(Math.sin(w), Math.cos(w), t % 10 === 5), DT, fest, dinge).figur };
    if (Math.hypot(g.x - f.x, g.z - f.z) > 0.5 || Math.abs(g.y - f.y) > 0.5) return true;
  }
  return false;
});

/** `fiel`: wie schnell jeder vor diesem Takt stieg oder fiel. `gefuehrt`: wer im Takt davor nicht selbst lief. `zwischen`: wie viele Takte jeder schon zwischen zwei Booten hängt. */
function pruefeMenschen(r: Runde, fiel: Map<MenschId, number>, gefuehrt: Set<MenschId>, zwischen: Map<MenschId, number>, vorher: readonly Flaeche[], fest: readonly Flaeche[], wo: string): void {
  for (const f of r.welt.menschen) {
    const zuletzt = fiel.get(f.id) ?? 0;
    fiel.set(f.id, f.vy);
    if (f.ort !== 'haus') continue;
    if (wirdGefuehrt(f)) { gefuehrt.add(f.id); continue; }
    // Trifft die Faust ihn mitten im Streich, liegt er, wo der Weg dorthin ihn gerade hatte, vielleicht dicht am Domino. Daneben schiebt ihn erst der nächste Takt.
    if (gefuehrt.delete(f.id) && f.liegt > 0) continue;
    // Hinaus in den Garten und hinunter in die Tunnel geht es nur durch einen Durchgang, in eine Wand oder in die Erde nie.
    // Trifft die Faust jemanden mitten im Fall, fliegt er schon wieder hoch; bewegt hat er sich in diesem Takt aber noch fallend, dicht an einer Kante vorbei.
    // Zwei Boote können so dicht nebeneinander treiben, dass zwischen ihnen niemand ganz frei ist. Wer dort hineinfällt, rutscht in wenigen Takten hindurch ins Wasser; bleibt er länger, steckt er wirklich.
    const boote = f.amBoden ? [] : vorher.filter((k) => k.id.startsWith('boot-') && !istFrei(f.x, f.y, f.z, [k])), dicht = new Set(boote.map((k) => k.id)).size > 1;
    zwischen.set(f.id, dicht ? (zwischen.get(f.id) ?? 0) + 1 : 0);
    const eng = dicht && zwischen.get(f.id)! <= 8;
    const fehler = fehlerhaft(f.vy > 0 && zuletzt < 0 && !f.amBoden ? { ...f, vy: zuletzt } : f, [], eng ? vorher.filter((k) => !boote.includes(k)) : vorher);
    assert.equal(fehler, null, `${wo}: Mensch ${f.id} ${fehler}`);
    if (r.welt.takt % 60 === f.id * 20 && !f.gang && !f.hochzug && f.liegt <= 0) assert.ok(kommtWeg(f, fest, r.welt.dinge), `${wo}: Mensch ${f.id} sitzt fest bei ${f.x} ${f.y} ${f.z}`);
  }
}

// ---------------------------------------------------------------- Eine Runde

export interface Befund { menschen: number; aliens: number; startwert: number; sieger: string; grund: string; dauer: number; /** Je Flucht der Ausgang. */ fluchten: DurchgangArt[]; weg: number; /** Wie oft was geschah. */ zahl: Map<Ereignis['art'], number> }

export function spiele([menschen, aliens]: readonly [Menschenzahl, number], startwert: number, bots: boolean): Befund {
  const r = runde(menschen, startwert, true, aliens), { welt } = r, wild = bots ? null : wilde(r, startwert);
  const ereignisse = r as unknown as { gemerkt: { ereignis: Ereignis }[] };
  const b: Befund = { menschen, aliens, startwert, sieger: '', grund: '', dauer: 0, fluchten: [], weg: 0, zahl: new Map() };
  const zuletzt = new Map<MenschId, DurchgangArt>(), fiel = new Map<MenschId, number>(), gefuehrt = new Set<MenschId>(), zwischen = new Map<MenschId, number>(), festFuer = festmacher();
  let nr = 0, bisher = 0, haus: readonly Flaeche[] | null = null;
  while (!r.vorbei) {
    // Wer gerade durch einen Ausgang klettert oder im Garten ist, während die Zeit abläuft, hat noch das Nachspiel.
    assert.ok(welt.takt < (RUNDE.dauer + RUNDE.verlaengerung + GARTENWERTE.nachspiel + 1) / DT, `${menschen} gegen ${aliens}, Startwert ${startwert}: Die Runde endet nicht`);
    wild?.();
    // Damit hat die Bewegung in diesem Takt gerechnet. Stellt die Hand danach jemandem ein Tischbein in den Weg, schiebt ihn erst der nächste Takt daneben.
    const steht = festFuer(welt), pegel = pegelBei(welt.wanne.ueber), um = welt.zeit;
    r.schritt();
    // Die Boote in der Wanne treiben mit der Uhr, und die Bewegung sah sie noch, wo sie vor diesem Takt lagen: Wer still im Wasser liegt, den schiebt das Boot erst im nächsten beiseite. Ob schon jemand daraufstand, hängt daran, wer zuerst dran war: Darum zählt jedes leer und voll.
    const boote = bootflaechen(pegel, um, []), vorher = [...steht, ...boote, ...boote.map((b) => ({ ...b, y: b.y - BOOTHOCH.sinkt }))];
    const wo = `${menschen} gegen ${aliens}, Startwert ${startwert}${bots ? '' : ' (wild)'}, Takt ${welt.takt}`;
    pruefeZahlen(r, wo);
    const fest = festFuer(welt);
    // Nur wenn sich etwas bewegt hat; Büsche ändern an `fest` nichts, darum auch jede Sekunde einmal.
    if (fest !== haus || welt.takt % 20 === 0) assert.equal(falschGestellt(welt.dinge), null, wo);
    haus = fest;
    pruefeMenschen(r, fiel, gefuehrt, zwischen, vorher, fest, wo);
    pruefeFlitzer(r, fest, wo);
    for (const alien of welt.aliens) if (istWeg({ alien }) && !r.vorbei) { pruefeAbwesend(r.sichtFuer(alien.sitz, bisher), wo); b.weg++; }
    bisher = r.letztesEreignis;
    for (const { ereignis: e } of ereignisse.gemerkt) {
      if (e.nr <= nr) continue;
      nr = e.nr;
      b.zahl.set(e.art, (b.zahl.get(e.art) ?? 0) + 1);
      if (e.art === 'ausbruch') zuletzt.set(e.mensch, DURCHGAENGE[e.durchgang]!.art);
      else if (e.art === 'entkommen') b.fluchten.push(zuletzt.get(e.mensch)!);
    }
  }
  assert.ok(welt.ergebnis, `Startwert ${startwert}: ohne Ergebnis`);
  const frei = welt.menschen.filter((f) => f.ort === 'frei').length;
  assert.equal(welt.ergebnis.sieger, frei * 2 > welt.menschen.length ? 'menschen' : frei * 2 === welt.menschen.length ? 'unentschieden' : 'alien', 'Die Mehrheit entscheidet');
  // In der Verlängerung genügt ein Fang, und wer bei ihrem Beginn nicht frei ist, ist auch raus.
  const verlaengert = welt.zeit >= welt.uhr.dauer;
  for (const f of welt.menschen) {
    if (f.faenge >= KARTONWERTE.leben) assert.equal(f.ort, 'raus', `Mensch ${f.id}: ${f.faenge} Fänge, ${f.ort}`);
    else assert.ok(f.ort !== 'raus' || verlaengert, `Mensch ${f.id}: nach ${f.faenge} Fängen schon vor der Verlängerung raus`);
  }
  return { ...b, sieger: welt.ergebnis.sieger!, grund: welt.ergebnis.grund, dauer: welt.zeit };
}

/** Jeder Sitz drückt eine Weile irgendetwas, dann übernimmt wieder der Bot: Allein mit Unsinn käme nie jemand hinaus. */
function wilde(r: Runde, startwert: number): () => void {
  const zufall = zufallAus(startwert * 7919), zahl = (): number => zufall() * 2 - 1, { welt } = r;
  return () => {
    for (const s of r.sitze) {
      if (zufall() < 0.005) r.setzeBot(s.nr, !s.bot);
      if (s.bot || zufall() < 0.85) continue;
      const w = zufall();
      let a: Aktion;
      if (s.rolle === 'alien') {
        // Meist dorthin, wo jemand ist, und dann eine Weile gehalten: Ins Leere gegriffen wird auch so genug.
        const ziel = welt.menschen[Math.floor(zufall() * welt.menschen.length)]!, hin = welt.aliens.find((x) => x.sitz === s.nr)!.traegt ? { x: 21 + zufall() * 8, z: 32 + zufall() * 5 } : ziel;
        a = w < 0.35 ? { art: 'hand', x: hin.x, z: hin.z } : w < 0.65 ? { art: 'greifen', x: hin.x, z: hin.z } : w < 0.75 ? { art: 'schlag' } : w < 0.78 ? { art: 'horchen' } : w < 0.8 ? { art: 'reparieren', spiel: welt.pannen[0]?.spiel ?? 'suppe' }
          : { art: w < 0.9 ? 'hand' : 'greifen', x: zufall() * 78 - 5, z: zufall() * 56 - 5 };
      } else {
        const f = welt.menschen.find((x) => x.sitz === s.nr)!, kasten = KAESTEN[Math.floor(zufall() * KAESTEN.length)]!;
        a = w < 0.25 ? { art: 'tun' } : w < 0.35 ? { art: 'zappeln', um: welt.zeit } : w < 0.5 ? { art: 'knack', nr: (f.knack?.nr ?? 0) + 1, zug: zufall() < 0.5 ? { spiel: 'schloss', um: welt.zeit } : { spiel: 'latten', nr: Math.floor(zufall() * 4), um: welt.zeit } }
          : w < 0.7 ? { art: 'laufen', x: (kasten.x - f.x) / 9, z: (kasten.z - f.z) / 9, springen: zufall() < 0.4 } : { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.4 };
      }
      r.handeln(s.nr, a);
    }
  };
}

const zeile = (b: Befund): string => `${b.startwert}: ${b.sieger} (${b.grund}, ${b.dauer.toFixed(0)} s)`;
/** Fünf Runden je Zeile der Ausgabe. */
export const berichte = (alle: readonly Befund[], schreibe: (text: string) => void): void => { for (let i = 0; i < alle.length; i += 5) schreibe(alle.slice(i, i + 5).map(zeile).join(' · ')); };

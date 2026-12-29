/**
 * Eine Runde Fangjagd ohne Server, zum Spielen, Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..5   guete=hoch|niedrig   startwert=<Zahl>
 *   lage=start|haus|wohn|kueche|schlaf|werk|tuer|garten|hindernis|tor|ausbruch|tunnel|tunnellang|tunnelhorchen|loch|tisch|busch|schnee|farbe|kasten|klappe|fenster|luke|gitter|kriechen|mauseloch|
 *        hand|heben|wehen|schlag|satz|liegt|versteck (art=, nr=, quer=1)|truemmer|dunkel|rauch|kommt|glas|weit|voll|pflicht|horchen|spuren   stellt eine
 *        Szene, dazu ausgang (art=klappe|fenster|luke|gitter|mauerloch|oberlicht|abfluss und stand=frage|nichts|gefunden|bereit|offen), hinaus (art=…), werkzeuge, klettern|krach|streich|station|davor|raus|selbstraus (nr=<Zahl> wählt Krachmacher oder Streich); `weit` ist die Übersicht des Alien, `voll` das teuerste Bild, bei `horchen` klopft es alle vier Sekunden
 *   offen=1              alle Durchgänge stehen offen
 *   nurbild=1            ohne Anzeige und Eingabe, zum Ansehen des Hauses
 *   ab=<Sekunden>        so weit vorspulen
 *   verzug=<ms>          Weg zum Server und zurück, je Richtung      verlust=<Prozent> davon verspätet
 * Auf `window.probe` liegen Runde, Ablauf und Szene, zum Beispiel für `probe.szene.messung`.
 */
import { createRoot } from 'react-dom/client';

import { AUSGAENGE, DINGE, DURCHGAENGE, GLASLOECHER, STATIONEN, STREICHE, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { beginneGang, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { TIEFE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Aktion, AusgangArt, Durchgang, DurchgangArt, Rolle, Sicht, SpielArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';
import { wirfUm } from '@brauweg/schuhkarton-kern/jagd/welt';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { starteJagd } from '../anschluss';
import { Spielablauf } from '../spielablauf';
import type { Szene } from '../szene';

const wahl = new URLSearchParams(location.search);
const zahl = (name: string, sonst: number): number => { const n = Number(wahl.get(name) ?? sonst); return Number.isFinite(n) ? n : sonst; };
const lage = wahl.get('lage') ?? '';
const rolle: Rolle = wahl.get('rolle') === 'alien' || lage === 'weit' ? 'alien' : 'mensch';
const menschen = Math.max(1, Math.min(5, Math.round(zahl('menschen', 3))));
const verzug = Math.max(0, zahl('verzug', 0)), verlust = zahl('verlust', 0) / 100;

const runde = new Runde({
  startwert: zahl('startwert', 7),
  sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot: false }))],
});
const sitz = rolle === 'alien' ? 0 : 1, { welt } = runde;
for (let i = zahl('ab', 0) * TAKT; i > 0; i--) runde.schritt();
const setze = (nr: number, x: number, y: number, z: number, winkel = Math.PI): void => { const m = welt.menschen[nr]; if (m) Object.assign(m, neueLauffigur({ x, y, z }, winkel)); };

const gang = (art: DurchgangArt): Durchgang => DURCHGAENGE.find((d) => d.art === art)!;
/** Wer hier hindurchgeht, tut es immer wieder: Kurz vor dem Ende fängt der Gang von vorn an. */
const gehtHindurch = (nr: number): (() => void) => () => {
  const f = welt.menschen[0]!;
  if (!f.gang || f.gang.rest < 0.12) { f.gang = null; beginneGang(f, nr, false); }
};
/** Die Hand über einen Punkt; dort bleibt sie auch, wenn ein Computergegner etwas anderes will. */
const handUeber = (x: number, z: number): void => { Object.assign(welt.alien.handZiel, { x, z }); };

/** Das Alien ist im Haus und hat gerade nichts zu tun; sonst wäre es in den ersten Sekunden jeder Runde fort. Nichts geht kaputt. */
const istDa = (x = 27, z = 34): void => { welt.alien.pflicht = null; Object.assign(welt.alien.hand, { x, z }); handUeber(x, z); };
const panne = (spiel: SpielArt): void => { welt.alien.pannen = [{ spiel, seit: welt.zeit }]; };
/** Der nächste Griff und der nächste Schlag gehen sofort. */
const bereit = (): void => { Object.assign(welt.alien, { griffPause: 0, schlagPause: 0, horchPause: 0 }); };
const inDieTasche = (art: WerkzeugArt): void => { const w = welt.werkzeuge.find((e) => e.art === art); if (w) Object.assign(w, { gesehen: true, da: true }); else welt.werkzeuge.push({ art, x: 0, z: 0, gesehen: true, da: true }); };
const oeffne = (nr: number, auf = 0): void => { Object.assign(welt.durchgaenge[nr]!, { zustand: 'verriegelt', auf, entdeckt: true }); inDieTasche(WERKZEUG_FUER[DURCHGAENGE[nr]!.art as AusgangArt]); for (const k of welt.kaesten) if (k.zustand === 'zu') k.zustand = 'offen'; welt.schluessel.da = welt.schluessel.noetig; };
/** Alle Schlüssel sind da, und jeder Ausgang lässt sich aufschließen. */
const alleDa = (): void => { for (const d of welt.durchgaenge) if (DURCHGAENGE[d.nr]!.hinaus) oeffne(d.nr); };
/** Drückt in jeder Sekunde einmal „Tun“, bis etwas daraus wird. */
const tutImmer = (): (() => void) => () => { if (welt.takt % TAKT === 0 && !welt.menschen[0]!.tutAn) runde.handeln(1, { art: 'tun' }); };
/** Läuft im Kreis, damit Spuren entstehen. */
const laeuftUm = (x: number, z: number, r: number, nr = 0): (() => void) => () => {
  const w = welt.zeit * 0.9 + nr * 2, m = welt.menschen[nr];
  if (!m) return;
  runde.handeln(nr + 1, { art: 'laufen', x: Math.cos(w), z: -Math.sin(w), springen: false, folge: welt.takt + 1 });
  if (Math.hypot(m.x - x, m.z - z) > r + 2) Object.assign(m, { x, z: z + r });
};
/** Alle so viele Sekunden einmal, gezählt ab jetzt. */
const alle = (sekunden: number, tu: (nr: number) => void): (() => void) => {
  let nr = 0, um = welt.zeit + 1;
  return () => { if (welt.zeit >= um) { um += sekunden; bereit(); tu(nr++); } };
};
const greift = (x: number, z: number): void => { runde.handeln(0, { art: 'greifen', x, z }); };

/** Szenen zum Hinstellen. Jede gibt zurück, was in jedem Takt nachgeführt werden muss. */
const LAGEN: Record<string, () => (() => void) | void> = {
  start: () => { istDa(); setze(0, 9, 0, 35.4, Math.PI / 2); setze(1, 7.4, 0, 34.2, 1); setze(2, 8, 0, 36.4); },
  // Vor der Haustür des kleinen Hauses, der Blick geht ins Wohnzimmer.
  haus: () => { istDa(30, 30); setze(0, 22.6, 0, 40, Math.PI / 2); setze(1, 24.4, 0, 38.8); },
  wohn: () => { istDa(30, 38); setze(0, 25.4, 0, 31, -2.2); setze(1, 21, 0, 28.6); },
  kueche: () => { istDa(50, 34); setze(0, 38, 0, 39, 2.2); setze(1, 42, 0, 37.4); },
  schlaf: () => { istDa(24, 12); setze(0, 18.6, 0, 15, -2.2); setze(1, 22, 0, 13); },
  werk: () => { istDa(52, 12); setze(0, 45, 0, 17, 2.2); setze(1, 49, 0, 12.6); },
  // In der Tür vom Wohnzimmer zum Schlafzimmer.
  tuer: () => { istDa(25, 15); setze(0, 25, 0, 26.6, Math.PI); },
  // Eben aus der Haustür gekommen; das Alien steht im Zimmer dahinter.
  garten: () => { istDa(50, 8); setze(0, 47, 0, -3.4, -2.2); setze(1, 54, 0, -8); alleDa(); },
  // Vor dem Kasten im Zaun, dahinter der Bach und das Tor.
  hindernis: () => { istDa(50, 8); setze(0, 42, 0, -11.6, -Math.PI / 2); alleDa(); },
  tor: () => { istDa(46, -6); setze(0, 29.6, 0, -10, -2.4); alleDa(); },
  // Es ist ihnen in den Garten nachgelaufen.
  ausbruch: () => { istDa(50, -6); setze(0, 43, 0, -9, 1.9); setze(1, 60, 0, -4); alleDa(); },
  // Unter dem Haus, an der großen Kreuzung; ein zweiter ist auch dort unten.
  tunnel: () => { istDa(31, 30); setze(0, 34.2, -TIEFE, 24.4, -2.2); setze(1, 37, -TIEFE, 21.4); },
  tunnellang: () => { istDa(31, 30); setze(0, 33, -TIEFE, 41.5, Math.PI / 2); return () => { runde.handeln(1, { art: 'laufen', x: 1, z: welt.menschen[0]!.x < 43 ? 0.12 : -0.13, springen: false, folge: welt.takt + 1 }); if (welt.menschen[0]!.x > 60) setze(0, 33, -TIEFE, 41.5, Math.PI / 2); }; },
  tunnelhorchen: () => { istDa(40, 30); setze(0, 34.2, -TIEFE, 24.4, -2.2); setze(1, 45, -TIEFE, 28); return alle(5, () => { runde.handeln(0, { art: 'horchen' }); }); },
  loch: () => { const l = GLASLOECHER[Math.round(zahl('nr', 0))]!.a; istDa(l.x + 9, l.z + 4); setze(0, l.x, 0, l.z, Math.PI); },
  tisch: () => { istDa(46, 36); setze(0, 55.6, 0, 33.5, 0); },
  busch: () => { istDa(30, 30); setze(0, 24.4, 0, 28.6, 0); },
  // Läuft in ein Versteck, bleibt kurz darin und kommt auf der anderen Seite wieder heraus, immer hin und her. Mit `quer` von der langen Seite.
  versteck: () => {
    // Der erste Busch steht an der Außenwand: Da käme man nicht auf der anderen Seite wieder heraus.
    const art = wahl.get('art') ?? 'busch', nr = zahl('nr', art === 'busch' ? 13 : DINGE.find((e) => e.art === art)!.nr), d = DINGE[nr]!, quer = wahl.get('quer') === '1';
    // Als Alien nah genug, dass man es im Licht sieht, sonst weit genug, dass die Kamera nicht zu ihm dreht.
    const weit = rolle === 'alien' ? 3 : 14;
    istDa(d.x > 34 ? d.x - weit : d.x + weit, d.z > 23 ? d.z - 4 : d.z + 4);
    const seite = (x: number, z: number): number => (quer ? z - d.z : x - d.x);
    let hin = 1, ruht = 0;
    if (quer) setze(0, d.x, 0, d.z - 2.6, 0); else setze(0, d.x - 3.2, 0, d.z, Math.PI / 2);
    return () => {
      const m = (rolle === 'mensch' ? ablauf.vorhersage.stand : null) ?? welt.menschen[0]!, ort = seite(m.x, m.z) * hin;
      if (ort > (quer ? 2.6 : 3.2)) hin = -hin;
      if (Math.abs(ort) < 0.15 && ruht === 0) ruht = welt.zeit + zahl('ruht', 0.9);
      if (Math.abs(ort) > 1) ruht = 0;
      const steht = welt.zeit < ruht;
      const wohin = { x: steht || quer ? 0 : hin, z: steht || !quer ? 0 : hin };
      // Die eigene Figur läuft über das Gerät, sonst rechnete die Vorhersage mit losgelassenem Stick und zeigte den Satz nicht.
      if (rolle === 'mensch') ablauf.richtung = () => wohin; else runde.handeln(1, { art: 'laufen', ...wohin, springen: false, folge: welt.takt + 1 });
    };
  },
  schnee: () => { istDa(48, 30); setze(0, 40.6, 0, 31.4, 0); return laeuftUm(40.6, 30.6, 1.6); },
  farbe: () => { istDa(46, 16); setze(0, 52, 0, 13.8, 0); return laeuftUm(52.2, 13.2, 1.6); },
  kasten: () => { istDa(24, 30); setze(0, 32.2, 0, 37.5, Math.PI); return tutImmer(); },
  klappe: () => { istDa(56, 10); oeffne(gang('klappe').nr, 1); setze(0, gang('klappe').a.x, 0, gang('klappe').a.z + 0.6, Math.PI); return tutImmer(); },
  fenster: () => { istDa(58, 32); oeffne(gang('fenster').nr); setze(0, gang('fenster').a.x, gang('fenster').a.y, gang('fenster').a.z, Math.PI / 2); return tutImmer(); },
  luke: () => { istDa(12, 16); oeffne(gang('luke').nr); setze(0, gang('luke').a.x + 0.4, 0, gang('luke').a.z, -Math.PI / 2); return tutImmer(); },
  gitter: () => { istDa(10, 36); oeffne(gang('gitter').nr, 2); setze(0, gang('gitter').a.x + 0.6, 0, gang('gitter').a.z, -Math.PI / 2); return tutImmer(); },
  // Fünf Meter vor einem Ausgang, in jedem Zustand, den er haben kann.
  ausgang: () => {
    const d = gang((wahl.get('art') ?? 'mauerloch') as AusgangArt), stand = wahl.get('stand') ?? 'frage', weit = zahl('weit', 5), { a } = d, quer = d.b.x - a.x, dx = Math.abs(quer) > 1 ? -Math.sign(quer) : 0;
    istDa(34, a.z < 24 ? 40 : 8);
    for (const e of AUSGAENGE) Object.assign(welt.durchgaenge[e.nr]!, { zustand: 'zu', entdeckt: true });
    welt.werkzeuge.length = 0;
    if (stand === 'bereit' || stand === 'offen') oeffne(d.nr);
    if (stand === 'offen') welt.durchgaenge[d.nr]!.zustand = 'offen';
    if (stand === 'gefunden') welt.durchgaenge[d.nr]!.zustand = 'verriegelt';
    setze(0, a.x + dx * weit, 0, a.z + (dx ? 0 : weit), dx ? (dx < 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI);
    return () => { if (stand === 'frage') welt.durchgaenge[d.nr]!.entdeckt = false; };
  },
  // Durch einen Ausgang hinaus, immer wieder.
  hinaus: () => { const d = gang((wahl.get('art') ?? 'mauerloch') as AusgangArt); istDa(34, d.a.z < 24 ? 40 : 8); alleDa(); welt.durchgaenge[d.nr]!.zustand = 'offen'; setze(0, d.a.x, d.a.y, d.a.z, 0); return gehtHindurch(d.nr); },
  // Alle sieben Werkzeuge nebeneinander auf dem Boden, so nah, dass man sie sieht und nicht aufhebt.
  werkzeuge: () => {
    istDa(54, 34); setze(0, 25, 0, 42, Math.PI); welt.werkzeuge.length = 0;
    for (const [i, art] of Object.values(WERKZEUG_FUER).entries()) welt.werkzeuge.push({ art, x: 20.4 + (i % 4) * 3, z: i < 4 ? 36.6 : 33.6, gesehen: true, da: false });
  },
  kriechen: () => { istDa(26, 20); setze(0, DURCHGAENGE[0]!.a.x, 0, DURCHGAENGE[0]!.a.z, Math.PI); return gehtHindurch(0); },
  mauseloch: () => { istDa(28, 36); setze(0, 32.4, 0, 43, Math.PI / 2); setze(1, 34, 0, 43); },
  // Vor der Hand; im Wechsel schwebt sie, holt aus und greift daneben.
  hand: () => {
    istDa(26, 32);
    setze(0, 23.6, 0, 31, 1.9); setze(1, 28, 0, 32.4, -2.2);
    return alle(3, () => { if (rolle === 'mensch') { handUeber(26, 31.6); greift(26, 31.4); } });
  },
  // Es hebt den Tisch, unter dem jemand sitzt, trägt ihn ein Stück und stellt ihn ab.
  heben: () => {
    istDa(54, 34);
    setze(0, 55.6, 0, 33.5, 0);
    return alle(3.5, (nr) => { if (rolle === 'mensch') greift(...(nr % 2 ? [51, 33] as const : [welt.dinge[26]!.x, welt.dinge[26]!.z] as const)); });
  },
  wehen: () => { istDa(26, 30); setze(0, 24.4, 0, 28.6, 0); return alle(3, () => { if (rolle === 'mensch') greift(24.4, 28.6); }); },
  // Es schlägt alle vier Sekunden zu, einmal neben die Figur und einmal auf Tisch oder Hocker.
  schlag: () => {
    istDa(24, 34);
    setze(0, 26.6, 0, 33.4, -1.2); setze(1, 24.4, 0, 31, 0);
    return alle(4, (nr) => { const ziel = [{ x: 24, z: 34 }, { x: 27.6, z: 41.6 }, { x: 21, z: 37.4 }, { x: 23.4, z: 36.6 }][nr % 4]!; Object.assign(welt.alien.hand, ziel); handUeber(ziel.x, ziel.z); runde.handeln(0, { art: 'schlag' }); });
  },
  liegt: () => { istDa(24, 34); setze(0, 26, 0, 34.4, -1.2); return () => { const m = welt.menschen[0]!; if (m.liegt < 0.4) wirfUm(m, { x: 24, z: 34 }, 0.6); }; },
  // So sieht das kleine Haus nach einer Weile aus.
  truemmer: () => {
    istDa(26, 38);
    setze(0, 23.4, 0, 38.6, -1.9);
    for (const [x, z] of [[21, 36.6], [20, 38.6], [18, 33], [24, 36.6], [16, 37], [27.6, 41.6], [25, 33], [21, 42]] as const) {
      Object.assign(welt.alien, { griff: null, anlauf: null, fehlgriffBis: 0, schlagBis: 0, wehtBis: 0 });
      Object.assign(welt.alien.hand, { x, z }); handUeber(x, z); bereit();
      runde.handeln(0, { art: 'schlag' });
      for (let i = 0; i < TAKT; i++) runde.schritt();
    }
    setze(0, 23.4, 0, 38.6, -1.9);
    istDa(26, 38);
  },
  dunkel: () => { istDa(26, 32); panne('kabel'); setze(0, 23.6, 0, 31, 1.9); },
  rauch: () => { istDa(50, 34); panne('suppe'); setze(0, 47, 0, 38, 1.9); },
  // Es läuft zwischen zwei Zimmern hin und her.
  kommt: () => { istDa(26, 32); setze(0, 22, 0, 30, 0.4); return () => { if (rolle === 'mensch') { const t = welt.zeit % 16; if (t < 8) handUeber(40, 34); else handUeber(27, 32); } }; },
  // Seine Hand wechselt über die Mauer hinweg das Zimmer; der Körper springt hinterher.
  satz: () => { istDa(60, 14); setze(0, 50, 0, 41, 2.5); return () => { if (rolle === 'mensch') { if (welt.zeit % 8 < 4) handUeber(60, 14); else handUeber(58, 34); } }; },
  // Es hat ihn in der Hand und lässt ihn gleich ins Glas fallen: So beginnt auch sein Spiel darin.
  glas: () => {
    istDa();
    const m = welt.menschen[0]!, g = welt.glaeser[0]!, a = welt.alien;
    Object.assign(a, { traegt: { id: m.id, seit: welt.zeit } }); Object.assign(a.hand, { x: g.x, z: g.z }); handUeber(g.x, g.z); m.zustand = 'zappelt';
    return () => { if (a.traegt) runde.handeln(0, { art: 'greifen', x: g.x, z: g.z }); };
  },
  weit: () => { istDa(30, 30); setze(0, 26, 0, 32); setze(1, 40, 0, 34); setze(2, 50, 0, 12); },
  // Ein Mensch in der Hand, einer im Glas, alles offen: mehr hat ein Bild nie zu zeichnen.
  voll: () => {
    istDa(26, 32);
    setze(0, 23.6, 0, 33);
    const m = welt.menschen[1], n = welt.menschen[2], a = welt.alien;
    if (n) { welt.glaeser[0]!.insassen.push(n.id); Object.assign(n, { zustand: 'im_glas', imGlas: 0 }); }
    // Jeden Takt neu gefasst, sonst fiele sie nach ein paar Sekunden wieder herunter.
    if (m) return () => { a.traegt = { id: m.id, seit: welt.zeit }; Object.assign(m, { zustand: 'zappelt', x: a.hand.x, y: a.hand.y, z: a.hand.z }); };
  },
  // Einer steht still, einer läuft in der Nähe, einer in der Küche: Von den beiden Läufern muss ein Echo kommen, vom ersten nicht.
  horchen: () => {
    istDa(28, 33);
    setze(0, 22, 0, 29.6, 1.9); setze(1, 25, 0, 39); setze(2, 47, 0, 30);
    const laeufer = [laeuftUm(25, 38, 1.4, 1), laeuftUm(47, 30, 1.4, 2)], horcht = alle(4, () => { runde.handeln(0, { art: 'horchen' }); });
    return () => { for (const l of laeufer) l(); horcht(); };
  },
  // Drei sind eine Weile kreuz und quer durchs Wohnzimmer gelaufen.
  spuren: () => {
    istDa(26, 33);
    setze(0, 22.6, 0, 35); setze(1, 24, 0, 30); setze(2, 28, 0, 37);
    const laeufer = [laeuftUm(24.6, 33, 3.4), laeuftUm(26, 32, 2.6, 1), laeuftUm(27, 35, 3, 2)];
    for (let i = 0; i < 12 * TAKT; i++) { for (const l of laeufer) l(); runde.schritt(); }
    return () => { for (const l of laeufer) l(); };
  },
  // Über die Rankhecke im Vorgarten, immer wieder; das Alien steht am Fenster dahinter.
  klettern: () => {
    istDa(50, 4); alleDa(); setze(0, 45.6, 0, -6, -Math.PI / 2); setze(1, 48, 0, -8);
    // `zieht=1`: Er zieht im Takt. Die eigene Figur läuft über das Gerät, damit Knopf und Ring mitgehen.
    const zieht = wahl.get('zieht') === '1';
    return () => {
      if (welt.menschen[0]!.x < 41.5) setze(0, 45.6, 0, -6, -Math.PI / 2);
      const { zug } = ablauf.vorhersage;
      if (rolle === 'mensch') { ablauf.richtung = () => ({ x: -1, z: 0 }); if (zieht && zug?.sitzt && zug.seit > 0.5) ablauf.ziehe(); } else runde.handeln(1, { art: 'laufen', x: -1, z: 0, springen: false, folge: welt.takt + 1 });
    };
  },
  // Einer läuft immer wieder über denselben Krachmacher.
  krach: () => {
    const m = KRACHMACHER[Math.round(zahl('nr', KRACHMACHER.findIndex((k) => k.art === 'ente')))]!;
    istDa(m.x + 14 > 60 ? m.x - 14 : m.x + 14, m.z); setze(0, m.x - 2, 0, m.z, Math.PI / 2);
    return () => { if (Math.abs(welt.menschen[0]!.x - m.x) > 2.4) setze(0, m.x - 2.2, 0, m.z, Math.PI / 2); runde.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false, folge: welt.takt + 1 }); };
  },
  streich: () => { const s = STREICHE[Math.round(zahl('nr', 0))]!; istDa(48, 14); setze(0, s.x, 0, s.z + (s.nr === 2 ? 0 : 0.3), 2.6); },
  // Das Licht ist aus: Der Pfeil zeigt den Weg zum Schalter. Bei `davor` ist die Hand schon dort.
  station: () => { istDa(30, 34); panne('schalter'); setze(0, 26, 0, 31); },
  davor: () => { const art = STREICHE[Math.round(zahl('nr', 0))]!.spiel; istDa(STATIONEN[art].x, STATIONEN[art].z); panne(art); setze(0, 26, 0, 31); },
  // Einer wurde behalten und sitzt im Körbchen; bei `selbstraus` ist man es selbst.
  raus: () => { istDa(24, 27); setze(0, 13, 0, 31, Math.PI); Object.assign(welt.menschen[1]!, { ort: 'raus', faenge: 3 }); },
  selbstraus: () => { istDa(24, 27); setze(1, 13, 0, 31, Math.PI); Object.assign(welt.menschen[0]!, { ort: 'raus', faenge: 3 }); },
  // Das Licht ist aus und das Alien geht hin; ab da laufen alle drei Stufen von selbst.
  pflicht: () => { istDa(STATIONEN.kabel.x, STATIONEN.kabel.z); panne('kabel'); setze(0, 44, 0, 14, 1.9); runde.handeln(0, { art: 'reparieren', spiel: 'kabel' }); },
};
if (wahl.get('offen') === '1') for (const d of welt.durchgaenge) { d.zustand = 'offen'; d.entdeckt = true; }
const fuehren = LAGEN[lage]?.() ?? (() => undefined);

const spaeter = (f: () => void): void => {
  const ms = verzug + (Math.random() < verlust ? verzug * 2 + 30 : 0);
  if (ms > 0) setTimeout(f, ms); else f();
};
const tu = (a: Aktion): void => spaeter(() => { const sauber = leseAktion(JSON.parse(JSON.stringify(a))); if (sauber) runde.handeln(sitz, sauber); });
const ablauf = new Spielablauf(tu);
let gesehen = runde.letztesEreignis;

function sende(): void {
  // Über Text wie auf der Leitung, sonst hielte das Bild Verweise auf die lebende Welt.
  const text = JSON.stringify(runde.sichtFuer(sitz, gesehen));
  gesehen = runde.letztesEreignis;
  spaeter(() => { const s = JSON.parse(text) as Sicht; ablauf.empfange(s, performance.now() / 1000); });
}
let steht = false, faellig = performance.now();
sende();
setInterval(() => {
  const jetzt = performance.now();
  if (jetzt - faellig > 1000 || steht) faellig = jetzt;
  while (faellig <= jetzt) { faellig += 1000 / TAKT; fuehren(); runde.schritt(); fuehren(); sende(); }
}, 10);

const probe = {
  runde, ablauf, szene: null as Szene | null, setze,
  /** Uhr anhalten, damit ein Bild in Ruhe entstehen kann. */
  halt: (an: boolean) => { steht = an; },
};
Object.assign(window, { probe });

const melde = (szene: Szene | null): void => { probe.szene = szene; if (szene) szene.kameraAlien.uebersicht = lage === 'weit'; };
const wurzel = document.getElementById('root')!;
if (wahl.get('nurbild') === '1') {
  const halter = document.createElement('div');
  halter.style.cssText = 'position:fixed;inset:0';
  wurzel.append(halter);
  melde(starteJagd({ flaeche: halter, rolle, guete: wahl.get('guete') === 'hoch' ? 'hoch' : 'niedrig', ablauf, klang: false }).szene);
} else {
  const { Spielflaeche } = await import('../Spielflaeche');
  createRoot(wurzel).render(<div className="sk"><Spielflaeche rolle={rolle} verbunden ablauf={ablauf} tu={tu} onVerlassen={() => undefined} onSzene={melde} /></div>);
}

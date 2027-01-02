/**
 * Eine Runde Fangjagd ohne Server, zum Spielen, Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..6   aliens=2 (das zweite steht bei ax2=/az2=)   guete=hoch|niedrig   startwert=<Zahl>
 *   lage=start|karton (weg=0..4, auf=<nr>, winkel=<Bogenmaß>, ax=/az= Ort des Alien)|einwurf|wohn|kueche|schlaf|flur|tuer|garten|hindernis|tor|ausbruch|gruen (x=, z=, winkel=, strecke=, meldung=1)|tunnel|tunnellang|tunnelhorchen|loch|tisch|busch|schnee|farbe|kasten|klappe|fenster|luke|gitter|kriechen|mauseloch|oben (nr=)|
 *        schrank (spalte=0..5, reihe=0..2, winkel=, ax=/az=)|bett (spalte=0..5, reihe=0..5, winkel=, ax=/az=)|rohreingang (nr=0..7, weit=, hinein=1)|rohr (x=, z=, winkel=, horcht=1)|ort (x=, y=, z=, winkel=, ax=/az=)|
 *        hand (gx=/gz= wohin es greift)|heben|wehen|schlag|wurf (tippt=<Drücke je Sekunde>, fremd=1)|geist|liegt|versteck (art=, nr=, quer=1)|truemmer|dunkel|rauch|kommt|weit|voll|pflicht (spiel=<SpielArt>)|horchen|spuren|inkursion (nach=<Sekunden>; als Mensch auslösen, als Alien reparieren)   stellt eine
 *        Szene, dazu graben (auf=0..n offen=1 still=1 weit=0.6), ausgang (art=klappe|fenster|luke|gitter|mauerloch|oberlicht|abfluss|toilette|wurmloch (oben=1 auf dem Tisch) stand=frage|nichts|gefunden|bereit|offen und farbe=0|1|2), hinaus (art=…), momofilm (art=…, nach=<Sekunden>: der Fluchtfilm auf der Kreatur), kurbeln (am Damm), marken (am Wurmloch), werkzeuge, klettern|krach|streich|station|davor|raus|selbstraus (nach=<Sekunden>) (nr=<Zahl> wählt Krachmacher oder Streich, bei davor auch spiel=<SpielArt>, und dx=, dz=, wie weit die Hand daneben ist),
 *        hindurch (nr=<Durchgang> oder kartonweg=0..4, rueck=1); `weit` ist die Übersicht des Alien, `voll` ein Mensch in der Hand und alles offen (die teuersten Bilder sind `wohn` für die Menschen und `weit` fürs Alien), bei `horchen` klopft es alle vier Sekunden
 *        waffe (art=klappe|… stand=liegt|hand|davor|falsch|spielt): der Ausgang ist offen, und die Waffe dazu liegt da, ist in der Hand oder macht ihn gerade zu; als Mensch steht man davor
 *   skin=0..13           Figur des ersten Menschen
 *   offen=1              alle Durchgänge stehen offen
 *   nurbild=1            ohne Anzeige und Eingabe, zum Ansehen des Hauses
 *   ab=<Sekunden>        so weit vorspulen
 *   rest=<Sekunden>      so lange dauert die Spielzeit noch; −170 heißt: noch zehn Sekunden Verlängerung
 *   verzug=<ms>          Weg zum Server und zurück, je Richtung      verlust=<Prozent> davon verspätet
 * Auf `window.probe` liegen Runde, Ablauf und Szene, zum Beispiel für `probe.szene.messung`.
 */
import { createRoot } from 'react-dom/client';

import { ankunft, AUSGAENGE, GRABUNG, DINGE, DURCHGAENGE, fachMitte, FLIEGERWEG, KARTON, KARTONSACHEN, KARTONWEGE, LEITER, STARTLOCH, STATIONEN, STREICHE, WAFFENPLAETZE, WAFFE_FUER, WURMLOCH, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { FAHRLINIE } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { bettfach } from '@brauweg/schuhkarton-kern/jagd/bett';
import { beginneGang, beginneLuftweg, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { EIMERROHR, KIPPPLATZ } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { DECKENRING, FLUGBRETT, FLUGZEUGPLATZ, KANONENPLATZ, STEIGBRETT, STEIGROHR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { neuerFlug, neuesSeil, neuesZielen } from '@brauweg/schuhkarton-kern/jagd/luftweg';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { RITTAUSGAENGE, rittTor } from '@brauweg/schuhkarton-kern/jagd/ritt';
import { ROHREBENE, ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { istSkin } from '@brauweg/schuhkarton-kern/jagd/skins';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { netzabstand, NETZMITTE, platzX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { LOECHER, TIEFE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { ausgangZu } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { Aktion, EreignisInhalt, AusgangArt, Ausgangfarbe, Durchgang, DurchgangArt, Mensch, Netzgang, Pannenart, Rolle, Sicht, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, PANNE, STOERT, TAKT, TRAGEN, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';
import { entkommen, schleudere, wirfUm } from '@brauweg/schuhkarton-kern/jagd/welt';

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
const menschen = Math.max(1, Math.min(6, Math.round(zahl('menschen', 3))));
const skin = zahl('skin', 0);
const verzug = Math.max(0, zahl('verzug', 0)), verlust = zahl('verlust', 0) / 100;

const runde = new Runde({
  startwert: zahl('startwert', 7),
  sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot: false, ...(i === 0 && istSkin(skin) ? { skin } : {}) })), ...(zahl('aliens', 1) > 1 ? [{ rolle: 'alien' as const, name: 'Alien 2', bot: false }] : [])],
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

/** Von hier fliegt er gegen eine Wand, an der er kleben bleibt: Ort und Richtung. */
const KLEBEPLATZ: Readonly<Record<string, readonly [number, number, number, number]>> = { kueche: [57, 27.4, 0, -1], flur: [57, 18.6, 0, 1], garage: [82, 27.3, 1, 0], karton: [28.3, 40.6, 0, -1] };
/** Das Alien ist im Haus und hat gerade nichts zu tun; sonst wäre es in den ersten Sekunden jeder Runde fort. Nichts geht kaputt. */
const istDa = (x = 27, z = 34): void => {
  welt.alien.pflicht = null; Object.assign(welt.alien.hand, { x, z }); handUeber(x, z);
  const b = welt.aliens[1], ort = { x: zahl('ax2', x + 7), z: zahl('az2', z + 2) };
  if (b) { b.pflicht = null; Object.assign(b.hand, ort); Object.assign(b.handZiel, ort); }
};
/** `spiel=` in der Adresse, falls es so eines gibt. */
const spielWahl = (): Pannenart | null => { const s = wahl.get('spiel'); return s !== null && s in STOERT ? s as Pannenart : null; };
const panne = (spiel: Pannenart): void => { welt.pannen = [{ spiel, seit: welt.zeit }]; };
/** Der nächste Griff und der nächste Schlag gehen sofort. */
const bereit = (): void => { Object.assign(welt.alien, { griffPause: 0, schlagPause: 0, horchPause: 0 }); };
/** Die Farbe, die ein Ausgang hier hat; `farbe=0|1|2` legt sie fest. */
const farbeFuer = (nr: number): Ausgangfarbe => (wahl.has('farbe') ? zahl('farbe', 0) : nr === GRABUNG.nr ? 3 : nr === WURMLOCH.nr ? 5 : AUSGAENGE.findIndex((d) => d.nr === nr) % 3) as Ausgangfarbe;
const inDieTasche = (art: WerkzeugArt): void => { const w = welt.werkzeuge.find((e) => e.art === art); if (w) Object.assign(w, { gesehen: true, da: true }); else welt.werkzeuge.push({ art, farbe: farbeFuer(ausgangZu(art)), x: 0, y: 0, z: 0, gesehen: true, da: true }); };
const oeffne = (nr: number, auf = 0): void => { Object.assign(welt.durchgaenge[nr]!, { zustand: 'verriegelt', auf, entdeckt: true, farbe: farbeFuer(nr), drin: true }); inDieTasche(WERKZEUG_FUER[DURCHGAENGE[nr]!.art as AusgangArt]); for (const k of welt.kaesten) if (k.zustand === 'zu') k.zustand = 'offen'; welt.schluessel.da = welt.schluessel.noetig; };
/** Alle Schlüssel sind da, und jeder Ausgang lässt sich aufschließen. */
const alleDa = (): void => { for (const d of AUSGAENGE) oeffne(d.nr); };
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

/** Der Flitzer steht hier. */
const parkt = (x: number, z: number, winkel: number): void => { Object.assign(welt.flitzer!, neueLauffigur({ x, y: 0, z }, winkel), { lage: 'steht', fahrer: null }); };
const versetzt = (m: Mensch, x: number, z: number): void => { Object.assign(m, neueLauffigur({ x, y: 0, z }, welt.flitzer!.winkel)); };

/** Nur dieser Weg aus dem Schuhkarton steht offen. */
const oeffneKartonweg = (nr: number): void => { welt.durchgaenge[STARTLOCH.nr]!.zustand = 'zu'; for (const [i, d] of KARTONWEGE.entries()) welt.durchgaenge[d.nr]!.zustand = i === Math.round(nr) ? 'offen' : 'zu'; };
/** Szenen zum Hinstellen. Jede gibt zurück, was in jedem Takt nachgeführt werden muss. */
const LAGEN: Record<string, () => (() => void) | void> = {
  // Wie jede Runde beginnt, nur ist das Alien schon da.
  start: () => { istDa(34, 26); },
  // Im Schuhkarton. `weg` wählt, welcher offen ist, `auf` die Sache, auf der man steht (sonst am Boden), `winkel` den Blick.
  karton: () => {
    istDa(zahl('ax', 34), zahl('az', 30)); oeffneKartonweg(zahl('weg', 0));
    const auf = wahl.get('auf') === null ? null : KARTONSACHEN[zahl('auf', 0)]!, winkel = zahl('winkel', 0);
    setze(0, auf?.x ?? 25, auf?.y ?? 0, auf?.z ?? 34.6, winkel); setze(1, 23.4, 0, 33.8, 1); setze(2, 26.8, 0, 35.8, -2);
  },
  // Auf der Leiter. `sek` lang ist er schon unterwegs.
  leiter: () => {
    istDa(34, 30); oeffneKartonweg(zahl('weg', 0));
    setze(0, LEITER.a.x, 0, LEITER.a.z, zahl('winkel', -Math.PI / 2)); setze(1, 23.4, 0, 33.8, 1); setze(2, 26.8, 0, 35.8, -2);
    beginneGang(welt.menschen[0]!, LEITER.nr, false); welt.menschen[0]!.gang!.rest -= zahl('sek', 0);
  },
  // Es hat ihn in der Hand und lässt ihn gleich in den Schuhkarton fallen.
  einwurf: () => {
    istDa();
    const m = welt.menschen[0]!, a = welt.alien, mitte = { x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2 };
    setze(1, 23.4, 0, 33.8, 1); Object.assign(a, { traegt: { id: m.id, seit: welt.zeit } }); Object.assign(a.hand, { x: 32.6, z: 40 }); handUeber(32.6, 40); m.zustand = 'zappelt';
    return () => { if (a.traegt) runde.handeln(0, { art: 'greifen', ...mitte }); };
  },
  // Neben dem Flitzer. `faehrt=1`: Er steigt ein und dreht seine Runden; `aus=<Sekunden>`: So lange danach springt er in voller Fahrt hinaus.
  flitzer: () => {
    const x = zahl('x', 13), z = zahl('z', 40), faehrt = zahl('faehrt', 0) > 0, aus = zahl('aus', 0), ab = welt.zeit;
    istDa(zahl('ax', 40), zahl('az', 12)); parkt(x, z, zahl('winkel', 0.6)); setze(0, x + 1.1, 0, z + 0.2, zahl('blick', -1.6)); setze(1, x + 2.6, 0, z - 3, -1);
    let draussen = false;
    return () => {
      const m = welt.menschen[0]!, t = welt.zeit - ab, w = t * zahl('kurve', 0.9);
      if (!faehrt || draussen) return;
      if (!m.fahrt) { if (t > 0.6) runde.handeln(1, { art: 'tun' }); return; }
      runde.handeln(1, { art: 'laufen', x: Math.sin(w), z: Math.cos(w), springen: false, folge: welt.takt + 1 });
      if (aus > 0 && t > aus + 0.6) { draussen = true; runde.handeln(1, { art: 'tun' }); }
    };
  },
  // In der Hand: leer oder mit Fahrer (`faehrt=1`). `wirft=<Sekunden>`: So lange danach wirft sie ihn nach rechts, `schlaegt=` haut daneben.
  flitzerhand: () => {
    const x = zahl('x', 13), z = zahl('z', 40), a = welt.alien, m = welt.menschen[0]!, ab = welt.zeit, wirft = zahl('wirft', 0);
    istDa(x, z); parkt(x, z, 0.6); setze(0, x + 4, 0, z - 1, -1.6); setze(1, x + 3, 0, z - 6, -1);
    if (zahl('faehrt', 0)) { versetzt(m, x, z); welt.flitzer!.fahrer = m.id; m.fahrt = { tempo: 0 }; m.zustand = 'faehrt'; }
    greift(x, z);
    return () => { if (wirft > 0 && a.flitzer && welt.zeit > ab + wirft) { a.handZiel = { x: a.hand.x + 1, z: a.hand.z - 0.3 }; runde.handeln(0, { art: 'werfen' }); } };
  },
  // Im Flitzer vor der offenen Katzenklappe, oder mit x=, z= und winkel= irgendwo auf der Autostrecke dahinter. `faehrt=1`: Er fährt sie ab bis zur Schranke und hinaus.
  autostrecke: () => {
    const m = welt.menschen[0]!, x = zahl('x', 50), z = zahl('z', 3.6), nr = gang('klappe').nr;
    istDa(zahl('ax', 16), zahl('az', 40)); oeffne(nr); welt.durchgaenge[nr]!.zustand = 'offen';
    parkt(x, z, zahl('winkel', Math.PI)); versetzt(m, x, z); welt.flitzer!.fahrer = m.id; welt.flitzer!.lage = 'faehrt'; m.fahrt = { tempo: 0 }; m.zustand = 'faehrt'; setze(1, 46, 0, -7.4, -2.4);
    // Die Linie in Punkten zu zehn Zentimetern; er schaut immer ein Stück voraus.
    const linie = FAHRLINIE.slice(1).flatMap((b, i) => { const a = FAHRLINIE[i]!, n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1); return Array.from({ length: n }, (_, j) => ({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n })); });
    const weit = (p: { x: number; z: number }): number => Math.hypot(p.x - m.x, p.z - m.z);
    let da = linie.reduce((n, p, i) => (weit(p) < weit(linie[n]!) ? i : n), 0);
    return () => {
      if (!zahl('faehrt', 0) || !m.fahrt) return;
      while (da < linie.length - 1 && weit(linie[da]!) < 1.7) da++;
      const p = linie[da]!, l = weit(p) || 1, aus = m.z < -13.2 && m.x > 57;
      runde.handeln(1, { art: 'laufen', x: aus ? 0 : (p.x - m.x) / l, z: aus ? -1 : (p.z - m.z) / l, springen: false, folge: welt.takt + 1 });
    };
  },
  // Die Faust neben dem Fahrer.
  flitzerschlag: () => {
    const x = zahl('x', 13), z = zahl('z', 40), m = welt.menschen[0]!;
    istDa(x + 1.6, z - 0.8); parkt(x, z, 0.6); versetzt(m, x, z); welt.flitzer!.fahrer = m.id; m.fahrt = { tempo: 0 }; m.zustand = 'faehrt';
    let um = welt.zeit + zahl('nach', 1);
    return () => { if (welt.zeit > um) { um = Infinity; bereit(); runde.handeln(0, { art: 'schlag' }); } };
  },
  wohn: () => { istDa(18, 36); setze(0, 15.4, 0, 40.4, -2.6); setze(1, 18.6, 0, 30.6); },
  kueche: () => { istDa(50, 34); setze(0, 38, 0, 39, 2.2); setze(1, 42, 0, 37.4); },
  schlaf: () => { istDa(24, 12); setze(0, 18.6, 0, 15, -2.2); setze(1, 22, 0, 13); },
  flur: () => { istDa(52, 12); setze(0, 45, 0, 17, 2.2); setze(1, 49, 0, 12.6); },
  // In der Tür vom Wohnzimmer zum Schlafzimmer.
  tuer: () => { istDa(25, 15); setze(0, 25, 0, 26.6, Math.PI); },
  // Eben aus der Haustür gekommen; das Alien steht im Zimmer dahinter.
  garten: () => { istDa(50, 8); setze(0, 47, 0, -3.4, -2.2); setze(1, 54, 0, -8); alleDa(); },
  // Vor dem Kasten im Zaun, dahinter der Bach und das Tor.
  hindernis: () => { istDa(50, 8); setze(0, 42, 0, -11.6, -Math.PI / 2); alleDa(); },
  tor: () => { istDa(46, -6); setze(0, 29.6, 0, -10, -2.4); alleDa(); },
  // Es ist ihnen in den Garten nachgelaufen.
  ausbruch: () => { istDa(50, -6); setze(0, 43, 0, -9, 1.9); setze(1, 60, 0, -4); alleDa(); },
  // Im Garten bei `x`, `z`, etwa in hohem Gras, im Busch oder vor einem Heckengang; ein zweiter läuft bei `x2`, `z2`. `strecke`: So weit rennt er in Richtung `winkel` und fängt dann von
  // vorn an. `meldung=1`: Er ist immer gerade eben ausgebrochen.
  gruen: () => {
    const x = zahl('x', 43.6), z = zahl('z', -9), w = zahl('winkel', -Math.PI / 2), strecke = zahl('strecke', 0), wohin = { x: Math.sin(w), z: Math.cos(w) };
    istDa(zahl('ax', 50), zahl('az', -6)); setze(0, x, 0, z, w); setze(1, zahl('x2', 60), 0, zahl('z2', -4), w); alleDa();
    return () => {
      const m = welt.menschen[0]!;
      if (wahl.has('meldung')) m.draussenSeit = welt.zeit;
      if (!strecke) return;
      if (Math.hypot(m.x - x, m.z - z) > strecke) setze(0, x, 0, z, w);
      // Die eigene Figur läuft über das Gerät wie im Spiel.
      if (rolle === 'mensch') ablauf.richtung = () => wohin; else runde.handeln(1, { art: 'laufen', ...wohin, springen: false, folge: welt.takt + 1 });
    };
  },
  // Unter dem Haus, an der großen Kreuzung; ein zweiter ist auch dort unten.
  tunnel: () => { istDa(31, 30); setze(0, 34.2, -TIEFE, 24.4, -2.2); setze(1, 37, -TIEFE, 21.4); },
  tunnellang: () => { istDa(31, 30); setze(0, 33, -TIEFE, 41.5, Math.PI / 2); return () => { runde.handeln(1, { art: 'laufen', x: 1, z: welt.menschen[0]!.x < 43 ? 0.12 : -0.13, springen: false, folge: welt.takt + 1 }); if (welt.menschen[0]!.x > 60) setze(0, 33, -TIEFE, 41.5, Math.PI / 2); }; },
  tunnelhorchen: () => { istDa(40, 30); setze(0, 34.2, -TIEFE, 24.4, -2.2); setze(1, 45, -TIEFE, 28); return alle(5, () => { runde.handeln(0, { art: 'horchen' }); }); },
  loch: () => { const { nr } = DURCHGAENGE[Math.round(zahl('nr', 4))]!, l = { nr, ...LOECHER[nr]! }; istDa(l.x + 9, l.z + 4); const p = ankunft(DURCHGAENGE[l.nr]!, true); setze(0, p.x, 0, p.z, Math.PI); },
  // Im Labyrinth im Kleiderschrank, im Fach (spalte, reihe); das Alien greift daneben hinein.
  schrank: () => { const p = fachMitte(zahl('spalte', 2), zahl('reihe', 1)); istDa(zahl('ax', 26.8), zahl('az', 11)); setze(0, p.x, 0, p.z, zahl('winkel', Math.PI)); setze(1, 28.2, 0, 14); },
  // Im Labyrinth unter dem Riesenbett, im Fach (spalte, reihe).
  bett: () => { const p = bettfach(zahl('spalte', 4), zahl('reihe', 2)); istDa(zahl('ax', 15), zahl('az', 8)); setze(0, p.x, 0, p.z, zahl('winkel', Math.PI)); setze(1, 14, 0, 14); },
  // Vor einer Öffnung der Rohre (`nr`, `weit` davor), das Alien bei `ax`, `az`. Mit `hinein=1` läuft er hinein.
  rohreingang: () => {
    const l = ROHRLOECHER[Math.round(zahl('nr', 1))]!, weit = zahl('weit', 3), seite = zahl('seite', 0);
    istDa(zahl('ax', 34), zahl('az', 34)); setze(0, l.x + l.nx * weit + l.nz * seite, 0, l.z + l.nz * weit - l.nx * seite, Math.atan2(-l.nx, -l.nz) + zahl('winkel', 0));
    return wahl.has('hinein') ? () => { const f = welt.menschen[0]!; runde.handeln(1, f.y < -1 ? { art: 'laufen', x: 0, z: 0, springen: false, folge: welt.takt + 1 } : { art: 'laufen', x: -l.nx, z: -l.nz, springen: false, folge: welt.takt + 1 }); } : undefined;
  },
  // In den Rohren bei `x`, `z`, ein zweiter bei `x2`, `z2`; das Alien bei `ax`, `az`, mit `horcht=1` horcht es alle fünf Sekunden.
  rohr: () => {
    istDa(zahl('ax', 31), zahl('az', 30)); setze(0, zahl('x', 34), ROHREBENE, zahl('z', 23), zahl('winkel', -1.2)); setze(1, zahl('x2', 36.5), ROHREBENE, zahl('z2', 23));
    return wahl.has('horcht') ? alle(5, () => { runde.handeln(0, { art: 'horchen' }); }) : undefined;
  },
  // Irgendwo: `x`, `y`, `z` und `winkel`, das Alien bei `ax`, `az`. Ohne Angabe hinter der Fernsehbank.
  ort: () => { istDa(zahl('ax', 11), zahl('az', 37.6)); setze(0, zahl('x', 11), zahl('y', 0), zahl('z', 45.4), zahl('winkel', Math.PI)); setze(1, 18.6, 0, 30.6); },
  tisch: () => { istDa(46, 36); setze(0, 55.6, 0, 33.5, 0); },
  busch: () => { istDa(30, 28); setze(0, 22.6, 0, 28.4, 0); },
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
  // Unten im Holzstollen vor der Erdwand; `auf`: so viele Schlösser sind schon auf, `offen=1`: ganz durch.
  graben: () => { const d = gang('grabung'), auf = zahl('auf', 0); istDa(20, 10); alleDa(); oeffne(d.nr, auf); if (wahl.has('offen')) welt.durchgaenge[d.nr]!.zustand = 'offen'; setze(0, d.a.x - zahl('weit', 0.6), d.a.y, d.a.z, Math.PI / 2); return wahl.has('offen') || wahl.has('still') ? undefined : tutImmer(); },
  // Fünf Meter vor einem Ausgang, in jedem Zustand, den er haben kann.
  ausgang: () => {
    const d = gang((wahl.get('art') ?? 'mauerloch') as AusgangArt), stand = wahl.get('stand') ?? 'frage', weit = zahl('weit', 5), { a } = d, quer = d.b.x - a.x, dx = Math.abs(quer) > 1 ? -Math.sign(quer) : 0;
    istDa(34, a.z < 24 ? 40 : 8);
    for (const e of AUSGAENGE) Object.assign(welt.durchgaenge[e.nr]!, { zustand: 'zu', entdeckt: true, farbe: null, drin: false });
    welt.werkzeuge.length = 0;
    if (stand === 'bereit' || stand === 'offen') oeffne(d.nr);
    if (stand === 'offen') welt.durchgaenge[d.nr]!.zustand = 'offen';
    if (stand === 'gefunden') Object.assign(welt.durchgaenge[d.nr]!, { zustand: 'verriegelt', farbe: farbeFuer(d.nr) });
    // Im Wildgarten führt nicht jeder Weg gerade davor: einmal auf dem Ast, einmal hinter dem Mäher, einmal vom Steg aus.
    const wild = ({ eichhorn: [8.7, 11.1, 78.97, 1.37], maeher: [28.4, 0, 70.6, -0.08], papierboot: [19.6, 0, 79.6, -0.5], wurmloch: wahl.has('oben') ? [57.05, 2.4, 50.77, 0] : [57.3, 0, 48, 0] } as Record<string, readonly [number, number, number, number]>)[d.art];
    if (wild) setze(0, ...wild); else setze(0, a.x + dx * weit, 0, a.z + (dx ? 0 : weit), dx ? (dx < 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI);
    return () => { if (stand === 'frage') welt.durchgaenge[d.nr]!.entdeckt = false; };
  },
  // Am Damm, die Kurbel steckt schon; gekurbelt wird mit dem Finger im Ring oder auf dem Knopf.
  kurbeln: () => { const d = gang('papierboot'), s = welt.durchgaenge[d.nr]!; istDa(34, 8); alleDa(); oeffne(d.nr, s.riegel - 1); s.drin = true; setze(0, d.a.x, 0, d.a.z, 0); return tutImmer(); },
  // Am Wurmloch hängt der Ring schon; gestellt wird er mit dem Finger am Ring oder auf der Karte.
  marken: () => { const d = gang('wurmloch'), s = welt.durchgaenge[d.nr]!; istDa(34, 8); alleDa(); oeffne(d.nr, s.riegel - 1); s.drin = true; setze(0, d.a.x, d.a.y, d.a.z, 0); return tutImmer(); },
  // Durch einen Ausgang hinaus, immer wieder.
  // Sofort der Film auf der Kreatur: art=fenster|torloch|mauerloch|oberlicht, alles andere ist der allgemeine Anfang.
  momofilm: () => {
    istDa(34, 30); setze(0, 30, 0, 34, 0);
    // Gemeldet wird sonst nur aus den Regeln heraus; hier soll es ohne den Ritt dorthin gehen.
    const melde = (e: EreignisInhalt): void => (runde as unknown as { melde: (e: EreignisInhalt) => void }).melde(e), ab = welt.takt + Math.round(zahl('nach', 1.5) * TAKT), art = wahl.get('art'), a = RITTAUSGAENGE.find((r) => r.art === art), d = DURCHGAENGE.find((e) => e.art === art);
    if (art === 'torloch') welt.flieger.loch = welt.zeit;
    if (d) welt.durchgaenge[d.nr]!.zustand = 'offen';
    return () => {
      if (welt.takt < ab || welt.menschen[0]!.ort !== 'haus') return;
      if (!a && d) melde({ art: 'ausbruch', mensch: 0, durchgang: d.nr, ...d.b });
      entkommen({ melde: (e: EreignisInhalt) => melde(e.art === 'entkommen' ? { ...e, mitMomo: true } : e) }, welt.menschen[0]!, a ? rittTor(a.nr) : 0);
    };
  },
  hinaus: () => { const d = gang((wahl.get('art') ?? 'mauerloch') as AusgangArt); istDa(34, d.a.z < 24 ? 40 : 8); alleDa(); welt.durchgaenge[d.nr]!.zustand = 'offen'; setze(0, d.a.x, d.a.y, d.a.z, 0); return gehtHindurch(d.nr); },
  // Alle Werkzeuge nebeneinander auf dem Boden, so nah, dass man sie sieht und nicht aufhebt.
  werkzeuge: () => {
    istDa(54, 34); setze(0, 40.6, 0, 42, Math.PI); welt.werkzeuge.length = 0;
    for (const [i, art] of Object.values(WERKZEUG_FUER).entries()) welt.werkzeuge.push({ art, farbe: (i === 7 ? 3 : i % 3) as Ausgangfarbe, x: 36.4 + (i % 4) * 2.6, y: 0, z: 38.6 - 2.2 * Math.floor(i / 4), gesehen: true, da: false });
  },
  // Geht immer wieder durch den Durchgang `nr`, mit `rueck=1` andersherum; `kartonweg` nimmt stattdessen den Weg 0..4 aus dem Schuhkarton.
  hindurch: () => {
    const weg = wahl.get('kartonweg'), d = weg === null ? DURCHGAENGE[zahl('nr', 0)]! : KARTONWEGE[Number(weg)]!, rueck = wahl.get('rueck') === '1', von = rueck ? d.b : ankunft(d, true);
    if (weg !== null) oeffneKartonweg(Number(weg)); else Object.assign(welt.durchgaenge[d.nr]!, { zustand: 'offen' });
    istDa(d.a.x + 14, d.a.z + 6); setze(0, von.x, von.y, von.z);
    return () => { const f = welt.menschen[0]!; if (!f.gang || f.gang.rest < 0.06) { f.gang = null; setze(0, von.x, von.y, von.z); beginneGang(f, d.nr, rueck); } };
  },
  kriechen: () => { istDa(26, 20); setze(0, DURCHGAENGE[0]!.a.x, 0, DURCHGAENGE[0]!.a.z, Math.PI); return gehtHindurch(0); },
  mauseloch: () => { istDa(28, 36); setze(0, 32.4, 0, 43, Math.PI / 2); setze(1, 34, 0, 43); },
  // Vor der Hand; im Wechsel schwebt sie, holt aus und greift daneben.
  hand: () => {
    istDa(19, 40);
    setze(0, 16.6, 0, 40.4, 1.9); setze(1, 20.6, 0, 42, -2.2);
    return alle(3, () => { if (rolle === 'mensch') { handUeber(19, 40); greift(zahl('gx', 18.6), zahl('gz', 40.6)); } });
  },
  // Es hebt die Bank, unter der jemand sitzt, trägt ihn ein Stück und stellt ihn ab.
  heben: () => {
    const tisch = DINGE.find((d) => d.art === 'bank')!.nr;
    istDa(54, 34);
    setze(0, 55.6, 0, 33.5, 0);
    return alle(3.5, (nr) => { if (rolle === 'mensch') greift(...(nr % 2 ? [51, 33] as const : [welt.dinge[tisch]!.x, welt.dinge[tisch]!.z] as const)); });
  },
  wehen: () => { istDa(24, 27); setze(0, 22.6, 0, 28.4, 0); return alle(3, () => { if (rolle === 'mensch') greift(22.6, 28.4); }); },
  // Es schlägt alle vier Sekunden zu, einmal neben die Figur und einmal auf Tisch oder Hocker.
  schlag: () => {
    istDa(15, 40);
    setze(0, 18.6, 0, 40.6, -1.2); setze(1, 16.4, 0, 42.6, 0);
    return alle(4, (nr) => { const ziel = [{ x: 16, z: 40 }, { x: 15.8, z: 38.4 }, { x: 14.8, z: 41.6 }, { x: 12, z: 38.6 }][nr % 4]!; Object.assign(welt.alien.hand, ziel); handUeber(ziel.x, ziel.z); runde.handeln(0, { art: 'schlag' }); });
  },
  liegt: () => { istDa(16, 40); setze(0, 18, 0, 40.4, -1.2); return () => { const m = welt.menschen[0]!; if (m.liegt < 0.4) wirfUm(m, { x: 16, z: 40 }, 0.6); }; },
  // Es schleudert ihn quer durch den Flur, vier Sekunden nach dem Anfang und dann alle elf. `tippt`: So oft je Sekunde drückt er, um wieder hochzukommen; `fremd=1`: Es schleudert einen anderen, und der reißt einen mit um.
  wurf: () => {
    const wer = wahl.get('fremd') === '1' ? 1 : 0, m = welt.menschen[wer]!, a = welt.alien, tippt = zahl('tippt', 0);
    let packt = welt.zeit + 3, wirft = Infinity, druck = 0;
    istDa(46, 16); setze(wer, 46, 0, 16); if (wer) setze(0, 50, 0, 7, -0.4);
    return () => {
      if (welt.zeit >= packt) {
        packt += 11; wirft = welt.zeit + 1;
        Object.assign(a, { traegt: { id: m.id, seit: welt.zeit } }); Object.assign(a.hand, { x: 46, z: 16 }); handUeber(46, 16); m.zustand = 'zappelt';
      }
      // Es wirft dorthin, wohin die Hand will.
      if (welt.zeit >= wirft - 0.4) handUeber(46, 8);
      if (welt.zeit >= wirft) { wirft = Infinity; bereit(); runde.handeln(0, { art: 'werfen' }); }
      // Er liegt da, und das Alien sieht ihm zu.
      if (rolle === 'alien' && m.aufrappeln && m.y < 0.1) handUeber(m.x + 3, m.z + 4);
      if (!tippt || !m.aufrappeln || welt.zeit < druck) return;
      druck = welt.zeit + 1 / tippt;
      // Die eigene Figur drückt über das Gerät, damit Knopf und Ring mitgehen.
      if (rolle === 'mensch' && !wer) ablauf.ziehe(); else runde.handeln(m.sitz, { art: 'zappeln', um: welt.zeit });
    };
  },
  // Es wirft ihn gegen eine Wand, eine Sekunde nach dem Anfang und dann alle neun. `wand`: welche; `fremd=1`: Es wirft einen anderen, und man steht daneben.
  klebt: () => {
    const [x, z, dx, dz] = KLEBEPLATZ[wahl.get('wand') ?? 'kueche'] ?? KLEBEPLATZ.kueche!, wer = wahl.get('fremd') === '1' ? 1 : 0, m = welt.menschen[wer]!, a = welt.alien;
    let packt = welt.zeit + zahl('ab', 1.2), wirft = Infinity;
    istDa(x, z); setze(wer, x, 0, z); if (wer) setze(0, 27, 0, 34);
    return () => {
      // Neben dem Karton zielt die Hand immer hinein: An dessen Wand fliegt er hier ohne sie.
      if (welt.zeit >= packt && wahl.get('wand') === 'karton') { packt += 9; setze(wer, x, 1.2, z); schleudere(m, { x: dx * 11, y: 3, z: dz * 11 }, WURF.liegen); m.wurf = true; }
      if (welt.zeit >= packt) {
        packt += 9; wirft = welt.zeit + 0.8;
        Object.assign(a, { traegt: { id: m.id, seit: welt.zeit } }); Object.assign(a.hand, { x, z }); handUeber(x, z); m.zustand = 'zappelt';
      }
      if (welt.zeit >= wirft - 0.15) handUeber(x + dx * 8, z + dz * 8);
      // Wer danebensteht, kommt erst jetzt dazu: Vorher zielte es auf ihn.
      if (welt.zeit >= wirft) { wirft = Infinity; bereit(); runde.handeln(0, { art: 'werfen' }); if (wer) setze(0, x + dz * 1.6 - dx, 0, z + dx * 1.6 - dz, Math.atan2(dx - dz * 0.5, dz - dx * 0.5)); }
      // Danach schaut es daneben zu, sonst verdeckte ihn seine eigene Hand.
      if (m.wurf || m.klebt) handUeber(x + 3, z);
    };
  },
  // So sieht das Wohnzimmer nach einer Weile aus.
  truemmer: () => {
    istDa(26, 38);
    setze(0, 19.6, 0, 40, -1.9);
    for (const [x, z] of [[15.8, 38.4], [12, 38.6], [14.6, 28.9], [16.2, 33], [14.8, 41.6], [19, 28.6], [10.3, 29.9], [20.6, 40]] as const) {
      Object.assign(welt.alien, { griff: null, anlauf: null, fehlgriffBis: 0, schlagBis: 0, wehtBis: 0 });
      Object.assign(welt.alien.hand, { x, z }); handUeber(x, z); bereit();
      runde.handeln(0, { art: 'schlag' });
      for (let i = 0; i < TAKT; i++) runde.schritt();
    }
    setze(0, 19.6, 0, 40, -1.9);
    istDa(24, 40);
  },
  dunkel: () => { istDa(20, 29); panne('kabel'); setze(0, 18.4, 0, 31, 1.9); },
  rauch: () => { istDa(50, 34); panne('suppe'); setze(0, 47, 0, 38, 1.9); },
  // Es läuft zwischen zwei Zimmern hin und her.
  kommt: () => { istDa(26, 28); setze(0, 21, 0, 29, 0.4); return () => { if (rolle === 'mensch') { const t = welt.zeit % 16; if (t < 8) handUeber(40, 34); else handUeber(27, 28); } }; },
  // Es geistert durch die Mauer zwischen Schlafzimmer und Flur, hin und her: erst die Hand, dann der Körper. Der Mensch steht davor.
  geist: () => { istDa(24, 19); setze(0, 50, 0, 15, -1.35); const ab = welt.zeit; return () => { if (rolle === 'mensch') handUeber((welt.zeit - ab) % 8 < 4 ? 43 : 24, 19); }; },
  // In der Hand, mitten im Zimmer. `gut`: So oft saß es schon.
  zappeln: () => {
    istDa(18, 36); const m = welt.menschen[0]!, a = welt.alien; setze(0, 18, 0, 36); setze(1, 21, 0, 38);
    a.traegt = { id: m.id, seit: welt.zeit }; m.zustand = 'zappelt'; let da = false;
    return () => { if (da || !a.traegt) return; da = welt.zeit - a.traegt.seit > 0.3; if (da) m.zappeln = zahl('gut', 2) / TRAGEN.treffer; };
  },
  weit: () => { istDa(30, 30); setze(0, 26, 0, 32); setze(1, 40, 0, 34); setze(2, 50, 0, 12); },
  // Ein Mensch in der Hand, einer im Schuhkarton, alles offen: mehr bewegt sich nie zugleich.
  voll: () => {
    istDa(18, 38);
    setze(0, 18.6, 0, 35);
    const m = welt.menschen[1], a = welt.alien;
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
  // Drei sind eine Weile kreuz und quer durch den Flur gelaufen.
  spuren: () => {
    istDa(48, 17);
    setze(0, 44, 0, 16); setze(1, 46, 0, 13); setze(2, 51, 0, 15);
    const laeufer = [laeuftUm(46, 15, 3.4), laeuftUm(48, 14, 2.6, 1), laeuftUm(50, 15, 3, 2)];
    for (let i = 0; i < 12 * TAKT; i++) { for (const l of laeufer) l(); runde.schritt(); }
    return () => { for (const l of laeufer) l(); };
  },
  // Im Lasernetz: vom Bad her (`hin=1`) oder zurück (`hin=-1`), ab Platz `platz`. `druck`: gut (immer nur eine Ebene), genau (immer zwei), daneben, nie. `fremd=1`: ein anderer, und man selbst schaut zu.
  lasernetz: () => {
    istDa(50, 4); alleDa();
    const hin = wahl.get('hin') === '-1' ? -1 : 1, druck = wahl.get('druck') ?? 'gut', platz = zahl('platz', hin > 0 ? 0 : 5), vorn = platz === (hin > 0 ? 0 : 5), wer = wahl.get('fremd') === '1' ? 1 : 0;
    setze(wer, platzX(platz) - (vorn ? hin * zahl('davor', 0.6) : 0.02), 0, NETZMITTE, (hin * Math.PI) / 2);
    if (wer) setze(0, platzX(platz) - hin * 1.9, 0, NETZMITTE, (hin * Math.PI) / 2);
    const reif = (n: Netzgang): boolean => { const d = netzabstand(n.seit + DT, n.folge); return n.lage === 'steht' && (druck === 'genau' ? d > -0.11 && d < -0.04 : druck === 'daneben' ? d < -0.19 && d > -0.26 && n.seit > 0.1 : druck === 'gut' && d > -0.06 && d < 0.001); };
    return () => {
      const f = wer ? welt.menschen[wer]!.netz : ablauf.vorhersage.stand?.netz;
      if (wer) { runde.handeln(wer + 1, { art: 'laufen', x: hin, z: 0, springen: false, zieht: !!f && reif(f), folge: welt.takt + 1 }); return; }
      ablauf.richtung = () => ({ x: hin, z: 0 });
      if (f && reif(f)) ablauf.ziehe();
    };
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
  // Der große Farbeimer; `stand`: rohr (an der Abzweigung), brett (daneben), los (`seit` Sekunden nach dem Druck; `seit=-1`: er drückt nach einer Sekunde selbst). Das Alien hält
  // die Hand bei `ax`, `az`. `spuren=1`: Der Zweite läuft unten durch die Farbe.
  eimer: () => {
    const stand = wahl.get('stand') ?? 'brett', seit = zahl('seit', -1);
    istDa(zahl('ax', 80), zahl('az', 44));
    if (stand === 'rohr') { setze(0, zahl('x', 68.6), ROHREBENE, zahl('z', EIMERROHR.z + 1), zahl('winkel', Math.PI)); setze(1, 80, 0, 37.3); return; }
    setze(0, zahl('x', KIPPPLATZ.x), zahl('y', KIPPPLATZ.y), zahl('z', KIPPPLATZ.z), zahl('winkel', KIPPPLATZ.winkel));
    setze(1, zahl('x2', 79), 0, zahl('z2', 38.3), 2 + Math.PI / 2);
    if (stand === 'los' && seit >= 0) welt.eimer = { lage: 'kippt', seit: welt.zeit - seit, mal: zahl('mal', 1) };
    const da = welt.zeit;
    return () => {
      if (stand === 'los' && seit < 0 && welt.zeit - da > 1 && welt.eimer.lage === 'steht') runde.handeln(1, { art: 'tun' });
      if (wahl.has('spuren')) { const g = welt.menschen[1]!, hin = g.z > 35.3 || (Math.cos(g.winkel) < 0 && g.z > 27.3); runde.handeln(2, { art: 'laufen', x: (76.1 - g.x) * 0.5, z: hin ? -1 : 1, springen: false, folge: welt.takt + 1 }); }
    };
  },
  // Der Weg durch die Luft; `stand`: kaefig (`auf` Schlösser sind schon auf), offen, zielt, seil (`y`), brett, flug (dazu `x`, `y`, `z`, `winkel`), rohr, steigbrett.
  // `loch=1`: Der Fehlstart ist lange her. `gummi=1`: Das Alien hat das Loch verstopft. `start=s`: Er beginnt erst in so vielen Sekunden.
  flieger: () => {
    const stand = wahl.get('stand') ?? 'kaefig', d = welt.durchgaenge[FLIEGERWEG.nr]!, f = welt.menschen[0]!;
    istDa(zahl('ax', 30), zahl('az', 20)); alleDa();
    Object.assign(d, { zustand: stand === 'kaefig' ? 'verriegelt' : 'offen', auf: zahl('auf', 0) });
    if (['seil', 'brett', 'flug'].includes(stand) || wahl.has('seil')) welt.flieger.seil = welt.zeit - 9;
    if (wahl.has('loch')) Object.assign(welt.flieger, { fehlstarts: 2, start: welt.zeit - 60, loch: welt.zeit - 57 });
    if (wahl.has('gummi')) welt.flieger.gummi = welt.zeit - 9;
    if (wahl.has('start')) Object.assign(welt.flieger, { fehlstarts: 2, start: welt.zeit + zahl('start', 1) });
    setze(0, zahl('x', KANONENPLATZ.x), zahl('y', 0), zahl('z', KANONENPLATZ.z), zahl('winkel', 0)); setze(1, 83, 0, 40.3, 2 + Math.PI / 2);
    if (stand === 'brett') setze(0, FLUGBRETT.steig.x + 0.6, FLUGBRETT.y, FLUGBRETT.steig.z, 1.1);
    if (stand === 'steigbrett') setze(0, STEIGBRETT.x, STEIGBRETT.y, STEIGBRETT.z, 0);
    if (stand === 'rohr') setze(0, STEIGROHR.unten.x - 2.2, 0, STEIGROHR.unten.z, Math.PI / 2);
    if (stand === 'zielt') beginneLuftweg(f, neuesZielen(zahl('keim', 5), welt.flieger.gummi !== null), { ...KANONENPLATZ, y: 0 }, 0);
    if (stand === 'seil') beginneLuftweg(f, neuesSeil(zahl('keim', 5)), { x: DECKENRING.x, y: zahl('y', 3), z: DECKENRING.z }, 0);
    if (stand === 'flug') beginneLuftweg(f, neuerFlug(welt.flieger.loch !== null), { x: zahl('x', FLUGZEUGPLATZ.x), y: zahl('y', FLUGZEUGPLATZ.y + 0.4), z: zahl('z', FLUGZEUGPLATZ.z) }, zahl('winkel', FLUGZEUGPLATZ.winkel));
    if (wahl.has('sx') || wahl.has('sz')) return () => { if (rolle === 'mensch') ablauf.richtung = () => ({ x: zahl('sx', 0), z: zahl('sz', 0) }); };
  },
  // Oben auf den Möbeln, `nr`: 0 Esstisch, 1 darunter, 2 am Tischbein hinauf, 3 Arbeitsplatte am Fenster, 4 Sofa, 5 Bett, 6 Stuhl, 7 Kommode, 8 Couchtisch, 9 Fernsehbank, 10 Schuhregal.
  oben: () => {
    const nr = Math.round(zahl('nr', 0)), [x, y, z, winkel] = ([[55.8, 6, 38.6, 2.4], [55.8, 0, 38.6, 2.4], [43.9, 0, 30.2, Math.PI / 2], [65.4, 5.5, 27.6, 1.2], [12.6, 3.2, 26.6, 0.4], [7, 3.2, 7.4, 0.8], [51.2, 3.4, 43.4, Math.PI], [65.2, 5.5, 11, -1.4], [12, 3, 33.2, 0.6], [8, 2.6, 44, 2.6], [57.6, 3.4, 2.2, 0.4]] as const)[nr] ?? [55.8, 6, 38.6, 0];
    istDa(x - 3, z + 2); setze(0, x, y, z, winkel); setze(1, x + (nr === 2 ? -4 : 1.6), nr === 2 ? 0 : y, z + 1.2);
    if (nr === 3) oeffne(gang('fenster').nr);
    if (nr === 2) return () => { if (welt.menschen[0]!.y > 5.9) setze(0, x, y, z, winkel); if (rolle === 'mensch') ablauf.richtung = () => ({ x: 1, z: 0 }); else runde.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false, folge: welt.takt + 1 }); };
  },
  // Einer läuft immer wieder über denselben Krachmacher.
  krach: () => {
    const m = KRACHMACHER[Math.round(zahl('nr', KRACHMACHER.findIndex((k) => k.art === 'ente')))]!;
    istDa(m.x + 14 > 60 ? m.x - 14 : m.x + 14, m.z); setze(0, m.x - 2, 0, m.z, Math.PI / 2);
    return () => { if (Math.abs(welt.menschen[0]!.x - m.x) > 2.4) setze(0, m.x - 2.2, 0, m.z, Math.PI / 2); runde.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false, folge: welt.takt + 1 }); };
  },
  // Vor einer Sabotage, `nr` wie in STREICHE. Mit `los=1` drückt er sofort; `fremd=1`: Ein anderer tut es, und man sieht zu. `pause=1`: Sie geht noch nicht, der Knopf zählt. `zweites=1` (Motor): Einmal lief er schon, also startet das Schiff.
  streich: () => {
    const s = STREICHE[Math.round(zahl('nr', 0))]!, wer = wahl.get('fremd') === '1' ? 1 : 0;
    if (wahl.get('zweites') === '1') welt.flieger.fehlstarts = 1;
    istDa(s.nr === 0 ? 48 : 10, s.nr === 0 ? 40 : 8); setze(wer, s.x, s.y, s.z, s.winkel); if (wer) setze(0, s.x + zahl('dx', 5), 0, s.z + zahl('dz', 3), -2.2);
    // Gleich zu Beginn geht noch keine.
    if (wahl.get('pause') !== '1') welt.zeit += PANNE.ruhe;
    return () => { if (wahl.get('los') === '1' && welt.streiche.length === 0) runde.handeln(wer + 1, { art: 'tun' }); };
  },
  // Die Inkursion, zum Aufnehmen: Als Mensch steht man am Hebel und zieht ihn nach `nach` Sekunden; als Alien ist schon alles kaputt, und man dreht die Zeit zurück.
  inkursion: () => {
    const s = STREICHE.find((e) => e.spiel === 'planet')!, ab = welt.zeit + zahl('nach', 2);
    if (rolle === 'alien') {
      istDa(STATIONEN.planet.x, STATIONEN.planet.z); panne('planet'); setze(0, 26.6, 0, 28);
      let geht = false;
      // Erst zusehen, wie es brodelt, dann beginnt das Reparieren von selbst.
      return () => { if (!geht && welt.zeit >= ab) geht = runde.handeln(0, { art: 'reparieren', spiel: 'planet' }); };
    }
    istDa(10, 8); setze(0, s.x, s.y, s.z, s.winkel); setze(1, s.x + 4, 0, s.z + 3, -2.2);
    welt.zeit += PANNE.ruhe;
    let gezogen = false;
    return () => { if (!gezogen && welt.zeit >= ab + PANNE.ruhe) gezogen = runde.handeln(1, { art: 'tun' }); };
  },
  // Das Licht ist aus: Der Pfeil zeigt den Weg zum Schalter. Bei `davor` ist die Hand schon dort.
  station: () => { istDa(33, 40); panne('schalter'); setze(0, 26.6, 0, 28); },
  davor: () => { const art = spielWahl() ?? STREICHE[Math.round(zahl('nr', 0))]!.spiel ?? 'teller'; istDa(STATIONEN[art].x + zahl('dx', 0), STATIONEN[art].z + zahl('dz', 0)); panne(art); setze(0, 26.6, 0, 28); },
  // Einer wurde behalten und sitzt im Einmachglas (`alle=1`: alle anderen auch); mit `gleich=1` erst nach zwei Sekunden, dann sieht man ihn hineinfallen. Bei `selbstraus` ist man es selbst und schaut danach zu; mit `nach=<Sekunden>` erst dann.
  raus: () => {
    const ab = welt.zeit + (wahl.get('gleich') === '1' ? 2 : 0), wen = wahl.get('alle') === '1' ? welt.menschen.slice(1) : [welt.menschen[1]!], tu = (): void => { if (welt.zeit >= ab) for (const m of wen) Object.assign(m, { ort: 'raus', faenge: 3 }); };
    istDa(zahl('ax', 24), zahl('az', 27)); setze(0, zahl('x', 12), zahl('y', 0), zahl('z', 38.5), zahl('w', Math.PI)); tu();
    return tu;
  },
  selbstraus: () => {
    const ab = welt.zeit + (wahl.get('gleich') === '1' ? 2 : zahl('nach', 0));
    istDa(24, 27); setze(1, 13, 0, 38, Math.PI); setze(0, 34, 0, 30, 1);
    return () => { if (welt.zeit >= ab) Object.assign(welt.menschen[0]!, { ort: 'raus', faenge: 3 }); };
  },
  waffe: () => {
    const { nr, art, a } = gang((wahl.get('art') ?? 'klappe') as DurchgangArt), waffe = WAFFE_FUER[art]!, platz = WAFFENPLAETZE[waffe], vor = STATIONEN[waffe], stand = wahl.get('stand') ?? 'liegt', anderer = STATIONEN[waffe === 'schweiss' ? 'magnet' : 'schweiss'];
    alleDa(); welt.durchgaenge[nr]!.zustand = 'offen'; if (nr === FLIEGERWEG.nr) Object.assign(welt.flieger, { seil: welt.zeit - 9, fehlstarts: 2, start: welt.zeit - 60, loch: welt.zeit - 57 }); if (stand === 'falsch') welt.durchgaenge[gang(waffe === 'schweiss' ? 'klappe' : 'gitter').nr]!.zustand = 'offen';
    istDa(); runde.schritt();
    const wo = stand === 'liegt' ? { x: platz.x + zahl('dx', 2), z: platz.z + zahl('dz', -2) } : stand === 'hand' ? { x: zahl('ax', 30), z: zahl('az', 38) } : stand === 'falsch' ? anderer : vor;
    istDa(wo.x, wo.z);
    const w = welt.waffen.find((e) => e.art === waffe)!;
    if (stand !== 'liegt') { Object.assign(w, { lage: 'hand', seit: welt.zeit - 2 }); welt.alien.waffe = { art: waffe, seit: welt.zeit - 2 }; }
    setze(0, zahl('x', stand === 'liegt' ? platz.x + 3 : a.x + (a.x > 60 ? -5 : a.x < 6 ? 5 : 2.5)), 0, zahl('z', stand === 'liegt' ? platz.z - 3 : a.z + (a.z < 6 ? 5 : 2.5)), zahl('winkel', Math.PI)); setze(1, 23.4, 0, 33.8, 1); setze(2, 26.8, 0, 35.8, -2);
    if (stand === 'spielt') runde.handeln(0, { art: 'zumachen' });
  },
  // Etwas ist kaputt und das Alien geht hin; ab da laufen alle drei Stufen von selbst.
  pflicht: () => { const art = spielWahl() ?? 'kabel', ort = STATIONEN[art]; istDa(ort.x, ort.z); panne(art); setze(0, 44, 0, 14, 1.9); runde.handeln(0, { art: 'reparieren', spiel: art }); },
};
if (wahl.get('offen') === '1') for (const d of welt.durchgaenge) { d.zustand = 'offen'; d.entdeckt = true; }
const fuehren = LAGEN[lage]?.() ?? (() => undefined);
if (wahl.has('rest')) welt.uhr.dauer = welt.zeit + zahl('rest', 45);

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
  if (steht) { faellig = jetzt; return; }
  if (jetzt - faellig > 1000) faellig = jetzt;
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

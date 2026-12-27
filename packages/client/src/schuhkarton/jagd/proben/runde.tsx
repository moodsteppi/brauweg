/**
 * Eine Runde Fangjagd ohne Server, zum Spielen, Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..3   guete=hoch|niedrig   startwert=<Zahl>
 *   lage=start|loch|spiel|eingang|kueche|werk|wohn|garten|tisch|busch|schnee|farbe|kasten|klappe|fenster|luke|gitter|kriechen|
 *        hand|heben|wehen|glas|weit|voll|pflicht   stellt eine Szene; `weit` ist die Übersicht des Alien, `voll` das teuerste Bild
 *   offen=1              alle Durchgänge stehen offen
 *   nurbild=1            ohne Anzeige und Eingabe, zum Ansehen des Hauses
 *   ab=<Sekunden>        so weit vorspulen
 *   verzug=<ms>          Weg zum Server und zurück, je Richtung      verlust=<Prozent> davon verspätet
 * Auf `window.probe` liegen Runde, Ablauf und Szene, zum Beispiel für `probe.szene.messung`.
 */
import { createRoot } from 'react-dom/client';

import { beginneGang, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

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
const menschen = Math.max(1, Math.min(3, Math.round(zahl('menschen', 3))));
const verzug = Math.max(0, zahl('verzug', 0)), verlust = zahl('verlust', 0) / 100;

const runde = new Runde({
  startwert: zahl('startwert', 7),
  sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot: false }))],
});
const sitz = rolle === 'alien' ? 0 : 1, { welt } = runde;
for (let i = zahl('ab', 0) * TAKT; i > 0; i--) runde.schritt();
const setze = (nr: number, x: number, y: number, z: number, winkel = Math.PI): void => { const m = welt.menschen[nr]; if (m) Object.assign(m, neueLauffigur({ x, y, z }, winkel)); };

/** Wer hier hindurchgeht, tut es immer wieder: Kurz vor dem Ende fängt der Gang von vorn an. */
const gehtHindurch = (nr: number): (() => void) => () => {
  const f = welt.menschen[0]!;
  if (!f.gang || f.gang.rest < 0.12) { f.gang = null; beginneGang(f, nr, false); }
};
/** Die Hand über einen Punkt; dort bleibt sie auch, wenn ein Computergegner etwas anderes will. */
const handUeber = (x: number, z: number): void => { Object.assign(welt.alien.handZiel, { x, z }); };

/** Das Alien sitzt da und hat gerade nichts zu tun; sonst wäre es in den ersten Sekunden jeder Runde fort. */
const sitzt = (): void => { welt.alien.pflicht = null; handUeber(24, 15.5); };
const oeffne = (nr: number, auf = 0): void => { Object.assign(welt.durchgaenge[nr]!, { zustand: 'verriegelt', auf }); for (const k of welt.kaesten) if (k.zustand === 'zu') k.zustand = 'offen'; welt.schluessel.da = welt.schluessel.noetig; };
/** Drückt in jeder Sekunde einmal „Tun“, bis etwas daraus wird. */
const tutImmer = (): (() => void) => () => { if (welt.takt % TAKT === 0 && !welt.menschen[0]!.tutAn) runde.handeln(1, { art: 'tun' }); };
/** Läuft im Kreis, damit Spuren entstehen. */
const laeuftUm = (x: number, z: number, r: number): (() => void) => () => {
  const w = welt.zeit * 0.9;
  runde.handeln(1, { art: 'laufen', x: Math.cos(w), z: -Math.sin(w), springen: false, folge: welt.takt + 1 });
  const m = welt.menschen[0]!;
  if (Math.hypot(m.x - x, m.z - z) > r + 2) Object.assign(m, { x, z: z + r });
};

/** Szenen zum Hinstellen. Jede gibt zurück, was in jedem Takt nachgeführt werden muss. */
const LAGEN: Record<string, () => (() => void) | void> = {
  start: () => { sitzt(); setze(0, 5.4, 0, 26, Math.PI / 2); setze(1, 3.2, 0, 25, 1); setze(2, 4, 0, 27.6); },
  loch: () => { sitzt(); setze(0, 3, 0, 23.4, Math.PI); },
  spiel: () => { sitzt(); setze(0, 6.6, 0, 11.6, -2.4); setze(1, 11, 0, 9.6); },
  eingang: () => { sitzt(); setze(0, 20.4, 0, 6, Math.PI); setze(1, 16, 0, 5.4); },
  kueche: () => { sitzt(); setze(0, 36, 0, 10.4, 2.6); setze(1, 40.4, 0, 6.6); },
  werk: () => { sitzt(); setze(0, 18, 0, 16.6, 1.9); setze(1, 22, 0, 24.6); },
  wohn: () => { sitzt(); setze(0, 34.6, 0, 22, 1.4); setze(1, 42.4, 0, 16.4); },
  garten: () => { sitzt(); setze(0, 22, 0, -2, 0.4); },
  tisch: () => { sitzt(); setze(0, 33.2, 0, 5.6, 0); handUeber(37, 9); },
  busch: () => { sitzt(); setze(0, 14.2, 0, 18.2, 0); },
  schnee: () => { sitzt(); setze(0, 41.6, 0, 6.2, 0); return laeuftUm(41.6, 4.9, 1.3); },
  farbe: () => { sitzt(); setze(0, 21.2, 0, 17, 0); return laeuftUm(21.4, 16.4, 1.6); },
  kasten: () => { sitzt(); setze(0, 20.2, 0, 11.9, Math.PI); return tutImmer(); },
  klappe: () => { sitzt(); oeffne(2, 1); setze(0, 20.4, 0, 0.9, Math.PI); return tutImmer(); },
  fenster: () => { sitzt(); oeffne(3); setze(0, 47.4, 1.2, 19, Math.PI / 2); return tutImmer(); },
  luke: () => { sitzt(); oeffne(4); setze(0, 45.4, 0, 3.2, Math.PI); return tutImmer(); },
  gitter: () => { sitzt(); oeffne(5, 2); setze(0, 0.9, 0, 7, -Math.PI / 2); return tutImmer(); },
  kriechen: () => { sitzt(); setze(0, 16, 0, 21.2, Math.PI); return gehtHindurch(1); },
  // Vor der Hand; im Wechsel schwebt sie, holt aus und greift daneben.
  hand: () => {
    sitzt();
    setze(0, 20, 0, 20.6, 1.9); setze(1, 24, 0, 23, -2.2);
    return () => { if (rolle === 'mensch') { handUeber(22.4, 21.6); welt.alien.greift = !welt.alien.pflicht && welt.zeit % 4 > 2; } };
  },
  // Es hebt den Tisch, unter dem jemand sitzt, trägt ihn ein Stück und stellt ihn ab.
  heben: () => {
    sitzt();
    setze(0, 25.2, 0, 18.4, 0);
    return () => { if (rolle === 'mensch') { const t = welt.zeit % 6; handUeber(t < 3.5 ? 25.2 : 28.4, t < 3.5 ? 18.4 : 20.6); welt.alien.greift = t > 1.5 && t < 5; } };
  },
  wehen: () => {
    sitzt();
    setze(0, 23.4, 0, 27.4, 0); handUeber(23.4, 27.4);
    return () => { if (rolle === 'mensch') { handUeber(23.4, 27.4); welt.alien.greift = welt.zeit % 3 > 2; } };
  },
  glas: () => { sitzt(); const m = welt.menschen[0]!, g = welt.glaeser[0]!; g.insassen.push(m.id); Object.assign(m, { zustand: 'im_glas', imGlas: 0, x: g.x, y: 0, z: g.z }); },
  weit: () => { sitzt(); setze(0, 21, 0, 17); setze(1, 26, 0, 12); setze(2, 34, 0, 9); },
  // Ein Mensch in der Hand, einer im Glas, alles offen: mehr hat ein Bild nie zu zeichnen.
  voll: () => {
    sitzt();
    setze(0, 20, 0, 23);
    handUeber(22, 21);
    const m = welt.menschen[1], n = welt.menschen[2], a = welt.alien;
    if (n) { welt.glaeser[0]!.insassen.push(n.id); Object.assign(n, { zustand: 'im_glas', imGlas: 0 }); }
    // Jeden Takt neu gefasst, sonst fiele sie nach ein paar Sekunden wieder herunter.
    a.greift = true;
    if (m) return () => { a.traegt = { id: m.id, seit: welt.zeit }; Object.assign(m, { zustand: 'zappelt', x: a.hand.x, y: a.hand.y, z: a.hand.z }); };
  },
  // Bis zum ersten Ruf vorspulen; ab da laufen alle vier Stufen von selbst.
  pflicht: () => { while (welt.alien.pflicht?.stufe !== 'ruf') runde.schritt(); setze(0, 20, 0, 23, 1.9); handUeber(24, 21); },
};
if (wahl.get('offen') === '1') for (const d of welt.durchgaenge) d.zustand = 'offen';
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

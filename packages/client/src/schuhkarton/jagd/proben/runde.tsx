/**
 * Eine Runde Fangjagd ohne Server, zum Spielen, Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..3   guete=hoch|niedrig   startwert=<Zahl>
 *   lage=start|spalt|loch|kriechen|kinder|flur|kueche|wohn|garten|druecken|hand|glas|weit|voll|pflicht   stellt eine Szene;
 *                        `weit` ist die Übersicht des Alien, `voll` das teuerste Bild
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

/** Szenen zum Hinstellen. Jede gibt zurück, was in jedem Takt nachgeführt werden muss. */
const LAGEN: Record<string, () => (() => void) | void> = {
  start: () => { setze(0, 8.6, 0, 14.4, Math.PI / 2); setze(1, 4, 0, 13, 1); setze(2, 6.4, 0, 16.6); },
  spalt: () => { setze(0, 11.2, 0, 14.6, Math.PI / 2); return gehtHindurch(0); },
  loch: () => { setze(0, 7.4, 0, 9.8, Math.PI); return gehtHindurch(1); },
  kriechen: () => { setze(0, 9.4, 0, 16.8, Math.PI / 2); return gehtHindurch(2); },
  kinder: () => { setze(0, 5.4, 0, 4.4, -2.4); setze(1, 9.6, 0, 3.2); },
  flur: () => { setze(0, 14.4, 0, 11, Math.PI); setze(1, 13.4, 0, 6); },
  kueche: () => { setze(0, 20, 0, 6.6, 2.4); setze(1, 27.4, 0, 4.4); },
  wohn: () => { setze(0, 19.6, 0, 15.6, 1.9); setze(1, 26.6, 0, 12.2); },
  garten: () => { setze(0, 14.2, 0, -1.2, Math.PI); },
  druecken: () => {
    welt.durchgaenge.forEach((d) => { if (d.nr === 3) Object.assign(d, { zustand: 'klemmt', fortschritt: 0.35 }); });
    setze(0, 14.2, 0, 0.75);
    let schon = false;
    return () => { if (!schon) { schon = true; runde.handeln(1, { art: 'tun' }); } };
  },
  // Im Startraum vor der Hand; im Wechsel schwebt sie, holt aus und greift daneben.
  hand: () => {
    setze(0, 3.4, 0, 16.4, 1.9); setze(1, 9.4, 0, 12.4, -2.2);
    handUeber(6.6, 15);
    return () => { if (rolle === 'mensch') { handUeber(6.6, 15); welt.alien.greift = !welt.alien.pflicht && welt.zeit % 4 > 2; } };
  },
  glas: () => { const m = welt.menschen[0]!, g = welt.glaeser[0]!; g.insassen.push(m.id); Object.assign(m, { zustand: 'im_glas', imGlas: 0, x: g.x, y: 0, z: g.z }); },
  weit: () => { setze(0, 8.6, 0, 14.4); setze(1, 14.4, 0, 6.5); setze(2, 22, 0, 8); },
  // Ein Mensch in der Hand, einer im Glas, alles offen: mehr hat ein Bild nie zu zeichnen.
  voll: () => {
    setze(0, 5.4, 0, 16.4);
    handUeber(7.6, 14.2);
    const m = welt.menschen[1], n = welt.menschen[2], a = welt.alien;
    if (n) { welt.glaeser[0]!.insassen.push(n.id); Object.assign(n, { zustand: 'im_glas', imGlas: 0 }); }
    // Jeden Takt neu gefasst, sonst fiele sie nach vier Sekunden wieder herunter.
    a.greift = true;
    if (m) return () => { a.traegt = { id: m.id, seit: welt.zeit }; Object.assign(m, { zustand: 'zappelt', x: a.hand.x, y: a.hand.y, z: a.hand.z }); };
  },
  // Bis zum ersten Ruf vorspulen; ab da laufen alle vier Stufen von selbst.
  pflicht: () => { while (!welt.alien.pflicht) runde.schritt(); setze(0, 3.4, 0, 16.4, 1.9); handUeber(8, 14); },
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

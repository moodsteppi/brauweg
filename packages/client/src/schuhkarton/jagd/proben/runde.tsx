/**
 * Eine Runde Fangjagd ohne Server, zum Spielen, Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..3   guete=hoch|niedrig   startwert=<Zahl>   knoepfe=1 (auch am PC)
 *   lage=e0|klettern|e2|zug|hand|weit|voll|pflicht   stellt eine Szene, `weit` ist die Übersicht des Alien
 *   ab=<Sekunden>        so weit vorspulen
 *   verzug=<ms>          Weg zum Server und zurück, je Richtung      verlust=<Prozent> davon verspätet
 * Auf `window.probe` liegen Runde, Ablauf und Szene, zum Beispiel für `probe.jagd.szene.messung`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { HANDSTART, obersteFlaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, BAUWERKE, TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { ersteGuete, merkeNiedrig } from '../../guete';
import type { Guete } from '../../modelle/schnittstellen';
import { starteJagd, type Jagd } from '../anschluss';
import { JAGDMODELLE } from '../modelle/auswahl';
import { Spielablauf } from '../spielablauf';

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

/** Szenen zum Hinstellen. Jede gibt zurück, was in jedem Takt nachgeführt werden muss. */
const LAGEN: Record<string, () => (() => void) | void> = {
  e0: () => { setze(0, 9, 0, 7.5); setze(1, 11, 0, 5); setze(2, 6.5, 0, 6, 1); },
  klettern: () => {
    setze(0, 3.8, 0, 6, -Math.PI / 2);
    // Auf halber Höhe warten, sonst wäre sie beim Fotografieren schon oben.
    return () => { const m = welt.menschen[0]!; runde.handeln(1, { art: 'laufen', x: m.y < 1.3 ? -1 : 0, z: 0, springen: false }); };
  },
  e2: () => { setze(0, 3.4, 5, 2, Math.PI / 2); setze(1, 11.5, 5, 1.2); setze(2, 2, 0, 7); },
  zug: () => {
    welt.nachschub.zug.bis = 1;
    for (let i = 0; i < 30; i++) runde.schritt();
    const z = welt.nachschub.zug;
    import('@brauweg/schuhkarton-kern/jagd/arena').then(({ gleisOrt }) => { const o = gleisOrt(z.strecke - 0.95); setze(0, o.x, 0.5, o.z, o.winkel); }).catch(() => undefined);
  },
  // Vom linken Steg auf die Hand über dem Boden; im Wechsel schwebt sie, holt aus und greift daneben.
  hand: () => {
    setze(0, 2.4, 2.5, 4.4, 1.05); setze(1, 7.6, 0, 7, -2.2); setze(2, 13, 2.5, 6.5);
    Object.assign(welt.alien.handZiel, { x: 8.2, z: 7.4 });
    return () => { if (rolle === 'mensch') welt.alien.greift = !welt.alien.pflicht && welt.zeit % 4 > 2; };
  },
  weit: () => { setze(0, 9, 0, 7.5); setze(1, 13, 2.5, 6.5); setze(2, 3, 5, 2); },
  // Ein Mensch in der Hand, einer im Glas, sechs Bauwerke: mehr hat ein Bild nie zu zeichnen.
  voll: () => {
    setze(0, 9, 0, 7.5);
    Object.assign(welt.alien.handZiel, { x: 8.5, z: 7 });
    BAUWERKE.slice(0, 6).forEach((art, i) => welt.bauwerke.push({
      id: 900 + i, art, ort: { x: 4 + i * 3, y: 0, z: i % 2 ? 6.8 : 10.4, viertel: 2, hoehe: ['sprungfeder', 'blinklampe', 'pappdach'].includes(art) ? 0 : 2.5 }, seit: welt.zeit, wackelt: 0, pauseBis: 0, hub: 0,
    }));
    const m = welt.menschen[1], a = welt.alien;
    // Jeden Takt neu gefasst, sonst fiele sie nach vier Sekunden wieder herunter.
    a.greift = true;
    if (m) return () => { a.traegt = { art: 'mensch', id: m.id, seit: welt.zeit }; Object.assign(m, { zustand: 'zappelt', x: a.hand.x, y: a.hand.y, z: a.hand.z }); };
  },
  // Bis zum ersten Ruf vorspulen; ab da laufen alle vier Stufen von selbst.
  pflicht: () => { while (!welt.alien.pflicht) runde.schritt(); setze(0, 2.4, 2.5, 4.4, 1.05); Object.assign(welt.alien.handZiel, { x: 8, z: 7 }); },
};
const fuehren = LAGEN[lage]?.() ?? (() => undefined);

/**
 * Solange der Kern die Hand noch nicht führt (Aufgabe 10), macht es die Probe: gleiten, ausholen, daneben greifen, klopfen.
 * Fangen kann sie nicht. Regt sich die Hand von selbst, hält sich der Ersatz heraus.
 */
let handLebt = false;
function handErsatz(): void {
  const a = welt.alien, h = a.hand, dx = a.handZiel.x - h.x, dz = a.handZiel.z - h.z, l = Math.hypot(dx, dz), s = Math.min(1, 12 / TAKT / (l || 1));
  if (handLebt) return;
  if (a.pflicht && a.pflicht.stufe !== 'ruf') { Object.assign(h, HANDSTART); return; }
  if (a.klopft && welt.zeit - a.klopft.seit > 0.7) a.klopft = null;
  if (a.anlauf && welt.zeit - a.anlauf.seit >= a.anlauf.dauer) { a.anlauf = null; a.fehlgriffBis = welt.zeit + ALIEN.fehlgriffPause; }
  if (a.anlauf || a.klopft || welt.zeit < a.fehlgriffBis) return;
  Object.assign(h, { x: h.x + dx * s, z: h.z + dz * s });
  const boden = obersteFlaeche(h.x, h.z)?.y ?? 0;
  h.y = boden + ALIEN.schweben;
  if (a.greift && !a.traegt) a.anlauf = { x: h.x, y: boden, z: h.z, seit: welt.zeit, dauer: ALIEN.anlauf };
}
function schritt(): void {
  const vorher = { ...welt.alien.hand };
  runde.schritt();
  const h = welt.alien.hand;
  if (!welt.alien.pflicht && (h.x !== vorher.x || h.z !== vorher.z)) handLebt = true;
  handErsatz();
}

const spaeter = (f: () => void): void => {
  const ms = verzug + (Math.random() < verlust ? verzug * 2 + 30 : 0);
  if (ms > 0) setTimeout(f, ms); else f();
};
const tu = (a: Aktion): void => spaeter(() => { const sauber = leseAktion(JSON.parse(JSON.stringify(a))); if (!sauber) return;
  const ging = runde.handeln(sitz, sauber), h = welt.alien.hand;
  if (!ging && !handLebt && sauber.art === 'klopfen' && !welt.alien.pflicht) welt.alien.klopft = { x: h.x, y: obersteFlaeche(h.x, h.z)?.y ?? 0, z: h.z, seit: welt.zeit };
});
const ablauf = new Spielablauf(tu);
let gesehen = runde.letztesEreignis;
const hoerer = new Set<(s: Sicht) => void>();

function sende(): void {
  // Über Text wie auf der Leitung, sonst hielte das Bild Verweise auf die lebende Welt.
  const text = JSON.stringify(runde.sichtFuer(sitz, gesehen));
  gesehen = runde.letztesEreignis;
  spaeter(() => { const s = JSON.parse(text) as Sicht; ablauf.empfange(s, performance.now() / 1000); for (const f of hoerer) f(s); });
}
let steht = false, faellig = performance.now();
sende();
setInterval(() => {
  const jetzt = performance.now();
  if (jetzt - faellig > 1000 || steht) faellig = jetzt;
  while (faellig <= jetzt) { faellig += 1000 / TAKT; fuehren(); schritt(); fuehren(); sende(); }
}, 10);

const probe = {
  runde, ablauf, jagd: null as Jagd | null, setze,
  /** Uhr anhalten, damit ein Bild in Ruhe entstehen kann. */
  halt: (an: boolean) => { steht = an; },
};
Object.assign(window, { probe });

const WORTE = { springen: 'Springen', tun: 'Tun', baurad: 'Bauen', zeichen: 'Zeichen', klopfen: 'Klopfen', schuetteln: 'Schütteln' };

function Probe(): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null);
  const [guete, setGuete] = useState<Guete>(() => (wahl.get('guete') as Guete | null) ?? ersteGuete());
  const [sicht, setSicht] = useState<Sicht | null>(null);
  useEffect(() => {
    const jagd = starteJagd({
      flaeche: flaeche.current!, rolle, guete, ablauf, worte: WORTE,
      zuLangsam: () => { if (guete === 'hoch' && !wahl.get('guete')) { merkeNiedrig(); setGuete('niedrig'); } },
      ...(wahl.get('knoepfe') === '1' ? { knoepfeZeigen: true } : {}),
    });
    jagd.szene.kameraAlien.uebersicht = lage === 'weit';
    probe.jagd = jagd;
    return () => { probe.jagd = null; jagd.entsorgen(); };
  }, [guete]);
  const Spiel = JAGDMODELLE.minispiel;
  useEffect(() => {
    if (!Spiel) return;
    hoerer.add(setSicht);
    return () => { hoerer.delete(setSicht); };
  }, [Spiel]);
  return (
    <div className="sk"><div className="sk-spiel">
      <div className="sk-flaeche" ref={flaeche} />
      {Spiel && sicht?.ich.rolle === 'alien' && <Spiel pflicht={sicht.alien.pflicht} zeit={sicht.zeit} tu={tu} />}
    </div></div>
  );
}
createRoot(document.getElementById('root')!).render(<Probe />);

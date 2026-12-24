/**
 * Eine Runde ohne Server, zum Ansehen und Messen. Schalter in der Adresse:
 *   rolle=mensch|alien   menschen=1..3   guete=hoch|niedrig   startwert=<Zahl>
 *   ab=<Sekunden>        so weit vorspulen (Tag 1 bis 75, Nacht 1 bis 115, Tag 2 bis 190, …)
 *   verzug=<ms>          Weg zum Server und zurück, je Richtung
 *   tisch=1              die eigene Figur steht draußen auf dem Tisch
 * Auf `window.probe` liegen Runde und Szene, zum Beispiel für `probe.szene.messung`.
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { leseAktion } from '@brauweg/schuhkarton-kern/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Aktion, Rolle } from '@brauweg/schuhkarton-kern/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/werte';

import '@fontsource-variable/nunito';
import '../../styles.css';
import '../schuhkarton.css';
import { kopfAus, type Kopf } from '../oberflaeche/spiel/kopf';
import { Spielflaeche } from '../oberflaeche/spiel/Spielflaeche';
import { Spielablauf } from '../spielablauf';
import type { Szene } from '../szene';

const wahl = new URLSearchParams(location.search);
const zahl = (name: string, sonst: number): number => { const n = Number(wahl.get(name) ?? sonst); return Number.isFinite(n) ? n : sonst; };
const rolle: Rolle = wahl.get('rolle') === 'alien' ? 'alien' : 'mensch';
const menschen = Math.max(1, Math.min(3, Math.round(zahl('menschen', 3))));
const verzug = Math.max(0, zahl('verzug', 0));

const runde = new Runde({
  startwert: zahl('startwert', 7),
  sitze: [
    { rolle: 'alien', name: 'Alien', bot: rolle !== 'alien' },
    ...Array.from({ length: menschen }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot: rolle === 'alien' || i > 0 })),
  ],
});
const sitz = rolle === 'alien' ? 0 : 1;
for (let i = zahl('ab', 0) * TAKT; i > 0; i--) runde.schritt();
if (wahl.get('tisch') === '1' && rolle === 'mensch') Object.assign(runde.welt.menschen[0]!, { ort: 'tisch', x: 9, z: 8.2, y: 0 });

const spaeter = (f: () => void): void => { if (verzug > 0) setTimeout(f, verzug); else f(); };
const tu = (a: Aktion): void => spaeter(() => { const sauber = leseAktion(JSON.parse(JSON.stringify(a))); if (sauber) runde.handeln(sitz, sauber); });
const ablauf = new Spielablauf(tu);
let kopf: Kopf = kopfAus(runde.sichtFuer(sitz)), gesehen = runde.letztesEreignis;
const hoerer = new Set<() => void>();
const abonnieren = (f: () => void): (() => void) => { hoerer.add(f); return () => { hoerer.delete(f); }; };

function sende(): void {
  // Über Text wie auf der Leitung, sonst hielte das Bild Verweise auf die lebende Welt.
  const text = JSON.stringify(runde.sichtFuer(sitz, gesehen));
  gesehen = runde.letztesEreignis;
  spaeter(() => {
    const s = JSON.parse(text) as ReturnType<Runde['sichtFuer']>;
    ablauf.empfange(s, performance.now() / 1000);
    const neu = kopfAus(s);
    if (JSON.stringify(neu) !== JSON.stringify(kopf)) { kopf = neu; for (const f of hoerer) f(); }
  });
}
sende();
let faellig = performance.now();
setInterval(() => {
  const jetzt = performance.now();
  if (jetzt - faellig > 1000) faellig = jetzt;
  while (faellig <= jetzt) { faellig += 1000 / TAKT; runde.schritt(); sende(); }
}, 10);

const probe: { runde: Runde; ablauf: Spielablauf; szene: Szene | null } = { runde, ablauf, szene: null };
Object.assign(window, { probe });
const merkeSzene = (s: Szene): void => { probe.szene = s; };

function Probe(): ReactNode {
  const k = useSyncExternalStore(abonnieren, () => kopf);
  return <div className="sk"><Spielflaeche kopf={k} lage="offen" ablauf={ablauf} tu={tu} onVerlassen={() => location.reload()} onSzene={merkeSzene} /></div>;
}
createRoot(document.getElementById('root')!).render(<Probe />);

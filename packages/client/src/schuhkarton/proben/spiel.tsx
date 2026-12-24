/**
 * Anzeige und Steuerung mit fester Sicht. Dahinter läuft eine echte Runde, also bewegen sich Figur und Hand
 * wirklich; nur was die Regeln noch nicht liefern, kommt aus spielbilder.ts. Schalter in der Adresse:
 *   bild=<Name aus spielbilder.ts>   guete=hoch|niedrig   verzug=<ms je Richtung>   uhr=1 (Uhr läuft)   en=1
 * Auf `window.probe` liegen Ablauf, Szene und jede gesendete Aktion mit Zeitpunkt.
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { leseAktion } from '@brauweg/schuhkarton-kern/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Aktion, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/werte';

import '@fontsource-variable/nunito';
import '../../styles.css';
import '../schuhkarton.css';
import { setzeSprachwahl } from '../../i18n';
import { kopfAus, type Kopf } from '../oberflaeche/spiel/kopf';
import { Spielflaeche } from '../oberflaeche/spiel/Spielflaeche';
import { Spielablauf } from '../spielablauf';
import type { Szene } from '../szene';
import { SPIELBILDER, type Bildname, type Spielbild } from './spielbilder';

const wahl = new URLSearchParams(location.search);
const name = wahl.get('bild') ?? 'mensch';
const bild: Spielbild = SPIELBILDER[(name in SPIELBILDER ? name : 'mensch') as Bildname];
const verzug = Math.max(0, Number(wahl.get('verzug')) || 0);
if (wahl.has('en')) setzeSprachwahl('en');

const alien = bild.rolle === 'alien', sitz = alien ? 0 : 1;
const runde = new Runde({
  startwert: 7,
  sitze: [
    { rolle: 'alien', name: 'Alien', bot: !alien },
    ...Array.from({ length: 3 }, (_, i) => ({ rolle: 'mensch' as const, name: `Mensch ${i + 1}`, bot: alien || i > 0 })),
  ],
});
for (let i = bild.ab * TAKT; i > 0; i--) runde.schritt();
const uhr = { ...runde.sichtFuer(sitz).uhr };

const getan: { a: Aktion; um: number }[] = [];
const spaeter = (f: () => void): void => { if (verzug > 0) setTimeout(f, verzug); else f(); };
const tu = (a: Aktion): void => {
  getan.push({ a, um: performance.now() });
  spaeter(() => { const sauber = leseAktion(JSON.parse(JSON.stringify(a))); if (sauber) runde.handeln(sitz, sauber); });
};
const ablauf = new Spielablauf(tu);
const lies = (): Sicht => {
  const s = structuredClone(runde.sichtFuer(sitz));
  if (!wahl.has('uhr')) s.uhr = { ...uhr };
  bild.aendere(s);
  return s;
};
let kopf: Kopf = kopfAus(lies());
const hoerer = new Set<() => void>();
const sende = (): void => {
  const s = lies();
  spaeter(() => {
    ablauf.empfange(s, performance.now() / 1000);
    const neu = kopfAus(s);
    if (JSON.stringify(neu) !== JSON.stringify(kopf)) { kopf = neu; for (const f of hoerer) f(); }
  });
};
sende();
let faellig = performance.now();
setInterval(() => {
  const jetzt = performance.now();
  if (jetzt - faellig > 1000) faellig = jetzt;
  while (faellig <= jetzt) { faellig += 1000 / TAKT; runde.schritt(); sende(); }
}, 10);

const probe: { ablauf: Spielablauf; szene: Szene | null; getan: typeof getan } = { ablauf, szene: null, getan };
Object.assign(window, { probe });
const merkeSzene = (s: Szene): void => { probe.szene = s; };

function Probe(): ReactNode {
  const k = useSyncExternalStore((f) => { hoerer.add(f); return () => { hoerer.delete(f); }; }, () => kopf);
  return <div className="sk"><Spielflaeche kopf={k} lage="offen" ablauf={ablauf} tu={tu} onVerlassen={() => location.reload()} onSzene={merkeSzene} /></div>;
}
createRoot(document.getElementById('root')!).render(<Probe />);

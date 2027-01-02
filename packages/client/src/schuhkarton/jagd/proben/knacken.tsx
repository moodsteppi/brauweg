/**
 * Die kurzen Spiele der Menschen zum Selbstspielen: Dahinter läuft eine echte Runde, ein Mensch sitzt vor einem Kästchen mit vielen
 * Riegeln, und jeder Zug geht durch `leseAktion` wie über die Leitung. Ohne Schalter wählt man unten ein Spiel. Schalter in der Adresse:
 *   spiel=schloss|wischen|latten|draht|tresor|merken|wippe|trennen|knoten|welle|kippkasten|echo|halbieren|schatten|kaefer|giessen   immer wieder dieses
 *   spiel=alle                     der Reihe nach, wie der Server sie auslost
 *   saat=<Zahl>   verzug=<ms je Richtung>   en=1   horcht=1 (der Knopf zum Abbrechen drängt)
 * Oben links stehen Zeit und Fehler je Spiel. Auf `window.probe` liegen die Runde, jeder gesendete Zug und die Zeiten; `gezeigt` zählt
 * die Fehler auf der Karte, `gewertet` die des Servers.
 */
import { useSyncExternalStore, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { KnackArt, KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACKSPIELE, TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { setzeSprachwahl } from '../../../i18n';
import { Zeitabgleich } from '../../abgleich';
import { verbindeGeraete } from '../eingabe/geraete';
import type { Knackstelle } from '../knackspiel/knackbuch';
import { Knackprobe } from '../knackspiel/knackprobe';
import { Knackspiel } from '../knackspiel/Knackspiel';

const wahl = new URLSearchParams(location.search), verzug = Math.max(0, Number(wahl.get('verzug')) || 0);
// Ausdrücklich auch Deutsch: Die Wahl bleibt im Speicher des Browsers liegen.
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');
const NAMEN: Record<KnackArt, string> = { schloss: 'Schloss', wischen: 'Wischen', latten: 'Latten', draht: 'Draht', tresor: 'Tresor', merken: 'Merken', wippe: 'Wippe', trennen: 'Trennen', knoten: 'Knoten', welle: 'Welle', kippkasten: 'Kippkasten', echo: 'Echo', halbieren: 'Halbieren', schatten: 'Schatten', kaefer: 'Käfer', giessen: 'Gießen', kurbeln: 'Kurbeln', marken: 'Sternring', schnitt: 'Glasschneider', haken: 'Haken', gloeckchen: 'Glöckchen' };

let server: Knackprobe | null = null, stelle: Knackstelle | null = null, nr = 0, faellig = 0;
const probe = { get runde() { return server?.runde; }, get zeiten() { return server?.zeiten ?? []; }, get gewertet() { return server?.gewertet ?? 0; }, getan: [] as { zug: KnackZug; um: number }[], gezeigt: 0, starte };
Object.assign(window, { probe });

const uhr = new Zeitabgleich(), sekunden = (): number => performance.now() / 1000, zeit = (): number => uhr.serverzeit(sekunden());
const hoerer = new Set<() => void>(), spaeter = (f: () => void): void => { if (verzug > 0) setTimeout(f, verzug); else f(); };

function starte(art: KnackArt | 'alle'): void { server = new Knackprobe(art, Number(wahl.get('saat')) || 1); faellig = performance.now(); }
const schicke = (zug: KnackZug): number => {
  const n = ++nr;
  probe.getan.push({ zug, um: sekunden() });
  spaeter(() => server!.nimm(n, zug));
  return n;
};
setInterval(() => {
  const um = performance.now();
  // Lag die Seite im Hintergrund, holt sie das nicht alles nach.
  if (um - faellig > 1000) faellig = um;
  for (; server && faellig <= um; faellig += 1000 / TAKT) {
    const s = server.schritt();
    spaeter(() => { uhr.melde(s.zeit, sekunden()); stelle = s.stelle; for (const h of hoerer) h(); });
  }
}, 10);
// Was auf der Karte als Fehler erscheint, wechselt dort dieses Merkmal.
new MutationObserver((alle) => { for (const m of alle) if ((m.target as Element).getAttribute('data-regung')?.startsWith('fehler')) probe.gezeigt++; }).observe(document.getElementById('root')!, { subtree: true, attributeFilter: ['data-regung'] });

function Probe(): ReactNode {
  const s = useSyncExternalStore((f) => { hoerer.add(f); return () => { hoerer.delete(f); }; }, () => stelle);
  return (
    <div className="sk">
      <div className="sk-spiel" style={{ background: '#b9c9b0' }}>
        {probe.zeiten.length > 0 && <ul className="liste">{probe.zeiten.slice(-5).map((z, i) => <li key={i}>{NAMEN[z.spiel]}: {z.sekunden.toFixed(1)} s, Fehler: {z.fehler}</li>)}</ul>}
        {s ? <Knackspiel stelle={s} zeit={zeit} schicke={schicke} onWeg={() => { console.info('weg'); }} onAbbrechen={() => { console.info('abgebrochen'); }} horcht={wahl.has('horcht')} /> : <div className="wahl">{KNACKSPIELE.map((a) => <button key={a} type="button" onClick={() => starte(a)}>{NAMEN[a]}</button>)}</div>}
      </div>
    </div>
  );
}
const erstes = wahl.get('spiel');
// Gegossen wird nur auf der Fensterbank, nie an einem Kästchen: Hier geht es trotzdem, damit man es üben kann.
if (erstes === 'alle' || erstes === 'giessen' || KNACKSPIELE.includes(erstes as KnackArt)) starte(erstes as KnackArt | 'alle');
verbindeGeraete();
createRoot(document.getElementById('root')!).render(<Probe />);

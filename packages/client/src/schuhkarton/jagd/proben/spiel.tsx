/**
 * Alles rund um die Runde mit festem Inhalt: Warteraum, Anleitung, Übung und Ergebnis. Die Anzeige in der Runde zeigt `runde.html`, dort mit
 * echter Szene dahinter. Schalter in der Adresse:
 *   bild=warteraum|anleitung|uebung|ergebnis   rolle=mensch|alien   frei=0..5 (so viele sind entkommen)   zeit=1 (die Zeit lief ab)   spiel=1 (danach geht es los)
 *   menschen=1..5 (Ergebnis und Warteraum; dort steht das Alien dazu)   leute=1..6 (so viele Geräte im Warteraum, der Rest sind Bots)
 *   gast=1 (nicht Gastgeber)   lang=1 (längste Namen)   en=1
 */
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { siegerVon, TITEL } from '@brauweg/schuhkarton-kern/jagd/wertung';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import '../../oberflaeche/rahmen/rahmen.css';
import { setzeSprachwahl } from '../../../i18n';
import { Warteraum } from '../../oberflaeche/rahmen/Warteraum';
import { Anleitung } from '../oberflaeche/Anleitung';
import { Ergebnis } from '../oberflaeche/Ergebnis';
import { Uebung } from '../oberflaeche/Uebung';
import { frischeSicht, insKarton, LANGE_NAMEN, NAMEN } from './spielbilder';

const wahl = new URLSearchParams(location.search), name = wahl.get('bild') ?? 'anleitung';
const menschen = Math.max(1, Math.min(5, Math.round(Number(wahl.get('menschen') ?? 3) || 3)));
const rolle = wahl.get('rolle') === 'alien' ? 'alien' : 'mensch', namen = wahl.has('lang') ? LANGE_NAMEN : NAMEN;
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');

const melde = (was: string) => (): void => { console.info(was); };

function Ende(): ReactNode {
  const s = frischeSicht(rolle, menschen, namen), frei = Math.max(0, Math.min(menschen, Number(wahl.get('frei') ?? menschen) || 0)), zeit = wahl.has('zeit');
  s.uhr = { ...s.uhr, phase: 'ende', rest: 96 };
  // Lief die Zeit ab, sind manche noch im Haus oder im Schuhkarton; sonst hat das Alien jeden behalten, der nicht frei ist.
  for (const [i, x] of s.stand.entries()) { if (i < frei) x.lage = 'frei'; else if (!zeit || i % 3 === 2) x.lage = 'raus'; else if (i % 3 === 1) insKarton(s, x.id as MenschId); else x.lage = 'haus'; }
  s.ergebnis = { sieger: siegerVon(s.stand.map((x) => ({ ort: x.lage === 'frei' ? 'frei' : 'haus' }))), grund: zeit ? 'zeitUm' : frei === menschen ? 'entkommen' : frei ? 'geteilt' : 'dreimalGefangen' };
  // Echte Titel aus dem Kern, darunter die längsten: Ausgedachte zeigten hier einen Umbruch, den es im Spiel nie gibt.
  s.zusatz.wertung = { auszeichnungen: ([['laengsteUngefangen', 1], ['schnellsterAusbruch', 2], ['tueroeffner', 3], ['schnellsterFang', 0]] as const)
    .map(([art, sitz]) => ({ art, sitz, titel: { ...TITEL[art] }, wert: 1 })) };

  return <Ergebnis sicht={s} gastgeber={wahl.has('gast') ? namen[2]! : null} onNochmal={melde('nochmal')} onVerlassen={melde('verlassen')} />;
}

function Raum(): ReactNode {
  const leute = namen.slice(0, Math.max(1, Math.min(menschen + 1, Number(wahl.get('leute') ?? 3)))).map((n, i) => ({ id: `p${i}`, name: n, da: true }));
  return <div className="sk-rahmen"><Warteraum lobby={{ code: 'ABC234', ich: wahl.has('gast') ? 'p1' : 'p0', gastgeber: 'p0', plaetze: (menschen + 1) as Plaetze, alien: wahl.has('los') ? 'zufall' : 'p0', laeuft: false, leute }} hinweis={null} getrennt={false}
    senden={(n) => console.info(JSON.stringify(n))} onVerlassen={melde('verlassen')} onAnleitung={melde('anleitung')} /></div>;
}

const zu = melde('fertig'), danach = wahl.has('spiel');
createRoot(document.getElementById('root')!).render(
  <div className={name === 'warteraum' ? 'sk sk-voll' : 'sk'}>
    {name === 'uebung' ? <Uebung rolle={rolle} danachSpiel={danach} onFertig={zu} /> : name === 'ergebnis' ? <Ende /> : name === 'warteraum' ? <Raum /> : <Anleitung rolle={rolle} danachSpiel={danach} onFertig={zu} />}
  </div>,
);

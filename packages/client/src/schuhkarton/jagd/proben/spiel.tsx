/**
 * Alles rund um die Runde mit festem Inhalt: Anleitung, Übung und Ergebnis. Die Anzeige in der Runde zeigt `runde.html`, dort mit
 * echter Szene dahinter. Schalter in der Adresse:
 *   bild=anleitung|uebung|ergebnis   rolle=mensch|alien   sieger=menschen|alien|beide   spiel=1 (danach geht es los)
 *   gast=1 (nicht Gastgeber)   lang=1 (längste Namen)   en=1
 */
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { TITEL } from '@brauweg/schuhkarton-kern/jagd/wertung';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { setzeSprachwahl } from '../../../i18n';
import { Anleitung } from '../oberflaeche/Anleitung';
import { Ergebnis } from '../oberflaeche/Ergebnis';
import { Uebung } from '../oberflaeche/Uebung';
import { frischeSicht, insGlas, LANGE_NAMEN, NAMEN } from './spielbilder';

const wahl = new URLSearchParams(location.search), name = wahl.get('bild') ?? 'anleitung';
const rolle = wahl.get('rolle') === 'alien' ? 'alien' : 'mensch', namen = wahl.has('lang') ? LANGE_NAMEN : NAMEN;
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');

const melde = (was: string) => (): void => { console.info(was); };

function Ende(): ReactNode {
  const s = frischeSicht(rolle, 3, namen), gewaehlt = wahl.get('sieger'), sieger = gewaehlt === 'alien' || gewaehlt === 'beide' ? gewaehlt : 'menschen';
  s.uhr = { ...s.uhr, phase: 'ende', rest: 96 };
  s.ergebnis = { sieger, grund: sieger === 'alien' ? 'zeitUm' : sieger === 'beide' ? 'geteilt' : 'entkommen' };
  if (sieger === 'menschen') for (const x of s.stand) x.lage = 'frei';
  else if (sieger === 'beide') for (const [i, x] of s.stand.entries()) x.lage = i === 1 ? 'raus' : 'frei';
  else { insGlas(s, 1, 0); s.stand[2]!.lage = 'raus'; }
  // Echte Titel aus dem Kern, darunter die längsten: Ausgedachte zeigten hier einen Umbruch, den es im Spiel nie gibt.
  s.zusatz.wertung = { auszeichnungen: ([['laengsteUngefangen', 1], ['meisteBefreiungen', 2], ['tueroeffner', 3], ['schnellsterFang', 0]] as const)
    .map(([art, sitz]) => ({ art, sitz, titel: { ...TITEL[art] }, wert: 1 })) };

  return <Ergebnis sicht={s} gastgeber={wahl.has('gast') ? namen[2]! : null} onNochmal={melde('nochmal')} onVerlassen={melde('verlassen')} />;
}

const zu = melde('fertig'), danach = wahl.has('spiel');
createRoot(document.getElementById('root')!).render(
  <div className="sk">
    {name === 'uebung' ? <Uebung rolle={rolle} danachSpiel={danach} onFertig={zu} /> : name === 'ergebnis' ? <Ende /> : <Anleitung rolle={rolle} danachSpiel={danach} onFertig={zu} />}
  </div>,
);

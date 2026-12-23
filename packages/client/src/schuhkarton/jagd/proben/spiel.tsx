/**
 * Oberfläche der Fangjagd mit fester Sicht. Dahinter liegt als Standbild die Arena aus arena.html; eine Szene, die sich
 * bewegt, bekommt die Fangjagd erst später. Schalter in der Adresse:
 *   bild=<Name aus spielbilder.ts | anleitung | uebung | ergebnis>   feld=baurad|zeichen|menue (gleich geöffnet)
 *   rolle=mensch|alien   sieger=menschen|alien   gast=1 (nicht Gastgeber)   lang=1 (längste Namen)   en=1   leer=1 (ohne Arena)
 * Auf `window.probe` liegt jede gesendete Aktion.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { Vector3, type Camera } from 'three';

import type { Aktion, BauwerkArt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import { setzeSprachwahl } from '../../../i18n';
import { Anleitung } from '../oberflaeche/Anleitung';
import { Anzeige } from '../oberflaeche/Anzeige';
import { Ergebnis } from '../oberflaeche/Ergebnis';
import type { Spielquelle } from '../oberflaeche/lage';
import type { Geist } from '../oberflaeche/tun';
import { Uebung } from '../oberflaeche/Uebung';
import { frischeSicht, insGlas, LANGE_NAMEN, NAMEN, SPIELBILDER, type Bildname, type Spielbild } from './spielbilder';

const wahl = new URLSearchParams(location.search), name = wahl.get('bild') ?? 'mensch';
const rolle = wahl.get('rolle') === 'alien' ? 'alien' : 'mensch', namen = wahl.has('lang') ? LANGE_NAMEN : NAMEN;
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');

const getan: Aktion[] = [];
const tu = (a: Aktion): void => { getan.push(a); };
const melde = (was: string) => (): void => { console.info(was); };
Object.assign(window, { probe: { getan } });

function Spiel({ bild }: { bild: Spielbild }): ReactNode {
  const arena = useRef<HTMLIFrameElement>(null);
  const [geist, setGeist] = useState<Geist | null>(bild.geist ?? null);
  const [quelle] = useState<Spielquelle>(() => {
    const sicht = frischeSicht(bild.rolle, 3, namen), ort = new Vector3();
    bild.aendere(sicht);
    return {
      sicht: () => sicht,
      gier: () => bild.gier,
      aufSchirm: (p: Punkt3) => {
        const kamera = (arena.current?.contentWindow as { probe?: { kamera: Camera } } | null | undefined)?.probe?.kamera;
        if (!kamera) return null;
        ort.set(p.x, p.y, p.z).project(kamera);
        return ort.z > 1 ? null : { x: ((ort.x + 1) / 2) * innerWidth, y: ((1 - ort.y) / 2) * innerHeight };
      },
    };
  });
  useEffect(() => {
    const code = { baurad: 'KeyB', zeichen: 'KeyQ', menue: 'Escape' }[wahl.get('feld') ?? ''];
    // Erst wenn die Anzeige ihre erste Sicht gelesen hat, darf sie das Baurad öffnen.
    if (code) setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code })), 200);
  }, []);
  return (
    <div className="sk"><div className="sk-spiel">
      {!wahl.has('leer') && <iframe ref={arena} title="Arena" src={`./arena.html?bild=${bild.hinter}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />}
      <Anzeige quelle={quelle} verbunden={!wahl.has('getrennt')} geist={geist} tu={tu} springen={melde('springen')}
        onWaehle={(b: BauwerkArt | null) => setGeist(b && { bauwerk: b, passt: true })} onSetzen={() => setGeist(null)} onVerlassen={melde('verlassen')} />
    </div></div>
  );
}

function Ende(): ReactNode {
  const s = frischeSicht(rolle, 3, namen), sieger = wahl.get('sieger') === 'alien' ? 'alien' : 'menschen';
  s.uhr = { ...s.uhr, phase: 'ende', rest: 96 };
  s.ergebnis = { sieger, grund: sieger === 'alien' ? 'zeitUm' : 'entkommen' };
  if (sieger === 'menschen') { s.stand[0]!.lage = 'frei'; s.stand[1]!.lage = 'frei'; s.entkommen = 2; insGlas(s, 2, 0, true); } else insGlas(s, 1, 0);
  s.zusatz.wertung = { auszeichnungen: [
    { art: 'a', sitz: 1, titel: { de: 'Schnellste Leiter', en: 'Fastest ladder' }, wert: 1 }, { art: 'b', sitz: 2, titel: { de: 'Beste Helferin aus dem Glas', en: 'Best helper at the jars' }, wert: 2 },
    { art: 'c', sitz: 3, titel: { de: 'Meiste Teile', en: 'Most parts' }, wert: 9 }, { art: 'd', sitz: 0, titel: { de: 'Schnellste Hand', en: 'Fastest hand' }, wert: 3 },
  ] };

  return <div className="sk"><Ergebnis sicht={s} gastgeber={wahl.has('gast') ? namen[2]! : null} onNochmal={melde('nochmal')} onVerlassen={melde('verlassen')} /></div>;
}

const zu = melde('fertig');
createRoot(document.getElementById('root')!).render(
  name === 'anleitung' ? <div className="sk"><Anleitung rolle={rolle} danachSpiel={wahl.has('spiel')} onFertig={zu} /></div>
    : name === 'uebung' ? <div className="sk"><Uebung rolle={rolle} onFertig={zu} /></div>
      : name === 'ergebnis' ? <Ende />
        : <Spiel bild={SPIELBILDER[(name in SPIELBILDER ? name : 'mensch') as Bildname]} />,
);

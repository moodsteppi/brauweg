/**
 * Alles rund um die Runde mit festem Inhalt: Warteraum, Anleitung, Übung und Ergebnis. Die Anzeige in der Runde zeigt `runde.html`, dort mit
 * echter Szene dahinter. Schalter in der Adresse:
 *   bild=eingang|warteraum|anleitung|karte|uebung|ergebnis   rolle=mensch|alien   frei=0..5 (so viele sind entkommen)   zeit=1 (die Zeit lief ab)
 *   schritt=1..8 (bei dieser Aufgabe beginnt die Übung)
 *   laden=0..1 (Anleitung als Ladeschirm, so weit ist er)   zufall=1 (dabei steht die Rolle noch nicht fest)
 *   menschen=1..6 (Ergebnis und Warteraum; dort steht das Alien dazu)   aliens=2 (ab vier Menschen)   leute=1..8 (so viele Geräte im Warteraum, der Rest sind Bots)
 *   figuren=12,8,9 (wer im Warteraum was trägt, der Reihe nach; beim Ergebnis nur die Menschen)
 *   gast=1 (nicht Gastgeber)   lang=1 (längste Namen)   en=1
 */
import { useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { istSkin, verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import { siegerVon, TITEL } from '@brauweg/schuhkarton-kern/jagd/wertung';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import '../../oberflaeche/rahmen/rahmen.css';
import { setzeSprachwahl } from '../../../i18n';
import { Eingang } from '../../oberflaeche/rahmen/Eingang';
import { Warteraum } from '../../oberflaeche/rahmen/Warteraum';
import { verbindeGeraete } from '../eingabe/geraete';
import { Anleitung } from '../oberflaeche/Anleitung';
import { Ergebnis } from '../oberflaeche/Ergebnis';
import { Kartenschau } from '../oberflaeche/Kartenschau';
import { Uebung } from '../oberflaeche/Uebung';
import { frischeSicht, insKarton, LANGE_NAMEN, NAMEN } from './spielbilder';

const wahl = new URLSearchParams(location.search), name = wahl.get('bild') ?? 'anleitung';
const menschen = Math.max(1, Math.min(6, Math.round(Number(wahl.get('menschen') ?? 3) || 3)));
const aliens = menschen > 5 || wahl.get('aliens') === '2' ? 2 : 1, sitzzahl = menschen + aliens;
const rolle = wahl.get('rolle') === 'alien' ? 'alien' : 'mensch', namen = wahl.has('lang') ? LANGE_NAMEN : NAMEN;
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');

const melde = (was: string) => (): void => { console.info(was); };

function Ende(): ReactNode {
  const s = frischeSicht(rolle, menschen, namen, aliens), frei = Math.max(0, Math.min(menschen, Number(wahl.get('frei') ?? menschen) || 0)), zeit = wahl.has('zeit');
  s.uhr = { ...s.uhr, phase: 'ende', rest: 96 };
  if (wahl.has('figuren')) { const wunsch = wahl.get('figuren')!.split(',').map(Number); for (const x of s.sitze) { const w = x.mensch === null ? null : wunsch[x.mensch]; if (istSkin(w)) x.skin = w; } }
  // Lief die Zeit ab, sind manche noch im Haus oder im Schuhkarton; sonst hat das Alien jeden behalten, der nicht frei ist.
  for (const [i, x] of s.stand.entries()) { if (i < frei) x.lage = 'frei'; else if (!zeit || i % 3 === 2) x.lage = 'raus'; else if (i % 3 === 1) insKarton(s, x.id as MenschId); else x.lage = 'haus'; }
  s.ergebnis = { sieger: siegerVon(s.stand.map((x) => ({ ort: x.lage === 'frei' ? 'frei' : 'haus' }))), grund: zeit ? 'zeitUm' : frei === menschen ? 'entkommen' : frei ? 'geteilt' : 'dreimalGefangen' };
  // Echte Titel aus dem Kern, darunter die längsten: Ausgedachte zeigten hier einen Umbruch, den es im Spiel nie gibt.
  s.zusatz.wertung = { entkommen: [2, 0, 4, 1, 3, 5].filter((id) => id < frei), auszeichnungen: ([['laengsteUngefangen', 1], ['schnellsterAusbruch', 2], ['tueroeffner', 3], ['schnellsterFang', 0], ...(aliens > 1 ? [['meisteFaenge', sitzzahl - 1] as const] : [])] as const)
    .map(([art, sitz]) => ({ art, sitz, titel: { ...TITEL[art] }, wert: 1 })) };

  return <Ergebnis sicht={s} gastgeber={wahl.has('gast') ? namen[2]! : null} onNochmal={melde('nochmal')} onVerlassen={melde('verlassen')} />;
}

function Raum(): ReactNode {
  // Der Erste hat den Pinguin, die Zweite die Locken: So sieht man, dass Figuren und Plätze nichts miteinander zu tun haben.
  const wunsch = (wahl.get('figuren') ?? '5,4').split(',').map(Number), skins = verteileSkins(Array.from({ length: 8 }, (_, i) => (istSkin(wunsch[i]) ? wunsch[i] : null)));
  const leute = namen.slice(0, Math.max(1, Math.min(sitzzahl, Number(wahl.get('leute') ?? 3)))).map((n, i) => ({ id: `p${i}`, name: n, da: true, skin: skins[i]! }));
  return <div className="sk-rahmen"><Warteraum lobby={{ code: 'ABC234', ich: wahl.has('gast') ? 'p1' : 'p0', gastgeber: 'p0', plaetze: sitzzahl as Plaetze, aliens: wahl.has('los') ? [] : aliens > 1 ? ['p0', leute[2]?.id ?? 'bot'] : ['p0'], laeuft: false, leute, bots: skins.slice(leute.length, sitzzahl) }} hinweis={null} getrennt={false}
    senden={(n) => console.info(JSON.stringify(n))} onVerlassen={melde('verlassen')} /></div>;
}

function Tor(): ReactNode {
  const [code, setCode] = useState(wahl.get('raum') ?? '');
  return <div className="sk-rahmen"><Eingang code={code} setCode={setCode} beschaeftigt={false} meldung={null} onZurueckZumPlatz={null} onSofort={melde('sofort')} onKarte={melde('karte')}
    onAnlegen={melde('anlegen')} onBeitreten={melde('beitreten')} onAnleitung={melde('anleitung')} /></div>;
}

const zu = melde('fertig');
verbindeGeraete();
createRoot(document.getElementById('root')!).render(
  <div className={name === 'ergebnis' ? 'sk' : 'sk sk-voll'}>
    {name === 'uebung' ? <Uebung rolle={rolle} ab={Number(wahl.get('schritt') ?? 1) - 1} onFertig={zu} /> : name === 'ergebnis' ? <Ende /> : name === 'warteraum' ? <Raum /> : name === 'eingang' ? <Tor /> : name === 'karte' ? <Kartenschau onZu={zu} /> : <Anleitung rolle={rolle} laden={wahl.has('laden') ? { anteil: Number(wahl.get('laden')), fest: !wahl.has('zufall'), sofort: true } : null} onFertig={zu} />}
  </div>,
);

/**
 * Eingang und Warteraum mit festem Inhalt, in jedem Zustand. Daran misst werkzeug/schuhkarton-passt.mjs, ob alles ohne Rollen auf den Schirm passt.
 * Schalter in der Adresse:
 *   bild=eingang|raum|freunde|aufbau|verbinde   en=1   rand=oben,rechts,unten,links (Sicherheitsränder in Punkten, wie sie ein Handy mit Kerbe meldet)
 * Eingang:
 *   meldung=<Grund> (Hinweiszeile, Gründe siehe text.ts)   zurueck=1 („Noch einmal versuchen“)   raum=CODE (kam über einen Link)   verbindet=1
 * Raum:
 *   plaetze=2..8   leute=1..8 (der Rest sind Bots)   gast=1 (nicht Leiter)   aliens=0..2 (schon ausgesucht)   lang=1 (längste Namen)   weg=1 (jemand ist gerade weg)
 *   hinweis=<Grund> (Fehlerzeile; sie bleibt hier stehen)   getrennt=1 (Leitung weg)   skin=0.. (die eigene Figur)   figuren=13 (so viele stehen zur Wahl)
 * Freunde:
 *   freunde=0..40   freunde=gast|fehler|laedt
 */
import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { AlienWahl, AnServer, Fehlergrund, Lobby, Plaetze } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { SKINS, verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import '@fontsource-variable/nunito';
import '../../../styles.css';
import '../../schuhkarton.css';
import '../../oberflaeche/rahmen/rahmen.css';
import { ApiError, gruppeApi } from '../../../api';
import { setzeSprachwahl, t } from '../../../i18n';
import type { Grund } from '../../netz';
import { AlienBild } from '../../oberflaeche/rahmen/Figuren';
import { Eingang } from '../../oberflaeche/rahmen/Eingang';
import { Warteraum } from '../../oberflaeche/rahmen/Warteraum';
import { grundText } from '../../text';
import { verbindeGeraete } from '../eingabe/geraete';
import { LANGE_NAMEN, NAMEN } from './spielbilder';

const wahl = new URLSearchParams(location.search), bild = wahl.get('bild') ?? 'eingang', zahl = (n: string, sonst: number): number => { const z = Number(wahl.get(n) ?? sonst); return Number.isFinite(z) ? z : sonst; };
const namen = wahl.has('lang') ? LANGE_NAMEN : NAMEN;
setzeSprachwahl(wahl.has('en') ? 'en' : 'de');

const melde = (was: string) => (): void => { console.info(was); };

/** Mehr Figuren, als es heute gibt: Die Reihe muss mit jeder Zahl zurechtkommen. Gezeichnet werden dafür die vorhandenen noch einmal. */
const mehr = zahl('figuren', SKINS.length), vorrat = SKINS as SkinId[];
for (let i = vorrat.length; i < mehr; i++) vorrat.push(i as SkinId);

/** Die Ränder kommen sonst vom Gerät; im Browser am Rechner sind sie immer null. */
const [oben = 0, rechts = 0, unten = 0, links = 0] = (wahl.get('rand') ?? '').split(',').map(Number);
const raender = { '--oben': `${Math.max(8, oben)}px`, '--rechts': `${Math.max(12, rechts)}px`, '--unten': `${Math.max(12, unten)}px`, '--links': `${Math.max(12, links)}px` } as Record<string, string>;

function Raum(): ReactNode {
  const [lobby, setLobby] = useState<Lobby>(() => {
    const plaetze = Math.max(2, Math.min(8, zahl('plaetze', 4))) as Plaetze, leute = Math.max(1, Math.min(plaetze, zahl('leute', 3)));
    const skins = verteileSkins([zahl('skin', 5) as SkinId, 4, ...Array.from({ length: plaetze - 2 }, () => null)]);
    const aliens: AlienWahl[] = (['p0', leute > 2 ? 'p2' : 'bot'] as const).slice(0, zahl('aliens', 0));
    return {
      code: 'ABC234', ich: wahl.has('gast') ? 'p1' : 'p0', gastgeber: 'p0', plaetze, aliens, laeuft: false, bots: skins.slice(leute),
      leute: namen.slice(0, leute).map((name, i) => ({ id: `p${i}`, name, da: !(wahl.has('weg') && i === leute - 1), skin: skins[i]! })),
    };
  });
  // Die Fehlerzeile verschwindet nach vier Sekunden von selbst. Hier soll sie stehen bleiben, also kommt sie immer wieder.
  const [nr, setNr] = useState(1), grund = wahl.get('hinweis') as Grund | null;
  useEffect(() => { const u = setInterval(() => setNr((n) => n + 1), 3000); return () => clearInterval(u); }, []);
  const senden = (n: AnServer): void => {
    console.info(JSON.stringify(n));
    // So viel Server, wie es zum Ansehen braucht: Was man antippt, soll sich auch zeigen.
    setLobby((l) => (n.t === 'aliens' ? { ...l, aliens: n.wer } : n.t === 'skin' ? { ...l, leute: l.leute.map((p) => (p.id === l.ich ? { ...p, skin: n.skin } : p)) } : n.t === 'plaetze' ? { ...l, plaetze: n.plaetze } : l));
  };
  // Das Fenster geht auf dem Weg auf, den es im Spiel auch nimmt.
  useEffect(() => { if (bild === 'freunde') [...document.querySelectorAll<HTMLElement>('.sk-raumkopf button')].at(-1)?.click(); }, []);
  return <Warteraum lobby={lobby} hinweis={grund && { nr, grund: grund as Fehlergrund }} getrennt={wahl.has('getrennt')} senden={senden} onVerlassen={melde('verlassen')} />;
}

function Tor(): ReactNode {
  const [code, setCode] = useState(wahl.get('raum') ?? ''), meldung = wahl.get('meldung') as Grund | null;
  return <Eingang code={code} setCode={setCode} beschaeftigt={wahl.has('verbindet')} meldung={meldung && grundText(meldung)} onZurueckZumPlatz={wahl.has('zurueck') ? melde('zurueck') : null}
    onSofort={melde('sofort')} onKarte={melde('karte')} onAnlegen={melde('anlegen')} onBeitreten={melde('beitreten')} onAnleitung={melde('anleitung')} />;
}

const freunde = wahl.get('freunde') ?? '0';
gruppeApi.abruf = (() => (freunde === 'laedt' ? new Promise(() => undefined) : freunde === 'gast' ? Promise.reject(new ApiError('unauthorized', 'fehler.anmelden', 401)) : freunde === 'fehler' ? Promise.reject(new Error('weg'))
  : Promise.resolve({ freunde: Array.from({ length: Number(freunde) }, (_, i) => ({ id: `f${i}`, name: `${LANGE_NAMEN[i % LANGE_NAMEN.length]!.slice(0, 17)} ${i + 1}`, online: i % 3 === 0 })) }))) as typeof gruppeApi.abruf;

verbindeGeraete();
createRoot(document.getElementById('root')!).render(
  <div className="sk sk-voll" style={raender}>
    <div className="sk-rahmen">
      {bild === 'eingang' ? <Tor /> : bild === 'aufbau' ? <div className="sk-aufbau" role="status"><AlienBild laune="froh" className="sk-atmet" />{t('schuhkarton.aufbau')}</div>
        : bild === 'verbinde' ? <div className="sk-aufbau" role="status">{t('schuhkarton.verbinde')}</div> : <Raum />}
    </div>
  </div>,
);

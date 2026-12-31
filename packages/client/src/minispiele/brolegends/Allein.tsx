/**
 * BroLegends allein gegen den Bot — ohne Server, ohne Tisch. Derselbe Kern
 * wie online, nur dass dieses Gerät alles rechnet. Auch als Probe unter
 * `/probe/brolegends` erreichbar (`?zu=4` für 2 gegen 2 mit drei Bots).
 * Seit dem 14.12.2026 ohne Champions: Alle spielen den Pinguin und wählen ihre
 * Fähigkeiten im Spiel (Draft, Auswahl.tsx).
 */

import { useMemo, useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { Elementvorschau } from './Auswahl';
import { RegelwerkKnopf } from './Regelwerk';
import { Endbild, Ladebild } from './Bildschirme';
import { type Botkopf, botSchritt, neuerBot } from './kern/bot';
import { type Welt, erzeugeWelt, kaufe, kaufePosten, lerne, nutze, stellePosten, schritt, teamKills, verkaufe, waehle, waehleAuto, wirke } from './kern/welt';
import { klang, klangWecken } from './klang';
import { Spielbild, type Steuerung } from './Spielbild';
import stil from './brolegends.module.css';

const BOTNAMEN = ['Kalle', 'Fiete', 'Ida', 'Piet', 'Smilla', 'Ole'];
const BOTFIGUREN = ['rennfahrer', 'astronaut', 'lebkuchen', 'kuh', 'weihnacht'];

export function Allein({ name = t('brolegends.du'), figur = 'basis', zuViert, onZurueck }: { name?: string; figur?: string; zuViert?: boolean; onZurueck: () => void }): React.JSX.Element {
  const [runde, setRunde] = useState(0);
  // Die Probe kennt kein Menü: `?zu=4` schaltet dort auf 2 gegen 2.
  const vier = zuViert ?? new URLSearchParams(location.search).get('zu') === '4';
  return <Runde key={runde} name={name} figur={figur} zuViert={vier} onZurueck={onZurueck} onNochmal={() => setRunde((r) => r + 1)} />;
}

function Runde({ name, figur, zuViert, onZurueck, onNochmal }: { name: string; figur: string; zuViert: boolean; onZurueck: () => void; onNochmal: () => void }): React.JSX.Element {
  const [laeuft, setLaeuft] = useState(false);
  const [geladen, setGeladen] = useState(false);
  const [gehen, setGehen] = useState(false);
  const [ende, setEnde] = useState(false);
  const welt = useRef<Welt>(null as unknown as Welt);
  const bots = useRef<Botkopf[]>([]);
  if (!welt.current) {
    const saat = (Math.random() * 0xffffffff) >>> 0;
    const figuren = BOTFIGUREN.filter((f) => f !== figur);
    const botAngabe = (i: number): { name: string; figur: string; bot: boolean } => ({ name: BOTNAMEN[(saat + i) % BOTNAMEN.length]!, figur: figuren[(saat + i) % figuren.length]!, bot: true });
    // Sitz 0 ist der Mensch; im 2 gegen 2 ist Sitz 2 sein Partner, die Sitze 1 und 3 sind die Gegner.
    welt.current = erzeugeWelt(saat, [{ name, figur, bot: false }, botAngabe(0), ...(zuViert ? [botAngabe(1), botAngabe(2)] : [])]);
    bots.current = welt.current.helden.slice(1).map(() => neuerBot(welt.current));
    // Nur in der Entwicklung: die Welt zum Nachsehen im Browser.
    if (import.meta.env.DEV) {
      const fenster = window as unknown as { broLegends?: () => Welt; broLegendsWirke?: (sitz: number, platz: number, x: number, z: number, id?: number) => boolean; broLegendsKit?: (sitz: number, kit: string[]) => void };
      fenster.broLegends = () => welt.current;
      // Zum Ansehen der Zauber: jedem Sitz ein Kit geben (alle Ränge 1) und von Hand wirken lassen.
      fenster.broLegendsKit = (sitz, kit) => {
        const h = welt.current.helden[sitz]!;
        h.kit = kit;
        h.rang = kit.map((id) => (id ? Math.max(1, h.rang[kit.indexOf(id)] ?? 1) : 0));
      };
      fenster.broLegendsWirke = (sitz, platz, x, z, id = -1) => wirke(welt.current, welt.current.helden[sitz]!, platz, { x, z, id });
    }
  }
  const steuer = useMemo<Steuerung>(
    () => ({
      takt: (dt) => {
        const w = welt.current;
        if (w.ausgang) return;
        bots.current.forEach((b, i) => botSchritt(w, w.helden[i + 1]!, b, dt));
        // Startwahl: Allein wartet niemand — die Frist läuft nicht, bis der Mensch seinen Auto-Angriff hat.
        if (w.startUhr > 0 && w.helden[0]!.auto === null) return;
        schritt(w, dt);
        // `schritt` kann das Duell beenden; der Compiler hält `ausgang` nach der Prüfung oben noch für null.
        const aus = w.ausgang as Welt['ausgang'];
        if (aus) {
          setEnde(true);
          if (aus.sieger === 0) klang.sieg();
          else klang.niederlage();
        }
      },
      wirke: (platz, ziel) => void wirke(welt.current, welt.current.helden[0]!, platz, ziel),
      lerne: (platz) => void lerne(welt.current, welt.current.helden[0]!, platz),
      waehle: (platz, id) => void waehle(welt.current, welt.current.helden[0]!, platz, id),
      kaufe: (nr) => void kaufe(welt.current, welt.current.helden[0]!, nr),
      verkaufe: (platz) => void verkaufe(welt.current, welt.current.helden[0]!, platz),
      kaufePosten: () => void kaufePosten(welt.current, welt.current.helden[0]!),
      stellePosten: (x, z) => void stellePosten(welt.current, welt.current.helden[0]!, x, z),
      nutze: (nr) => void nutze(welt.current, welt.current.helden[0]!, nr),
      waehleAuto: (element) => void waehleAuto(welt.current, welt.current.helden[0]!, element),
    }),
    [],
  );
  const w = welt.current;
  // „Du" steht als Name in der Welt: Beim Umschalten der Sprache zieht er mit, die Runde läuft weiter.
  w.helden[0]!.name = name;
  return (
    <Spielbild welt={welt} ich={0} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {!laeuft && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>{zuViert ? tf('brolegends.allein.vier', { a: w.helden[2]!.name, b: w.helden[1]!.name, c: w.helden[3]!.name }) : tf('brolegends.allein.gegen', { name: w.helden[1]!.name })}</p>
          <h1>BroLegends</h1>
          {/* Keine Champions mehr: Jeder spielt den Pinguin, die Fähigkeiten kommen im Spiel aus dem Draft. */}
          <p className={stil.unter}>{t('brolegends.waehle')}</p>
          <Elementvorschau />
          <RegelwerkKnopf klein />
          <button
            type="button"
            className={stil.los}
            disabled={!geladen}
            onClick={() => {
              klangWecken();
              setLaeuft(true);
            }}
          >
            {geladen ? t('brolegends.allein.los') : t('brolegends.laedt')}
          </button>
          <button type="button" className={stil.zurueck} onClick={onZurueck}>
            {t('tisch.zurueck')}
          </button>
        </div>
      )}
      {laeuft && !ende && (
        <button type="button" className={stil.raus} onClick={() => (gehen ? onZurueck() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}>
          {gehen ? t('brolegends.allein.verlassen') : '✕'}
        </button>
      )}
      {ende && w.ausgang && (
        <Endbild welt={w} ich={0} sieg={w.ausgang.sieger === 0} grund={w.ausgang.grund === 'nexus' ? t('brolegends.grund.nexus') : tf('brolegends.grund.kills', { n: w.killZiel })} kills={[teamKills(w, 0), teamKills(w, 1)]} onNochmal={onNochmal} onZurueck={onZurueck} />
      )}
      {/* Das Ladebild liegt über allem, bis die Bühne zeichnet, und blendet dann aus. */}
      <Ladebild geladen={geladen} zeile={zuViert ? t('brolegends.vier') : tf('brolegends.gegen', { name: w.helden[1]!.name })} />
    </Spielbild>
  );
}

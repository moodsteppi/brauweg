/**
 * BroLegends allein gegen den Bot — ohne Server, ohne Tisch. Derselbe Kern
 * wie online, nur dass dieses Gerät alles rechnet. Auch als Probe unter
 * `/probe/brolegends` erreichbar (`?zu=4` für 2 gegen 2 mit drei Bots,
 * `?champion=giraffe` wählt den Champion vor).
 */

import { useMemo, useRef, useState } from 'react';

import { Championwahl, gemerkterChampion, merkeChampion } from './Championwahl';
import { type Botkopf, botSchritt, neuerBot } from './kern/bot';
import { botChampion } from './kern/champions';
import { type Welt, erzeugeWelt, kaufe, kaufePosten, lerne, setzeChampion, stellePosten, schritt, teamKills, verkaufe, wirke } from './kern/welt';
import { klang, klangWecken } from './klang';
import { Spielbild, type Steuerung } from './Spielbild';
import { Zeichen } from './Zeichen';
import { useRechner } from './rechner';
import stil from './brolegends.module.css';

const BOTNAMEN = ['Kalle', 'Fiete', 'Ida', 'Piet', 'Smilla', 'Ole'];
const BOTFIGUREN = ['rennfahrer', 'astronaut', 'lebkuchen', 'kuh', 'weihnacht'];

export function Regeln(): React.JSX.Element {
  const rechner = useRechner();
  return (
    <ul className={stil.regeln}>
      <li>
        <span>
          <Zeichen name="pokal" farbe="#ffe27a" />
        </span>
        <span>Zuerst 7 Kills oder den gegnerischen Nexus zerstören.</span>
      </li>
      <li>
        <span>
          <Zeichen name="stick" farbe="#ffe27a" />
        </span>
        <span>
          {rechner
            ? 'Mit WASD laufen — oder mit Rechtsklick einen Ort anklicken, dann läuft dein Champion von selbst hin. Linksklick auf Vasallen oder Gegner visiert sie an: Er setzt nach und bleibt dran. WASD bricht beides ab.'
            : 'Links laufen. Bleibst du stehen, greift dein Champion von selbst an, was in Reichweite ist. Den roten Knopf halten: Er läuft dem nächsten Gegner nach und greift an.'}
        </span>
      </li>
      <li>
        <span>
          <Zeichen name="funken" farbe="#ffe27a" />
        </span>
        <span>{rechner ? 'Q, E, F und R machen eine Fähigkeit bereit, der Linksklick wirft sie dorthin, wo die Maus steht. Esc oder Rechtsklick bricht ab. B öffnet den Händler, P deine Fähigkeiten, 5 stellt einen Wachposten.' : 'Fähigkeit antippen, dann Gegner, Ort oder Richtung wählen — oder den Knopf ziehen und loslassen.'}</span>
      </li>
      <li>
        <span>
          <Zeichen name="hoch" farbe="#ffe27a" />
        </span>
        <span>Vasallen und Monster geben Erfahrung und Münzen. Jede Stufe bringt einen Punkt für eine deiner vier Fähigkeiten.</span>
      </li>
      <li>
        <span>
          <Zeichen name="muenze" farbe="#ffe27a" />
        </span>
        <span>Am eigenen Stützpunkt (goldene Linie) kaufst du im Laden Gegenstände und baust sie zu größeren zusammen. Oben siehst du immer, was der Gegner hat.</span>
      </li>
      <li>
        <span>
          <Zeichen name="drache" farbe="#ffe27a" />
        </span>
        <span>Yeti, Robbe und der Eisdrache im Dschungel machen dich stärker.</span>
      </li>
    </ul>
  );
}

export function Endblatt({ sieg, grund, kills, team, onNochmal, onZurueck }: { sieg: boolean | null; grund: string; kills: readonly [number, number]; team?: boolean; onNochmal?: () => void; onZurueck: () => void }): React.JSX.Element {
  return (
    <div className={stil.blatt} data-im-spiel="">
      <p className={stil.oben}>{grund}</p>
      <h1>{sieg === null ? 'Unentschieden' : sieg ? 'Sieg!' : 'Niederlage'}</h1>
      <div className={stil.stand}>
        <span>
          {kills[0]}
          <small>{team ? 'dein Team' : 'deine Kills'}</small>
        </span>
        <span>:</span>
        <span>
          {kills[1]}
          <small>Gegner</small>
        </span>
      </div>
      {onNochmal && (
        <button type="button" className={stil.los} onClick={onNochmal}>
          Noch eine Runde
        </button>
      )}
      <button type="button" className={stil.zurueck} onClick={onZurueck}>
        Zurück
      </button>
    </div>
  );
}

export function Allein({ name = 'Du', figur = 'basis', zuViert, onZurueck }: { name?: string; figur?: string; zuViert?: boolean; onZurueck: () => void }): React.JSX.Element {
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
  const [wahl, setWahl] = useState(gemerkterChampion);
  const welt = useRef<Welt>(null as unknown as Welt);
  const bots = useRef<Botkopf[]>([]);
  if (!welt.current) {
    const saat = (Math.random() * 0xffffffff) >>> 0;
    const figuren = BOTFIGUREN.filter((f) => f !== figur);
    // Welchen Champion ein Bot spielt, würfelt die Saat (Sitz = i + 1).
    const botAngabe = (i: number): { name: string; figur: string; bot: boolean; champion: number } => ({ name: BOTNAMEN[(saat + i) % BOTNAMEN.length]!, figur: figuren[(saat + i) % figuren.length]!, bot: true, champion: botChampion(saat, i + 1) });
    // Sitz 0 ist der Mensch; im 2 gegen 2 ist Sitz 2 sein Partner, die Sitze 1 und 3 sind die Gegner.
    welt.current = erzeugeWelt(saat, [{ name, figur, bot: false, champion: wahl }, botAngabe(0), ...(zuViert ? [botAngabe(1), botAngabe(2)] : [])]);
    bots.current = welt.current.helden.slice(1).map(() => neuerBot(welt.current));
    // Nur in der Entwicklung: die Welt zum Nachsehen im Browser.
    if (import.meta.env.DEV) {
      const fenster = window as unknown as { broLegends?: () => Welt; broLegendsWirke?: (sitz: number, platz: number, x: number, z: number, id?: number) => boolean; broLegendsChampion?: (sitz: number, nr: number) => void };
      fenster.broLegends = () => welt.current;
      // Zum Ansehen der Zauber: jeden Champion von Hand wirken lassen — und jedem Sitz einen anderen geben.
      fenster.broLegendsChampion = (sitz, nr) => setzeChampion(welt.current.helden[sitz]!, nr);
      fenster.broLegendsWirke = (sitz, platz, x, z, id = -1) => wirke(welt.current, welt.current.helden[sitz]!, platz, { x, z, id });
    }
  }
  const steuer = useMemo<Steuerung>(
    () => ({
      takt: (dt) => {
        const w = welt.current;
        if (w.ausgang) return;
        bots.current.forEach((b, i) => botSchritt(w, w.helden[i + 1]!, b, dt));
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
      kaufe: (nr) => void kaufe(welt.current, welt.current.helden[0]!, nr),
      verkaufe: (platz) => void verkaufe(welt.current, welt.current.helden[0]!, platz),
      kaufePosten: () => void kaufePosten(welt.current, welt.current.helden[0]!),
      stellePosten: (x, z) => void stellePosten(welt.current, welt.current.helden[0]!, x, z),
    }),
    [],
  );
  const w = welt.current;
  return (
    <Spielbild welt={welt} ich={0} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {!laeuft && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>{zuViert ? `Du und ${w.helden[2]!.name} gegen ${w.helden[1]!.name} und ${w.helden[3]!.name}` : `Allein gegen ${w.helden[1]!.name}`}</p>
          <h1>BroLegends</h1>
          {/* Die Wahl steht sofort in der Welt: So sieht man den Champion schon hinter dem Blatt am Brunnen stehen. */}
          <Championwahl
            wahl={wahl}
            onWahl={(nr) => {
              setzeChampion(w.helden[0]!, nr);
              setWahl(nr);
            }}
          />
          <details className={stil.mehr}>
            <summary>So wird gespielt</summary>
            <Regeln />
          </details>
          <button
            type="button"
            className={stil.los}
            disabled={!geladen}
            onClick={() => {
              klangWecken();
              merkeChampion(wahl);
              setLaeuft(true);
            }}
          >
            {geladen ? 'Los geht’s!' : 'Lädt …'}
          </button>
          <button type="button" className={stil.zurueck} onClick={onZurueck}>
            Zurück
          </button>
        </div>
      )}
      {laeuft && !ende && (
        <button type="button" className={stil.raus} onClick={() => (gehen ? onZurueck() : (setGehen(true), setTimeout(() => setGehen(false), 3000)))}>
          {gehen ? 'Wirklich verlassen?' : '✕'}
        </button>
      )}
      {ende && w.ausgang && (
        <Endblatt team={zuViert} sieg={w.ausgang.sieger === 0} grund={w.ausgang.grund === 'nexus' ? 'Nexus zerstört' : `${w.killZiel} Kills erreicht`} kills={[teamKills(w, 0), teamKills(w, 1)]} onNochmal={onNochmal} onZurueck={onZurueck} />
      )}
    </Spielbild>
  );
}

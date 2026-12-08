/**
 * BroLegends allein gegen den Bot — ohne Server, ohne Tisch. Derselbe Kern
 * wie online, nur dass dieses Gerät alles rechnet. Auch als Probe unter
 * `/probe/brolegends` erreichbar.
 */

import { useMemo, useRef, useState } from 'react';

import { type Botkopf, botSchritt, neuerBot } from './kern/bot';
import { type Welt, erzeugeWelt, kaufe, lerne, schritt, wirke } from './kern/welt';
import { klang, klangWecken } from './klang';
import { Spielbild, type Steuerung } from './Spielbild';
import stil from './brolegends.module.css';

const BOTNAMEN = ['Kalle', 'Fiete', 'Ida', 'Piet', 'Smilla', 'Ole'];
const BOTFIGUREN = ['rennfahrer', 'astronaut', 'lebkuchen', 'kuh', 'weihnacht'];

export function Regeln(): React.JSX.Element {
  return (
    <ul className={stil.regeln}>
      <li>
        <span>🏆</span>
        <span>Zuerst 7 Kills oder den gegnerischen Nexus zerstören.</span>
      </li>
      <li>
        <span>🕹️</span>
        <span>Links laufen. Bleibst du stehen, greift dein Pinguin von selbst an, was in Reichweite ist. Den roten Knopf halten: Er läuft dem nächsten Gegner nach und greift an.</span>
      </li>
      <li>
        <span>✨</span>
        <span>Fähigkeit antippen, dann Gegner, Ort oder Richtung wählen — oder den Knopf ziehen und loslassen.</span>
      </li>
      <li>
        <span>⬆️</span>
        <span>Vasallen und Monster geben Erfahrung und Münzen. Jede Stufe bringt einen Punkt für deinen Pfad.</span>
      </li>
      <li>
        <span>🪙</span>
        <span>Am eigenen Stützpunkt (goldene Linie) kaufst du im Laden Ausrüstung. Oben siehst du immer, was der Gegner hat.</span>
      </li>
      <li>
        <span>🐉</span>
        <span>Yeti, Robbe und der Eisdrache im Dschungel machen dich stärker.</span>
      </li>
    </ul>
  );
}

export function Endblatt({ sieg, grund, kills, onNochmal, onZurueck }: { sieg: boolean | null; grund: string; kills: readonly [number, number]; onNochmal?: () => void; onZurueck: () => void }): React.JSX.Element {
  return (
    <div className={stil.blatt} data-im-spiel="">
      <p className={stil.oben}>{grund}</p>
      <h1>{sieg === null ? 'Unentschieden' : sieg ? 'Sieg!' : 'Niederlage'}</h1>
      <div className={stil.stand}>
        <span>
          {kills[0]}
          <small>deine Kills</small>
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

export function Allein({ name = 'Du', figur = 'basis', onZurueck }: { name?: string; figur?: string; onZurueck: () => void }): React.JSX.Element {
  const [runde, setRunde] = useState(0);
  return <Runde key={runde} name={name} figur={figur} onZurueck={onZurueck} onNochmal={() => setRunde((r) => r + 1)} />;
}

function Runde({ name, figur, onZurueck, onNochmal }: { name: string; figur: string; onZurueck: () => void; onNochmal: () => void }): React.JSX.Element {
  const [laeuft, setLaeuft] = useState(false);
  const [geladen, setGeladen] = useState(false);
  const [gehen, setGehen] = useState(false);
  const [ende, setEnde] = useState(false);
  const welt = useRef<Welt>(null as unknown as Welt);
  const bot = useRef<Botkopf>(null as unknown as Botkopf);
  if (!welt.current) {
    const saat = (Math.random() * 0xffffffff) >>> 0;
    const botFigur = BOTFIGUREN.filter((f) => f !== figur)[saat % (BOTFIGUREN.length - 1)]!;
    welt.current = erzeugeWelt(saat, [
      { name, figur, bot: false },
      { name: BOTNAMEN[saat % BOTNAMEN.length]!, figur: botFigur, bot: true },
    ]);
    bot.current = neuerBot(welt.current);
    // Nur in der Entwicklung: die Welt zum Nachsehen im Browser.
    if (import.meta.env.DEV) (window as unknown as { broLegends?: () => Welt }).broLegends = () => welt.current;
  }
  const steuer = useMemo<Steuerung>(
    () => ({
      takt: (dt) => {
        const w = welt.current;
        if (w.ausgang) return;
        botSchritt(w, w.helden[1], bot.current, dt);
        schritt(w, dt);
        // `schritt` kann das Duell beenden; der Compiler hält `ausgang` nach der Prüfung oben noch für null.
        const aus = w.ausgang as Welt['ausgang'];
        if (aus) {
          setEnde(true);
          if (aus.sieger === 0) klang.sieg();
          else klang.niederlage();
        }
      },
      wirke: (platz, ziel) => void wirke(welt.current, welt.current.helden[0], platz, ziel),
      lerne: (platz, option) => void lerne(welt.current, welt.current.helden[0], platz, option),
      kaufe: (ware) => void kaufe(welt.current, welt.current.helden[0], ware),
    }),
    [],
  );
  const w = welt.current;
  return (
    <Spielbild welt={welt} ich={0} laeuft={laeuft} steuer={steuer} onGeladen={() => setGeladen(true)}>
      {!laeuft && (
        <div className={stil.blatt} data-im-spiel="">
          <p className={stil.oben}>Allein gegen {w.helden[1].name}</p>
          <h1>BroLegends</h1>
          <Regeln />
          <button
            type="button"
            className={stil.los}
            disabled={!geladen}
            onClick={() => {
              klangWecken();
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
        <Endblatt sieg={w.ausgang.sieger === 0} grund={w.ausgang.grund === 'nexus' ? 'Nexus zerstört' : `${w.killZiel} Kills erreicht`} kills={[w.helden[0].kills, w.helden[1].kills]} onNochmal={onNochmal} onZurueck={onZurueck} />
      )}
    </Spielbild>
  );
}

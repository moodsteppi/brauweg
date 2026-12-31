import { useEffect, useState } from 'react';
import type { Sicht, Aktion } from '@brauweg/game-brobluff';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { useTable } from '../useTable';
import { TurnClock, Wartebereich } from '../tisch';
import { Ladekreis } from '../Ladekreis';
import { spiele } from '../klang';
import { Brett } from '../minispiele/brobluff/Brett';
import { KtRaum, kartentischNeu } from '../kartentisch/Kartentisch';
import { figurenAmTisch } from '../kartentisch/pinguine';
import './hub-neu.css';
import './spiel-einstieg.css';

export function BroBluffTable({ tableId, onLeave, onNeu }: { tableId: string; onLeave: () => void; onNeu?: () => void }) {
  const { view, table, error, connected, send, addBot, removeBot, setBotLevel } = useTable<Sicht>(tableId, 'brobluff');
  // Neuer Kartentisch: die Pfahlbau-Taverne (minispiele/brobluff/Taverne.tsx).
  const [ktNeu] = useState(kartentischNeu);
  const ktFiguren = figurenAmTisch(
    Array.from({ length: view?.view.sitze ?? table?.seats.length ?? 0 }, (_, seat) => {
      const x = table?.seats.find((y) => y.seat === seat);
      return { seat, isBot: !x?.accountId, skin: x?.skin };
    }),
  );
  const nummer = view?.view.aufdeckung?.nummer;
  const sieger = view?.view.sieger;
  useEffect(() => { if (nummer) spiele('karte-legen'); }, [nummer]);
  useEffect(() => { if (sieger !== null && sieger !== undefined) spiele(sieger === view?.view.meinSitz ? 'sieg' : 'niederlage'); }, [sieger]);
  if (!view && table?.status === 'waiting') return <Wartebereich tableId={tableId} table={table} error={error} spielerName={text=><span>{text}</span>} addBot={addBot} removeBot={removeBot} setBotLevel={setBotLevel} onLeave={onLeave}/>;
  const name = (sitz: number) => sitz === view?.view.meinSitz ? t('tisch.online.du') : table?.seats.find(s=>s.seat===sitz)?.displayName ?? tf('brobluff.pinguin', { n: sitz + 1 });
  if (ktNeu) {
    return (
      <div className="doko kt kt--brobluff" style={{ '--zoom': 1 } as React.CSSProperties}>
        <KtRaum spiel="brobluff" />
        <header className="doko-top tv-kopf">
          <button type="button" className="doko-icon" onClick={onLeave} aria-label={t('tisch.online.zurSpielauswahl')}>‹</button>
          <div className="tv-kopf-titel"><h1>Bro Bluff</h1><small>{t('brobluff.unter')}</small></div>
          {view && <TurnClock deadline={view.turnDeadline} />}
        </header>
        {view ? (
          <Brett
            sicht={view.view}
            legal={view.legalActions as unknown as Aktion[]}
            name={name}
            onZug={send}
            verbunden={connected}
            fehler={error}
            onNeu={onNeu}
            neu
            figurVon={(sitz) => ktFiguren.get(sitz) ?? 'basis'}
          />
        ) : (
          <Ladekreis text={error ?? t('tisch.online.verbinde')} />
        )}
      </div>
    );
  }
  return <main className="bf-app"><header className="bf-kopf"><button onClick={onLeave} aria-label={t('tisch.online.zurSpielauswahl')}>‹</button><div><h1>Bro Bluff</h1><small>{t('brobluff.unter')}</small></div>{view && <TurnClock deadline={view.turnDeadline}/>}</header>{view ? <Brett sicht={view.view} legal={view.legalActions as unknown as Aktion[]} name={name} onZug={send} verbunden={connected} fehler={error} onNeu={onNeu}/> : <Ladekreis text={error??t('tisch.online.verbinde')}/>}</main>;
}

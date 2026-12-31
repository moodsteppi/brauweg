import { useEffect, useState } from 'react';

import { Ladekreis } from '../Ladekreis';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { TabroBrett } from '../minispiele/tabro/Brett';
import { TabroRegelwerk } from '../minispiele/tabro/Regelwerk';
import type { TabroSicht, TabroZug } from '../minispiele/tabro/sicht';
import { useTischwache } from '../minispiele/partykiste/useTischwache';
import { Wartebereich } from '../tisch';
import { RegelBlattTisch, RegelKnopf } from '../tisch-regeln/TischRegeln';
import { useTable } from '../useTable';

/** Ab so vielen Besetzten darf der Tisch ohne Auffüllen starten (kleinste Sitzzahl des Moduls). */
const MINDESTENS = 4;

/** Der Tisch von Tabro: jeder am eigenen Handy, geredet wird im Raum. Regeln: docs/TABRO.md. */
export function TabroTable({ tableId, onLeave }: { tableId: string; onLeave: () => void }): React.JSX.Element {
  const { view, party, table, error, connected, send, addBot, removeBot, setBotLevel, startNow } =
    useTable<TabroSicht>(tableId, 'tabro');
  const [regeln, setRegeln] = useState(false);
  const v = view?.view ?? null;

  // Geht jemand, beendet der Server die Partie von außen: Das Modul erfährt davon nichts und bliebe in „bereit".
  const abgebrochen = view?.finished === true && v?.fertig === false;

  const erklaereIch = !abgebrochen && v?.phase === 'bereit' && v.rolle === 'erklaerer';
  useTischwache({ aktiv: v !== null && !v.fertig && !abgebrochen, dranSchluessel: erklaereIch ? `zug:${v.zug}` : null });

  const meinTeam = v && v.ich !== null ? v.teams[v.ich] : undefined;
  const ausgang = !v?.fertig || v.sieger === null || meinTeam === undefined ? null : v.sieger === meinTeam ? 'sieg' : 'niederlage';
  useEffect(() => { if (ausgang) spiele(ausgang); }, [ausgang]);

  const name = (sitz: number): string =>
    table?.seats.find((s) => s.seat === sitz)?.displayName ?? tf('tisch.botNummer', { nummer: sitz + 1 });
  const trophaeen = (sitz: number): number | null => {
    const eigene = party?.trophies?.filter((a) => a.seat === sitz) ?? [];
    return eigene.length === 0 ? null : eigene.reduce((n, a) => n + a.delta, 0);
  };

  if (!view && table?.status === 'waiting') {
    return (
      <Wartebereich
        tableId={tableId}
        table={table}
        error={error}
        spielerName={(text) => <span>{text}</span>}
        addBot={addBot}
        removeBot={removeBot}
        setBotLevel={setBotLevel}
        onLeave={onLeave}
        starten={{ ab: MINDESTENS, los: () => startNow() }}
      />
    );
  }

  return (
    <main className="tab-tisch">
      <header className="tab-kopf">
        <button type="button" onClick={onLeave} aria-label={t('tisch.online.zurSpielauswahl')}>‹</button>
        <div>
          <h1>{t('game.tabro')}</h1>
          {v && v.phase !== 'aufstellung' && <small>{tf('tabro.runde', { runde: v.runde, runden: v.runden })}</small>}
        </div>
        <RegelKnopf onClick={() => setRegeln(true)} />
      </header>
      {v && (!connected || error) && <p className="tab-getrennt" role="alert">{error ?? t('tisch.online.verbinde')}</p>}
      {view && v ? (
        <TabroBrett
          sicht={v}
          zuege={view.legalActions as unknown as TabroZug[]}
          frist={v.phase === 'erklaeren' ? view.interludeDeadline : v.phase === 'bereit' ? (view.phaseDeadline ?? null) : null}
          abgebrochen={abgebrochen}
          name={name}
          onZug={(zug) => send(zug as never)}
          trophaeen={trophaeen}
          onEnde={onLeave}
        />
      ) : (
        <Ladekreis text={error ?? t('tisch.online.verbinde')} />
      )}
      {regeln && (
        <RegelBlattTisch titel={t('game.tabro')} onClose={() => setRegeln(false)}><TabroRegelwerk /></RegelBlattTisch>
      )}
    </main>
  );
}

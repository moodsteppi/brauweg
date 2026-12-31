import { useState } from 'react';

import { t } from '../../i18n';
import { TabroBrett } from '../../minispiele/tabro/Brett';
import type { TabroSicht, TabroZug } from '../../minispiele/tabro/sicht';
import { Lobby } from '../../screens/Lobby';

/**
 * Probe unter `/probe/tabro?fall=…`: das ECHTE Brett mit festen Ständen, ohne
 * Server und ohne Anmeldung. Ein Zug wird nicht ausgeführt, die Probe zeigt
 * nur, was an den Server ginge — Regeln kennt der Client hier so wenig wie am
 * Tisch.
 */
const NAMEN = ['Du', 'Mia', 'Ole', 'Jonas', 'Emre', 'Sofia'];

const GRUND: TabroSicht = {
  ich: 0, sitze: 6, phase: 'erklaeren', runde: 2, runden: 3, zug: 3, teams: [0, 1, 0, 1, 0, 1], punkte: [7, 5],
  amTeam: 0, erklaerer: 0, rolle: 'erklaerer', leiter: 0, karteNr: 14,
  karte: { begriff: 'Leuchtturm', verboten: ['Meer', 'Licht', 'Schiffe', 'Küste', 'hoch'] },
  weiterFrei: 2, zugPunkte: 3, letzte: { art: 'erraten', wert: 1 }, letzterZug: null,
  zuWenige: [false, false], botSitze: [], ausgestiegen: [], sieger: null, fertig: false,
};
const LETZTER: TabroSicht['letzterZug'] = {
  runde: 1, team: 1, erklaerer: 3, punkte: 2,
  karten: [
    { begriff: 'Pinguin', art: 'erraten', wert: 1 }, { begriff: 'Schluckauf', art: 'erraten', wert: 1 },
    { begriff: 'Kompass', art: 'verboten', wert: -1 }, { begriff: 'Fähre', art: 'weiter', wert: 0 },
    { begriff: 'Popcorn', art: 'erraten', wert: 1 }, { begriff: 'Ebbe', art: 'offen', wert: 0 },
  ],
};

const FAELLE: Record<string, { sicht: TabroSicht; zuege: TabroZug[]; abgebrochen?: boolean }> = {
  erklaeren: { sicht: GRUND, zuege: [{ art: 'erraten', karte: 14 }, { art: 'weiter', karte: 14 }] },
  waechter: { sicht: { ...GRUND, ich: 1, rolle: 'waechter' }, zuege: [{ art: 'verboten', karte: 14 }] },
  rater: { sicht: { ...GRUND, ich: 2, rolle: 'rater', karte: null }, zuege: [] },
  aufstellung: {
    sicht: { ...GRUND, phase: 'aufstellung', karte: null, letzte: null, erklaerer: null, rolle: 'rater', punkte: [0, 0], botSitze: [5], zuWenige: [false, false] },
    zuege: [{ art: 'los' }, { art: 'mischen' }, ...[0, 1, 2, 3, 4, 5].map((sitz) => ({ art: 'wechsel', sitz }) as const)],
  },
  bereit: { sicht: { ...GRUND, phase: 'bereit', karte: null, letzte: null, letzterZug: LETZTER }, zuege: [{ art: 'los' }, { art: 'auslassen' }] },
  warten: { sicht: { ...GRUND, ich: 1, rolle: 'waechter', phase: 'bereit', karte: null, letzte: null, letzterZug: LETZTER, erklaerer: 2, zuWenige: [false, true] }, zuege: [] },
  abbruch: { sicht: { ...GRUND, phase: 'bereit', karte: null, letzte: null, letzterZug: LETZTER, erklaerer: 2, rolle: 'rater', ausgestiegen: [3] }, zuege: [], abgebrochen: true },
  ende: { sicht: { ...GRUND, phase: 'ende', karte: null, letzte: null, erklaerer: null, letzterZug: LETZTER, sieger: 0, fertig: true, punkte: [11, 8] }, zuege: [] },
};

export function ProbeTabro(): React.JSX.Element {
  const [fall, setFall] = useState(() => new URLSearchParams(window.location.search).get('fall') ?? 'erklaeren');
  const [frist] = useState(() => Date.now() + 47_000);
  const [gesendet, setGesendet] = useState('');
  // Die Spielseite mit den zwei Wegen; „Ein Handy für alle" ist hier ganz spielbar.
  if (fall === 'einstieg') return <Lobby gameId="tabro" onEnter={() => undefined} onBack={() => setFall('erklaeren')} />;
  const f = FAELLE[fall] ?? FAELLE.erklaeren!;
  return (
    <main className="tab-tisch">
      <header className="tab-kopf">
        <span />
        <div><h1>{t('game.tabro')}</h1><small>{gesendet || 'Probe'}</small></div>
        <select value={fall} onChange={(e) => setFall(e.target.value)} aria-label="Fall">
          {['einstieg', ...Object.keys(FAELLE)].map((k) => <option key={k}>{k}</option>)}
        </select>
      </header>
      <TabroBrett key={fall} sicht={f.sicht} zuege={f.zuege} abgebrochen={f.abgebrochen} frist={f.sicht.phase === 'erklaeren' || f.sicht.phase === 'bereit' ? frist : null}
        name={(s) => NAMEN[s] ?? `Platz ${s + 1}`} onZug={(z) => setGesendet(JSON.stringify(z))} onEnde={() => setGesendet('Ende')} />
    </main>
  );
}

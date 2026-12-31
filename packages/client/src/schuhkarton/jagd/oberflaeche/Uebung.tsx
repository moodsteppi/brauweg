/**
 * Die Übung im echten Spiel: dieselbe Szene, dieselben Knöpfe, dieselbe Anzeige. Die Runde dazu läuft hier auf dem Gerät und führt von
 * Aufgabe zu Aufgabe (uebungslauf.ts). Hier wird nur gebaut, getaktet und am Ende gefragt, ob es noch mal sein soll.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TAKT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { ersteGuete } from '../../guete';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { gemerkterSkin } from '../../skin';
import { bereiteVor } from '../modelle/vorrat';
import { Spielablauf } from '../spielablauf';
import { Spielflaeche } from '../Spielflaeche';
import './jagd.css';
import './rahmen.css';
import { Uebungsrunde } from './uebungslauf';

/** War das Gerät länger weg (anderer Reiter), wird nichts nachgeholt. Millisekunden. */
const VERPASST = 500;

function Lauf({ rolle, ab, onNochmal, onFertig }: { rolle: Rolle; ab: number; onNochmal: () => void; onFertig: () => void }): ReactNode {
  const [u] = useState(() => new Uebungsrunde(rolle, gemerkterSkin(), ab)), [ablauf] = useState(() => new Spielablauf((a) => u.tu(a))), [stand, setStand] = useState(u.stand);
  useEffect(() => {
    const takt = 1000 / TAKT, zeige = (): void => ablauf.empfange(u.sicht(), performance.now() / 1000);
    let faellig = performance.now();
    zeige();
    const uhr = setInterval(() => {
      const jetzt = performance.now();
      if (jetzt - faellig > VERPASST) faellig = jetzt;
      for (; faellig <= jetzt && !u.stand.fertig; faellig += takt) { u.schritt(); zeige(); }
      setStand(u.stand);
    }, takt / 2);
    return () => clearInterval(uhr);
  }, [u, ablauf]);
  // Jede geschaffte Aufgabe kommt auch in der Hand an.
  const { n, von, satz, ton, ziel, fertig } = stand, vorher = useRef(0);
  useEffect(() => { if (n > vorher.current || fertig) fuehle('erfuellt'); vorher.current = n; }, [n, fertig]);
  // Esc und B heißen hier dasselbe wie „Fertig“. Vor allen anderen, sonst ginge dahinter das Menü auf.
  useEffect(() => {
    if (!fertig) return;
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onFertig(); } };
    window.addEventListener('keydown', taste, true);
    return () => window.removeEventListener('keydown', taste, true);
  }, [fertig, onFertig]);
  const uebung = useMemo(() => ({ schritt: `${n + 1}/${von}`, satz: fertig ? null : t(`schuhkarton.jagd.uebung.${satz}`), ton, ziel, onUeberspringen: onFertig }), [n, von, satz, ton, ziel, fertig, onFertig]);
  return (
    <>
      <Spielflaeche rolle={rolle} verbunden ablauf={ablauf} tu={(a) => u.tu(a)} onVerlassen={onFertig} uebung={uebung} />
      {fertig && (
        <div className="skj-schluss">
          <div role="dialog" aria-modal="true" aria-label={t('schuhkarton.jagd.uebung.geschafft')}>
            <h2 role="status">{t('schuhkarton.jagd.uebung.geschafft')}</h2>
            <button type="button" className="sk-haupt" autoFocus data-pad-haupt onClick={onFertig}><Symbol art="haken" />{t('schuhkarton.fertig')}</button>
            <button type="button" onClick={onNochmal}><Symbol art="ziel" />{t('schuhkarton.jagd.uebung.nochmal')}</button>
          </div>
        </div>
      )}
    </>
  );
}

/** `ab`: nur für die Vorschauseite. */
export function Uebung({ rolle, ab = 0, onFertig }: { rolle: Rolle; ab?: number; onFertig: () => void }): ReactNode {
  const [mal, setMal] = useState(0), [gebaut, setGebaut] = useState(0);
  // Das Haus entsteht Stück für Stück, damit der Balken läuft. Ab dann gehört es der Szene.
  useEffect(() => bereiteVor(ersteGuete(), setGebaut), [mal]);
  return (
    <div className="skj-schirm skj-uebung" data-rolle={rolle} role="dialog" aria-modal="true" aria-label={t('schuhkarton.jagd.uebung')}>
      {gebaut < 1
        ? <p className="skj-baut" role="status" style={{ '--geladen': gebaut } as CSSProperties}>{t('schuhkarton.laedt')}</p>
        : <Lauf key={mal} rolle={rolle} ab={ab} onNochmal={() => { setGebaut(0); setMal((m) => m + 1); }} onFertig={onFertig} />}
    </div>
  );
}

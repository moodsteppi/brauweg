/** Nach der Runde: wer gewonnen hat und warum, wer entkommen ist, Auszeichnungen, und mit einem Tipp noch einmal. */
import type { ReactNode } from 'react';

import type { MenschStand, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { aktiveSprache, t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { AlienBild, MenschBild } from '../../oberflaeche/rahmen/Figuren';
import './jagd.css';
import './rahmen.css';

/** Titel und Sitz aus der Wertung, in der eigenen Sprache. Was anders aussieht als erwartet, fällt weg, statt zu stören. */
export function auszeichnungen(zusatz: Sicht['zusatz']): { sitz: number; titel: string }[] {
  const roh = zusatz.wertung?.auszeichnungen;
  if (!Array.isArray(roh)) return [];
  return roh.flatMap((a) => {
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.sitz !== 'number') return [];
    const w = a.titel, titel = w && typeof w === 'object' && !Array.isArray(w) ? w[aktiveSprache()] : w;
    return typeof titel === 'string' && titel ? [{ sitz: a.sitz, titel }] : [];
  }).slice(0, 4);
}
const LAGE = { frei: 'frei', glas: 'glas', endgueltig: 'glas', arena: 'arena' } as const satisfies Record<MenschStand['lage'], string>;

export function Ergebnis({ sicht, gastgeber, onNochmal, onVerlassen }: {
  sicht: Sicht;
  /** Name des Gastgebers, auf den gewartet wird; null: Das bin ich selbst. */
  gastgeber: string | null;
  onNochmal: () => void; onVerlassen: () => void;
}): ReactNode {
  const { ergebnis: e, ich, sitze, stand, entkommen } = sicht, sieger = e?.sieger ?? null;
  const gewonnen = sieger === (ich.rolle === 'alien' ? 'alien' : 'menschen');
  const grund = e?.grund ?? 'abgebrochen', preise = auszeichnungen(sicht.zusatz);
  return (
    <div className="skj-schirm skj-ergebnis" data-sieger={sieger ?? undefined} role="dialog" aria-modal="true" aria-label={t('schuhkarton.ende')}>
      <div className="skj-ende-satz">
        {sieger && <small data-sieg={gewonnen || undefined}>{gewonnen ? t('schuhkarton.ende.gewonnen') : t('schuhkarton.ende.verloren')}</small>}
        <h2>{sieger ? t(`schuhkarton.jagd.ende.${sieger}`) : t('schuhkarton.jagd.ende.abgebrochen')}</h2>
        <p>{grund === 'entkommen' ? tn('schuhkarton.jagd.ende.grund.entkommen', entkommen) : t(`schuhkarton.jagd.ende.grund.${grund}`)}</p>
      </div>
      <ul className="skj-ende-leute">
        <li className="skj-ende-alien"><AlienBild laune={sieger === 'alien' ? 'froh' : sieger ? 'traurig' : 'ruhig'} /><b>{sitze.find((s) => s.rolle === 'alien')?.name}</b><span>{t('schuhkarton.rolle.alien')}</span></li>
        {stand.map((s) => {
          const lage = LAGE[s.lage];
          return (
            <li key={s.id} data-lage={lage}>
              <span className="skj-ende-figur"><MenschBild id={s.id} haltung={lage === 'frei' ? 'jubelt' : 'steht'} miene={lage === 'frei' ? 'froh' : lage === 'glas' ? 'erschrocken' : 'ruhig'} /></span>
              <b>{sitze.find((x) => x.mensch === s.id)?.name}</b>
              <span>{t(`schuhkarton.jagd.ende.lage.${lage}`)}</span>
            </li>
          );
        })}
      </ul>
      {preise.length > 0 && (
        <ul className="skj-preise" aria-label={t('schuhkarton.auszeichnungen')}>
          {preise.map((p, i) => <li key={i}><b>{p.titel}</b><span>{sitze.find((s) => s.nr === p.sitz)?.name}</span></li>)}
        </ul>
      )}
      <footer>
        <button type="button" className="sk-still" onClick={onVerlassen}>{t('schuhkarton.verlassen')}</button>
        {gastgeber === null
          ? <button type="button" className="sk-haupt" autoFocus onClick={onNochmal}>{t('schuhkarton.jagd.ende.nochmal')}</button>
          : <p role="status">{tf('schuhkarton.wartetAufGastgeber', { name: gastgeber })}</p>}
      </footer>
    </div>
  );
}

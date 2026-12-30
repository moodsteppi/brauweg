/** Nach der Runde: wer gewonnen hat und warum, wer entkommen und wer im Glas sitzt, Auszeichnungen, und mit einem Tipp noch einmal. */
import type { ReactNode } from 'react';

import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { aktiveSprache, t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { AlienBild, MenschBild } from '../../oberflaeche/rahmen/Figuren';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { skinVon } from '../../skin';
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

export function Ergebnis({ sicht, gastgeber, onNochmal, onVerlassen }: {
  sicht: Sicht;
  /** Name des Gastgebers, auf den gewartet wird; null: Das bin ich selbst. */
  gastgeber: string | null;
  onNochmal: () => void; onVerlassen: () => void;
}): ReactNode {
  const { ergebnis: e, ich, sitze, stand } = sicht, sieger = e?.sieger ?? null;
  const gewonnen = sieger === (ich.rolle === 'alien' ? 'alien' : 'menschen');
  const grund = e?.grund ?? 'abgebrochen', preise = auszeichnungen(sicht.zusatz), frei = stand.filter((s) => s.lage === 'frei').length;
  // Die Mehrheit entscheidet, also steht die Zahl da, sobald es nicht für alle gleich ausging.
  const zahl = frei > 0 && frei < stand.length ? tf('schuhkarton.jagd.ende.zahl', { frei, von: stand.length }) : '';
  const satz = sieger === 'unentschieden' ? t('schuhkarton.jagd.ende.haelfte') : grund === 'geteilt' ? zahl : [t(`schuhkarton.jagd.ende.grund.${grund}`), zahl].filter(Boolean).join(' ');
  return (
    <div className="skj-schirm skj-ergebnis" data-sieger={sieger ?? undefined} role="dialog" aria-modal="true" aria-label={t('schuhkarton.ende')}>
      <div className="skj-ende-satz">
        {(sieger === 'menschen' || sieger === 'alien') && <small data-sieg={gewonnen || undefined}>{gewonnen ? t('schuhkarton.ende.gewonnen') : t('schuhkarton.ende.verloren')}</small>}
        <h2>{sieger ? t(`schuhkarton.jagd.ende.${sieger}`) : t('schuhkarton.jagd.ende.abgebrochen')}</h2>
        <p>{satz}</p>
      </div>
      <ul className="skj-ende-leute">
        <li className="skj-ende-alien"><AlienBild laune={sieger === 'alien' ? 'froh' : sieger === 'menschen' ? 'traurig' : 'ruhig'} /><b>{sitze.find((s) => s.rolle === 'alien')?.name}</b><span>{t('schuhkarton.rolle.alien')}</span></li>
        {stand.map(({ id, lage }) => (
          <li key={id} data-lage={lage}>
            <span className="skj-ende-figur"><MenschBild id={skinVon(sitze, id)} haltung={lage === 'frei' ? 'jubelt' : 'steht'} miene={lage === 'frei' ? 'froh' : lage === 'haus' ? 'ruhig' : 'erschrocken'} /></span>
            <b>{sitze.find((x) => x.mensch === id)?.name}</b>
            <span>{t(`schuhkarton.jagd.ende.lage.${lage}`)}</span>
          </li>
        ))}
      </ul>
      {preise.length > 0 && (
        <ul className="skj-preise" aria-label={t('schuhkarton.auszeichnungen')}>
          {preise.map((p, i) => <li key={i}><b>{p.titel}</b><span>{sitze.find((s) => s.nr === p.sitz)?.name}</span></li>)}
        </ul>
      )}
      <footer>
        <button type="button" className="sk-still" data-pad-zurueck="waehlen" onClick={onVerlassen}><Symbol art="verlassen" />{t('schuhkarton.verlassen')}</button>
        {gastgeber === null
          ? <button type="button" className="sk-haupt" autoFocus data-pad-haupt onClick={onNochmal}><Symbol art="nochmal" />{t('schuhkarton.jagd.ende.nochmal')}</button>
          : <p role="status">{tf('schuhkarton.wartetAufGastgeber', { name: gastgeber })}</p>}
      </footer>
    </div>
  );
}

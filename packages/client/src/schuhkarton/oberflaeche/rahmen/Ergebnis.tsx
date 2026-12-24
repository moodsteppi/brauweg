/** Nach der Runde: wer gewonnen hat und warum, was an den vier Tagen geschah, und mit einem Tipp noch einmal. */
import type { ReactNode } from 'react';

import type { Lobby } from '@brauweg/schuhkarton-kern/protokoll';
import type { Json, MenschId, Sicht } from '@brauweg/schuhkarton-kern/typen';

import { aktiveSprache, t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Kopf } from '../spiel/kopf';
import { AlienBild, MenschBild } from './Figuren';
import { vorfallName, warum } from './texte';
import { TAGE, wichtigste, type Verlauf } from './verlauf';

const MENSCHEN: readonly MenschId[] = [0, 1, 2];

/**
 * Auszeichnungen aus wertung.ts, falls es welche gibt: `teile.wertung.auszeichnungen` als Liste von
 * `{ sitz, titel }`, der Titel als Text oder je Sprache. Was anders aussieht, fällt weg, statt zu stören.
 */
export function auszeichnungen(teile: Sicht['teile']): { sitz: number; titel: string }[] {
  const roh: Json | undefined = teile.wertung?.auszeichnungen;
  if (!Array.isArray(roh)) return [];
  return roh.flatMap((a) => {
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.sitz !== 'number') return [];
    const w = a.titel, titel = w && typeof w === 'object' && !Array.isArray(w) ? w[aktiveSprache()] : w;
    return typeof titel === 'string' && titel ? [{ sitz: a.sitz, titel }] : [];
  }).slice(0, 4);
}

export function Ergebnis({ kopf, sitze, teile, verlauf, lobby, onTauschen, onWarteraum, onVerlassen }: {
  kopf: Kopf; sitze: Sicht['sitze']; teile: Sicht['teile']; verlauf: Verlauf; lobby: Lobby;
  onTauschen: () => void; onWarteraum: () => void; onVerlassen: () => void;
}): ReactNode {
  const { ergebnis: e } = kopf, sieger = e?.sieger ?? null;
  const gewonnen = sieger === (kopf.rolle === 'alien' ? 'alien' : 'menschen');
  const chef = lobby.gastgeber === lobby.ich;
  const name = (m: MenschId): string => sitze.find((s) => s.mensch === m)?.name ?? '';
  const preise = auszeichnungen(teile);
  const dabei = MENSCHEN.filter((m) => sitze.some((s) => s.mensch === m));
  return (
    <div className="sk-ergebnis" role="dialog" aria-modal="true" aria-label={t('schuhkarton.ende')}>
      <div className="sk-ergebnis-bild" aria-hidden="true">
        <AlienBild laune={sieger === 'alien' ? 'froh' : sieger === 'menschen' ? 'traurig' : 'ruhig'} />
        {dabei.map((m) => <MenschBild key={m} id={m} haltung={sieger === 'menschen' ? 'jubelt' : 'steht'} miene={sieger === 'alien' ? 'erschrocken' : 'froh'} />)}
      </div>
      <div className="sk-ergebnis-satz">
        {sieger && <small data-sieg={gewonnen || undefined}>{gewonnen ? t('schuhkarton.ende.gewonnen') : t('schuhkarton.ende.verloren')}</small>}
        <h2>{sieger === 'menschen' ? t('schuhkarton.ende.menschen') : sieger === 'alien' ? t('schuhkarton.ende.alien') : t('schuhkarton.ende')}</h2>
        <p>{warum(e, kopf)}</p>
      </div>
      <ol className="sk-tage">
        {TAGE.map((tag) => {
          const b = verlauf.tage[tag], zeilen = wichtigste(b);
          return (
            <li key={tag} data-leer={!b.gesehen || undefined}>
              <b>{tf('schuhkarton.tag', { n: tag })}</b>
              {b.gesehen && <span className="sk-tag-herz" role="img" aria-label={tn('schuhkarton.tag.herzen', b.herzen)}><svg className="sk-herz" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15 2 11 2 7.5A5 5 0 0 1 12 6A5 5 0 0 1 22 7.5C22 11 19 15 12 21Z" /></svg>{b.herzen}</span>}
              <ul>
                {!b.gesehen ? <li>{t('schuhkarton.tag.verpasst')}</li>
                  : zeilen.length === 0 ? <li>{t('schuhkarton.tag.ruhig')}</li>
                    : zeilen.map(({ vorfall, mal }, i) => <li key={i} data-art={vorfall.art}>{vorfallName(vorfall, name)}{mal > 1 && ` ×${mal}`}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>
      {preise.length > 0 && (
        <ul className="sk-preise" aria-label={t('schuhkarton.auszeichnungen')}>
          {preise.map((p, i) => <li key={i}><b>{p.titel}</b> {sitze.find((s) => s.nr === p.sitz)?.name}</li>)}
        </ul>
      )}
      <div className="sk-ergebnis-fuss">
        <button type="button" className="sk-still" onClick={onVerlassen}>{t('schuhkarton.verlassen')}</button>
        {chef ? (
          <>
            <button type="button" onClick={onWarteraum}>{t('schuhkarton.warteraum')}</button>
            <button type="button" className="sk-haupt sk-riesig" onClick={onTauschen}>{t('schuhkarton.rollenTauschen')}</button>
          </>
        ) : <p role="status">{tf('schuhkarton.wartetAufGastgeber', { name: lobby.leute.find((p) => p.id === lobby.gastgeber)?.name ?? '' })}</p>}
      </div>
    </div>
  );
}

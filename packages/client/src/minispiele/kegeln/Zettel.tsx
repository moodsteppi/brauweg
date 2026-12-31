/** Der Bowling-Zettel: je Spieler eine Zeile mit allen Durchgängen. */
import type { Bogen } from '@brauweg/game-kegeln/wertung';
import { t } from '../../i18n';

export function Zettel({ namen, farben, boegen, durchgaenge, amZug, kompakt = false }: {
  namen: readonly string[]; farben: readonly string[]; boegen: readonly Bogen[]; durchgaenge: number; amZug: number | null; kompakt?: boolean;
}): React.JSX.Element {
  return (
    <div className={`kg-zettel${kompakt ? ' ist-kompakt' : ''}`} role="table" aria-label={t('kegeln.stand')} style={{ ['--dg' as string]: durchgaenge } as React.CSSProperties}>
      <div className="kg-zettel-kopf" role="row">
        <span role="columnheader">{t('kegeln.stand.spieler')}</span>
        {Array.from({ length: durchgaenge }, (_, i) => <span role="columnheader" key={i}>{i + 1}</span>)}
        <span role="columnheader">Σ</span>
      </div>
      {boegen.map((b, s) => (
        <div role="row" key={s} className={`kg-zettel-zeile${amZug === s ? ' ist-dran' : ''}`}>
          <span role="rowheader" className="kg-zettel-name"><i style={{ background: farben[s] }} />{namen[s]}</span>
          {Array.from({ length: durchgaenge }, (_, f) => {
            const d = b.durchgaenge[f];
            const letzter = f === durchgaenge - 1;
            const felder = letzter ? 3 : 2;
            const zeichen = d ? (d.wuerfe[0] === 10 && !letzter ? ['', 'X'] : d.zeichen) : [];
            return (
              <span role="cell" key={f} className={`kg-durchgang${b.laufend === f && amZug === s ? ' ist-laufend' : ''}`}>
                <span className="kg-wuerfe">{Array.from({ length: felder }, (_, k) => <b key={k} data-z={zeichen[k] ?? ''}>{zeichen[k] ?? ''}</b>)}</span>
                <span className="kg-summe">{d?.summe ?? ''}</span>
              </span>
            );
          })}
          <span role="cell" className="kg-gesamt">{b.gesamt}</span>
        </div>
      ))}
    </div>
  );
}

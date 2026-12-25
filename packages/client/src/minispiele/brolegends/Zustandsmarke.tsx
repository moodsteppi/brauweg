import { zahl } from '../../i18n/format';
import { ZUSTAENDE, type Zustand } from './kern/faehigkeiten';
import stil from './brolegends.module.css';

/** Ein Zustand als Wort in seiner Farbe; mit `dauer` läuft die Zeit dahinter mit. */
export function Zustandsmarke({ z, dauer }: { z: Zustand; dauer?: number }): React.JSX.Element {
  const k = ZUSTAENDE[z];
  return (
    <em className={stil.zustand} style={{ '--farbe': k.farbe } as React.CSSProperties} title={k.text}>
      {k.wort}
      {dauer !== undefined && dauer > 0 ? ` ${dauer >= 1 ? Math.ceil(dauer) : zahl(dauer, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}` : ''}
    </em>
  );
}

/**
 * BroLegends: ein Siegel — das Bild einer Fähigkeit, eines Gegenstands, Elements oder Zustands in seinem Rahmen,
 * mit leichtem Leben (Tom, 14.12.2026: „wie bei League of Legends … mit leichten Animationen, Glühen, Schimmern,
 * Partikeln"). Ist das gemalte Bild da (bilder.ts), zeigt es das; sonst das gezeichnete Zeichen (Zeichen.tsx).
 *
 * Keine Emojis (docs/BROLEGENDS.md).
 */

import { type Bildgruppe, bildUrl } from './bilder';
import { Zeichen } from './Zeichen';
import stil from './siegel.module.css';

export interface SiegelProps {
  gruppe: Bildgruppe;
  /** Kennung: Fähigkeit oder Gegenstand (`id`), Element (`eis` …), Zustand. */
  name: string;
  /** Name in `Zeichen.tsx`, falls er von `name` abweicht (Elemente: `el-eis`). */
  zeichen?: string;
  farbe?: string;
  /** Kantenlänge in Pixeln. */
  groesse?: number;
  /** rund (Elemente, Zustände) oder Kachel (Fähigkeiten, Gegenstände). */
  form?: 'rund' | 'kachel';
  /** Glühen, Schimmer und Funken — für das, was gerade wichtig ist (Draft-Karte, gewählter Gegenstand). */
  lebendig?: boolean;
  /** Abgedunkelt (gesperrt, nicht leistbar). */
  matt?: boolean;
  className?: string;
}

export function Siegel({ gruppe, name, zeichen, farbe = '#ffe9a8', groesse = 48, form, lebendig, matt, className }: SiegelProps): React.JSX.Element {
  const url = bildUrl(gruppe, name);
  const rund = (form ?? (gruppe === 'elemente' || gruppe === 'zustaende' ? 'rund' : 'kachel')) === 'rund';
  return (
    <span
      className={`${stil.siegel} ${className ?? ''}`}
      data-rund={rund ? '' : undefined}
      data-lebendig={lebendig ? '' : undefined}
      data-matt={matt ? '' : undefined}
      data-bild={url ? '' : undefined}
      style={{ '--farbe': farbe, '--groesse': `${groesse}px` } as React.CSSProperties}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" draggable={false} /> : <Zeichen name={zeichen ?? name} farbe={farbe} />}
      {lebendig && (
        <>
          <i className={stil.funke} />
          <i className={stil.funke} />
          <i className={stil.funke} />
        </>
      )}
    </span>
  );
}

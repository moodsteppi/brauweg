import type { BauForm, BauItem, BauZauber } from '@brauweg/building-kern';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { BroIcon, type BroSymbol } from '../BroIcon';
import { BauVorschau } from './BauVorschau';
import { formName, itemText } from './texte';

const symbole: Record<BauZauber, BroSymbol> = { anker: 'anker', plattform: 'plattform', stein: 'stein', schwere: 'gewicht', eis: 'eis' };
export function ItemBild({ art }: { art?: BauZauber }): React.JSX.Element {
  return <span className={`bb-itembild bb-itembild-${art ?? 'leer'}`} aria-hidden="true"><BroIcon name={art ? symbole[art] : 'zufall'} /><i /><i /></span>;
}
/** Dieselbe Vorschau für Bühne, Solotraining und Handy. */
export function BauVorrat({ form, item, itemIn = 0, ende = false }: { form: BauForm; item?: BauItem; itemIn?: number; ende?: boolean }): React.JSX.Element {
  return <div className="bb-vorrat" aria-label={t('broremote.vorrat')}>
    <div className="bb-vorratplatz bb-vorratteil" title={tf('broremote.vorrat.teil', { name: formName(form) })}><small>{t('broremote.vorrat.naechstes')}</small><BauVorschau form={form} /><span>{formName(form)}</span></div>
    <div className={`bb-vorratplatz bb-vorratitem${item ? ' bb-item-da' : ''}`} key={item?.nummer ?? 'leer'} title={item ? itemText(item.art, 'text') : t('broremote.vorrat.nachschub')}>
      <small>{t('broremote.vorrat.item')}</small><ItemBild art={item?.art} /><span>{item ? itemText(item.art, 'name') : ende ? t('broremote.vorrat.vorbei') : tf('broremote.vorrat.in', { n: itemIn })}</span>
    </div>
  </div>;
}

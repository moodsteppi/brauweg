import { t } from '../../i18n';
import { inselAusSeed } from './gelaende';
import { weltText } from './texte';
import { WELTEN } from './welten';
import './brotanks.css';
export function Kartenwahl({wahl, waehlen, gesperrt = false}: {wahl: number; waehlen(n: number): void; gesperrt?: boolean}) {
 return <section className="bt-kartenwahl" aria-label={t('brotanks.karte')}>
  <div className="bt-kartenkopf"><div><span className="br-kicker">{t('brotanks.karte.kicker')}</span><h2>{t('brotanks.karte.titel')}</h2></div><button type="button" disabled={gesperrt} aria-pressed={wahl === -1} onClick={() => waehlen(-1)}>✦ {t('brotanks.karte.zufall')}</button></div>
  <div className="bt-kartenraster">{WELTEN.map((w,i)=><button type="button" key={w.id} disabled={gesperrt} aria-pressed={wahl === i} onClick={()=>waehlen(i)} className="bt-karte">
   <span className="bt-kartenbild"><img src={w.bild} alt="" loading="lazy"/><svg viewBox="0 0 512 160" aria-hidden="true"><path d={`M0 160 ${Array.from(inselAusSeed(73,i), (h,x)=>`L${x} ${130-h*6}`).join(" ")} L512 160Z`} fill={w.farben[1]} stroke={w.kruste} strokeWidth="3"/></svg></span><span className="bt-kartentext"><strong>{weltText(i, 'name')}</strong><small>{weltText(i, 'text')}</small><b>{wahl === i ? t('brotanks.karte.gewaehlt') : t('brotanks.karte.waehlen')}</b></span>
  </button>)}</div>
 </section>;
}

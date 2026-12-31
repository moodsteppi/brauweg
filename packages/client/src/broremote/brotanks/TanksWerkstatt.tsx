import { TANKS_ITEMS, type BotStufe, type TanksOptionen } from '@brauweg/broremote-kern';
import { t } from '../../i18n';
import { Kartenwahl } from './Kartenwahl';
import { taktikText } from './texte';
import './brotanks.css';
export const BOT_STUFEN: readonly BotStufe[] = ['leicht','mittel','schwer'];
export function TanksKopf() {
  return <header className="bt-werkstattkopf"><img src="/broremote/taktik/werkstatt.webp" alt={t('brotanks.kopf.bild')}/><div><span className="br-kicker">BROTANKS · {t('brotanks.kopf.werkstatt')}</span><h1>{t('brotanks.kopf.titel1')}<br/>{t('brotanks.kopf.titel2')}</h1><p>{t('brotanks.kopf.text')}</p><span className="bt-werkstattplakette">{t('brotanks.kopf.umfang')}</span></div></header>;
}
export function TanksEinstellungen({wert,aendern,gesperrt=false}: {wert:TanksOptionen;aendern(v:TanksOptionen):void;gesperrt?:boolean}) {
  return <section className="bt-einstellungen" aria-label={t('brotanks.einstellen')}><div className="bt-einstellungsraster">
    <fieldset disabled={gesperrt}><legend>{t('brotanks.einstellen.modus')}</legend><div className="bt-auswahlpaar">{(['einzel','team'] as const).map(m=><button type="button" key={m} aria-pressed={wert.modus===m} onClick={()=>aendern({...wert,modus:m})}><span aria-hidden="true">{m==='einzel'?'✦':'✦ ✦'}</span><strong>{m==='einzel'?t('brotanks.modus.einzel'):t('brotanks.modus.team')}</strong><small>{m==='einzel'?t('brotanks.modus.einzel.text'):t('brotanks.modus.team.text')}</small></button>)}</div></fieldset>
    <fieldset disabled={gesperrt}><legend>{t('brotanks.einstellen.dauer')}</legend><div className="bt-auswahlpaar">{([1,3] as const).map(n=><button type="button" key={n} aria-pressed={wert.serie===n} onClick={()=>aendern({...wert,serie:n})}><span aria-hidden="true">{n===1?'1':'3'}</span><strong>{n===1?t('brotanks.serie.1'):t('brotanks.serie.3')}</strong><small>{n===1?t('brotanks.serie.1.text'):t('brotanks.serie.3.text')}</small></button>)}</div></fieldset>
  </div><p className="bt-regelhinweis">{wert.modus==='team'?t('brotanks.regel.team'):t('brotanks.regel.einzel')} {t('brotanks.regel.vorrat')} {wert.serie===3?t('brotanks.regel.serie'):''}</p>
  <Kartenwahl wahl={wert.karte ?? -1} waehlen={karte=>aendern({...wert,karte:karte<0?undefined:karte})} gesperrt={gesperrt}/></section>;
}
export function BotAuswahl({wert,aendern}: {wert:BotStufe;aendern(b:BotStufe):void}) {
  return <fieldset className="bt-botstufen"><legend>{t('brotanks.bots')}</legend><div>{BOT_STUFEN.map(b=><button type="button" key={b} aria-pressed={wert===b} onClick={()=>aendern(b)}><strong>{t(`broremote.stufe.${b}`)}</strong><small>{t(`brotanks.bots.${b}`)}</small></button>)}</div></fieldset>;
}
export function TanksAusstattung() {
  return <section className="bt-ausstattung"><span className="br-kicker">{t('brotanks.reserve.kicker')}</span><h2>{t('brotanks.reserve.titel')}</h2><p>{t('brotanks.reserve.text')}</p><div>{TANKS_ITEMS.map(id=><article key={id}><img src={`/broremote/taktik/${id}.webp`} alt="" loading="lazy"/><strong>{taktikText(id,'name')}</strong><small>{taktikText(id,'text')}</small><b>1×</b></article>)}</div></section>;
}

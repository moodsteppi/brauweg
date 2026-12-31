import { useEffect, useRef, useState } from 'react';
import type { ArtiPrivat, BotStufe, PanzerDesign, TanksModus, TanksVerlauf } from '@brauweg/broremote-kern';
import { api } from '../../api';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { PANZER, TanksBuch, tanksChronik, tanksNotieren, tanksStatistik, panzerFreigaben } from './fortschritt';
import { panzerText } from './texte';
export function TanksGarage({waehlen}:{waehlen?(d:PanzerDesign):void}) {
  const [runden,setRunden]=useState(tanksChronik),[konto,setKonto]=useState<TanksVerlauf|null>(null),[text,setText]=useState(''),[arbeitet,setArbeitet]=useState(false),[design,setDesign]=useState<PanzerDesign>('klassisch');
  const aktuell=useRef(waehlen);aktuell.current=waehlen;
  useEffect(()=>{let da=true;void api.tanksVerlauf().then(v=>{if(da)setKonto(v);}).catch(()=>undefined);const update=()=>setRunden(tanksChronik());window.addEventListener('brauweg:tanksfortschritt',update);return()=>{da=false;window.removeEventListener('brauweg:tanksfortschritt',update);};},[]);
  const statistik=konto?.statistik??tanksStatistik(runden.filter(r=>!r.konto));
  const frei=konto?.designs??panzerFreigaben(statistik);
  const schluessel=`brauweg.brotanks.design.${konto?.konto??'gast'}`;
  useEffect(()=>{let wert:PanzerDesign='klassisch';try{const d=localStorage.getItem(schluessel) as PanzerDesign;if(frei.includes(d))wert=d;}catch{/* Ohne Speicher bleibt die Werkstatt-Lackierung. */}setDesign(wert);aktuell.current?.(wert);},[schluessel,frei.join(',')]);
  const offen=runden.filter(r=>r.konto===konto?.konto&&r.konto&&r.muenzen===undefined);
  return <section className="bt-garage" aria-label={t('brotanks.garage')}><div className="bt-kartenkopf"><div><span className="br-kicker">{konto?t('brotanks.garage.konto'):t('brotanks.garage.geraet')}</span><h2>{t('brotanks.garage')}</h2></div><span className="bt-werkstattplakette">{konto?tf('brotanks.garage.rest',{n:konto.restMuenzen}):t('brotanks.garage.motto')}</span></div>
    <div className="bt-statistik">{[[statistik.partien,t('brotanks.statistik.partien')],[statistik.siege,t('brotanks.statistik.siege')],[statistik.schaden,t('brotanks.statistik.schaden')],[tf('brotanks.prozent',{n:statistik.schuesse?Math.round(statistik.treffer/statistik.schuesse*100):0}),t('brotanks.statistik.quote')]].map(([zahl,name])=><div key={name}><strong>{zahl}</strong><small>{name}</small></div>)}</div>
    <div className="bt-lackierungen">{PANZER.map(p=><button type="button" key={p.id} disabled={!frei.includes(p.id)} aria-pressed={design===p.id} onClick={()=>{setDesign(p.id);waehlen?.(p.id);try{localStorage.setItem(schluessel,p.id);}catch{setText(t('brotanks.garage.nurJetzt'));}}}><img src="/broremote/ausbau/panzer.webp" style={{filter:p.filter}} alt=""/><strong>{panzerText(p.id,'name')}</strong><small>{frei.includes(p.id)?design===p.id?t('brotanks.garage.gewaehlt'):t('brotanks.garage.waehlen'):panzerText(p.id,'bedingung')}</small></button>)}</div>
    <p className="br-leise">{t('brotanks.garage.regeln')}</p>
    {!!offen.length&&<button className="br-knopf br-sekundaer" disabled={arbeitet} onClick={()=>{setArbeitet(true);void(async()=>{try{for(const r of offen){const a=await api.tanksErgebnis(r.partie,r.ergebnis);tanksNotieren({...r,muenzen:a.muenzen});}setKonto(await api.tanksVerlauf());setText(t('brotanks.garage.abgeglichen'));}catch{setText(t('brotanks.garage.keinKonto'));}finally{setArbeitet(false);}})();}}>{tf('brotanks.garage.abgleich',{n:offen.length})}</button>}
    {text&&<p role="status">{text}</p>}
  </section>;
}
export function TanksWertung({partie,arti,modus,spielerzahl,bots,stufe}:{partie:string;arti:ArtiPrivat|null;modus:TanksModus;spielerzahl:number;bots:number;stufe:BotStufe}) {
  const buch=useRef<TanksBuch|null>(null),gemeldet=useRef(false);const [text,setText]=useState(()=>t('brotanks.wertung.speichert'));
  useEffect(()=>{if(arti&&arti.phase!=='ende'&&!buch.current)buch.current=new TanksBuch(partie,modus);},[partie,modus,arti?.phase]);
  useEffect(()=>{if(arti?.phase!=='ende'||gemeldet.current)return;gemeldet.current=true;
    if(!buch.current){setText(t('brotanks.wertung.nichtGestartet'));return;}
    const gewonnen=arti.gewonnen;
    void buch.current.speichern({modus,spielerzahl:arti.spielerzahl??spielerzahl,bots,stufe,gewonnen,aufgegeben:!!arti.aufgegeben,platz:arti.platz,schaden:arti.schaden??0,schuesse:arti.schuesse??0,treffer:arti.treffer??0,dauer:arti.dauer??0}).then(setText);
  },[arti?.phase]);
  if(arti?.phase!=='ende')return null;
  return <div className="bt-wertung" role="status"><strong>{t('brotanks.wertung')}</strong><p>{tf('brotanks.wertung.zahlen',{schaden:arti.schaden??0,treffer:arti.treffer??0,schuesse:arti.schuesse??0})}</p><p>{text}</p></div>;
}

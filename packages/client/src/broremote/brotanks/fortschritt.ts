import { panzerFreigaben, type TanksErgebnis, type TanksStatistik, type PanzerDesign } from '@brauweg/broremote-kern';
import { api } from '../../api';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
export type TanksEintrag = { partie:string; am:string; ergebnis:TanksErgebnis; konto?:string; muenzen?:number };
const SCHLUESSEL='brauweg.brotanks.chronik.v1';
export const LEERE_STATISTIK:TanksStatistik={partien:0,siege:0,schaden:0,schuesse:0,treffer:0};
export function tanksChronik():TanksEintrag[] {
  try {const a:unknown=JSON.parse(localStorage.getItem(SCHLUESSEL)??'[]');return Array.isArray(a)?a.filter(e=>e&&typeof e.partie==='string'&&typeof e.am==='string'&&e.ergebnis&&typeof e.ergebnis.gewonnen==='boolean'&&['schaden','schuesse','treffer','dauer'].every(k=>Number.isFinite(e.ergebnis[k])&&e.ergebnis[k]>=0)):[];}catch{return [];}
}
export function tanksNotieren(e:TanksEintrag):boolean {
  try {localStorage.setItem(SCHLUESSEL,JSON.stringify([e,...tanksChronik().filter(r=>r.partie!==e.partie||r.konto!==e.konto)]));window.dispatchEvent(new Event('brauweg:tanksfortschritt'));return true;}catch{return false;}
}
export function tanksStatistik(runden:readonly TanksEintrag[]):TanksStatistik {
  return runden.filter(r=>!r.ergebnis.aufgegeben).reduce((s,{ergebnis:e})=>({partien:s.partien+1,siege:s.siege+(e.gewonnen?1:0),schaden:s.schaden+e.schaden,schuesse:s.schuesse+e.schuesse,treffer:s.treffer+e.treffer}),{...LEERE_STATISTIK});
}
export class TanksBuch {
  private readonly start:Promise<{konto:string}|null>;
  constructor(readonly partie:string,modus:TanksErgebnis['modus']) {this.start=api.tanksStart(partie,modus).catch(()=>null);}
  async speichern(ergebnis:TanksErgebnis):Promise<string> {
    const start=await this.start;
    const eintrag:TanksEintrag={partie:this.partie,am:new Date().toISOString(),ergebnis,...(start?{konto:start.konto}:{})};
    const lokal=tanksNotieren(eintrag);
    if(!start)return lokal?t('brotanks.wertung.geraet'):t('brotanks.wertung.ohneSpeicher');
    try {const a=await api.tanksErgebnis(this.partie,ergebnis);tanksNotieren({...eintrag,muenzen:a.muenzen});return a.muenzen===0?t('brotanks.wertung.kontoLeer'):tf('brotanks.wertung.konto',{n:a.muenzen});}
    catch{return t('brotanks.wertung.vorgemerkt');}
  }
}
/** Lackierungen in der Reihenfolge der Garage. Name und Bedingung stehen im Wörterbuch (texte.ts). */
export const PANZER: {id:PanzerDesign;filter:string}[]=[
  {id:'klassisch',filter:'none'},
  {id:'kupfer',filter:'sepia(.7) saturate(1.4)'},
  {id:'polar',filter:'saturate(.25) brightness(1.3)'},
  {id:'royal',filter:'hue-rotate(75deg) saturate(1.5)'},
];
export {panzerFreigaben};

import { describe, expect, it } from 'vitest';
import { beginnen, botZug, geberWaehlt, naechsteRunde, punkte, spielen, type Spiel, type AssRegel } from './spiel';
import type { Card } from '../../protocol';

const hand = (text: string): Card[] => text.split(' ').map((k,i) => ({id:i, suit:k[0]!, rank:k.slice(1)}));
const plaetze = (n: number) => Array.from({length:n}, (_,i) => ({name:String(i),bot:true}));
const regeln = { asse:'feuer' as const, geberwahl:false };
function tisch(haende: string[], asse: AssRegel = 'feuer'): Spiel {
  const s = beginnen(plaetze(haende.length), { ...regeln, asse });
  return { ...s, phase:'zug', dran:0, klopfer:null, sitze:haende.map((h,i) => ({...s.sitze[i]!, leben:3, hand:hand(h)})), mitte:hand('H7 D9 C8') };
}
describe('Schwimmen', () => {
  it('wertet Farben, Drilling und alle drei Assregeln', () => {
    expect(punkte(hand('HA H10 SK'),'feuer')).toBe(21);
    expect(punkte(hand('H7 D7 S7'),'feuer')).toBe(30.5);
    expect(punkte(hand('HA HK HQ'),'feuer')).toBe(31);
    for(const [regel,wert] of [['feuer',31],['verlust',0],['drilling',30.5]] as const) expect(punkte(hand('HA CA SA'),regel)).toBe(wert);
  });
  it('klopfen erlaubt allen anderen genau einen Zug; allein letzter Klopfer verliert zwei', () => {
    let s=tisch(['C7 H8 S9','H10 H8 D7','D8 D7 H9']);
    s=spielen(s,{art:'klopfen'});
    expect(()=>spielen(s,{art:'klopfen'})).toThrow();
    s=spielen(s,{art:'passen'});
    expect(s.phase).toBe('zug');
    s=spielen(s,{art:'passen'});
    expect(s.phase).toBe('wertung');
    expect(s.sitze.map(p=>p.leben)).toEqual([1,3,3]);
  });
  it('gleichauf Letzte verlieren je eins. Null Leben schwimmt, danach scheidet man aus', () => {
    let s=tisch(['C7 H8 S9','S7 D8 H9','D8 D7 H9']);
    s.sitze[0]!.leben=1; s.sitze[1]!.leben=0;
    for(const art of ['klopfen','passen','passen'] as const) s=spielen(s,{art});
    expect(s.sitze.map(p=>p.leben)).toEqual([0,-1,3]);
    const neu=naechsteRunde(s);
    expect(neu.geber).toBe(2); expect(neu.sitze[1]!.hand).toEqual([]);
  });
  it('die Geberwahl prüft sofort, wer 31 oder die drei Straf-Asse erhalten hat', () => {
    const s=tisch(['C7 H8 S9','H8 C7 D9']);
    const neu=geberWaehlt({...s,phase:'geberwahl',mitte:hand('CA CK CJ')},true);
    expect(neu.phase).toBe('wertung');expect(neu.sitze[1]!.leben).toBe(2);
    const schlecht=geberWaehlt({...s,regeln:{...regeln,asse:'verlust'},phase:'geberwahl',mitte:hand('CA SA HA')},true);
    expect(schlecht.sitze[0]!.leben).toBe(2);
  });
  it('ein Einzeltausch mit 31 beendet auch die laufende Klopfrunde sofort', () => {
    const s=tisch(['HA H10 C7','CK D9 S8']);s.mitte=hand('HJ C9 D7');s.klopfer=1;
    const neu=spielen(s,{art:'tausch',eigen:2,mitte:0});
    expect(neu.phase).toBe('wertung');expect(neu.sitze[1]!.leben).toBe(2);
    expect(neu.mitte[0]!.rank).toBe('7');
  });
  it('Bot klopft bei 27 und wechselt eine schlechte Hand komplett, wenn das besser ist',()=>{
    const s=tisch(['C9 C10 C8','SK D8 HA']);
    expect(botZug(s)).toEqual({art:'klopfen'});
    expect(botZug({...tisch(['C7 H8 S9','DK D8 HA']), mitte:hand('D7 D9 D10')}).art).toBe('alle');
  });
  it('erneuert die Mitte auch mit nur zwei Stockkarten bei neun Plätzen', () => {
    let seed=2026;
    const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
    let live=beginnen(plaetze(9),regeln,rng);
    expect(live.phase).toBe('zug');
    for(let i=0;i<9;i++) live=spielen(live,{art:'passen'});
    expect(live.mitte.length).toBe(3);expect(live.paesse).toBe(0);
    expect(new Set([...live.sitze.flatMap(p=>p.hand),...live.mitte,...live.stapel,...live.ablage].map(k=>k.id)).size).toBe(32);
  });
  it('beendet Botpartien mit zwei bis neun Plätzen mit einem Gewinner', () => {
    for(let n=2;n<=9;n++) {
      let seed=n;
      const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
      let s=beginnen(plaetze(n),{geberwahl:true,asse:'feuer'},rng);
      let schritte=0;
      while(s.phase!=='ende' && ++schritte<5000) {
        if(s.phase==='wertung') s=naechsteRunde(s,rng);
        else if(s.phase==='geberwahl') s=geberWaehlt(s,false);
        else s=spielen(s,botZug(s),rng);
        const alle=[...s.sitze.flatMap(p=>p.hand),...s.mitte,...s.stapel,...s.ablage];
        expect(new Set(alle.map(k=>k.id)).size).toBe(32);
        expect(alle.length).toBe(32);
      }
      expect(s.sitze.filter(p=>p.leben>=0)).toHaveLength(1);
    }
  });
});

it('wenn die letzten Schwimmer gleichzeitig ausscheiden würden, gibt es ein Stechen', () => {
  let s = tisch(['C7 H8 S9', 'D9 S8 H7']);
  s = { ...s, sitze: s.sitze.map(p => ({ ...p, leben: 0 })) };
  s = spielen(spielen(s, { art: 'klopfen' }), { art: 'passen' });
  expect(s.phase).toBe('wertung');
  expect(s.sitze.map(p => p.leben)).toEqual([0, 0]);
  expect(s.log.at(-1)).toEqual({ art: 'stechen' });
});

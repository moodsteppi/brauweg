import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { REGELN, type BauModus } from '@brauweg/building-kern';
import type { Aktion, Privat, Spieler } from '@brauweg/broremote-kern';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { BroIcon } from '../BroIcon';
import { BroDialog } from '../BroDialog';
import { Controller } from '../Controller';
import { BauPartie, ladeBauphysik, type BauSicht } from './partie';
import { zeichneBahn, setzeBaukameraZurueck } from './zeichnen';
import { BauWertung } from './BauWertung';
import { BauVorrat } from './BauVorrat';
import { bauPrivat } from './privateSicht';
import { hoeheText, itemText, modusText } from './texte';
import './building.css';
import { messung } from '../messen';

export type EingabeEmpfang = (id: string, a: Aktion) => void;
type Eigenschaften = {
  id: string; seed: number; modus: BauModus; spieler: Spieler[]; verbunden: boolean;
  eingaben: MutableRefObject<EingabeEmpfang | null>; privat(id: string, p: Privat): void; zurLobby(): void; training?: boolean;
};
export default function BauArena(p: Eigenschaften): React.JSX.Element {
  const werte = useRef(p); werte.current = p;
  const anfang = useRef(p.spieler);
  const partie = useRef<BauPartie | null>(null), bilder = useRef(new Map<string, HTMLCanvasElement>());
  const [sicht, setSicht] = useState<BauSicht | null>(null), [fehler, setFehler] = useState(false), [versuch, setVersuch] = useState(0);
  const [pause, setPause] = useState(false), [verborgen, setVerborgen] = useState(document.hidden);
  const [kino, setKino] = useState(false), [abbrechen, setAbbrechen] = useState(false);
  useEffect(() => { const ende = (e: KeyboardEvent): void => { if (e.key === 'Escape') setKino(false); }; window.addEventListener('keydown', ende); return () => window.removeEventListener('keydown', ende); }, []);
  const [ton, setTon] = useState(false);
  const lokaleKennung = useRef(crypto.randomUUID());
  const [ohne, setOhne] = useState<string[]>([]);
  const audio = useRef<AudioContext | null>(null), tonAn = useRef(false);
  const fehlen = anfang.current.filter(s => !p.spieler.some(a => a.id === s.id && a.verbunden) && !ohne.includes(s.id) && !sicht?.bahnen.find(b => b.id === s.id)?.fertig);
  const pausenGrund = !p.verbunden ? t('broremote.buehne.verbindung') : fehlen.length ? tf('broremote.buehne.wartet', { name: fehlen.map(s => s.name).join(', ') }) : verborgen ? t('broremote.buehne.hintergrund') : pause ? t('broremote.bau.tv.pause.kurz') : '';
  const pauseRef = useRef(pausenGrund); pauseRef.current = pausenGrund;
  const klang = (verloren: boolean): void => {
    const a = audio.current; if (!tonAn.current || !a || a.state !== 'running') return;
    const o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination);
    o.type = 'sine'; o.frequency.setValueAtTime(verloren ? 180 : 460, a.currentTime); o.frequency.exponentialRampToValueAtTime(verloren ? 70 : 730, a.currentTime + .12);
    g.gain.setValueAtTime(.045, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .17); o.start(); o.stop(a.currentTime + .18);
  };
  useEffect(() => {
    const sichtbar = (): void => { setVerborgen(document.hidden); partie.current?.neutralisieren(); };
    const hintergrund = (): void => { setPause(true); partie.current?.neutralisieren(); };
    document.addEventListener('visibilitychange', sichtbar); window.addEventListener('brauweg:hintergrund', hintergrund);
    return () => { document.removeEventListener('visibilitychange', sichtbar); window.removeEventListener('brauweg:hintergrund', hintergrund); void audio.current?.close(); };
  }, []);
  useEffect(() => {
    let beendet = false, rahmen = 0, letzter = 0, puffer = 0, bildZeit = 0, statusZeit = 0, gebaut = 0, verloren = 0;
    const bewegung = window.matchMedia('(prefers-reduced-motion: reduce)');
    for (const c of bilder.current.values()) setzeBaukameraZurueck(c);
    setSicht(null); setFehler(false); setPause(false); setOhne([]);
    void ladeBauphysik().then(r => {
      if (beendet) return;
      const k = new BauPartie(r, anfang.current, werte.current.modus, werte.current.seed); partie.current = k;
      p.eingaben.current = (id, a) => { if (!pauseRef.current && (a.art === 'reset' || a.art === 'steuerung' || a.art === 'zauber' || a.art === 'plattform')) k.eingabe(id, a); };
      const tick = (jetzt: number): void => {
        if (beendet) return;
        const delta = letzter ? Math.min(.1, (jetzt - letzter) / 1000) : 0; letzter = jetzt;
        if (pauseRef.current) { puffer = 0; k.neutralisieren(); }
        else { puffer += delta; let schritte = 0; while (puffer >= REGELN.schritt && schritte++ < 6) { k.schritt(); puffer -= REGELN.schritt; } if (schritte) messung?.angewendet(); }
        let ruht = false;
        if (jetzt - bildZeit >= 1000 / 30) {
          const bildDelta = bildZeit ? (jetzt - bildZeit) / 1000 : 1 / 30; bildZeit = jetzt;
          const s = k.sicht();
          ruht = s.phase === 'ende';
          for (const b of s.bahnen) { const c = bilder.current.get(b.id); if (c) zeichneBahn(c, b, s.modus === 'rennen', bildDelta, bewegung.matches); }
          messung?.gezeichnet();
          if (jetzt - statusZeit >= 250) {
            statusZeit = jetzt; setSicht(s);
            const g = s.bahnen.reduce((n, b) => n + b.gebaut, 0), v = s.bahnen.reduce((n, b) => n + b.verloren, 0);
            if (g > gebaut || v > verloren) klang(v > verloren); gebaut = g; verloren = v;
            for (const b of s.bahnen) werte.current.privat(b.id, {
              leben: s.modus === 'standfest' ? b.leben : undefined, punkte: Math.round(b.hoehe * 100), amZug: !b.fertig && s.phase === 'spiel' && !pauseRef.current,
              bau: bauPrivat(s, b, !!pauseRef.current),
            });
          }
        }
        // Ein ruhendes Ergebnis braucht keine Physik oder Zeichenarbeit mehr. Eine
        // kleine Statuswiederholung hält nach Controller-Reconnect das Ergebnis aktuell.
        rahmen = window.setTimeout(() => tick(performance.now()), document.hidden ? 1000 : ruht || pauseRef.current ? 250 : 1000 / 30);
      };
      tick(performance.now());
    }).catch(() => { if (!beendet) setFehler(true); });
    return () => { beendet = true; clearTimeout(rahmen); p.eingaben.current = null; partie.current?.freigeben(); partie.current = null; };
  }, [p.id, versuch]);

  const zurueck = (): void => { if (sicht?.phase === 'ende') p.zurLobby(); else setAbbrechen(true); };
  if (fehler) return <section className="br-panel"><p role="alert">{t('broremote.bau.tv.fehler')}</p><button className="br-knopf" onClick={() => setVersuch(v => v + 1)}>{t('broremote.bau.tv.erneut')}</button><button className="br-link" onClick={p.zurLobby}>{t('broremote.buehne.zurLobby')}</button></section>;
  if (!sicht) return <section className="br-panel br-zentriert"><div className="br-signal" /><h2>{t('broremote.bau.tv.laden')}</h2><p>{t('broremote.bau.tv.laden.text')}</p></section>;
  const solo = sicht.bahnen[0];
  const ergebnis = sicht.phase === 'ende';
  const sieger = sicht.bahnen.filter(b => sicht.gewinner.includes(b.id)).map(b => b.name).join(' & ');
  return <section className={`bb-arena${kino ? ' bb-kino' : ''}`} aria-label={t('broremote.bau.tv.aria')}>
    <div className="bb-werkzeug"><div><span className="br-kicker">{p.training ? t('broremote.bau.tv.solo') : 'BRO BUILDING BATTLE'}</span><h2>{modusText(p.modus, 'name')}</h2></div><span className="bb-uhr" aria-label={t('broremote.bau.tv.zeit')}>{Math.floor(sicht.restzeit / 60)}:{String(sicht.restzeit % 60).padStart(2, '0')}</span><button className="bb-rund" aria-label={ton ? t('broremote.buehne.tonAus') : t('broremote.buehne.tonAn')} aria-pressed={ton} onClick={() => {
      if (!audio.current) audio.current = new AudioContext(); void audio.current.resume(); tonAn.current = !ton; setTon(!ton);
    }}><BroIcon name="ton" /></button><button className="bb-rund" disabled={ergebnis} aria-label={pause ? t('broremote.buehne.weiterspielen') : t('broremote.buehne.pausieren')} onClick={() => setPause(!pause)}><BroIcon name={pause ? 'start' : 'pause'} /></button><button className="bb-rund bb-kinoknopf" aria-label={kino ? t('broremote.buehne.grossZu') : t('broremote.buehne.grossAuf')} aria-pressed={kino} onClick={() => setKino(k => !k)}><BroIcon name={kino ? 'schliessen' : 'vollbild'} /></button></div>
    <p className="bb-regel">{p.modus === 'rennen' ? t('broremote.bau.tv.regel.rennen') : t('broremote.bau.tv.regel.standfest')}</p>
    <div className={`bb-buehne bb-buehne-${sicht.bahnen.length}`}>
      {sicht.bahnen.map(b => <article className={`bb-bahn${b.fertig ? ' bb-fertig' : ''}${sicht.gewinner.includes(b.id) ? ' bb-sieger' : ''}${b.anker > 0 ? ' bb-geschuetzt' : ''}`} data-schutz={b.anker > 0 ? itemText('anker', 'name') : undefined} key={b.id} style={{ '--spielerfarbe': b.farbe } as React.CSSProperties}>
        <div className="bb-spielerkopf"><div className="bb-portraet"><img key={`${b.verloren}-${b.effekt}`} className={ergebnis && sicht.gewinner.includes(b.id) ? 'bb-pinguin-sieg' : b.verloren ? 'bb-pinguin-schreck' : 'bb-pinguin-baut'} src="/broremote/baumeister.webp" alt="" /><small aria-label={tf('broremote.bau.platz', { n: b.platz })}>{b.platz}</small></div><div className="bb-spielername"><strong>{b.name}</strong><span>{p.modus === 'standfest' ? `${'♥'.repeat(b.leben)}${'♡'.repeat(3 - b.leben)}` : `${hoeheText(b.hoehe)} / 16 m`}</span><div className="bb-fortschritt" aria-hidden="true"><i style={{ width: `${Math.min(100, (p.modus === 'standfest' ? b.gebaut / REGELN.bauteile : b.hoehe / REGELN.ziel) * 100)}%` }} /></div></div><BauVorrat form={b.naechster} item={b.item} itemIn={b.itemIn} ende={ergebnis || b.fertig} /></div>
        {b.item && !b.platzierung && !ergebnis && !b.fertig && <div className="bb-itempflicht"><BroIcon name="zufall" /> {t('broremote.bau.tv.itemPflicht')}</div>}
        <canvas ref={c => { if (c) bilder.current.set(b.id, c); else bilder.current.delete(b.id); }} aria-label={tf('broremote.bau.tv.turm', { name: b.name, n: hoeheText(b.hoehe) })} />
        {b.halten > 0 && !ergebnis && <div className="bb-zielzaehler" role="status"><span>{t('broremote.bau.tv.zielErreicht')}</span><strong key={Math.ceil(3 - b.halten)}>{Math.max(1, Math.ceil(3 - b.halten))}</strong><small>{tf('broremote.bau.tv.halten', { name: b.name })}</small></div>}
        {b.verloren > 0 && !ergebnis && <div className="bb-absturz" key={`verlust-${b.verloren}`} aria-hidden="true"><span>✦</span><span>◆</span><span>✧</span><strong>{p.modus === 'standfest' ? t('broremote.bau.tv.lebenWeg') : t('broremote.bau.tv.weiterbauen')}</strong></div>}
        {b.effekt > 0 && !ergebnis && <div key={`zauber-${b.effekt}`} className="bb-zauberblitz" role="status">✦ {b.zauberHinweis}</div>}
        {ergebnis && sicht.gewinner.includes(b.id) && <div className="bb-siegfunken" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties}>✦</i>)}</div>}
        <div className="bb-bahnfuss"><span>{b.aufgegeben ? t('broremote.bau.tv.ausgestiegen') : b.fertig ? b.leben === 0 && p.modus === 'standfest' ? t('broremote.bau.tv.ausgeschieden') : t('broremote.bau.tv.fertig') : p.modus === 'standfest' ? tf('broremote.bau.tv.teile', { n: b.verbraucht }) : tf('broremote.bau.tv.verbaut', { n: b.gebaut })}</span><strong>{b.halten > 0 && p.modus === 'rennen' ? `${hoeheText(Math.min(3, b.halten))} / 3 s` : `${hoeheText(b.hoehe)} m`}</strong></div>
      </article>)}
      {(sicht.phase === 'countdown' || pausenGrund) && !ergebnis && <div className="bb-overlay" role="status"><div><span className="br-kicker">{pausenGrund ? t('broremote.bau.tv.pause') : t('broremote.buehne.bereit')}</span><strong>{pausenGrund ? t('broremote.buehne.durchatmen') : sicht.countdown}</strong><p>{pausenGrund || t('broremote.bau.tv.start')}</p>{pause && <button className="br-knopf" onClick={() => setPause(false)}>{t('broremote.buehne.weiterspielen')}</button>}{fehlen.length > 0 && p.verbunden && <button className="br-knopf br-sekundaer" onClick={() => { for (const s of fehlen) partie.current?.aufgeben(s.id); setOhne(a => [...a, ...fehlen.map(s => s.id)]); }}>{t('broremote.buehne.ohneFehlende')}</button>}</div></div>}
    </div>
    {ergebnis && <div className="bb-ergebnis" role="status"><span className="br-kicker">{t('broremote.bau.tv.geschafft')}</span><h2>{!sicht.gewinner.length ? t('broremote.bau.tv.neuerAnlauf') : sicht.gewinner.length === 1 ? tf('broremote.buehne.gewinnt', { name: sieger }) : tf('broremote.buehne.gewinnen', { namen: sieger })}</h2><p>{sicht.grund}</p><ol>{[...sicht.bahnen].sort((a, b) => a.platz - b.platz).map(b => <li key={b.id}><span>{b.platz}. {b.name}</span><strong>{hoeheText(b.hoehe)} m{p.modus === 'standfest' ? ` · ${b.leben} ♥` : ''}</strong></li>)}</ol><button className="br-knopf" onClick={() => p.training ? setVersuch(v => v + 1) : p.zurLobby()}>{p.training ? t('broremote.bau.tv.nochmal') : t('broremote.buehne.revanche')}</button></div>}
    {p.training && <BauWertung key={`${lokaleKennung.current}-${versuch}`} partie={`${lokaleKennung.current}-${versuch}`} modus={p.modus} name={solo.name} ergebnis={ergebnis ? { modus: p.modus, hoehe: solo.hoehe, gebaut: solo.gebaut, verloren: solo.verloren, leben: solo.leben, platz: solo.platz, gewonnen: sicht.gewinner.includes(solo.id), aufgegeben: solo.aufgegeben, dauer: sicht.dauer, spielerzahl: 1 } : null} />}
    {p.training && !ergebnis && !pausenGrund && sicht.phase === 'spiel' && <div className="bb-training"><Controller layout="bauen" bau={bauPrivat(sicht, solo)} senden={a => p.eingaben.current?.(p.spieler[0].id, a)} /></div>}
    {abbrechen && <BroDialog frage={{ text: t('broremote.bau.tv.abbrechen'), bestaetigen: t('broremote.buehne.zurLobby'), ausfuehren: p.zurLobby }} schliessen={() => setAbbrechen(false)} />}
    <div className="bb-abschluss"><span>{p.training ? t('broremote.bau.tv.tasten') : t('broremote.bau.tv.handys')}</span><button className="br-link" onClick={zurueck}>{t('broremote.buehne.zurLobby')}</button></div>
  </section>;
}

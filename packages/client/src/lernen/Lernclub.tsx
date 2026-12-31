import { t } from '../i18n';
import { tn } from '../i18n/einsetzen';
import { lernTitel, type LernSpiel } from './spiele';
import { Flamme } from './Flamme';
import { imUmfang } from '../umfang';
import './lernen.css';

const kurse: {spiel: LernSpiel; bild: string}[] = [
  { spiel: 'doppelkopf', bild: 'banner-doppelkopf' },
  { spiel: 'skat', bild: 'banner-skat' },
  { spiel: 'bauernskat', bild: 'bald-bauernskat' },
  { spiel: 'easypoker', bild: 'banner-poker' },
  { spiel: 'tafelrunde', bild: 'banner-tafelrunde' },
  { spiel: 'wizard', bild: 'banner-zauberer' },
  { spiel: 'cambio', bild: 'banner-cambio' },
  { spiel: 'maumau', bild: 'bald-maumau' },
  { spiel: 'schwimmen', bild: 'bald-schwimmen' },
  { spiel: 'golf', bild: 'banner-minigolf' },
  { spiel: 'kegeln', bild: 'banner-kegeln' },
];

export function Lernclub({ waehlen, schliessen, tage }: { waehlen: (spiel: LernSpiel) => void; schliessen: () => void; tage: number }) {
  return <section className="hb-voll ln ln-club" role="dialog" aria-modal="true" aria-label={t('lernen.club.titel')}>
    <header className="hb-voll-kopf">
      <button className="hb-rund" onClick={schliessen} aria-label={t('lernen.schliessen')}>×</button>
      <div className="hb-voll-titel"><h1>{t('lernen.club.titel')}</h1></div>
      <span className="hb-pill"><Flamme aus={!tage} groesse={1.4}/>{tn('lernen.tage', tage)}</span>
    </header>
    <div className="hb-voll-rolle">
      <div className="ln-club-kopf"><img src="/hub/lernclub.webp" alt=""/><p>{t('lernen.club.frage')}</p></div>
      {/* Nur Spiele, die es hier schon gibt (Umfang der Ausgabe, Kalender der App). */}
      {kurse.filter(k => imUmfang(k.spiel)).map(k => <button key={k.spiel} className="ln-kurs" onClick={() => waehlen(k.spiel)}>
        <img src={'/hub/' + k.bild + '.webp'} alt=""/><span><strong>{lernTitel(k.spiel)}</strong><small>{t(`lernen.spiel.${k.spiel}.thema`)}</small></span><b aria-hidden="true">›</b>
      </button>)}
    </div>
  </section>;
}

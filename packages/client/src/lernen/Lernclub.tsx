import { LERN_SPIELE, type LernSpiel } from './spiele';
import { Flamme } from './Flamme';
import { imUmfang } from '../umfang';
import './lernen.css';

const kurse: {spiel: LernSpiel; bild: string; thema: string}[] = [
  { spiel: 'doppelkopf', bild: 'banner-doppelkopf', thema: 'Trumpf, Stiche und geheime Partner' },
  { spiel: 'skat', bild: 'banner-skat', thema: 'Reizen und allein gegen zwei spielen' },
  { spiel: 'bauernskat', bild: 'bald-bauernskat', thema: 'Die offene Auslage zu zweit' },
  { spiel: 'easypoker', bild: 'banner-poker', thema: 'Das Board lesen und Hände vergleichen' },
  { spiel: 'tafelrunde', bild: 'banner-tafelrunde', thema: 'Rüsten, Marken sammeln und kämpfen lassen' },
  { spiel: 'wizard', bild: 'banner-zauberer', thema: 'Stiche ansagen und genau treffen' },
  { spiel: 'cambio', bild: 'banner-cambio', thema: 'Karten merken, tauschen und Cambio rufen' },
  { spiel: 'maumau', bild: 'bald-maumau', thema: 'Farbe oder Wert legen, Sonderkarten nutzen' },
  { spiel: 'schwimmen', bild: 'bald-schwimmen', thema: 'Auf 31 tauschen und nicht untergehen' },
  { spiel: 'golf', bild: 'banner-minigolf', thema: 'Zielen, Kraft dosieren und einlochen' },
  { spiel: 'kegeln', bild: 'banner-kegeln', thema: 'Wischen, Strike und Spare' },
];

export function Lernclub({ waehlen, schliessen, tage }: { waehlen: (spiel: LernSpiel) => void; schliessen: () => void; tage: number }) {
  return <section className="hb-voll ln ln-club" role="dialog" aria-modal="true" aria-label="Lernclub">
    <header className="hb-voll-kopf">
      <button className="hb-rund" onClick={schliessen} aria-label="Schließen">×</button>
      <div className="hb-voll-titel"><h1>Lernclub</h1></div>
      <span className="hb-pill"><Flamme aus={!tage} groesse={1.4}/>{tage} {tage === 1 ? 'Tag' : 'Tage'}</span>
    </header>
    <div className="hb-voll-rolle">
      <div className="ln-club-kopf"><img src="/hub/lernclub.webp" alt=""/><p>Welches Spiel möchtest du lernen?</p></div>
      {/* Nur Spiele, die es hier schon gibt (Umfang der Ausgabe, Kalender der App). */}
      {kurse.filter(k => imUmfang(k.spiel)).map(k => <button key={k.spiel} className="ln-kurs" onClick={() => waehlen(k.spiel)}>
        <img src={'/hub/' + k.bild + '.webp'} alt=""/><span><strong>{LERN_SPIELE[k.spiel].titel}</strong><small>{k.thema}</small></span><b aria-hidden="true">›</b>
      </button>)}
    </div>
  </section>;
}

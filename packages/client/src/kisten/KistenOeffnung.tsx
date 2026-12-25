import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import type { KistenFund, SammelStueck, TeilStufe } from '../api';
import { t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { spiele } from '../klang';
import { mitEdelsteinen } from '../laufzeit';
import { MarktBild, marktName } from '../screens/MarktBild';
import { useZeitgeber } from '../zeitgeber';
import {
  boostBild,
  boostName,
  boostText,
  jokerBild,
  kisteOffenBild,
  kistenBild,
  kistenName,
  sammelBild,
  sammelName,
  teilBild,
} from './kisten';

import '../truhen-oeffnung.css';
import './kisten-oeffnung.css';

/**
 * Eine Kiste öffnen: Kiste tippen, sie springt auf, dann kommen die Funde als
 * Karten nacheinander (Kisten-Rework: „Öffnen als Karten nacheinander") und am
 * Ende alles auf einen Blick.
 *
 * Der Inhalt ist zu diesem Zeitpunkt längst gewürfelt und gutgeschrieben — der
 * Server hat ihn mit der Antwort festgeschrieben. Hier wird nur gezeigt; wer
 * mittendrin schließt, verliert nichts.
 *
 * `sammlung` ist der Stand VOR dem Öffnen (aus `GET /api/kisten`). Damit zeigt
 * eine Teil-Karte, wo man jetzt steht („7 / 10"), ohne dass der Client etwas
 * nachrechnet, das der Server nicht schon geliefert hat: hat + gefunden.
 */
export function KistenOeffnung({
  fund,
  sammlung = [],
  onFertig,
}: {
  fund: KistenFund;
  sammlung?: readonly SammelStueck[];
  onFertig: () => void;
}): React.JSX.Element {
  const karten = useMemo(() => kartenVon(fund, sammlung), [fund, sammlung]);
  const [phase, setPhase] = useState<'zu' | 'auf' | 'karten' | 'alles'>('zu');
  const [nr, setNr] = useState(0);
  const weniger = useWenigerBewegung();
  const knopf = useRef<HTMLButtonElement>(null);
  const wurzel = useRef<HTMLDivElement>(null);
  /*
   * Jede Kiste hat ihre vorgerenderten 3D-Filme (brauweg-art/truhe): landen,
   * atmen, aufplatzen — und je Fund einen eigenen Film, in dem genau dieses
   * Ding aus der Truhe springt (Münzen, Edelsteine, Joker, Teil; Boost, Skin
   * und Tischware als Lichtkugel, über die die App das Bild legt). „Nicht so
   * wie jetzt, dass so Karten rauskommen" (Robin, 07.12.2026). Fehlt eine
   * Datei, geht es mit Bild und Karten weiter.
   */
  const [filmKaputt, setFilmKaputt] = useState(false);
  const film = !weniger && !filmKaputt ? fund.art : null;
  const kaputt = useCallback(() => setFilmKaputt(true), []);
  const raus = useMemo(() => karten.map(rausFilm), [karten]);

  useEffect(() => {
    const vorher = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scrollen = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    wurzel.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = scrollen;
      vorher?.focus();
    };
  }, []);
  useEffect(() => knopf.current?.focus({ preventScroll: true }), [phase]);

  // Aufspringen: kurz rütteln, dann offen — und gleich der erste Fund. Mit
  // Film, sobald „leer" zu Ende ist (onAufFertig); die Uhr ist nur das Netz,
  // falls das Ende-Ereignis ausbleibt.
  const aufFertig = useCallback(
    () => setPhase((p) => (p === 'auf' ? (karten.length ? 'karten' : 'alles') : p)),
    [karten.length],
  );
  useEffect(() => {
    if (phase !== 'auf') return;
    const zeit = window.setTimeout(aufFertig, weniger ? 150 : film ? FILM_AUF_MS : 750);
    return () => window.clearTimeout(zeit);
  }, [phase, weniger, film, aufFertig]);

  useEffect(() => {
    if (phase !== 'karten') return;
    const k = karten[nr];
    if (!k) return;
    const ab = film ? fundAb(raus[nr] ?? 'bild') * 1000 - 120 : 0;
    const zeit = window.setTimeout(() => {
      if (k.art === 'muenzen') spiele('muenzenregen', 0.5);
      else spiele(k.stufe === 'episch' || k.stufe === 'legendaer' ? 'stufe' : 'blatt-auf', 0.6);
    }, Math.max(0, ab));
    return () => window.clearTimeout(zeit);
  }, [phase, nr, karten, film, raus]);

  const weiter = (): void => {
    if (phase === 'zu') {
      spiele('truhe-auf', 0.75);
      setPhase('auf');
    } else if (phase === 'auf' && film) {
      setPhase(karten.length ? 'karten' : 'alles');
    } else if (phase === 'karten') {
      if (nr + 1 < karten.length) setNr(nr + 1);
      else setPhase('alles');
    } else if (phase === 'alles') onFertig();
  };

  const karte = karten[nr];
  const offen = phase !== 'zu';
  return createPortal(
    <div
      ref={wurzel}
      className={`ko${weniger ? ' ist-ruhig' : ''}${film ? ' hat-film' : ''}`}
      data-phase={phase}
      data-art={fund.art}
      role="dialog"
      aria-modal="true"
      aria-label={kistenName(fund.art)}
      tabIndex={-1}
      onClick={weiter}
      onKeyDown={(e) => {
        // Genau ein bedienbarer Knopf; Tab darf nicht ins verdeckte Hub wandern.
        if (e.key === 'Tab') {
          e.preventDefault();
          knopf.current?.focus();
        }
        if (e.key === 'Escape' && phase === 'alles') onFertig();
      }}
    >
      <header className="ko-kopf">
        <span>{t('kisten.oeffnen.ueber')}</span>
        <h2>{kistenName(fund.art)}</h2>
      </header>

      {/* Der Film bleibt auch hinter den Karten stehen: Die offene Truhe ist
          der Ort, aus dem jeder Fund herausspringt. */}
      {film && phase !== 'alles' && (
        <TruhenFilm
          grad={film}
          offen={phase !== 'zu'}
          raus={raus}
          nr={phase === 'karten' ? nr : null}
          onAufFertig={aufFertig}
          onKaputt={kaputt}
        />
      )}
      {film && (phase === 'zu' || phase === 'auf') && <div className="ko-buehne" aria-hidden="true" />}
      {(phase === 'zu' || phase === 'auf' || phase === 'karten') && karten.length > 0 && (
        <RestZaehler rest={phase === 'karten' ? karten.length - nr - 1 : karten.length} />
      )}

      {!film && phase !== 'karten' && phase !== 'alles' && (
        <div className="ko-buehne" aria-hidden="true">
          <img className="ko-strahlen" src="/kisten/kiste-strahlen.webp" alt="" draggable={false} />
          <img className="ko-kiste" src={offen ? kisteOffenBild(fund.art) : kistenBild(fund.art)} alt="" draggable={false} />
        </div>
      )}

      {phase === 'karten' && karte && film && (
        <div className="ko-fund-feld" key={nr}>
          {nr > 0 && <i className="ko-blitz" aria-hidden="true" />}
          <FundSchild karte={karte} film={raus[nr] ?? 'bild'} />
          <p className="ko-zaehler">{tf('kisten.oeffnen.zaehler', { n: nr + 1, m: karten.length })}</p>
        </div>
      )}
      {phase === 'karten' && karte && !film && (
        <div className="ko-buehne" key={nr}>
          <img className="ko-strahlen" src="/kisten/kiste-strahlen.webp" alt="" aria-hidden="true" draggable={false} />
          <KarteAnsicht karte={karte} />
          <p className="ko-zaehler">{tf('kisten.oeffnen.zaehler', { n: nr + 1, m: karten.length })}</p>
        </div>
      )}

      {phase === 'alles' && (
        <div className="ko-alles">
          <h3>{t('kisten.oeffnen.alles')}</h3>
          <ul data-anzahl={karten.length > 4 ? 'viele' : 'wenige'}>
            {karten.map((k) => (
              <li key={k.schluessel} data-stufe={k.stufe} data-art={k.art}>
                <span className="ko-alles-bild">{k.bild}</span>
                <strong>{k.wert}</strong>
                <small>{k.titel}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="ko-ansage" role="status">
        {phase === 'karten' && karte ? `${karte.titel}: ${karte.wert}` : phase === 'alles' ? t('kisten.oeffnen.alles') : ''}
      </p>
      <div className="ko-unten">
        <button
          ref={knopf}
          type="button"
          className="ko-knopf"
          aria-disabled={phase === 'auf' && !film}
          onClick={(e) => {
            e.stopPropagation();
            weiter();
          }}
        >
          {phase === 'zu'
            ? t('kisten.oeffnen.knopf')
            : phase === 'alles'
              ? t('kisten.oeffnen.fertig')
              : t('kisten.oeffnen.weiter')}
        </button>
        {phase === 'zu' && <p className="ko-hinweis">{t('kisten.oeffnen.tippen')}</p>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Netz für das Ende von „leer" (1,6 s, brauweg-art/truhe): Kommt das
 * Ende-Ereignis nicht, springt der erste Fund trotzdem heraus.
 */
const FILM_AUF_MS = 2200;

/**
 * Welcher Raus-Film zu einem Fund gehört — die Namen sind `RAUS` in
 * brauweg-art/truhe/szene.js. Was jedes Mal anders aussieht (Boost, Skin,
 * Tischware), kommt als Lichtkugel „bild", über die die App das Bild legt.
 */
export function rausFilm(karte: Pick<Karte, 'art' | 'stufe'>): string {
  if (karte.art === 'muenzen' || karte.art === 'edelsteine') return karte.art;
  if (karte.art === 'joker' || karte.art === 'teil') {
    const stufe = karte.stufe === 'episch' || karte.stufe === 'legendaer' ? karte.stufe : 'selten';
    return `${karte.art}-${stufe}`;
  }
  return 'bild';
}

/**
 * Ab wann der Raus-Film in seiner Schwebe-Schleife ist (`SCHLEIFE` in
 * szene.js) — dorthin springt das Video an seinem Ende zurück, und genau dort
 * liegt ein Schlüsselbild.
 */
const SCHLEIFE: Record<string, number> = { muenzen: 2.1, edelsteine: 0.9, joker: 0.9, teil: 0.9, bild: 1.3 };
const schleifeAb = (film: string): number => SCHLEIFE[film.split('-')[0] ?? ''] ?? 0.9;
/** Wann der Fund an seiner Schwebestelle ankommt — dann erscheint die Schrift (die Kugel platzt bei 0,68 s). */
const fundAb = (film: string): number => (film === 'muenzen' ? 0.95 : film === 'bild' ? 0.68 : 0.55);

/**
 * Wie viele Funde noch in der Truhe stecken — oben, damit man weiß, wie oft
 * man noch tippt (Robin, 07.12.2026: „oben so ein kleiner 2 oder 3").
 */
function RestZaehler({ rest }: { rest: number }): React.JSX.Element | null {
  if (rest <= 0) return null;
  return (
    <div className="ko-rest" key={rest} aria-label={tn('kisten.oeffnen.rest', rest)}>
      <b>{rest}</b>
    </div>
  );
}

/** Abspielen darf nie werfen: jsdom kennt kein play(), Stromsparmodus lehnt ab. */
function abspielen(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    const p = video.play() as Promise<void> | undefined;
    p?.catch?.(() => {});
  } catch {
    /* bleibt auf dem Standbild */
  }
}

function vonVorn(video: HTMLVideoElement | null, ab = 0): void {
  if (!video) return;
  try {
    video.currentTime = ab;
  } catch {
    /* noch nicht geladen */
  }
  abspielen(video);
}

/**
 * Die Truhenfilme: erst „landen", dann „warten" in Schleife, beim Tipp „leer"
 * (aufplatzen), danach je Fund sein Raus-Film. Alle liegen übereinander und
 * laden vorab — vom Raus-Film der aktuelle und der nächste —, damit kein Tipp
 * einen schwarzen Blitz zeigt: Hat ein Film sein erstes Bild noch nicht, steht
 * darunter die offene Truhe.
 */
function TruhenFilm({
  grad,
  offen,
  raus,
  nr,
  onAufFertig,
  onKaputt,
}: {
  grad: KistenFund['art'];
  offen: boolean;
  raus: readonly string[];
  /** Welcher Fund gerade herausspringt; null vor dem ersten. */
  nr: number | null;
  onAufFertig: () => void;
  onKaputt: () => void;
}): React.JSX.Element {
  const [bild, setBild] = useState<'landen' | 'warten'>('landen');
  const warten = useRef<HTMLVideoElement>(null);
  const auf = useRef<HTMLVideoElement>(null);
  const aktiv = useRef<HTMLVideoElement>(null);
  const { starte } = useZeitgeber();
  useEffect(() => {
    if (offen) vonVorn(auf.current);
  }, [offen]);
  useEffect(() => {
    if (nr !== null) vonVorn(aktiv.current);
  }, [nr]);
  const quelle = (teil: string): string => `/truhe/truhe-${grad}-${teil}.mp4`;
  const erster = nr ?? 0;
  const geladen = [erster, erster + 1].filter((i) => i < raus.length);
  return (
    <div className="truhe-film ko-film" aria-hidden="true" data-bild={nr !== null ? 'raus' : offen ? 'auf' : bild}>
      <video
        className="truhe-film-landen"
        src={quelle('landen')}
        muted
        playsInline
        autoPlay
        preload="auto"
        onPlaying={() => starte('landen', 330, () => spiele('truhe', 0.55))}
        onEnded={() => {
          setBild('warten');
          abspielen(warten.current);
        }}
        onError={onKaputt}
      />
      <video ref={warten} className="truhe-film-warten" src={quelle('warten')} muted playsInline loop preload="auto" onError={onKaputt} />
      {/* „leer" statt „auf": Aufplatzen ohne Münzregen — was herauskommt,
          zeigen danach die Karten, und das sind nicht immer Münzen. */}
      <video
        ref={auf}
        className="truhe-film-auf"
        src={quelle('leer')}
        muted
        playsInline
        preload="auto"
        onEnded={onAufFertig}
        onError={onKaputt}
      />
      {geladen.map((i) => (
        <video
          key={i}
          ref={i === nr ? aktiv : undefined}
          className="truhe-film-raus"
          data-aktiv={i === nr}
          src={quelle(`raus-${raus[i]}`)}
          muted
          playsInline
          preload="auto"
          // Schwebe-Schleife: am Ende zurück auf ihren Anfang statt `loop` von vorn.
          onEnded={(e) => vonVorn(e.currentTarget, schleifeAb(raus[i] ?? ''))}
          onError={onKaputt}
        />
      ))}
    </div>
  );
}

/**
 * Was der Fund ist, unter dem schwebenden Ding — keine Karte mehr. Beim
 * Lichtkugel-Film („bild") legt sich das Bild selbst auf die Stelle, an der
 * die Kugel platzt.
 */
function FundSchild({ karte, film }: { karte: Karte; film: string }): React.JSX.Element {
  return (
    <div
      className="ko-fund"
      data-art={karte.art}
      data-stufe={karte.stufe}
      data-film={film}
      style={{ '--ab': `${fundAb(film)}s` } as React.CSSProperties}
    >
      {film === 'bild' && (
        <span className="ko-fund-bild">
          {karte.bild}
          {karte.marke && <img className="ko-karte-marke" src={karte.marke} alt="" draggable={false} />}
        </span>
      )}
      <div className="ko-fund-schild">
        {karte.art === 'teil' && <span className="ko-fund-klein">{karte.bild}</span>}
        <strong className="ko-karte-wert">{karte.wert}</strong>
        <span className="ko-karte-titel">{karte.titel}</span>
        {karte.unter && <small className="ko-karte-unter">{karte.unter}</small>}
        {karte.balken && (
          <span className="ko-balken" aria-hidden="true">
            <i
              style={{
                width: `${Math.min(100, Math.round((karte.balken.hat / Math.max(1, karte.balken.benoetigt)) * 100))}%`,
              }}
            />
            <b>{tf('kisten.karte.stand', karte.balken)}</b>
          </span>
        )}
      </div>
    </div>
  );
}

function KarteAnsicht({ karte }: { karte: Karte }): React.JSX.Element {
  return (
    <div className="ko-karte" data-stufe={karte.stufe} data-art={karte.art}>
      <span className="ko-karte-bild">
        {karte.bild}
        {karte.marke && <img className="ko-karte-marke" src={karte.marke} alt="" draggable={false} />}
      </span>
      <strong className="ko-karte-wert">{karte.wert}</strong>
      <span className="ko-karte-titel">{karte.titel}</span>
      {karte.unter && <small className="ko-karte-unter">{karte.unter}</small>}
      {karte.balken && (
        <span className="ko-balken" aria-hidden="true">
          <i style={{ width: `${Math.min(100, Math.round((karte.balken.hat / Math.max(1, karte.balken.benoetigt)) * 100))}%` }} />
          <b>{tf('kisten.karte.stand', karte.balken)}</b>
        </span>
      )}
    </div>
  );
}

interface Karte {
  readonly schluessel: string;
  readonly art: 'muenzen' | 'edelsteine' | 'teil' | 'joker' | 'boost' | 'tischware' | 'skin' | 'fertig';
  readonly bild: React.JSX.Element;
  /** Kleines Zeichen unten rechts am Bild (Teil-Symbol). */
  readonly marke?: string;
  readonly titel: string;
  readonly wert: string;
  readonly unter?: string;
  readonly stufe?: TeilStufe | 'muenzen' | 'edelsteine';
  readonly balken?: { hat: number; benoetigt: number };
}

const bildVon = (src: string): React.JSX.Element => <img src={src} alt="" draggable={false} />;

/** Aus dem Fund die Kartenfolge: Münzen, Edelsteine, Teile, Joker, Boosts, Kosmetik, Skin, Freigeschaltetes. */
export function kartenVon(fund: KistenFund, sammlung: readonly SammelStueck[]): Karte[] {
  const { inhalt } = fund;
  const stueck = new Map(sammlung.map((s) => [s.id, s]));
  const karten: Karte[] = [];
  if (inhalt.muenzen > 0) {
    karten.push({
      schluessel: 'muenzen',
      art: 'muenzen',
      bild: bildVon(fund.art === 'tag' ? '/hub/symbol-muenze.webp' : `/truhe/muenzen-${fund.art}.webp`),
      titel: t('kisten.karte.muenzen'),
      wert: `×${zahl(inhalt.muenzen)}`,
      unter: inhalt.uebrigeTeile > 0 ? tn('kisten.karte.uebrig', inhalt.uebrigeTeile) : undefined,
      stufe: 'muenzen',
    });
  }
  // Ohne Edelsteine (App) keine Karte: Gutgeschrieben hat sie der Server
  // trotzdem, auf der Webseite sind sie da. Leer wird die Folge dadurch nie —
  // jede Kiste enthält Münzen (`KISTEN` in server/src/kisten.ts).
  const steine = mitEdelsteinen() ? inhalt.edelsteine + fund.extraEdelsteine : 0;
  if (steine > 0) {
    karten.push({
      schluessel: 'edelsteine',
      art: 'edelsteine',
      bild: bildVon('/hub/symbol-edelstein.webp'),
      titel: t('kisten.karte.edelsteine'),
      wert: `×${zahl(steine)}`,
      stufe: 'edelsteine',
    });
  }
  for (const teil of inhalt.teile) {
    const s = stueck.get(teil.ziel);
    karten.push({
      schluessel: `teil-${teil.ziel}`,
      art: 'teil',
      bild: bildVon(sammelBild(teil.ziel)),
      marke: teilBild(s?.stufe ?? 'selten', teil.art),
      titel: sammelName(teil.ziel),
      wert: tn('kisten.karte.teile', teil.anzahl),
      stufe: s?.stufe,
      balken: s && !s.besitzt ? { hat: Math.min(s.benoetigt, s.hat + teil.anzahl), benoetigt: s.benoetigt } : undefined,
    });
  }
  for (const j of inhalt.joker) {
    karten.push({
      schluessel: `joker-${j.stufe}`,
      art: 'joker',
      bild: bildVon(jokerBild(j.stufe)),
      titel: t(`kisten.joker.${j.stufe}`),
      wert: `×${zahl(j.anzahl)}`,
      stufe: j.stufe,
    });
  }
  inhalt.boosts.forEach((b, i) => {
    karten.push({
      schluessel: `boost-${b}-${i}`,
      art: 'boost',
      bild: bildVon(boostBild(b)),
      titel: boostName(b),
      wert: boostText(b),
      unter: t('kisten.karte.boost'),
    });
  });
  if (inhalt.tischware) {
    const id = inhalt.tischware;
    const [art = '', ...rest] = id.split('-');
    const wert = rest.join('-');
    const zeigbar = art === 'szene' || art === 'blatt' || art === 'ruecken';
    karten.push({
      schluessel: `tisch-${id}`,
      art: 'tischware',
      bild: zeigbar ? <MarktBild artikel={{ id, art, wert, slot: undefined }} /> : bildVon('/hub/icon-truhe.webp'),
      titel: t('kisten.karte.tischware'),
      wert: zeigbar ? marktName({ art, wert, nameKey: `${art}.${wert}` }) : nameOderLeer(`${art}.${wert}`),
    });
  }
  if (inhalt.skin) {
    karten.push({
      schluessel: `skin-${inhalt.skin}`,
      art: 'skin',
      bild: bildVon(sammelBild(inhalt.skin)),
      titel: t('kisten.karte.skin'),
      wert: sammelName(inhalt.skin),
      stufe: stueck.get(inhalt.skin)?.stufe ?? 'legendaer',
    });
  }
  for (const id of fund.fertig) {
    // Der ganze Skin hat schon seine Karte; hier nur, was durch Teile voll wurde.
    if (id === inhalt.skin) continue;
    karten.push({
      schluessel: `fertig-${id}`,
      art: 'fertig',
      bild: bildVon(sammelBild(id)),
      titel: t('kisten.karte.fertig'),
      wert: sammelName(id),
      stufe: stueck.get(id)?.stufe,
    });
  }
  return karten;
}

/** Ein Name aus dem Wörterbuch; fehlt er, lieber die Gattung als einen rohen Schlüssel. */
function nameOderLeer(schluessel: string): string {
  const name = t(schluessel);
  return name === schluessel ? t('kisten.karte.tischware') : name;
}

function useWenigerBewegung(): boolean {
  const [weniger, setWeniger] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const frage = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const wechsel = (): void => setWeniger(frage?.matches ?? false);
    frage?.addEventListener('change', wechsel);
    return () => frage?.removeEventListener('change', wechsel);
  }, []);
  return weniger;
}

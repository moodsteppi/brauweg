import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { api, SLOTS, type KalenderSicht, type KalenderTuer, type Slot } from '../api';
import { StueckBild } from '../spind/StueckBild';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { bannerFuer } from '../screens/StartNeu';
import { kalenderGesehen, merkeKalenderGesehen } from './kalender-gesehen';
import { inApp } from '../laufzeit';
import { meldeKalenderTuer } from '../statistik-ereignis';

/** Seit 02.12.2026 laeuft der Kalender auch auf der Webseite (UMFANG_KALENDER_WEB) — dort nicht „in der App“. */
const neuText = (): string => t(inApp ? 'kalender.neuInDerApp' : 'kalender.heuteNeu');
import './adventskalender.css';

/**
 * Der Dezember-Kalender der App: jeden Tag ein neues Spiel (Tom, 30.11.2026).
 *
 * Was hinter welchem Tuerchen steht und wann es aufgeht, entscheidet der
 * Server (`UMFANG_KALENDER`, server/src/kalender.ts) — er schaltet das Spiel
 * an diesem Tag auch frei. Hier wird nur gezeigt: die Tuer von heute, die
 * man selbst aufmacht, das Necken mit morgen und die Wand der Tuerchen.
 *
 * Vorbild sind die Advents-Reels (reel-fabrik/veo/adventskalender.md):
 * geschnitzte Holztueren mit goldenen Zahlen, Lichterkette, rotes Schild
 * „Tuerchen N".
 */

/** Der Kalender vom Server; `null`, solange er laedt oder nicht aktiv ist. */
export function useKalender(): [KalenderSicht | null, (sicht: KalenderSicht) => void] {
  const [sicht, setSicht] = useState<KalenderSicht | null>(null);
  useEffect(() => {
    let lebt = true;
    api
      .kalender()
      .then((antwort) => {
        if (lebt && antwort.aktiv && antwort.tueren.length > 0) setSicht(antwort);
      })
      // Ein aelterer Server kennt die Route nicht: dann gibt es eben keinen Kalender.
      .catch(() => undefined);
    return () => {
      lebt = false;
    };
  }, []);
  return [sicht, setSicht];
}

/**
 * Was ausser den Spielen der Registry hinter einem Tuerchen stehen kann: die
 * Solo-Teile des Umfangs (Tom, 30.11.2026: Tuerchen 2 Browort, 5
 * Kartenmanufaktur). Name und Bild wie in der Spielauswahl (SpieleNeu.tsx);
 * gestartet werden sie nicht ueber `onPick`, sondern ueber den Solo-Weg.
 */
export const KALENDER_SOLO: Readonly<Record<string, { name: string; bild: string }>> = {
  browort: { name: 'Browort', bild: '/hub/browort-hero.webp' },
  kartenmanufaktur: { name: 'Kartenmanufaktur', bild: '/manufaktur/werkstatt-hero.webp' },
  brosiedler: { get name() { return t('brosiedler.titel'); }, bild: '/brosiedler/titel.webp' },
  // Toms Kalender vom 06.12.2026: Tür 10 und Tür 20 sind keine Tischspiele.
  'ice-clash': { name: 'Bro Ice Clash', bild: '/ice-clash/titel.webp' },
  building: { name: 'Bro Building Battle', bild: '/broremote/baumeister.webp' },
};

/**
 * Robins Bestellung (docs/ASSETS-ADVENTSKALENDER.md). Solange etwas `null`
 * ist, laeuft die gezeichnete Fassung — kein <video>/<img> auf eine Datei, die
 * es noch nicht gibt (CLAUDE.md). Geliefert wird nach `public/kalender/`;
 * eintragen ist dann eine Zeile hier.
 */
export const KALENDER_BILDER: {
  /** A1: Tuer geht auf, Licht faellt heraus — WebM mit Alpha, MP4 auf Schwarz, Startbild = geschlossene Tuer. */
  readonly oeffnen: { webm: string; mp4: string; start: string } | null;
  /** A2: das Spiel kommt heraus, je Kennung ein Standbild 1600 × 1000 (WebP). */
  readonly enthuellung: Readonly<Record<string, string>>;
} = {
  // Robins Lieferung vom 30.11.2026 (PR #509), abgenommen: 1600 × 1000, 1,4 s,
  // Alpha auf Rot sauber, kein Text im Bild, Bilder unter 180 kB.
  oeffnen: {
    webm: '/kalender/tuer-oeffnen.webm',
    mp4: '/kalender/tuer-oeffnen.mp4',
    start: '/kalender/tuer-oeffnen-start.webp',
  },
  enthuellung: {
    doppelkopf: '/kalender/enthuellung-doppelkopf.webp',
    browort: '/kalender/enthuellung-browort.webp',
    skat: '/kalender/enthuellung-skat.webp',
    brochess: '/kalender/enthuellung-brochess.webp',
    kartenmanufaktur: '/kalender/enthuellung-kartenmanufaktur.webp',
  },
};

/**
 * Welche Fassung des Tuer-Films. WebM traegt den Alphakanal — aber WebKit
 * (Safari, die iOS-App) spielt es zwar ab, wirft den Alphakanal dabei weg, und
 * `mix-blend-mode` auf einem <video> mischt es dort auch nicht mit dem Bild
 * darunter: Im Simulator stand die Tuer am 30.11.2026 beide Male auf Schwarz.
 * Darum laeuft der Film ZUERST (Tuer auf, Lichtblitz) und das Spielbild
 * taucht erst danach aus dem Licht auf — so ist Schwarz nie zu sehen. In
 * WebKit das MP4, weil es dort sicher spielt.
 */
function filmFassung(): 'webm' | 'mp4' {
  try {
    const ua = navigator.userAgent;
    const webkit = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android|Edg\//.test(ua);
    if (webkit) return 'mp4';
    return document.createElement('video').canPlayType('video/webm; codecs="vp9"') ? 'webm' : 'mp4';
  } catch {
    return 'mp4';
  }
}

const spielName = (id: string): string => KALENDER_SOLO[id]?.name ?? t(`game.${id}`);
const bildFuer = (id: string): string => KALENDER_BILDER.enthuellung[id] ?? KALENDER_SOLO[id]?.bild ?? bannerFuer(id);

/** Bis Mitternacht — dann geht das naechste Tuerchen auf. Gerätezeit genuegt fuer die Anzeige. */
function bisMitternacht(jetzt: Date): string {
  const morgen = new Date(jetzt);
  morgen.setHours(24, 0, 0, 0);
  const sek = Math.max(0, Math.floor((morgen.getTime() - jetzt.getTime()) / 1000));
  const zwei = (n: number) => String(n).padStart(2, '0');
  return `${zwei(Math.floor(sek / 3600))}:${zwei(Math.floor((sek % 3600) / 60))}:${zwei(sek % 60)}`;
}

function useUhr(): Date {
  const [jetzt, setJetzt] = useState(() => new Date());
  useEffect(() => {
    const takt = window.setInterval(() => setJetzt(new Date()), 1000);
    return () => window.clearInterval(takt);
  }, []);
  return jetzt;
}

/**
 * Der Knopf oben auf der Startseite — auf dem Platz, den bis zum 30.11.2026
 * die Belohnungen hatten, und etwas groesser als die Pille daneben: das
 * Tuerchen von heute, „neu", solange es zu ist.
 */
export function KalenderKnopf({ sicht, onOeffne }: { sicht: KalenderSicht; onOeffne: () => void }): React.JSX.Element {
  // Seit der 24er-Wand kann „heute" ein Türchen ohne Spiel sein — dann kein „neu".
  const heute = sicht.tueren.find((tuer) => tuer.zustand === 'heute' && !!tuer.spiel);
  const naechste = sicht.tueren.find((tuer) => tuer.zustand === 'morgen');
  // Liegt irgendwo eine gewonnene Belohnung bereit, leuchtet der Knopf ebenfalls.
  const abholbar = sicht.tueren.some((tuer) => tuer.belohnung?.zustand === 'gewonnen');
  const neu = (!!heute && kalenderGesehen() < heute.tag) || abholbar;
  const zahl = heute?.tag ?? naechste?.tag;
  return (
    <button
      type="button"
      // `sg-pille`: dieselbe gemalte Holzplatte wie der Aufgaben-Knopf daneben (startgruppe.css).
      className={`sg-pille ak-knopf${neu ? ' ak-knopf-neu' : ''}`}
      onClick={onOeffne}
      aria-label={heute ? tf('kalender.aria', { n: heute.tag }) : t('kalender.titel')}
    >
      <Girlande />
      <span className="ak-knopf-tuer" aria-hidden>
        <span className="ak-knopf-zahl">{zahl ?? '★'}</span>
      </span>
      <span className="ak-knopf-text">
        <small>{t('kalender.titel')}</small>
        <strong>{heute ? tf('kalender.tuer', { n: heute.tag }) : naechste ? tf('kalender.abTag', { n: naechste.tag }) : t('kalender.alleOffen')}</strong>
      </span>
      {neu && <b className="ak-knopf-punkt">{abholbar ? '🎁' : t('kalender.marke.neu')}</b>}
    </button>
  );
}

/**
 * Schmuck um den Kalender-Knopf (Tom, 30.11.2026: „ein bisschen Tannen und
 * eine Glocke oder Weihnachtskugel drumherum"). Gezeichnet statt bestellt,
 * damit er mit der Platte mitwaechst; die Kugeln schaukeln leise.
 */
function Girlande(): React.JSX.Element {
  // Dichte Tannenzweige entlang der Oberkante, an den Ecken etwas voller.
  const zweige = [4, 20, 36, 52, 68, 84, 100, 116, 132, 148, 164, 180, 196];
  const nadeln = [-70, -50, -30, -12, 6, 24, 42, 60, 78];
  return (
    <svg className="ak-girlande" viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden>
      <defs>
        <radialGradient id="ak-kugel-rot" cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor="#ff9a8a" />
          <stop offset="0.45" stopColor="#d0281e" />
          <stop offset="1" stopColor="#5e0b07" />
        </radialGradient>
        <radialGradient id="ak-kugel-gold" cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor="#fff4c0" />
          <stop offset="0.45" stopColor="#efb823" />
          <stop offset="1" stopColor="#6e4206" />
        </radialGradient>
      </defs>
      {zweige.map((x, i) => (
        <g key={x} transform={`translate(${x} ${4 + (i % 3)}) rotate(${(i % 2 ? 1 : -1) * (6 + (i % 3) * 4)})`}>
          {nadeln.map((w) => (
            <line
              key={w}
              x1="0"
              y1="0"
              x2={Math.sin((w * Math.PI) / 180) * 12}
              y2={Math.cos((w * Math.PI) / 180) * 9}
              stroke={i % 3 === 0 ? '#1d5530' : i % 3 === 1 ? '#2c7d45' : '#246b3b'}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
      {/* Kugeln und Glocke sitzen an der Oberkante — tiefer hängend deckten sie die Schrift zu. */}
      <g className="ak-schaukel ak-schaukel-1"><line x1="12" y1="8" x2="12" y2="11" stroke="#e0b050" strokeWidth="1.2" /><circle cx="12" cy="16" r="6" fill="url(#ak-kugel-rot)" /><circle cx="10" cy="14" r="1.4" fill="#fff" opacity="0.7" /></g>
      <g className="ak-schaukel ak-schaukel-2"><line x1="96" y1="8" x2="96" y2="10" stroke="#e0b050" strokeWidth="1.2" /><circle cx="96" cy="13.5" r="4.5" fill="url(#ak-kugel-gold)" /><circle cx="94.5" cy="12" r="1.1" fill="#fff" opacity="0.7" /></g>
      <g className="ak-schaukel ak-schaukel-3"><line x1="160" y1="8" x2="160" y2="10" stroke="#e0b050" strokeWidth="1.2" /><circle cx="160" cy="14" r="5" fill="url(#ak-kugel-rot)" /><circle cx="158.5" cy="12.5" r="1.2" fill="#fff" opacity="0.7" /></g>
      <g className="ak-schaukel ak-schaukel-2">
        <path d="M188 8 q-1.2 9 -7.5 12 h15 q-6.3 -3 -7.5 -12 z" fill="url(#ak-kugel-gold)" stroke="#6e4206" strokeWidth="0.8" />
        <circle cx="188" cy="21.5" r="2" fill="#6e4206" />
        <path d="M183 6 q5 -5 10 0 M188 4.5 l-4 5 M188 4.5 l4 5" fill="none" stroke="#d0281e" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Ein Bild hinter der Tuer: das Spielbanner — oder ein Geschenk, solange das Spiel ein Geheimnis ist. */
function Bild({ spiel, unscharf = false }: { spiel?: string; unscharf?: boolean }): React.JSX.Element {
  if (!spiel) return <span className={`ak-bild ak-bild-geschenk${unscharf ? ' ak-unscharf' : ''}`} aria-hidden>🎁</span>;
  return (
    <span
      className={`ak-bild${unscharf ? ' ak-unscharf' : ''}`}
      style={{ backgroundImage: `url(${bildFuer(spiel)})` }}
      aria-hidden
    />
  );
}

/**
 * Die Belohnung eines Tuerchens (Tom, 01.12.2026): einmal gewinnen, dann ein
 * Accessoire passend zum Spiel abholen. Der Server merkt sich den Sieg
 * (kalender-belohnung.ts); hier steht nur, wie weit man ist.
 */
function Belohnung({
  tuer,
  onAbholen,
}: {
  tuer: KalenderTuer;
  onAbholen: (spiel: string) => Promise<void>;
}): React.JSX.Element | null {
  const [laeuft, setLaeuft] = useState(false);
  const [jubel, setJubel] = useState(false);
  const b = tuer.belohnung;
  if (!b || !tuer.spiel) return null;
  const slot = (SLOTS.find((x) => b.stueck.startsWith(`${x}-`)) ?? 'hut') as Slot;
  const name = t(`kosmetik.${b.stueck}`);
  return (
    <div className={`ak-belohnung ak-belohnung-${b.zustand}${jubel ? ' ak-belohnung-jubel' : ''}`}>
      <span className="ak-belohnung-bild">
        <StueckBild itemId={b.stueck} slot={slot} groesse={3.2} />
      </span>
      <span className="ak-belohnung-text">
        {b.zustand === 'offen' && (
          <>
            <small>{t('kalender.lohn.sieg')}</small>
            <strong>{tf('kalender.lohn.offen', { name })}</strong>
          </>
        )}
        {b.zustand === 'gewonnen' && (
          <>
            <small>{t('kalender.lohn.gewonnen')}</small>
            <strong>{tf('kalender.lohn.wartet', { name })}</strong>
          </>
        )}
        {b.zustand === 'abgeholt' && (
          <>
            <small>{t('kalender.lohn.abgeholt')}</small>
            <strong>{tf('kalender.lohn.imSpind', { name })}</strong>
          </>
        )}
      </span>
      {b.zustand === 'gewonnen' && (
        <button
          type="button"
          className="ak-abholen"
          disabled={laeuft}
          onClick={() => {
            setLaeuft(true);
            void onAbholen(tuer.spiel!)
              .then(() => setJubel(true))
              .finally(() => setLaeuft(false));
          }}
        >
          {t('kalender.lohn.abholen')}
        </button>
      )}
    </div>
  );
}

/** Die grosse Tuer von heute. Zu, bis man tippt — dann schwingt sie auf und das Spiel kommt heraus. */
function HeuteTuer({
  tuer,
  onSpielen,
  onAuf,
  onWeiter,
  onAbholen,
}: {
  tuer: KalenderTuer;
  onSpielen: (spiel: string) => void;
  /** Die Tuer ist aufgegangen — die Wand darunter klappt ihr Tuerchen mit auf. */
  onAuf: () => void;
  /** Beim App-Start (TagesTuer): zweiter Knopf „Weiter zum Hauptmenü". */
  onWeiter?: () => void;
  /** Belohnung abholen (nur im Kalender; die Tür beim App-Start zeigt sie nur an). */
  onAbholen?: (spiel: string) => Promise<void>;
}): React.JSX.Element {
  const [offen, setOffen] = useState(() => kalenderGesehen() >= tuer.tag);
  const [geradeAuf, setGeradeAuf] = useState(false);
  // Laeuft gerade Robins Tuer-Film (A1)? Dann ersetzt er das Aufschwingen der gezeichneten Tuer.
  const [film, setFilm] = useState<'webm' | 'mp4' | null>(null);
  // Sicherung: Startet der Film nicht (Stromsparmodus, kein Autoplay), kommt das Bild trotzdem.
  // Als Effekt, damit die Uhr beim Abbau mitgeht — sonst setzt sie Zustand an einer Tuer, die es nicht mehr gibt.
  useEffect(() => {
    if (!film) return;
    const uhr = window.setTimeout(() => setFilm(null), 2500);
    return () => window.clearTimeout(uhr);
  }, [film]);
  const oeffne = () => {
    if (offen) return;
    setOffen(true);
    setGeradeAuf(true);
    if (KALENDER_BILDER.oeffnen) {
      setFilm(filmFassung());
    }
    merkeKalenderGesehen(tuer.tag);
    meldeKalenderTuer(tuer.tag);
    onAuf();
  };
  return (
    <section
      className={`ak-heute${offen ? ' ak-heute-offen' : ''}${geradeAuf ? ' ak-heute-auf' : ''}${KALENDER_BILDER.oeffnen ? ' ak-heute-film' : ''}${film ? ' ak-film-laeuft' : ''}`}
    >
      <div className="ak-schild">
        <span aria-hidden>🎁</span> {tf('kalender.tuer', { n: tuer.tag })}
      </div>
      <div className="ak-buehne">
        <div className="ak-inhalt">
          <Bild spiel={tuer.spiel} />
          {film && KALENDER_BILDER.oeffnen && (
            <video
              className="ak-oeffnen-film"
              src={film === 'webm' ? KALENDER_BILDER.oeffnen.webm : KALENDER_BILDER.oeffnen.mp4}
              autoPlay
              muted
              playsInline
              aria-hidden
              onEnded={() => setFilm(null)}
              onError={() => setFilm(null)}
            />
          )}
          <div className="ak-funken" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ '--ak-w': `${(i * 360) / 14}deg`, '--ak-v': `${0.6 + (i % 3) * 0.2}` } as React.CSSProperties} />
            ))}
          </div>
        </div>
        <button
          type="button"
          className="ak-grosstuer"
          style={KALENDER_BILDER.oeffnen ? { backgroundImage: `url(${KALENDER_BILDER.oeffnen.start})` } : undefined}
          onClick={oeffne}
          aria-label={offen ? undefined : tf('kalender.tuerOeffnen', { n: tuer.tag })}
          tabIndex={offen ? -1 : 0}
        >
          <span className="ak-grosstuer-zahl">{tuer.tag}</span>
          <span className="ak-grosstuer-knauf" aria-hidden />
          {!offen && <span className="ak-tippen">{t('kalender.tippen')}</span>}
        </button>
      </div>
      <div className="ak-heute-fuss">
        {offen ? (
          <>
            <p className="ak-neu">{neuText()}</p>
            <h3>{tuer.spiel ? spielName(tuer.spiel) : t('kalender.ueberraschung')}</h3>
            {tuer.spiel && (
              <button type="button" className="ak-spielen" onClick={() => onSpielen(tuer.spiel!)}>
                {t('kalender.spielen')}
              </button>
            )}
            <Belohnung tuer={tuer} onAbholen={onAbholen ?? (async () => undefined)} />
            {onWeiter && (
              <button type="button" className="ak-weiter" onClick={onWeiter}>
                {t('kalender.weiter')}
              </button>
            )}
          </>
        ) : (
          <p className="ak-neu">{t('kalender.heuteWartet')}</p>
        )}
      </div>
    </section>
  );
}

/** Necken mit morgen: unscharfes Bild, Name nur als Rätsel, Countdown. */
function Morgen({ tuer, erstes }: { tuer: KalenderTuer; erstes: boolean }): React.JSX.Element {
  const jetzt = useUhr();
  return (
    <section className="ak-morgen">
      <Bild spiel={tuer.spiel} unscharf />
      <div className="ak-morgen-text">
        <p>{t(erstes ? 'kalender.gehtLos' : 'kalender.morgen')}</p>
        <strong>{tf('kalender.tuer', { n: tuer.tag })}</strong>
        <span className="ak-uhr" aria-label={t('kalender.zeitBis')}>
          {bisMitternacht(jetzt)}
        </span>
      </div>
    </section>
  );
}

/**
 * Beim ersten App-Start eines Tages, solange das heutige Tuerchen zu ist
 * (Tom, 30.11.2026): „Hey, Türchen öffnen" — die Tuer allein auf der Buehne.
 * Nach dem Oeffnen „Jetzt spielen" oder „Weiter zum Hauptmenü". Wer vorher
 * wegtippt, sieht sie beim naechsten App-Start wieder; erst das Oeffnen zaehlt.
 */
export function TagesTuer({
  tuer,
  onZu,
  onSpielen,
  onKalender,
}: {
  tuer: KalenderTuer;
  onZu: () => void;
  onSpielen: (spiel: string) => void;
  onKalender: () => void;
}): React.JSX.Element {
  const [auf, setAuf] = useState(() => kalenderGesehen() >= tuer.tag);
  const lichter = useMemo(() => Array.from({ length: 13 }, (_, i) => ['#ffd75a', '#ff6b5a', '#7fe0a0', '#8fc8ff'][i % 4]), []);
  return createPortal(
    <div className="ak ak-tagestuer" role="dialog" aria-label={tf('kalender.aria', { n: tuer.tag })}>
      <div className="ak-schnee" aria-hidden />
      <div className="ak-strahlen" aria-hidden />
      <div className="ak-lichter" aria-hidden>
        {lichter.map((farbe, i) => (
          <i key={i} style={{ '--ak-farbe': farbe, animationDelay: `${(i * 0.37) % 2}s` } as React.CSSProperties} />
        ))}
      </div>
      <header className="ak-tagestuer-kopf">
        <p>{t('kalender.titel')}</p>
        <h2>{auf ? `${neuText()}!` : t('kalender.wartet')}</h2>
      </header>
      <div className="ak-tagestuer-mitte">
        <HeuteTuer tuer={tuer} onSpielen={onSpielen} onAuf={() => setAuf(true)} onWeiter={onZu} />
      </div>
      <footer className="ak-tagestuer-fuss">
        {!auf && (
          <button type="button" className="ak-leise" onClick={onZu}>
            {t('kalender.spaeter')}
          </button>
        )}
        <button type="button" className="ak-leise" onClick={onKalender}>
          {t('kalender.ganzer')}
        </button>
      </footer>
    </div>,
    document.body,
  );
}

export function Adventskalender({
  sicht: start,
  onZu,
  onSpielen,
  onNeu,
}: {
  sicht: KalenderSicht;
  onZu: () => void;
  onSpielen: (spiel: string) => void;
  /** Nach dem Abholen: der neue Stand, damit auch der Knopf auf der Startseite ihn kennt. */
  onNeu?: (sicht: KalenderSicht) => void;
}): React.JSX.Element {
  const [sicht, setSicht] = useState(start);
  // Beim Öffnen frisch holen: Ein Sieg seit dem Laden der Startseite soll gleich zum Abholen bereitstehen.
  useEffect(() => {
    let lebt = true;
    api
      .kalender()
      .then((neu) => {
        if (lebt && neu.aktiv) setSicht(neu);
      })
      .catch(() => undefined);
    return () => {
      lebt = false;
    };
  }, []);
  const abholen = async (spiel: string): Promise<void> => {
    const neu = await api.kalenderBelohnung(spiel);
    setSicht(neu);
    onNeu?.(neu);
  };
  const heute = sicht.tueren.find((tuer) => tuer.zustand === 'heute' && !!tuer.spiel);
  const morgen = sicht.tueren.find((tuer) => tuer.zustand === 'morgen');
  const [wackelt, setWackelt] = useState<number | null>(null);
  // Als Effekt, damit die Uhr beim Abbau mitgeht: Im Testlauf feuerte sie sonst
  // nach dem Ende der Umgebung („window is not defined“ ausserhalb der Tests).
  useEffect(() => {
    if (wackelt === null) return;
    const uhr = window.setTimeout(() => setWackelt(null), 500);
    return () => window.clearTimeout(uhr);
  }, [wackelt]);
  // Bis die Tuer von heute aufgemacht ist, bleibt auch ihr Tuerchen in der
  // Wand zu — sonst schaute das Spiel schon an der Kante heraus.
  const [heuteAuf, setHeuteAuf] = useState(() => !!heute && kalenderGesehen() >= heute.tag);
  const zustandVon = (tuer: KalenderTuer): KalenderTuer['zustand'] | 'heute-auf' =>
    tuer.zustand === 'heute' && heuteAuf ? 'heute-auf' : tuer.zustand;
  const offene = sicht.tueren.filter((tuer) => tuer.zustand === 'offen' || tuer.zustand === 'heute').length;

  // Die Lichterkette: feste Farben im Wechsel, Funkeln versetzt.
  const lichter = useMemo(() => Array.from({ length: 13 }, (_, i) => ['#ffd75a', '#ff6b5a', '#7fe0a0', '#8fc8ff'][i % 4]), []);

  useEffect(() => {
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && onZu();
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);

  const tippeTuer = (tuer: KalenderTuer) => {
    if ((tuer.zustand === 'offen' || zustandVon(tuer) === 'heute-auf') && tuer.spiel) {
      onSpielen(tuer.spiel);
      return;
    }
    setWackelt(tuer.tag);
  };

  return createPortal(
    <div className="ak" role="dialog" aria-label={t('kalender.titel')}>
      <div className="ak-schnee" aria-hidden />
      <div className="ak-lichter" aria-hidden>
        {lichter.map((farbe, i) => (
          <i key={i} style={{ '--ak-farbe': farbe, animationDelay: `${(i * 0.37) % 2}s` } as React.CSSProperties} />
        ))}
      </div>
      <header className="ak-kopf">
        <div>
          <h2>{t('kalender.titel')}</h2>
          <p>
            {tf('kalender.untertitel', { offen: offene, gesamt: sicht.tueren.length })}
          </p>
        </div>
        <button type="button" className="ak-zu" onClick={onZu} aria-label={t('kalender.schliessen')}>
          ✕
        </button>
      </header>

      <div className="ak-inhalt-scroll">
        {heute && <HeuteTuer key={heute.tag} tuer={heute} onSpielen={onSpielen} onAuf={() => setHeuteAuf(true)} onAbholen={abholen} />}

        {/* Gewonnene Belohnungen früherer Türchen, die noch abzuholen sind (offene stehen als 🎁 an der Kachel). */}
        {sicht.tueren
          .filter((tuer) => tuer.zustand === 'offen' && tuer.belohnung?.zustand === 'gewonnen')
          .map((tuer) => (
            <div key={tuer.tag} className="ak-frueher">
              <span className="ak-frueher-tag">{tf('kalender.tuer', { n: tuer.tag })}</span>
              <Belohnung tuer={tuer} onAbholen={abholen} />
            </div>
          ))}
        {morgen && <Morgen tuer={morgen} erstes={sicht.tag === 0} />}

        <div className="ak-wand">
          {sicht.tueren.map((tuer) => {
            const zustand = zustandVon(tuer);
            const auf = zustand === 'offen' || zustand === 'heute-auf';
            return (
              <button
                type="button"
                key={tuer.tag}
                className={`ak-tuer ak-tuer-${zustand}${wackelt === tuer.tag ? ' ak-wackel' : ''}`}
                data-schild={zustand === 'morgen' ? t('kalender.marke.morgen') : undefined}
                onClick={() => tippeTuer(tuer)}
                aria-label={auf && tuer.spiel ? tf('kalender.tuerMitSpiel', { n: tuer.tag, spiel: spielName(tuer.spiel) }) : tf('kalender.tuer', { n: tuer.tag })}
              >
                {auf && <Bild spiel={tuer.spiel} />}
                {zustand === 'morgen' && <Bild spiel={tuer.spiel} unscharf />}
                <span className="ak-fluegel">
                  <span className="ak-zahl">{tuer.tag}</span>
                </span>
                {auf && tuer.spiel && <span className="ak-name">{spielName(tuer.spiel)}</span>}
                {zustand === 'zu' && <span className="ak-schloss" aria-hidden>🔒</span>}
                {tuer.belohnung?.zustand === 'gewonnen' && <span className="ak-marke ak-marke-gewonnen" aria-label={t('kalender.lohn.aria.gewonnen')}>🎁</span>}
                {tuer.belohnung?.zustand === 'abgeholt' && <span className="ak-marke" aria-label={t('kalender.lohn.aria.abgeholt')}>✓</span>}
                {tuer.belohnung?.zustand === 'offen' && zustand !== 'heute' && (
                  <span className="ak-marke ak-marke-offen" aria-label={t('kalender.lohn.aria.offen')}>🎁</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}

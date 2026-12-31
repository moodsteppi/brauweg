import { useCallback, useEffect, useRef, useState } from 'react';
import { useHubWischen } from './hub-wischen';
import type { Me } from '../api';
import { mitEdelsteinen, serverAdresse } from '../laufzeit';
import { PC_DOWNLOAD, pcDownloadAnbieten } from '../pc-client';
import { kompakteZahl, t, zahl } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';

/** Bis 9.999 ausgeschrieben (wie im Entwurf), darüber kurz („12K“). */
const kopfZahl = (n: number): string => (n < 10000 ? zahl(n) : kompakteZahl(n));
import { Pinguin } from '../pinguin';
import { eigeneFigur } from '../spind/skin';
import { portraitVon } from '../startseite/lobby';
import { startseiteNeu } from '../startseite/schalter';
import { imUmfang } from '../umfang';
import { bereiteTruhen } from '../kisten/kisten';
import { spiele } from '../klang';
import { HubBildIcon, type HubMotiv } from './HubBildIcon';
import { useZuflug } from './Zuflug';
import { PcFreundesleiste } from './PcFreundesleiste';
import { useBreit } from '../pc-breit';
import { CUP_START_MS } from '../cup/sicht';

/**
 * Der Rahmen des neuen Hubs: Kopf, Inhalt, Reiterleiste.
 *
 * Die Online-Zeile („5 Spieler gerade am Tisch") ist seit dem 28.11.2026 weg
 * (Robin, Startseiten-Umbau): Der Kopf zeigt nur noch Spieler und Guthaben.
 *
 * Zustand, Wisch-Geste und alle Blätter bleiben in GameSelect — dieser
 * Rahmen zeichnet nur. So geht beim Umbau keine Funktion verloren: Was das
 * alte Hub kann, kann das neue auch, es sieht nur anders aus.
 */

type Reiter = 'shop' | 'clan' | 'spielen' | 'blatt' | 'profil' | 'spiele' | 'cup';

/** Alle Reiter verwenden dieselbe grün-goldene Bildfamilie. */
const REITER_BILD: Record<Exclude<Reiter, 'cup'>, HubMotiv> = {
  shop: 'shop', spiele: 'games', spielen: 'home', blatt: 'collection', clan: 'clan', profil: 'menu',
};

/** Der Cup zählt vom 1. bis zum 7.1.2027 einschließlich (`CUP_ENDE` in server/src/cup.ts); der Reiter steht länger. */
const CUP_VORBEI_MS = Date.parse('2027-01-08T00:00:00+01:00');

export function cupLaeuft(jetzt: number = Date.now()): boolean {
  return jetzt >= CUP_START_MS && jetzt < CUP_VORBEI_MS;
}

function ReiterBild({ reiter }: { reiter: Reiter }): React.JSX.Element {
  // Der Cup hat kein Motiv im Atlas, aber ein gemaltes Bild in derselben grün-goldenen Art
  // (Tom, 20.12.2026: „im gleichen Stil wie die anderen“). Ein Einzelbild statt Atlas-Platz,
  // weil der Reiter nach dem 11.01.2027 wieder verschwindet.
  if (reiter === 'cup') return <img className="hb-nav-bild" src="/hub/navigation/cup.webp" alt="" />;
  return <HubBildIcon motiv={REITER_BILD[reiter]} className="hb-nav-bild" />;
}

export function NeuerRahmen<T extends Reiter>({
  me,
  tab,
  tabFolge,
  trophies,
  onWeg,
  kaufbar,
  onGuthaben,
  onTab,
  renderTab,
  zurueck,
  children,
}: {
  me: Me;
  tab: T;
  tabFolge: T[];
  trophies: number;
  onWeg: () => void;
  /** Der Münz-Shop ist erreichbar; Echtgeldpakete gehören nicht in diesen Reiter. */
  kaufbar: boolean;
  /** Tipp auf Münzen oder Edelsteine im Kopf; fehlt er, öffnet der Tipp nur den Shop-Reiter. */
  onGuthaben?: (art: 'muenzen' | 'edelsteine') => void;
  onTab: (tab: T) => void;
  renderTab: (tab: T) => React.JSX.Element | null;
  /** Unterseite im offenen Reiter: Wisch nach rechts führt zurück statt zum Nachbarn (hub-wischen.ts). */
  zurueck?: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const inhalt = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  // Jeder Reiter hat seinen festen Platz im Track, damit beim Ziehen die
  // Nachbarseite schon daneben liegt. Der offene Reiter steht nicht in der
  // Leiste (Profil auf der Webseite)? Dann bekommt er einen Platz am Ende.
  const seiten = tabFolge.includes(tab) ? tabFolge : [...tabFolge, tab];
  // Gerendert wird nur, was schon offen war oder gerade angefasst wird —
  // sonst lüde der Start alle Reiter auf einmal. Was einmal hing, bleibt
  // hängen: Wer zurückwischt, sieht die Seite, nicht „wird geladen…".
  const [geladen, setGeladen] = useState<ReadonlySet<T>>(() => new Set([tab]));
  const vorbereiten = useCallback((tabs: T[]) => {
    setGeladen((alt) => (tabs.every((t) => alt.has(t)) ? alt : new Set([...alt, ...tabs])));
  }, []);
  const zeigt = geladen.has(tab) ? geladen : new Set([...geladen, tab]);
  if (zeigt !== geladen) setGeladen(zeigt);
  useHubWischen(inhalt, trackRef, tab, tabFolge, seiten, onTab, vorbereiten, zurueck);
  const zumShop = kaufbar ? (art: 'muenzen' | 'edelsteine') => (onGuthaben ? onGuthaben(art) : onTab('shop' as T)) : undefined;
  // Der Kopf mit Spieler und Guthaben steht nur auf dem Start (Bauplan); die
  // anderen Reiter haben ihre eigene Überschrift. Er hängt im Platz des
  // Starts und zieht mit ihm zur Seite — stünde er über dem Track, spränge
  // der Inhalt beim Wechsel um seine Höhe.
  const neuerKopf = startseiteNeu && imUmfang('startseite-gruppe');
  // Querformat am PC (pc-breit.ts): Kopf und Reiter stehen oben in einer
  // Leiste über allen Reitern, rechts die Freundesleiste. Der Kopf zieht dann
  // nicht mehr mit dem Start zur Seite — er gehört zu jedem Reiter.
  const breit = useBreit();
  // Im Browser unter Windows: der Weg zum PC-Client (docs/PC-CLIENT.md).
  const mitDownload = pcDownloadAnbieten;
  // Im Querformat bekommt das Hub seinen eigenen Zoom (index.html); Spiele
  // und Tische behalten den der Handyspalte. Darum meldet es sich an und ab.
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add('hub-offen');
    window.dispatchEvent(new Event('brauweg:zoom'));
    return () => {
      html.classList.remove('hub-offen');
      window.dispatchEvent(new Event('brauweg:zoom'));
    };
  }, []);
  // Neu Gewonnenes fliegt in den Kopf, sobald der Start zu sehen ist (Zuflug.tsx).
  const { anzeige, ebene: zuflug } = useZuflug({ trophaeen: trophies, muenzen: me.coins, edelsteine: me.gems }, tab === 'spielen', me.id);
  const kopf = (
    <>
      <header className="hb-kopf">
        <button type="button" className="hb-spieler" onClick={() => onTab('profil' as T)} aria-label={tf('rahmen.spieler.aria', { name: me.displayName, stufe: me.level.stufe })}>
          {neuerKopf ? (
            // Neue Startseite: nur der Kopf des eigenen 3D-Pinguins wie im Profil (Robin, 29.11.2026) —
            // der ganze Pinguin steht ja schon groß auf der Bühne, das alte Profilbild passt nicht mehr dazu.
            <img className="hb-ava" src={portraitVon(eigeneFigur(me))} alt="" draggable={false} />
          ) : me.avatarUrl ? (
            <img className="hb-ava" src={serverAdresse(me.avatarUrl)} alt="" draggable={false} />
          ) : (
            <span className="hb-ava">
              <Pinguin getragen={me.avatar} groesse={2.2} />
            </span>
          )}
          <span className="hb-wer">
            <strong>{me.displayName}</strong>
            <span>{tf('rahmen.stufe', { stufe: me.level.stufe })}</span>
            <span className="hb-balken is-xp" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.round((me.level.imLevel / Math.max(1, me.level.fuerLevel)) * 100))}%` }} />
            </span>
          </span>
        </button>
        <div className="hb-geld">
          <button type="button" className="hb-pill is-pk hb-pokal-zugang" data-zuflug="trophaeen" onClick={onWeg} title={t('trophaeenweg.titel')} aria-label={(me.bereit.weg ?? 0) > 0 ? tn('rahmen.wegBereit', me.bereit.weg ?? 0, {trophaeen:trophies}) : tf('rahmen.wegOeffnen',{n:trophies})}>
            <img src="/hub/symbol-pokal.webp" alt="" />
            {kopfZahl(anzeige.trophaeen)}
            {(me.bereit.weg ?? 0) > 0 && <span className="hb-pokal-bereit" aria-hidden="true">{me.bereit.weg}</span>}
          </button>
          {[
            { wert: me.coins, zeigt: anzeige.muenzen, bild: '/hub/symbol-muenze.webp', name: 'muenzen' },
            ...(mitEdelsteinen() ? [{ wert: me.gems, zeigt: anzeige.edelsteine, bild: '/hub/symbol-edelstein.webp', name: 'edelsteine' }] : []),
          ].map(({ wert, zeigt, bild, name }) =>
            zumShop ? (
              <button type="button" key={name} className="hb-pill" data-zuflug={name} onClick={() => zumShop(name as 'muenzen' | 'edelsteine')} aria-label={tf(`rahmen.${name}.zumShop`, { n: wert })}>
                <img src={bild} alt="" />
                {kopfZahl(zeigt)}
              </button>
            ) : (
              <span key={name} className="hb-pill" data-zuflug={name} aria-label={tf(`rahmen.${name}`, { n: wert })}>
                <img src={bild} alt="" />
                {kopfZahl(zeigt)}
              </span>
            ),
          )}
        </div>
      </header>
    </>
  );
  const nav = (
    <nav className={`hb-tabs${tabFolge.length === 6 ? ' is-sechs' : ''}`} aria-label={t('rahmen.bereiche')}>
      {tabFolge.map((r) => {
        const remote = r === 'spiele' && neuerKopf;
        const label = remote ? 'BroRemote' : t(`rahmen.reiter.${r}`);
        const haupt = r === 'spielen';
        // Punkt am Profil: Geburtstagsgeschenk. Punkt am Start: unter „Heute"
        // oder auf dem Trophäenweg liegt etwas bereit — beides erreicht man
        // nur über den Start.
        const bereit = bereiteTruhen(me.bereit) + me.bereit.aufgaben + (me.bereit.weg ?? 0);
        const cupLive = r === 'cup' && cupLaeuft();
        const punkt = (r === 'profil' && me.birthdayRewardClaimable) || (haupt && bereit > 0);
        return (
          <button
            type="button"
            key={r}
            className={`hb-tab${haupt ? ' is-haupt' : ''}${r === 'cup' ? ' is-cup' : ''}${tab === r ? ' is-an' : ''}`}
            aria-current={tab === r ? 'page' : undefined}
            aria-label={
              punkt
                ? haupt
                  ? tf('rahmen.reiter.bereit', { reiter: label, n: bereit })
                  : tf('rahmen.reiter.geschenk', { reiter: label })
                : cupLive
                  ? tf('rahmen.reiter.cupLaeuftAria', { reiter: label })
                  : label
            }
            onClick={() => {
              spiele('tipp');
              onTab(r);
            }}
          >
            {haupt ? (
              <span className="hb-tab-rund">
                <ReiterBild reiter={r} />
              </span>
            ) : remote ? (
              <img className="hb-nav-bild" src="/hub/navigation/broremote.svg" alt="" />
            ) : (
              <ReiterBild reiter={r} />
            )}
            <span>{label}</span>
            {cupLive && <span className="hb-tab-live" aria-hidden="true">{t('rahmen.reiter.cupLaeuft')}</span>}
            {punkt && <span className="hb-tab-punkt" aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );
  return (
    <div className="hb">
      {zuflug}
      {/* Wischen zieht die Hauptseiten mit (hub-wischen.ts); horizontale
          Spielreihen behalten ihre Geste. */}
      <div className="hb-inhalt" ref={inhalt}>
        <div className="front-track hb-track" ref={trackRef}>
          {seiten.map((tt) => (
            // Die Seiten daneben sind nur Vorschau: weder antippbar noch
            // per Tab oder Vorlesen erreichbar, bis sie offen sind.
            <div
              className={`hb-reiterplatz${tt === 'spielen' ? ' is-start' : ''}`}
              key={tt}
              inert={tt !== tab}
              aria-hidden={tt !== tab || undefined}
            >
              {tt === 'spielen' && !breit && kopf}
              <div className="hb-seite">{zeigt.has(tt) && renderTab(tt)}</div>
            </div>
          ))}
        </div>
      </div>

      {breit ? (
        <div className="hb-pc-leiste">
          {nav}
          {mitDownload && (
            <a className="hb-pc-download" href={PC_DOWNLOAD} title={t('pc-client.downloadHinweis')}>
              {t('pc-client.download')}
            </a>
          )}
          {kopf}
        </div>
      ) : (
        nav
      )}
      {breit && <PcFreundesleiste me={me} />}

      {children}
    </div>
  );
}

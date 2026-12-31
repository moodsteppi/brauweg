import { useEffect, useRef, useState } from 'react';

import type { Me } from '../api';
import { inAppSichtbar } from '../app-sichtbar';
import { t, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { LobbyFigur } from '../startseite/LobbyFigur';
import { AnprobeFigur } from './AnprobeFigur';
import { portraitVon } from '../startseite/lobby';
import { eigeneFigur, skinKennung, teileVon } from './skin';
import { spindGesehen, type Reiter } from './spind-merker';

import './spind.css';

/**
 * Das neue Profil (Robin, 29.11.2026, Entwurf 3 `profil-p3.png`) — hinter dem
 * Startseiten-Schalter (`startseiteNeu`); unter `?startseite=alt` bleibt das
 * alte `ProfilTab` zum Vergleich.
 *
 * Oben Name, Stufe und XP-Balken, darunter links der eigene Pinguin auf dem
 * Podest und rechts zwei große Plätze: Skin (mit dem Namen des getragenen)
 * und Emotes. Ein Tipp auf den Pinguin oder einen Platz öffnet den Spind beim
 * passenden Reiter. Bis zum 05.12.2026 waren es vier Plätze (Skin, Hut,
 * Brille, Emote); seit es nur noch Skins und Emotes gibt, füllen die zwei
 * die Höhe (Robin, Entwurf A „zwei große Plätze“).
 * Darunter das Pokalregal: je Spiel die Trophäen aus `me.stats`.
 *
 * **Raus gegenüber dem alten Profil:** Geburtstags-Countdown, Mini-
 * Freundesliste, Browort. **Bewusst kein „Skins im Shop“-Knopf** wie im
 * Entwurf — Robin will keine aufdringliche Werbung. Stattdessen trägt der
 * Skin-Platz ein kleines Fähnchen „Neu“, bis man den Spind einmal geöffnet
 * hat. Konto, Einstellungen und Klanghalle stehen unter dem Regal, damit
 * nichts verloren geht, was das alte Profil konnte.
 */
export function ProfilNeu({
  me,
  onZurueck,
  onSpind,
  onStufen,
  onKlanghalle,
  konto,
}: {
  me: Me;
  onZurueck: () => void;
  /** Öffnet den Spind beim genannten Reiter. */
  onSpind: (reiter: Reiter) => void;
  onStufen: () => void;
  onKlanghalle: () => void;
  /** Der Konto-Bereich des Hubs (`KontoBereich` in GameSelect). */
  konto: React.ReactNode;
}): React.JSX.Element {
  const figur = eigeneFigur(me);
  // Das Fähnchen verschwindet, sobald der Spind einmal offen war; der Merker
  // steht im Browser, nicht am Server — er ist ein Hinweis, kein Zustand.
  const [neu, setNeu] = useState(() => !spindGesehen());
  useEffect(() => {
    const auf = (): void => setNeu(!spindGesehen());
    window.addEventListener('brauweg:spind-gesehen', auf);
    return () => window.removeEventListener('brauweg:spind-gesehen', auf);
  }, []);

  const anteil = me.level.fuerLevel > 0 ? Math.min(1, me.level.imLevel / me.level.fuerLevel) : 1;
  const pokale = me.stats
    .filter((zeile) => inAppSichtbar(zeile.gameId) && (zeile.trophies > 0 || zeile.parties > 0))
    .sort((a, b) => b.trophies - a.trophies || b.parties - a.parties);

  // Die Reihe rollt zur Seite, und ihr Rollbalken ist versteckt: Der Rand
  // blendet nur dort aus, wo noch Pokale kommen. Ohne das sah der letzte wie
  // abgeschnitten aus, und mit einem festen Verlauf wirkte er am Ende blass.
  const reihe = useRef<HTMLDivElement>(null);
  const anzahl = pokale.length;
  useEffect(() => {
    const el = reihe.current;
    if (!el) return;
    const messen = (): void => {
      el.toggleAttribute('data-links', el.scrollLeft > 2);
      el.toggleAttribute('data-rechts', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    messen();
    el.addEventListener('scroll', messen, { passive: true });
    const waechter = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(messen);
    waechter?.observe(el);
    return () => {
      el.removeEventListener('scroll', messen);
      waechter?.disconnect();
    };
  }, [anzahl]);

  // Der Name zur gezeigten Figur, nicht zur gespeicherten Kennung (alte Skins sind der Bro).
  const skinName = t(`kosmetik.${skinKennung(figur)}`);

  return (
    <div className="sp sp-profil">
      <header className="sp-kopf">
        <button type="button" className="sp-rund" onClick={onZurueck} aria-label={t('profil.zurueckZumStart')}>
          <Pfeil />
        </button>
        <h1 className="sp-titel">{t('profil.titel')}</h1>
      </header>

      <button type="button" className="sp-namensleiste" onClick={onStufen} aria-label={tf('profil.neu.namensleiste', { name: me.displayName, stufe: me.level.stufe })}>
        <img className="sp-namensleiste-bild" src={portraitVon(figur)} alt="" />
        <strong className="sp-name">{me.displayName}</strong>
        <span className="sp-stufe">{me.level.stufe}</span>
        <span className="sp-xp">
          <small>
            {tf('profil.neu.xp', { hat: zahl(me.level.imLevel), braucht: zahl(me.level.fuerLevel) })}
          </small>
          <span className="sp-xp-balken">
            <i style={{ width: `${Math.round(anteil * 100)}%` }} />
          </span>
        </span>
      </button>

      <section className="sp-garderobe">
        <button type="button" className="sp-figurplatz" onClick={() => onSpind('skins')} aria-label={t('spind.oeffnen')}>
          <AnprobeFigur figur={figur} hoehe="80cqh" />
        </button>
        <div className="sp-plaetze">
          <button type="button" className="sp-platz sp-platz-gross" onClick={() => onSpind('skins')}>
            <span className="sp-platz-bild">
              <img src={portraitVon(figur)} alt="" />
            </span>
            <span className="sp-platz-name">
              {t('profil.neu.skin')}
              <small className="sp-platz-unter">{skinName}</small>
            </span>
            {neu && <em className="sp-faehnchen">{t('profil.neu.marke')}</em>}
          </button>
          <button type="button" className="sp-platz sp-platz-gross" onClick={() => onSpind('emotes')}>
            <span className="sp-platz-bild sp-platz-emote">
              {/* Winken ist eine Zelle breit und bleibt am Boden — Tanzen war 1,2 breit
                  und hing unter die Planke (Robin: „nach unten und nach rechts verzogen“). */}
              <LobbyFigur figur={figur} teile={teileVon()} emote="winken" hoehe="74px" standbild={0.5} />
            </span>
            <span className="sp-platz-name">
              {t('profil.neu.emotes')}
              <small className="sp-platz-unter">{t('profil.neu.emotes.unter')}</small>
            </span>
          </button>
        </div>
      </section>

      <section className="sp-regal" aria-label={t('profil.neu.pokale')}>
        <h2 className="sp-schild">{t('profil.neu.pokale')}</h2>
        {pokale.length === 0 ? (
          <p className="sp-leer">{t('profil.neu.pokale.leer')}</p>
        ) : (
          <div className="sp-pokale" ref={reihe}>
            {pokale.map((zeile) => (
              <span className="sp-pokal" key={zeile.gameId}>
                <img src="/hub/symbol-pokal.webp" alt="" />
                <span className="sp-pokal-schild">
                  <small>{t(`game.${zeile.gameId}`)}</small>
                  <b>{zahl(zeile.trophies)}</b>
                </span>
              </span>
            ))}
          </div>
        )}
        <span className="sp-regalbrett" aria-hidden="true" />
      </section>

      <div className="sp-mehr">
        <h2 className="sp-schild">{t('profil.konto.titel')}</h2>
        <button type="button" className="sp-zeile" onClick={onKlanghalle}>
          <img src="/hub/icon-klanghalle.webp" alt="" />
          <span>{t('profil.klanghalle')}</span>
          <b aria-hidden="true">›</b>
        </button>
        {konto}
      </div>
    </div>
  );
}

export function Pfeil(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

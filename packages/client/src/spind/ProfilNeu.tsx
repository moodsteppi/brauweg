import { useEffect, useState } from 'react';

import type { Me } from '../api';
import { inAppSichtbar } from '../app-sichtbar';
import { t, zahl } from '../i18n';
import { LobbyFigur } from '../startseite/LobbyFigur';
import { AnprobeFigur, PinguinKopf } from './AnprobeFigur';
import { eigeneTeile, kachelVonTeil, platzVon } from './sets';
import { spindGesehen, type Reiter } from './spind-merker';

import './spind.css';

/**
 * Das neue Profil (Robin, 29.11.2026, Entwurf 3 `profil-p3.png`) — hinter dem
 * Startseiten-Schalter (`startseiteNeu`); unter `?startseite=alt` bleibt das
 * alte `ProfilTab` zum Vergleich.
 *
 * Oben Name, Stufe und XP-Balken, darunter links der eigene 3D-Pinguin auf
 * dem Podest und rechts die vier Plätze Sets, Kopf, Brille, Emote (seit den
 * Sets am 05.12.2026 der Grundpinguin mit seinen Teilen). Ein Tipp
 * auf den Pinguin oder einen Platz öffnet den Spind beim passenden Reiter.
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
  // Seit den Sets (05.12.2026) ist jeder der Grundpinguin; was ihn ausmacht, sind seine Teile.
  const teile = eigeneTeile(me);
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

  const hut = teile.find((id) => platzVon(id) === 'hut');
  const brille = teile.find((id) => platzVon(id) === 'brille');

  return (
    <div className="sp sp-profil">
      <header className="sp-kopf">
        <button type="button" className="sp-rund" onClick={onZurueck} aria-label={t('profil.zurueckZumStart')}>
          <Pfeil />
        </button>
        <h1 className="sp-titel">{t('profil.titel')}</h1>
      </header>

      <button type="button" className="sp-namensleiste" onClick={onStufen} aria-label={`${me.displayName}, Stufe ${me.level.stufe}`}>
        <PinguinKopf className="sp-namensleiste-bild" teile={teile} />
        <strong className="sp-name">{me.displayName}</strong>
        <span className="sp-stufe">{me.level.stufe}</span>
        <span className="sp-xp">
          <small>
            {zahl(me.level.imLevel)} / {zahl(me.level.fuerLevel)} XP
          </small>
          <span className="sp-xp-balken">
            <i style={{ width: `${Math.round(anteil * 100)}%` }} />
          </span>
        </span>
      </button>

      <section className="sp-garderobe">
        <button type="button" className="sp-figurplatz" onClick={() => onSpind('skins')} aria-label="Spind öffnen">
          <AnprobeFigur hoehe="80cqh" teile={teile} />
        </button>
        <div className="sp-plaetze">
          <button type="button" className="sp-platz" onClick={() => onSpind('skins')}>
            <span className="sp-platz-bild">
              <PinguinKopf className="sp-platz-kopf" teile={teile} />
            </span>
            <span className="sp-platz-name">Sets</span>
            {neu && <em className="sp-faehnchen">Neu</em>}
          </button>
          <button type="button" className="sp-platz" onClick={() => onSpind('huete')}>
            <span className="sp-platz-bild">
              {hut ? <img src={kachelVonTeil(hut) ?? ''} alt="" /> : <HutZeichen />}
            </span>
            <span className="sp-platz-name">Kopf</span>
          </button>
          <button type="button" className="sp-platz" onClick={() => onSpind('brillen')}>
            <span className="sp-platz-bild">
              {brille ? <img src={kachelVonTeil(brille) ?? ''} alt="" /> : <BrillenZeichen />}
            </span>
            <span className="sp-platz-name">Brille</span>
          </button>
          <button type="button" className="sp-platz" onClick={() => onSpind('emotes')}>
            <span className="sp-platz-bild sp-platz-emote">
              {/* Winken ist eine Zelle breit und bleibt am Boden — Tanzen war 1,2 breit
                  und hing unter die Planke (Robin: „nach unten und nach rechts verzogen“). */}
              <LobbyFigur figur="basis" teile={teile} emote="winken" hoehe="52px" standbild={0.5} />
            </span>
            <span className="sp-platz-name">Emote</span>
          </button>
        </div>
      </section>

      <section className="sp-regal" aria-label="Pokale">
        <h2 className="sp-schild">Pokale</h2>
        {pokale.length === 0 ? (
          <p className="sp-leer">Noch keine Pokale — jede gewertete Partie bringt welche.</p>
        ) : (
          <div className="sp-pokale">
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
        <h2 className="sp-schild">Konto</h2>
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

/** Leerer Hutplatz: ein gezeichneter Umriss statt eines Kastens. */
function HutZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 32" width="52" height="36" aria-hidden="true" fill="none" stroke="#f5d27a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.7">
      <path d="M6 26c6 3 30 3 36 0M12 25c0-10 4-18 12-18s12 8 12 18" />
    </svg>
  );
}

function BrillenZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 48 24" width="52" height="28" aria-hidden="true" fill="none" stroke="#f5d27a" strokeWidth="2.4" strokeLinecap="round" opacity="0.7">
      <circle cx="13" cy="13" r="8" />
      <circle cx="35" cy="13" r="8" />
      <path d="M21 12c2-2 4-2 6 0" />
    </svg>
  );
}

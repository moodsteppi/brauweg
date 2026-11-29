/**
 * Der Einstieg von „Golf neu": der gemeinsame Spieleinstieg (SpielRahmen,
 * Spielart-Karten, Quick-Play, Gegen Bots, Mit Freunden) mit dem
 * Golf-Titelbild oben und den drei neuen Kursen als Karten
 * (docs/GOLF-NEU-PLAN.md, Abschnitt 6) — und die Seite „Gegen Bots".
 *
 * Nur das Aussehen. Zustände und Aufrufe kommen fertig aus dem Bildschirm
 * (screens/GolfNeu.tsx); was ein Knopf tut, steht dort.
 *
 * **Gemalte Bilder.** Titelbild und Kursbilder liegen unter
 * `/golf/neu/` (bilder.tsx). Gezeigt wird jedes erst, wenn es geladen hat;
 * fehlt eines, steht auf der Kurskarte die gezeichnete Miniatur der ersten
 * Bahn des Kurses — und kennt dieser Stand auch die nicht, das Banner des
 * Spiels wie bei jeder Spielart ohne Bild. Nie ein `<img>` auf eine Datei,
 * die es nicht gibt (CLAUDE.md).
 *
 * **Keine Wahl klassisch/Fun.** Die neuen Kurse stehen im Modul fest auf
 * dem Fun-Modus: Die Kisten mit den Fähigkeiten gibt es nur dort
 * (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 6). Der Regelsatz eines Tisches ist
 * deshalb genau der der Spielart — der Bildschirm stellt nichts daran um.
 */

import { useState } from 'react';

import type { Spielart } from '../../../api';
import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { BotLevel } from '../../../protocol';
import { SpielAbschnitt, SpielRahmen, SpielWahl } from '../../../screens/SpielEinstieg';
import { SpielartKarten, quickplayUnter, spielartName } from '../../../spielarten/SpielartKarten';
import { Bahnminiatur } from '../Bahnauswahl';
import type { Karte } from '../karte';
import { GemaltesBild, TITELBILD, kursbild, useBilderDa } from './bilder';
import stil from './neu.module.css';
import { Regelblatt } from './Regelblatt';

/** Farbe von Golf im Hub: das Grün der Bahn im Banner (wie im alten Bildschirm). */
export const AKZENT = '#6fd65a';

export const BOT_STUFEN: readonly BotLevel[] = ['anfaenger', 'standard', 'experte', 'genie'];
/** So viele Bots höchstens — acht Bälle am Tisch, einer davon man selbst. */
export const BOTS_MAX = 7;

/** Der runde Knopf oben rechts, der das Regelblatt öffnet. */
function Regelknopf({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button type="button" className="hb-rund" data-golf-regelknopf="" onClick={onClick} aria-label={t('golf.neu.regeln.titel')}>
      <span className={stil.fragezeichen} aria-hidden="true">
        ?
      </span>
    </button>
  );
}

export function EinstiegSeite({
  spielarten,
  gewaehlt,
  onWahl,
  kursKarte,
  gesperrt,
  startet,
  fehler,
  onBack,
  onQuickplay,
  onBots,
  onFreunde,
}: {
  /** Die neuen Kurse als Spielarten; `null`, solange die Antwort aussteht. */
  spielarten: readonly Spielart[] | null;
  gewaehlt: Spielart | null;
  onWahl: (id: string) => void;
  /** Die erste Bahn eines Kurses für die Miniatur, falls dieser Stand sie kennt. */
  kursKarte: (kurs: string) => Karte | null;
  /** Der Grund, warum ein Kurs nicht wählbar ist (Paket fehlt), sonst `null`. */
  gesperrt: (kurs: string) => string | null;
  /** Ein Knopf ist gedrückt, die Antwort steht noch aus. */
  startet: boolean;
  fehler: string | null;
  onBack: () => void;
  onQuickplay: () => void;
  onBots: () => void;
  onFreunde: () => void;
}): React.JSX.Element {
  const [regelnOffen, setRegelnOffen] = useState(false);
  /* Vorab gefragt, welche Kursbilder da sind: So zeigt eine Karte ohne Bild
     und ohne Miniatur das Banner, statt leer zu bleiben. */
  const bilder = useBilderDa((spielarten ?? []).map((art) => kursbild(art.id)));
  const sperre = gewaehlt ? gesperrt(gewaehlt.id) : null;
  const ohneKurs = spielarten !== null && spielarten.length === 0;
  const zu = startet || spielarten === null || gewaehlt === null || sperre !== null;
  const unterQuick = quickplayUnter('golf', gewaehlt);

  return (
    <SpielRahmen
      gameId="golf"
      titel={t('game.golf')}
      unter={t('golf.neu.einstieg.unter')}
      akzent={AKZENT}
      onBack={onBack}
      uebersicht="golf"
      rechts={<Regelknopf onClick={() => setRegelnOffen(true)} />}
      fuss={
        <>
          <button
            className="hb-kn is-gold is-haupt is-breit spe-kn-unter"
            type="button"
            data-einstieg="quickplay"
            onClick={onQuickplay}
            disabled={zu}
          >
            {t('einstieg.quickplay')}
            {unterQuick && <small>{unterQuick}</small>}
          </button>
          <div className="hb-knopfreihe">
            <button className="hb-kn is-blau" type="button" data-einstieg="bots" onClick={onBots} disabled={zu}>
              {t('einstieg.bots')}
            </button>
            <button className="hb-kn is-blau" type="button" data-einstieg="freunde" onClick={onFreunde} disabled={zu}>
              {t('einstieg.freunde')}
            </button>
          </div>
        </>
      }
    >
      <GemaltesBild pfad={TITELBILD} klasse={stil.titelbild} />
      <p className="spe-text">{t('golf.neu.einstieg.text')}</p>
      {fehler && (
        <p className="hb-fehler" role="alert">
          {fehler}
        </p>
      )}
      {ohneKurs && (
        <p className="hb-fehler" data-golf-keine-kurse="">
          {t('golf.neu.einstieg.keineKurse')}
        </p>
      )}
      {spielarten !== null && spielarten.length > 0 && (
        <SpielAbschnitt titel={t('golf.neu.einstieg.kurse')}>
          <SpielartKarten
            gameId="golf"
            spielarten={spielarten}
            gewaehlt={gewaehlt?.id ?? null}
            onWahl={onWahl}
            vorschau={(art) => {
              if (bilder.has(kursbild(art.id))) {
                return <img className={stil.kursbild} src={kursbild(art.id)} alt="" draggable={false} data-golf-kursbild={art.id} />;
              }
              const karte = kursKarte(art.id);
              // Weder Bild noch Miniatur: `null` lässt die Karte das Banner zeigen.
              return karte ? <Bahnminiatur karte={karte} /> : null;
            }}
            hinweis={(art) => (art.runden !== undefined ? tn('golf.anzahl.loecher', art.runden, { n: art.runden }) : null)}
            gesperrt={(art) => gesperrt(art.id)}
          />
        </SpielAbschnitt>
      )}
      {regelnOffen && <Regelblatt onSchliessen={() => setRegelnOffen(false)} />}
    </SpielRahmen>
  );
}

export function BotsSeite({
  kurs,
  loecher,
  bots,
  onBots,
  stufe,
  onStufe,
  startet,
  fehler,
  onLos,
  onZurueck,
}: {
  /** Kennung des gewählten Kurses — sein Name kommt aus dem Wörterbuch. */
  kurs: string;
  /** Bahnzahl des Kurses, falls die Spielart sie nennt. */
  loecher: number | null;
  bots: number;
  onBots: (n: number) => void;
  stufe: BotLevel;
  onStufe: (stufe: BotLevel) => void;
  startet: boolean;
  fehler: string | null;
  onLos: () => void;
  onZurueck: () => void;
}): React.JSX.Element {
  const kursName = spielartName('golf', kurs);
  const teile = [kursName, tn('golf.anzahl.bots', bots, { n: bots })];
  if (loecher !== null) teile.push(tn('golf.anzahl.loecher', loecher, { n: loecher }));
  return (
    <SpielRahmen
      gameId="golf"
      titel={t('golf.menue.gegenBots')}
      unter={teile.join(' · ')}
      akzent={AKZENT}
      onBack={onZurueck}
      zurueckText={t('golf.menue.zurueck')}
      fuss={
        <button className="hb-kn is-gold is-haupt is-breit" type="button" data-golf-los="" onClick={onLos} disabled={startet}>
          {t('golf.menue.los')}
        </button>
      }
    >
      {fehler && (
        <p className="hb-fehler" role="alert">
          {fehler}
        </p>
      )}
      <SpielAbschnitt titel={t('golf.menue.bots')}>
        <SpielWahl
          name={t('golf.menue.bots')}
          werte={Array.from({ length: BOTS_MAX }, (_, i) => ({ wert: i + 1, text: String(i + 1) }))}
          wert={bots}
          onWahl={onBots}
        />
      </SpielAbschnitt>
      <SpielAbschnitt titel={t('golf.menue.spielstaerke')}>
        <SpielWahl
          name={t('golf.menue.spielstaerkeBots')}
          werte={BOT_STUFEN.map((s) => ({ wert: s, text: t(`golf.stufe.${s}`) }))}
          wert={stufe}
          onWahl={onStufe}
        />
      </SpielAbschnitt>
      <p className={stil.einstiegKlein}>{tf('golf.neu.bots.kurs', { kurs: kursName })}</p>
    </SpielRahmen>
  );
}

/**
 * Der Einstieg von „Golf neu": der gemeinsame Spieleinstieg (SpielRahmen,
 * Spielart-Karten, Quick-Play, Gegen Bots, Mit Freunden) mit dem
 * Golf-Titelbild oben und den drei neuen Kursen als Karten
 * (docs/GOLF-NEU-PLAN.md, Abschnitt 6) — und die Seite „Gegen Bots".
 *
 * Nur das Aussehen. Zustände und Aufrufe kommen fertig aus dem Bildschirm
 * (screens/GolfNeu.tsx); was ein Knopf tut, steht dort.
 *
 * **Bilder, die es noch nicht gibt.** Titelbild und Kursbilder sind bestellt
 * (Paket E), aber noch nicht da. Gezeigt werden sie erst, wenn sie geladen
 * haben (bilder.tsx). Bis dahin steht auf einer Kurskarte die gezeichnete
 * Miniatur der ersten Bahn des Kurses — und kennt dieser Stand auch die
 * nicht, das Banner des Spiels wie bei jeder Spielart ohne Bild.
 *
 * **Klassisch oder Fun** gilt für die Tische, die man selbst aufmacht (Bots,
 * Freunde). Quick-Play sucht im Topf des Kurses, und dort gilt der Regelsatz
 * der Spielart, wie das Modul ihn ausschreibt — ein mitgeschickter Modus
 * hieße, dass der erste Suchende für alle entscheidet.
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
import type { Golfmodus } from '../modifikator';
import { GemaltesBild, TITELBILD, kursbild, useBildDa, useBilderDa } from './bilder';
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

/**
 * Das Bild einer Kurskarte: gemalt, wenn es die Datei gibt; sonst die
 * Miniatur der ersten Bahn. `null` (weder noch) lässt die Karte auf das
 * Banner des Spiels zurückfallen.
 */
function Kursvorschau({ kurs, karte }: { kurs: string; karte: Karte | null }): React.JSX.Element | null {
  const pfad = kursbild(kurs);
  const da = useBildDa(pfad);
  if (da) return <img className={stil.kursbild} src={pfad} alt="" draggable={false} data-golf-kursbild={kurs} />;
  return karte ? <Bahnminiatur karte={karte} /> : null;
}

export function EinstiegSeite({
  spielarten,
  gewaehlt,
  onWahl,
  kursKarte,
  gesperrt,
  modus,
  onModus,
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
  modus: Golfmodus;
  onModus: (modus: Golfmodus) => void;
  /** Ein Knopf ist gedrückt, die Antwort steht noch aus. */
  startet: boolean;
  fehler: string | null;
  onBack: () => void;
  onQuickplay: () => void;
  onBots: () => void;
  onFreunde: () => void;
}): React.JSX.Element {
  const [regelnOffen, setRegelnOffen] = useState(false);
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
              const karte = kursKarte(art.id);
              // Weder Bild noch Miniatur: `null` lässt die Karte das Banner zeigen.
              if (!bilder.has(kursbild(art.id)) && karte === null) return null;
              return <Kursvorschau kurs={art.id} karte={karte} />;
            }}
            hinweis={(art) => (art.runden !== undefined ? tn('golf.anzahl.loecher', art.runden, { n: art.runden }) : null)}
            gesperrt={(art) => gesperrt(art.id)}
          />
        </SpielAbschnitt>
      )}
      <SpielAbschnitt titel={t('golf.fun.modus')}>
        <ModusWahl modus={modus} onModus={onModus} />
        <p className={stil.einstiegKlein}>{t('golf.neu.einstieg.modusHinweis')}</p>
      </SpielAbschnitt>
      {regelnOffen && <Regelblatt onSchliessen={() => setRegelnOffen(false)} />}
    </SpielRahmen>
  );
}

/** Klassisch oder Fun — zwei Wahlknöpfe im Stil des Einstiegs. */
export function ModusWahl({
  modus,
  onModus,
}: {
  modus: Golfmodus;
  onModus: (modus: Golfmodus) => void;
}): React.JSX.Element {
  return (
    <SpielWahl<Golfmodus>
      name={t('golf.fun.modus')}
      werte={[
        { wert: 'klassisch', text: t('golf.fun.klassisch'), unter: t('golf.neu.modus.klassischUnter') },
        { wert: 'fun', text: t('golf.fun.fun'), unter: t('golf.neu.modus.funUnter') },
      ]}
      wert={modus}
      onWahl={onModus}
    />
  );
}

export function BotsSeite({
  kurs,
  loecher,
  bots,
  onBots,
  stufe,
  onStufe,
  modus,
  onModus,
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
  modus: Golfmodus;
  onModus: (modus: Golfmodus) => void;
  startet: boolean;
  fehler: string | null;
  onLos: () => void;
  onZurueck: () => void;
}): React.JSX.Element {
  const kursName = spielartName('golf', kurs);
  const unter =
    loecher === null
      ? `${kursName} · ${tn('golf.anzahl.bots', bots, { n: bots })}`
      : `${kursName} · ${tn('golf.anzahl.bots', bots, { n: bots })} · ${tn('golf.anzahl.loecher', loecher, { n: loecher })}`;
  return (
    <SpielRahmen
      gameId="golf"
      titel={t('golf.menue.gegenBots')}
      unter={unter}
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
      <SpielAbschnitt titel={t('golf.fun.modus')}>
        <ModusWahl modus={modus} onModus={onModus} />
      </SpielAbschnitt>
      <p className={stil.einstiegKlein}>{tf('golf.neu.bots.kurs', { kurs: kursName })}</p>
    </SpielRahmen>
  );
}

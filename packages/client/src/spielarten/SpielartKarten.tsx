import type { Spielart, Suchstand } from '../api';
import { AuswahlRaster } from '../hub';
import { hatText, t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { SpielRahmen } from '../screens/SpielEinstieg';
import { bannerFuer } from '../screens/StartNeu';
import { spielartBild } from './bilder';

import './spielarten.css';

/*
 * Name und Satz einer Spielart. Funktionen und keine Tabelle: Eine Tabelle
 * waere beim Laden der Datei in der Sprache von damals ausgefuellt.
 */
export function spielartName(gameId: string, id: string): string {
  return t(`spielart.${gameId}.${id}.name`);
}
export function spielartText(gameId: string, id: string): string {
  return t(`spielart.${gameId}.${id}.text`);
}

/**
 * Nur die Spielarten, die dieser Client beschriften kann. Die Liste kommt vom
 * Server, Namen und Bilder stecken im Client — und die App bündelt einen
 * älteren Client, als der Server ausliefert. Am 07.12.2026 kamen Piratenbucht
 * und Bergwerk so als roher Schlüssel mit Würfel statt Bild an. Eine neue
 * Spielart zeigt sich deshalb erst, wenn auch der Client sie kennt. Kennt er
 * gar keine (Wörterbuch kaputt), bleibt die Liste, wie sie ist: lieber
 * Schlüssel als ein Spiel ohne Wahl.
 */
export function bekannteSpielarten<T extends { readonly id: string }>(gameId: string, liste: readonly T[]): readonly T[] {
  const bekannt = liste.filter((a) => hatText(`spielart.${gameId}.${a.id}.name`));
  return bekannt.length ? bekannt : liste;
}

/**
 * Die Spielarten eines Spiels als Karten mit Bild (Robin, 28.11.2026: „wie bei
 * Farbduell"). Antippen WAEHLT aus — los geht es erst mit dem goldenen
 * Quick-Play-Knopf darunter. Das Raster ist `AuswahlRaster` aus hub.tsx, also
 * dieselbe Bedienung wie die Spielart bei Farbduell und die Bahn bei Golf.
 *
 * Das Bild kommt aus der Liste in `bilder.ts`; fehlt es, steht das Banner des
 * Spiels da — nie ein `<img>` auf eine Datei, die es noch nicht gibt.
 * `vorschau` ersetzt beides fuer Spiele, deren Karte das Spielfeld selbst
 * zeichnet (Golf: Bahnminiatur).
 */
export function SpielartKarten({
  gameId,
  spielarten,
  gewaehlt,
  onWahl,
  vorschau,
  hinweis,
  gesperrt,
  reihe = false,
}: {
  gameId: string;
  spielarten: readonly Spielart[];
  gewaehlt: string | null;
  onWahl: (id: string) => void;
  /** Gezeichnete Miniatur statt Bild — null heisst: Bild bzw. Banner. */
  vorschau?: (art: Spielart) => React.ReactNode | null;
  /** Ein Zusatz hinter dem Satz, z. B. was die Spielart kostet. */
  hinweis?: (art: Spielart) => string | null;
  /** Der GRUND, warum die Karte nicht waehlbar ist (gekauftes Paket fehlt). */
  gesperrt?: (art: Spielart) => string | null;
  /**
   * Auch auf grossen Handys eine Reihe mit fester Bildhoehe, die nicht in die
   * freie Hoehe waechst — fuer Einstiege, unter deren Karten noch mehr steht
   * (Poker: Name und Spielerzahl). Untereinander gestellt rollte dort die Seite.
   */
  reihe?: boolean;
}): React.JSX.Element {
  /*
   * Mit der Bildschirmhoehe (Robin, 28.11.2026 abends, nach den Bildern):
   *
   * - Kleine Handys (unter 780 px Hoehe, z. B. 375 x 667): bis vier
   *   Spielarten in EINER Reihe mit kleinem Bild und nur dem Namen; der Satz
   *   steht einmal darunter, fuer die gewaehlte Karte. Vier Saetze in vier
   *   80 px schmalen Karten waeren kaum zu lesen und rollten.
   * - Grosse Handys: Die Karten fuellen die freie Hoehe bis zu den Knoepfen
   *   (vier als 2 x 2, zwei oder drei in einer Reihe), mit grossem Bild und
   *   dem Satz auf jeder Karte — sonst bliebe dort ein grosses Loch.
   *
   * Beides entscheidet allein das CSS (spielarten.css, `min-height`-Abfrage):
   * Der Satz steht deshalb IMMER an der Karte (dort auch fuers Vorlesen, als
   * Beschreibung) und zusaetzlich als Zeile darunter, die nur das kleine
   * Format zeigt. Die Zeile ist fuer Vorleser stumm — sie wiederholt nur.
   *
   * Mehr als vier (Golf, sieben Kurse) bleiben eine waagerecht wischbare
   * Reihe; auf grossen Handys mit groesseren Karten. Der Sperrgrund ersetzt
   * an einer gesperrten Karte den Satz: Er ist die Nachricht dieser Karte.
   */
  const wisch = spielarten.length > 4;
  const satz = (art: Spielart): string => {
    const zusatz = hinweis?.(art) ?? null;
    const text = spielartText(gameId, art.id);
    return zusatz ? `${text} ${zusatz}` : text;
  };
  const gewaehlteArt = spielarten.find((a) => a.id === gewaehlt) ?? null;
  return (
    <div className="spa-feld">
      <AuswahlRaster
        label={t('einstieg.spielart')}
        className={`spa-karten spa-n${Math.min(spielarten.length, 4)}${wisch ? ' is-wisch' : reihe ? ' is-reihe' : ''}`}
        spalten={wisch ? undefined : Math.max(spielarten.length, 1)}
        gewaehlt={gewaehlt}
        onWahl={(id) => onWahl(id)}
        eintraege={spielarten.map((art) => ({
          kennung: art.id,
          titel: spielartName(gameId, art.id),
          untertitel: satz(art),
          vorschau: <SpielartBild gameId={gameId} art={art} vorschau={vorschau?.(art) ?? null} />,
          deaktiviert: gesperrt?.(art) ?? undefined,
        }))}
      />
      {gewaehlteArt && (
        <p className="spa-beschreibung" aria-hidden="true">
          {satz(gewaehlteArt)}
        </p>
      )}
    </div>
  );
}

function SpielartBild({
  gameId,
  art,
  vorschau,
}: {
  gameId: string;
  art: Spielart;
  vorschau: React.ReactNode | null;
}): React.JSX.Element {
  if (vorschau !== null) return <span className="spa-art is-gezeichnet">{vorschau}</span>;
  const bild = spielartBild(gameId, art.id);
  return (
    <span className={`spa-art${bild ? '' : ' is-banner'}`} data-bild={bild ? 'spielart' : 'banner'}>
      <img src={bild ?? bannerFuer(gameId)} alt="" draggable={false} />
    </span>
  );
}

/**
 * Die eine grosse Karte fuer Spiele ohne Spielarten (Tafelrunde, DreckBro …):
 * Banner und ein Satz, darunter dieselben drei Knoepfe wie ueberall.
 */
export function EinzelKarte({ gameId, text }: { gameId: string; text?: string }): React.JSX.Element {
  return (
    <div className="spa-einzel">
      <span className="spa-art is-banner">
        <img src={bannerFuer(gameId)} alt="" draggable={false} />
      </span>
      <p className="spe-text">{text ?? t('einstieg.text.ohneSpielart')}</p>
    </div>
  );
}

/**
 * Der Bildschirm waehrend der Suche: Countdown, wie viele gefunden sind,
 * Abbrechen. Dasselbe Bild wie bei Farbduell, nur mit den Texten des
 * Einstiegs.
 */
export function SuchWarten({
  gameId,
  stand,
  unter,
  akzent,
  onAbbrechen,
}: {
  gameId: string;
  stand: Suchstand;
  unter?: string;
  akzent?: string;
  onAbbrechen: () => void;
}): React.JSX.Element {
  return (
    <SpielRahmen
      gameId={gameId}
      titel={t('einstieg.suche.titel')}
      unter={unter}
      akzent={akzent}
      onBack={onAbbrechen}
      zurueckText={t('einstieg.suche.abbrechen')}
      fuss={
        <button type="button" className="hb-kn is-blau is-breit" onClick={onAbbrechen}>
          {t('einstieg.suche.abbrechen')}
        </button>
      }
    >
      <div className="spe-warten" data-suche={gameId}>
        {/* Geschätzt statt heruntergezählt (Robin, 06.12.2026): Die Suche endet nach 10–20 s, gezeigt werden „~30 s“ — eine Schätzung, kein Wecker. */}
        <p className="spe-countdown" aria-label={t('einstieg.suche.schaetzungLang')}>
          {t('einstieg.suche.schaetzung')}
        </p>
        {/* Keine Zahl und kein Wort über Bots (Robin, 06.12.2026): Die Auffüller tragen Namen und sollen wie Mitspieler wirken — wer „allein, gleich Bots“ las, ist gegangen. */}
        <p className="spe-text">{t('einstieg.suche.laeuft')}</p>
        <div className="spe-lauf" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </SpielRahmen>
  );
}

/** Die Zeile unter dem Quick-Play-Knopf: in welcher Spielart gesucht wird. */
export function quickplayUnter(gameId: string, art: Spielart | null): string | null {
  return art ? tf('einstieg.quickplay.unter', { spielart: spielartName(gameId, art.id) }) : null;
}

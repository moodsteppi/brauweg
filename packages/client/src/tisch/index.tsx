/**
 * Gemeinsame Bausteine des Spieltisches.
 *
 * Was hier steht, gilt fuer JEDES Kartenspiel der Plattform: Sitzplaetze am
 * Bildschirm, Avatar mit Zug-Ring, Handkarte mit Legeanimation, Stichstapel,
 * Zugtimer, letzter Stich, Regelblatt und Partie-Ende.
 *
 * Was hier NICHT steht, ist alles Spielspezifische - Vorbehalte, Ansagen und
 * Armut gehoeren zum Doppelkopf, Gebote und Trumpfwahl zum Zauberer. Diese
 * Trennung ist der Grund, warum ein zweites Spiel keinen dritten Tisch braucht.
 *
 * Die Klassennamen bleiben bewusst `doko-*`: Sie stehen so in `styles.css` und
 * beschreiben laengst den Spieltisch allgemein, nicht das Spiel. Sie
 * umzubenennen hiesse, jede Regel der Datei anzufassen, ohne dass sich etwas
 * aendert - und genau dabei gehen Regeln verloren, die spaeter ueberschrieben
 * werden.
 */

import { memo, useEffect, useState } from 'react';
import { STUFEN_SPIELE, stufenTextSchluessel } from '../bot-stufen';
import { Ladekreis } from '../Ladekreis';
import { GastHinweis } from './GastHinweis';
import { AnfragenLeiste } from './Anfragen';
import { EinladenBlatt } from './EinladenBlatt';
import { Einladung } from '../minispiele/partykiste/Einladung';

import { api } from '../api';
import { CardBack, CardFront } from '../CardFace';
import type { Deck } from '../decks';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type {
  BaseGameView,
  BotLevel,
  Card,
  PartyMessage,
  TableMessage,
  ViewMessage,
} from '../protocol';
import { regelBild } from '../regelbilder';
import { regelSchalter } from '../regelschalter';
import { useCountdown } from '../useTable';
import { serverAdresse } from '../laufzeit';
import { KtRaum, KtTreppchen, type KtSpiel } from '../kartentisch/Kartentisch';
import type { Figur } from '../startseite/lobby';

export const TURN_SECONDS = 60;

// ---------------------------------------------------------------------------
// Sitzplaetze
// ---------------------------------------------------------------------------

export type Slot =
  | 'bottom'
  | 'left'
  | 'top'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'left-high'
  | 'right-high'
  | `reihe-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;

/**
 * Wo die Mitspieler sitzen, je nach Tischgroesse. Der eigene Sitz ist immer
 * unten; die anderen laufen im Uhrzeigersinn darum herum.
 *
 * Sechs Sitze gibt es seit Zauberer. Auf einem Hochkant-Handy passen dort
 * keine drei Plaetze mehr nebeneinander an den oberen Rand, deshalb sitzen
 * links und rechts je zwei uebereinander.
 *
 * Ab sieben Sitzen (nur Schwimmen, bis neun) sitzen alle in einer Reihe; wo
 * genau, steht in `minispiele/schwimmen/schwimmen-tisch.css`.
 */
export const LAYOUTS: Record<number, Slot[]> = {
  3: ['bottom', 'left', 'right'],
  4: ['bottom', 'left', 'top', 'right'],
  5: ['bottom', 'left', 'top-left', 'top-right', 'right'],
  6: ['bottom', 'left', 'left-high', 'top', 'right-high', 'right'],
  7: ['bottom', 'reihe-1', 'reihe-2', 'reihe-3', 'reihe-4', 'reihe-5', 'reihe-6'],
  8: ['bottom', 'reihe-1', 'reihe-2', 'reihe-3', 'reihe-4', 'reihe-5', 'reihe-6', 'reihe-7'],
  9: ['bottom', 'reihe-1', 'reihe-2', 'reihe-3', 'reihe-4', 'reihe-5', 'reihe-6', 'reihe-7', 'reihe-8'],
};

/** Absoluter Sitz -> Platz am Bildschirm, relativ zum eigenen Sitz. */
export function slotFor(seat: number, base: number, seatCount: number): Slot {
  const rel = (seat - base + seatCount) % seatCount;
  return LAYOUTS[seatCount]?.[rel] ?? 'top';
}

/** Liegen die verdeckten Karten an diesem Platz quer? */
export function istSeitlich(slot: Slot): boolean {
  return slot === 'left' || slot === 'right' || slot === 'left-high' || slot === 'right-high';
}

// ---------------------------------------------------------------------------
// Avatar und Uhr
// ---------------------------------------------------------------------------

/**
 * Der Countdown tickt bewusst HIER und nicht am Tisch: Ein Timer an der
 * Wurzel rendert fuenfmal pro Sekunde den kompletten Tisch neu - genau das
 * machte jede Animation ruckelig. So tickt nur der eine aktive Avatar.
 */
export function Avatar({
  name,
  seatIndex,
  active,
  deadline,
  isBot,
  you,
  avatarUrl,
}: {
  name: string;
  seatIndex: number;
  active: boolean;
  deadline: number | null;
  isBot?: boolean;
  you?: boolean;
  avatarUrl?: string | null;
}): React.JSX.Element {
  const secondsLeft = useCountdown(active ? deadline : null);
  const ring =
    active && secondsLeft !== null
      ? `conic-gradient(var(--accent) ${(secondsLeft / TURN_SECONDS) * 360}deg, rgba(255,255,255,0.08) 0)`
      : undefined;
  return (
    <div
      className={`doko-avatar${active ? ' is-active' : ''}${you ? ' is-you' : ''}`}
      style={ring ? { background: ring } : undefined}
    >
      {avatarUrl ? (
        <img className="doko-avatar-img" src={serverAdresse(avatarUrl)} alt={name} draggable={false} />
      ) : (
        /* Ohne eigenes Bild sitzt der Pinguin am Tisch - er ist unser
           Maskottchen, und Buchstabenkreise wirken wie ein Formular. Je Sitz
           ein anderer Schal, damit sich mehrere Pinguine auseinanderhalten
           lassen. Bots bekommen denselben Pinguin, nur blasser. */
        <img
          className={`doko-avatar-img${isBot ? ' is-bot' : ''}`}
          src={`/hub/pinguin-${(seatIndex % 4) + 1}.png`}
          alt={name}
          draggable={false}
        />
      )}
    </div>
  );
}

/**
 * Restzeit-Anzeige. Tickt fuer sich allein, nicht der ganze Tisch mit.
 *
 * `knappAb` (Sekunden) setzt in den letzten Sekunden `data-knapp`, damit ein
 * Tisch die Anzeige dann auffaellig machen kann. Ohne die Angabe bleibt alles
 * wie bisher — die Kartentische nutzen sie (noch) nicht. Filler war der erste
 * Tisch, der es brauchte, und eine eigene Uhr waere dort die zweite
 * Fassung derselben Rechnung gewesen.
 */
export function TurnClock({
  deadline,
  knappAb,
}: {
  deadline: number | null;
  knappAb?: number;
}): React.JSX.Element | null {
  const secondsLeft = useCountdown(deadline);
  if (secondsLeft === null) return null;
  const knapp = knappAb !== undefined && secondsLeft <= knappAb;
  return (
    <span className="doko-turnclock" data-knapp={knapp ? '' : undefined}>
      {secondsLeft}s
    </span>
  );
}

/**
 * Der gewonnene Stichstapel neben dem Spieler: ein kleines Haeufchen
 * verdeckter Karten, wie am echten Tisch, mit der Anzahl daran.
 */
export function StichStapel({ count }: { count: number }): React.JSX.Element | null {
  if (count <= 0) return null;
  const shown = Math.min(count, 3);
  return (
    <span className="doko-stiche" aria-label={tf('tisch.stichzahl', { anzahl: count })}>
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} />
      ))}
      <b>{count}</b>
    </span>
  );
}

/** Verdeckte Karten eines Mitspielers, so viele wie er haelt. */
export function Ruecken({
  count,
  vertical,
  deck,
}: {
  count: number;
  vertical: boolean;
  deck: Deck;
}): React.JSX.Element {
  return (
    <div className={`doko-backs${vertical ? ' is-vertical' : ''}`}>
      {Array.from({ length: count }, (_, i) => (
        <div className={`pc pc--back${vertical ? ' side' : ''}`} key={i}>
          <CardBack deck={deck} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hand
// ---------------------------------------------------------------------------

export const HandCard = memo(function HandCard({
  card,
  deck,
  index,
  total,
  playable,
  trump,
  onPlay,
  legt,
  locked = false,
  markable = false,
  marked = false,
  onMark,
}: {
  card: Card;
  deck: Deck;
  index: number;
  total: number;
  playable: boolean;
  /** Karte, die sticht. Bekommt den schmalen gruenen Balken. */
  trump: boolean;
  onPlay: (cardId: number) => void;
  /**
   * Gesteuerter Flug: Der Tisch sagt, ob die Karte gerade fliegt, und
   * bekommt onPlay sofort beim Tipp - er taktet Animation und Meldung
   * selbst (Doppelkopf). Ohne dieses Feld fliegt die Karte selbstverwaltet
   * und onPlay kommt nach 170 ms (Zauberer).
   */
  legt?: boolean;
  /** Ein eigener Zug ist schon unterwegs: Tipps schuetteln nur. */
  locked?: boolean;
  /** Nicht am Zug: Der Tipp merkt die Karte vor, statt zu schuetteln. */
  markable?: boolean;
  marked?: boolean;
  onMark?: (cardId: number) => void;
}): React.JSX.Element {
  /**
   * Kein Faecher, keine Hervorhebung.
   *
   * Die Karten liegen gerade nebeneinander und fuellen am Anfang die volle
   * Breite; mit jeder gespielten Karte rueckt die Reihe zusammen, bis die
   * letzte in der Mitte liegt.
   *
   * Spielbare und gesperrte Karten sehen gleich aus. Wer eine spielt, sieht
   * sie fliegen; wer eine gesperrte antippt, sieht sie den Kopf schuetteln -
   * ausser er darf sie vormerken.
   */
  const [shaking, setShaking] = useState(false);
  const [eigenerFlug, setEigenerFlug] = useState(false);
  const controlled = legt !== undefined;
  const fliegt = controlled ? legt : eigenerFlug;

  const mid = (total - 1) / 2;
  const off = index - mid;

  const vars = {
    '--off': off,
    // Fliegende Karte ueber allem, vorgemerkte ueber ihren Nachbarinnen.
    zIndex: fliegt ? 400 : marked ? 300 : index,
  } as React.CSSProperties;

  return (
    <button
      className={`doko-handcard${trump ? ' is-trump' : ''}${shaking ? ' is-shake' : ''}${
        fliegt ? ' is-legt' : ''
      }${marked ? ' is-vorgemerkt' : ''}`}
      style={vars}
      // Nicht disabled: Der Tipp auf eine unspielbare Karte soll ankommen und
      // das Schuetteln ausloesen, statt lautlos zu versanden.
      aria-disabled={!playable}
      aria-pressed={markable || marked ? marked : undefined}
      onClick={() => {
        if (locked) {
          setShaking(true);
          return;
        }
        if (playable) {
          if (controlled) {
            onPlay(card.id);
            return;
          }
          // Erst fliegen lassen, dann melden. Die 170 ms sind kuerzer als
          // jede Reaktionszeit und sorgen dafuer, dass man die Karte fallen
          // sieht.
          setEigenerFlug(true);
          window.setTimeout(() => onPlay(card.id), 170);
          return;
        }
        if (markable && onMark) {
          onMark(card.id);
          return;
        }
        setShaking(true);
      }}
      onAnimationEnd={() => setShaking(false)}
      aria-label={marked ? t('tisch.vorgemerkt') : trump ? t('tisch.sticht') : undefined}
    >
      <div className="pc pc--hand">
        <CardFront card={card} deck={deck} />
        {trump && <span className="doko-trump-bar" aria-hidden="true" />}
      </div>
    </button>
  );
});

// ---------------------------------------------------------------------------
// Blaetter
// ---------------------------------------------------------------------------

/** Der letzte Stich zum Nachschauen - fuer alle am Tisch, auch Zuschauer. */
export function LetzterStich({
  played,
  winnerSeat,
  nameOf,
  deck,
  onClose,
}: {
  played: { seat: number; card: Card }[];
  winnerSeat: number;
  nameOf: (seat: number) => string;
  deck: Deck;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card" onClick={(e) => e.stopPropagation()}>
        <h2>{t('tisch.letzterStich')}</h2>
        <p className="muted">{tf('tisch.letzterStich.an', { name: nameOf(winnerSeat) })}</p>
        <div className="doko-lasttrick">
          {played.map((p) => (
            <figure key={p.card.id} className={p.seat === winnerSeat ? 'is-winner' : undefined}>
              <div className="pc pc--trick">
                <CardFront card={p.card} deck={deck} />
              </div>
              <figcaption>{nameOf(p.seat)}</figcaption>
            </figure>
          ))}
        </div>
        <button className="primary" onClick={onClose}>
          {t('tisch.schliessen')}
        </button>
      </div>
    </div>
  );
}

/**
 * Die Regeln des Tisches zum Nachlesen, im selben Kachelbild wie beim
 * Erstellen - nur ohne Schalter. Der Regelsatz ist auf die Version beim
 * Tischbau festgeschrieben, gezeigt wird also genau das, was gilt.
 *
 * Das Blatt kennt kein einzelnes Spiel: Es zeigt, was der Regelsatz an
 * booleschen Feldern hergibt. Ein neues Spiel braucht deshalb nur
 * `regel.*`-Eintraege im Woerterbuch.
 */
export function RegelBlatt({
  tableId,
  onClose,
}: {
  tableId: string;
  onClose: () => void;
}): React.JSX.Element {
  const [config, setConfig] = useState<Record<string, unknown> | null>(null);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    api
      .tableRules(tableId)
      .then((antwort) => setConfig(antwort.config))
      .catch(() => setFehler(true));
  }, [tableId]);

  const flags = regelSchalter(config ?? {});
  // Die Blattwahl (Scharfer Doppelkopf = ohne Neunen) ist keine Ja/Nein-Regel,
  // gehoert aber sichtbar dazu - wie in der Tischerstellung.
  const hatBlattwahl = typeof config?.deck === 'string';
  const scharf = config?.deck === 'without9';
  const an = flags.filter(([, value]) => value).length + (scharf ? 1 : 0);
  const gesamt = flags.length + (hatBlattwahl ? 1 : 0);

  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card" onClick={(event) => event.stopPropagation()}>
        <h2>{t('tisch.regeln.titel')}</h2>
        {fehler && <p className="error">{t('tisch.regeln.fehler')}</p>}
        {!config && !fehler && <Ladekreis />}
        {config && (
          <>
            <p className="muted">
              {an === 0
                ? t('tisch.regeln.keine')
                : tf('tisch.regeln.an', { an, gesamt })}
            </p>
            <div className="regeln">
              {hatBlattwahl && (
                <span className={`regel${scharf ? ' is-on' : ''}`}>
                  <span className="regel-bild" aria-hidden="true">
                    {regelBild('scharf')}
                  </span>
                  {t('regel.scharf')}
                  <span className="regel-check" aria-hidden="true">
                    ✓
                  </span>
                </span>
              )}
              {flags.map(([key, value]) => (
                <span key={key} className={`regel${value ? ' is-on' : ''}`}>
                  <span className="regel-bild" aria-hidden="true">
                    {regelBild(key)}
                  </span>
                  {t(`regel.${key}`)}
                  <span className="regel-check" aria-hidden="true">
                    ✓
                  </span>
                </span>
              ))}
            </div>
          </>
        )}
        <button className="primary" onClick={onClose}>
          {t('tisch.schliessen')}
        </button>
      </div>
    </div>
  );
}

/** Kurzname je Bot-Stufe, fuer den Knopf im Wartebereich. */
function stufenName(level: BotLevel): string {
  return t(`tisch.botStufe.${level}`);
}

/**
 * Die drei Bot-Stufen mit je einem Satz, was sie ausmacht. Der Text steht hier
 * und nicht im Bot: Der Spieler waehlt nach dieser Beschreibung, der Bot spielt
 * danach — beide muessen zusammenpassen, aber nur einer davon ist Text.
 */
const STUFEN: readonly BotLevel[] = ['standard', 'experte', 'genie'];

/**
 * Zwischenschirm zur Wahl der Bot-Spielstärke — nach der doko-sheet-Vorlage
 * wie Einstellungen und Regelblatt. Eine Stufe gilt für alle Bots des Tisches.
 */
function BotStufenBlatt({
  spiel,
  aktuell,
  onWahl,
  onClose,
}: {
  spiel: string;
  aktuell: BotLevel;
  onWahl: (level: BotLevel) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <div className="doko-sheet" onClick={onClose}>
      <div
        className="doko-sheet-card doko-botstufe"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{t('tisch.botStaerke')}</h2>
        <p className="muted doko-botstufe-hint">{t('tisch.botStaerke.hinweis')}</p>
        {STUFEN.map((stufe) => (
          <button
            key={stufe}
            type="button"
            className={`doko-botstufe-wahl${stufe === aktuell ? ' is-aktiv' : ''}`}
            onClick={() => onWahl(stufe)}
          >
            <strong>{stufenName(stufe)}</strong>
            <span className="muted">{t(stufenTextSchluessel(spiel, stufe))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Wartebereich vor dem Start.
 *
 * Freie Plaetze sind kein Fehler, sondern der Normalfall: Man sieht, wer schon
 * da ist, kann Plaetze mit Bots fuellen, und sobald der letzte Platz belegt
 * ist, geht es von selbst los. Gilt fuer jedes Spiel - was dort steht, kommt
 * ausschliesslich aus der Tischnachricht.
 */
export function Wartebereich({
  tableId,
  table,
  error,
  spielerName,
  addBot,
  removeBot,
  setBotLevel,
  onLeave,
  starten,
}: {
  tableId: string;
  table: TableMessage;
  error: string | null;
  spielerName: (text: string, accountId: string | null | undefined) => React.JSX.Element;
  addBot: (seat: number) => void;
  removeBot: (seat: number) => void;
  setBotLevel: (level: BotLevel) => void;
  onLeave: () => void;
  /**
   * Ohne Auffüllen starten, sobald `ab` Plätze besetzt sind: Der Server lässt
   * die leeren weg. Für Spiele, in denen Bots nur Lückenfüller sind (Tabro).
   */
  starten?: { ab: number; los: () => void };
}): React.JSX.Element {
  /**
   * Bot-Knoepfe, auf die der Tisch noch nicht geantwortet hat. Bis die neue
   * Tischnachricht eintrifft, zeigt der Knopf einen Kreisel statt gar nichts -
   * sonst tippt man doppelt.
   */
  const [botBusy, setBotBusy] = useState<Record<number, 'add' | 'remove'>>({});
  const [zeigeRegeln, setZeigeRegeln] = useState(false);
  // Bot-Stufe waehlt man auf einem eigenen Zwischenschirm (doko-sheet), nicht
  // inline: Drei Stufen mit je einem Satz Erklaerung passen nicht neben die
  // Sitzreihe, ohne den Wartebereich zu ueberladen.
  const [stufenOffen, setStufenOffen] = useState(false);
  // Freund einladen (EinladenBlatt.tsx) — nur solange ein Platz frei ist.
  const [einladenOffen, setEinladenOffen] = useState(false);
  const freierPlatz = table.seats.some((s) => !s.displayName && !s.isBot);

  useEffect(() => {
    setBotBusy((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const [key, kind] of Object.entries(prev)) {
        const seat = table.seats.find((s) => s.seat === Number(key));
        if (!seat) continue;
        if ((kind === 'add' && seat.isBot) || (kind === 'remove' && !seat.isBot)) {
          delete next[Number(key)];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [table]);

  return (
    <div className="doko doko--wait">
      <header className="doko-top">
        {/* Zurueck aus dem Wartebereich gibt den Platz frei - sonst bleibt ein
            Geistertisch in der Lobby stehen. Schlaegt die Meldung fehl, raeumt
            der Server den Tisch spaeter selbst ab. */}
        <button
          className="doko-icon"
          onClick={() => {
            void api.leaveTable(tableId).catch(() => undefined);
            onLeave();
          }}
          aria-label={t('tisch.zurueck')}
        >
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>{t('tisch.warten.titel')}</strong>
          <span className="muted">
            {table.missing === 0
              ? t('tisch.warten.voll')
              : table.missing === 1
                ? tf('tisch.warten.nochEiner', { runden: table.rounds })
                : tf('tisch.warten.nochMehr', { anzahl: table.missing, runden: table.rounds })}
          </span>
        </div>
        <div className="doko-top-right">
          <button
            className="doko-icon"
            onClick={() => setZeigeRegeln(true)}
            aria-label={t('tisch.regelnAnsehen')}
          >
            §
          </button>
        </div>
      </header>

      {/* Bot-Stärke ganz oben, damit sie sichtbar ist, bevor man Bots setzt.
          Nur bei den Kartenspielen aus STUFEN_SPIELE: nur dort spielen die
          Stufen wirklich unterschiedlich, die übrigen Module ignorieren die
          Einstellung. */}
      {STUFEN_SPIELE.has(table.game) && (
        <button
          type="button"
          className="doko-botstufe-knopf"
          onClick={() => setStufenOffen(true)}
        >
          <span className="muted">{t('tisch.botStaerke')}</span>
          <strong>{stufenName(table.botLevel ?? 'standard')}</strong>
          <span className="doko-botstufe-pfeil" aria-hidden="true">›</span>
        </button>
      )}

      {/* Nur an privaten Tischen kann es Anfragen geben; ob man Gastgeber
          ist, weiß der Server (die Leiste bleibt sonst leer). */}
      {table.visibility !== 'public' && <AnfragenLeiste tableId={tableId} />}
      {/* Privater Tisch: Hier steht, womit andere hereinkommen — Code, Link,
          QR. Derselbe Baustein wie in der Partykiste. */}
      {table.visibility === 'on_request' && <Einladung spiel={table.game} tischId={tableId} />}

      <div className="doko-wait">
        {table.seats.map((seat) => (
          <div
            className={`doko-wait-seat${seat.displayName || seat.isBot ? '' : ' is-empty'}`}
            key={seat.seat}
          >
            <Avatar
              name={seat.displayName ?? (seat.isBot ? t('tisch.bot') : t('tisch.frei'))}
              seatIndex={seat.seat}
              active={false}
              deadline={null}
              isBot={seat.isBot}
              avatarUrl={seat.avatarUrl}
            />
            <div className="doko-wait-name">
              {seat.displayName
                ? spielerName(seat.displayName, seat.accountId)
                : seat.isBot
                  ? tf('tisch.botNummer', { nummer: seat.seat + 1 })
                  : t('tisch.frei')}
            </div>
            {!seat.displayName && !seat.isBot && (
              <button
                className="doko-seat-btn"
                disabled={!!botBusy[seat.seat]}
                onClick={() => {
                  setBotBusy((b) => ({ ...b, [seat.seat]: 'add' }));
                  addBot(seat.seat);
                }}
              >
                {botBusy[seat.seat] ? (
                  <span className="doko-btn-spinner" aria-label={t('tisch.warten.botSetztSich')} />
                ) : (
                  t('tisch.warten.botSetzen')
                )}
              </button>
            )}
            {/* Am Konto, nicht am Namen: Bots heissen seit dem 04.12.2026 wie Menschen. */}
            {!seat.accountId && seat.isBot && (
              <button
                className="doko-seat-btn"
                disabled={!!botBusy[seat.seat]}
                onClick={() => {
                  setBotBusy((b) => ({ ...b, [seat.seat]: 'remove' }));
                  removeBot(seat.seat);
                }}
              >
                {botBusy[seat.seat] ? (
                  <span className="doko-btn-spinner" aria-label={t('tisch.warten.botStehtAuf')} />
                ) : (
                  t('tisch.warten.botEntfernen')
                )}
              </button>
            )}
          </div>
        ))}
      </div>
      {freierPlatz && (
        <button type="button" className="doko-botstufe-knopf doko-einladen-knopf" onClick={() => setEinladenOffen(true)}>
          <strong>{t('tisch.einladen.knopf')}</strong>
          <span className="doko-botstufe-pfeil" aria-hidden="true">›</span>
        </button>
      )}
      {starten && freierPlatz && table.seats.filter((s) => s.displayName || s.isBot).length >= starten.ab && (
        <button type="button" className="primary" onClick={starten.los}>{t('tisch.online.starten')}</button>
      )}
      <p className="muted doko-wait-hint">
        {table.visibility === 'public'
          ? t('tisch.warten.hinweisOeffentlich')
          : t('tisch.warten.hinweisPrivat')}
      </p>
      <GastHinweis sitze={table.seats} className="muted doko-wait-hint" />

      {error && <p className="doko-error">{t(error)}</p>}
      {zeigeRegeln && <RegelBlatt tableId={tableId} onClose={() => setZeigeRegeln(false)} />}
      {einladenOffen && (
        <EinladenBlatt
          tableId={tableId}
          sitzende={table.seats.map((s) => s.accountId).filter((id): id is string => !!id)}
          onClose={() => setEinladenOffen(false)}
        />
      )}
      {stufenOffen && (
        <BotStufenBlatt
          spiel={table.game}
          aktuell={table.botLevel}
          onWahl={(level) => {
            setBotLevel(level);
            setStufenOffen(false);
          }}
          onClose={() => setStufenOffen(false)}
        />
      )}
    </div>
  );
}

/**
 * Ist die Partie vorbei, und wurde sie abgebrochen?
 *
 * Zwei Stellen koennen eine Partie beenden: das Spielmodul (zu Ende gespielt)
 * und die Plattform, wenn jemand aussteigt oder alle fuenf Minuten weg sind.
 * Im zweiten Fall steht nur `view.finished` auf wahr, das Modul meldet weiter
 * „nicht fertig“. Tische, die allein das Modul fragten, liessen die Leute vor
 * einer Abrechnung sitzen, deren „Weiter“ der Server mit `partyFinished`
 * abweist. Deshalb fragt jeder Tisch hier, statt die Bedingung zu wiederholen.
 */
export interface Partieende {
  /** Es wird nicht mehr gespielt: Endbildschirm zeigen, keine Zuege mehr anbieten. */
  vorbei: boolean;
  /** Vorbei, aber nicht zu Ende gespielt: kein Sieger, kein Sieg- oder Niederlagenklang. */
  abgebrochen: boolean;
  /** Ein Satz, warum Schluss ist. Null bei normalem Ende. */
  grund: string | null;
}

export function partieEnde(
  view:
    | (Pick<ViewMessage<unknown>, 'finished' | 'leftSeats'> & Partial<Pick<ViewMessage<unknown>, 'seat'>>)
    | null
    | undefined,
  modulFertig: boolean | undefined,
  table?: Pick<TableMessage, 'uebung'> | null,
  /**
   * Nur fuer Spiele, die Runde fuer Runde abrechnen (`completedSegments` im
   * Modul): Steigt dort jemand aus, endet die Partie mit der laufenden Runde.
   * Alle anderen spielen mit Bots weiter und enden erst, wenn kein Mensch mehr
   * da ist. Der gegangene Mitspieler ist dort nicht der Grund.
   */
  runden?: { gespielt: number; geplant: number } | null,
): Partieende {
  const abgebrochen = view?.finished === true && !modulFertig;
  let grund: string | null = null;
  // Eine Uebungspartie endet planmaessig nach ihrer einen Runde, obwohl das
  // Modul noch weiterspielen koennte: „vorzeitig“ waere dort falsch. Ebenso,
  // wenn alle geplanten Runden gespielt sind und nur die Schlusspause fehlt.
  if (abgebrochen && table?.uebung !== true && !(runden && runden.gespielt >= runden.geplant)) {
    const gegangen = view.leftSeats ?? [];
    const selbst = view.seat != null && gegangen.includes(view.seat);
    grund = t(
      selbst
        ? 'tisch.ende.selbstAusgestiegen'
        : runden && gegangen.length > 0
          ? 'tisch.ende.ausgestiegen'
          : 'tisch.ende.vorzeitig',
    );
  }
  return { vorbei: abgebrochen || modulFertig === true, abgebrochen, grund };
}

/**
 * Partie-Ende mit Platzierung und gebuchten Trophaeen.
 *
 * Gilt fuer jedes Spiel: Die Plattform wertet Platzierungen, nicht
 * Spielpunkte - genau deshalb sieht dieser Bildschirm ueberall gleich aus.
 */
export function PartyEnd({
  view,
  party,
  nameOf,
  spielerName,
  onLeave,
  kt,
  abbruch,
}: {
  view: ViewMessage<BaseGameView>;
  party: PartyMessage | null;
  nameOf: (seat: number) => string;
  spielerName: (text: string, accountId: string | null | undefined) => React.JSX.Element;
  onLeave: () => void;
  /**
   * Neuer Kartentisch: Das Ende spielt in der Stube des Spiels, und die drei
   * Besten stehen als Pinguin auf dem Treppchen (kartentisch/Kartentisch.tsx).
   */
  kt?: { spiel: KtSpiel; figuren: ReadonlyMap<number, Figur> };
  /**
   * Nur bei einer abgebrochenen Partie (`partieEnde`): der Satz zum Grund und
   * die wirklich gespielten Runden. `totalRounds` nennt die geplanten und waere
   * hier gelogen; null heisst, das Spiel gibt die Zahl nicht her.
   */
  abbruch?: { grund: string | null; runden: number | null };
}): React.JSX.Element {
  const standings = [...(party?.standings ?? [])].sort((a, b) => a.place - b.place);

  const awards = party?.trophies ?? [];
  const gewertet = awards.length > 0;
  /*
   * Beim Abbruch kommt die Sicht kurz VOR der Partie-Nachricht mit den
   * Buchungen an. Leere Trophaeen heissen dann „noch nicht da“; „zaehlt nicht“
   * steht deshalb nur da, wenn der Server es ausdruecklich sagt. Beim normalen
   * Ende ist es dasselbe, solange er noch bucht. Nur ein alter Server, der
   * `gewertet` nicht kennt, wird dort wie bisher gelesen.
   */
  const ungewertet =
    !gewertet && !!party && (party.gewertet === false || (!abbruch && party.gewertet === undefined));
  const runden = abbruch ? abbruch.runden : view.view.totalRounds;

  /** Summe je Sitz: Platzierung und eventuelle Verlassen-Strafe zusammen. */
  const trophiesOf = (seat: number): number =>
    awards.filter((a) => a.seat === seat).reduce((sum, a) => sum + a.delta, 0);

  const accountOf = (seat: number): string | null | undefined =>
    party?.seats.find((s) => s.seat === seat)?.accountId;

  return (
    <div className={`doko doko--end${kt ? ` kt kt--${kt.spiel}` : ''}`}>
      {kt ? <KtRaum spiel={kt.spiel} /> : <img className="doko-bg" src="/hub/bg-abschluss.webp" alt="" draggable={false} />}
      {kt && (
        <KtTreppchen
          plaetze={standings.slice(0, 3).map((s) => ({
            seat: s.seat,
            place: s.place,
            figur: kt.figuren.get(s.seat) ?? 'basis',
            name: nameOf(s.seat),
          }))}
        />
      )}
      <div className="doko-end-card">
        <h1>{t('tisch.ende.titel')}</h1>
        {abbruch?.grund && <p role="status">{abbruch.grund}</p>}
        {runden !== null && (
          <p className="muted">
            {abbruch && runden === 1 ? t('tisch.ende.eineRunde') : tf('tisch.ende.runden', { runden })}
          </p>
        )}
        <ol className="doko-standings">
          {standings.map((s, i) => {
            const delta = trophiesOf(s.seat);
            return (
              <li key={s.seat} className={i === 0 ? 'is-winner' : undefined}>
                {/* Gemalte Medaille bis Platz drei, sonst die Zahl. Bei
                    Gleichstand haengen bewusst zwei gleiche Medaillen
                    nebeneinander - sie sind ja wirklich gleich weit. */}
                <span className="doko-place">
                  {s.place <= 3 ? (
                    <img
                      className="doko-medaille"
                      src={`/hub/medaille-${s.place}.webp`}
                      alt={tf('tisch.ende.platz', { platz: s.place })}
                      draggable={false}
                    />
                  ) : (
                    `${s.place}.`
                  )}
                </span>
                <span className="doko-standing-name">
                  {spielerName(nameOf(s.seat), accountOf(s.seat))}
                  {s.left && <em className="doko-tag">{t('tisch.ausgestiegen')}</em>}
                  {/* Das Vorzeichen ist die Information: +9 ist ein Gewinn,
                      -9 ein Verlust, 0 ehrlich eine Null. */}
                  {gewertet && (
                    <em className="doko-tag">
                      {delta > 0 ? `+${delta}` : delta}
                      <img src="/hub/pokal.png" alt={t('tisch.ende.trophaeen')} className="doko-tag-icon" />
                    </em>
                  )}
                </span>
                <span className="doko-standing-points">{s.points}</span>
              </li>
            );
          })}
        </ol>
        {(gewertet || ungewertet) && (
          <p className="muted doko-fineprint">
            {gewertet
              ? t('tisch.ende.gewertet')
              : t('tisch.ende.ungewertet')}
          </p>
        )}
        <button className="primary" onClick={onLeave}>
          {t('tisch.ende.zurLobby')}
        </button>
      </div>
    </div>
  );
}

/**
 * `PartyEnd` fuer abgebrochene Partien an Tischen, deren eigener Endbildschirm
 * einen Sieger braucht (Bro Bluff, Tafelrunde, die Echtzeitspiele). Stand und
 * Trophaeen kommen ganz aus der Partie-Nachricht, aus der Sicht wird nichts
 * gelesen: Diese Spiele kennen `BaseGameView` nicht.
 */
export function AbbruchEnde({
  view,
  party,
  table,
  grund,
  runden = null,
  onLeave,
  kt,
}: {
  view: ViewMessage<unknown>;
  party: PartyMessage | null;
  table: TableMessage | null;
  grund: string | null;
  /** Wirklich gespielte Runden. Weglassen, wenn die Sicht sie nicht hergibt. */
  runden?: number | null;
  onLeave: () => void;
  kt?: { spiel: KtSpiel; figuren: ReadonlyMap<number, Figur> };
}): React.JSX.Element {
  const sitze = table?.seats ?? party?.seats ?? [];
  const nameOf = (seat: number): string => {
    const platz = sitze.find((s) => s.seat === seat);
    return platz?.displayName ?? tf(platz?.isBot ? 'tisch.botNummer' : 'tisch.online.spieler', { nummer: seat + 1, n: seat + 1 });
  };
  return (
    <PartyEnd
      view={{ ...view, view: { roundIndex: 0, totalRounds: 0, scores: {}, finished: true, spectator: view.seat === null } }}
      party={party}
      nameOf={nameOf}
      spielerName={(text) => <span>{text}</span>}
      onLeave={onLeave}
      kt={kt}
      abbruch={{ grund, runden }}
    />
  );
}

/**
 * Der neue Kartentisch (Robin, 29.11.2026): gemalte Stube statt leerer Fläche,
 * Pinguine statt runder Profilbilder.
 *
 * **Aufbau in Schichten**, von hinten nach vorn:
 * 1. `KtRaum` — die gemalte Stube des Spiels, hochkant und quer je ein Bild
 *    (`<picture>`), immer `cover`: Es wird nichts gestreckt, und es bleibt
 *    keine leere Fläche.
 * 2. `KtFigur` — die Mitspieler als Pinguin HINTER der fernen Tischkante.
 *    Der Tisch verdeckt ihren Unterkörper, so sitzen sie am Tisch, ohne dass
 *    es dafür eigene Sitzbilder braucht.
 * 3. `KtTisch` — der Tisch: Filz aus der gewählten Szenerie (Shop-Ware, bleibt
 *    also wirksam), darüber der gemalte Holzrand als `border-image`. Der Rand
 *    ist neun-geteilt: Ecken bleiben, wie sie gemalt sind, die Seiten laufen
 *    in Maserungsrichtung mit — damit passt EIN Bild auf jedes Seitenverhältnis.
 * 4. `KtPlatz` — was vor dem Pinguin auf dem Tisch liegt: Kartenfächer,
 *    Namensschild, Stichstapel, Zurufe.
 *
 * Warum alle Mitspieler oben sitzen, auch „links" und „rechts": Vom eigenen
 * Platz aus sieht man die Nachbarn schräg vorn an den Tischecken. Seitlich
 * stehende Pinguine hätten am Handy entweder den Filz verdeckt oder halb aus
 * dem Bild gehangen; hinter der Kante haben sie Platz und der Stich die Mitte.
 */

import { CardBack } from '../CardFace';
import type { Deck } from '../decks';
import type { Slot } from '../tisch';
import type { Figur } from '../startseite/lobby';
import { portraitVon } from '../startseite/lobby';
import { szeneBild } from '../szenen';
import { tf } from '../i18n/einsetzen';
import { t } from '../i18n';
import { TischPinguin } from './TischPinguin';
import './kartentisch.css';

export { kartentischNeu } from './wunsch';
import type { Haltung } from './pinguine';

/** Spiele mit eigener Stube. */
export type KtSpiel = 'doko' | 'skat' | 'cambio' | 'zauberer' | 'poker' | 'dreckbro' | 'brobluff' | 'bauernskat';

export function KtRaum({ spiel }: { spiel: KtSpiel }): React.JSX.Element {
  return (
    <picture className="doko-bg kt-raum">
      <source media="(orientation: landscape)" srcSet={`/kartentisch/${spiel}/raum-quer.webp`} />
      <img src={`/kartentisch/${spiel}/raum-hoch.webp`} alt="" draggable={false} />
    </picture>
  );
}

/**
 * Requisiten auf dem Tisch, in den unteren Ecken des Tuchs. Dort liegen nie
 * Karten — der Stich bleibt in der Mitte, die Hand darunter. `unter` liegt
 * unter dem linken Stück (der Bierdeckel unter dem Krug).
 */
const REQUISITEN: Record<KtSpiel, readonly { bild: string; ort: 'links' | 'rechts' | 'unter' }[]> = {
  doko: [
    { bild: 'bierdeckel', ort: 'unter' },
    { bild: 'bierkrug', ort: 'links' },
    { bild: 'brezel', ort: 'rechts' },
  ],
  skat: [
    { bild: 'block', ort: 'links' },
    { bild: 'tasse', ort: 'rechts' },
  ],
  cambio: [
    { bild: 'kompass', ort: 'links' },
    { bild: 'kakao', ort: 'rechts' },
  ],
  // Links unten liegt beim Zauberer der Trumpf — dort bleibt die Ecke frei.
  zauberer: [{ bild: 'sanduhr', ort: 'rechts' }],
  poker: [
    { bild: 'jetons', ort: 'links' },
    { bild: 'limonade', ort: 'rechts' },
  ],
  // DreckBro hat keinen Tisch: gespielt wird auf dem Eis der Bucht (KtRaum).
  dreckbro: [],
  brobluff: [
    { bild: 'laterne', ort: 'links' },
    { bild: 'kakao', ort: 'rechts' },
  ],
  // Bauernstube (04.12.2026): Steinkrug und Apfelschale.
  bauernskat: [
    { bild: 'krug', ort: 'links' },
    { bild: 'aepfel', ort: 'rechts' },
  ],
};

export function KtTisch({
  spiel,
  szene,
  filz,
}: {
  spiel: KtSpiel;
  szene: string;
  /** Eigenes Tuch statt der Szenerie (Poker: sein gemalter Filz). */
  filz?: string;
}): React.JSX.Element {
  return (
    <div className="kt-tisch" aria-hidden="true">
      <div className="kt-filz" style={{ backgroundImage: `url(${filz ?? szeneBild(szene)})` }} />
      {REQUISITEN[spiel].map((r) => (
        <img
          key={r.bild}
          className={`kt-req kt-req--${r.ort}`}
          src={`/kartentisch/${spiel}/${r.bild}.webp`}
          alt=""
          draggable={false}
        />
      ))}
      <div className="kt-rand" style={{ borderImageSource: `url(/kartentisch/${spiel}/rand.webp)` }} />
    </div>
  );
}

/** Wie ein Sitz am Tisch dasteht — daraus entstehen Klassen und Haltung. */
export interface KtZustand {
  readonly aktiv: boolean;
  /** `re`/`kontra` beim Doppelkopf, `allein` beim Skat. */
  readonly partei: string | null;
  readonly weg: boolean;
  readonly sieger: boolean;
}

/** Pinguin hinter der Tischkante. */
export function KtFigur({
  slot,
  figur,
  haltung,
  anlass,
  zustand,
}: {
  slot: Slot;
  figur: Figur;
  haltung: Haltung;
  anlass: number | string;
  zustand: KtZustand;
}): React.JSX.Element {
  return (
    <div
      className={`kt-figur kt-at-${slot}${zustand.aktiv ? ' is-aktiv' : ''}${zustand.weg ? ' is-weg' : ''}${
        zustand.sieger ? ' is-sieger' : ''
      }${zustand.partei ? ` kt-partei--${zustand.partei}` : ''}`}
    >
      <span className="kt-figur-licht" />
      <TischPinguin figur={figur} haltung={haltung} anlass={anlass} schleife={haltung === 'jubeln'} />
    </div>
  );
}

/** Das eigene Bild unten: Porträt des eigenen Skins im Goldring. */
export function KtEigenesBild({
  figur,
  aktiv,
  klein = false,
}: {
  figur: Figur;
  aktiv: boolean;
  /** Kleiner, fuer Listen (Abrechnung, Zwischenstand). */
  klein?: boolean;
}): React.JSX.Element {
  return (
    <span className={`kt-ich${aktiv ? ' is-aktiv' : ''}${klein ? ' is-klein' : ''}`} aria-hidden="true">
      <img src={portraitVon(figur)} alt="" draggable={false} />
    </span>
  );
}

/**
 * Was vor einem Pinguin auf dem Tisch liegt: Kartenfächer, Namensschild
 * (Name, Punkte, Band), Marken darunter, Zuruf-Blase, Stichstapel.
 *
 * Gemeinsam für alle Kartenspiele — was ein Spiel Eigenes zeigt (Re/Kontra,
 * Spieler/Geber, Ansagen), kommt als `band` und `marken` herein. Stapel und
 * Zuruf-Bild reicht der Tisch fertig durch: `tisch/index.tsx` bindet dieses
 * Modul schon für das Partie-Ende ein, ein Rückimport von dort wäre ein Kreis.
 */
export function KtPlatz({
  slot,
  aktiv,
  weg = false,
  partei = null,
  name,
  punkte,
  band,
  uhr,
  marken,
  sagt,
  zuruf,
  count,
  deck,
  stapel,
  vorne,
}: {
  slot: Slot;
  aktiv: boolean;
  weg?: boolean;
  /** Klasse für die Partei-Farbe (`re`, `kontra`, `allein` …). */
  partei?: string | null;
  name: React.ReactNode;
  punkte: number;
  band?: React.ReactNode;
  uhr?: React.ReactNode;
  marken?: React.ReactNode;
  sagt?: string | null;
  zuruf?: React.ReactNode;
  count: number;
  deck: Deck;
  stapel?: React.ReactNode;
  /**
   * Statt des Kartenfächers: was das Spiel vor den Pinguin legt (Cambio:
   * vier Plätze als 2 × 2). Ohne Angabe der Fächer mit `count` Karten.
   */
  vorne?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div
      className={`kt-platz kt-at-${slot}${aktiv ? ' is-aktiv' : ''}${partei ? ` kt-partei--${partei}` : ''}${
        weg ? ' is-weg' : ''
      }`}
    >
      {zuruf}
      {vorne ?? <KtFaecher count={count} deck={deck} />}
      <div className="kt-schild">
        <span className="kt-schild-name">{name}</span>
        <span className="kt-schild-zeile">
          <b className="kt-punkte">{tf('tisch.punkteKurz', { punkte })}</b>
          {band}
        </span>
      </div>
      {/* „am Zug" steht ausgeschrieben unter dem Goldschild (codex-Pruefung
          30.11.2026: Gold allein ging im Lampenlicht unter), samt Restzeit. */}
      {(aktiv || marken) && (
        <span className="kt-schild-marken">
          {aktiv && (
            <em className="kt-amzug">
              {t('tisch.amZug')}
              {uhr}
            </em>
          )}
          {marken}
        </span>
      )}
      {sagt && <span className="doko-blase kt-blase">{sagt}</span>}
      {stapel && <span className="kt-stiche-ort">{stapel}</span>}
    </div>
  );
}

/**
 * Die verdeckten Karten eines Mitspielers als Fächer, den der Pinguin vor dem
 * Bauch hält — genau so viele, wie er hat. Der Fächer bleibt gleich breit:
 * Mit weniger Karten wird er lockerer, nicht schmaler, so springt das Schild
 * darunter nicht.
 */
export function KtFaecher({ count, deck }: { count: number; deck: Deck }): React.JSX.Element {
  const winkel = count > 1 ? Math.min(9, 64 / (count - 1)) : 0;
  const mitte = (count - 1) / 2;
  return (
    <div className="kt-faecher" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="pc pc--back kt-faecher-karte" key={i} style={{ transform: `rotate(${(i - mitte) * winkel}deg)` }}>
          <CardBack deck={deck} />
        </div>
      ))}
      {count > 0 && <b className="kt-faecher-zahl">{count}</b>}
    </div>
  );
}

/**
 * Siegertreppchen am Partie-Ende: die drei Besten als Pinguin, der Erste
 * jubelt. Reihenfolge auf dem Treppchen wie bei jeder Siegerehrung: 2 – 1 – 3.
 *
 * Das Podest folgt dem PLATZ, nicht der Reihenfolge der Liste: Teilen sich
 * zwei den zweiten Platz, stehen beide auf Silber — und Bronze bleibt leer.
 * Bis zur codex-Prüfung (30.11.2026) stand der zweite Zweite auf Bronze,
 * während die Liste daneben zwei Silbermedaillen zeigte.
 */
export function KtTreppchen({
  plaetze,
}: {
  plaetze: readonly { seat: number; place: number; figur: Figur; name: string }[];
}): React.JSX.Element {
  const podest = (platz: number): 'mitte' | 'links' | 'rechts' =>
    platz <= 1 ? 'mitte' : platz === 2 ? 'links' : 'rechts';
  const aufPodest = plaetze.filter((p) => p.place <= 3);
  return (
    <div className="kt-treppchen" aria-hidden="true">
      <img className="kt-treppchen-bild" src="/kartentisch/treppchen.webp" alt="" draggable={false} />
      {aufPodest.map((p) => {
        const nachbarn = aufPodest.filter((q) => q.place === p.place);
        const geteilt =
          nachbarn.length > 1 ? (nachbarn.indexOf(p) === 0 ? ' is-geteilt-a' : ' is-geteilt-b') : '';
        return (
          <div key={p.seat} className={`kt-treppchen-platz is-${podest(p.place)}${geteilt}`}>
            <TischPinguin
              figur={p.figur}
              haltung={p.place === 1 ? 'jubeln' : p.place === 2 ? 'daumen' : 'winken'}
              schleife={p.place === 1}
            />
            <span className="kt-treppchen-name">{p.name}</span>
          </div>
        );
      })}
    </div>
  );
}

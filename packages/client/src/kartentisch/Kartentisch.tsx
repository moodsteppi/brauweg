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
import { TischPinguin } from './TischPinguin';
import './kartentisch.css';
import type { Haltung } from './pinguine';

/** Spiele mit eigener Stube. */
export type KtSpiel = 'doko' | 'skat';

const MERKER = 'brauweg.kartentisch';

/**
 * Neuer oder alter Tisch? Robin vergleicht beide auf staging, deshalb lässt
 * sich der alte mit `?kartentisch=alt` zurückholen (und mit `=neu` wieder
 * weg) — dasselbe Muster wie `?golf=alt`. Der Wunsch bleibt am Gerät.
 */
export function kartentischNeu(): boolean {
  try {
    const wunsch = new URLSearchParams(window.location.search).get('kartentisch');
    if (wunsch === 'alt' || wunsch === 'neu') localStorage.setItem(MERKER, wunsch);
    return localStorage.getItem(MERKER) !== 'alt';
  } catch {
    return true;
  }
}

export function KtRaum({ spiel }: { spiel: KtSpiel }): React.JSX.Element {
  return (
    <picture className="doko-bg kt-raum">
      <source media="(orientation: landscape)" srcSet={`/kartentisch/${spiel}/raum-quer.webp`} />
      <img src={`/kartentisch/${spiel}/raum-hoch.webp`} alt="" draggable={false} />
    </picture>
  );
}

/**
 * Requisiten auf dem Tisch: je Spiel zwei, in den unteren Ecken des Filzes.
 * Dort liegen nie Karten — der Stich bleibt in der Mitte, die Hand darunter.
 */
const REQUISITEN: Record<KtSpiel, readonly [string, string]> = {
  doko: ['bierkrug', 'brezel'],
  skat: ['block', 'tasse'],
};

export function KtTisch({ spiel, szene }: { spiel: KtSpiel; szene: string }): React.JSX.Element {
  const [links, rechts] = REQUISITEN[spiel];
  return (
    <div className="kt-tisch" aria-hidden="true">
      <div className="kt-filz" style={{ backgroundImage: `url(${szeneBild(szene)})` }} />
      <img className="kt-req kt-req--links" src={`/kartentisch/${spiel}/${links}.webp`} alt="" draggable={false} />
      <img className="kt-req kt-req--rechts" src={`/kartentisch/${spiel}/${rechts}.webp`} alt="" draggable={false} />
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
 * Bei Gleichstand teilen sich zwei denselben Platz — dann jubeln beide, aber
 * jeder behält sein eigenes Podest, damit niemand auf dem anderen steht.
 */
export function KtTreppchen({
  plaetze,
}: {
  plaetze: readonly { seat: number; place: number; figur: Figur; name: string }[];
}): React.JSX.Element {
  const stufe = ['mitte', 'links', 'rechts'] as const;
  return (
    <div className="kt-treppchen" aria-hidden="true">
      <img className="kt-treppchen-bild" src="/kartentisch/treppchen.webp" alt="" draggable={false} />
      {plaetze.map((p, i) => (
        <div key={p.seat} className={`kt-treppchen-platz is-${stufe[i]}`}>
          <TischPinguin
            figur={p.figur}
            haltung={p.place === 1 ? 'jubeln' : i === 1 ? 'daumen' : 'winken'}
            schleife={p.place === 1}
          />
        </div>
      ))}
    </div>
  );
}

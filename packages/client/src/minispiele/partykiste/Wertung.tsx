/**
 * Abrechnung einer Runde und die Turniertabelle.
 *
 * Beides stand bis zum 22.09.2026 im Bildschirm (`screens/Partykiste.tsx`)
 * und war damit fuer den Schaukasten unsichtbar — genau die zwei Ansichten,
 * an denen der Trinkmodus etwas aendert. Hier liegen sie neben den
 * Minispiel-Ansichten, und der Schaukasten zeigt beide in beiden Fassungen.
 *
 * Der Zaehler heisst "Schluck" oder "Strafpunkt" (`zaehlerWort`), nie 🍺:
 * Robins Entscheidung P2 vom selben Tag. Ausgeblendet wird NICHTS mehr —
 * gezaehlt wird in beiden Modi, also wird auch in beiden gezeigt.
 */

import type { SeatInfo } from '../../protocol';
import { SitzGesicht } from './Gesicht';
import { LagerTabelle } from './Lager';
import { lagerKurz } from './modi';
import { FehlenNoch, Wartet, namenFuer } from './Runden';
import { zaehlerWort, type PartyAktion, type PartykisteSicht } from './sicht';
import { tz } from './text';

/**
 * Was diese Runde gebracht hat — und der Weiter-Knopf.
 *
 * Er ist Pflicht, keine Abkürzung: Es geht erst weiter, wenn JEDER Anwesende
 * getippt hat. Bis zum 19.09.2026 lief daneben eine Schaupause von zwölf
 * Sekunden — zu zwölft war sie vorbei, bevor die Hälfte gelesen hatte, wer
 * trinkt. Wer wegbleibt, fällt nach der Zugzeit (fünf Minuten) an den Bot,
 * der für ihn tippt. Keine eigene Uhr im Client — sie liefe der echten davon.
 */
export function Abrechnung({
  sicht,
  sitze,
  binFertig,
  sende,
}: {
  sicht: PartykisteSicht;
  sitze: SeatInfo[];
  binFertig: boolean;
  sende: (aktion: PartyAktion) => void;
}): React.JSX.Element {
  const punkte = sicht.rundenPunkte ?? [];
  const schlucke = sicht.rundenSchlucke ?? [];
  const meinePunkte = punkte[sicht.sitz] ?? 0;
  const meineSchlucke = schlucke[sicht.sitz] ?? 0;
  /*
   * Wie eine Show (06.12.2026): Jede Zeile kommt einzeln herein, Punkte und
   * Zähler stehen als Plaketten. Geordnet wird nur fürs Auge — wer am meisten
   * geholt hat, zuerst; gerechnet hat das Modul (`rundenPunkte`,
   * `rundenSchlucke`). Wer nichts bekommen hat, steht nicht in der Liste,
   * wie bisher bei den Schlücken.
   */
  const zeilen = sicht.tabelle
    .map((z) => z.sitz)
    .filter((sitz) => !sicht.ausgestiegen.includes(sitz) && ((punkte[sitz] ?? 0) > 0 || (schlucke[sitz] ?? 0) > 0))
    .sort((a, b) => (punkte[b] ?? 0) - (punkte[a] ?? 0) || (schlucke[a] ?? 0) - (schlucke[b] ?? 0) || a - b);

  return (
    <div className="pk-abrechnung" data-pk-abrechnung="">
      <p className="pk-ausbeute">
        <span className="pkn-marke is-punkte" data-gut={meinePunkte > 0 ? '' : undefined}>
          {meinePunkte > 0 ? tz('wertung.punkte', { n: meinePunkte }) : tz('wertung.keine')}
        </span>
        {meineSchlucke > 0 ? (
          <span className="pkn-marke pk-schluck">
            {tz('wertung.fuerDich', { n: meineSchlucke, wort: zaehlerWort(sicht.trinkmodus, meineSchlucke) })}
          </span>
        ) : null}
      </p>
      {zeilen.length > 0 ? (
        <ul className="pk-liste is-schmal pkn-enthuellung" aria-label={tz('tisch.ergebnis')}>
          {zeilen.map((sitz, i) => {
            const p = punkte[sitz] ?? 0;
            const z = schlucke[sitz] ?? 0;
            const name = namenFuer(sitze, sitz);
            return (
              <li
                key={sitz}
                data-ich={sitz === sicht.sitz ? '' : undefined}
                style={{ '--pkn-i': i } as React.CSSProperties}
              >
                <span className="pkn-zeilen-name">
                  <SitzGesicht sitze={sitze} sitz={sitz} name={name} />
                  <span>{sitz === sicht.sitz ? tz('tisch.schildDu') : name}</span>
                </span>
                <span className="pkn-marken">
                  {p > 0 ? <span className="pkn-marke is-punkte">+{p}</span> : null}
                  {z > 0 ? (
                    <span className="pkn-marke pk-schluck">
                      {z} {zaehlerWort(sicht.trinkmodus, z)}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="pk-wahl">
        <button
          type="button"
          className="pk-knopf is-haupt"
          disabled={binFertig}
          onClick={() => sende({ art: 'bereit' })}
        >
          {binFertig ? tz('wertung.warten') : tz('wertung.weiter')}
        </button>
      </div>
      {/* Es geht erst weiter, wenn ALLE getippt haben — keine Uhr mehr.
          Die Namen sagen, auf wen die Runde wartet; sie stehen auch bei dem,
          der noch nicht getippt hat (seit 07.10.2026), denn wer zuletzt
          tippt, trinkt mit 50 % einen Schluck. */}
      {binFertig ? <Wartet sicht={sicht} sitze={sitze} /> : <FehlenNoch sicht={sicht} sitze={sitze} />}
    </div>
  );
}

/**
 * Der Turnierstand. Punkte entscheiden, der Zaehler steht nur daneben.
 *
 * Im Team-Abend steht die Lager-Tabelle darueber, und der Platz je Person
 * ist der ihres Lagers (so kommt er aus der Sicht) — die eigenen Punkte
 * stehen trotzdem da, sie sind ja der Beitrag zum Lager.
 */
export function Tabelle({
  sicht,
  sitze,
  ab = 0,
}: {
  sicht: PartykisteSicht;
  sitze: SeatInfo[];
  /** Die ersten so vielen Zeilen weglassen — im Endstand stehen sie auf dem Treppchen. */
  ab?: number;
}): React.JSX.Element {
  const reihen = [...sicht.tabelle].sort((a, b) => a.platz - b.platz || a.sitz - b.sitz).slice(ab);
  return (
    <>
      <LagerTabelle sicht={sicht} sitze={sitze} />
      <ol className="pk-tabelle">
        {reihen.map((zeile) => (
          <li
            key={zeile.sitz}
            data-ich={zeile.sitz === sicht.sitz ? '' : undefined}
            data-weg={sicht.ausgestiegen.includes(zeile.sitz) ? '' : undefined}
          >
            <span className="pk-platz" data-rang={zeile.platz <= 3 ? zeile.platz : undefined}>
              {zeile.platz}
            </span>
            <SitzGesicht sitze={sitze} sitz={zeile.sitz} name={namenFuer(sitze, zeile.sitz)} />
            <span className="pk-tabellenname">{namenFuer(sitze, zeile.sitz)}</span>
            {sicht.lager ? (
              <span className="pk-lagerzeichen" data-lager={sicht.lager[zeile.sitz]}>
                {lagerKurz(sicht.lager[zeile.sitz] ?? 0)}
              </span>
            ) : null}
            <span className="pk-schluck">
              {zeile.schlucke} {zaehlerWort(sicht.trinkmodus, zeile.schlucke)}
            </span>
            <strong className="pk-punkte">{zeile.punkte}</strong>
          </li>
        ))}
      </ol>
    </>
  );
}

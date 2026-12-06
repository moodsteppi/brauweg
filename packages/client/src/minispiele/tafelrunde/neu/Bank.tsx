/**
 * Die Bank (9 Plaetze) — unten in Daumenreichweite, direkt ueber dem Laden.
 *
 * Wie viele Plaetze es sind, kommt aus der Sicht (`bankPlaetze`, steht im
 * Regelsatz), nicht aus einer 9 hier. Jeder Platz ist ein Ziel fuers Ziehen
 * (`data-ziel`) und fuer den Antipp-Weg; ein leerer Platz nimmt den Tipp nur
 * an, wenn gerade eine Einheit gewaehlt ist und dorthin darf.
 *
 * Seit dem 28.11.2026 stehen die Figuren auf einem gemalten Brett mit
 * Messingkappen (`uiBild('bank')`); ohne Bild auf der gezeichneten Holzleiste.
 */

import type { Einheit } from '../sicht';
import { markenFarbe } from '../marken';
import { tz } from '../text';
import { type Kaempfer, type Ort, gleicherOrt, ortSchluessel } from '../zuege';
import type { Zeigerrufe } from '../ziehen';
import { Einheitsbild, einheitsBeschriftung, zellRufe } from './Feld';
import { uiHintergrund } from './grafik';
import stil from './neu.module.css';

export function Bank({
  plaetze,
  bank,
  katalog,
  aktiv,
  gewaehlt,
  istZiel,
  ablegeZiel,
  ziehtVon,
  zeiger,
  onTippe,
  onNachsehen,
  marke,
  ende,
  landetAuf,
}: {
  plaetze: number;
  bank: readonly (Kaempfer | null)[];
  katalog: Record<string, Einheit>;
  aktiv: boolean;
  gewaehlt: Ort | null;
  istZiel?: (ort: Ort) => boolean;
  ablegeZiel: string | null;
  ziehtVon: Ort | null;
  zeiger?: Zeigerrufe;
  onTippe: (ort: Ort) => void;
  onNachsehen: (ort: Ort) => void;
  marke: string | null;
  /**
   * Was rechts als letzte Zelle in der Reihe steht — in der Ruestphase der
   * Bereit-Haken, an der Stelle des frueheren neunten Platzes (Robin,
   * 28.11.2026: „der aeusserste Bankplatz weg und den gruenen Haken da hin").
   */
  ende?: React.ReactNode;
  /** Hier landet gerade eine gekaufte Einheit (Kaufflug.tsx) — bis dahin unsichtbar. */
  landetAuf?: Ort | null;
}): React.JSX.Element {
  const brett = uiHintergrund('bank', '--tn-bankbrett');
  return (
    <ol
      className={stil.bank}
      aria-label={tz('bank.titel')}
      data-bild={brett['data-bild']}
      data-ende={ende ? '' : undefined}
      style={{ '--bankplaetze': plaetze + (ende ? 1 : 0), ...brett.style } as React.CSSProperties}
    >
      {Array.from({ length: plaetze }, (_, platz) => {
        const ort: Ort = { bereich: 'bank', platz };
        const k = bank[platz] ?? null;
        const einheit = k ? katalog[k.id] : undefined;
        const schluessel = ortSchluessel(ort);
        const ziel = istZiel ? istZiel(ort) : false;
        const rufe = k
          ? zellRufe({
              ort,
              aktiv,
              zeiger,
              onTippe,
              onNachsehen: () => onNachsehen(ort),
              name: einheitsBeschriftung(k, einheit),
            })
          : ziel
            ? {
                role: 'button',
                tabIndex: 0,
                'aria-label': tz('bank.platz', { n: platz + 1 }) + tz('brett.ziel'),
                onClick: () => onTippe(ort),
              }
            : { 'aria-label': tz('bank.platz', { n: platz + 1 }) };
        return (
          <li
            key={platz}
            className={stil.bankplatz}
            data-ziel={schluessel}
            data-zielbar={ziel ? '' : undefined}
            data-unter={ablegeZiel === schluessel ? '' : undefined}
            data-leer={k ? undefined : ''}
            {...rufe}
          >
            {k && (
              <Einheitsbild
                kaempfer={k}
                einheit={einheit}
                ring={marke && einheit?.marken.includes(marke) ? markenFarbe(marke) : null}
                gewaehlt={gleicherOrt(gewaehlt, ort)}
                versteckt={gleicherOrt(ziehtVon, ort)}
                landet={gleicherOrt(landetAuf ?? null, ort)}
                klasse={stil.bankEinheit}
              />
            )}
          </li>
        );
      })}
      {ende && <li className={stil.bankEnde}>{ende}</li>}
    </ol>
  );
}

/**
 * Die Ansagen über der Bühne: der Loch-Effekt des Fun-Modus (Wind, Regen,
 * Riesenball …) und der Ruf beim Einlochen („Birdie!").
 *
 * **Der Loch-Effekt** ist die FunAnsage des alten Golf in neuem Kleid: Am
 * Lochbeginn steht kurz eine Holztafel mit Namen und Wirkung, danach bleibt
 * ein kleines Schild unter dem Kopfband. Welcher Effekt gilt, steht im
 * Zustand des Kerns (`aktuell.mod`) und kommt über `Anzeige` herein — hier
 * wird nichts gezogen und nichts gerechnet. Namen und Sätze sind die
 * vorhandenen Texte (`golf.fun.*`).
 *
 * Die Tafel hängt am LOCHINDEX, nicht an einem Objekt (CLAUDE.md, „React-
 * Effekte an einen Schlüssel hängen"): Die Anzeige wird jede Sekunde neu
 * gebaut, und ein Effekt daran räumte seinen eigenen Zeitgeber ab. Wer
 * mitten im Loch neu lädt, sieht sie noch einmal — gewollt: Er weiß sonst
 * nicht, warum sein Ball driftet.
 *
 * **Der Ruf** ist `ParRuf` (ParAnzeige.tsx) mit seiner ganzen Logik — er
 * ruft nur am Übergang „eingelocht", nur für den eigenen Ball. Hier bekommt
 * er nur einen Rahmen, der ihn im Stil von Golf neu zeigt.
 */

import { useEffect, useState } from 'react';

import { t } from '../../../i18n';
import { ParRuf } from '../ParAnzeige';
import stil from './neu.module.css';

/** Zeichen je Loch-Effekt — Bild, keine Kennung (dieselben wie in FunAnsage.tsx). */
const ZEICHEN: Readonly<Record<string, string>> = {
  wind: '🌬️',
  regen: '🌧️',
  riesenball: '🏐',
  miniball: '🔹',
  gummiwaende: '🪀',
  zeitlupe: '🐌',
  schwerelos: '🪐',
};

/** So lange steht die große Tafel am Lochbeginn. */
export const ANSAGE_MS = 3200;

const WINDSTUFEN = ['golf.fun.windLeicht', 'golf.fun.windFrisch', 'golf.fun.windStark'] as const;

function windText(stufe: number): string | null {
  const schluessel = WINDSTUFEN[stufe];
  return schluessel === undefined ? null : t(schluessel);
}

function Windpfeil({ grad }: { grad: number | null }): React.JSX.Element | null {
  if (grad === null) return null;
  return (
    <span className={stil.windpfeil} aria-hidden="true" style={{ transform: `rotate(${grad}deg)` }}>
      ➜
    </span>
  );
}

export function Lochansage({
  loch,
  effekt,
  windGrad,
  windStufe,
  pause,
}: {
  loch: number;
  /** Kennung des Loch-Effekts, '' ohne (klassisch). */
  effekt: string;
  windGrad: number | null;
  windStufe: number;
  /** Zwischen zwei Löchern steht die Scorekarte — dann keine Tafel. */
  pause: boolean;
}): React.JSX.Element | null {
  const [gross, setGross] = useState<number | null>(null);
  const an = effekt !== '' && !pause;

  useEffect(() => {
    if (!an) return;
    setGross(loch);
    const uhr = window.setTimeout(() => setGross(null), ANSAGE_MS);
    return () => window.clearTimeout(uhr);
  }, [an, loch]);

  if (!an) return null;
  const wind = windText(windStufe);
  const name = t(`golf.fun.${effekt}`);
  return (
    <>
      <p className={stil.effektschild} data-golf-effekt={effekt} title={t(`golf.fun.${effekt}Text`)}>
        <span aria-hidden="true">{ZEICHEN[effekt] ?? '✦'}</span>
        <strong>{name}</strong>
        {wind !== null && (
          <>
            <Windpfeil grad={windGrad} />
            <em>{wind}</em>
          </>
        )}
      </p>
      {gross === loch && (
        <div className={stil.effektansage} role="status" data-golf-effektansage={effekt}>
          <small>{t('golf.neu.effekt.titel')}</small>
          <span className={stil.effektzeichen} aria-hidden="true">
            {ZEICHEN[effekt] ?? '✦'}
          </span>
          <strong>{name}</strong>
          <p>
            {t(`golf.fun.${effekt}Text`)}
            {wind !== null && (
              <>
                {' '}
                <Windpfeil grad={windGrad} /> {wind}
              </>
            )}
          </p>
        </div>
      )}
    </>
  );
}

/** „Birdie!" beim Einlochen des eigenen Balls — `ParRuf` im Rahmen von Golf neu. */
export function Lochruf({
  loch,
  eingelocht,
  schlaege,
  par,
}: {
  loch: number;
  eingelocht: boolean;
  schlaege: number;
  par: number;
}): React.JSX.Element {
  return (
    <div className={stil.ruf}>
      <ParRuf loch={loch} eingelocht={eingelocht} schlaege={schlaege} par={par} />
    </div>
  );
}

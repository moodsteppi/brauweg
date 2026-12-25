/**
 * BroLegends: die Startwahl (Tom, 19.12.2026) — vor dem Kampf wählt jeder seinen Auto-Angriff aus allen sechs.
 *
 * Sechs Karten, je Element eine: Bild, Name, eine Zeile, und Schaden, Takt und Reichweite als Zahlen. Solange die
 * Wahl läuft, steht die Welt (`startUhr` in kern/welt.ts). Online läuft dabei eine Frist: Wer sie verstreichen
 * lässt, bekommt einen Auto-Angriff zugelost. Allein gibt es keine Frist.
 *
 * Das Bild kommt über `Siegel`: das gemalte aus `bilder/faehigkeiten/auto-<element>.webp`, sobald es da ist, sonst
 * die Zeichnung aus `Zeichen.tsx`. Keine Emojis (docs/BROLEGENDS.md).
 */

import { useEffect, useState } from 'react';

import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';
import { AUTOANGRIFFE, taktWort, weiteWort } from './kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, type Element, elementZeichen } from './kern/elemente';
import { ziffern } from './kern/texte';
import { klang } from './klang';
import { Satz } from './Satz';
import { Siegel } from './Siegel';
import { trennbar } from './trennung';
import stil from './startwahl.module.css';

export interface StartwahlProps {
  /** Der schon gewählte Auto-Angriff (vom Kern oder vom Gastgeber bestätigt), `null` = noch keiner. */
  gewaehlt: Element | null;
  /** Sekunden bis zum Losen, `null` = ohne Frist (allein). */
  rest: number | null;
  /** Auf wie viele andere noch gewartet wird — für die Zeile nach der eigenen Wahl. */
  offen: number;
  breit?: boolean;
  onWaehle: (element: Element) => void;
}

export function Startwahl({ gewaehlt, rest, offen, breit, onWaehle }: StartwahlProps): React.JSX.Element {
  /** Als Gast: schon getippt, der Gastgeber hat es noch nicht bestätigt. */
  const [getippt, setGetippt] = useState<Element | null>(null);
  const fest = gewaehlt ?? getippt;

  const waehle = (e: Element): void => {
    if (fest) return;
    klang.tipp();
    setGetippt(e);
    onWaehle(e);
  };

  // Am Rechner: 1 bis 6 wählen.
  useEffect(() => {
    if (!breit || fest) return undefined;
    const taste = (ev: KeyboardEvent): void => {
      const e = ELEMENT_REIHE[Number(ev.key) - 1];
      if (e && !ev.repeat) waehle(e);
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [breit, fest]);

  return (
    <div className={stil.grund} role="dialog" aria-label={t('brolegends.start.dialog')} data-breit={breit ? '' : undefined}>
      <div className={stil.tafel}>
        <header className={stil.kopf}>
          <div>
            <h2>{t('brolegends.start.titel')}</h2>
            <p>{t('brolegends.start.vorsatz')}</p>
          </div>
          {rest !== null && !fest && (
            <span className={stil.frist} data-knapp={rest <= 5 ? '' : undefined} aria-label={tn('brolegends.start.frist', Math.ceil(rest))}>
              {Math.ceil(rest)}
            </span>
          )}
        </header>
        <div className={stil.karten}>
          {ELEMENT_REIHE.map((e, i) => {
            const a = AUTOANGRIFFE[e];
            const el = ELEMENTE[e];
            return (
              <button
                key={e}
                type="button"
                className={stil.karte}
                style={{ '--farbe': el.farbe } as React.CSSProperties}
                data-gewaehlt={fest === e ? '' : undefined}
                data-matt={fest && fest !== e ? '' : undefined}
                disabled={!!fest}
                onClick={() => waehle(e)}
                aria-label={tf('brolegends.start.karte', { name: a.name, el: el.name, kurz: a.kurz, schaden: a.schaden, takt: taktWort(a), weite: weiteWort(a) })}
                title={breit ? a.text : undefined}
              >
                <span className={stil.band}>
                  <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={el.farbe} groesse={20} form="rund" />
                  <b>{el.name}</b>
                  {breit && <kbd>{i + 1}</kbd>}
                </span>
                <span className={stil.bild}>
                  <Siegel gruppe="faehigkeiten" name={a.id} farbe={el.farbe} groesse={breit ? 84 : 56} lebendig={fest === e || !fest} />
                </span>
                <span className={stil.titel}>{trennbar(a.name)}</span>
                <span className={stil.text}>{a.kurz}</span>
                <span className={stil.zahlen}>
                  <span>
                    <small>{t('brolegends.schaden')}</small>
                    <b>{a.schaden}</b>
                  </span>
                  <span>
                    <small>{t('brolegends.takt')}</small>
                    <b>{taktWort(a)}</b>
                  </span>
                  <span>
                    <small>{a.nah ? t('brolegends.start.naehe') : t('brolegends.start.weite')}</small>
                    <b>{a.nah ? tf('brolegends.kern.meter', { n: ziffern(a.reichweite) }) : weiteWort(a)}</b>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <footer className={stil.fuss}>
          {fest ? (
            <span>
              <Satz text={offen > 1 ? 'brolegends.start.gewaehltAlle' : offen === 1 ? 'brolegends.start.gewaehltEiner' : 'brolegends.start.gewaehlt'} teile={{ name: <b>{AUTOANGRIFFE[fest].name}</b> }} />
            </span>
          ) : (
            <span>{breit ? t('brolegends.start.tasten') : t('brolegends.start.antippen')}{rest !== null ? ` ${t('brolegends.start.los')}` : ''}</span>
          )}
        </footer>
      </div>
    </div>
  );
}

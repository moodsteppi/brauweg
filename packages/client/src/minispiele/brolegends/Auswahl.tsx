/**
 * BroLegends: der Draft (Tom, 14.12.2026). Wird ein Platz (Q, E, F, R) frei, öffnet sich dieser große Bildschirm
 * mit drei Fähigkeiten aus verschiedenen Elementen. Jede Karte zeigt Bild, Element, Wirkung und was sie an
 * Element-Bonus bringt — so sieht man vor der Wahl, ob die Synergie wächst. Das Spiel läuft dabei weiter; „Später"
 * schließt ihn, der Platz bleibt offen, bis man wählt.
 *
 * Die Angebote rechnet `angebot` (kern/elemente.ts) aus Saat, Sitz und Platz — auf jedem Gerät dieselben.
 * Keine Emojis (docs/BROLEGENDS.md).
 */

import { useRef, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { PLATZ_NAMEN, PLATZ_TASTE, PLATZ_ULT, beschreibe, faehigkeitPer } from './kern/faehigkeiten';
import { ELEMENTE, ELEMENT_REIHE, type Element, angebot, bonusText, elementVon, elementZeichen, taschenElemente } from './kern/elemente';
import type { Held } from './kern/welt';
import { faehigkeitWirkarten } from './kern/wirkarten';
import { HOECHSTSTUFE, STEINE_HOECHSTENS, STUFEN_REIHE, elementStand, elementVorschau } from './elementstand';
import { faehigkeitTipp, faehigkeitWerte } from './karteninfo';
import { Satz } from './Satz';
import { Siegel } from './Siegel';
import { Tippschicht, Wertmarke, Wirkmarken, tipp } from './Tipp';
import stil from './auswahl.module.css';


/** Die vier Plätze als kleine Leiste: was schon gewählt ist, und welcher gerade dran ist. */
function Kitleiste({ kit, platz }: { kit: readonly string[]; platz: number }): React.JSX.Element {
  return (
    <span className={stil.kitleiste}>
      {kit.map((id, p) => {
        const f = faehigkeitPer(id);
        const e = elementVon(id);
        return (
          <span key={p} className={stil.kitplatz} data-dran={p === platz ? '' : undefined} data-leer={f ? undefined : ''}>
            {f && e ? <Siegel gruppe="faehigkeiten" name={f.id} farbe={ELEMENTE[e].farbe} groesse={30} /> : <b>{PLATZ_TASTE[p]}</b>}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Die Elemente, die das Kit schon hat, mit Anzahl. Zählt ein Meisterstück aus der Tasche mit, steht ein kleiner
 * Stein neben der Zahl. `auto` ist das Element des Auto-Angriffs: Es zählt mit wie eine Fähigkeit.
 */
export function Elementzaehler({ kit, tasche = [], auto = null, klein }: { kit: readonly string[]; tasche?: readonly number[]; auto?: Element | null; klein?: boolean }): React.JSX.Element | null {
  const z = elementStand({ kit, tasche, auto });
  const steine = taschenElemente(tasche);
  const erste = STUFEN_REIHE[0] ?? 0;
  const da = ELEMENT_REIHE.filter((e) => z[e] > 0);
  if (da.length === 0) return null;
  return (
    <span className={stil.zaehler} data-klein={klein ? '' : undefined}>
      {da.map((e) => (
        <span
          key={e}
          className={stil.zaehlchip}
          data-aktiv={z[e] >= erste ? '' : undefined}
          style={{ '--farbe': ELEMENTE[e].farbe } as React.CSSProperties}
          title={`${tf(auto === e ? (steine.includes(e) ? 'brolegends.zaehler.beides' : 'brolegends.zaehler.auto') : steine.includes(e) ? 'brolegends.zaehler.stein' : 'brolegends.zaehler', { el: ELEMENTE[e].name, n: z[e] })}${z[e] >= erste ? ` — ${bonusText(e, z[e])}` : ''}`}
        >
          <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={klein ? 26 : 32} />
          <b>{z[e]}</b>
          {steine.includes(e) && <i className={stil.stein} aria-label={t('brolegends.zaehler.mitStein')} />}
        </span>
      ))}
    </span>
  );
}

/** Ein Pip je möglichem Stein: wie viele des Elements es nach der Wahl sind; die Stufen (`STUFEN`) sind markiert. */
function Stufenleiste({ e, vorher, nachher }: { e: Element; vorher: number; nachher: number }): React.JSX.Element {
  return (
    <span className={stil.stufen} style={{ '--farbe': ELEMENTE[e].farbe } as React.CSSProperties}>
      {Array.from({ length: STEINE_HOECHSTENS }, (_, i) => i + 1).map((n) => (
        <i key={n} data-an={n <= vorher ? '' : undefined} data-neu={n > vorher && n <= nachher ? '' : undefined} data-stufe={STUFEN_REIHE.includes(n) ? '' : undefined} />
      ))}
    </span>
  );
}

/** Die fünf Elemente auf einen Blick — fürs Startblatt, bevor die erste Wahl kommt. */
export function Elementvorschau(): React.JSX.Element {
  return (
    <ul className={stil.vorschau}>
      {ELEMENT_REIHE.map((e) => (
        <li key={e} style={{ '--farbe': ELEMENTE[e].farbe } as React.CSSProperties}>
          <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={34} form="rund" lebendig />
          <b>{ELEMENTE[e].name}</b>
          <small>{ELEMENTE[e].kurz}</small>
        </li>
      ))}
    </ul>
  );
}

/** Die drei Karten des Drafts für einen Platz — im eigenen Blatt (Auswahl) und unten in der Übersicht auf Tab. */
export function Draftkarten({ held, saat, platz, breit, onWaehle }: Omit<AuswahlProps, 'onSpaeter'>): React.JSX.Element {
  const liste = angebot(saat, held.sitz, platz, held.kit);
  // Der ganze Satz steht nicht mehr auf der Karte (Tom, 19.12.2026): am Rechner beim Draufzeigen, sonst über „Was macht das?".
  const [offen, setOffen] = useState<string | null>(null);
  const erste = STUFEN_REIHE[0] ?? 0;
  return (
    <div className={stil.karten}>
      {liste.map((id, i) => {
        const f = faehigkeitPer(id);
        const v = elementVorschau(held, platz, id);
        if (!f || !v) return null;
        const el = ELEMENTE[v.element];
        const text = v.nachher >= erste ? bonusText(v.element, v.nachher) : tf('brolegends.draft.ab', { n: erste, el: el.name, bonus: bonusText(v.element, erste) });
        const arten = faehigkeitWirkarten(f);
        const auf = offen === id;
        return (
          <button key={id} type="button" className={stil.karte} style={{ '--farbe': el.farbe } as React.CSSProperties} onClick={() => onWaehle(id)} aria-label={tf('brolegends.draft.waehlen', { name: f.name, el: el.name })} data-tipp-maus="" {...tipp(f.name, `${faehigkeitTipp(f, 1)}\n\n${tf('brolegends.draft.tipp', { el: el.name, vorher: v.vorher, nachher: v.nachher, bonus: text })}`, { farbe: el.farbe, arten })}>
            <span className={stil.band}>
              <Siegel gruppe="elemente" name={v.element} zeichen={elementZeichen(v.element)} farbe={el.farbe} groesse={breit ? 40 : 36} form="rund" />
              <b>{el.name}</b>
              {breit && <kbd>{i + 1}</kbd>}
            </span>
            <span className={stil.bild}>
              <Siegel gruppe="faehigkeiten" name={f.id} farbe={el.farbe} groesse={breit ? 120 : 88} lebendig />
            </span>
            <span className={stil.inhalt}>
              <span className={stil.titel}>
                {f.name}
                <small>{PLATZ_NAMEN[platz]}</small>
              </span>
              {/* Auf einen Blick: Zahlen als Marken, Wirkarten als Zeichen mit Wort. */}
              <span className={stil.marken}>
                {faehigkeitWerte(f, 1).map((m) => (
                  <Wertmarke key={m.name} {...m} />
                ))}
              </span>
              <Wirkmarken arten={arten} wort className={stil.marken} />
              {auf && (
                <span className={stil.text}>
                  {beschreibe(f, 1)} {text}.
                </span>
              )}
              <span className={stil.bonus} data-neu={v.nachher >= 2 && v.nachher > v.vorher ? '' : undefined}>
                <span className={stil.bonuskopf}>
                  <span>
                    <Satz text="brolegends.draft.sprung" teile={{ el: el.name, vorher: v.vorher, auf: <i>{t('brolegends.draft.auf')}</i>, nachher: v.nachher }} />
                  </span>
                  <Stufenleiste e={v.element} vorher={v.vorher} nachher={v.nachher} />
                </span>
              </span>
              <span className={stil.fusszeile}>
                {/* Kein Knopf im Knopf: ein Feld mit Knopf-Rolle, das den Satz auf- und zuklappt, ohne zu wählen. */}
                <span
                  className={stil.mehr}
                  role="button"
                  tabIndex={0}
                  aria-expanded={auf}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOffen(auf ? null : id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    e.stopPropagation();
                    setOffen(auf ? null : id);
                  }}
                >
                  {auf ? t('brolegends.draft.weniger') : t('brolegends.draft.was')}
                </span>
                <span className={stil.waehlen}>{t('brolegends.draft.nimm')}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface AuswahlProps {
  held: Held;
  saat: number;
  platz: number;
  breit?: boolean;
  onWaehle: (id: string) => void;
  onSpaeter: () => void;
}

export function Auswahl({ held, saat, platz, breit, onWaehle, onSpaeter }: AuswahlProps): React.JSX.Element {
  const ult = platz === PLATZ_ULT;
  const blatt = useRef<HTMLDivElement>(null);
  return (
    <div ref={blatt} className={stil.grund} role="dialog" aria-label={tf('brolegends.draft.dialog', { taste: PLATZ_TASTE[platz]! })}>
      <div className={stil.tafel}>
        <header className={stil.kopf}>
          <div>
            <h2>{ult ? t('brolegends.draft.ult') : tf('brolegends.draft.titel', { taste: PLATZ_TASTE[platz]! })}</h2>
            <p>{tf('brolegends.draft.erklaerung', { ab: STUFEN_REIHE[0]!, bis: HOECHSTSTUFE })}</p>
          </div>
          <Kitleiste kit={held.kit} platz={platz} />
        </header>
        <Draftkarten held={held} saat={saat} platz={platz} breit={breit} onWaehle={onWaehle} />
        <footer className={stil.fuss}>
          <Elementzaehler kit={held.kit} tasche={held.tasche} auto={held.auto} />
          <span className={stil.hinweis}>{breit ? t('brolegends.draft.tasten') : t('brolegends.draft.weiter')}</span>
          <button type="button" className={stil.spaeter} onClick={onSpaeter}>
            {t('brolegends.draft.spaeter')}
          </button>
        </footer>
      </div>
      <Tippschicht wurzel={blatt} />
    </div>
  );
}

/**
 * Vorschläge in der Lobby (Tom, 27.12.2026): Wer nicht führt, schlägt ein Spiel
 * samt Einstellungen vor. Über seinem Pinguin steht eine Sprechblase mit dem
 * Titelbild; antippen öffnet das Fenster mit allem, was eingestellt ist. Die
 * Führung hakt unten ab oder lehnt ab.
 */

import { useEffect, useRef, useState } from 'react';

import { api, spielartenApi, type GruppenVorschlag } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { spielartName } from '../spielarten/SpielartKarten';
import { Haken } from './BereitZeichen';
import { regelListe } from './regelListe';

export interface Vorschlagsbild {
  readonly name: string;
  readonly bild: string;
}

interface Zeile {
  readonly name: string;
  readonly wert: string;
  readonly abweichend?: boolean;
}

const gleich = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Alles Eingestellte in Klartext; Abweichungen von der normalen Vorgabe zuerst. */
export function vorschlagZeilen(v: GruppenVorschlag, config: Record<string, unknown> | undefined, vorgabe: Record<string, unknown> | undefined, runden?: number): Zeile[] {
  const zeilen: Zeile[] = [];
  if (v.teamgroesse) zeilen.push({ name: t('sg.wahl.teamgroesse'), wert: t(`sg.team.${v.teamgroesse}`) });
  if (v.art && v.spiel !== 'raid') zeilen.push({ name: t('sg.spielart'), wert: spielartName(v.spiel, v.art) });
  if (v.auffuellen && v.spiel !== 'raid') zeilen.push({ name: t('sg.wahl.freiePlaetze'), wert: t(v.auffuellen === 'bots' ? 'sg.wahl.bots' : v.auffuellen === 'keine' ? 'sg.wahl.nurWir' : 'sg.wahl.online') });
  if (v.sitze) zeilen.push({ name: t('sg.vorschlag.plaetze'), wert: String(v.sitze) });
  const rundenWert = v.runden ?? runden;
  if (rundenWert) zeilen.push({ name: t('sg.regeln.runden'), wert: String(rundenWert), abweichend: v.runden !== undefined && runden !== undefined && v.runden !== runden });
  if (!config) return zeilen;
  const anders = (key: string): boolean => !!vorgabe && !gleich(config[key], vorgabe[key]);
  if (v.spiel === 'golf' && typeof config.modus === 'string') zeilen.push({ name: t('sg.modus'), wert: t(`golf.fun.${config.modus}`), abweichend: anders('modus') });
  if (v.spiel === 'schwimmen' && typeof config.asse === 'string') zeilen.push({ name: t('sg.regeln.dreiAsse'), wert: t(`sg.regeln.dreiAsse.${config.asse}`), abweichend: anders('asse') });
  if (v.spiel === 'maumau') {
    zeilen.push({ name: t('maumau.einst.startKarten'), wert: String(config.startKarten), abweichend: anders('startKarten') });
    zeilen.push({ name: t('maumau.einst.bisPunkte'), wert: config.bisPunkte === 0 ? t('maumau.einst.bisPunkteAus') : String(config.bisPunkte), abweichend: anders('bisPunkte') });
  }
  if (v.spiel === 'mememory' && typeof config.botStufe === 'string') zeilen.push({ name: t('mememory.warten.botStaerke'), wert: t(`mememory.stufe.${config.botStufe}`), abweichend: anders('botStufe') });
  const normal = regelListe(v.spiel, vorgabe);
  for (const r of regelListe(v.spiel, config)) {
    const vorher = normal.find((n) => n.key === r.key);
    zeilen.push({ name: r.name, wert: t(r.an ? 'sg.vorschlag.an' : 'sg.vorschlag.aus'), abweichend: !!vorher && vorher.an !== r.an });
  }
  // Stabil sortiert: erst was anders ist als gewohnt.
  return [...zeilen].sort((a, b) => Number(!!b.abweichend) - Number(!!a.abweichend));
}

export function VorschlagFenster({
  von,
  vorschlag,
  spiel,
  ichFuehre,
  meiner,
  onUebernehmen,
  onAblehnen,
  onZurueck,
  onZu,
}: {
  von: string;
  vorschlag: GruppenVorschlag;
  spiel: Vorschlagsbild;
  ichFuehre: boolean;
  meiner: boolean;
  onUebernehmen: () => void;
  onAblehnen: () => void;
  onZurueck: () => void;
  onZu: () => void;
}): React.JSX.Element {
  const [zeilen, setZeilen] = useState<Zeile[] | null>(null);
  const liste = useRef<HTMLDivElement>(null);
  const [mehr, setMehr] = useState(false);
  useEffect(() => {
    let lebt = true;
    const eigen = vorschlag.config as Record<string, unknown> | undefined;
    // Arenen und Spiele mit eigener Seite kennen keine Regeln beim Server.
    void Promise.all([
      api.defaults(vorschlag.spiel).catch(() => undefined),
      spielartenApi.liste(vorschlag.spiel).catch(() => undefined),
    ]).then(([standard, arten]) => {
      if (!lebt) return;
      const vorgabe = standard?.config as Record<string, unknown> | undefined;
      const ausArt = arten?.spielarten.find((a) => a.id === vorschlag.art)?.config as Record<string, unknown> | undefined;
      const sitze = vorschlag.sitze ?? standard?.suchSitze ?? undefined;
      setZeilen(vorschlagZeilen(vorschlag, eigen ?? ausArt ?? vorgabe, vorgabe, sitze ? standard?.rundenStandard?.[sitze] : undefined));
    });
    return () => { lebt = false; };
  }, [vorschlag.nr, vorschlag.spiel]);
  const pruefeRest = (): void => {
    const el = liste.current;
    setMehr(!!el && el.scrollHeight - el.clientHeight - el.scrollTop > 4);
  };
  useEffect(pruefeRest, [zeilen]);
  useEffect(() => {
    const taste = (e: KeyboardEvent): void => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onZu]);
  const titel = tf('sg.vorschlag.titel', { name: von, spiel: spiel.name });
  return (
    <div className="sg-schleier sg-vorschlag-schleier" onClick={onZu} role="presentation">
      <div className="sg-vorschlag-fenster" role="dialog" aria-modal="true" aria-label={titel} onClick={(e) => e.stopPropagation()}>
        <header>
          <img src={spiel.bild} alt="" />
          <h2>{titel}</h2>
          {vorschlag.hindernis && <p role="alert">{t(`sg.vorschlag.hindernis.${vorschlag.hindernis}`)}</p>}
        </header>
        <div className="sg-vorschlag-rolle" data-mehr={mehr || undefined}>
          <div ref={liste} className="sg-vorschlag-liste" onScroll={pruefeRest} tabIndex={0}>
            {zeilen === null ? null : zeilen.length === 0 ? <p>{t('sg.vorschlag.ohne')}</p> : (
              <dl>
                {zeilen.map((z) => (
                  <div key={z.name} data-abweichend={z.abweichend || undefined}>
                    <dt>{z.name}</dt>
                    <dd>{z.wert}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
        <footer>
          {ichFuehre ? (
            <>
              <button type="button" className="sg-holz" onClick={onAblehnen}>{t('sg.ablehnen')}</button>
              <button type="button" className="sg-gold sg-uebernehmen" onClick={onUebernehmen} autoFocus>
                <Haken kennung="uebernehmen" />
                {t('sg.vorschlag.uebernehmen')}
              </button>
            </>
          ) : (
            <>
              {meiner && <button type="button" className="sg-holz" onClick={onZurueck}>{t('sg.vorschlag.zurueckziehen')}</button>}
              <button type="button" className="sg-gold" onClick={onZu} autoFocus>{t('sg.schliessen')}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

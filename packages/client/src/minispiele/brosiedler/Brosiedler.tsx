/**
 * Brosiedler — der Einstieg: Startmenü, Spielstand wählen oder anlegen,
 * Laden mit Nachrechnen, dann der Spielbildschirm.
 *
 * Der Ablauf ist ein kleiner Zustandsautomat (`Schirm`). Das Laden steht als
 * eigener Schirm davor, weil `neuesSpiel` (Archipel aus der Saat) und
 * `nachrechnen` (bis 8 h) am Handy einen Moment brauchen: Erst wird der
 * Ladeschirm gezeichnet, dann gerechnet — sonst friert der Knopf scheinbar
 * ein, und man tippt ein zweites Mal.
 *
 * Erreichbar unter `/probe/brosiedler?fall=spiel`, noch nicht in der
 * Spieleliste (Etappe 5).
 */

import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';

import { useCallback, useEffect, useState } from 'react';

import { t } from '../../i18n';
import { useSprache } from '../../i18n/useSprache';
import { laden, nachrechnen, neuesSpiel, sichtFuer, speichern, STUFEN, type Einstellungen as KernEinstellungen } from './kern';
import { Spielbildschirm, type SpielStart } from './oberflaeche/Spielbildschirm';
import { EinstellungenBlatt, Ladeschirm, NeuesSpiel, Startmenue } from './oberflaeche/Startmenue';
import {
  freierPlatz,
  ladeEinstellungen,
  ladeText,
  letzterPlatz,
  loesche,
  plaetze as lesePlaetze,
  speichere,
  speichereEinstellungen,
  type Einstellungen,
} from './oberflaeche/speicher';
import stil from './oberflaeche/oberflaeche.module.css';

type Schirm =
  | { art: 'menue'; fehler?: string }
  | { art: 'neu' }
  | { art: 'laden'; text: string }
  | { art: 'spiel'; start: SpielStart };

/** Unter einer Minute Abwesenheit lohnt kein Nachrechnen — das ist ein Neuladen der Seite. */
const NACHRECHNEN_AB = 60;

export function Brosiedler({ zeitraffer = 1 }: { /** Nur die Probe setzt ihn (`?zeitraffer=20`), zum Anspielen. */ zeitraffer?: number } = {}): React.JSX.Element {
  // Rendert beim Umschalten der Sprache neu (die Probe hängt nicht unter `App`).
  useSprache();
  const [schirm, setSchirm] = useState<Schirm>({ art: 'menue' });
  const [plaetze, setPlaetze] = useState(() => lesePlaetze());
  const [einstellungen, setEinstellungen] = useState<Einstellungen>(() => ladeEinstellungen());
  const [einstellungenOffen, setEinstellungenOffen] = useState(false);

  const aendereEinstellungen = useCallback((e: Einstellungen) => {
    setEinstellungen(e);
    speichereEinstellungen(e);
  }, []);

  const neuLesen = useCallback(() => setPlaetze(lesePlaetze()), []);

  // CLAUDE.md: Nach dem Aufbau einmal `resize` feuern, sonst bleibt eine Leinwand beim ersten Öffnen leer.
  useEffect(() => {
    if (schirm.art !== 'spiel') return;
    const z = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    return () => window.clearTimeout(z);
  }, [schirm.art]);

  const spielen = useCallback((platz: number) => {
    const text = ladeText(platz);
    const kopf = plaetze[platz];
    if (!text || kopf?.art !== 'belegt') return;
    const abwesend = Math.max(0, (Date.now() - kopf.kopf.gespeichert) / 1000);
    setSchirm({ art: 'laden', text: abwesend >= NACHRECHNEN_AB ? t('brosiedler.lade.nachrechnen') : t('brosiedler.lade.welt') });
    // Erst zeichnen, dann rechnen (siehe Kopf).
    window.setTimeout(() => {
      try {
        const stand = laden(text);
        let weg: SpielStart['weg'];
        if (abwesend >= NACHRECHNEN_AB) {
          weg = { weg: nachrechnen(stand, abwesend), abwesend };
          // Sofort sichern: Sonst rechnete ein Absturz gleich danach dieselbe Zeit ein zweites Mal nach.
          const s = sichtFuer(stand, 0);
          speichere(platz, speichern(stand), { ...kopf.kopf, takt: stand.takt, gespeichert: Date.now(), bewohner: s.eigen.bewohnerGesamt, stufe: STUFEN.indexOf(s.eigen.hoechsteStufe) });
        }
        setSchirm({ art: 'spiel', start: { stand, platz, weg } });
      } catch {
        setSchirm({ art: 'menue', fehler: t('brosiedler.lade.fehler') });
      }
    }, 60);
  }, [plaetze]);

  const gruende = useCallback(
    (e: KernEinstellungen) => {
      const platz = freierPlatz(plaetze);
      if (platz < 0) return;
      setSchirm({ art: 'laden', text: t('brosiedler.lade.welt') });
      window.setTimeout(() => {
        try {
          const stand = neuesSpiel(e);
          const s = sichtFuer(stand, 0);
          speichere(platz, speichern(stand), {
            name: e.spielerName ?? '',
            takt: 0,
            gespeichert: Date.now(),
            bewohner: s.eigen.bewohnerGesamt,
            stufe: 0,
            saat: stand.saat,
          });
          setSchirm({ art: 'spiel', start: { stand, platz } });
        } catch {
          setSchirm({ art: 'menue', fehler: t('brosiedler.lade.fehler') });
        }
      }, 60);
    },
    [plaetze],
  );

  return (
    <div className={stil.wurzel}>
      {schirm.art === 'menue' && (
        <>
          <Startmenue
            plaetze={plaetze}
            zuletzt={letzterPlatz(plaetze)}
            onSpielen={spielen}
            onNeu={() => setSchirm({ art: 'neu' })}
            onLoeschen={(p) => {
              loesche(p);
              neuLesen();
            }}
            onEinstellungen={() => setEinstellungenOffen(true)}
          />
          {schirm.fehler && <div className={stil.meldungen}><div className={stil.meldung} data-ton="schlecht">{schirm.fehler}</div></div>}
        </>
      )}
      {schirm.art === 'neu' && <NeuesSpiel voll={freierPlatz(plaetze) < 0} onLos={gruende} onZurueck={() => setSchirm({ art: 'menue' })} />}
      {schirm.art === 'laden' && <Ladeschirm text={schirm.text} />}
      {schirm.art === 'spiel' && (
        <Spielbildschirm
          start={schirm.start}
          einstellungen={einstellungen}
          zeitraffer={zeitraffer}
          onEinstellungen={aendereEinstellungen}
          onVerlassen={() => {
            neuLesen();
            setSchirm({ art: 'menue' });
          }}
        />
      )}
      {einstellungenOffen && <EinstellungenBlatt einstellungen={einstellungen} onAendern={aendereEinstellungen} onSchliessen={() => setEinstellungenOffen(false)} />}
    </div>
  );
}

export default Brosiedler;

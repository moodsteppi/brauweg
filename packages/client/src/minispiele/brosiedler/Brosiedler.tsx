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
 * Erreichbar im Hub unter „Allein“ (GameSelect, seit dem 29.11.2026) und
 * weiter unter `/probe/brosiedler?fall=spiel`. Aus dem Hub kommt `onSchliessen`
 * mit, damit das Startmenü einen Weg zurück hat — in der Probe fehlt er.
 */

import '@fontsource/lilita-one';
import '@fontsource-variable/nunito';

import { useCallback, useEffect, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { useSprache } from '../../i18n/useSprache';
import { laden, nachrechnen, neuesSpiel, sichtFuer, speichern, STUFEN, type Einstellungen as KernEinstellungen } from './kern';
import { Spielbildschirm, type SpielStart } from './oberflaeche/Spielbildschirm';
import { EinstellungenBlatt, Ladeschirm, NeuesSpiel, Startmenue } from './oberflaeche/Startmenue';
import {
  abwesenheit,
  freierPlatz,
  ladeEinstellungen,
  ladePlatz,
  letzterPlatz,
  plaetze as lesePlaetze,
  speichereEinstellungen,
  type Einstellungen,
} from './oberflaeche/speicher';
import { abgleichen, loescheUeberall, sichere } from './oberflaeche/wolke';
import stil from './oberflaeche/oberflaeche.module.css';
import { apiBase } from '../../laufzeit';
import { istTestAdresse } from '../../testumgebung';
import { useZeitgeber } from '../../zeitgeber';

/**
 * Nur auf staging und dev (Webseite oder App gegen deren Server) und im Dev-Server: Im Startmenü steht ein
 * Knopf für die Beispielsiedlung. Robin, 05.12.2026: In der Homescreen-App lässt sich kein
 * `?siedlerdemo` an die Adresse hängen. In der Produktion bleibt er weg.
 */
function aufTestumgebung(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    return istTestAdresse(apiBase ? new URL(apiBase).hostname : window.location.hostname);
  } catch {
    return false;
  }
}

type Schirm =
  | { art: 'menue'; fehler?: string }
  /** Mit Entwurf und Fehler, wenn das Gründen nicht gespeichert werden konnte. */
  | { art: 'neu'; entwurf?: KernEinstellungen; fehler?: string }
  | { art: 'laden'; text: string }
  | { art: 'spiel'; start: SpielStart };

/** Unter einer Minute Abwesenheit lohnt kein Nachrechnen — das ist ein Neuladen der Seite. */
const NACHRECHNEN_AB = 60;

export function Brosiedler({
  zeitraffer = 1,
  onSchliessen,
}: {
  /** Nur die Probe setzt ihn (`?zeitraffer=20`), zum Anspielen. */
  zeitraffer?: number;
  /** Zurück in den Hub; ohne ihn (Probe) zeigt das Startmenü keinen Zurück-Knopf. */
  onSchliessen?: () => void;
} = {}): React.JSX.Element {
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

  // Beim Öffnen mit der Sicherung am Server abgleichen (oberflaeche/wolke.ts): Eine Siedlung von
  // einem anderen Gerät kommt so ins Menü. Bis die Antwort da ist, zeigt das Menü den Stand im Gerät.
  useEffect(() => {
    let aktiv = true;
    void abgleichen().then((geaendert) => {
      if (aktiv && geaendert) neuLesen();
    });
    return () => {
      aktiv = false;
    };
  }, [neuLesen]);

  // Beispielstand zum Testen (Robin, 29.11.2026: „ein Spielstand, der etwas weiter ist“): Mit
  // `?siedlerdemo` in der Adresse kommt eine Siedlung nach fünf Spielstunden in den ersten freien
  // Platz, sonst in den letzten. Erzeugt von kern/demostand.test.ts — ein Bot hat sie gespielt.
  const [demoMeldung, setDemoMeldung] = useState<string | null>(null);
  const legeBeispiel = useCallback(() => {
    void fetch('/brosiedler/demo/stand.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { kopf: { name: string; takt: number; bewohner: number; stufe: number; saat: number }; text: string }) => {
        laden(d.text); // Nur prüfen: Ein kaputter Stand kommt gar nicht erst in einen Platz.
        const liste = lesePlaetze();
        const frei = freierPlatz(liste);
        const platz = frei >= 0 ? frei : liste.length - 1;
        const ok = sichere(platz, d.text, { ...d.kopf, gespeichert: Date.now() });
        neuLesen();
        setDemoMeldung(ok ? tf('brosiedler.demo.gelegt', { n: platz + 1 }) : t('brosiedler.speichern.fehler'));
      })
      .catch(() => setDemoMeldung(t('brosiedler.lade.fehler')));
  }, [neuLesen]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has('siedlerdemo')) return;
    q.delete('siedlerdemo');
    // Sofort aus der Adresse: Ein Neuladen legte den Stand sonst ein zweites Mal ab.
    const rest = q.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    // Kein Abbruch beim Aufräumen: StrictMode räumt den ersten Lauf sofort ab, und der zweite sieht
    // den Parameter nicht mehr — abgebrochen käme der Stand nie an.
    legeBeispiel();
  }, [legeBeispiel]);

  // CLAUDE.md: Nach dem Aufbau einmal `resize` feuern, sonst bleibt eine Leinwand beim ersten Öffnen leer.
  useEffect(() => {
    if (schirm.art !== 'spiel') return;
    const z = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    return () => window.clearTimeout(z);
  }, [schirm.art]);

  // Ein Zweck für beides: Es gibt nur einen Ladeschirm. Wer ihn in den 60 ms schließt, lässt den
  // Spielstand unberührt — die Zeit seit der letzten Sicherung rechnet das nächste Laden nach.
  const { starte } = useZeitgeber();

  const spielen = useCallback((platz: number) => {
    // Frisch aus dem Speicher, nicht aus der Menüliste: Hat ein zweiter Tab den Platz inzwischen neu
    // gesichert, passte sonst der alte Zeitstempel zum neuen Stand, und das Nachrechnen schriebe
    // dieselbe Zeit doppelt gut. Kopf und Text stammen hier aus demselben Eintrag.
    const p = ladePlatz(platz);
    if (p.art !== 'belegt') {
      neuLesen();
      return;
    }
    const grob = abwesenheit(p.kopf, p.kopf.takt, Date.now());
    setSchirm({ art: 'laden', text: grob >= NACHRECHNEN_AB ? t('brosiedler.lade.nachrechnen') : t('brosiedler.lade.welt') });
    // Erst zeichnen, dann rechnen (siehe Kopf).
    starte('laden', 60, () => {
      try {
        const stand = laden(p.text);
        // Erst jetzt mit dem Takt des Stands: Passt der Kopf nicht dazu, wird nichts nachgerechnet.
        const abwesend = abwesenheit(p.kopf, stand.takt, Date.now());
        let weg: SpielStart['weg'];
        if (abwesend >= NACHRECHNEN_AB) {
          weg = { weg: nachrechnen(stand, abwesend), abwesend };
          // Sofort sichern: Sonst rechnete ein Absturz gleich danach dieselbe Zeit ein zweites Mal nach.
          const s = sichtFuer(stand, 0);
          sichere(platz, speichern(stand), { ...p.kopf, takt: stand.takt, gespeichert: Date.now(), bewohner: s.eigen.bewohnerGesamt, stufe: STUFEN.indexOf(s.eigen.hoechsteStufe) });
        }
        setSchirm({ art: 'spiel', start: { stand, platz, weg } });
      } catch {
        setSchirm({ art: 'menue', fehler: t('brosiedler.lade.fehler') });
      }
    });
  }, [neuLesen, starte]);

  const gruende = useCallback(
    (e: KernEinstellungen) => {
      if (freierPlatz(lesePlaetze()) < 0) {
        neuLesen();
        return;
      }
      setSchirm({ art: 'laden', text: t('brosiedler.lade.welt') });
      starte('laden', 60, () => {
        try {
          const stand = neuesSpiel(e);
          const s = sichtFuer(stand, 0);
          // Den freien Platz erst unmittelbar vor dem Schreiben suchen, frisch aus dem Speicher: Die
          // Menüliste kann veraltet sein (zweiter Tab), und ein dort inzwischen angelegter Stand würde
          // sonst überschrieben. Zwischen Lesen und Schreiben liegt hier kein Warten mehr.
          const liste = lesePlaetze();
          const platz = freierPlatz(liste);
          setPlaetze(liste);
          if (platz < 0) {
            setSchirm({ art: 'neu', entwurf: e, fehler: t('brosiedler.platz.voll') });
            return;
          }
          const ok = sichere(platz, speichern(stand), {
            name: e.spielerName ?? '',
            takt: 0,
            gespeichert: Date.now(),
            bewohner: s.eigen.bewohnerGesamt,
            stufe: 0,
            saat: stand.saat,
          });
          // Nicht gesichert heißt: Nach dem nächsten Neuladen gäbe es diese Siedlung nicht. Also gar
          // nicht erst losspielen, sondern im Formular bleiben — mit den Eingaben und dem Grund.
          if (!ok) {
            setSchirm({ art: 'neu', entwurf: e, fehler: t('brosiedler.speichern.fehler') });
            return;
          }
          setSchirm({ art: 'spiel', start: { stand, platz } });
        } catch {
          setSchirm({ art: 'menue', fehler: t('brosiedler.lade.fehler') });
        }
      });
    },
    [neuLesen, starte],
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
              loescheUeberall(p);
              neuLesen();
            }}
            onEinstellungen={() => setEinstellungenOffen(true)}
            onZurueck={onSchliessen}
            onBeispiel={aufTestumgebung() ? legeBeispiel : undefined}
          />
          {schirm.fehler && <div className={stil.meldungen}><div className={stil.meldung} data-ton="schlecht">{schirm.fehler}</div></div>}
          {!schirm.fehler && demoMeldung && <div className={stil.meldungen}><div className={stil.meldung}>{demoMeldung}</div></div>}
        </>
      )}
      {schirm.art === 'neu' && (
        <NeuesSpiel voll={freierPlatz(plaetze) < 0} entwurf={schirm.entwurf} fehler={schirm.fehler} onLos={gruende} onZurueck={() => setSchirm({ art: 'menue' })} />
      )}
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

/**
 * Probe `/probe/golf-neu-ui?fall=…` — die Oberfläche von „Golf neu" mit
 * festen Beispieldaten, ohne Server, ohne Anmeldung und OHNE die 3D-Bühne
 * (die hat ihre eigene Probe unter `/probe/golf-neu`).
 *
 * Wofür: die Sichtprobe von Paket C bei drei Handygrößen, ohne eine Partie
 * zu spielen. Eingehängt werden die ECHTEN Bausteine aus
 * minispiele/golf/neu/, nichts ist nachgebaut; die Daten sind ausgedacht
 * (testdaten.ts). Wo am Tisch die Bühne liegt, steht hier ein grüner
 * Verlauf als Platzhalter.
 *
 * Fälle (`?fall=`):
 *   einstieg     der Einstieg mit den drei Kursen
 *   bots         die Seite „Gegen Bots"
 *   suche        Mitspielersuche mit Wartenden
 *   wartesaal    Wartesaal als Gastgeber (`&gast=1`: mit einem Gast am Tisch,
 *                `&host=0`: als Mitspieler)
 *   ladebild     das Ladebild
 *   kopfband     alles über der Bühne: Kopfband, Ansage, Kraft, Fähigkeit
 *                (`&faehigkeit=bombe|turbo|schild|eisblock`, `&knapp=1`)
 *   scorekarte   die Scorekarte zwischen zwei Löchern
 *   abschluss    Podest und Endtafel (`&platz=1` für die Siegerfassung)
 *   regeln       das Regelblatt
 *   verlassen    die Rückfrage hinter dem roten X
 *
 * Überall: `&spieler=1…8` stellt die Zahl der Sitze ein (Vorgabe 4;
 * `kopfband` mit 8 zeigt die zwei Schildzeilen).
 */

import { useMemo, useRef, useState } from 'react';

import { Bahnrekord } from '../../minispiele/golf/Bahnrekord';
import type { Golfmodus } from '../../minispiele/golf/modifikator';
import { Abschluss } from '../../minispiele/golf/neu/Abschluss';
import { Rueckfrage } from '../../minispiele/golf/neu/Blatt';
import type { Zielwissen } from '../../minispiele/golf/neu/Buehne';
import { BotsSeite, EinstiegSeite } from '../../minispiele/golf/neu/Einstieg';
import type { Faehigkeitsstand } from '../../minispiele/golf/neu/faehigkeit-anbindung';
import { Faehigkeitsknopf } from '../../minispiele/golf/neu/Faehigkeitsknopf';
import { sitzNamen } from '../../minispiele/golf/neu/helfer';
import { Kopfband } from '../../minispiele/golf/neu/Kopfband';
import { Kraftanzeige } from '../../minispiele/golf/neu/Kraftanzeige';
import { Ladebild } from '../../minispiele/golf/neu/Ladebild';
import { BURGTOR } from '../../minispiele/golf/neu/probe-bahn';
import { Lochansage } from '../../minispiele/golf/neu/Lochansage';
import stil from '../../minispiele/golf/neu/neu.module.css';
import { Regelblatt } from '../../minispiele/golf/neu/Regelblatt';
import { Scorekarte } from '../../minispiele/golf/neu/Scorekarte';
import { SucheSeite } from '../../minispiele/golf/neu/Suche';
import {
  BEISPIEL_SPIELARTEN,
  BEISPIEL_WARTENDE,
  beispielAbschluss,
  beispielAnzeige,
  beispielFarben,
  beispielPause,
  beispielSitze,
} from '../../minispiele/golf/neu/testdaten';
import { WartesaalSeite } from '../../minispiele/golf/neu/Wartesaal';
import { useUebersichtHalten } from '../../minispiele/golf/neu/Zielflaeche';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import type { BotLevel } from '../../protocol';

/** Der Platzhalter für die Bühne: Himmel und Rasen als Verlauf, damit die Teile darüber Kontrast haben. */
const BUEHNE_ERSATZ: React.CSSProperties = {
  background: 'linear-gradient(180deg, #a9d3ee 0%, #cfe8f5 30%, #6fb24a 30%, #4c8f35 100%)',
};

const FAEHIGKEITEN: Readonly<Record<string, Faehigkeitsstand>> = {
  bombe: { art: 'bombe', einsatz: 'zielen', frei: true, grund: null, scharf: false },
  turbo: { art: 'turbo', einsatz: 'schlag', frei: true, grund: null, scharf: false },
  schild: { art: 'schild', einsatz: 'haelt', frei: false, grund: null, scharf: false },
  eisblock: { art: 'eisblock', einsatz: 'sofort', frei: false, grund: 'fuehrt', scharf: false },
};

function parameter(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

export function probeFall(): string {
  return parameter('fall') ?? 'einstieg';
}

function spielerzahl(): number {
  const n = Number(parameter('spieler') ?? '4');
  return Number.isFinite(n) ? Math.max(1, Math.min(8, Math.round(n))) : 4;
}

const nichts = (): void => {};

/** Alles, was in der Partie über der Bühne liegt — mit Platzhalter statt Bühne. */
function UeberDerBuehne({ anzahl, frageOffen }: { anzahl: number; frageOffen: boolean }): React.JSX.Element {
  const ziel = useRef<Zielwissen>({ winkel: 0, kraft: 0, zieht: false, schlagUm: 0, uebersicht: false });
  const uebersicht = useUebersichtHalten(ziel);
  const [zielt, setZielt] = useState(false);
  const [frage, setFrage] = useState(frageOffen);
  const [regeln, setRegeln] = useState(false);
  const stand = FAEHIGKEITEN[parameter('faehigkeit') ?? 'bombe'] ?? null;
  const anzeige = beispielAnzeige(anzahl, {
    effekt: 'wind',
    windGrad: -35,
    windStufe: 1,
    restS: parameter('knapp') === '1' ? 8 : 47,
    binTroedler: parameter('knapp') === '1',
    troedel: parameter('knapp') === '1' ? 6 : 0,
    faehigkeit: stand,
    scharf: 'magnet',
  });
  const namen = sitzNamen(beispielSitze(anzahl), anzahl);
  const farben = beispielFarben(anzahl);
  return (
    <main className={stil.seite} style={BUEHNE_ERSATZ}>
      <div className={stil.oben}>
        <Kopfband
          anzeige={anzeige}
          namen={namen}
          farben={farben}
          eigenerSitz={0}
          kursName="Burghof"
          onVerlassen={() => setFrage(true)}
          onRegeln={() => setRegeln(true)}
        />
        <div className={stil.meldungen}>
          <Lochansage loch={anzeige.loch} effekt={anzeige.effekt} windGrad={anzeige.windGrad} windStufe={anzeige.windStufe} pause={false} />
          {anzeige.binTroedler && <p className={stil.troedel}>{tf('golf.spiel.troedel', { n: anzeige.troedel })}</p>}
          {zielt && <p className={stil.zielhinweis}>{t('golf.neu.faehigkeit.zielband')}</p>}
        </div>
      </div>
      <Kraftanzeige kraft={0.62} zieht />
      <div className={stil.hinweis} data-an="ja">
        {t('golf.neu.spiel.zielhilfe')}
      </div>
      <div className={stil.unten}>
        <button type="button" className={stil.rundknopf} aria-label={t('golf.neu.spiel.uebersicht')} {...uebersicht}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
            <path d="M9 4v14M15 6v14" />
          </svg>
        </button>
        <Faehigkeitsknopf
          stand={stand}
          wirkung=""
          scharf={anzeige.scharf}
          zielt={zielt}
          onTippen={() => setZielt((an) => !an)}
        />
      </div>
      {regeln && <Regelblatt imSpiel onSchliessen={() => setRegeln(false)} />}
      {frage && (
        <Rueckfrage
          titel={t('golf.neu.verlassen.titel')}
          text={t('golf.neu.verlassen.text')}
          ja={t('golf.neu.verlassen.ja')}
          nein={t('golf.neu.verlassen.nein')}
          onJa={() => setFrage(false)}
          onNein={() => setFrage(false)}
        />
      )}
    </main>
  );
}

export function ProbeGolfNeuUi(): React.JSX.Element {
  const fall = useMemo(probeFall, []);
  const anzahl = useMemo(spielerzahl, []);
  const [gewaehlt, setGewaehlt] = useState('burghof');
  const [modus, setModus] = useState<Golfmodus>('fun');
  const [bots, setBots] = useState(3);
  const [stufe, setStufe] = useState<BotLevel>('standard');
  const [kurs, setKurs] = useState('burghof');

  const sitze = beispielSitze(anzahl);
  const farben = beispielFarben(8);
  const namen = sitzNamen(sitze, anzahl);

  if (fall === 'bots') {
    return (
      <BotsSeite
        kurs={gewaehlt}
        loecher={6}
        bots={bots}
        onBots={setBots}
        stufe={stufe}
        onStufe={setStufe}
        modus={modus}
        onModus={setModus}
        startet={false}
        fehler={null}
        onLos={nichts}
        onZurueck={nichts}
      />
    );
  }

  if (fall === 'suche') {
    return (
      <SucheSeite
        restMs={23_000}
        wartende={BEISPIEL_WARTENDE}
        suchende={BEISPIEL_WARTENDE.length}
        unter="Golf · Burghof"
        onAbbrechen={nichts}
      />
    );
  }

  if (fall === 'wartesaal') {
    const alsGastgeber = parameter('host') !== '0';
    // Ein Wartesaal für acht: die ersten Plätze besetzt, der Rest frei.
    const plaetze = Array.from({ length: 8 }, (_, seat) => {
      const platz = sitze[seat];
      if (platz !== undefined && seat < Math.min(anzahl, 5)) {
        return { ...platz, gast: parameter('gast') === '1' && seat === 1 };
      }
      return { seat, displayName: null, accountId: null, avatarUrl: null, isBot: false };
    });
    return (
      <WartesaalSeite
        tischId="probe"
        sitze={plaetze}
        plaetze={8}
        farben={farben}
        meineKennung={alsGastgeber ? 'konto-0' : 'konto-1'}
        verbunden
        code="K7X9MQ"
        kurse={BEISPIEL_SPIELARTEN.map((art) => art.id)}
        kurs={kurs}
        onKurs={setKurs}
        modus={modus}
        onModus={setModus}
        loecher={6}
        onFarbe={nichts}
        onStart={nichts}
        onVerlassen={nichts}
      />
    );
  }

  if (fall === 'ladebild') return <Ladebild onAbbrechen={nichts} />;

  if (fall === 'kopfband' || fall === 'verlassen') return <UeberDerBuehne anzahl={anzahl} frageOffen={fall === 'verlassen'} />;

  if (fall === 'scorekarte') {
    const anzeige = beispielPause(anzahl);
    return (
      <main className={stil.seite} style={BUEHNE_ERSATZ}>
        <div className={stil.oben}>
          <Kopfband anzeige={anzeige} namen={namen} farben={farben} eigenerSitz={0} kursName="Burghof" onVerlassen={nichts} onRegeln={nichts} />
        </div>
        <div className={stil.scoreGrund}>
          <Scorekarte
            anzeige={anzeige}
            namen={namen}
            farben={farben}
            eigenerSitz={0}
            rekord={
              <Bahnrekord
                stand={{ rekord: { wert: 2, name: 'Anna', du: false }, eigenes: 3 }}
                schlaege={anzeige.schlaege[0] ?? null}
                zaehlt
              />
            }
            onReplay={nichts}
          />
        </div>
      </main>
    );
  }

  if (fall === 'abschluss') {
    const daten = beispielAbschluss(anzahl);
    // Vorgabe: ein Sitz aus dem Mittelfeld; `&platz=1` zeigt die Siegerfassung.
    const sieger = daten.platz[0]?.sitz ?? 0;
    const eigenerSitz = parameter('platz') === '1' ? sieger : (daten.platz[Math.min(1, daten.platz.length - 1)]?.sitz ?? 0);
    return (
      <Abschluss
        daten={daten}
        bestaetigt
        strittig={false}
        eigenerSitz={eigenerSitz}
        namen={namen}
        farben={farben}
        trophaeen={parameter('gast') === '1' ? null : eigenerSitz === sieger ? 12 : -4}
        gastAmTisch={parameter('gast') === '1'}
        onNochmal={nichts}
        onZurueck={nichts}
        onReplay={nichts}
      />
    );
  }

  if (fall === 'regeln') {
    return (
      <main className={stil.seite} style={BUEHNE_ERSATZ}>
        <Regelblatt imSpiel onSchliessen={nichts} />
      </main>
    );
  }

  return (
    <EinstiegSeite
      spielarten={BEISPIEL_SPIELARTEN}
      gewaehlt={BEISPIEL_SPIELARTEN.find((art) => art.id === gewaehlt) ?? null}
      onWahl={setGewaehlt}
      /* Der Burghof zeigt die Miniatur der Probebahn, die anderen beiden das Banner —
         so sind beide Rückfälle zu sehen, solange die Kursbilder fehlen. */
      kursKarte={(k) => (k === 'burghof' ? BURGTOR : null)}
      gesperrt={() => null}
      modus={modus}
      onModus={setModus}
      startet={false}
      fehler={null}
      onBack={nichts}
      onQuickplay={nichts}
      onBots={nichts}
      onFreunde={nichts}
    />
  );
}

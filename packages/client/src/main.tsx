import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';

import { Altersabfrage } from './Altersabfrage';
import { App } from './App';
import { api } from './api';
import { merkeHerkunft } from './herkunft';
import { meldeBesuch } from './statistik-ereignis';
import { installiereDruckabbruch } from './druckabbruch';
import { t } from './i18n';
import { tf } from './i18n/einsetzen';
import { FeedbackWidget } from './FeedbackWidget';
import { EinwilligungsBanner } from './EinwilligungsBanner';
import { Schirmschutz, horcheAufNachladefehler } from './schirmschutz';
import { musikAn, starteKlang } from './klang';
import { pcClientEinrichten } from './pc-client';
import { isDevFlag, istProbe } from './werkzeug-zugang';
import './styles.css';
import './app-hintergrund.css';
import './screens/hub-holzrahmen.css';
import './screens/hub-zierwerk.css';
import './screens/hub-details.css';
import './screens/hub-breit.css';
import './screens/pc-rahmen.css';

// Vor dem ersten Bild: Die Tonsitzung muss als "ambient" angemeldet sein,
// bevor irgendetwas klingt, sonst haelt iOS beim ersten Ton die Musik in
// anderen Apps an. Geladen wird dabei noch nichts.
starteKlang();
musikAn(true);

// Ebenfalls vor dem ersten Bild und einmal fuer alles: Ein Knopf, von dem
// der Finger weit weggezogen wurde, loest nicht aus (siehe druckabbruch.ts).
installiereDruckabbruch();

// Nach einem Deploy fehlen einer offenen Seite die alten Nachladeteile; dann
// einmal neu laden statt leerer Flaeche (siehe schirmschutz.tsx).
horcheAufNachladefehler();

// Werbelink `?q=` lesen, bevor irgendein Schirm die Adresse anfasst (siehe
// herkunft.ts). Scheitert die Meldung, faellt nur ein Besuch aus der Zaehlung
// — dafuer zeigt niemand einen Fehler.
merkeHerkunft((kennung) => {
  api.herkunftBesuch(kennung).catch(() => undefined);
});

// Ein Besuch fuer die Tagesstatistik, ohne Kennung (statistik-ereignis.ts).
meldeBesuch();

// Nur im PC-Client (apps/windows): Kartstrecken vorladen, Update-Hinweis.
pcClientEinrichten();

const root = document.getElementById('root');
if (!root) throw new Error('Kein Wurzelelement gefunden');

/**
 * Entwickler-Werkzeuge ohne Anmeldung.
 * - /?dev=avatar — Mütze auf Pinguin
 * - /?dev=chest — Deckel auf Truhe
 * - /?dev=werkstatt — Avatar-Vorschau wie im Spiel
 * - /?dev=runner — Endless-Runner-Platzhalter
 * - /?dev=truhe — Truhenöffnung
 *
 * Wie die Proben darunter nur im Dev-Server, auf staging und lokal — nie in
 * der Produktion. Der Schalter samt Grund steht in `werkzeug-zugang.ts`.
 */

/**
 * Proben unter `/probe/…` — Entwuerfe, die nebeneinander verglichen werden
 * sollen, bevor einer davon ins Spiel kommt.
 *
 * Getrennt von den `?dev=`-Werkzeugen oben, weil sie etwas anderes sind: Ein
 * Werkzeug bleibt, eine Probe wird verworfen oder eingebaut. Sie sind im Spiel
 * nirgends verlinkt und nur ueber die Adresse erreichbar; der Server liefert
 * fuer jeden Pfad ohne Dateiendung die index.html aus (siehe
 * `setNotFoundHandler` in `packages/server/src/http/app.ts`), Vite tut das in
 * der Entwicklung von selbst.
 *
 * - /probe/manufaktur?fall=neu|mitte|voll|palast — die echte Kartenmanufaktur mit
 *   festen Staenden und einem nachgestellten Server aus demselben Kern. Fuer
 *   Bildschirmgroessen und gelieferte Bilder, auch im Browser.
 * - /probe/flyingbro?fall=levelwahl|zielen|einsturz|levelende — der echte
 *   Flying-Bro-Bildschirm mit nachgestelltem Server aus dem Kern; die Fälle
 *   frieren Zustände ein, die man sonst nur mit dem Finger erreicht. Ohne
 *   `fall` spielt man normal (so wird die Bildrate gemessen, mit `?bildrate`).
 * - /probe/brochess — das echte Schachbrett mit festen Stellungen (Grund-
 *   stellung, Schach, Umwandlung, Matt, Patt), ohne Server. Bleibt, damit
 *   man das Brett ansehen kann, ohne zwei Konten an einen Tisch zu setzen.
 * - /probe/dreckbro?fall=… — der echte DreckBro-Tisch mit festen Staenden
 *   (Anfang, Schneeball zielen, Robbenklau, Ende, fuenf Spieler), ohne Server.
 * - /probe/tafelrunde-neu?fall=… — Tafelrunde mit Sichten aus einer echten
 *   Bot-Partie: einstieg, suche, wartesaal, ladebild, ruesten, marke, blatt,
 *   regeln, kampf, zuschauen, ende. Fuer die Sichtprobe bei drei
 *   Handygroessen. (`/probe/kampf`, `/probe/ruestkammer` und
 *   `/probe/arena-2d` zeigten das alte Tafelrunde und gingen am 28.11.2026
 *   mit ihm.)
 * - /probe/brosiedler?fall=insel|gebaeude|wirtschaft|bilder — die ersten
 *   Proben des Aufbauspiels Brosiedler (docs/BROSIEDLER-PLAN.md): spielbare
 *   3D-Insel, Gebaeude gemalt gegen gebaut, Wirtschaft, Zielbilder.
 *
 * - /probe/golf-neu?fall=zielen|rollen|uebersicht — die Stilprobe von Golf neu:
 *   eine Bahn in der 3D-Buehne mit echter Physik (docs/GOLF-NEU-PLAN.md).
 * - /probe/golf-neu-ui?fall=einstieg|suche|wartesaal|ladebild|kopfband|
 *   scorekarte|abschluss|regeln — die Oberflaeche von Golf neu mit festen
 *   Beispieldaten, ohne Server und ohne 3D-Buehne (Sichtprobe von Paket C).
 *
 * `/probe/arena-3d` (Probe B, dieselbe Szene live mit Three.js) gab es bis zum
 * 06.09.2026. Robin hat am 05.09.2026 gegen sie entschieden: Die Figuren sollen
 * wie 3D aussehen, aber nicht live gerendert werden — sie sind jetzt
 * vorgerenderte Bildfolgen (`src/figuren3d/`). Damit war die Probe erledigt und
 * ist samt ihrer Modelle geloescht.
 */
const probeBroChess = istProbe('brochess');
const probeBroBluff = import.meta.env.DEV && istProbe('brobluff');
const probeDreckBro = istProbe('dreckbro');
const probeTabro = istProbe('tabro');
const probeManufaktur = istProbe('manufaktur');
const probeFlyingbro = istProbe('flyingbro');
const probeTafelrundeNeu = istProbe('tafelrunde-neu');
const probeGolfNeu = istProbe('golf-neu');
const probeGolfNeuUi = istProbe('golf-neu-ui');
// Pinguin-Kartrennen, erster Schnitt ohne Netz (Robin, 06.12.2026) — auch auf staging, damit es am Handy fahrbar ist.
const probeKart = istProbe('kart');
// Prüfseite des Kart-Baukastens: jede Karosserie mit jedem Reifensatz und Skin (09.12.2026).
const probeKartBaukasten = istProbe('kart-baukasten');
// Zeitfahren mit Geist (09.12.2026), nur in der Entwicklung: `?strecke=` springt direkt auf die Strecke.
const probeZeitfahren = import.meta.env.DEV && istProbe('zeitfahren');
// „Allein gegen Bots“ mit Pokalen und Sternen (09.12.2026), nur in der Entwicklung.
const probeAllein = import.meta.env.DEV && istProbe('kart-allein');
const probeBrosiedler = istProbe('brosiedler');
// BroLegends allein gegen den Bot, ohne Server (Tom, 08.12.2026) — auch auf staging, damit es am Handy spielbar ist.
const probeBroLegends = istProbe('brolegends');
/** Pinguin-Kegeln ohne Server: `/probe/kegeln?fall=menue|spiel|bots|kurz` (nur im Dev-Server). */
const probeKegeln = import.meta.env.DEV && istProbe('kegeln');

const devAvatar = isDevFlag('avatar');
const devChest = isDevFlag('chest');
const devWerkstatt = isDevFlag('werkstatt');
const devRunner = isDevFlag('runner');
/**
 * Die Truhenoeffnung so, wie der Spieler sie sieht — ohne Anmeldung.
 * Oeffnen: `/?dev=truhe`
 *
 * Aus demselben Grund wie `?dev=werkstatt`: An die fertige Bewegung kaeme man
 * sonst nur ueber Anmeldung, Datenbank und eine tatsaechlich offene Truhe.
 */
const devTruhe = isDevFlag('truhe');
/**
 * Dev-Bereich des BroweGGames-Cups: `/dev/cup` (Kennwort, nur gegen staging).
 * Auch im fertigen Bau, weil auf staging getestet wird. In der Produktion
 * bietet der Server die Routen gar nicht an, und `isDevFlag` öffnet die Seite
 * dort nicht.
 */
const devCup = isDevFlag('cup');
const CupDev = lazy(() => import('./cup/CupDev').then((m) => ({ default: m.CupDev })));
/** Das neue Hub mit dem Beispielkonto aus dem Entwurf — nur im Dev-Server. */
const devWuerfelglanz = import.meta.env.DEV && istProbe('wuerfelglanz');
const ProbeWuerfelglanz = lazy(() => import('./proben/wuerfelglanz/ProbeWuerfelglanz').then(m => ({ default: m.ProbeWuerfelglanz })));
const devHub = import.meta.env.DEV && isDevFlag('hub');
/** Der Startbildschirm (Logo, Ladebild, Leiste) zum Ansehen — nur im Dev-Server. */
const devStart = import.meta.env.DEV && isDevFlag('start');
/** BroweG-Bock mit festen Staenden: `/?dev=bock&fall=einstieg|suche|lobby|gast|zwischenstand|station|ende|band`. */
const devBock = import.meta.env.DEV && isDevFlag('bock');
const ProbeBock = lazy(() => import('./bock/ProbeBock').then((m) => ({ default: m.ProbeBock })));

if (
  (devAvatar || devChest || devWerkstatt || devRunner || devTruhe) &&
  (window.location.search.includes('%3D') || window.location.pathname.includes('/dev/'))
) {
  const flag = devAvatar
    ? 'avatar'
    : devChest
      ? 'chest'
      : devWerkstatt
        ? 'werkstatt'
        : devRunner
          ? 'runner'
          : 'truhe';
  window.history.replaceState(null, '', `/?dev=${flag}`);
}

/**
 * Beide Werkzeuge ziehen `three` und `@react-three/drei` nach — zusammen rund
 * 900 kB. Als gewoehnlicher Import landete das im Hauptbuendel und damit bei
 * jedem Spieler, obwohl es fuer die allermeisten nie gebraucht wird. Mit
 * `lazy` holt Vite es in ein eigenes Stueck.
 */
const AvatarAligner = lazy(() =>
  import('./screens/AvatarAligner').then((m) => ({ default: m.AvatarAligner })),
);
const ChestAligner = lazy(() =>
  import('./screens/ChestAligner').then((m) => ({ default: m.ChestAligner })),
);
const Avatarwerkstatt = lazy(() =>
  import('./screens/Avatarwerkstatt').then((m) => ({ default: m.Avatarwerkstatt })),
);
const Runner = lazy(() => import('./screens/Runner').then((m) => ({ default: m.Runner })));
/*
 * Aus demselben Grund `lazy` wie die Werkzeuge darueber: Die Probe zieht die
 * aufgezeichnete Szene (16 kB JSON) mit ins Buendel. Die gehoert nicht in das
 * Stueck, das jeder Spieler beim Anmelden laedt.
 */
const ProbeTruhen = lazy(() =>
  import('./proben/truhen/ProbeTruhen').then((m) => ({ default: m.ProbeTruhen })),
);
/* `lazy` wie die anderen Proben: Das Brett gehoert nicht in das Stueck, das
   jeder Spieler beim Anmelden laedt. */
const ProbeStart = lazy(() => import('./proben/start/ProbeStart').then((m) => ({ default: m.ProbeStart })));
const ProbeHub = lazy(() => import('./proben/hub/ProbeHub').then((m) => ({ default: m.ProbeHub })));

const ProbeManufaktur = lazy(() =>
  import('./proben/manufaktur/ProbeManufaktur').then((m) => ({ default: m.ProbeManufaktur })),
);
const ProbeFlyingbro = lazy(() =>
  import('./proben/flyingbro/ProbeFlyingbro').then((m) => ({ default: m.ProbeFlyingbro })),
);
const ProbeBroBluff = lazy(() => import('./proben/brobluff/ProbeBroBluff').then(m => ({ default: m.ProbeBroBluff })));
const ProbeTabro = lazy(() => import('./proben/tabro/ProbeTabro').then((m) => ({ default: m.ProbeTabro })));
const ProbeDreckBro = lazy(() =>
  import('./proben/dreckbro/ProbeDreckBro').then((m) => ({ default: m.ProbeDreckBro })),
);
const ProbeBroChess = lazy(() =>
  import('./proben/brochess/ProbeBroChess').then((m) => ({ default: m.ProbeBroChess })),
);
const TanksOnline = lazy(() => import('./tanks-online/TanksOnline'));
/* `lazy` wie die anderen Proben: Szene (rund 60 kB JSON) und Bausteine der
   neuen Tafelrunde gehoeren nicht in das Stueck, das jeder Spieler laedt. */
const ProbeTafelrundeNeu = lazy(() =>
  import('./proben/tafelrunde-neu/ProbeTafelrundeNeu').then((m) => ({ default: m.ProbeTafelrundeNeu })),
);
/* `lazy` aus doppeltem Grund: wie die anderen Proben, und weil die 3D-Bühne
   `three` nachzieht (rund 900 kB), das nur lädt, wer sie wirklich ansieht. */
const ProbeKart = lazy(() => import('./minispiele/kart/ProbeKart').then((m) => ({ default: m.ProbeKart })));
const ProbeKartBaukasten = lazy(() => import('./minispiele/kart/ProbeBaukasten').then((m) => ({ default: m.ProbeBaukasten })));
const ProbeZeitfahren = lazy(() => import('./minispiele/kart/Zeitfahren').then((m) => ({ default: m.Zeitfahren })));
const ProbeAllein = lazy(() => import('./minispiele/kart/Allein').then((m) => ({ default: m.Allein })));
const ProbeBroLegends = lazy(() => import('./minispiele/brolegends/Allein').then((m) => ({ default: () => <m.Allein onZurueck={() => location.assign('/')} /> })));
const ProbeGolfNeu = lazy(() => import('./proben/golf-neu/ProbeGolfNeu').then((m) => ({ default: m.ProbeGolfNeu })));
const ProbeGolfNeuUi = lazy(() =>
  import('./proben/golf-neu-ui/ProbeGolfNeuUi').then((m) => ({ default: m.ProbeGolfNeuUi })),
);
/* `lazy`: three.js und die Bilder der Probe gehoeren nicht in das Stueck, das jeder laedt. */
const ProbeBrosiedler = lazy(() =>
  import('./proben/brosiedler/ProbeBrosiedler').then((m) => ({ default: m.ProbeBrosiedler })),
);
const ProbeKegeln = lazy(() => import('./proben/kegeln/ProbeKegeln').then((m) => ({ default: m.ProbeKegeln })));
const IceClash = lazy(() => import('./ice-clash/IceClash'));
/* `lazy`: three.js und der Regelkern gehoeren nur zu dieser Seite (docs/SCHUHKARTON.md). */
const Schuhkarton = lazy(() => import('./schuhkarton/Schuhkarton'));
/* `lazy`: Das Modul mit allen Karten braucht nur, wer Tabro an einem Handy spielt (docs/TABRO.md). */
const TabroGeraetSeite = lazy(() => import('./minispiele/tabro/GeraetSeite'));
const BroRemote = lazy(() => import('./broremote/BroRemote').then(m => ({ default: m.BroRemote })));

const SchwimmenProbe = lazy(() => import('./minispiele/schwimmen/Schwimmen'));
const werkzeug = devCup ? (
  <CupDev />
) : import.meta.env.DEV && istProbe('schwimmen') ? <SchwimmenProbe name="Du" schliessen={() => location.assign('/?dev=hub&tab=spiele')} /> : devWuerfelglanz ? <ProbeWuerfelglanz /> : devBock ? <ProbeBock /> : devStart ? (
  <ProbeStart />
) : devHub ? (
  <ProbeHub />
) : probeTafelrundeNeu ? (
  <ProbeTafelrundeNeu />
) : probeKart ? (
  <ProbeKart />
) : probeKartBaukasten ? (
  <ProbeKartBaukasten />
) : probeAllein ? (
  <ProbeAllein onZurueck={() => location.assign('/')} />
) : probeZeitfahren ? (
  <ProbeZeitfahren onZurueck={() => location.assign('/')} start={new URLSearchParams(location.search).get('strecke')} />
) : probeBroLegends ? (
  <ProbeBroLegends />
) : probeGolfNeu ? (
  <ProbeGolfNeu />
) : probeGolfNeuUi ? (
  <ProbeGolfNeuUi />
) : probeBrosiedler ? (
  <ProbeBrosiedler />
) : probeKegeln ? (
  <ProbeKegeln />
) : probeBroChess ? (
  <ProbeBroChess />
) : probeBroBluff ? (
  <ProbeBroBluff />
) : probeTabro ? (
  <ProbeTabro />
) : probeDreckBro ? (
  <ProbeDreckBro />
) : probeManufaktur ? (
  <ProbeManufaktur />
) : probeFlyingbro ? (
  <ProbeFlyingbro />
) : devAvatar ? (
  <AvatarAligner />
) : devChest ? (
  <ChestAligner />
) : devWerkstatt ? (
  /* Mit Wollmütze, weil die Strecke genau dafür da ist: die Figur samt
     Zubehör ansehen, ohne sich anzumelden. Ohne sie prüft man hier nur den
     nackten Pinguin und hält die Mütze für kaputt. */
  <Avatarwerkstatt
    getragen={{ hut: 'hut-wollmuetze' }}
    onClose={() => window.history.back()}
  />
) : devRunner ? (
  <Runner />
) : devTruhe ? (
  <ProbeTruhen />
) : null;

createRoot(root).render(
  <StrictMode>
    <Schirmschutz>
    {/* Vor allem, was die Webseite zeigt — nur nicht vor den Werkzeugen und Proben. */}
    {werkzeug ? (
      <Suspense fallback={<p className="muted">Werkzeug wird geladen…</p>}>{werkzeug}</Suspense>
    ) : (
    <Altersabfrage>
    {window.location.pathname === '/tanks-online' ? (<Suspense fallback={<p>{tf('app.laedtSpiel', { spiel: 'BroTanks Online' })}</p>}><TanksOnline /></Suspense>) : window.location.pathname === '/ice-clash' ? (<Suspense fallback={<p>{t('app.laedtEisscholle')}</p>}><IceClash /></Suspense>) : window.location.pathname === '/schuhkarton' ? (<Suspense fallback={<p>{tf('app.laedtSpiel', { spiel: t('schuhkarton.titel') })}</p>}><Schuhkarton /></Suspense>) : /^\/tabro\/?$/.test(window.location.pathname) ? (<Suspense fallback={<p>{tf('app.laedtSpiel', { spiel: t('game.tabro') })}</p>}><TabroGeraetSeite /></Suspense>) : window.location.pathname === '/broremote' ? (
      <Suspense fallback={<p className="muted">{tf('app.laedtSpiel', { spiel: 'BroRemote' })}</p>}><BroRemote /></Suspense>
    ) : (
      <>
        <App />
        <FeedbackWidget />
        <EinwilligungsBanner />
      </>
    )}
    </Altersabfrage>
    )}
    </Schirmschutz>
  </StrictMode>,
);

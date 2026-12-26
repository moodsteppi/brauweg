// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/haupt.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Göttingen Raid – Lauf-Prototyp: Stadt streamen, Bro laufen lassen, Schulterkamera.
import { Fortschritt, Vorfahrt } from './kachelladen.ts';
import { STUFEN, stufeCss, mitStufe } from '../../../raid-kern/src/seltenheit.ts';
import { Schadenszahlen } from './schadenszahlen.ts';
import { Granaten } from './granaten.ts';
import { gaenseliesel } from './gaenseliesel.ts';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { ladebildStarten } from './ladebild.ts';
import { weltAus } from '../../../raid-kern/src/weltLaden.ts';
import type { Stufe } from '../../../raid-kern/src/stufen.ts';
import { bewegen, neuerKoerper } from '../../../raid-kern/src/bewegung.ts';
import { SPIELGEBIET, type Gelaende } from '../../../raid-kern/src/welt.ts';
import { Raum, warteEcken, START_STANDARD } from '../../../raid-kern/src/raum.ts';
import { SCHREI_WEITE } from '../../../raid-kern/src/zombies.ts';
import { Wegenetz, type Strasse } from '../../../raid-kern/src/wegnetz.ts';
import { BIT, TAKT, luftAus, TEAMGROESSE, SKINS, type Eingabe as Eingabe_, type Modus } from '../../../raid-kern/src/protokoll.ts';
import { OfflineSitzung, OnlineSitzung, type Sitzung } from './netz.ts';
import { grkPuffer } from '../../../raid-kern/src/kachelformat.ts';
import { Andere } from './andere.ts';
import { Explosionen, AUTOTEILE } from './explosion.ts';
import { Autos } from './autos.ts';
import { FORMEN, FZ, fahrzeugZeile, fuhrparkAus, schubAus, schubBild, sitzPunkt } from '../../../raid-kern/src/fahrzeuge.ts';
import { Zombies } from './zombies.ts';
import { Dinge } from './dinge.ts';
import { Effekte } from './effekte.ts';
import { klang, motorKlang as fliegerKlang } from './klang.ts';
import { fremdeMotoren, motorKlang, type FremderMotor } from './autobild/motorklang.ts';
import { Rutschbild } from './rutschbild.ts';
import { Tacho } from './autobild/tacho.ts';
import { Pings, teamFarbe } from './pings.ts';
import { ARTEN, DINGE, MOLOTOW_R, BRAND_DAUER, SCHUSS_H, schussUrsprung, kugelWeg, aufheben, dingZeile, waffenWert, artInHand, inHand, zahlVon, vorrat, besteFern, rueckenWaffe, naechsterPlatz, stapelFrei, STAPEL_MAX, type Art, type InventarSicht, type Ort } from '../../../raid-kern/src/kampf.ts';
import { AUSBAU } from '../../../raid-kern/src/versteck.ts';
import { Stadt, FASSADEN_ZEIT, BODEN_NASS, BODEN_REGEN } from './stadt.ts';
import { Hausdetail, type Person } from './hausdetail/index.ts';
import { Geraeusche } from './geraeusche.ts';
import { Baeume } from './baeume.ts';
import { Rasen } from './rasen.ts';
import { Umwelt } from './umwelt/index.ts';
import { bodenDetailEinrichten, bodenPlanen } from './bodendetail.ts';
import { Kulissenautos } from './kulissenautos.ts';
import { Rammbild } from './rammen/rammbild.ts';
import { Truemmer } from './rammen/truemmer.ts';
import { BELICHTUNG_TAG, filmEinlegen, himmelStimmen } from './farbfilm.ts';
import { Wolken } from './wolken.ts';
import { kreuzHalten, kreuzVersatz, kugelZumKreuz, strahlAnFigur, strahlAus, type Strahl } from './zielblick.ts';
import type { Stoerer } from './umwelt/typen.ts';
import { Gluehwuermchen } from './gluehwuermchen.ts';
import { Stimmung } from './stimmung.ts';
import { Wetter } from './wetter.ts';
import { Posenwunsch } from './posenwunsch.ts';
import { LATERNEN, laternenKarte } from './laternen.ts';
import { feuertonnenSetzen } from './feuerstellen.ts';
import { treppenBauen, treppenNaehe } from './treppen.ts';
import { Kisten, KISTEN_HELL } from './kisten.ts';
import { Abwurf } from './abwurf.ts';
import { Flieger } from './flieger.ts';
import { flugLage, ueberGebiet } from '../../../raid-kern/src/flug.ts';
import { Raeder } from './raeder.ts';
import { Aushaenge } from './aushang.ts';
import { KAT } from '../../../raid-kern/src/haeuser.ts';
import { Eingabe as EingabeGeraet, type Steuerung } from './eingabe.ts';
import { Figur } from './figur.ts';
import { Moebelbild } from './moebelbild.ts';
import { Rundebild } from './rundebild.ts';
import { handy, RANG } from './tafelreihe.ts';
import { AmBoden } from './amboden.ts';
import { Versteckbild } from './versteckbild.ts';
import { Strassennamen } from './strassennamen.ts';
import { Nachbild as Verdeckung } from '../grafik/nachbild.ts';
import { Schatten } from '../grafik/schatten.ts';
import { umgebungsbild } from '../grafik/relief.ts';
import { menueBauen } from './menue.ts';
import { lagermenueBauen } from './lagermenue.ts';
import { startmenue, regelwerkOeffnen } from './startmenue.ts';
import { Einblenden } from './einblenden.ts';
import { Anzeige, setzeHtml, setzeText, setzeStil, feuerKnopf as feuerKnopfZeigen, wurfKnopf, tasteZeichen, feuerArt } from './anzeige.ts';

const params = new URLSearchParams(location.search);
const HANDY = params.has('handy') || (matchMedia('(pointer: coarse)').matches && !params.has('pc'));
const SCHATTEN_VOLL = new URLSearchParams(location.search).has('schattenvoll');
/** 20.12. (Robin: „in der App noch schlimmer“): PC mit Onboard-Grafik (Intel UHD/Iris, AMD Radeon(TM) Graphics – Laptops; der
 *  Windows-Client läuft dort oft auf der Onboard-Karte) startet gleich mit mittleren Werten statt erst über die dynamische Auflösung
 *  herunterzuregeln. ?onboard erzwingt, ?starkegpu verhindert es. */
const GPU_NAME = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return s;
  } catch { return ''; }
})();
const ONBOARD = !HANDY && (params.has('onboard')
  || (/Intel|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics|Microsoft Basic|SwiftShader|llvmpipe/i.test(GPU_NAME) && !/NVIDIA|GeForce|Intel.*Arc|Radeon RX|Radeon Pro/i.test(GPU_NAME)));
const stufe = HANDY ? { radius: 450, fein: 180, schatten: 1024, pixel: Math.min(devicePixelRatio, 1.5) }
  : ONBOARD ? { radius: 650, fein: 260, schatten: 2048, pixel: Math.min(devicePixelRatio, 1.25) }
  : { radius: 900, fein: 320, schatten: 4096, pixel: Math.min(devicePixelRatio, 2) };
console.log(`[grafik] ${GPU_NAME || '?'} → ${HANDY ? 'handy' : ONBOARD ? 'onboard' : 'pc'}`);

const hud = document.getElementById('hud')!;
const ortAnzeige = document.getElementById('ort')!;
const melde = (t: string) => { setzeText(hud, t); }; // 23.12.: nur bei Änderung (lief mehrmals je Sekunde, auch unsichtbar)
if (params.has('technik')) document.body.classList.add('technik');
addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); if (!e.repeat) document.body.classList.toggle('technik'); } });

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('aufnahme') });
renderer.setPixelRatio(stufe.pixel);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
filmEinlegen(renderer, params, !HANDY && !ONBOARD && !params.has('ohneao'));
// 21.12. (`notizen/neueprogramme.cjs`): three liest beim ersten Gebrauch jedes Programms das Übersetzer-Protokoll
// (getProgramInfoLog) – das wartet, bis ANGLE/FXC fertig ist, auch wenn das Programm im Hintergrund schon bereit gemeldet hat
// (Wahrzeichen-Fassade: 1,2 s Standbild beim Umschalten). Die Prüfung ist nur zum Entwickeln nötig: ?shaderpruefen schaltet sie ein.
renderer.debug.checkShaderErrors = params.has('shaderpruefen');
renderer.toneMappingExposure = BELICHTUNG_TAG;
document.body.prepend(renderer.domElement);

const szene = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 4000);
const schadenszahlen = new Schadenszahlen(document.body);
const granaten = new Granaten((x, y) => weltHoehe(x, y), (x0, y0, x1, y1, z) => welt.strahl(x0, y0, x1, y1, z)); szene.add(granaten.gruppe);
/** Nachbearbeitung (Umgebungsverdeckung, Lichtschein, Farbkorrektur) nur am PC, abschaltbar mit ?ohneao */
// 12.12.: bei Robin (League parallel) blieb die Stadt mit AO ungeladen, ein Testbrowser stürzte mit AO ab – deshalb
// merkt sich das Spiel „ohne AO“, sobald das Laden einmal hängt, und startet dann ohne
const AO_AUS = params.has('ohneao') || localStorage.getItem('raid-ohneao') === '1';
// 20.12.: Onboard-Grafik ohne (zweiter Szenendurchlauf + volles 4×-MSAA-Zwischenbild); im Menü wieder einschaltbar
let verdeckung = !HANDY && !AO_AUS && !ONBOARD ? new Verdeckung(renderer, szene, kamera) : null;
verdeckung?.groesse(innerWidth, innerHeight);
// 12.12. spät (Robin + Tom: „freezed immer mal wieder“, im Flug 7–9 s Standbild): compileAsync übersetzte für die Bildausgabe (sRGB,
// Tonabbildung), gezeichnet wird mit Verdeckung aber ins lineare Zwischenbild – andere Programmschlüssel, also beim ersten echten Bild
// alles noch einmal synchron (30 Programme). Daher jedes Vorab-Übersetzen mit dem Zwischenbild als Ziel.
{
  // Dazu kurz auch Verstecktes sichtbar schalten (Nah-Fassungen von Autos/Figuren, Effekte): compile() nimmt nur Sichtbares,
  // sonst übersetzte der erste Blick aus der Nähe kurz vor der Landung noch einmal (gemessen 363 ms)
  renderer.compileAsync = ((s: THREE.Object3D, c: THREE.Camera, z?: THREE.Scene | null) => {
    const versteckt: THREE.Object3D[] = [];
    s.traverse((o) => { if (!o.visible) { versteckt.push(o); o.visible = true; } });
    const alt = renderer.getRenderTarget();
    if (verdeckung) renderer.setRenderTarget(verdeckung.ziel);
    // 13.12.: Threes eigenes Warten wirft im Zeitgeber („isReady“ von undefined), wenn ein Material inzwischen entsorgt wurde
    // (Effekt endet, Kachel wechselt – auf staging bei langsamem Netz wieder gesehen), und das Versprechen kommt nie.
    // Daher selbst warten: compile() legt die Programme an (KHR_parallel_shader_compile übersetzt im Hintergrund), entsorgte
    // Materialien fallen einfach heraus; spätestens nach 15 s weiter.
    let mats: Set<THREE.Material>;
    try { mats = new Set(renderer.compile(s, c, z ?? null) as unknown as Iterable<THREE.Material>); }
    finally { renderer.setRenderTarget(alt); for (const o of versteckt) o.visible = false; }
    const t0 = performance.now(), parallel = renderer.extensions.has('KHR_parallel_shader_compile');
    return new Promise<THREE.Object3D>((fertig) => {
      const pruefen = () => {
        for (const m of mats) {
          const p = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
          if (!p || p.isReady()) mats.delete(m);
        }
        if (mats.size === 0 || performance.now() - t0 > 15000) fertig(s); else setTimeout(pruefen, 10);
      };
      if (parallel) pruefen(); else setTimeout(pruefen, 10);
    });
  }) as typeof renderer.compileAsync;
}

// 21.12.: Neues erst zeigen, wenn sein Programm übersetzt ist (statt beim ersten Zeichnen darauf zu warten) – siehe einblenden.ts
const einblenden = params.has('aufnahme') ? null : new Einblenden(renderer, szene, kamera, () => (verdeckung ? verdeckung.ziel : null));

// Himmel, Sonne, Dunst
const sky = new Sky(); sky.scale.setScalar(3500); szene.add(sky);
const su = sky.material.uniforms;
su.turbidity.value = 6; su.rayleigh.value = 1.4; su.mieCoefficient.value = 0.006; su.mieDirectionalG.value = 0.85; himmelStimmen(sky, params, !params.has('ohnewolken'));
// 23.12.: Abendrot am Horizont, zur Sonne hin stärker, und ein Rest Nachtblau, damit der Himmel beim Wechsel zu den Sternen nie schwarz ist
su.uGlut = { value: 0 };
sky.material.fragmentShader = 'uniform float uGlut;\n' + sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', `{
  float hoch = max(direction.y, 0.0), seite = dot(normalize(direction.xz + 1e-5), normalize(vSunDirection.xz + 1e-5)) * 0.5 + 0.5;
  float band = exp(-hoch * mix(4.5, 1.5, seite)) * mix(0.3, 1.0, seite * seite);
  vec3 rot = mix(vec3(0.62, 0.2, 0.26), vec3(1.0, 0.4, 0.1), exp(-hoch * 2.6) * seite);
  float l = dot(texColor, vec3(0.25, 0.6, 0.15));
  texColor /= 1.0 + uGlut * l * 0.8;
  texColor = mix(texColor, rot * (0.05 + 2.4 * l / (0.9 + l)), clamp(band * uGlut * 0.92, 0.0, 1.0)) + vec3(0.0035, 0.005, 0.0095);
}
gl_FragColor = vec4( texColor, 1.0 );`);
const sonneRichtung = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(50), THREE.MathUtils.degToRad(40)); // Vormittagssonne aus Südost (Fotos: Rathaus-Ostfront, Junkern-Erker, Aula-Front sonnig); vorher 215 = Nordwest
su.sunPosition.value.copy(sonneRichtung);
const sonne = new THREE.DirectionalLight(0xffeccc, 4.0);
sonne.castShadow = true;
sonne.shadow.mapSize.set(stufe.schatten, stufe.schatten);
sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.6;
const sc = sonne.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.near = 10; sc.far = 900;
szene.add(sonne, sonne.target);
const schatten = new Schatten(renderer, szene, !HANDY && !ONBOARD && !params.has('ohnefernschatten')); // Hauswände im Schattenpass, Fernschatten ab ~80 m (nach `sonne`: Reihenfolge der Lichter zählt)
const wolken = params.has('ohnewolken') ? null : new Wolken(renderer, szene, sonneRichtung, { handy: HANDY, onboard: ONBOARD, schatten: !params.has('ohnewolkenschatten') }); // nach `schatten`: beide greifen in die Lichtschleife
const hemi = new THREE.HemisphereLight(0xeee2cc, 0x7a6650, 1.5); // 19.12. Abend: 1,5 statt 0,8 (Schattenseiten halb so hell wie in den bedeckten Fotos, Johannis 62 gegen ~140). 11.12.: 0,44 liess Schattenseiten fast schwarz (Johannis-Nordwand 30 statt ~130)
// 23.12. (Aufgabe 04b9e20c): Seit dem Umgebungsbild mit Häuserzeile (relief.ts) fehlt den Fassaden Licht von unterhalb des Horizonts –
// der Himmel aus `Sky` war dort hell, Boden und Häuser im neuen Bild sind fast schwarz (Messung Onboard 12 Uhr, Teile einzeln
// abgeschaltet: Markt 167 → 160, Johannis 112 → 102, Weender 110 → 97; die Reliefs unter 1 Punkt). Am PC gleicht nachbild.ts das aus.
// Ohne Nachbearbeitung (Onboard, Handy, ?ohneao) übernimmt das die Bodenfarbe des Himmelslichts: nur diffus, Spiegelungen bleiben wie
// sie sind (Umgebungsbild ×11 machte die Schaufenster milchig), und nachts sinkt sie mit hemi.intensity (rundebild.ts setzt die Farbe nicht)
if (!verdeckung) hemi.groundColor.multiplyScalar(6);
szene.add(hemi);
const nebel = new THREE.FogExp2(0xcdd6de, HANDY ? 0.0016 : 0.0009);
szene.fog = nebel;
szene.environment = umgebungsbild(renderer, sonneRichtung);
szene.environmentIntensity = 0.06;

melde('lädt Göttingen …');
// Ladebildschirm: Fortschritt in Schritten, am Ende wartet er auf die Kacheln um die eigene Figur
const LADEN_HTML = document.getElementById('laden')?.outerHTML ?? '';
const ladeWert = document.getElementById('laden-wert'), ladeWas = document.getElementById('laden-was');
let ladeAnteil = 0.03;
function ladeSchritt(anteil: number, text: string) {
  ladeAnteil = Math.max(ladeAnteil, anteil);
  if (ladeWert) ladeWert.style.width = `${Math.round(ladeAnteil * 100)}%`;
  if (ladeWas) ladeWas.textContent = text;
  ladebild.fortschritt(ladeAnteil);
}
const ladebild = ladebildStarten(HANDY || ONBOARD); // 23.12. (Tom): Szene mit Taschenlampe und wechselnden Tipps, zeichnet in einem eigenen Worker
// Startmenü (Robin 20.12. abends: Solo/Duo/Trio/Squad wählen, BroLegends-Stil): in Broweg online ohne ?modus, sonst nur mit ?menue.
// Es liegt über dem Ladebildschirm – die Stadt lädt dahinter, verbunden wird erst nach der Wahl (unten bei `modus`).
const IM_BROWEG = location.pathname.startsWith('/raid');
const hier = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
// ?online = Spielserver am selben Ort (Test-Dienst), ?server=ws://… = beliebiger Server; in Broweg ist online die Regel (?offline spielt allein)
const serverAdresse = IM_BROWEG && !params.has('offline') ? `${hier}/ws/raid` : params.has('online') ? `${hier}/netz` : params.get('server');
// Gruppe: aus der Lobby (?gruppe=…) oder – direkt geöffnet – eine neue Kennung in die Adresse schreiben;
// wer genau diesen Link öffnet, kommt ins selbe Team (12.12.)
const gruppeAusLink = params.get('gruppe')?.slice(0, 40) || '';
let gruppe = gruppeAusLink;
const eigeneGruppe = !!serverAdresse && !gruppe;
if (eigeneGruppe) {
  gruppe = 'l-' + Math.random().toString(36).slice(2, 10);
  const u = new URL(location.href); u.searchParams.set('gruppe', gruppe); history.replaceState(null, '', u.toString());
}
let regelBild: ((a: Art) => string | null) | undefined;
const regelArgs = { bild: (a: Art) => regelBild?.(a) ?? null };
const vorModus = params.get('modus') ?? localStorage.getItem('raid-modus') ?? 'squad';
// Die Teamgröße wählt man in der Broweg-Lobby im Modus-Blatt (Robin, 20.12.2026: „das extra Menü war dafür
// nicht gedacht“) — sie kommt als ?modus. Das eigene Startmenü bleibt nur zum Ausprobieren über ?menue.
const modusWahlZeigen = params.has('menue');
const modusMenue: Promise<Modus> | null = modusWahlZeigen ? startmenue({
  ...regelArgs, vorwahl: vorModus in TEAMGROESSE ? (vorModus as Modus) : 'squad',
  link: serverAdresse ? (() => { const u = new URL(location.href); for (const k of ['name', 'skin', 'modus']) u.searchParams.delete(k); return u.toString(); })() : null,
  // aus der Lobby: ?gruppe ohne eigene Kennung (l-…), ?n = Gruppengröße
  gruppeLobby: gruppeAusLink && !gruppeAusLink.startsWith('l-') ? Number(params.get('n') ?? 0) : null,
}) : null;

ladeSchritt(0.08, 'Stadtplan wird geladen …');
const [gel, grundPuffer, baeume, strassen, orte, stufen] = await Promise.all([
  fetch('welt/gelaende.json').then((r) => r.json() as Promise<Gelaende>),
  fetch('welt/grundrisse.grk').then(grkPuffer),
  fetch('welt/baeume.json').then((r) => r.json() as Promise<([number, number] | [number, number, number])[]>),
  fetch('welt/strassen.json').then((r) => r.json() as Promise<Strasse[]>),
  fetch('welt/orte.json').then((r) => r.json() as Promise<Ort[]>),
  fetch('welt/stufen.json').then((r) => (r.ok ? (r.json() as Promise<Stufe[]>) : []), () => []),
]);
const { welt, haeuser, hoehe: weltHoehe, draussen: gelaendeHoehe, tonnen, autos: autoPlaetze, kulissenAutos } = weltAus(grundPuffer, gel, stufen, strassen);
const detailNacht = { value: 0 };
const hausdetail = new Hausdetail({
  haeuser, hoehe: gelaendeHoehe, nacht: detailNacht, handy: HANDY, vernagelt: (h) => welt.sperre[h] !== -2,
  tuerKlang: (tx, ty, auf) => klang.haustuer(Math.hypot(tx - kamera.position.x, ty + kamera.position.z), auf),
}); // aufgewertete Häuser um den Brauweg (hausdetail/)
bodenDetailEinrichten(HANDY, params.has('ohnebodendetail')); bodenPlanen(strassen);
let truemmer: Truemmer | undefined; // vor der Stadt bekannt, entsteht nach den Rädern
const stadt = new Stadt(gel, { truemmer: () => truemmer, radius: stufe.radius, fein: stufe.fein, schatten: true, hausdetail, kulisse: new Kulissenautos(kulissenAutos), zugleich: HANDY ? 2 : 3 });
szene.add(stadt.gruppe, hausdetail.gruppe);
// 23.12.: Modelle (.glb) lassen den Kacheln den Vortritt, siehe Vorfahrt in kachelladen.ts. An einer Stelle für alle GLTFLoader: Sie holen ihre
// Dateien über FileLoader. Bis die Nachbarkacheln da sind, lädt ein Modell zur Zeit, danach drei, im Spiel sechs (mehr öffnet der Browser nicht)
let modelleFrei = false; // im Spiel; ladeFertig entsteht erst viel weiter unten
const modellVorfahrt = new Vorfahrt(() => { if (modelleFrei) return 6; const nah = stadt.inSicht(120); return nah.gesamt > 0 && nah.offen === 0 ? 3 : 1; });
{
  const holen = THREE.FileLoader.prototype.load, eigene = `/${params.get('skin') ?? 'kuh'}.glb`;
  THREE.FileLoader.prototype.load = function (url, ok, stand, schief) {
    if (!url.endsWith('.glb')) return holen.call(this, url, ok, stand, schief);
    modellVorfahrt.anstellen(url.includes('zombie.glb') || url.endsWith(eigene), (fertig) => holen.call(this, url, (d) => { fertig(); ok?.(d); }, stand, (e) => { fertig(); schief?.(e); }));
  };
}
// Sommer mit Laub als Standard (Robin 10.12.); ?winter für kahle Bäume wie auf den Dezember-Fotos
const radListe = await fetch('welt/raeder.json').then((r) => (r.ok ? r.json() : [])).catch(() => []) as number[][];
// 13.12.: Fahrradläden (OSM shop=bicycle, ladenSorte 4) – je Wandregal ein Rad parallel zur Wand (Regal bleibt Kollisionskörper)
for (let h = 0; h < haeuser.anzahl; h++) if (haeuser.art[h] === KAT.LADEN && haeuser.sorte?.[h] === 4) {
  for (const k of haeuser.einrichtung(h).kaesten) if (k.art === 'regal') radListe.push([k.x, k.y, haeuser.boden[h], k.ux, k.uy, Math.round(k.x * 7 + k.y * 3) & 7, 0]);
}
const raeder = new Raeder(radListe, HANDY ? 60 : 110, !HANDY);
szene.add(raeder.gruppe);
truemmer = new Truemmer(welt.gegenstaende, weltHoehe, raeder, (p, r, z) => welt.schieben(p, 0, 0, r, z, -1, 0, -2), HANDY); szene.add(truemmer.gruppe);
const baumbild = new Baeume(baeume, weltHoehe, true, HANDY ? 55 : 110, stufe.radius);
szene.add(baumbild.gruppe);
// Grasbüschel und Sträucher in den Grünflächen (Robin 12.12. „Parks sehr low“)
const amWall = treppenNaehe(gel, 1.4);
const ohneGras = (x: number, y: number) => amWall(x, y) || Math.abs(weltHoehe(x, y) - gelaendeHoehe(x, y)) > 0.08 || haeuser.bei(x + 0.4, y) >= 0 || haeuser.bei(x - 0.4, y) >= 0 || haeuser.bei(x, y + 0.4) >= 0 || haeuser.bei(x, y - 0.4) >= 0; // auch auf Freitreppen und in Vorhallen kein Gras
const rasen = new Rasen((x, y) => stadt.klasseBei(x, y), weltHoehe, HANDY, ohneGras, baeume);
szene.add(rasen.gruppe);
// Gebüsch, Tiere und Spuren der Apokalypse (umwelt/)
const umwelt = new Umwelt({
  klasse: (x, y) => stadt.klasseBei(x, y), hoehe: weltHoehe, frei: ohneGras, welt, handy: HANDY, nacht: stadt.nacht, baeume,
  muelleimer: await fetch('welt/muelleimer.json').then((r) => (r.ok ? r.json() : [])).catch(() => []) as number[][],
}, params);
if (umwelt.mitGebuesch) rasen.gehoelzWeg();
szene.add(umwelt.gruppe);
/** Rundenzeit bei Tempo 1 fürs Wetter, null = keine Runde (Warte-Lobby) – für Regen und Glühwürmchen dieselbe */
const wetterZeit = () => (rundebild && !(warteRest > 0) ? rundebild.runde.zeit / rundebild.runde.tempo : null);
// 23.12. (Wunsch Tom): Glühwürmchen in Dämmerung und Nacht über dem Grün (gluehwuermchen.ts), ?ohnegluehwuermchen aus
const gluehwuermchen = params.has('ohnegluehwuermchen') ? null : new Gluehwuermchen({ handy: HANDY, sparsam: HANDY || ONBOARD, klasse: (x, y) => stadt.klasseBei(x, y), hoehe: weltHoehe, imHaus: (x, y) => haeuser.bei(x, y) >= 0, baeume, strassen,
  nacht: stadt.nacht, zeit: wetterZeit, wetter: () => (params.has('ohnewetter') ? null : wetter), ich: () => figur.wurzel.position, andere: () => [andere.orte(), zombies.gezeigte()] });
if (gluehwuermchen) szene.add(gluehwuermchen.punkte);
// Feuer, Rauchsäulen, Bodennebel (stimmung.ts von Codex, 12.12. Nacht): Feuertonnen in den Straßen, brennende Wracks nach Explosionen.
// Vor dem Vorab-Übersetzen dabei, weil die Punktlichter (PC 4, Handy 2) in jeden Programmschlüssel eingehen
treppenBauen(szene, gel, gelaendeHoehe); // Treppen am Stadtwall (Stufen auf dem reinen Gelände; begehbar über weltHoehe)
const stimmung = new Stimmung(HANDY);
stimmung.hoehe = (x, z) => weltHoehe(x, -z);
szene.add(stimmung.gruppe);
const feuertonnen = feuertonnenSetzen(szene, stimmung, tonnen, weltHoehe, HANDY ? 2 : 1);
gaenseliesel(szene, weltHoehe, HANDY);
const namen = new Strassennamen(strassen);
// Aushänge und Wandschriften der Überlebenden (Aufgabe c41607c2): je Kachel ein Mesh, Handy und Onboard sparsamer
const aushaenge = new Aushaenge(stadt.gruppe, { strasse: (x, y) => namen.bei(x, y), imHaus: (x, y) => haeuser.bei(x, y) >= 0, gelaende: gelaendeHoehe }, { handy: HANDY, onboard: ONBOARD, schatten: true });
szene.add(aushaenge.gruppe);

// Runde: online über ?server=ws://…, sonst offline mit Bots (gleiche Simulation wie der Server)
const wege = new Wegenetz(strassen, SPIELGEBIET);
welt.strasseBei = (x, y) => { const k = wege.naechster(x, y); return k >= 0 ? { x: wege.x[k], y: wege.y[k] } : null; };
// Teamgröße (Robin 12.12.: „kommen noch andere Teamgrößen als Squad?“): ?modus=… oder die zuletzt im Menü gewählte; der Server hat je Größe eine Runde
const modus: Modus = modusMenue ? await modusMenue : vorModus in TEAMGROESSE ? (vorModus as Modus) : 'squad';
if (modusMenue) { const u = new URL(location.href); u.searchParams.set('modus', modus); history.replaceState(null, '', u.toString()); } // Neu laden bleibt in der Größe
const skin = params.get('skin') ?? 'kuh';
const name = params.get('name') ?? (IM_BROWEG ? 'Bro' : 'Robin');
const OFFLINE_LOBBY = Number(params.get('lobby') ?? (params.has('aufnahme') || params.has('ohneabsprung') || params.has('frei') ? 0 : 30));
/** 21.12.: Kennung dieses Tabs – überlebt das Neuladen, nicht das Schließen; damit gibt der Server nach einem Abbruch dieselbe Figur zurück */
function platzKennung(): string | undefined {
  try {
    let p = sessionStorage.getItem('raid.platz');
    if (!p) { p = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); sessionStorage.setItem('raid.platz', p); }
    return p;
  } catch { return undefined; }
}
const sitzung: Sitzung = serverAdresse
  ? new OnlineSitzung(serverAdresse, name, skin, modus, gruppe || undefined, platzKennung())
  : new OfflineSitzung((() => {
    const r = new Raum(modus, welt, weltHoehe, wege, undefined, Number(params.get('zombies') ?? 600), orte, haeuser);
    if (!params.has('frei')) r.rundeStarten(Number(params.get('tempo') ?? 1));
    if (params.has('ohneabsprung')) r.absprung = false;
    // 20.12. Warte-Lobby auch allein (Vorladen; J = sofort abspringen); Proben (?aufnahme, ?ohneabsprung) ohne, ?lobby=N stellt die Sekunden
    if (OFFLINE_LOBBY > 0 && r.runde) r.warteStarten(OFFLINE_LOBBY + 600); // läuft bis zum Ende des Ladens, dann auf OFFLINE_LOBBY (ladenPruefen)
    return r;
  })(), name, skin, !params.has('ohnebots'));
// 21.12.: Rundenwechsel sichtbar machen – vorher sprang die Seite ohne Ansage neu, das wirkte wie ein Hänger (Ruckler-Mangel 21.12.).
// Der Ladebildschirm ist nach dem Laden aus dem DOM, deshalb eine Kopie vom Start; zwei Bilder zeichnen lassen, dann neu laden.
function neueRundeLaden(text: string) {
  if (!document.getElementById('laden')) document.body.insertAdjacentHTML('beforeend', LADEN_HTML);
  const was = document.getElementById('laden-was'), wert = document.getElementById('laden-wert'), tipp = document.getElementById('laden-tipp');
  if (was) was.textContent = text;
  if (wert) wert.style.width = '4%';
  if (tipp) tipp.textContent = 'Gleiche Teamgröße, gleiche Gruppe – die Stadt wird frisch aufgebaut.';
  requestAnimationFrame(() => requestAnimationFrame(() => location.reload()));
}
/** 21.12.: Server weg oder Runde voll – sagen, was los ist, statt endlos zu laden oder still einzufrieren */
function hinweisNeuLaden(text: string) {
  if (document.getElementById('getrennt')) return;
  document.exitPointerLock?.();
  const d = document.createElement('div'); d.id = 'getrennt';
  d.innerHTML = `<div><b></b><span>90 Sekunden lang wartet deine Figur mit allem, was sie trägt.</span><button>Neu verbinden</button></div>`;
  d.querySelector('b')!.textContent = text;
  d.querySelector('button')!.onclick = () => location.reload();
  document.body.appendChild(d);
}
if (sitzung instanceof OnlineSitzung) sitzung.aufNeu = () => neueRundeLaden('Neue Runde startet …');
ladeSchritt(0.35, sitzung.online ? 'Verbinde mit dem Server …' : 'Runde wird vorbereitet …');
try { await sitzung.bereit; } catch (e) { hinweisNeuLaden((e as Error).message); await new Promise(() => {}); }
if (sitzung instanceof OnlineSitzung) sitzung.aufAbbruch = (ersetzt) => {
  // in einem anderen Fenster weitergespielt (Tab verdoppelt): nicht zurückholen, sonst werfen sich beide abwechselnd raus
  if (ersetzt) { hinweisNeuLaden('In einem anderen Fenster geöffnet'); return; }
  hinweisNeuLaden('Verbindung verloren');
  // 21.12.: von selbst zurück, sobald der Server wieder antwortet; höchstens 3× in 2 Minuten, danach nur noch per Knopf
  let zuletzt: number[] = [];
  try { zuletzt = (JSON.parse(sessionStorage.getItem('raid.neuverbunden') ?? '[]') as number[]).filter((t) => Date.now() - t < 120000); } catch { /* ohne Speicher: nur Knopf */ return; }
  if (zuletzt.length >= 3) return;
  const versuch = async () => {
    try {
      const da = await fetch(location.href, { method: 'HEAD', cache: 'no-store' });
      if (da.ok) { sessionStorage.setItem('raid.neuverbunden', JSON.stringify([...zuletzt, Date.now()])); location.reload(); return; }
    } catch { /* noch weg */ }
    setTimeout(versuch, 3000);
  };
  setTimeout(versuch, 1500);
};
ladeSchritt(0.45, 'Häuser in der Nähe werden geladen …');
const ich = neuerKoerper(-127, 498, weltHoehe(-127, 498));
if (sitzung instanceof OfflineSitzung) Object.assign(ich, sitzung.raum.teilnehmer.get(sitzung.ichId)!.k);
const figur = new Figur(skin);
szene.add(figur.wurzel);
const andere = new Andere(() => sitzung.ichId, () => sitzung.team);
andere.gezogen = (nr, x, y) => { const d = Math.hypot(x - ich.x, y - ich.y); if (d < 15) klang.ziehen(ARTEN[nr] ?? 'faust', d, pan(x, y)); }; // 20.12.
szene.add(andere.gruppe);
const autos = new Autos(HANDY, stadt.nacht); autos.hoehe = weltHoehe;
szene.add(autos.gruppe);
// alle Autos der Stadt; danach meldet der Server nur, was sich bewegt oder kaputtgeht
autos.stand(fuhrparkAus(autoPlaetze).map(fahrzeugZeile), performance.now());
const tacho = new Tacho();
andere.sitzLage = (id) => autos.sitzLage(id);
andere.fernAb = HANDY ? 20 : 45;
andere.mitMir = (id) => { const mein = ich.fz ?? -1; return mein >= 0 && autos.sitzt.get(id)?.[0] === mein; };
const zombies = new Zombies();
zombies.ansturm = (x, y) => klang.bruellen(Math.hypot(x - ich.x, y - ich.y), pan(x, y));
zombies.feuerAn = (p) => stimmung.feuer(p, 0.55); zombies.feuerWeg = (i) => stimmung.feuerWeg(i); zombies.feuerSetzen = (i, p) => stimmung.feuerSetzen(i, p);
szene.add(zombies.gruppe);
const moebel = new Moebelbild(haeuser, 38, stadt.nacht);
szene.add(moebel.gruppe);
const dinge = new Dinge(HANDY ? 26 : 55, HANDY ? 34 : 70);
dinge.fund = (st, x, y) => klang.fund(st, Math.hypot(x - ich.x, y - ich.y), pan(x, y)); // 19.12.: Fund-Klang nach Seltenheit
dinge.uebersetzen = (o) => renderer.compileAsync(o, kamera, szene);
regelBild = (a) => dinge.bildVon(a, renderer); // Regelwerk: gerenderte Modelle statt Zeichnungen
// 20.12. abends: Regal-/Theken-Funde schweben kaum. Erdgeschoss: 0,1–2,3 m über dem Gelände = auf einem Möbel; sonst Möbelkante ≤ 0,3 m mit
// Oberkante auf Fundhöhe (Radius 0,6 traf 1248 Bodenfunde neben Regalen, 0,3 nur 2 – `notizen/regalzahl.cjs`)
dinge.aufMoebel = (x, y, z) => {
  const h = z - weltHoehe(x, y); if (!((h > 0.1 && h < 2.3) || welt.moebelOben(x, y, 0.3, z - 0.3, 3) > z - 0.1)) return false;
  let best = 0, weit = -1; // Richtung mit dem meisten Platz nach beiden Seiten = längs der Wand
  for (let i = 0; i < 12; i++) { const w = (i / 12) * Math.PI, sx = Math.sin(w) * 0.8, sy = -Math.cos(w) * 0.8, f = Math.min(welt.strahl(x, y, x + sx, y + sy, z + 0.2, -1, true), welt.strahl(x, y, x - sx, y - sy, z + 0.2, -1, true)); if (f > weit + 0.01) { weit = f; best = w; } }
  return best;
};
dinge.setzen(sitzung.dinge);
szene.add(dinge.gruppe);
dinge.alleAnlegen(); // Programme aller Beute-Arten hinter dem Ladebildschirm übersetzen
// Kisten (13.12.): Staub beim Aufklappen über die Einschlag-Wölkchen, Klang dumpf-holzig
const kisten = new Kisten(HANDY, HANDY ? 26 : 55, HANDY ? 34 : 70, (x, y, z) => effekte.staub(x, y, z + 0.1, 5, 0.3),
  (x, y) => klang.kiste(Math.hypot(x - ich.x, y - ich.y)));
dinge.kistenOffen = kisten.neuOffen;
dinge.decke = (x, y, z) => { const h = haeuser.bei(x, y); return h >= 0 && z < haeuser.boden[h] + haeuser.hoehe[h] ? haeuser.boden[h] + haeuser.hoehe[h] : Infinity; };
szene.add(kisten.gruppe);
kisten.fest = welt; kisten.setzen(sitzung.dinge);
// 19.12. Nacht: Versorgungsabwurf am Fallschirm
const abwurf = new Abwurf();
// 21.12.: Flieger zum Absprung, Modell wie beim Abwurf
const flug = sitzung.runde?.flug ?? null, flieger = flug ? new Flieger(flug) : null;
if (flieger) { szene.add(flieger.gruppe); abwurf.modellDa = (v) => flieger.modell(v.clone()); }
abwurf.truhe = () => kisten.truheTeile();
abwurf.offenBei = (x, y) => kisten.offenBei(x, y);
abwurf.flugKlang = (bis, nah, pan) => klang.flugzeug(bis, nah, pan);
abwurf.hoerer = () => ({ x: ich.x, y: ich.y, z: ich.z, gier: blick.gier });
// wer später dazukommt, sieht gerade fallende Abwürfe (Willkommen bringt sie mit)
for (const [x, y, z, dauer, vergangen, dreh] of sitzung.runde?.abwuerfe ?? []) abwurf.start(x, y, z, dauer, dreh, vergangen);
abwurf.landeKlang = (x, y) => klang.abwurfLandet(Math.hypot(x - ich.x, y - ich.y));
abwurf.staub = (x, y, z) => effekte.staub(x, y, z + 0.1, 14, 0.7, 0.5);
szene.add(abwurf.gruppe);
const effekte = new Effekte();
effekte.hoehe = (x, y) => weltHoehe(x, y);
effekte.kamera = kamera;
zombies.boden = (x, y) => weltHoehe(x, y);
zombies.haeuser = haeuser; // 23.12.: Tote liegen auf Möbeln statt durch sie hindurch (zombies.liegePlatz/untergrund)
zombies.aufschlag = (x, y, z, g) => { effekte.staub(x, y, z + 0.05, 3, 0.22 * g, 0.22); effekte.fleck(x, y, weltHoehe(x, y), 1.7 * g, 0.15); }; // Lache läuft unter der Brust aus
Figur.aufschlag = (p) => effekte.staub(p.x, -p.z, p.y + 0.08, 4, 0.26, 0.26);
Figur.boden = (x, y) => weltHoehe(x, y); // Tote folgen Hang und Stufen, statt eben auf Fußhöhe darin zu stecken
effekte.aufschlag = (x, y, staerke, art) => klang.huelse(Math.hypot(x - ich.x, y - ich.y), pan(x, y), staerke, art);
effekte.magAufschlag = (x, y, staerke) => klang.magazin(Math.hypot(x - ich.x, y - ich.y), pan(x, y), staerke);
szene.add(effekte.gruppe);
// 12.12. spät: Explosionen (Modul von Codex, explosion.ts) – Feuerball, Rauch, Trümmer, Lichtblitz; Auslöser: Autos (Server 'bumm')
const BLAEH_TEILE = [0x7d8a3a, 0x5c6b2a, 0x9aa55a, 0x4a3a2a, 0x6e2a22].map((c) => new THREE.Color(c));
/** 19.12. Abend: Staub und Pflastersplitter beim Stampfen des Riesen */
const STAUB_TEILE = [0x9a8f80, 0x7d7468, 0xb4aa98, 0x5e574e].map((c) => new THREE.Color(c));
const explosionen = new Explosionen();
if (HANDY) explosionen.dichte = 0.5;
explosionen.hoehe = (x, z) => weltHoehe(x, -z);
szene.add(explosionen.gruppe);
// Handy: kein zweites Punktlicht (jedes Licht kostet auf jedem Pixel jedes beleuchteten Materials, auch mit Stärke 0) – der
// Feuerball leuchtet selbst
if (HANDY) { const l: THREE.Object3D[] = []; explosionen.gruppe.traverse((o) => { if ((o as THREE.PointLight).isPointLight) l.push(o); }); for (const o of l) o.removeFromParent(); }
let explosionWarm = false;
const rundebild = sitzung.runde ? new Rundebild(sitzung.runde, { renderer, szene, sonne, hemi, himmel: su, himmelMesh: sky, sonneRichtung, nacht: stadt.nacht, fog: nebel }, wege, weltHoehe, HANDY) : null;
/** Raid verlassen: in Broweg zurück in die Lobby, in der Werkstatt neu laden */
function zurLobby() { if (sitzung instanceof OnlineSitzung) sitzung.tschuess(); if (IM_BROWEG) location.href = '/'; else location.reload(); }
if (rundebild) { rundebild.verlassen = zurLobby; szene.add(rundebild.gruppe); rundebild.meinName = name; rundebild.meinTeam = sitzung.team; rundebild.online = sitzung.online; rundebild.neuLaden = () => neueRundeLaden('Neue Runde wird vorbereitet …');
  // 21.12.: in eine schon beendete Runde geraten (Wartezeit bis zur nächsten) → gleich die Wertung mit Countdown zeigen
  if (sitzung.runde?.ende) rundebild.ereignis(['ende', JSON.stringify(sitzung.runde.ende)], sitzung.ichId, () => '');
  rundebild.kofferKlang = (art) => { if (art === 'da') klang.kofferDa(); else if (art === 'meins') klang.kofferMeins(); else if (art === 'fremd') klang.kofferFremd(); else klang.kofferFaellt(); };
}
/** wer lebt (für Zuschauen und Karte): id → [x, y, team] */
const lebende = new Map<number, [number, number]>();
let binRaus = false;
const el = (id: string) => document.getElementById(id)!;

/** Teamleiste: Mitspieler (auch Bots im eigenen Team) mit Name und Leben; tot = „†“, gerettet = „raus“. Nur bei Änderung neu schreiben. */
let teamText = '';
/** 21.12.: Zustand der Kollegen für die Teamkarte im Esc-Menü (tot/gerettet) */
const teamZustand = new Map<number, 'tot' | 'raus'>();
function teamZeigen(zeilen: readonly (readonly number[])[]) {
  const teil: string[] = [];
  for (const z of zeilen) {
    if (z[0] === sitzung.ichId) continue;
    const s = sitzung.steckbriefe.get(z[0]);
    if (!s || s.team !== sitzung.team) continue;
    const tot = !!(z[8] & 16), unten = !!(z[8] & BIT.UNTEN), raus = !!(z[8] & 32), l = Math.max(0, Math.min(100, Math.round(z[9])));
    if (raus) teamZustand.set(z[0], 'raus'); else if (tot) teamZustand.set(z[0], 'tot'); else teamZustand.delete(z[0]);
    const name = s.name.replace(/[<>&"]/g, '') + (s.bot && !/^bot\b/i.test(s.name) ? ' (Bot)' : '');
    const farbe = l > 50 ? '#6fd36f' : l > 25 ? '#e6c84a' : '#e05050';
    const sch = unten ? 0 : Math.max(0, Math.min(100, Math.round(z[11] ?? 0))); // 20.12.: Schild (12. Feld)
    teil.push(`<div class="tm${tot || raus ? ' weg' : unten ? ' unten' : ''}"><b>${name}</b>${tot ? '†' : raus ? 'raus' : `${unten ? '<em>am Boden</em>' : ''}<i><s style="width:${l}%;background:${unten ? '#ff5040' : farbe}"></s>${sch ? `<u style="width:${sch}%"></u>` : ''}</i>`}${rundebild ? `<span>${TOTENKOPF}${s.kills ?? 0}</span>` : ''}</div>`);
  }
  const neu = teil.join('');
  if (neu !== teamText) { teamText = neu; el('team').innerHTML = neu; }
}
const amBoden = new AmBoden(sitzung, () => ({ x: ich.x, y: ich.y, z: ich.z }));
// Wetter: trocken ist es unter dem Dach eines Hauses; Feld von 1 m, ein halber Meter über den Rand zählt mit (Dachüberstand, Vordach)
const wetter = new Wetter(szene, { handy: HANDY, sparsam: HANDY || ONBOARD, runde: sitzung.runde, stimmung, wolken, dach: (x, z) => {
  for (const [a, b] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) if (haeuser.bei(x + a, -z + b) >= 0) return welt.dachBei(x + a, -z + b)?.h ?? weltHoehe(x, -z) + 6;
  return -1e4;
} }, params);
const versteck = rundebild ? new Versteckbild(haeuser, welt, () => sitzung.team, el('versteck')) : null;
if (versteck) szene.add(versteck.gruppe);
// Ausbau: Knopf im Lagermenü. Ziffern wechseln auch dort die Plätze (Tom, 22.12.: „im Versteck kann man nicht wechseln“)
let bauWahl = 0, bauZeit = 0;
// Ausbau antippen (Handy) oder anklicken
const bauTippen = (e: Event) => {
  if ((e.target as HTMLElement).closest('[data-lagermenue]')) { e.preventDefault(); e.stopPropagation(); rucksack.umschalten(true); }
};
el('versteck').addEventListener('touchstart', bauTippen, { passive: false });
el('versteck').addEventListener('mousedown', bauTippen);
/** 23.12.: Zahlen zu Leben/Schild/Munition, Handy-Zeichen, Tafel am Boden (anzeige.ts) */
const anzeige = new Anzeige();
const anz = { name: el('waffe-name'), muni: el('waffe-muni'), taschen: el('taschen'), hinweis: el('hinweis'), meldung: el('meldung'), balken: el('balken'), balkenWert: el('balken').firstElementChild as HTMLElement, kreuz: el('trefferkreuz') };
let inv: InventarSicht | null = null;
// 20.12. abends: Lagermenü statt Rucksack-Liste (Robin: „das Lagermenü … wie BroLegends“)
let versteckKlick = 0, lagerKlick = 0;
let ablegen: Eingabe_['ablegen'], umsetzen: Eingabe_['umsetzen'], lagern: Eingabe_['lagern'], platzKlick = 0, platzKlickZeit = 0, ablegenNr = Date.now() % 1e9; // Startwert je Seite anders: nach dem Wiederkommen gilt sonst die alte Nr. noch
const rucksack = lagermenueBauen({
  taschen: el('taschen'), flaeche: renderer.domElement, bild: (a) => dinge.bildVon(a, renderer),
  versteck: () => ({ drin: !!versteck?.drin, zeile: versteck?.eigeneZeile ?? null }),
  bauen: (nr) => { bauWahl = nr; bauZeit = 0.25; },
  einlagern: () => { versteckKlick = 0.2; },
  holen: () => { lagerKlick = 0.2; },
  ablegen: (art, n, platz) => { ablegen = [++ablegenNr, ARTEN.indexOf(art), n, platz]; },
  umsetzen: (von, nach) => { umsetzen = [++ablegenNr, von, nach]; },
  waehlen: (platz) => { platzKlick = platz + 1; platzKlickZeit = 0.2; },
  lagern: (holen, art, n, feld, platz) => { lagern = [++ablegenNr, holen ? 1 : 0, ARTEN.indexOf(art), n, feld, platz]; },
});
let fortschritt: { dauer: number; rest: number } | null = null;
let meldungZeit = 0;
/** 20.12. (BR wie Fortnite): Abschuss-Feld oben rechts unter der Karte – höchstens 5 Zeilen, jede 6 s sichtbar, dann ausblenden */
const feldEl = document.createElement('div'); feldEl.id = 'feld'; document.body.appendChild(feldEl);
const lebendEl = document.createElement('div'); lebendEl.id = 'lebend'; document.body.appendChild(lebendEl);
/** 22.12.: Kills dieser Runde, der Server zählt (stimmt auch nach dem Neuladen); Team = alle Kollegen zusammen */
const killsVon = (id: number) => sitzung.steckbriefe.get(id)?.kills ?? 0;
const imTeam = () => { for (const s of sitzung.steckbriefe.values()) if (s.team === sitzung.team && s.id !== sitzung.ichId) return true; return false; };
const teamKills = () => { let n = 0; for (const s of sitzung.steckbriefe.values()) if (s.team === sitzung.team) n += s.kills ?? 0; return n; };
const TOTENKOPF = '<svg class="tk" viewBox="0 0 16 16"><path d="M8 1a6 6 0 0 0-6 6c0 2 1 3.600 2.500 4.500V14a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1v-2.500C13 10.600 14 9 14 7a6 6 0 0 0-6-6zM5.700 8.700a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zm4.600 0a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3z"/></svg>';
const streuEl = document.createElement('div'); streuEl.id = 'streu'; streuEl.innerHTML = '<i></i><i></i><i></i><i></i>'; document.body.appendChild(streuEl);
const erledigtEl = document.createElement('div'); erledigtEl.id = 'erledigt'; el('mitte-unten').prepend(erledigtEl); // 23.12.: in der Spalte über dem Hinweis statt darauf
erledigtEl.addEventListener('animationend', () => erledigtEl.classList.remove('an'));
// Namen kommen von den Spielern selbst: vor innerHTML maskieren
const feldName = (id: number) => id === sitzung.ichId ? 'Du' : (sitzung.steckbriefe.get(id)?.name ?? '?').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function feldEintrag(html: string, klasse = '') {
  const d = document.createElement('div'); d.innerHTML = html; if (klasse) d.className = klasse;
  feldEl.appendChild(d);
  while (feldEl.children.length > 5) feldEl.firstChild!.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, 6000);
}
function feldMelden(opfer: number, von: number, waffe?: number) {
  if (warteRest > 0) return; // 20.12.: in der Warte-Lobby zählt kein Tod (man ist in 2 s zurück) – Feed bleibt leer
  const ich = sitzung.ichId, o = feldName(opfer);
  if (von === -1) { feldEintrag(`${o} ${opfer === ich ? 'wurdest' : 'wurde'} von Zombies erwischt`, opfer === ich ? 'ich' : ''); return; }
  const w = waffe !== undefined && waffe >= 0 && ARTEN[waffe] ? ` <b>${DINGE[ARTEN[waffe]].name}</b>` : '';
  feldEintrag(`${feldName(von)} ${von === ich ? 'hast' : 'hat'} ${opfer === ich ? 'dich' : o} erledigt${w ? ' ·' + w : ''}`, opfer === ich ? 'ich' : von === ich ? 'gut' : '');
}
function melden(text: string, warnung = false, dran = false) {
  if (handy.tafeln && !dran) return handy.tafeln.melden(anz.meldung, text, warnung ? RANG.wichtig : RANG.info, warnung ? 3.5 : 1.8, () => melden(text, warnung, true)); // Handy: eine Tafel nach der anderen (tafelreihe.ts)
  anz.meldung.textContent = text; anz.meldung.classList.toggle('warnung', warnung); anz.meldung.style.opacity = '1'; meldungZeit = warnung ? 3.5 : 1.8; }
// Direkt geöffnet: einmal sagen, dass der Link Freunde ins eigene Team holt (länger stehen lassen)
if (eigeneGruppe) setTimeout(() => { melden('Link aus der Adresszeile teilen – wer ihn öffnet, kommt in dein Team'); meldungZeit = 6; }, 4000);
// Hotbar (Robin 13.12.: „eine Hotbar mit Items und Waffen, die man dabei hat“): 1 Nahkampf, 2–6 frei belegt wie in Fortnite (22.12.).
// Bildchen = das echte Beute-Modell (dinge.bildVon), angeklickt/angetippt wählt den Platz wie die Zifferntaste.
const hotbarEl = el('hotbar');
const hotbarPlaetze = [1, 2, 3, 4, 5, 6].map((nr) => {
  const d = document.createElement('div'); d.className = 'platz'; d.dataset.platz = String(nr);
  d.innerHTML = `<span class="nr">${nr}</span><img alt=""><span class="leer">–</span><span class="zahl"></span><span class="lauf"></span>`;
  hotbarEl.appendChild(d);
  // Rechtsklick oder am Handy 0,6 s halten legt den Inhalt des Platzes ab (22.12.)
  let halten = 0;
  const tipp = (e: Event) => { e.preventDefault(); e.stopPropagation(); if ((e as MouseEvent).button === 2) platzAblegen(nr); else eingabe.platzTipp = nr; };
  d.addEventListener('touchstart', (e) => { tipp(e); clearTimeout(halten); halten = window.setTimeout(() => platzAblegen(nr), 600); }, { passive: false }); d.addEventListener('mousedown', tipp); d.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const art of ['touchend', 'touchcancel'] as const) d.addEventListener(art, () => clearTimeout(halten));
  return { d, img: d.querySelector('img')!, leer: d.querySelector<HTMLElement>('.leer')!, zahl: d.querySelector<HTMLElement>('.zahl')!, lauf: d.querySelector<HTMLElement>('.lauf')!, art: '' as string, stand: -1 };
});
/** Inhalt eines Hotbar-Platzes vor die Füße legen (ganzer Stapel) */
function platzAblegen(nr: number) {
  if (!inv || document.getElementById('menue')?.classList.contains('offen')) return;
  const p = nr > 1 ? inv.plaetze[nr - 2] : null;
  if (p) ablegen = [++ablegenNr, ARTEN.indexOf(p.art), p.n, nr - 1]; else if (nr === 1 && inv.nah !== 'faust') ablegen = [++ablegenNr, ARTEN.indexOf(inv.nah), 1];
}
// T = was in der Hand liegt ablegen
addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.repeat && inv && !(e.target instanceof HTMLInputElement)) platzAblegen(inv.aktiv + 1); });
const hotbarName = document.createElement('div'); hotbarName.className = 'name'; hotbarEl.appendChild(hotbarName);
let hotbarAlt: { art: Art | null; n: number }[] | null = null;
let altSchild = 0;
function hotbarZeigen(i: InventarSicht) {
  // 20.12.: Schild-Balken (Schutzweste)
  { const s = i.schild ?? 0; anzeige.schild(s);
    if (s > altSchild + 20) klang.schildAn(); else if (s <= 0 && altSchild > 0) klang.schildBricht();
    altSchild = s; figur.weste(s > 0); }
  // je Platz: Art, Anzahl; ein neuer oder gewachsener Platz blinkt kurz
  const inhalt: { art: Art | null; zahl: string; n: number; st: number }[] = [{ art: i.nah, zahl: '', n: 1, st: i.nah === 'faust' ? 0 : i.nahStufe }, ...i.plaetze.map((p) => !p ? { art: null, zahl: '', n: 0, st: 0 }
    : DINGE[p.art].typ === 'fern' ? { art: p.art, zahl: `${p.magazin}<small>/${vorrat(i, p.art)}</small>`, n: 1, st: p.stufe } : { art: p.art, zahl: String(p.n), n: p.n, st: 0 })];
  inhalt.forEach(({ art, zahl, n, st }, k) => {
    const p = hotbarPlaetze[k], alt = hotbarAlt?.[k];
    if (alt && art && art !== 'faust' && (alt.art !== art ? !hotbarAlt!.some((q) => q.art === art && q.n === n) : n > alt.n)) { p.d.classList.remove('neu'); void p.d.offsetWidth; p.d.classList.add('neu'); }
    if (art && (p.art !== art || p.stand !== dinge.bilderStand)) {
      p.art = art; p.stand = dinge.bilderStand;
      if (art === 'faust') { p.img.removeAttribute('src'); p.leer.textContent = '✊'; p.leer.style.color = '#fffc'; }
      else { p.img.src = dinge.bildVon(art, renderer); p.leer.textContent = ''; }
    } else if (!art && p.art) { p.art = ''; p.img.removeAttribute('src'); p.leer.textContent = '–'; p.leer.style.color = ''; }
    p.img.style.display = p.img.getAttribute('src') ? '' : 'none';
    setzeHtml(p.zahl, zahl);
    p.d.classList.toggle('aktiv', i.aktiv === k);
    p.d.classList.toggle('nichts', !art);
    // 19.12.: Waffenplätze unten mit einem Balken in der Farbe ihrer Seltenheit (gewöhnlich: keiner)
    p.d.style.boxShadow = st > 0 ? `inset 0 -4px 0 ${stufeCss(st)}, 0 0 ${4 + st * 3}px ${stufeCss(st)}88` : '';
  });
  hotbarAlt = inhalt;
  const art = artInHand(i), wst = i.heilen > 0 ? 0 : inhalt[i.aktiv].st;
  hotbarName.textContent = i.heilen > 0 && i.heilArt ? { verband: 'Verband anlegen …', medkit: 'Erste Hilfe …', weste: 'Weste anlegen …' }[i.heilArt] : (wst > 0 ? STUFEN[wst].name + ' ' : '') + DINGE[art].name;
  hotbarName.style.color = wst > 0 ? stufeCss(wst) : '';
}
const feuerKnopf = document.querySelector<HTMLElement>('[data-knopf="schiessen"]');
const granatKnopf = document.querySelector<HTMLElement>('[data-knopf="werfen"]');
/** 19.12. Abend: Fundkarte wie im Battle Royale – neue Waffe ab Selten: Stufe, Name und zwei Werte mittig unten, 1,8 s, springt auf */
const fundKarte = (() => {
  const d = document.createElement('div'); d.id = 'fundkarte';
  // 23.12.: steht in einer Mittelspalte (wie „Erledigt“) – so überdeckt sie weder Banner noch Hinweis
  d.style.cssText = 'transform:scale(.6);opacity:0;pointer-events:none;z-index:30;' +
    'padding:8px 22px 9px;border-radius:10px;text-align:center;font:600 13px/1.25 system-ui,sans-serif;color:#fff;' +
    'transition:transform .22s cubic-bezier(.2,1.6,.4,1),opacity .2s;text-shadow:0 1px 2px #000a;min-width:190px';
  // Handy: oben unter Uhr und Zone (unten ragt die volle Leiste in die Mitte)
  if (HANDY) (document.getElementById('mitte-oben') ?? document.body).append(d); else (document.getElementById('mitte-unten') ?? document.body).prepend(d);
  return d;
})();
let fundKarteAus = 0;
function fundZeigen(art: Art, stufe: number, dran = false) {
  const w = DINGE[art].waffe; if (!w) return;
  if (handy.tafeln && !dran && !document.body.classList.contains('anzeige-warm')) return handy.tafeln.melden(fundKarte, `${art}${stufe}`, RANG.info, 1.8, () => fundZeigen(art, stufe, true));
  const m = mitStufe(w, stufe), c = stufeCss(stufe);
  // 23.12.: dunkle Tafel, Seltenheit als farbiger Rand und Schein (weiße Schrift auf heller Stufenfarbe war unter 4,5:1)
  fundKarte.style.background = 'linear-gradient(180deg, #2a2236f5, #120f19f5)';
  fundKarte.style.boxShadow = `0 0 ${10 + stufe * 6}px ${c}, inset 0 4px 0 ${c}, inset 0 0 0 2px ${c}`;
  const werte = DINGE[art].typ === 'fern' ? `Schaden ${Math.round(m.schaden * m.kugeln)} · Magazin ${m.magazin}` : `Schaden ${Math.round(m.schaden)}`;
  fundKarte.innerHTML = `<div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase">${STUFEN[stufe].name}</div>` +
    `<div style="font-size:21px;font-weight:800;margin:1px 0 2px">${DINGE[art].name}</div><div style="font-size:13px;color:#ddd4c4">${werte}</div>`;
  fundKarte.style.transition = 'none'; fundKarte.style.transform = 'scale(.6)'; fundKarte.style.opacity = '0';
  void fundKarte.offsetWidth;
  fundKarte.style.transition = ''; fundKarte.style.transform = 'none'; fundKarte.style.opacity = '1';
  clearTimeout(fundKarteAus);
  fundKarteAus = window.setTimeout(() => { fundKarte.style.opacity = '0'; fundKarte.style.transform = 'scale(.95)'; }, 1800);
}
/** 19.12. Abend: Lebensbalken des Riesen wie ein Boss im Battle Royale – oben mittig, sobald er näher als 45 m ist */
const bossBalken = (() => {
  const d = document.createElement('div');
  d.id = 'riese'; // 23.12.: in der Spalte Mitte oben (lag fest auf Banner und Meldung), Gestaltung in index.html
  d.innerHTML = '<b>BAHNHOFSRIESE</b><div><i></i></div>';
  el('zone').after(d); return d;
})();
const bossFuellung = bossBalken.lastElementChild!.firstElementChild as HTMLElement;
function bossAktualisieren() {
  const b = zombies.boss, an = !!b && performance.now() - b.zeit < 1500 && Math.hypot(b.x - ich.x, b.y - ich.y) < 45 && meinLeben > 0;
  setzeStil(bossBalken, 'display', an ? 'block' : 'none');
  if (an) { setzeStil(bossFuellung, 'width', `${b!.pct}%`); bossFuellung.classList.toggle('halb', b!.pct < 50); }
}
/** große Meldung mittig (Boss erlegt), 3 s */
const bossSchild = (() => {
  const d = document.createElement('div');
  d.id = 'riesemeldung'; el('banner').before(d); return d; // 23.12.: Spalte Mitte oben
})();
let bossSchildAus = 0;
function bossMeldung(text: string, dran = false) {
  if (handy.tafeln && !dran) return handy.tafeln.melden(bossSchild, text, RANG.wichtig, 3.2, () => bossMeldung(text, true));
  bossSchild.textContent = text; setzeStil(bossSchild, 'display', 'block');
  clearTimeout(bossSchildAus); bossSchildAus = window.setTimeout(() => setzeStil(bossSchild, 'display', 'none'), 3200);
}
function invZeigen(i: InventarSicht) {
  const alt = inv;
  inv = i;
  // neue Waffe aufgenommen (nicht beim ersten Inventar): Fernwaffe oder Nahwaffe ab Selten
  if (alt) {
    const hatte = (p: { art: Art; stufe: number }) => alt.plaetze.some((q) => q?.art === p.art && q.stufe === p.stufe);
    const fund = i.plaetze.find((p) => p && DINGE[p.art].typ === 'fern' && p.stufe >= 2 && !hatte(p));
    if (fund) fundZeigen(fund.art, fund.stufe);
    else if (i.nah !== 'faust' && (i.nah !== alt.nah || i.nahStufe !== alt.nahStufe) && i.nahStufe >= 2) fundZeigen(i.nah, i.nahStufe);
  }
  rucksack.neu(i);
  const art = artInHand(i), typ = DINGE[art].typ;
  setzeText(anz.name, DINGE[art].name);
  // 13.12.: Handy-Feuerknopf sagt, was er tut – mit Machete/Fäusten „Schlagen“
  feuerKnopfZeigen(feuerKnopf, typ); // 23.12.: Zeichen statt Wort, Name bleibt als aria-label
  const granaten = zahlVon(i, 'granate'), molotows = zahlVon(i, 'molotow');
  wurfKnopf(granatKnopf, granaten, molotows, wurfWahl);
  anzeige.muni(typ === 'fern', i.magazin, i.reserve, DINGE[art].waffe?.magazin ?? i.magazin); // 23.12.: knapp/leer farbig
  hotbarZeigen(i);
  setzeHtml(anz.taschen, `🎒 <b>${i.rucksack.length}/${i.platz}</b> · ${i.wert} Punkte${i.marken ? ` · Marken ${i.marken}` : ''}${i.lager ? ` · Lager ${i.lager.length}` : ''} · <span>Bretter <b>${i.bretter}</b></span>`);
  if (handArt && art !== handArt) klang.ziehen(art, 0, 0, i.aktiv ? i.plaetze[i.aktiv - 1]!.stufe : i.nahStufe); // 20.12.: Waffe ziehen; 23.12.: Stufe für den Akzent
  handArt = art;
  figur.waffe(ARTEN.indexOf(art), i.aktiv ? i.plaetze[i.aktiv - 1]!.stufe : i.nahStufe);
  { const r = rueckenWaffe(i); figur.ruecken(r ? ARTEN.indexOf(r.art) : 0, r?.stufe ?? 0); } // 20.12.: Rückenholster
  figur.laedt = i.laden > 0; figur.heilt = i.heilen > 0; figur.geladen1(i.magazin > 0); // 20.12.: Stufe färbt die Waffe; Sprengkopf des Werfers
  const t = i.laden > 0 ? i.laden : i.heilen > 0 ? i.heilen : 0;
  if (t > 0 && !(alt && (alt.laden > 0 || alt.heilen > 0))) { fortschritt = { dauer: t, rest: t }; if (i.laden > 0) { const fehlt = (DINGE[art].waffe?.magazin ?? 6) - i.magazin; klang.nachladen(art, t, fehlt); figur.ladeStart(art, t, fehlt);
    // 20.12.: leeres Magazin fällt aus der Waffe, sobald sie in der Ladehaltung ist
    if (art === 'pistole' || art === 'mp' || art === 'sturm' || art === 'revolver') setTimeout(() => { if (!figur.laedt) return; const p = figur.handLage(new THREE.Vector3()); p.y -= 0.12; effekte.magazinFaellt(p, ich.z, art); }, art === 'revolver' ? t * 110 : Math.min(260, t * 160)); } } // Revolver: Hülsen, sobald die Trommel ganz ausgeschwenkt ist (ladeBild: 9 % der Ladedauer)
  if (t === 0) { if (fortschritt && alt && alt.laden > 0 && fortschritt.rest > 0.15) klang.nachladenAus(); fortschritt = null; }
}
/** Richtung zur Quelle relativ zum Blick: -1 links … 1 rechts */
const geraeusche = new Geraeusche(HANDY);
function pan(x: number, y: number) { const w = Math.atan2(x - ich.x, y - ich.y) - blick.gier; return Math.sin(w); }
function trefferZeigen(todlich: boolean, kopf = false) {
  anz.kreuz.style.color = todlich ? '#ff4040' : kopf ? '#ffd040' : '#fff';
  anz.kreuz.style.transform = kopf ? 'scale(1.6)' : '';
  anz.kreuz.style.transition = 'none'; anz.kreuz.style.opacity = '1';
  requestAnimationFrame(() => { anz.kreuz.style.transition = 'opacity .25s'; anz.kreuz.style.opacity = '0'; });
}
/** 12.12. spät: steht eine Hauswand bis 5,5 m neben der Explosion, platzt dort die Fassade auf (nur Bild – die Wand bleibt,
 *  Brocken fallen, Schadensfleck). Wandrichtung aus zwei Nachbarstrahlen geschätzt. */
/** Einschussloch: endet die Kugel an einer Wand (nicht am Boden), Wandnormale aus zwei parallel versetzten Strahlen */
/** 13.12.: Stoff am Einschlag – im Haus das getroffene Möbel (Quader der Einrichtung, 5 cm Rand), sonst Stein */
const HOLZ_MOEBEL = new Set(['regal', 'tisch', 'stuhl', 'schrank', 'kommode', 'theke', 'schreibtisch', 'bett', 'kueche', 'hocker', 'sofa', 'stange']);
// Löcher nur in geschlossene Körper: Regal, Gondel, Tisch, Stuhl sind seitlich offen, das Loch hinge dort in der Luft
const LOCH_MOEBEL = new Set(['schrank', 'kommode', 'theke', 'kuehl', 'tresor', 'automat', 'kasse', 'kueche', 'vitrine', 'bett', 'sofa', 'fernseher', 'spiegel']);
const GLAS_MOEBEL = new Set(['vitrine', 'kuehl', 'spiegel', 'fernseher']), METALL_MOEBEL = new Set(['tresor', 'automat', 'kasse', 'gondel']);
let moebelLoch: [number, number, number, number, number] | null = null;
function stoffBei(x: number, y: number, z: number): 'stein' | 'metall' | 'holz' | 'glas' {
  moebelLoch = null;
  const h = haeuser.bei(x, y);
  if (h < 0) return 'stein';
  const b = haeuser.boden[h];
  for (const k of haeuser.einrichtung(h).kaesten) {
    const dx = x - k.x, dy = y - k.y, u = dx * k.ux + dy * k.uy, v = -dx * k.uy + dy * k.ux;
    if (Math.abs(u) > k.w / 2 + 0.05 || Math.abs(v) > k.t / 2 + 0.05 || z < b + k.z0 - 0.05 || z > b + k.z0 + k.h + 0.05) continue;
    const stoff = GLAS_MOEBEL.has(k.art) ? 'glas' : METALL_MOEBEL.has(k.art) ? 'metall' : HOLZ_MOEBEL.has(k.art) ? 'holz' : 'stein';
    // Einschussloch auf der nächsten Seitenfläche (13.12.); Treffer auf die Oberseite ohne Loch
    const du = k.w / 2 - Math.abs(u), dv = k.t / 2 - Math.abs(v), dz = b + k.z0 + k.h - z;
    if (LOCH_MOEBEL.has(k.art) && dz > Math.min(du, dv)) {
      if (du < dv) { const sg = Math.sign(u) || 1, nx = k.ux * sg, ny = k.uy * sg; moebelLoch = [x + nx * du, y + ny * du, z, nx, ny]; }
      else { const sg = Math.sign(v) || 1, nx = -k.uy * sg, ny = k.ux * sg; moebelLoch = [x + nx * dv, y + ny * dv, z, nx, ny]; }
    }
    return stoff;
  }
  return 'stein';
}
/** Wand in Richtung w (Daten) bis L Meter: [x, y, Normale x, Normale y, Abstand]; Normale aus drei Strahlen nebeneinander */
/** Kugel endet an einer Figur (Blut kommt über 'treffer') – sonst staubte Stein in der Luft über dem Liegenden */
function figurNah(x: number, y: number, ausser: number) {
  if (ausser !== sitzung.ichId && Math.hypot(ich.x - x, ich.y - y) < 0.8) return true;
  const f = andere.figur(ausser)?.wurzel.position; for (const o of andere.orte()) if (!(f && o.x === f.x && o.y === -f.z) && Math.hypot(o.x - x, o.y - y) < 0.8) return true;
  return false;
}
function wandHinter(x: number, y: number, z: number, w: number, L: number): [number, number, number, number, number] | null {
  const ux = Math.sin(w), uy = Math.cos(w), t = (o: number) => { const ax = x + uy * o, ay = y - ux * o, f = welt.strahl(ax, ay, ax + ux * L, ay + uy * L, z); return f < 1 ? [ax + ux * L * f, ay + uy * L * f, L * f] : null; };
  const m = t(0); if (!m) return null;
  const a = t(-0.15), b = t(0.15); let nx = -ux, ny = -uy;
  if (a && b) { const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty); if (l > 0.01 && l < 1) { nx = ty / l; ny = -tx / l; if (nx * ux + ny * uy > 0) { nx = -nx; ny = -ny; } } }
  return [m[0], m[1], nx, ny, m[2]];
}
function lochAnWand(px: number, py: number, ex: number, ey: number, ez: number, gross: number) {
  if (ez - weltHoehe(ex, ey) < 0.12) return;
  const dx = ex - px, dy = ey - py, l = Math.hypot(dx, dy); if (l < 0.5) return;
  const ux = dx / l, uy = dy / l, qx = -uy, qy = ux;
  const treff = (o: number) => { const sx = ex - ux * 1.2 + qx * o, sy = ey - uy * 1.2 + qy * o, f = welt.strahl(sx, sy, sx + ux * 2.4, sy + uy * 2.4, ez); return f < 1 ? [sx + ux * 2.4 * f, sy + uy * 2.4 * f] : null; };
  const m = treff(0); if (!m) return; // keine Wand (Kugel endete z. B. an einem Möbel oder in der Luft)
  const a = treff(-0.15), b = treff(0.15);
  let nx = -ux, ny = -uy;
  if (a && b) { const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty); if (tl > 0.01) { nx = ty / tl; ny = -tx / tl; if (nx * ux + ny * uy > 0) { nx = -nx; ny = -ny; } } }
  effekte.loch(m[0], m[1], ez, nx, ny, gross);
}

const strahlRc = new THREE.Raycaster();
function fassadeAnBumm(x: number, y: number, z: number) {
  const L = 7, h = z + 1.2;
  let best = -1, bd = 5.5;
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, d = welt.strahl(x, y, x + Math.sin(a) * L, y + Math.cos(a) * L, h) * L; if (d < bd) { bd = d; best = a; } }
  if (best < 0) return;
  const pkt = (a: number) => { const d = welt.strahl(x, y, x + Math.sin(a) * L, y + Math.cos(a) * L, h) * L; return d < L - 0.01 ? [x + Math.sin(a) * d, y + Math.cos(a) * d] : null; };
  const p0 = pkt(best), p1 = pkt(best - 0.12), p2 = pkt(best + 0.12);
  if (!p0) return;
  let nx = -Math.sin(best), ny = -Math.cos(best);
  if (p1 && p2) { const tx = p2[0] - p1[0], ty = p2[1] - p1[1], l = Math.hypot(tx, ty); if (l > 0.05) { nx = ty / l; ny = -tx / l; if (nx * (x - p0[0]) + ny * (y - p0[1]) < 0) { nx = -nx; ny = -ny; } } }
  // Wandhöhe: Strahl in 0,5-m-Schritten anheben, bis er über die Wand geht (Gartenmauern/Garagen: kleiner Bruch oder keiner)
  const boden = weltHoehe(p0[0], p0[1]);
  let oben = boden + 1.2;
  while (oben < boden + 12 && welt.strahl(x, y, x + Math.sin(best) * L, y + Math.cos(best) * L, oben + 0.5) < 0.99) oben += 0.5;
  const wand = oben - boden, hoch = Math.min(4.6 - bd * 0.3, wand - 0.4);
  if (hoch < 1.4) return;
  // Hausfarbe der getroffenen Fassade (stil.rgb im gebackenen Fassadennetz), sonst Sandstein
  let farbe: THREE.ColorRepresentation = 0xb5a68e;
  strahlRc.set(new THREE.Vector3(x, h, -y), new THREE.Vector3(Math.sin(best), 0, -Math.cos(best))); strahlRc.far = L;
  for (const tr of strahlRc.intersectObject(stadt.gruppe, true)) {
    const st = ((tr.object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined)?.getAttribute('stil');
    if (st && tr.face && st.getX(tr.face.a) + st.getY(tr.face.a) + st.getZ(tr.face.a) > 0.15) { farbe = new THREE.Color().setRGB(st.getX(tr.face.a), st.getY(tr.face.a), st.getZ(tr.face.a), THREE.SRGBColorSpace); break; }
  }
  const mh = boden + Math.max(0.3, Math.min(2.6, wand - 0.3 - hoch / 2)) + hoch / 2;
  explosionen.fassadeBrechen(new THREE.Vector3(p0[0], mh, -p0[1]), new THREE.Vector3(nx, 0, -ny), Math.min(4.2 - bd * 0.3, hoch * 1.1), hoch, farbe);
}

/** Heldenpose nach eigenem Abschuss (posenwunsch.ts) */
const poseWunsch = new Posenwunsch();
function ereignis(e: (string | number)[]) {
  const ichId = sitzung.ichId;
  switch (e[0]) {
    case 'ding+': case 'ding-': kisten.ereignis(e); dinge.ereignis(e); break;
    case 'splitter': { const x = Number(e[1]), y = Number(e[2]), z = Number(e[3]); for (let i = 0; i < 6; i++) { const w = i * 1.05; effekte.einschlag(x + Math.sin(w) * 0.4, y + Math.cos(w) * 0.3, z + 0.25 + (i % 3) * 0.15, [x + Math.sin(w) * 3, y + Math.cos(w) * 3, z + 1.6], 1.3, 'holz'); } break; }
    case 'einsteigen': case 'aussteigen': case 'rumms': case 'hupe': {
      const l = autos.lage(Number(e[e[0] === 'einsteigen' || e[0] === 'aussteigen' ? 2 : 1]));
      const ab = l ? Math.hypot(l.x - ich.x, l.y - ich.y) : 0;
      if (e[0] === 'rumms') { klang.rumms(Number(e[2]), ab); if (ab < 3) stoss(Math.min(0.8, Number(e[2]) / 15), 0.02); }
      else if (e[0] === 'hupe') klang.hupe(ab);
      else klang.tuer(e[1] === ichId ? 0 : ab);
      break;
    }
    case 'umgefahren': case 'prall': case 'aufgestellt': rammbild.ereignis(e); break;
    case 'bumm': {
      const [, id, x, y, z] = e as [string, number, number, number, number];
      explosionen.explosion(new THREE.Vector3(x, z + 0.7, -y), 1.3, undefined, AUTOTEILE);
      autos.bumm(id); umwelt.knall(x, y, 3);
      fassadeAnBumm(x, y, z);
      { const f = stimmung.feuer(new THREE.Vector3(x, z + 0.9, -y), 0.95); setTimeout(() => stimmung.feuerWeg(f), 90000); } // Wrack brennt weiter
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.bumm(d, pan(x, y));
      if (d < 40) stoss(Math.min(1, 1.4 * (1 - d / 40)), d < 12 ? 0.05 : 0.02);
      break;
    }
    case 'wurf': { // 19.12.: Granate geworfen
      const [, gid, wer, x, y, z, vx, vy, vz, molo] = e as unknown as number[];
      granaten.wurf(gid, x, y, z, vx, vy, vz, molo === 1);
      if (wer === ichId) figur.schiessen(blick.gier);
      break;
    }
    case 'granate': { // 19.12.: Granate zündet – Feuerball mit Trümmern, lauter Knall, Druckwelle
      const [, gid, x, y, z, rak] = e as unknown as number[];
      granaten.weg(gid);
      // 20.12.: [5] = 1 – Rakete: etwas größerer Feuerball, gleicher Knall
      explosionen.explosion(new THREE.Vector3(x, z + 0.4, -y), rak === 1 ? 1.05 : 0.85);
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.bumm(d, pan(x, y));
      if (d < 30) stoss(Math.min(0.9, 1.1 * (1 - d / 30)), d < 8 ? 0.06 : 0.03);
      break;
    }
    case 'rakete': { // 20.12.: Raketenwerfer – Rakete fliegt gerade, Client rechnet die Strecke nach; Knall + Rückstoß beim Schützen
      const [, rid, wer, x, y, z, vx, vy, vz] = e as unknown as number[];
      granaten.rakete(rid, x, y, z, vx, vy, vz);
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.rakete(d, pan(x, y));
      if (wer === ichId) { figur.schiessen(blick.gier); stoss(0.6, 0.07); }
      break;
    }
    case 'brand': { // 19.12.: Molotow zerspringt – Stichflamme, dann Flammen im Brandkreis für BRAND_DAUER s
      const [, gid, x, y, z] = e as unknown as number[];
      granaten.weg(gid);
      explosionen.explosion(new THREE.Vector3(x, z + 0.3, -y), 0.35, undefined, BLAEH_TEILE);
      const ids: number[] = [];
      for (let k = 0; k < (HANDY ? 4 : 7); k++) {
        const a = k * 2.399, r = k === 0 ? 0 : MOLOTOW_R * (0.35 + 0.55 * ((k * 0.618) % 1));
        const fx = x + Math.sin(a) * r, fy = y + Math.cos(a) * r;
        ids.push(stimmung.feuer(new THREE.Vector3(fx, Math.max(z, weltHoehe(fx, fy)) + 0.1, -fy), k === 0 ? 1.1 : 0.7));
      }
      brandFeuer.push({ ende: zeitJetzt + BRAND_DAUER, ids }); // nach Spielzeit, nicht Wanduhr (Proben laufen langsamer)
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.molotow(d, pan(x, y));
      break;
    }
    case 'kolossBeute': { dinge.beuteZeigen(e[1] as number, e[2] as number, e[3] as number, e[4] as number); klang.fund(e[4] as number, Math.hypot((e[1] as number) - ich.x, (e[2] as number) - ich.y), pan(e[1] as number, e[2] as number)); break; }
    case 'stampf': {
      // 19.12. Abend: Riese stampft – Schockwelle am Boden, Staub, Erdstoß; Kamera wackelt bis 30 m
      const [, x, y, z] = e as [string, number, number, number];
      zombies.stampfWelle(x, y, z);
      explosionen.staubstoss(new THREE.Vector3(x, z + 0.2, -y), STAUB_TEILE);
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.stampf(d, pan(x, y));
      if (d < 30) stoss(Math.min(0.9, 1.1 * (1 - d / 30)), d < 7 ? 0.05 : 0.02);
      break;
    }
    case 'brocken': {
      const [, x0, y0, z0, x1, y1, z1, T] = e as [string, number, number, number, number, number, number, number];
      zombies.brockenWurf(x0, y0, z0, x1, y1, z1, T);
      klang.wurf(Math.hypot(x0 - ich.x, y0 - ich.y), pan(x0, y0));
      break;
    }
    case 'einschlag': {
      const [, x, y, z] = e as [string, number, number, number];
      explosionen.staubstoss(new THREE.Vector3(x, z + 0.2, -y), STAUB_TEILE);
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.bumm(d * 1.3, pan(x, y));
      if (d < 18) stoss(Math.min(0.6, 0.8 * (1 - d / 18)), d < 4 ? 0.04 : 0.015);
      break;
    }
    case 'riesefaellt': {
      const [, x, y, von] = e as [string, number, number, number];
      klang.rieseFaellt(Math.hypot(x - ich.x, y - ich.y), pan(x, y));
      setzeStil(bossBalken, 'display', 'none');
      if (rundebild) rundebild.rieseLebt = false;
      const wer = von === ichId ? 'Du hast' : von >= 0 ? `${sitzung.steckbriefe.get(von)?.name ?? 'Jemand'} hat` : 'Jemand hat';
      bossMeldung(`${wer} den Bahnhofsriesen erlegt!`);
      break;
    }
    case 'platzt': {
      // Bläher platzt (13.12.): kleine faulige Gaswolke (gelbgrün, kein Funkenflug) mit Fetzen, Knall gedämpfter als beim Auto
      const [, x, y, z] = e as [string, number, number, number];
      explosionen.explosion(new THREE.Vector3(x, z + 1.0, -y), 0.6, undefined, BLAEH_TEILE, true);
      const d = Math.hypot(x - ich.x, y - ich.y);
      klang.bumm(d * 1.6, pan(x, y));
      if (d < 20) stoss(Math.min(0.6, 0.8 * (1 - d / 20)), d < 6 ? 0.04 : 0.02);
      break;
    }
    case 'brennt': { const l = autos.lage(Number(e[1])); if (l) klang.brennt(Math.hypot(l.x - ich.x, l.y - ich.y), pan(l.x, l.y)); break; }
    case 'blech': { const x = Number(e[2]), y = Number(e[3]); klang.blech(Math.hypot(x - ich.x, y - ich.y), pan(x, y)); break; }
    case 'schuss': {
      const [, id, nr, ex, ey, ez0] = e as [string, number, number, number, number, number];
      // 20.12.: eigener Schuss schon beim Drücken gezeigt (Vorhersage) – vom Server kommt dann nur noch der Einschlag
      let teil: 'alles' | 'nachher' = 'alles';
      if (id === ichId) { while (schussVorher.length && zeitJetzt - schussVorher[0] > 0.8) schussVorher.shift(); if (schussVorher.length) { schussZahl.ms.push(Math.round((zeitJetzt - schussVorher.shift()!) * 1000)); teil = 'nachher'; } }
      schussBild(id, nr, ex, ey, ez0, teil);
      break;
    }
    case 'schlag': {
      const id = e[1] as number;
      const f = id === ichId ? figur : andere.figur(id);
      f?.schlagen();
      if (id === ichId) stoss(0.12, 0);
      if (f) klang.schlag(Math.hypot(f.wurzel.position.x - ich.x, -f.wurzel.position.z - ich.y), pan(f.wurzel.position.x, -f.wurzel.position.z), id === ichId ? handArt || undefined : ARTEN[andere.waffeVon(id)]); // 23.12.: Machete und Brecheisen klingen verschieden
      break;
    }
    case 'treffer': {
      const [, was, zid, von, sx, sy, sz, tot, kopf, wert, weste] = e as [string, string, number, number, number, number, number, number, number?, number?, number?];
      // 22.12.: Blut dort, wo der Getroffene gerade zu sehen ist (das Bild hinkt ~0,1 s nach), und mit der Kugel weg vom Schützen
      const wen = was === 's' ? (zid === ichId ? figur : andere.figur(zid)) : undefined, vf = von === ichId ? figur : andere.figur(von);
      const sicht = was === 'z' ? zombies.punkt(zid, kopf === 1) : null, wp = wen?.wurzel.position;
      const x = sicht?.[0] ?? wp?.x ?? sx, y = sicht?.[1] ?? (wp ? -wp.z : sy), z = sicht?.[2] ?? (wp ? wp.y + (wen!.liegt || wen!.kriecht ? 0.45 : kopf ? 1.15 : 0.75) : sz);
      const w = vf && vf !== wen ? Math.atan2(x - vf.wurzel.position.x, y + vf.wurzel.position.z) : Math.random() * Math.PI * 2, stark = Math.max(0.4, Math.min(2.4, (wert ?? 35) / 35));
      if (von === ichId && wert) schadenszahlen.zeigen(was + zid, sx, sy, sz, wert, kopf === 1, tot === 1, weste === 1, weste === 2);
      const ab: [number, number, number] = [x - Math.sin(w), y - Math.cos(w), z];
      // Weste fängt die Kugel: Funken und Blechklang statt Blut (19.12. Abend)
      if (weste === 2) effekte.einschlag(x, y, z, ab, 1, 'schild'); // 20.12.: Schild – blaue Funken statt Blut
      else if (weste === 1) { effekte.einschlag(x, y, z, ab, 1.2, 'metall'); klang.blech(Math.hypot(x - ich.x, y - ich.y), pan(x, y)); }
      else {
        effekte.blut(x, y, z, w, was === 'z' ? 0x7a1a12 : 0xb01414, Math.min(1.6, stark), kopf === 1);
        // Fleck etwas hinter dem Getroffenen (vom Schützen weg); die Lache unter einem toten Zombie kommt mit dem Aufschlag (`zombies.aufschlag`)
        const gross = tot === 1 && was === 's', f = gross ? 0.8 : 0.6, fx = x + Math.sin(w) * f, fy = y + Math.cos(w) * f; effekte.fleck(fx, fy, weltHoehe(fx, fy), gross ? 1.5 : 0.7, gross ? 0.6 : 0.22);
        // Wand bis 2 m dahinter: Spritzer
        const wand = wandHinter(x, y, z, w, 2); if (wand && (stark > 0.8 || kopf)) effekte.wandblut(wand[0], wand[1], z + 0.05, wand[2], wand[3], (tot || kopf ? 1.1 : 0.7) * (1 - wand[4] / 3.2));
      }
      if (was === 'z') {
        // Rutschweg im Tod: Flinte und Gewehr werfen um, an der Wand ist Schluss
        const wucht = tot === 1 && weste !== 1 ? Math.min(1.3, Math.max(0, (stark - 1.2) * 0.75)) : 0, frei = wucht > 0.1 ? wandHinter(sx, sy, sz, w, wucht + 1.9)?.[4] : undefined;
        zombies.getroffen(zid, tot === 1, w, stark, kopf === 1, frei === undefined ? wucht : Math.max(0, Math.min(wucht, frei - 1.9)));
      } else { wen?.zucken(w, 0.6 + stark * 0.35); if (zid === ichId && von !== ichId) selbstGetroffen(vf ? w + Math.PI : null, wert ?? 20, weste === 2); }
      while (trefferVor.length && zeitJetzt - trefferVor[0] > 0.6) trefferVor.shift();
      const vorhergesagt = von === ichId && trefferVor.length > 0 && !!trefferVor.shift();
      if (vorhergesagt) trefferVorBestaetigt++;
      if (von === ichId) trefferEigen++;
      if (!vorhergesagt) klang.treffer(was === 'z', Math.hypot(x - ich.x, y - ich.y), pan(x, y), tot === 1);
      if (von === ichId && kopf) klang.kopf(pan(x, y));
      if (von === ichId && tot === 1 && was === 'z') klang.kill(pan(x, y)); // 23.12.
      if (von === ichId && tot === 1 && !(was === 's' && zid === ichId)) poseWunsch.kill(); // 23.12.: Heldenpose, sobald die Waffe wieder unten ist
      if (von === ichId) { if (!vorhergesagt || tot === 1 || kopf === 1) trefferZeigen(tot === 1, kopf === 1); if (Math.hypot(x - ich.x, y - ich.y) < 2.6) { stoss(0.28, 0); trefferStopp = tot === 1 ? 0.11 : 0.07; } } // Nahkampftreffer: kurzer Ruck und Trefferstopp
      if (von === ichId && tot === 2) melden(`${sitzung.steckbriefe.get(zid)?.name ?? 'Jemand'} liegt am Boden`);
      if (von === ichId && tot === 1 && was === 's') melden(`${sitzung.steckbriefe.get(zid)?.name ?? 'Jemand'} erledigt – Marke liegt am Boden`);
      break;
    }
    case 'sagt': if (e[1] === ichId) { if (e[3] === 1) { melden(`+ ${e[2]}`); klang.aufheben(); } else melden(String(e[2])); } break;
    case 'klick': if (e[1] === ichId) { klang.klick(); melden('Keine Munition'); } break;
    case 'biss': zombies.biss(e[2] as number); (e[1] === ichId ? figur : andere.figur(e[1] as number))?.zucken(); if (e[1] === ichId) { klang.biss(); stoss(0.6, 0); rot.style.transition = 'none'; rot.style.opacity = '0.55'; requestAnimationFrame(() => { rot.style.transition = 'opacity .6s'; rot.style.opacity = '0'; }); } break;
    case 'tot':
      if (e[1] === ichId) poseWunsch.weg();
      feldMelden(e[1] as number, e[2] as number, e[3] as number | undefined);
      { const s = sitzung.steckbriefe.get(e[2] as number); if (s && typeof e[4] === 'number') s.kills = e[4]; }
      // 20.12.: eigener Abschuss eines Spielers – groß unter dem Fadenkreuz + eigener Klang (wie die Bestätigung im Battle Royale)
      if (e[2] === ichId && e[1] !== ichId) {
        const wen = feldName(e[1] as number), an = () => { erledigtEl.innerHTML = `<small>Erledigt</small>${wen}`; erledigtEl.classList.remove('an'); void erledigtEl.offsetWidth; erledigtEl.classList.add('an'); };
        if (handy.tafeln) handy.tafeln.melden(erledigtEl, wen, RANG.runde, 2.2, an); else an();
        klang.erledigt();
      }
      if (e[1] === ichId) {
        totSchild.firstChild!.textContent = e[2] !== -1 ? `Erledigt von ${sitzung.steckbriefe.get(e[2] as number)?.name ?? '?'}` : 'Erwischt!';
        if (warteRest > 0) (totSchild.lastChild as HTMLElement).textContent = 'Warte-Lobby – gleich wieder da.';
        else if (rundebild) { (totSchild.lastChild as HTMLElement).textContent = 'Deine Beute bleibt liegen. Du schaust deinem Team zu.'; setTimeout(() => { totSchild.style.display = 'none'; }, 4000); }
        totSchild.classList.remove('gerettet'); totSchild.style.display = 'flex';
      }
      break;
    case 'unten': {
      const wer = e[1] as number, von = e[2] as number, ich_ = wer === ichId, wf = Number(e[3] ?? -1);
      feldEintrag(von >= 0 ? `${feldName(von)} ${von === ichId ? 'hast' : 'hat'} ${ich_ ? 'dich' : feldName(wer)} umgehauen${wf >= 0 && ARTEN[wf] ? ` · <b>${DINGE[ARTEN[wf]].name}</b>` : ''}` : `${feldName(wer)} ${ich_ ? 'liegst' : 'liegt'} am Boden`, ich_ ? 'ich' : von === ichId ? 'gut' : '');
      if (ich_) { klang.umgehauen(); stoss(0.8, 0); poseWunsch.weg(); }
      else if (sitzung.steckbriefe.get(wer)?.team === sitzung.team) { klang.umgehauen(); melden(`${sitzung.steckbriefe.get(wer)?.name ?? 'Kollege'} liegt am Boden – hol ihn hoch!`, true); }
      break;
    }
    case 'hoch': {
      const wer = e[1] as number, von = e[2] as number;
      if (sitzung.steckbriefe.get(wer)?.team !== sitzung.team) break;
      klang.hochgeholt();
      melden(wer === ichId ? `${sitzung.steckbriefe.get(von)?.name ?? 'Dein Kollege'} hat dich hochgeholt` : von === ichId ? `${sitzung.steckbriefe.get(wer)?.name ?? 'Kollege'} steht wieder` : `${sitzung.steckbriefe.get(wer)?.name ?? 'Kollege'} ist wieder auf den Beinen`);
      break;
    }
    case 'zurueck': if (e[1] === ichId) totSchild.style.display = 'none'; break;
    case 'raus':
      if (e[1] === ichId) { binRaus = true; totSchild.firstChild!.textContent = `Gerettet! ${e[2]} Punkte`; (totSchild.lastChild as HTMLElement).textContent = 'Du schaust deinem Team zu, bis die Runde endet.'; totSchild.classList.add('gerettet'); totSchild.style.display = 'flex'; setTimeout(() => { totSchild.style.display = 'none'; }, 4000); }
      else { const t = rundebild?.ereignis(e, ichId, (id) => sitzung.steckbriefe.get(id)?.name ?? '?'); if (t) melden(t); }
      feldEintrag(`${feldName(e[1] as number)} ist entkommen`, e[1] === ichId ? 'gut' : '');
      break;
    case 'barrikade': {
      versteck?.treffer(e[1] as number, e[2] as number, e[3] as number, Number(e[4] ?? 0));
      const tu = haeuser.tuerVon(e[1] as number), d = Math.hypot(tu.x - ich.x, tu.y - ich.y);
      if (d < 40) klang.schlag(d, pan(tu.x, tu.y));
      if (Number(e[2]) <= 0 && e[3] === sitzung.team) { const o = versteck?.eingaenge().find((q) => q.nr === Number(e[4] ?? 0)); if (o) melden(`${versteck!.name(o)} ist durchbrochen!`, true); }
      break;
    }
    case 'alarm': {
      if (e[1] !== sitzung.team) break;
      versteck?.alarm(e[3] as number, e[2] as number);
      const o = versteck?.eingaenge().find((q) => q.nr === e[2]);
      if (o) melden(`Zombies an: ${versteck!.name(o)}`, true);
      break;
    }
    case 'versteck': if (e[1] === sitzung.team && e[3] !== ichId) melden('Euer Team hat ein Versteck – siehe Karte'); break;
    case 'ausbau': if (e[1] === sitzung.team && e[3] !== ichId) { const a = AUSBAU.find((x) => x.id === e[2]); if (a) melden(`${a.name} gebaut`); } break;
    case 'ueberfall': if (e[1] === sitzung.team) melden(`${sitzung.steckbriefe.get(e[2] as number)?.name ?? 'Jemand'} plündert euer Lager!`); break;
    case 'pulk': {
      // 20.12.: Nachthorde im Anmarsch – Stöhnen aus der Richtung und Meldung mit Himmelsrichtung
      if (e[1] !== ichId) break;
      const w = Number(e[2]), px = ich.x + Math.sin(w) * 40, py = ich.y + Math.cos(w) * 40;
      klang.pulk(pan(px, py));
      const himmel = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'][Math.round(((w % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI / 4)) % 8];
      melden(e[4] ? `Ansturm ${e[4]} von ${e[5]} aus dem ${himmel}!` : `Eine Horde kommt aus dem ${himmel}!`, true);
      break;
    }
    case 'faehrte': { const t = rundebild?.ereignis(e, ichId, (id) => sitzung.steckbriefe.get(id)?.name ?? '?'); if (t) melden(t); break; }
    // Rundenende: Tot-/Gerettet-Schild weg, sonst liegen „Erwischt!“ und „Runde vorbei“ übereinander (allein gegen Bots)
    case 'ende': totSchild.style.display = 'none'; document.body.classList.add('runde-vorbei'); rucksack.umschalten(false); eingabe.ruhigStellen(true); rundebild?.ereignis(e, ichId, (id) => sitzung.steckbriefe.get(id)?.name ?? '?'); break;
    case 'phase': case 'koffer': rundebild?.ereignis(e, ichId, (id) => sitzung.steckbriefe.get(id)?.name ?? '?'); break;
    case 'abwurf':
      abwurf.start(e[1] as number, e[2] as number, e[3] as number, e[4] as number, e[5] as number);
      klang.abwurfAn();
      rundebild?.ereignis(e, ichId, (id) => sitzung.steckbriefe.get(id)?.name ?? '?');
      break;
  }
}
/** 22.12.: selbst von einer Kugel getroffen – roter Rand, Ruck und ein Bogen ums Fadenkreuz, der zum Schützen zeigt (vorher sah man nur den Lebensbalken sinken) */
const treffBogen: { el: HTMLElement; w: number; bis: number }[] = [];
function selbstGetroffen(woher: number | null, wert: number, schild: boolean) {
  rot.style.transition = 'none'; rot.style.opacity = String(schild ? 0.12 : Math.min(0.6, 0.22 + wert / 120)); requestAnimationFrame(() => { rot.style.transition = 'opacity .5s'; rot.style.opacity = '0'; });
  stoss(Math.min(0.5, 0.15 + wert / 160), 0);
  if (woher === null) return;
  let b = treffBogen.find((q) => q.bis <= zeitJetzt || Math.abs(Math.atan2(Math.sin(q.w - woher), Math.cos(q.w - woher))) < 0.3);
  if (!b && treffBogen.length < 4) { const d = document.createElement('div'); d.className = 'treffbogen'; document.body.appendChild(d); treffBogen.push(b = { el: d, w: 0, bis: 0 }); }
  if (b) { b.w = woher; b.bis = zeitJetzt + 1.1; b.el.classList.toggle('schild', schild); }
}
function treffBogenZeichnen() { for (const b of treffBogen) { const r = b.bis - zeitJetzt; b.el.style.opacity = String(Math.max(0, Math.min(1, r * 1.8))); if (r > 0) b.el.style.transform = `translate(-50%, -50%) rotate(${b.w - blick.gier}rad)`; } }
const rot = document.getElementById('rot')!, totSchild = document.getElementById('tot')!;
let meinLeben = 100;
andere.abgleichen(sitzung.steckbriefe);
if (sitzung instanceof OnlineSitzung) sitzung.aufAenderung = () => andere.abgleichen(sitzung.steckbriefe);
const eingabe = new EingabeGeraet(renderer.domElement);
// 23.12.: Pings (pings.ts) und die bedienbare Karte (karte.ts)
const pings = new Pings({ sitzung, kamera, welt, hoehe: weltHoehe, klang, ort: () => ({ x: ich.x, y: ich.y }), gegner: () => [...zombies.gezeigte(), ...andere.gegnerOrte()], beuteBei: (x, y, z) => kisten.naechsteZu(x, y, z, 2.5) >= 0 || !!dinge.naechstes(x, y, z, 2) });
if (rundebild) { const k = rundebild.karte; k.stadt(strassen, orte); k.pings = () => pings.fuerKarte(); k.pingSetzen = (x, y) => pings.aufKarte(x, y); k.pingWeg = (id) => pings.weg(id); k.aufZu = (o) => { eingabe.karteOffen = o; }; }
menueBauen({
  flaeche: renderer.domElement,
  ruhig: (an) => eingabe.ruhigStellen(an),
  empfindlichkeit: (f) => { eingabe.empfindlichkeit = 0.0024 * f; },
  aoAn: () => !!verdeckung?.ao.enabled,
  ao: (an) => {
    aoVonHand = true; // 20.12.: von Hand gewählt – nicht mehr selbst abschalten
    // 21.12.: nur den AO-Durchgang schalten – ein Wechsel des Zeichenwegs übersetzt alle Programme neu (Sekunden Standbild)
    if (verdeckung) verdeckung.ao.enabled = an;
    else if (an && !HANDY) {
      // ohne Zwischenbild gestartet (Onboard, ?ohneao): erst im Hintergrund für das Zwischenbild übersetzen, dann umschalten
      const v = new Verdeckung(renderer, szene, kamera); v.groesse(innerWidth, innerHeight);
      const alt = verdeckung; verdeckung = v; const fertig = renderer.compileAsync(szene, kamera, szene); verdeckung = alt;
      void fertig.then(() => { verdeckung = v; });
    }
  },
  online: sitzung.online,
  verlassen: zurLobby,
  laedt: () => !ladeFertig,
  modus,
  regeln: () => regelwerkOeffnen(regelArgs),
  // 21.12.: Teamkarte im Esc-Menü (Robin: keine Teamgrößen-Wahl dort – man sieht die Größe an den Kollegen)
  team: () => {
    const t = [...sitzung.steckbriefe.values()].filter((s) => s.team === sitzung.team).sort((x, y) => (x.id === sitzung.ichId ? -1 : y.id === sitzung.ichId ? 1 : x.id - y.id));
    return t.map((s) => { const z = teamZustand.get(s.id); return { name: s.name, lebt: z ? false : s.id === sitzung.ichId ? !binRaus : lebende.size === 0 || lebende.has(s.id), raus: z === 'raus' || (s.id === sitzung.ichId && binRaus), ich: s.id === sitzung.ichId, bot: s.bot }; });
  },
  lage: () => (rundebild && lebende.size ? `${lebende.size} übrig · ${killsVon(sitzung.ichId)} Kills${!imTeam() ? '' : ` · Team ${teamKills()}`}` : ''),
});
const blick = { gier: ich.blick, neig: 0.08 };
const rammbild = new Rammbild(welt, weltHoehe, autos, truemmer, klang, (x, y, z, stoff, stark) => { for (let i = 0; i < Math.min(4, 1 + stark * 2); i++) effekte.einschlag(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, z + Math.random() * 0.3, [ich.x, ich.y, z + 1.4], 0.7 + stark * 0.5, stoff); }, pan, (w) => stoss(w, 0.02), HANDY);
rammbild.schonWeg(sitzung.umgerissen);

// Vorhersage: eigene Eingaben sofort rechnen, bei jedem Stand vom Server auf dessen Wahrheit zurücksetzen
// und die noch nicht bestätigten Eingaben erneut abspielen
let seq = 0;
const offen: Eingabe_[] = [];
let korrektur = 0, autoKarteAb = -1;
sitzung.aufZwischen = (st) => andere.stand(st); // 20.12.: Spielerlagen 30/s
sitzung.aufStand = (st) => {
  autos.stand(st.f, st.zeit);
  rammbild.stand(st.f); // Vorhersage: dieselben Hindernisse wie der Server
  // Karte: fahrbare Wagen in der Nähe, 2× je Sekunde neu
  if (rundebild && zeitJetzt > autoKarteAb) { autoKarteAb = zeitJetzt + 0.5; rundebild.autos = [...autos.zeilen.values()].filter((r) => r[12] < 3 && Math.abs(r[1] - ich.x) < 230 && Math.abs(r[2] - ich.y) < 230).map((r) => ({ x: r[1], y: r[2], kurs: r[4], besetzt: r[8] >= 0 || r[9] >= 0 || r[10] >= 0 || r[11] >= 0 })); }
  andere.stand(st);
  zombies.stand(st);
  for (const e of st.e ?? []) ereignis(e);
  if (st.r && rundebild) { rundebild.ichId = sitzung.ichId; rundebild.stand(st.r); if (versteck) versteck.zone = rundebild.ziel; }
  if (st.r) warteZeigen(Number(st.r[7] ?? 0));
  if (versteck && st.b) versteck.barrikaden(st.b);
  if (versteck && st.v) { versteck.verstecke(st.v); if (rundebild) rundebild.marken = versteck.marken; }
  lebende.clear();
  for (const z of st.s) if (!(z[8] & (16 | 32))) lebende.set(z[0], [z[1], z[2]]);
  // 20.12.: „noch N“ unter der Karte (nur in der Runde, wenn die Karte steht)
  if (rundebild) {
    const k = killsVon(sitzung.ichId), tk = teamKills(), n = `${lebende.size}/${k}/${tk}`;
    if (lebendEl.dataset.n !== n) { lebendEl.dataset.n = n; lebendEl.innerHTML = `<span><b>${lebende.size}</b> übrig</span><em> · </em><span>${TOTENKOPF}<b>${k}</b></span>${!imTeam() ? '' : `<span> Team <b>${tk}</b></span>`}`; }
    lebendEl.style.display = 'block';
  }
  teamZeigen(st.s);
  amBoden.stand(st.s);
  if (st.inv) invZeigen(st.inv);
  const z = st.s.find((r) => r[0] === sitzung.ichId);
  if (!z) return;
  if (z[9] !== meinLeben) meinLeben = z[9];
  anzeige.leben(meinLeben, (z[8] & BIT.UNTEN) !== 0); // 23.12.: Balken + Zahl + Warnstufe, schreibt nur bei Änderung
  anzeige.stand(st.s, sitzung.ichId, sitzung.team, (id) => sitzung.steckbriefe.get(id)?.team, z[1], z[2]);
  const vx = ich.x, vy = ich.y;
  Object.assign(ich, { x: z[1], y: z[2], z: z[3], vx: z[5], vy: z[6], vz: z[7], amBoden: (z[8] & 1) === 1, luft: luftAus(z[8]), weit: true, kriecht: (z[8] & BIT.UNTEN) !== 0, rutsch: z[12] ?? 0 });
  // im Auto? (Fahrer: der Körper ist der Wagen, Kurs aus der Fahrzeugzeile desselben Takts)
  const meins = autos.sitzt.get(sitzung.ichId), fzr = meins ? autos.zeilen.get(meins[0]) : undefined;
  Object.assign(ich, { fz: meins ? meins[0] : -1, platz: meins ? meins[1] : undefined, kurs: fzr ? fzr[4] : undefined, form: fzr?.[6], schub: fzr ? schubAus(fzr) : undefined, motor: rammbild.motor(fzr) });
  while (offen.length && offen[0].seq <= st.ack) offen.shift();
  for (const e of offen) { bewegen(ich, e, 1 / TAKT, welt, weltHoehe, sitzung.team); rammbild.takt(ich, 1 / TAKT, false); }
  korrektur = Math.max(korrektur * 0.9, Math.hypot(ich.x - vx, ich.y - vy));
};

// Touch-Knöpfe
if (eingabe.geraet === 'touch' || HANDY) document.body.classList.add('touch');
anzeige.geraet(document.body.classList.contains('touch'));
for (const k of document.querySelectorAll<HTMLElement>('[data-knopf]')) {
  const n = k.dataset.knopf!;
  k.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); eingabe.knopf(n, true); }, { passive: false });
  for (const art of ['touchend', 'touchcancel'] as const) k.addEventListener(art, (e) => { e.preventDefault(); eingabe.knopf(n, false); });
}

// Schulterkamera
// Zielen: weiter rechts und etwas höher, damit der große Kopf der Figur nicht ein Drittel des Bildes verdeckt (Kampfschau 11.12.)
const SCHULTER = { hinten: 3.6, rechts: 0.7, hoch: 1.45, ueber: 0.35, zielHinten: 2.7, zielRechts: 1.55, zielHoch: 0.18 };
// Pinguin-Skins sind runder und breiter als die Kuh: beim Zielen weiter rechts und etwas weiter weg (sonst halbe Bildbreite Pinguin)
if (skin !== 'kuh') Object.assign(SCHULTER, { zielHinten: 3.0, zielRechts: 1.85 });
/** seitlicher Abstand der Kamera (geglättet): weicht vor Wänden aus, beim Zielen notfalls über die linke Schulter (dann negativ) */
let kriechAnteil = 0; // 22.12.: umgehauen – Kamera tiefer
let schulterWeit = SCHULTER.rechts, schulterSeite = 1;
let kamAbstand = SCHULTER.hinten, zielAnteil = 0, autoAnteil = 0, luftAnteil = 0, flugAnteil = 0;
// Kamera-Wackeln (0..1, wirkt quadratisch) und Rückstoß (Nicken nach oben, klingt schnell ab)
let wackeln = 0, rueck = 0;
/** 19.12.: F wird gehalten (Wurfvorschau), Loslassen wirft */
let wurfHalten = false;
let glitzerUhr = 0;
/** 19.12.: gewählte Wurfsorte (0 Granate, 1 Molotow) – beim Halten von F mit Q umschalten */
let handArt = ''; // 20.12.: zuletzt gehaltene Waffe (Zieh-Klang beim Wechsel)
let hallZeit = 0;
/** 23.12.: Ort für den Nachhall: im Haus trocken, auf Plätzen und im Grünen (in keiner von acht Richtungen ein Haus bis 16 m) weit, sonst Straße */
function hallOrt(x: number, y: number): 'raum' | 'platz' | 'strasse' {
  if (haeuser.bei(x, y) >= 0) return 'raum';
  for (let i = 0; i < 8; i++) for (const d of [8, 16]) if (haeuser.bei(x + Math.cos(i * Math.PI / 4) * d, y + Math.sin(i * Math.PI / 4) * d) >= 0) return 'strasse';
  return 'platz';
}
/** 20.12. (BR: Waffen mit eigenem Gefühl): Jagdgewehr voll gezielt = Blick durchs Zielfernrohr (0..1) */
let fernrohrAnteil = 0;
const fernrohrEl = document.createElement('div');
fernrohrEl.id = 'fernrohr';
fernrohrEl.innerHTML = '<div class="glas"></div><div class="strich h"></div><div class="strich v"></div><div class="punkt"></div>';
renderer.domElement.after(fernrohrEl); // gleich hinter dem Bild, vor allen HUD-Teilen (Hotbar/Munition bleiben sichtbar)
let wurfWahl = 0, wahlTaste = false;
/** 19.12.: Salve (eigene Schüsse in Folge) für Kletterblick und Fadenkreuz */
let salveC = 0, salveZeit = -9, zeitJetzt = 0;
// 20.12. (Robin: „im BR darf es keine Verzögerung geben“): online eigene Schüsse sofort zeigen; Zeiten der noch unbestätigten Schüsse
const schussVorhersage = !!serverAdresse;
const schussVorher: number[] = [];
const schussZahl = { vorher: 0, nachher: 0, alles: 0, ms: [] as number[] }; // Proben: eigene Schüsse je Teil, ms = Drücken → Server-Bestätigung
let vorPause = 0;
/** 19.12.: Flammen der Molotow-Brandfelder, Ende in Spielzeit */
const brandFeuer: { ende: number; ids: number[] }[] = [];
let knisterUhr = 0;
function stoss(w: number, r: number) { wackeln = Math.min(1, wackeln + w); rueck = Math.min(0.09, rueck + r); }
/** Kamerastrahl aus den aktuellen Werten. Bild und Schuss nehmen denselben – rechneten sie getrennt, lag das Kreuz unter niedrigen
 *  Decken und beim Blick nach unten neben der Kugel */
function kameraStrahl(ix: number, iy: number, iz: number): Strahl {
  const g = blick.gier, n = blick.neig, kw = kisteAnteil * kisteAnteil * (3 - 2 * kisteAnteil), rechts = (schulterWeit + 1.3 * kw * kisteSeite) * (1 - luftAnteil);
  // Blickrichtung in Datenkoordinaten (x Ost, y Nord); neig > 0 schaut nach unten
  const fx = Math.sin(g) * Math.cos(n), fy = Math.cos(g) * Math.cos(n), fz = -Math.sin(n);
  // Drehpunkt über der Schulter, Kamera dahinter und etwas höher
  const px = ix + Math.cos(g) * rechts, py = iy - Math.sin(g) * rechts, pz = iz + SCHULTER.hoch + SCHULTER.zielHoch * zielAnteil + 0.8 * autoAnteil + 1.2 * luftAnteil + 0.45 * kw + 3 * flugAnteil;
  let cz = Math.max(pz - fz * kamAbstand + SCHULTER.ueber * (1 - zielAnteil * 0.6), weltHoehe(px - fx * kamAbstand, py - fy * kamAbstand) + 0.3);
  // drinnen: unter der Decke bleiben
  const haus = haeuser.bei(ix, iy);
  // (nur wenn die Figur wirklich drin ist – im Flug über einem Dach klemmte das die Kamera unters Dach: Bild ganz braun, Robin 12.12.)
  if (haus >= 0 && iz < haeuser.boden[haus] + haeuser.hoehe[haus]) cz = Math.min(cz, haeuser.boden[haus] + haeuser.hoehe[haus] - 0.22);
  return strahlAus(px, py, pz, fx, fy, fz, kamAbstand, cz);
}
/** Am Steuer: Bild weitet sich mit dem Tempo, beim Kick reißt es auf und drückt die Kamera zurück, im Boost zittert es leicht */
let tempoBild = 0, kickBild = 0, warBoost = false;
function fahrGefuehl(f: { tempo: number; boost: number } | null, dt: number) {
  const v = f ? Math.max(0, f.tempo) : 0, an = !!f && f.boost > 0;
  tempoBild += (Math.min(1, v / FZ.BOOST) ** 1.5 - tempoBild) * Math.min(1, dt * 4);
  if (an && !warBoost) { kickBild = 1; stoss(0.4, 0); }
  warBoost = an; kickBild *= Math.exp(-dt * 2.2); if (kickBild < 1e-3) kickBild = 0;
  if (an) wackeln = Math.max(wackeln, 0.16 + 0.1 * tempoBild);
}
/** Entfernung des Punkts unter dem Kreuz, gemerkt beim Wechsel Zielen an/aus */
let kreuzWeit = 30, zielteVorher = false;
function kreuzMessen() {
  const z = strahlAnFigur(kameraStrahl(ich.x, ich.y, ich.z), ich.x, ich.y, ich.z);
  if (z) kreuzWeit = kamAbstand + kugelZumKreuz(welt, weltHoehe, ich, blick.gier, schulterWeit, z, [...zombies.lebende(), ...andere.gegnerOrte()], sitzung.team).abstand;
}
function kameraSetzen(dt: number, zielen: boolean, ix: number, iy: number, iz: number) {
  const strahlAlt = kameraStrahl(ix, iy, iz), weitAlt = schulterWeit, anteilAlt = zielAnteil, seiteAlt = schulterSeite;
  if (zielen !== zielteVorher) { zielteVorher = zielen; kreuzMessen(); }
  zielAnteil += ((zielen ? 1 : 0) - zielAnteil) * Math.min(1, dt * 10);
  // im Auto: Kamera hinter den Wagen (weiter weg, mittig, höher), beim Zielen der Mitfahrer wieder über die Schulter
  autoAnteil += (((ich.fz ?? -1) >= 0 && !zielen ? 1 : 0) - autoAnteil) * Math.min(1, dt * 3);
  // im Fall/Gleiten weiter weg und höher (Pinguin verdeckte sonst die halbe Stadt unten im Bild)
  luftAnteil += (((ich.luft ?? 0) > 0 && ich.luft !== 3 ? 1 : 0) - luftAnteil) * Math.min(1, dt * 2);
  if (ich.luft === 4 && flugAnteil < 1 && flug) { blick.gier = Math.atan2(flug.dx, flug.dy); blick.neig = 0.3; } // beim Einsteigen: in Flugrichtung auf die Stadt schauen
  // im Flieger: Kamera kreist weit um die Maschine; nach dem Sprung zieht sie an die Figur heran
  if (ich.luft === 4) flugAnteil = 1; else flugAnteil = flugAnteil < 0.01 ? 0 : flugAnteil * Math.exp(-dt * 2.6);
  const kb = zeitJetzt < kisteBlickBis && !zielen ? 1 : 0;
  // Seite einmal zu Beginn wählen: rechts, außer dort ist es enger als links (drinnen an der Wand)
  if (kb && kisteAnteil < 0.02) {
    const rx0 = Math.cos(blick.gier), ry0 = -Math.sin(blick.gier), hz = iz + SCHULTER.hoch;
    const r = welt.strahl(ix, iy, ix + rx0 * 2.2, iy + ry0 * 2.2, hz), l = welt.strahl(ix, iy, ix - rx0 * 1.5, iy - ry0 * 1.5, hz);
    kisteSeite = r >= 0.9 || r * 2.2 >= l * 1.5 ? 1 : -0.75;
  }
  kisteAnteil += (kb - kisteAnteil) * Math.min(1, dt * (kb ? 4 : 2.5));
  const kw = kisteAnteil * kisteAnteil * (3 - 2 * kisteAnteil);
  const hinten = THREE.MathUtils.lerp(SCHULTER.hinten, SCHULTER.zielHinten, zielAnteil) + (3.6 + 1.1 * kickBild + 0.5 * tempoBild) * autoAnteil + 2.4 * luftAnteil - 0.6 * kw + 34 * flugAnteil;
  // 23.12.: am Boden liegend steigt die Kamera etwas und schaut flacher von oben – man sieht sich, den Helfer und die Zombies ringsum
  const tief = kriechAnteil * kriechAnteil * (3 - 2 * kriechAnteil);
  const g = blick.gier, n = Math.min(Math.max(1.1, blick.neig), blick.neig + 0.3 * tief);
  { const soll = THREE.MathUtils.lerp(SCHULTER.rechts, SCHULTER.zielRechts, zielAnteil) * (1 - autoAnteil), qx = Math.cos(g), qy = -Math.sin(g), w = soll + 0.35;
    const platz = (s: number) => welt.strahl(ix, iy, ix + qx * s * w, iy + qy * s * w, iz + SCHULTER.hoch, sitzung.team, true) * w - 0.35, r = platz(1);
    if (zielAnteil < 0.5 || r > 1.3) schulterSeite = 1; else if (schulterSeite > 0 && r < 0.9 && platz(-1) > r + 0.3) schulterSeite = -1;
    const ziel = schulterSeite * Math.max(Math.min(0.35, soll), Math.min(soll, schulterSeite > 0 ? r : platz(-1)));
    schulterWeit += (ziel - schulterWeit) * Math.min(1, dt * 12); }
  const rechts = schulterWeit + 1.3 * kw * kisteSeite;
  const fx = Math.sin(g) * Math.cos(n), fy = Math.cos(g) * Math.cos(n), rx = Math.cos(g), ry = -Math.sin(g);
  const px = ix + rx * rechts * (1 - luftAnteil), py = iy + ry * rechts * (1 - luftAnteil), pz = iz + SCHULTER.hoch + SCHULTER.zielHoch * zielAnteil + 0.8 * autoAnteil + 1.2 * luftAnteil + 0.45 * kw + 3 * flugAnteil;
  const wx = px - fx * hinten, wy = py - fy * hinten;
  const frei = welt.strahl(ix, iy, wx + (wx - ix) * 0.12, wy + (wy - iy) * 0.12, pz);
  const ziel = Math.max(0.6, hinten * frei - 0.25);
  kamAbstand = ziel < kamAbstand ? ziel : kamAbstand + (ziel - kamAbstand) * Math.min(1, dt * 4);
  // 22.12.: Kamera rückt beim Zielen (oder vor einer Wand) zur Seite – der Punkt unter dem Kreuz bleibt dabei stehen (zielblick.ts)
  if (schulterSeite !== seiteAlt) kreuzMessen();
  if (Math.abs(zielAnteil - anteilAlt) + Math.abs(schulterWeit - weitAlt) > 1e-4 && autoAnteil < 0.02 && luftAnteil < 0.02 && flugAnteil === 0 && kisteAnteil < 0.02)
    kreuzHalten(strahlAlt, kreuzWeit, () => kameraStrahl(ix, iy, iz), blick);
  const strahl = kameraStrahl(ix, iy, iz);
  kamera.position.set(strahl.x, strahl.z, -strahl.y);
  kamera.lookAt(strahl.x + strahl.dx * 20, strahl.z + strahl.dz * 20, -(strahl.y + strahl.dy * 20));
  kamera.fov = THREE.MathUtils.lerp(THREE.MathUtils.lerp(62 + (14 * tempoBild + 9 * kickBild) * autoAnteil + 13 * rutschbild.schwung, 46, zielAnteil), 13, fernrohrAnteil); // Fernrohr ≈ 4,5-fach
  kamera.updateProjectionMatrix();
  let versatz: [number, number] = [0, 0];
  if (wackeln > 0 || rueck > 0) {
    // im Fernrohr so viele Pixel wie ohne: bei 13° Öffnung kippte derselbe Winkel das halbe Bild weg
    const t = performance.now() / 1000, zoom = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)) / 0.6, q = wackeln * wackeln * zoom;
    kamera.rotateX(rueck * zoom + q * 0.03 * Math.sin(t * 61.3));
    kamera.rotateY(q * 0.03 * Math.sin(t * 47.1 + 1.3));
    kamera.rotateZ(q * 0.02 * Math.sin(t * 53.7 + 2.1));
    wackeln = Math.max(0, wackeln - dt * 2.5); rueck *= Math.exp(-dt * 11);
    if (rueck < 1e-4) rueck = 0;
    if (rueck > 0 || q > 0.01) versatz = kreuzVersatz(kamera, strahl);
  }
  // der Rückstoß kippt nur das Bild: Kreuz auf den Punkt schieben, den die Kugel wirklich trifft
  const v = versatz[0] || versatz[1] ? `${versatz[0]}px ${versatz[1]}px` : '';
  if (v !== kreuzSchub) { kreuzSchub = v; fadenkreuz.style.translate = v; streuEl.style.translate = v; anz.kreuz.style.translate = v; }
}
let kreuzSchub = '';

let schattenTakt = 0;
/** wohin die Kamera schaut: ich, mein Wagen oder (tot/raus) der Mitspieler, dem ich zuschaue – Schatten, Dinge, Möbel und Rasen dort (21.12.) */
const rutschbild = new Rutschbild(autos.schwaden, HANDY);
andere.rutscht = (id, l, dt) => { if (id !== sitzung.ichId) rutschbild.zeigen(id, l, dt, Math.hypot(l.x - ich.x, l.y - ich.y), pan(l.x, l.y)); };
const sichtOrt = { x: ich.x, y: ich.y, z: ich.z };
function schattenFolgen() {
  const { x, y, z } = sichtOrt;
  sonne.target.position.set(x, z, -y);
  sonne.position.set(x + sonneRichtung.x * 400, z + sonneRichtung.y * 400, -y + sonneRichtung.z * 400);
  schatten.folgen(x, z, -y, sonneRichtung, stadt.geladen);
  // auf Texel einrasten, damit Schatten beim Laufen nicht flimmern
  const texel = (sc.right - sc.left) / stufe.schatten;
  sonne.target.updateMatrixWorld();
  sonne.shadow.camera.updateMatrixWorld();
  sonne.position.x = Math.round(sonne.position.x / texel) * texel; sonne.position.z = Math.round(sonne.position.z / texel) * texel;
  sonne.target.position.x = Math.round(sonne.target.position.x / texel) * texel; sonne.target.position.z = Math.round(sonne.target.position.z / texel) * texel;
}

/** Testzugang: freie Kamera für Vergleichsbilder (Daten-Koordinaten, z absolut) */
let kamFrei: { x: number; y: number; z: number; zx: number; zy: number; zz: number; fov: number } | null = null;
function kameraFreiAnwenden() {
  if (!kamFrei) return;
  kamera.position.set(kamFrei.x, kamFrei.z, -kamFrei.y);
  kamera.lookAt(kamFrei.zx, kamFrei.zz, -kamFrei.zy);
  kamera.fov = kamFrei.fov; kamera.updateProjectionMatrix();
}

// Testzugang für Aufnahmen (Playwright)
const fern: { absicht: Partial<Eingabe_> | null } = { absicht: null };
Object.assign(window, {
  spiel: {
    geraeusche: () => geraeusche, schussZahl, kreuzAufGegner: () => kreuzAufGegner(zielRechnung()), zielRechnung, kugelEnde, trefferVorhersage: () => ({ zahl: trefferVorZahl, bestaetigt: trefferVorBestaetigt, eigen: trefferEigen }), ich, blick, stadt, flieger, kamera, szene, abwurf, THREE, welt, figur, sitzung, andere, zombies, haeuser, moebel, autos, lochAnWand, explosionen, stimmung, feuertonnen, klang,
    horde: (n: number, rMin?: number, rMax?: number) => sitzung instanceof OfflineSitzung ? sitzung.raum.horde.herholen(ich.x, ich.y, n, rMin, rMax) : 0,
    setzen: (x: number, y: number, gier?: number, neig?: number) => {
      ich.x = x; ich.y = y; ich.z = weltHoehe(x, y); ich.vx = ich.vy = 0;
      if (sitzung instanceof OfflineSitzung) Object.assign(sitzung.raum.teilnehmer.get(sitzung.ichId)!.k, { x, y, z: ich.z, vx: 0, vy: 0 });
      if (gier !== undefined) { blick.gier = gier; figurBlick = gier; } if (neig !== undefined) blick.neig = neig;
    },
    fernsteuern: (a: Partial<Eingabe_> | null) => { fern.absicht = a; },
    /** freie Kamera: Augenhöhe h über Gelände, Ziel zh über Gelände; null schaltet zurück */
    kamera_frei: (x: number, y: number, h: number, zx: number, zy: number, zh: number, fov = 62) => {
      kamFrei = { x, y, z: weltHoehe(x, y) + h, zx, zy, zz: weltHoehe(zx, zy) + zh, fov };
    },
    kamera_aus: () => { kamFrei = null; },
    wetter, wolken, umwelt, hausdetail, dinge, kisten, effekte, rundebild, versteck, renderer, weltHoehe, einblenden, verdeckung: () => verdeckung,
    /** offline: Rundenuhr stellen (Sekunden seit Start) */
    zeit: (t: number) => { if (sitzung instanceof OfflineSitzung && sitzung.raum.runde) sitzung.raum.runde.zeit = t; },
    /** offline: Gegenstand direkt ins Inventar */
    /** offline (19.12.): Inhalt der nächsten geschlossenen Kiste ersetzen (Probe Truhenöffnung) – gibt ihre Lage zurück */
    kisteFuellen: (inhalt: [Art, number, number?][]) => {
      if (!(sitzung instanceof OfflineSitzung)) return null;
      const r = sitzung.raum; let best: { id: number; x: number; y: number; z: number; n: number } | null = null, bd = 1e9;
      for (const d of r.dinge.values()) if (d.art === 'kiste') { const e = Math.hypot(d.x - ich.x, d.y - ich.y); if (e < bd) { bd = e; best = d; } }
      if (!best) return null;
      r.kistenInhalt.set(best.id, inhalt.map(([art, n, stufe]) => ({ id: 0, art, n, x: best!.x, y: best!.y, z: best!.z, stufe })));
      return { x: best.x, y: best.y, z: best.z, n: best.n };
    },
    /** offline (19.12.): Ding mit Seltenheit an (x, y) legen */
    legen: (art: Art, x: number, y: number, stufe?: number) => {
      if (!(sitzung instanceof OfflineSitzung)) return;
      const d = { id: 0, art, n: 1, x, y, z: weltHoehe(x, y), stufe };
      sitzung.raum.dingDazu(d, false); dinge.ereignis(['ding+', ...dingZeile(d)]); // Ereignisse zwischen zwei Takten gingen verloren
    },
    gib: (art: Art, n = 1, stufe?: number) => {
      if (!(sitzung instanceof OfflineSitzung)) return;
      const t = sitzung.raum.teilnehmer.get(sitzung.ichId)!;
      aufheben(t.inv, { id: -1, art, n, x: t.k.x, y: t.k.y, z: t.k.z, stufe });
    },
    bereit: () => stadt.ladend === 0 && stadt.geladen > 0 && figur.geladen && zombies.geladen && !(einblenden?.offen),
    schritt: (dt: number) => { FASSADEN_ZEIT.value += dt; bild(dt); },
  },
});

let figurBlick = ich.blick;
// 20.12. Warte-Lobby: Countdown oben, Hinweis; allein mit J oder Knopf sofort abspringen
let warteRest = 0;
const warteEl = document.createElement('div'); warteEl.id = 'warte'; el('mitte-oben').appendChild(warteEl); // 23.12.: unter Uhr und Zone in derselben Spalte
// 20.12.: Zombie-Ecken der Lobby sichtbar – rote Lichtsäule (40 m, von weitem zu sehen), Bodenring 6 m, Schild „Zombies“
let warteMarken: THREE.Group | null = null;
function warteMarkenZeigen(an: boolean) {
  if (rundebild && (rundebild.zonen.length > 0) !== an) rundebild.zonen = an ? warteEcken(wege, START_STANDARD.x, START_STANDARD.y).map(([x, y]) => ({ x, y })) : [];
  if (!an) { if (warteMarken) warteMarken.visible = false; return; }
  if (!warteMarken) {
    warteMarken = new THREE.Group();
    const saeuleMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d')!;
    g.fillStyle = '#000a'; g.beginPath(); g.roundRect(4, 4, 248, 64, 16); g.fill();
    g.fillStyle = '#ff5a40'; g.font = '700 38px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ZOMBIES', 128, 38);
    const schildMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true });
    for (const [x, y] of warteEcken(wege, START_STANDARD.x, START_STANDARD.y)) {
      const h = weltHoehe(x, y);
      const saeule = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 40, 10, 1, true), saeuleMat); saeule.position.set(x, h + 20, -y);
      const ring = new THREE.Mesh(new THREE.RingGeometry(5.4, 6, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(x, h + 0.06, -y);
      const schild = new THREE.Sprite(schildMat); schild.scale.set(4.2, 1.18, 1); schild.position.set(x, h + 4.2, -y);
      for (const o of [saeule, ring, schild]) { o.renderOrder = 5; warteMarken.add(o); }
    }
    szene.add(warteMarken);
  }
  warteMarken.visible = true;
}
function warteZeigen(s: number) {
  const vorher = warteRest; warteRest = s;
  warteMarkenZeigen(s > 0);
  if (s <= 0) { if (vorher > 0) warteEl.classList.remove('an'); return; }
  const allein = sitzung instanceof OfflineSitzung;
  const text = `<b>Warte-Lobby</b> · Absprung in <span></span><small>Waffen liegen hier rundum, Zombies an den roten Säulen · kein Schaden an Spielern</small>` +
    (allein ? `<button>${HANDY ? 'Jetzt abspringen' : 'J – jetzt abspringen'}</button>` : '');
  if (warteEl.dataset.t !== text) { warteEl.innerHTML = text; warteEl.dataset.t = text; const k = warteEl.querySelector('button'); if (k) k.onclick = () => abspringenJetzt(); }
  // nur die Sekunden ändern – der Knopf entstand sonst jede Sekunde neu und schluckte Klicks
  const zeitEl = warteEl.querySelector('span'); if (zeitEl) zeitEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  warteEl.classList.add('an');
}
function abspringenJetzt() { if (sitzung instanceof OfflineSitzung && sitzung.raum.warte > 0) sitzung.raum.warte = 0.001; }
addEventListener('keydown', (ev) => { if (ev.code === 'KeyJ' && warteRest > 0) abspringenJetzt(); });
// Absprung: Hinweis und Höhe unten in der Mitte, solange man in der Luft ist
const luftEl = document.createElement('div');
luftEl.id = 'luft';
el('mitte-unten').appendChild(luftEl); // 23.12.: Tafel in der Spalte Mitte unten
let luftText = '';
function luftHinweis() {
  const l = ich.luft ?? 0, m = Math.max(0, Math.round(ich.z - weltHoehe(ich.x, ich.y)));
  const touch = document.body.classList.contains('touch');
  const hops = touch ? tasteZeichen('springen') : eingabe.geraet === 'pad' ? 'A' : 'Leertaste';
  const text = l === 4 ? (ueberGebiet(ich.x, ich.y) ? `${hops}: ABSPRINGEN · noch ${Math.max(0, Math.ceil((flug?.zu ?? 0) - (flieger?.zeit ?? 0)))} s · ${touch ? 'Karte' : 'M: Karte'}` : 'Gleich über der Stadt – Tür geht auf')
    : l === 1 ? `${m} m · ${touch ? `${tasteZeichen(feuerArt)}: Sturzflug` : eingabe.geraet === 'pad' ? 'Stick steuert · LB: Sturzflug' : 'WASD steuern · Shift: Sturzflug'} · ${m <= 130 ? `${hops}: Gleiter öffnen` : 'Gleiter ab 130 m'}` : l === 2 ? `${m} m · ${touch ? 'Stick' : 'W/S'} schneller/langsamer · ${touch ? 'wischen' : 'Maus'} lenkt` : l === 3 ? `${m} m · Landung auf der Straße` : '';
  if (text !== luftText) { luftText = text; luftEl.innerHTML = text; luftEl.style.display = text ? 'block' : 'none'; }
}
let zieltGerade = false;
const fadenkreuz = el('fadenkreuz');
let rest = 0;
const vorher = { x: ich.x, y: ich.y, z: ich.z, kurs: 0 };
/** Fadenkreuz-Strahl der Kamera als Höhe über den Füßen an der Figur und Steigung je m waagerecht (für Kopftreffer auf dem Server) */
/** Fadenkreuz-Strahl für den Server (Höhe an der Figur + Steigung). Nicht aus der Kamera des letzten Bildes, sondern mit
 *  derselben Rechnung wie kameraSetzen aus dem aktuellen Blick und der aktuellen Position (kein Takt Versatz beim schnellen
 *  Umsehen); Wackeln und Rückstoß bleiben draußen, sie sollen den Treffer nicht verziehen. */
/** Schuss zeigen: Mündung, Spur, Rückstoß, Klang ('vorher' = Vorhersage beim Drücken), Einschlag ('nachher' = Server-Ereignis zum
 *  vorhergesagten Schuss), 'alles' = beides (fremde Schüsse, offline) */
function schussBild(id: number, nr: number, ex: number, ey: number, ez0: number, teil: 'alles' | 'vorher' | 'nachher') {
  const ichId = sitzung.ichId;
  if (id === ichId) schussZahl[teil]++;
      // Auto getroffen: der Server schießt waagerecht auf 1,3 m, die Endhöhe kommt aber aus der Fadenkreuz-Linie – zielte die über das
      // Dach, hingen Spur und Funken in der Luft über dem Wagen (13.12.); dann auf Blechhöhe begrenzen
      const wz = autos.wagenZ(ex, ey, 2.2), ez = wz !== null && ez0 > wz + 1.25 ? wz + 1.25 : ez0;
      const art = ARTEN[nr];
      const von_ = id === ichId ? null : andere.figur(id); if (id !== ichId && !von_) return;
      const fs = von_ ?? figur;
      if (teil !== 'nachher' && id === ichId && (art === 'mp' || art === 'sturm')) {
        // 19.12.: Salve wie auf dem Server mitzählen – Blick klettert (neig < 0 = hoch), seitlich leicht zufällig; Fadenkreuz geht auf
        const takt = DINGE[art].waffe!.pause;
        salveC = zeitJetzt - salveZeit < takt * 2.2 ? salveC + 1 : 0; salveZeit = zeitJetzt;
        const k = Math.min(12, salveC);
        blick.neig = Math.max(-0.9, blick.neig - (art === 'sturm' ? 0.004 : 0.003) * (1 + k * 0.08)); // volles Magazin ≈ 9°
        blick.gier += (Math.random() - 0.5) * (art === 'sturm' ? 0.006 : 0.009) * (1 + k * 0.1);
      }
      const w = von_ ? Math.atan2(ex - von_.wurzel.position.x, ey + von_.wurzel.position.z) : Math.atan2(ex - ich.x, ey - ich.y);
      if (teil !== 'nachher') fs.schiessen(w);
      if (id === ichId && teil !== 'nachher') stoss(art === 'schrot' ? 0.55 : art === 'gewehr' ? 0.45 : art === 'revolver' ? 0.4 : art === 'sturm' ? 0.16 : art === 'mp' ? 0.1 : 0.2, art === 'schrot' ? 0.05 : art === 'gewehr' ? 0.045 : 0.016);
      // Spur und Feuer erst zeichnen, wenn die Figuren dieses Bildes stehen (sonst kämen sie von der Waffenlage des letzten Bildes)
      schussSpuren.push(() => {
      const { x: px, y: pz, z: pyM } = fs.wurzel.position, py = -pyM;
      // 12.12.: Spur/Feuer an der echten Mündung der gehaltenen Waffe (vorher fester Punkt 0,7 m voraus, 0,25 m rechts, 1,0 m hoch);
      // nur wenn die gemessene Mündung plausibel nah an der Figur liegt, sonst der alte Punkt
      const mu = fs.muendung();
      const von: [number, number, number] = mu && Math.hypot(mu[0] - px, mu[1] - py) < 1.6 && Math.abs(mu[2] - pz - 1.1) < 0.9 ? mu
        : [px + Math.sin(w) * 0.7 + Math.cos(w) * 0.25, py + Math.cos(w) * 0.7 - Math.sin(w) * 0.25, pz + 1.0];
      if (teil !== 'nachher') effekte.schuss(von, [ex, ey, ez], art === 'schrot' ? 1.5 : art === 'gewehr' ? 1.3 : art === 'sturm' ? 1.1 : art === 'mp' ? 0.85 : 1, pz, art);
      // Einschlag an Wand/Boden: Kugel endete vor der Weite und dort steht kein Zombie (der bekommt Blut über 'treffer')
      { const weit = DINGE[art].waffe?.weite ?? 0, d = Math.hypot(ex - px, ey - py);
        if (teil !== 'vorher' && d < weit - 0.6 && !zombies.istNah(ex, ey, 0.9) && !figurNah(ex, ey, id)) {
          const amAuto = autos.naheWagen(ex, ey, ez, 2.2), stoff = amAuto ? 'metall' : stoffBei(ex, ey, ez);
          effekte.einschlag(ex, ey, ez, von, art === 'gewehr' ? 1.4 : 1, stoff);
          if (stoff === 'stein') lochAnWand(px, py, ex, ey, ez, art === 'gewehr' ? 1.3 : art === 'schrot' ? 0.7 : 1);
          else if (moebelLoch) effekte.loch(...moebelLoch, (art === 'gewehr' ? 1.3 : art === 'schrot' ? 0.7 : 1) * 0.7);
          if (amAuto) autos.einschuss(von, [ex, ey, ez], effekte.lochMaterial(), art === 'gewehr' ? 1.3 : art === 'schrot' ? 0.7 : 1);
        } }
      if (art === 'schrot' && teil !== 'nachher') {
        // Garbe sichtbar machen: weitere Spuren im Streukegel (rein optisch, der Server rechnet die Kugeln selbst)
        const L = Math.hypot(ex - von[0], ey - von[1]);
        for (let k = 0; k < 7; k++) {
          const ww = w + (Math.random() - 0.5) * 0.16, l = L * (0.55 + Math.random() * 0.45);
          effekte.spur(von, [von[0] + Math.sin(ww) * l, von[1] + Math.cos(ww) * l, ez + (Math.random() - 0.5) * 0.06 * l]);
        }
      }
      if (teil !== 'nachher') { klang.schuss(art, Math.hypot(px - ich.x, py - ich.y), pan(px, py)); umwelt.knall(px, py); }
      if (teil !== 'nachher' && id !== ichId) geraeusche.schuss(px, py);
      });
}
const schussSpuren: (() => void)[] = [];
/** 20.12. (Robin: „Spieler treffen gefühlt nicht möglich“): Fadenkreuz wird rot, wenn die Kugel – wie der Server sie rechnet –
 *  einen Zombie oder Gegner träfe (0,45 m seitlich, vor der ersten Wand) */
let zielRot = false;
function kreuzAufGegner(zr: ZielRechnung | null, quer = 0.45): boolean {
  if (!zr || !inv?.fern || fernrohrAnteil > 0.5) return false;
  const fx = Math.sin(zr.zielG), fy = Math.cos(zr.zielG), D = welt.strahl(zr.ox, zr.oy, zr.ox + fx * zr.weite, zr.oy + fy * zr.weite, ich.z + SCHUSS_H, sitzung.team, false, zr.zielK * zr.weite) * zr.weite;
  const trifft = (x: number, y: number, z: number) => {
    const dx = x - zr.ox, dy = y - zr.oy, vor = dx * fx + dy * fy, h = ich.z + SCHUSS_H + zr.zielK * vor - z;
    return vor > 0.2 && vor < D && Math.abs(dx * fy - dy * fx) <= quer && h >= -1.2 && h <= 3.2;
  };
  for (const z of zombies.gezeigte()) if (trifft(z.x, z.y, z.z)) return true;
  for (const o of andere.gegnerOrte()) if (trifft(o.x, o.y, o.z)) return true;
  return false;
}
function zielStrahl(): { zielA: number; zielS: number } | null {
  return strahlAnFigur(kameraStrahl(ich.x, ich.y, ich.z), ich.x, ich.y, ich.z);
}
/** 22.12.: Punkt unter dem Fadenkreuz (Wand in ihrer Höhe, Boden, Zombie oder Spieler) und die Kugelbahn von der Waffe dorthin. Die
 *  Schulterkamera sitzt seitlich; mit fester Richtung läge die Kugel auf jeder Entfernung daneben (Probe `fernrohrtreffer.cjs`) */
interface ZielRechnung { zielA: number; zielS: number; zielG: number; zielK: number; zielSeite: number; ox: number; oy: number; /** Waffe → Zielpunkt */ weit: number; weite: number }
function zielRechnung(): ZielRechnung | null {
  const s = zielStrahl(); if (!s) return null;
  const g = blick.gier, fx = Math.sin(g), fy = Math.cos(g), rx = Math.cos(g), ry = -Math.sin(g), sx = ich.x + rx * schulterWeit, sy = ich.y + ry * schulterWeit, hz = ich.z + s.zielA, L = 130;
  let D = welt.strahl(sx, sy, sx + fx * L, sy + fy * L, hz, sitzung.team, false, s.zielS * L) * L;
  for (let t = 1, vor = Math.max(0.1, hz - weltHoehe(sx, sy)); t < D; t++) { const u = hz + s.zielS * t - weltHoehe(sx + fx * t, sy + fy * t); if (u < 0) { D = t - 1 + vor / (vor - u); break; } vor = u; }
  for (const z of [...zombies.lebende(), ...andere.orte()]) {
    const dx = z.x - sx, dy = z.y - sy, vor = dx * fx + dy * fy, h = hz + s.zielS * vor - ('z' in z ? z.z as number : ich.z);
    if (vor > 1.5 && vor < D && Math.abs(dx * rx + dy * ry) < 0.7 && h > -0.6 && h < 2.6) D = vor;
  }
  D = Math.max(0.3, D); // dicht vor der Wand liegt der Punkt fast seitlich neben der Figur
  const zielSeite = schulterWeit < 0 ? -1 : 1, [ox, oy] = schussUrsprung(welt, ich.x, ich.y, ich.z, g, zielSeite, sitzung.team), px = sx + fx * D, py = sy + fy * D, weit = Math.hypot(px - ox, py - oy);
  return { ...s, zielG: Math.round(Math.atan2(px - ox, py - oy) * 1e4) / 1e4, zielK: Math.round(((s.zielA + s.zielS * D - SCHUSS_H) / weit) * 1e4) / 1e4, zielSeite, ox, oy, weit, weite: (inv?.fern && DINGE[inv.fern].waffe?.weite) || 30 };
}
/** Wo die Kugel wirklich endet (Wand oder Boden), Spielkoordinaten */
function kugelEnde(zr: ZielRechnung): [number, number, number, number] {
  const L = kugelWeg(welt, weltHoehe, zr.ox, zr.oy, ich.z, zr.zielG, zr.weite, zr.zielK, sitzung.team);
  return [zr.ox + Math.sin(zr.zielG) * L, zr.oy + Math.cos(zr.zielG) * L, ich.z + SCHUSS_H + zr.zielK * L, L];
}
/** Ecke, Tür oder Mauer zwischen Waffe und Zielpunkt: ein kleines Kreuz zeigt, wo die Kugel stattdessen einschlägt */
const sperrEl = document.createElement('div'); sperrEl.id = 'sperre'; document.body.appendChild(sperrEl);
const _sperre = new THREE.Vector3();
function sperreZeigen(zr: ZielRechnung | null) {
  let an = false;
  if (zr) {
    const [x, y, z, L] = kugelEnde(zr);
    if (L < Math.min(zr.weit, zr.weite) - 0.15) { _sperre.set(x, z, -y).project(kamera); an = _sperre.z < 1 && Math.abs(_sperre.x) < 1 && Math.abs(_sperre.y) < 1; if (an) sperrEl.style.transform = `translate(${((_sperre.x + 1) / 2 * innerWidth).toFixed(0)}px,${((1 - _sperre.y) / 2 * innerHeight).toFixed(0)}px)`; }
  }
  document.body.classList.toggle('schuss-gesperrt', an);
}
// Kiste öffnen per Halten (13.12.): solange der Hinweis „Kiste öffnen“ zeigt, geht „nutzen“ erst nach 0,6 s gedrückt raus
const KISTE_HALTEN = 0.6;
let zielKiste = false, kisteHalten = 0;
function kisteNutzen(gedrueckt: boolean): boolean {
  if (!gedrueckt) { kisteHalten = 0; return false; }
  if (!zielKiste && kisteHalten === 0) return true;
  kisteHalten += 1 / TAKT;
  kisteBlickBis = zeitJetzt + (kisteHalten >= KISTE_HALTEN ? 1.6 : 0.15);
  return kisteHalten >= KISTE_HALTEN;
}
/** 19.12. Nacht: Kistenblick – beim Halten und 1,6 s nach dem Aufspringen rückt die Kamera nach rechts oben und etwas näher,
 *  sonst steht die Figur genau zwischen Kamera und Kiste (Probe truhe.cjs SCHULTER=1: Truhe ganz verdeckt) */
let kisteBlickBis = -9, kisteAnteil = 0, kisteSeite = 1;
kisten.aufgegangen = (x, y, z) => { if (Math.hypot(x - ich.x, y - ich.y) < 2.2 && Math.abs(z - ich.z) < 1.5) kisteBlickBis = Math.max(kisteBlickBis, zeitJetzt + 1.6); };
function festerTakt(s: Steuerung) {
  vorher.x = ich.x; vorher.y = ich.y; vorher.z = ich.z; vorher.kurs = ich.kurs ?? 0;
  // Absprung: solange der Ladebildschirm steht, keine Eingaben – der Server hält Springer ohne erste Eingabe in der Luft
  if (!ladeFertig && !params.has('aufnahme')) { sitzung.takt(); return; }
  if (eingabe.abgebrochen) { eingabe.abgebrochen = false; wurfHalten = false; }
  const bauJetzt = bauZeit > 0 ? bauWahl : 0;
  const imVersteck = !!versteck?.drin;
  // Granate oder Molotow in der Hand: Feuertaste halten zielt, loslassen wirft (wie Taste F)
  const hart = inv ? artInHand(inv) : 'faust', wurfHand = DINGE[hart].typ === 'wurf', haelt = !!s.werfen || (wurfHand && s.schiessen);
  const granaten_ = inv ? zahlVon(inv, 'granate') : 0, molotows_ = inv ? zahlVon(inv, 'molotow') : 0;
  const e: Eingabe_ = { seq: ++seq, vor: s.vor, seit: s.seit, rennen: s.geraet === 'touch' && ich.luft === 1 ? s.schiessen : s.rennen && !s.zielen, springen: s.springen, blick: blick.gier,
    zielen: s.zielen, schuss: s.schiessen && !wurfHand, nutzen: amBoden.ziel ? s.nutzen : kisteNutzen(s.nutzen), versteck: s.versteck || versteckKlick > 0, wechseln: s.wechseln && !wurfHalten, nachladen: s.nachladen, rutschen: s.rutschen || undefined, umsetzen, lagern, heilen: s.heilen && !(imVersteck && bauJetzt), lager: s.lager || lagerKlick > 0, werfen: !haelt && wurfHalten && !imVersteck, wurfArt: wurfWahl, platz: platzKlickZeit > 0 ? platzKlick : s.platz ? s.platz : s.rad && inv && !rucksack.offen ? naechsterPlatz(inv, s.rad) + 1 : undefined, bauen: bauJetzt || undefined, ablegen, ...(fern.absicht ?? {}) };
  if (fern.absicht?.blick !== undefined) blick.gier = fern.absicht.blick;
  const zr = e.zielen || e.schuss || e.werfen ? zielRechnung() : null;
  if (zr) { e.zielA = zr.zielA; e.zielS = zr.zielS; if (!e.werfen) { e.zielG = zr.zielG; e.zielK = zr.zielK; e.zielSeite = zr.zielSeite; } } // Kugel läuft aufs Fadenkreuz zu (Laufrichtung bleibt am Blick)
  if (e.schuss && andere.sichtTick > 0 && !params.has('ohneausgleich')) e.sicht = Math.round(andere.sichtTick * 100) / 100; // 20.12.: Verzögerungsausgleich
  if (e.schuss && zombies.sichtTick > 0 && !params.has('ohneausgleich')) e.zsicht = Math.round(zombies.sichtTick * 100) / 100;
  vorPause = Math.max(0, vorPause - 1 / TAKT);
  if (schussVorhersage && e.schuss && !e.werfen && zr && inv?.fern && inv.fern !== 'werfer' && inv.laden <= 0
    && (ich.fz ?? -1) < 0 && vorPause <= 0 && inv.magazin - schussVorher.length > 0) {
    const w = mitStufe(DINGE[inv.fern].waffe!, inv.fernStufe ?? 0);
    vorPause = w.pause;
    const [ex, ey, ez, L] = kugelEnde(zr);
    schussVorher.push(zeitJetzt);
    schussBild(sitzung.ichId, ARTEN.indexOf(inv.fern), ex, ey, ez, 'vorher');
    // 20.12. (Robin: „keine Verzögerung“): Fadenkreuz rot auf einem Gegner → Trefferkreuz und -klang sofort, nicht erst mit der
    // Server-Antwort (~100 ms). Die Antwort bringt Zahl, Blut und Rot für tödlich; ihr weißes Kreuz entfällt dann (trefferVor)
    if (kreuzAufGegner(zr, VORHER_QUER)) { trefferVor.push(zeitJetzt); trefferVorZahl++; trefferZeigen(false); klang.treffer(true, Math.min(20, L), 0); }
  }
  wurfHalten = haelt && !imVersteck && !!(granaten_ || molotows_);
  // Wahl gültig halten: nur, was man hat; beim Halten Q = umschalten (wenn beides da)
  if (wurfHand) wurfWahl = hart === 'molotow' ? 1 : 0; else if (!granaten_ && molotows_) wurfWahl = 1; else if (!molotows_) wurfWahl = 0;
  if (wurfHalten && !wurfHand && inv && s.wechseln && !wahlTaste && granaten_ && molotows_) { wurfWahl = 1 - wurfWahl; invZeigen(inv); }
  wahlTaste = s.wechseln;
  if (wurfHalten) granaten.vorschau(true, ich.x, ich.y, ich.z, blick.gier, zielStrahl()?.zielS, ich.vx ?? 0, ich.vy ?? 0, wurfWahl === 1); else granaten.vorschau(false);
  offen.push(e);
  zieltGerade = !!e.zielen;
  if (offen.length > 90) offen.shift();
  sitzung.senden(e);
  bewegen(ich, e, 1 / TAKT, welt, weltHoehe, sitzung.team); rammbild.takt(ich, 1 / TAKT, true);
  sitzung.takt();
}

let stoehnZeit = 2;
function hudZeichnen(dt: number) {
  // tot, gerettet oder Rundenende: kein Aufheben-Hinweis (schien durch den halbdurchsichtigen Endbildschirm)
  const imAuto = (ich.fz ?? -1) >= 0, kann = meinLeben > 0 && !binRaus && !imAuto && !ich.kriecht;
  amBoden.zeichnen(kamera, kann && !(ich.luft ?? 0), !!ich.kriecht && meinLeben > 0 && !binRaus, meinLeben);
  anzeige.hilfeAusweichen(); // 23.12.: Zeichen der Umgehauenen nicht auf Knöpfe und Tafeln
  anzeige.amBoden(!!ich.kriecht && meinLeben > 0 && !binRaus, meinLeben, ich.x, ich.y, blick.gier); // 23.12.: Tafel mit Restzeit und Richtung
  const d = kann ? dinge.naechstes(ich.x, ich.y, ich.z) : null;
  const kisteD = kann ? kisten.naechsteZu(ich.x, ich.y, ich.z) : -1;
  zielKiste = false;
  const vh = !kann || (ich.luft ?? 0) > 0 ? null : versteck?.hinweis(ich.x, ich.y, inv, eingabe.geraet === 'pad' ? 'Steuerkreuz links' : eingabe.geraet === 'touch' ? tasteZeichen('versteck') : 'X', eingabe.geraet === 'pad' ? 'Steuerkreuz hoch' : eingabe.geraet === 'touch' ? tasteZeichen('lager') : 'G');
  const an = kann ? autos.naechstes(ich.x, ich.y, ich.z) : null;
  const tasteE = eingabe.geraet === 'pad' ? 'X' : eingabe.geraet === 'touch' ? tasteZeichen('nutzen') : 'E'; // 23.12.: am Handy dasselbe Zeichen wie auf dem Knopf
  if (imAuto) {
    const touch = eingabe.geraet === 'touch';
    setzeHtml(anz.hinweis, `<kbd>${tasteE}</kbd>aussteigen` + (ich.platz === 0 ? (touch ? ` · Stick: Gas und Lenken · ${tasteZeichen('springen')} halten: driften · ${tasteZeichen(feuerArt)} hupen` : eingabe.geraet === 'pad' ? ' · Stick: Gas und Lenken · A halten: driften · RT hupt' : ' · W/S Gas/Bremse · A/D lenken · Shift: Kick und Boost · Leertaste halten: driften · Maus links hupt') : ' · als Mitfahrer zielen und schießen'));
    setzeStil(anz.hinweis, 'display', 'block');
  } else if (amBoden.ziel) {
    setzeHtml(anz.hinweis, `<kbd>${tasteE}</kbd>${amBoden.ziel.name} hochholen (halten)<i class="halten"><b style="width:${amBoden.ziel.hilfe}%"></b></i>`);
    setzeStil(anz.hinweis, 'display', 'block');
  } else if (an && an.platz >= 0 && (!d || an.d < 2.8)) {
    setzeHtml(anz.hinweis, `<kbd>${tasteE}</kbd>${an.platz === 0 ? 'Auto fahren' : 'einsteigen (Mitfahrer)'}`);
    setzeStil(anz.hinweis, 'display', 'block');
  } else if (kisteD >= 0 && (!d || kisteD + 0.5 < Math.hypot(d.x - ich.x, d.y - ich.y))) {
    zielKiste = true;
    const p = Math.min(100, (kisteHalten / KISTE_HALTEN) * 100);
    setzeHtml(anz.hinweis, `<kbd>${tasteE}</kbd>${kisten.naechsteSorte === 3 ? 'Spind' : 'Kiste'} öffnen (halten)<i class="halten"><b style="width:${p.toFixed(0)}%"></b></i>`);
    setzeStil(anz.hinweis, 'display', 'block');
  } else if (d) {
    const taste = tasteE;
    const info = DINGE[d.art];
    // 19.12. Abend: Waffen mit Stufe in Farbe und Pfeil – besser (▲ grün) / schlechter (▼ rot) als die eigene im selben Platz
    let name = info.name, pfeil = '';
    if ((info.typ === 'fern' || info.typ === 'nah') && inv) {
      const st = d.stufe;
      if (st > 0) name = `<b style="color:${stufeCss(st)}">${STUFEN[st].name} ${info.name}</b>`;
      const eigene = info.typ === 'fern' ? besteFern(inv)?.p ?? null : inv.nah === 'faust' ? null : { art: inv.nah, stufe: inv.nahStufe };
      const neu = waffenWert(d.art, st), alt = eigene ? waffenWert(eigene.art, eigene.stufe) : 0;
      if (!eigene || neu > alt * 1.02) pfeil = ' <b style="color:#5ee05e">▲</b>'; else if (neu < alt * 0.98) pfeil = ' <b style="color:#ff6a5a">▼</b>';
    }
    // alle Plätze belegt: sagen, was dafür fällt
    if (inv && (info.typ === 'fern' || STAPEL_MAX[d.art]) && inv.plaetze.every((p) => p) && !stapelFrei(inv, d.art)) {
      const h = inHand(inv); pfeil += h ? ` <small>gegen ${DINGE[h.art].name}</small>` : ' <small>· Plätze voll, erst einen in die Hand nehmen</small>';
    }
    setzeHtml(anz.hinweis, `<kbd>${taste}</kbd>${name}${d.n > 1 && info.typ !== 'fern' ? ` (${d.n})` : ''} ${info.typ === 'wert' ? `· ${info.wert} Punkte` : 'aufheben'}${pfeil}`);
    setzeStil(anz.hinweis, 'display', 'block');
  } else {
    const h = vh;
    if (h) { setzeHtml(anz.hinweis, h); setzeStil(anz.hinweis, 'display', 'block'); } else setzeStil(anz.hinweis, 'display', 'none');
  }
  if (versteck && (meinLeben <= 0 || binRaus)) versteck.drin = false;
  versteck?.panelZeigen();
  versteck?.zeichnen(kamera, sichtOrt.x, sichtOrt.y, meinLeben > 0 && !binRaus && Math.hypot(ich.x - sichtOrt.x, ich.y - sichtOrt.y) < 60);
  if (rucksack.offen) rucksack.zeichnen();
  document.body.classList.toggle('im-versteck', !!versteck?.drin);
  document.body.classList.toggle('versteck-moeglich', !!vh && !vh.startsWith('Fremdes'));
  document.body.classList.toggle('lager-moeglich', !!versteck?.drin || !!vh?.startsWith('Fremdes'));
  if (bauZeit > 0) bauZeit -= dt;
  if (versteckKlick > 0) versteckKlick -= dt;
  if (lagerKlick > 0) lagerKlick -= dt;
  if (platzKlickZeit > 0) platzKlickZeit -= dt;
  if (fortschritt) {
    fortschritt.rest -= dt;
    setzeStil(anz.balken, 'display', 'block');
    setzeStil(anz.balkenWert, 'width', `${Math.round(Math.min(100, (1 - fortschritt.rest / fortschritt.dauer) * 100))}%`);
    if (fortschritt.rest <= 0) fortschritt = null;
  } else setzeStil(anz.balken, 'display', 'none');
  if (meldungZeit > 0) { meldungZeit -= dt; if (meldungZeit <= 0) anz.meldung.style.opacity = '0'; }
  for (const s of zombies.neueLaeufer(ich.x, ich.y, 45)) if (zeitJetzt - rudelKlang > 1.2) { rudelKlang = zeitJetzt; klang.schrei(s.d, pan(s.x, s.y), 1.45); } // 20.12.: Läufer-Rudel kreischt
  for (const s of zombies.neueSchreie(ich.x, ich.y, 60)) { klang.schrei(s.d, pan(s.x, s.y)); effekte.schreiWelle(s.x, s.y, weltHoehe(s.x, s.y), SCHREI_WEITE); } // Schreier entdeckt jemanden (13.12.), Welle sichtbar (20.12.)
  { const an = (ich.luft ?? 0) === 0 && meinLeben > 0 && !binRaus; geraeusche.sichtbar(an); if (an) geraeusche.zeichnen(ich.x, ich.y, blick.gier, zombies.naheUnruhige(ich.x, ich.y, 22)); } // nicht im Flug/tot/raus
  stoehnZeit -= dt;
  if (stoehnZeit <= 0) {
    stoehnZeit = 0.8 + Math.random() * 1.6;
    const nahe = [...zombies.naheJaeger(ich.x, ich.y, 28)];
    if (nahe.length) { const z = nahe[Math.floor(Math.random() * nahe.length)]; klang.stoehnen(z.d, pan(z.x, z.y)); }
    // 20.12.: Hinterhalt – ein lauernder Zombie im Haus knurrt leise, wenn man auf 8 m herankommt (tief, gedämpft)
    else { const l = [...zombies.lauernde(ich.x, ich.y, 8)]; if (l.length) { const z = l[0]; klang.knurren(z.d, pan(z.x, z.y)); stoehnZeit += 1.5; } }
  }
}

let platzOffen = 0, rudelKlang = -9, schussOffen = false;
const TIPP_TASTEN = ['springen', 'nutzen', 'versteck', 'nachladen', 'heilen', 'wechseln'] as const, tippOffen = new Set<(typeof TIPP_TASTEN)[number]>();
/** 20.12.: vorhergesagte Treffer (Zeitpunkte), Zähler für Proben */
const trefferVor: number[] = [];
/** Vorhersage nur im Kern der Figur (Server-Radius 0,42 m + Streuung) – sonst Trefferkreuz ohne Treffer */
const VORHER_QUER = 0.3;
let trefferVorZahl = 0, trefferVorBestaetigt = 0, trefferEigen = 0;
let fpsZeit = 0, fpsZahl = 0, fps = 0, kachelZeit = 0, kachelSchritt = 0;
/** Trefferstopp (Sekunden): Animationen von Figur und Zombies stehen kurz still – Gewicht beim Nahkampftreffer; Spiellogik läuft weiter */
let trefferStopp = 0;
// Ladebildschirm weg, sobald um die Figur alles da ist: keine Kachel mehr unterwegs (0,6 s am Stück), Figur geladen,
// mindestens 1,5 s Schleife (Kacheln am echten Startort angestoßen); spätestens nach 45 s trotzdem weg. ?aufnahme: sofort.
let ladeFertig = false, ladeZeit = 0, ladeRuhig = 0;
let shaderFertig = false, shaderGestartet = false;
let aoVonHand = false;
const einlauf = { zeit: 0, folge: 0, seit: 0 };
// 20.12. (`notizen/skinuebersetzen.cjs`: eine neu auftauchende Figur übersetzte je Skin 0–4 Programme – Astronaut 4 –, mitten im Spiel,
// sobald der erste andere Spieler mit dem Skin in Sicht kam; Robin: „anfangs 10 FPS, mit der Zeit 25–30“): beim Einlaufen hinter dem
// Ladebildschirm je Skin eine Figur nah und eine in Fernfassung vor die Kamera stellen – so werden Haupt-, Schatten- und Normalen-
// Programme jetzt übersetzt. Danach aus der Szene, aber nicht entsorgen (sonst gibt three die Programme wieder frei).
let skinsWarm = false;
const skinsWarmFiguren: Figur[] = [];
function skinsVorwaermen() {
  skinsWarm = true;
  const g = new THREE.Group();
  const waffen = ARTEN.map((_, nr) => nr).filter((nr) => ['nah', 'fern'].includes(DINGE[ARTEN[nr]].typ) && ARTEN[nr] !== 'faust');
  SKINS.forEach((s, i) => {
    for (const fern of [false, true]) {
      const f = new Figur(s); f.fern(fern); skinsWarmFiguren.push(f);
      f.waffe(waffen[(i * 2 + +fern) % waffen.length], 1 + (i % 4)); // 21.12.: auch die Waffen in der Hand (samt Seltenheitsfarbe) vorher übersetzen
      const v = new THREE.Vector3((i - SKINS.length / 2) * 0.9, -1.2, fern ? -9 : -5).applyQuaternion(kamera.quaternion).add(kamera.position);
      f.wurzel.position.copy(v); g.add(f.wurzel);
    }
  });
  // Schatten einzelner Gegenstände (Waffe in der Hand): sonst 200 ms Standbild beim ersten Aufheben (`notizen/schattenprogramme.cjs`).
  // Alle Schatten teilen sich in three EIN Material; ob es mit oder ohne Textur übersetzt wird, entscheidet der erste Gegenstand nach einem
  // instanzierten. Darum die feste Reihenfolge: instanziert → ohne Textur → instanziert → mit Textur
  const wuerfel = new THREE.BoxGeometry(0.1, 0.1, 0.1), ohne = new THREE.MeshStandardMaterial({ color: 0x777777 });
  const mit = new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array([119, 119, 119, 255]), 1, 1) }); mit.map!.needsUpdate = true;
  for (const o of [new THREE.InstancedMesh(wuerfel, ohne, 1), new THREE.Mesh(wuerfel, ohne), new THREE.InstancedMesh(wuerfel, ohne, 1), new THREE.Mesh(wuerfel, mit)]) {
    if (o instanceof THREE.InstancedMesh) o.setMatrixAt(0, new THREE.Matrix4());
    o.castShadow = true; o.position.set(0, 0, -5).applyQuaternion(kamera.quaternion).add(kamera.position); g.add(o);
  }
  szene.add(g); skinsWarmGruppe = g;
  kampfVorwaermen();
}
/** 21.12. (Robin: „Rakete trifft ein, freezt immer noch“, `notizen/raketenruckler.cjs`: 1. Schuss 300 + 170 ms, danach 17): das Vorab-
 *  Übersetzen reicht unter Windows nicht – ANGLE baut den letzten Teil jedes Programms erst beim ersten echten Zeichnen. Daher hinter
 *  dem Ladebildschirm, wenn schon gezeichnet wird, einmal alles abfeuern, was im Kampf aufblitzt. Ohne Klang, danach leer geräumt. */
function kampfVorwaermen() {
  const v = new THREE.Vector3(0, 0, -7).applyQuaternion(kamera.quaternion).add(kamera.position);
  const x = v.x, y = -v.z, z = v.y, r = new THREE.Vector3(1, 0, 0).applyQuaternion(kamera.quaternion);
  const von: [number, number, number] = [x - r.x, y + r.z, z], bis: [number, number, number] = [x + r.x, y - r.z, z];
  explosionen.explosion(v, 0.5); explosionen.schein(v);
  for (const art of ['pistole', 'schrot', 'gewehr']) effekte.schuss(von, bis, 1, z - 1, art);
  for (const stoff of ['stein', 'metall', 'holz', 'glas', 'schild'] as const) effekte.einschlag(x, y, z, von, 1, stoff);
  effekte.fleck(x, y, z - 1); effekte.schreiWelle(x, y, z - 1, 3);
  granaten.rakete(-1, x - r.x, y + r.z, z, r.x * 0.5, -r.z * 0.5, 0); granaten.wurf(-2, x, y, z, 0, 0, 0); granaten.wurf(-3, x, y, z, 0, 0, 0, true);
  granaten.vorschau(true, x, y, z - 1, 0, 0);
  // Anzeige ebenso (`notizen/anzeigehaenger.cjs`: erster Waffenfund mit Anzeige 180 + 70 + 50 ms, ohne Anzeige 0): Fundkarte und
  // aufleuchtende Leiste einmal fast durchsichtig ÜBER dem Ladebildschirm zeigen – was verdeckt ist, bereitet der Browser nicht vor
  document.body.classList.add('anzeige-warm'); fundZeigen('pistole', 3);
  for (const p of hotbarPlaetze) { p.d.style.boxShadow = `inset 0 -4px 0 ${stufeCss(3)}, 0 0 13px ${stufeCss(3)}88`; p.d.classList.add('neu', 'aktiv'); if (!p.img.src) { p.img.src = dinge.bildVon('pistole', renderer); p.img.style.display = ''; p.art = ''; } }
}
function kampfWarmEnde() {
  document.body.classList.remove('anzeige-warm'); clearTimeout(fundKarteAus); fundKarte.style.opacity = '0';
  for (const p of hotbarPlaetze) { p.d.classList.remove('neu', 'aktiv'); p.d.style.boxShadow = ''; p.art = '?'; }
  hotbarAlt = null; if (inv) hotbarZeigen(inv);
  explosionen.leeren(); granaten.weg(-1); granaten.weg(-2); granaten.weg(-3); granaten.vorschau(false); }
let skinsWarmGruppe: THREE.Group | null = null, skinsWarmBilder = 0;
/** alle Vorwärm-Figuren geladen und mindestens 3 Bilder gezeichnet (höchstens bis 8 s Einlauf, dann geht es trotzdem los) */
function skinsWarmFertig() {
  if (!skinsWarmGruppe) return true;
  // nie aussortieren: die Figuren stehen vor der Kamera, aber oft außerhalb des Sonnenschatten-Ausschnitts – dann fehlte das Schattenprogramm
  // der Waffe in der Hand (gemessen: 200 ms Standbild beim ersten Aufheben)
  skinsWarmGruppe.traverse((o) => { o.frustumCulled = false; });
  if (skinsWarmFiguren.every((f) => f.geladen) && zombies.vorwaermen(kamera)) skinsWarmBilder++;
  return skinsWarmBilder >= 3;
}
const kachelStand = new Fortschritt(); let ladeSeit = 0;
function ladenPruefen(dt: number) {
  modellVorfahrt.weiter();
  ladeZeit += dt;
  // 23.12.: erst alle Kacheln in Sichtweite; dauert es auf langsamer Leitung länger, genügen die Nachbarkacheln (nach 25 s) und am Ende
  // die eigene (nach 50 s), der Rest kommt im Spiel. Ohne die eigene geht es nie los – man stünde im Leeren
  // (echte Zeit: ladeZeit läuft langsamer, solange das Laden die Bilder aufhält)
  ladeSeit ||= performance.now(); const echt = (performance.now() - ladeSeit) / 1000;
  const sicht = stadt.inSicht(echt > 50 ? 0 : echt > 25 ? 120 : Infinity), stadtDa = sicht.gesamt > 0 && sicht.offen === 0;
  // erster Durchlauf: Szene steht (alle Lichter da) → Fassaden-Programme parallel übersetzen
  // erst wenn Kacheln + Figur da sind (oder nach 20 s): dann übersetzt compileAsync alles, was in der Szene ist, im Hintergrund
  if (!shaderGestartet && ((stadtDa && figur.geladen && zombies.geladen) || (ladeZeit > 20 && stadt.geladen > 0) || ladeZeit > 40)) { shaderGestartet = true; const t = performance.now(); stadt.vorbereiten(renderer, kamera, szene).then(() => { shaderFertig = true; console.info('Fassaden-Shader bereit nach', Math.round(performance.now() - t), 'ms'); }); }
  const ruhig = stadtDa && figur.geladen && shaderFertig;
  ladeRuhig = ruhig ? ladeRuhig + dt : 0;
  const n = stadt.geladen, alle = stadt.inSicht(), balken = kachelStand.stand(alle.da, alle.gesamt), mb = Math.round(stadt.leitung.bytes / 1e6);
  ladeSchritt(0.45 + 0.5 * balken.anteil * Math.min(1, ladeZeit / 1.5), !stadtDa ? `Häuser in der Nähe werden geladen … ${balken.geladen}/${balken.gesamt}${mb > 1 ? ` (${mb} MB)` : ''}` : shaderFertig ? 'Gleich geht’s los …' : 'Grafik wird vorbereitet …');
  // hängt es nach 12 s noch ohne eine einzige Kachel: AO aus (auch für die nächsten Starts)
  if (ladeZeit > 12 && n === 0 && stadt.leitung.bytes > 4e6 && verdeckung) { verdeckung = null; localStorage.setItem('raid-ohneao', '1'); }
  // 20.12. (Robin: „anfangs 10 FPS … alle richtig vorladen und mit vollen FPS einsteigen“): nach dem Laden noch hinter dem
  // Ladebildschirm einlaufen lassen – gezeichnet wird schon (shaderFertig), die ersten Bilder übersetzen Restprogramme, laden
  // Texturen hoch und die dynamische Auflösung regelt nach. Weg erst nach 20 flüssigen Bildern in Folge (< 70 ms), höchstens 8 s.
  const bereit = params.has('aufnahme') || (ladeZeit > 1.5 && ladeRuhig > 0.6) || ladeZeit > (shaderFertig && stadt.inSicht(0).offen === 0 ? 45 : 180);
  if (bereit && !params.has('aufnahme') && shaderFertig) {
    einlauf.zeit += dt; einlauf.folge = dt < 0.07 ? einlauf.folge + 1 : 0; einlauf.seit ||= performance.now();
    if (!skinsWarm) skinsVorwaermen();
    if (einlauf.zeit < 0.05) ladeSchritt(0.97, 'Gleich geht’s los …');
    const bilderDa = dinge.bildVorrat(renderer); // Hotbar-Bildchen (vorher 1. Fund = Standbild)
    if ((einlauf.folge < 20 || !skinsWarmFertig() || !bilderDa || !stadt.fassadenFertig) && einlauf.zeit < 8 && performance.now() - einlauf.seit < 12000) return; // dt ist gedeckelt: auf langsamen Geräten wären aus 8 s sonst 40 s geworden
    console.log(`[laden] eingelaufen nach ${einlauf.zeit.toFixed(1)} s`);
  }
  if (bereit) {
    ladeFertig = true; modelleFrei = true; modellVorfahrt.weiter();
    if (skinsWarmGruppe) { szene.remove(skinsWarmGruppe); skinsWarmGruppe = null; kampfWarmEnde(); zombies.vorwaermenEnde(); }
    // 20.12.: offline lief der Lobby-Countdown schon hinter dem Ladebildschirm (28 s Laden → nur noch 16 s Lobby) – ab hier neu
    if (sitzung instanceof OfflineSitzung && sitzung.raum.warte > 0) sitzung.raum.warte = OFFLINE_LOBBY;
    if (sitzung instanceof OnlineSitzung) sitzung.geladen(); ladeSchritt(1, 'Los!');
    // 13.12.: sofort entfernen – die 0,6-s-Überblendung des bildschirmfüllenden Verlaufs kostete ~120 ms Standbild (GPU/Compositing,
    // Hauptthread dabei untätig); mit hartem Schnitt 0 Hänger in fluglag
    ladebild.ende(); const l = document.getElementById('laden'); l?.remove();
  }
}
// 13.12.: leere Instanznetze (count 0) zeichnete Three trotzdem, auch im Schattenpass – am Markt (Handy) ~55 von 215 Aufrufen.
// Vor jedem Bild ausblenden; nur selbst Ausgeblendete werden wieder eingeblendet (eigenes visible=false der Module bleibt unberührt).
const instanzNetze: THREE.InstancedMesh[] = [];
let leerVersteckt = new Set<THREE.InstancedMesh>(), instanzSuche = 0;
function leereAusblenden(dt: number) {
  instanzSuche -= dt;
  if (instanzSuche <= 0) {
    instanzSuche = 2; instanzNetze.length = 0;
    szene.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) instanzNetze.push(o as THREE.InstancedMesh); });
    const noch = new Set(instanzNetze); leerVersteckt = new Set([...leerVersteckt].filter((n) => noch.has(n)));
  }
  for (const n of instanzNetze) {
    if (n.count === 0) { if (n.visible) { n.visible = false; leerVersteckt.add(n); } }
    else if (leerVersteckt.has(n)) { n.visible = true; leerVersteckt.delete(n); }
  }
}

/** 20.12. (Robin: „anfangs 10 FPS, online in der App schlimmer“): dynamische Auflösung – alle 1,5 s FPS messen; unter 24 den
 *  Pixelfaktor in 0,15-Schritten senken (Handy bis 0,7, PC bis 0,75), über 42 in 0,1-Schritten zurück bis stufe.pixel.
 *  Am Handy zählt meist die Grafikkarte (Füllrate); ?aufnahme und ?pixelfest bleiben fest (Bilder vergleichbar). */
const pixelDyn = { an: !params.has('aufnahme') && !params.has('pixelfest'), wert: stufe.pixel, zeit: 0, bilder: 0, zaeh: 0, nach: 0, min: HANDY ? 0.7 : 0.75 };
function pixelRegeln(dt: number) {
  if (!pixelDyn.an) return;
  pixelDyn.zeit += dt; pixelDyn.bilder++;
  if (pixelDyn.zeit < 1.5) return;
  const fps = pixelDyn.bilder / pixelDyn.zeit; pixelDyn.nach += ladeFertig ? pixelDyn.zeit : 0; pixelDyn.zeit = 0; pixelDyn.bilder = 0;
  let neu = pixelDyn.wert;
  // 20.12.: PC unter 40 FPS: als Erstes die Umgebungsverdeckung weg (der entbehrlichste Effekt) – erst 3 s nach
  // dem Laden (beim Laden ist es immer langsam), bleibt aus; im Menü wieder einschaltbar
  // 21.12. (Robin: „freezt oft trotz FPS“, `notizen/neueprogramme.cjs`): früher `verdeckung = null` – dann zeichnete das Spiel direkt
  // aufs Bild statt ins lineare Zwischenbild, andere Programmschlüssel, und ALLE Programme der Szene wurden beim nächsten Bild synchron
  // neu übersetzt (staging: 8–21 s Standbild). Jetzt bleibt der Weg gleich, nur der AO-Durchgang fällt weg (= die teure zweite Szene).
  if (!HANDY && fps < 40 && verdeckung?.ao.enabled && !aoVonHand && pixelDyn.nach > 3) { verdeckung.ao.enabled = false; console.log(`[grafik] Umgebungsverdeckung aus (${fps.toFixed(0)} FPS)`); return; }
  // 20.12.: PC (Laptop im PC-Client) schon auf kleinster Auflösung und weiter unter 24 FPS – zweimal hintereinander gemessen:
  // Schattenkarte 4096 → 2048 (einmalig; kostet 4× weniger Füllrate im Schattenpass, Ränder etwas weicher)
  // PC zielt höher als das Handy (Shooter: Robin hatte 25–30 FPS): unter 36 runter, über 58 wieder hoch; Handy 24/42
  const unten = HANDY ? 24 : 36, oben = HANDY ? 42 : 58;
  if (!HANDY && fps < unten && pixelDyn.wert <= pixelDyn.min + 0.01) {
    if (++pixelDyn.zaeh >= 2 && sonne.shadow.mapSize.x > 2048) { sonne.shadow.mapSize.set(2048, 2048); sonne.shadow.map?.dispose(); sonne.shadow.map = null; pixelDyn.zaeh = 0; }
  } else pixelDyn.zaeh = 0;
  if (fps < unten) neu = Math.max(pixelDyn.min, pixelDyn.wert - 0.15);
  else if (fps > oben) neu = Math.min(stufe.pixel, pixelDyn.wert + 0.1);
  if (Math.abs(neu - pixelDyn.wert) < 0.01) return;
  pixelDyn.wert = neu; renderer.setPixelRatio(neu); renderer.setSize(innerWidth, innerHeight); verdeckung?.groesse(innerWidth, innerHeight);
}
function bild(dt: number) {
  pixelRegeln(dt);
  schadenszahlen.aktualisieren(dt, kamera, innerWidth, innerHeight);
  granaten.aktualisieren(dt);
  zeitJetzt += dt;
  if (salveC > 0 && zeitJetzt - salveZeit > 0.32) salveC = 0;
  for (let n = brandFeuer.length - 1; n >= 0; n--) if (zeitJetzt >= brandFeuer[n].ende) { for (const i of brandFeuer[n].ids) stimmung.feuerWeg(i); brandFeuer.splice(n, 1); }
  const zrBild = inv?.fern && (ich.fz ?? -1) < 0 && !(ich.luft ?? 0) && meinLeben > 0 && !binRaus ? zielRechnung() : null;
  sperreZeigen(zrBild);
  { const rot = kreuzAufGegner(zrBild); if (rot !== zielRot) { zielRot = rot; document.body.classList.toggle('zielt-auf', rot); } }
  { const s = salveC > 0 ? 1 + Math.min(12, salveC) * 0.09 : 1, alt = fadenkreuz.style.transform; // Fadenkreuz = Streuung der Salve
    const neu = s > 1 ? `scale(${s.toFixed(2)})` : ''; if (alt !== neu) fadenkreuz.style.transform = neu; }
  // 20.12.: Hüft-Streuung sichtbar – vier Striche (Schrot: Kreis) im Abstand der echten Streuung, gleiche Formel wie der Server
  // (Grundstreuung × Stufe × Salve × Zielen 0,45 × Laufen 1,7 × Luft 2,5). Beim Zielen übernehmen die Visiere, beim Fernrohr nichts.
  { const fa = inv?.fern ?? null;
    let r = 0;
    if (fa && !zieltGerade && !binRaus && !fernrohrAnteil) {
      const w = mitStufe(DINGE[fa].waffe!, inv!.fernStufe ?? 0), salve = salveC > 0 ? 1 + Math.min(12, salveC) * 0.09 : 1;
      const streu = w.streuung * salve * (Math.hypot(ich.vx, ich.vy) > 0.5 ? 1.7 : 1) * (ich.amBoden ? 1 : 2.5);
      r = Math.max(6, Math.min(innerHeight * 0.22, Math.tan(streu) / Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)) * innerHeight / 2));
    }
    const k = r ? `${Math.round(r)}${fa === 'schrot' ? 'k' : ''}` : '';
    if (streuEl.dataset.k !== k) {
      streuEl.dataset.k = k; streuEl.style.display = r ? 'block' : 'none';
      if (r) { streuEl.className = fa === 'schrot' ? 'kreis' : ''; streuEl.style.setProperty('--r', `${Math.round(r)}px`); }
    }
  }
  const animDt = trefferStopp > 0 ? 0 : dt;
  trefferStopp = Math.max(0, trefferStopp - dt);
  const s = eingabe.abholen(dt);
  // 21.12.: tot oder raus: nur noch umsehen (vorher feuerte die Vorhersage nach dem Ausziehen weiter)
  if (rundebild && (binRaus || meinLeben <= 0)) Object.assign(s, { vor: 0, seit: 0, rennen: false, springen: false, zielen: false, schiessen: false, nutzen: false, versteck: false, wechseln: false, nachladen: false, heilen: false, lager: false, werfen: false, platz: 0 });
  if (ich.kriecht) Object.assign(s, { rennen: false, springen: false, zielen: false, schiessen: false, nutzen: false, versteck: false, wechseln: false, nachladen: false, heilen: false, lager: false, werfen: false, platz: 0 }); // umgehauen: nur kriechen und umsehen
  const feinDreh = (s.zielen ? 0.55 : 1) * (1 - 0.72 * fernrohrAnteil); // im Fernrohr feiner drehen (sonst springt das Bild)
  blick.gier += s.dreh * feinDreh;
  blick.neig = THREE.MathUtils.clamp(blick.neig + s.neig * feinDreh, -0.9, 1.1);
  rest += dt;
  let n = 0;
  // 20.12.: angetippter Hotbar-Platz gilt nur ein Bild – lief in diesem Bild kein Takt (über 30 FPS), ging der Tipp verloren
  if (s.platz) platzOffen = s.platz; else if (platzOffen) s.platz = platzOffen;
  // 20.12.: Schuss genauso – ein Klick in einem Bild ohne Spieltakt (über 30 FPS) gilt für den nächsten Takt
  if (s.schiessen) schussOffen = true; else if (schussOffen) s.schiessen = true;
  // Antippen (Springen, Nutzen, Nachladen, Heilen, Wechseln) genauso: ein Bild ohne Takt darf es nicht verschlucken
  for (const k of TIPP_TASTEN) { if (s[k]) tippOffen.add(k); else if (tippOffen.has(k)) s[k] = true; }
  while (rest >= 1 / TAKT - 1e-6 && n < 4) { festerTakt(s); rest -= 1 / TAKT; n++; if ((ich.fz ?? -1) < 0) s.springen = false; /* im Auto ist es die Handbremse: gilt, solange sie gehalten wird */ platzOffen = 0; schussOffen = false; tippOffen.clear(); }
  if (n === 4) rest = 0;
  // eigene Figur zwischen den Takten glätten
  const a = Math.min(1, rest * TAKT);
  const x = vorher.x + (ich.x - vorher.x) * a, y = vorher.y + (ich.y - vorher.y) * a, z = vorher.z + (ich.z - vorher.z) * a;
  const tempo = Math.hypot(ich.vx, ich.vy);
  // in der Luft immer in Blickrichtung (beim Landeanflug zur Straße zeigte die Geschwindigkeit seitlich/rückwärts → Figur drehte sich zur Kamera um, Robin 12.12.)
  figurBlick = zieltGerade || figur.imAnschlag || (ich.luft ?? 0) > 0 ? blick.gier : tempo < 0.4 ? figurBlick : Math.atan2(ich.vx, ich.vy);
  figur.luft = ich.luft ?? 0;
  figur.liegt = meinLeben <= 0; figur.kriecht = !!ich.kriecht; figur.rutscht = (ich.rutsch ?? 0) > 0; figur.rutschVz = ich.vz;
  rutschbild.zeigen(-1, { x, y, z, vx: ich.vx, vy: ich.vy, rutsch: meinLeben > 0 ? ich.rutsch : 0, amBoden: ich.amBoden }, animDt);
  if (rutschbild.aufprall > 0) { wackeln = Math.max(wackeln, 0.35 + 0.4 * rutschbild.aufprall); rutschbild.aufprall = 0; }
  // im Auto: Fahrer zeichnet den Wagen aus der Vorhersage, Mitfahrer sitzen im geglätteten Wagen
  const imAuto = (ich.fz ?? -1) >= 0, amSteuer = imAuto && ich.platz === 0;
  let kurs = 0;
  if (amSteuer) { let dk = (ich.kurs ?? 0) - vorher.kurs; dk = Math.atan2(Math.sin(dk), Math.cos(dk)); kurs = vorher.kurs + dk * a; }
  const fahrt = amSteuer ? { tempo: ich.vx * Math.sin(ich.kurs ?? 0) + ich.vy * Math.cos(ich.kurs ?? 0), boost: schubBild(ich.schub), lenk: s.seit, vorrat: ich.schub?.v ?? 1, quer: ich.vx * Math.cos(ich.kurs ?? 0) - ich.vy * Math.sin(ich.kurs ?? 0) } : null;
  autos.zeichnen(dt, amSteuer ? { id: ich.fz!, x, y, z, kurs, ...fahrt! } : undefined, { x, y }, rammbild.lagen(a, 1 / TAKT));
  rammbild.zeichnen(dt, x, y, amSteuer ? { id: ich.fz!, vx: ich.vx, vy: ich.vy } : undefined);
  fahrGefuehl(fahrt, dt); tacho.zeigen(fahrt, dt);
  if (rundebild) rundebild.scheinwerfer = imAuto ? (autos.lage(ich.fz!) ?? null) : null;
  fliegerKlang(ich.luft === 4, 16, 0);
  { const r = imAuto ? autos.zeilen.get(ich.fz!) : undefined, form = r?.[6] ?? 0;
    // Rutschen: wie stark er bei diesem Tempo einlenkt
    motorKlang(fahrt ? { tempo: fahrt.tempo, gas: s.vor, boost: fahrt.boost, rutsch: Math.min(1, Math.max(Math.abs(s.seit) * Math.max(0, Math.abs(fahrt.tempo) - 14) / 14, (Math.abs(fahrt.quer) - 0.8) / 5)), form } : r ? { tempo: r[5], gas: r[5] > 1 ? 0.6 : 0, boost: r[13] ?? 0, rutsch: 0, form } : null, dt);
    const fremde: FremderMotor[] = [];
    for (const q of autos.zeilen.values()) if (q[8] >= 0 && q[0] !== ich.fz) { const l = autos.lage(q[0]); if (l) fremde.push({ id: q[0], abstand: Math.hypot(l.x - x, l.y - y), pan: pan(l.x, l.y), tempo: q[5], boost: q[13] ?? 0, form: q[6] }); }
    fremdeMotoren(fremde, dt); }
  const sitz = amSteuer ? { ...sitzPunkt({ x, y, kurs, form: ich.form }, 0), z, kurs } : imAuto ? autos.sitzLage(sitzung.ichId) : undefined;
  figur.sitzt = !!sitz;
  if (sitz) { figurBlick = sitz.kurs; figur.setzen(sitz.x, sitz.y, sitz.z, sitz.kurs, 0, animDt, true); }
  else figur.setzen(x, y, z, figurBlick, tempo, animDt, ich.amBoden);
  // Kamera folgt am Steuer von selbst dem Wagen, solange die Maus ruht
  if (amSteuer && tempo > 2 && Math.abs(s.dreh) < 1e-4) { let dg = kurs - blick.gier; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); blick.gier += dg * Math.min(1, dt * 2.2); }
  luftHinweis(); if (rundebild) rundebild.inDerLuft = (ich.luft ?? 0) > 0;
  andere.zeichnen(dt, { x: kamera.position.x, y: -kamera.position.z });
  zombies.licht.copy(sonne.position).sub(sonne.target.position).normalize(); zombies.schattenWeit = HANDY || pixelDyn.wert < stufe.pixel - 0.01 ? 55 : 80; // 25.12.: Schatten ferner Zombies (Karte reicht 90 m)
  zombies.zeichnen(animDt, kamera); treffBogenZeichnen();
  for (const q of schussSpuren.splice(0)) q();
  kisten.zeichnen(dt, sichtOrt.x, sichtOrt.y);
  if (rundebild) { rundebild.bewacht = kisten.bewacht(); rundebild.abwuerfe = [...abwurf.punkte(), ...kisten.abwuerfe().map((p) => ({ ...p, faellt: false }))]; }
  for (const p of kisten.abwuerfe()) abwurf.rauchSicher(p.x, p.y, p.z); // Spätkommer: Rauch für schon gelandete Abwürfe
  abwurf.zeichnen(dt, kamera.position);
  if (flug && flieger && rundebild) {
    const rz = warteRest > 0 ? 0 : rundebild.runde.zeit;
    flieger.zeichnen(dt, rz, ich.luft === 4 ? { x, y, z } : null);
    rundebild.flug = rz < flug.zu ? { von: flugLage(flug, flug.auf), bis: flugLage(flug, flug.zu), jetzt: flieger.zeit >= 0 ? { ...flugLage(flug, flieger.zeit), gier: Math.atan2(flug.dx, flug.dy) } : null } : null;
  }
  // 19.12. Abend: geschlossene Waffenkiste in der Nähe glitzert hörbar (alle 1,3 s, bis 14 m)
  glitzerUhr -= dt;
  if (glitzerUhr <= 0) {
    glitzerUhr = 1.3;
    const g = meinLeben > 0 ? kisten.naechsteGlimmend() : null, d = g ? Math.hypot(g.x - ich.x, g.y - ich.y) : 99;
    if (g && d < 14) klang.glitzern(d, pan(g.x, g.y), g.wache);
  }
  // 20.12.: das nächste Feuer (Tonne, Molotow-Brand, Wrack, brennender Zombie) knistert hörbar bis 14 m, unregelmäßiger Takt
  knisterUhr -= dt;
  if (knisterUhr <= 0) {
    knisterUhr = 0.12 + Math.random() * 0.28;
    const f = stimmung.naechstesFeuer(ich.x, -ich.y);
    if (f && f.d < 14) klang.knistern(f.d, pan(f.x, -f.z), f.groesse);
  }
  dinge.zeichnen(dt, sichtOrt.x, sichtOrt.y);
  moebel.aktualisieren(sichtOrt.x, sichtOrt.y);
  effekte.zeichnen(dt);
  rasen.zeit(performance.now() / 1000);
  gluehwuermchen?.aktualisieren(dt, kamera, nebel.density);
  BODEN_NASS.value = Math.max(Math.min(1, stadt.nacht.value * 1.2), 0.5 * wetter.nass); BODEN_REGEN.value = wetter.nass * (1 - stadt.nacht.value);
  KISTEN_HELL.value = 0.06 + 0.39 * (1 - stadt.nacht.value);
  // 13.12.: Handy nachts Schattenkarte nur jedes zweite Bild – Mondschatten (Licht 0,22) sieht man kaum, der Schattenpass kostete
  // am Markt nachts 0,64 Mio. Dreiecke je Bild. Karte und Schattenmatrix entstehen gemeinsam, bleiben also zueinander passend.
  // 20.12. (Robin: „FPS anfangs 10“; Lobby: 328 Draw Calls mit Schatten, 161 ohne): Handy auch tagsüber nur jedes zweite Bild, nachts
  // jedes dritte; PC jedes zweite, solange die dynamische Auflösung schon heruntergeregelt hat. Schatten hinken so höchstens ein Bild.
  const schattenAlle = SCHATTEN_VOLL ? 1 : HANDY ? (stadt.nacht.value > 0.75 ? 3 : 2) : pixelDyn.wert < stufe.pixel - 0.01 ? 2 : 1;
  // 21.12.: nie ein Bild ohne Schattenkarte zeichnen (erstes Bild, nach dem Verkleinern oben): three 0.185 lässt dann Boden und Häuser weg
  const karteFehlt = !sonne.shadow.map || !!rundebild?.lampeOhneKarte;
  if (schattenAlle > 1) { renderer.shadowMap.autoUpdate = false; if ((schattenTakt = (schattenTakt + 1) % schattenAlle) === 0 || karteFehlt) renderer.shadowMap.needsUpdate = true; }
  else renderer.shadowMap.autoUpdate = true;
  laternenKarte(kamera.position.x, kamera.position.z, () => stadt.lampen, stadt.lampenStand, (x, z) => weltHoehe(x, -z)); LATERNEN.kraft.value = 1.9 * THREE.MathUtils.smoothstep(stadt.nacht.value, 0.3, 0.7);
  stimmung.nacht = stadt.nacht.value; stimmung.nebel = 0.65; stimmung.drinnen = haeuser.bei(kamera.position.x, -kamera.position.z) >= 0; stimmung.aktualisieren(dt, kamera);
  if (zeitJetzt >= hallZeit) { hallZeit = zeitJetzt + 0.5; klang.raum(hallOrt(ich.x, ich.y)); } // 23.12.: Nachhall nach Ort
  explosionen.helligkeit = 1 - 0.78 * stadt.nacht.value;
  explosionen.aktualisieren(dt);
  explosionen.schein(granaten.raketenlicht());
  figur.zielen(zieltGerade);
  if (poseWunsch.schritt(dt, figur.poseFrei && !zieltGerade && meinLeben > 0 && !ich.kriecht)) figur.heldenpose();
  // Reflexvisier (13.12.): beim Zielen mit einer Schusswaffe roter Punkt im Ring (Schrot weiter Ring = Streuung, Gewehr mit Strichen)
  { const fa = inv?.fern ?? null, v = zieltGerade && fa ? (fa === 'schrot' ? 'visier schrot' : fa === 'gewehr' ? 'visier gewehr' : 'visier') : '';
    if (fadenkreuz.className !== v) fadenkreuz.className = v;
    // Zielfernrohr: erst wenn die Schulterkamera fast angelegt ist, schnell aufblenden; beim Loslassen sofort weg
    const rohr = fa === 'gewehr' && zieltGerade && zielAnteil > 0.8 && !binRaus;
    fernrohrAnteil = rohr ? Math.min(1, fernrohrAnteil + dt * 7) : Math.max(0, fernrohrAnteil - dt * 12);
    const o = fernrohrAnteil > 0.02 ? fernrohrAnteil.toFixed(2) : '0';
    if (fernrohrEl.style.opacity !== o) fernrohrEl.style.opacity = o;
    fadenkreuz.style.visibility = fernrohrAnteil > 0.5 ? 'hidden' : ''; }
  hudZeichnen(dt);
  // tot oder gerettet: einem lebenden Teammitglied zuschauen (sonst irgendwem)
  const weg = rundebild && (binRaus || meinLeben <= 0);
  let kx = x, ky = y, kz = z;
  if (imAuto && !amSteuer) { const l = autos.lage(ich.fz!); if (l) { kx = l.x; ky = l.y; kz = l.z; } }
  if (weg) {
    let ziel = -1;
    for (const [id] of lebende) { if (id === sitzung.ichId) continue; const t = sitzung.steckbriefe.get(id); if (t?.team === sitzung.team) { ziel = id; break; } if (ziel < 0) ziel = id; }
    const f = ziel >= 0 ? andere.figur(ziel) : null;
    if (f) { kx = f.wurzel.position.x; ky = -f.wurzel.position.z; kz = f.wurzel.position.y; }
  }
  figur.wurzel.visible = !binRaus && fernrohrAnteil < 0.6 && ich.luft !== 4; // im Zielfernrohr verdeckt die eigene Figur sonst das Bild
  kriechAnteil += ((ich.kriecht && !weg ? 1 : 0) - kriechAnteil) * Math.min(1, dt * 5);
  kameraSetzen(dt, zieltGerade && !weg, kx, ky, kz - 0.55 * kriechAnteil);
  kameraFreiAnwenden();
  if (rundebild) {
    const team: { x: number; y: number; unten?: boolean; farbe?: string }[] = [];
    for (const [id, p] of lebende) if (id !== sitzung.ichId && sitzung.steckbriefe.get(id)?.team === sitzung.team) team.push({ x: p[0], y: p[1], unten: amBoden.liegt(id), farbe: teamFarbe(sitzung, id) });
    rundebild.zeichnen(dt, kx, ky, kz, blick.gier, blick.neig, team, haeuser.bei(kx, ky) >= 0);
  }
  wetter.schritt(dt, wetterZeit(), stadt.nacht.value, kamera.position, stimmung.drinnen);
  pings.zeichnen(eingabe.pingAbholen(), meinLeben > 0 && !binRaus && !eingabe.ruhig);
  sichtOrt.x = kx; sichtOrt.y = ky; sichtOrt.z = kz;
  schattenFolgen();
  // Explosion vorwärmen (einmal, sobald die ersten Kacheln stehen): sonst übersetzt der erste Knall alle Programme – gemessen 210 ms Standbild
  // compileAsync allein half nicht (Texturen/Puffer kommen erst beim ersten Zeichnen) – daher eine kleine echte Explosion 8 m vor der
  // Kamera, solange der Ladebildschirm alles abdeckt (Proben im Aufnahmemodus nur mit &warm, sonst wäre sie im Bild)
  if (!explosionWarm && stadt.geladen > 0 && (!params.has('aufnahme') || params.has('warm')) && (!ladeFertig || params.has('warm'))) {
    explosionWarm = true;
    const v = new THREE.Vector3(0, 0, -8).applyQuaternion(kamera.quaternion).add(kamera.position);
    explosionen.explosion(v, 0.4);
    setTimeout(() => explosionen.leeren(), 1500);
    // 13.12.: Kisten-Schein ebenso (runde Treffer-Punkte hat Effekte als bleibende Vorlage – ein echter Treffer hier wurde während
    // compileAsync weggeräumt und ließ es hängen)
    kisten.vorwaermen(v);
  }
  { // Haustüren gehen vor jedem auf, der in die Nähe kommt
    const leute: Person[] = [ich, ...zombies.gezeigte()], zombieZahl = leute.length - 1;
    for (const id of lebende.keys()) { const f = id === sitzung.ichId ? null : andere.figur(id); if (f) leute.push({ x: f.wurzel.position.x, y: -f.wurzel.position.z, z: f.wurzel.position.y }); }
    detailNacht.value = stadt.nacht.value;
    hausdetail.aktualisieren(dt, kamera.position.x, -kamera.position.z, leute);
    const stoerer = leute.map((p, i): Stoerer => ({ x: p.x, y: p.y, z: p.z ?? 0, art: i === 0 ? 'ich' : 'spieler', tempo: i === 0 ? Math.hypot(ich.vx, ich.vy) : undefined }));
    for (let i = 1; i <= zombieZahl; i++) stoerer[i].art = 'zombie';
    // stehende Wagen in der Nähe mit Tempo 0: Tiere laufen darum herum statt hindurch
    for (const r of autos.zeilen.values()) if (Math.abs(r[5]) > 1) stoerer.push({ x: r[1], y: r[2], z: r[3], art: 'auto', tempo: Math.abs(r[5]) });
      else if (Math.abs(r[1] - x) < 60 && Math.abs(r[2] - y) < 60) stoerer.push({ x: r[1], y: r[2], z: r[3], art: 'auto', tempo: 0 });
    umwelt.aktualisieren({ dt, zeit: performance.now() / 1000, kamera, stoerer });
  }
  kachelZeit -= dt;
  if (kachelZeit <= 0) {
    // 21.12.: reihum statt alles im selben Bild (beim Laufen alle paar Meter eine Spitze)
    const kx = kamera.position.x, ky = -kamera.position.z;
    kachelZeit = 0.06;
    switch (kachelSchritt++ % 4) {
      case 0: stadt.aktualisieren(kx, ky, blick.gier); stadt.schilderLicht(); break;
      case 1: baumbild.aktualisieren(kx, ky); break;
      case 2: rasen.aktualisieren(kx, ky); break;
      case 3: raeder.aktualisieren(kx, ky); setzeText(ortAnzeige, namen.bei(ich.x, ich.y));
    }
  } else aushaenge.aktualisieren(kamera.position.x, -kamera.position.z, dt); // kurzer Rechenschritt nur in Bildern ohne Kachelarbeit
  kamera.updateMatrixWorld(); andere.sichtFrei(dt, kamera, kamFrei ? null : { x: kx, y: ky, z: kz + (ich.kriecht && !weg ? 0.3 : 0.9) }); andere.schilderOrdnen(kamera, innerHeight, dt);
  bossAktualisieren();
  // solange die Fassaden-Programme im Hintergrund übersetzt werden, nicht zeichnen – der erste Zeichenaufruf würde sonst darauf warten
  leereAusblenden(dt);
  if (!shaderFertig && !params.has('aufnahme') && !ladeFertig) { /* Ladebildschirm deckt ab */ }
  else {
    einblenden?.vorDemZeichnen();
    const malen = () => { if (verdeckung) verdeckung.zeichnen(); else renderer.render(szene, kamera); };
    if (wolken) { wolken.schritt(dt, kamera.position, stadt.nacht.value, su.sunPosition.value.y); wolken.zeichnen(malen); } else malen();
    einblenden?.nachDemZeichnen();
  }
  if (!ladeFertig) ladenPruefen(dt);
  fpsZeit += dt; fpsZahl++;
  if (fpsZeit > 0.5) {
    fps = Math.round(fpsZahl / fpsZeit); fpsZeit = 0; fpsZahl = 0;
    melde(`${fps} fps · ${stadt.geladen} Kacheln${stadt.ladend ? ' (lädt)' : ''} · ${sitzung.online ? 'online' : 'offline'} · ${sitzung.steckbriefe.size}/24 · ${zombies.anzahl} Zombies · ${eingabe.geraet}${HANDY ? ' · Handy' : ''}${korrektur > 0.05 ? ` · Korrektur ${korrektur.toFixed(2)} m` : ''}`);
  }
}

let zuletzt = performance.now();
function schleife() {
  const jetzt = performance.now();
  const dt = Math.min(0.1, (jetzt - zuletzt) / 1000);
  zuletzt = jetzt;
  FASSADEN_ZEIT.value += dt;
  bild(dt);
  if (!params.has('aufnahme')) requestAnimationFrame(schleife);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); verdeckung?.groesse(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); });
stadt.aktualisieren(ich.x, ich.y, blick.gier);
baumbild.aktualisieren(ich.x, ich.y);
raeder.aktualisieren(ich.x, ich.y);
requestAnimationFrame(schleife);

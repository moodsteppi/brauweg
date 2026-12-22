// Göttingen Battle Royale (19.12.2026): dieselbe Stadt wie Göttingen Raid, aber jeder gegen jeden — zehn Plätze, Abflug aus dem
// Flugzeug mit Gleiter, lila Zone mit Blitzen, drei Waffenplätze und ein Rucksack, Mülleimer zum Durchsuchen.
//
// Gebaut aus den Teilen des Raid-Clients (Stadt, Figuren, Beute, Effekte, Klang, Eingabe), die unverändert bleiben: Sie kommen aus
// der Werkstatt (`nach_broweg.py`) und würden bei jedem Abgleich überschrieben. Nur diese Datei und ihre Nachbarn in br/ sind eigen.
// Den Ablauf (Zone, Flug) rechnet der Client aus der Rundenzeit selbst nach — dieselben Funktionen wie der Server (royale-kern).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { weltAus } from '../../../raid-kern/src/weltLaden.ts';
import type { Stufe } from '../../../raid-kern/src/stufen.ts';
import { bewegen, neuerKoerper } from '../../../raid-kern/src/bewegung.ts';
import { SPIELGEBIET, type Gelaende } from '../../../raid-kern/src/welt.ts';
import { Wegenetz, type Strasse } from '../../../raid-kern/src/wegnetz.ts';
import { TAKT, type Eingabe as Eingabe_ } from '../../../raid-kern/src/protokoll.ts';
import { grkPuffer } from '../../../raid-kern/src/kachelformat.ts';
import { ARTEN, DINGE, type Art } from '../../../raid-kern/src/kampf.ts';
import { KAT } from '../../../raid-kern/src/haeuser.ts';
import { BrRaum } from '../../../royale-kern/src/raum.ts';
import { flugBei, zoneBei, draussen, type AblaufInfo, type ZonenStand } from '../../../royale-kern/src/ablauf.ts';
import { MITTE, PLAETZE, STUFEN, EIMER_REICHWEITE } from '../../../royale-kern/src/regeln.ts';
import type { BrInventarSicht } from '../../../royale-kern/src/inventar.ts';
import type { RundenStart } from '../../../royale-kern/src/protokoll.ts';
import { gaenseliesel } from '../client/gaenseliesel.ts';
import { Andere } from '../client/andere.ts';
import type { Stand } from '../client/netz.ts';
import { Dinge } from '../client/dinge.ts';
import { Effekte } from '../client/effekte.ts';
import { klang } from '../client/klang.ts';
import { Stadt, FASSADEN_ZEIT, BODEN_NASS } from '../client/stadt.ts';
import { Hausdetail, type Person } from '../client/hausdetail/index.ts';
import { Baeume } from '../client/baeume.ts';
import { Rasen } from '../client/rasen.ts';
import { Umwelt } from '../client/umwelt/index.ts';
import { bodenDetailEinrichten, bodenPlanen } from '../client/bodendetail.ts';
import { Kulissenautos } from '../client/kulissenautos.ts';
import { Autos } from '../client/autos.ts';
import { fahrzeugZeile, fuhrparkAus } from '../../../raid-kern/src/fahrzeuge.ts';
import { filmEinlegen, himmelStimmen } from '../client/farbfilm.ts';
import { Wolken } from '../client/wolken.ts';
import { kreuzHalten, kreuzVersatz, kugelZumKreuz, strahlAnFigur, strahlAus, type Strahl } from '../client/zielblick.ts';
import { Rutschbild } from '../client/rutschbild.ts';
import type { Stoerer } from '../client/umwelt/typen.ts';
import { Stimmung } from '../client/stimmung.ts';
import { feuertonnenSetzen } from '../client/feuerstellen.ts';
import { treppenBauen, treppenNaehe } from '../client/treppen.ts';
import { Kisten, KISTEN_HELL } from '../client/kisten.ts';
import { Raeder } from '../client/raeder.ts';
import { Eingabe as EingabeGeraet, type Steuerung } from '../client/eingabe.ts';
import { Figur } from '../client/figur.ts';
import { Moebelbild } from '../client/moebelbild.ts';
import { Strassennamen } from '../client/strassennamen.ts';
import { Nachbild as Verdeckung } from '../grafik/nachbild.ts';
import { Schatten } from '../grafik/schatten.ts';
import { umgebungsbild } from '../grafik/relief.ts';
import { menueBauen } from '../client/menue.ts';
import { OfflineBrSitzung, OnlineBrSitzung, type BrSitzung, type BrStand } from './netz.ts';
import { Zonenbild, Flugzeug } from './zone.ts';
import { Karte } from './karte.ts';

const params = new URLSearchParams(location.search);
const HANDY = params.has('handy') || (matchMedia('(pointer: coarse)').matches && !params.has('pc'));
const stufe = HANDY ? { radius: 450, fein: 180, schatten: 1024, pixel: Math.min(devicePixelRatio, 1.5) } : { radius: 900, fein: 320, schatten: 4096, pixel: Math.min(devicePixelRatio, 2) };
const el = (id: string) => document.getElementById(id)!;
const hud = el('hud');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('aufnahme') });
renderer.setPixelRatio(stufe.pixel);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
filmEinlegen(renderer, params, !HANDY && !params.has('ohneao'));
renderer.toneMappingExposure = 0.56;
document.body.prepend(renderer.domElement);

const szene = new THREE.Scene();
const kamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 4000);
const AO_AUS = params.has('ohneao') || localStorage.getItem('raid-ohneao') === '1';
let verdeckung = !HANDY && !AO_AUS ? new Verdeckung(renderer, szene, kamera) : null;
// Vorab-Übersetzen ins Zwischenbild der Verdeckung und mit Verstecktem – Begründung im Raid-Client (haupt.ts, 12.12. spät)
{
  renderer.compileAsync = ((s: THREE.Object3D, c: THREE.Camera, z?: THREE.Scene | null) => {
    const versteckt: THREE.Object3D[] = [];
    s.traverse((o) => { if (!o.visible) { versteckt.push(o); o.visible = true; } });
    const alt = renderer.getRenderTarget();
    if (verdeckung) renderer.setRenderTarget(verdeckung.ziel);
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

// Himmel: etwas später am Tag als im Raid und leicht lila getönt – passt zur Zone
const sky = new Sky(); sky.scale.setScalar(3500); szene.add(sky);
const su = sky.material.uniforms;
su.turbidity.value = 7; su.rayleigh.value = 1.8; su.mieCoefficient.value = 0.007; su.mieDirectionalG.value = 0.85;
const sonneRichtung = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(60));
su.sunPosition.value.copy(sonneRichtung); himmelStimmen(sky, params, !params.has('ohnewolken'));
const sonne = new THREE.DirectionalLight(0xffe2c4, 4.1);
sonne.castShadow = true;
sonne.shadow.mapSize.set(stufe.schatten, stufe.schatten);
sonne.shadow.bias = -0.0006; sonne.shadow.normalBias = 0.6;
const sc = sonne.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.near = 10; sc.far = 900;
szene.add(sonne, sonne.target);
const schatten = new Schatten(renderer, szene, !HANDY && !params.has('ohnefernschatten')); // Hauswände im Schattenpass, Fernschatten
const wolken = params.has('ohnewolken') ? null : new Wolken(renderer, szene, sonneRichtung, { handy: HANDY, onboard: false, schatten: !params.has('ohnewolkenschatten') }); wolken?.stich.setRGB(1.0, 0.95, 1.05);
const hemi = new THREE.HemisphereLight(0xeee2cc, 0x7a6650, 0.8);
szene.add(hemi);
const NEBEL_FARBE = new THREE.Color(0xcdd6de), STURM_FARBE = new THREE.Color(0x5a2a90);
const NEBEL_DICHTE = HANDY ? 0.0016 : 0.0009;
const nebel = new THREE.FogExp2(NEBEL_FARBE.getHex(), NEBEL_DICHTE);
szene.fog = nebel;
szene.environment = umgebungsbild(renderer, sonneRichtung);
szene.environmentIntensity = 0.06;

// Ladebildschirm
const ladeWert = document.getElementById('laden-wert'), ladeWas = document.getElementById('laden-was');
let ladeAnteil = 0.03;
function ladeSchritt(anteil: number, text: string) {
  ladeAnteil = Math.max(ladeAnteil, anteil);
  if (ladeWert) ladeWert.style.width = `${Math.round(ladeAnteil * 100)}%`;
  if (ladeWas) ladeWas.textContent = text;
}
{
  const tipps = ['Tipp: Mülleimer mit E durchsuchen – da steckt oft Munition oder ein Verband drin.', 'Tipp: Leertaste im Flugzeug springt ab, unter 185 m öffnet Leertaste den Gleiter.',
    'Tipp: Die lila Zone kostet schnell Leben – auf der Karte (M) siehst du den nächsten Kreis.', 'Tipp: 1–3 wählen die Waffe, 4 Verband, 5 Erste Hilfe.',
    'Tipp: Kopftreffer machen doppelten Schaden.', 'Tipp: Den Link aus der Adresszeile teilen – wer ihn öffnet, landet in derselben Runde.',
    'Tipp: Ein Verband heilt bis 75, nur die Erste Hilfe bis ganz voll.', 'Tipp: In Kisten in den Häusern liegen die besseren Waffen.'];
  const t = document.getElementById('laden-tipp'); if (t) t.textContent = tipps[Math.floor(Math.random() * tipps.length)];
}
ladeSchritt(0.08, 'Stadtplan wird geladen …');
const [gel, grundPuffer, baeume, strassen, stufen, eimer] = await Promise.all([
  fetch('welt/gelaende.json').then((r) => r.json() as Promise<Gelaende>),
  fetch('welt/grundrisse.grk').then(grkPuffer),
  fetch('welt/baeume.json').then((r) => r.json() as Promise<([number, number] | [number, number, number])[]>),
  fetch('welt/strassen.json').then((r) => r.json() as Promise<Strasse[]>),
  fetch('welt/stufen.json').then((r) => (r.ok ? (r.json() as Promise<Stufe[]>) : []), () => []),
  fetch('welt/muelleimer.json').then((r) => (r.ok ? (r.json() as Promise<[number, number, number][]>) : []), () => []),
]);
const { welt, haeuser, hoehe: weltHoehe, draussen: gelaendeHoehe, tonnen, autos: autoPlaetze, kulissenAutos } = weltAus(grundPuffer, gel, stufen, strassen);
const detailNacht = { value: 0 };
const hausdetail = new Hausdetail({
  haeuser, hoehe: gelaendeHoehe, nacht: detailNacht, handy: HANDY, vernagelt: (h) => welt.sperre[h] !== -2,
  tuerKlang: (tx, ty, auf) => klang.haustuer(Math.hypot(tx - kamera.position.x, ty + kamera.position.z), auf),
}); // aufgewertete Häuser um den Brauweg (hausdetail/)
bodenDetailEinrichten(HANDY, params.has('ohnebodendetail')); bodenPlanen(strassen);
const stadt = new Stadt(gel, { radius: stufe.radius, fein: stufe.fein, schatten: true, hausdetail, kulisse: new Kulissenautos(kulissenAutos) });
szene.add(stadt.gruppe, hausdetail.gruppe);
const radListe = await fetch('welt/raeder.json').then((r) => (r.ok ? r.json() : [])).catch(() => []) as number[][];
for (let h = 0; h < haeuser.anzahl; h++) if (haeuser.art[h] === KAT.LADEN && haeuser.sorte?.[h] === 4) {
  for (const k of haeuser.einrichtung(h).kaesten) if (k.art === 'regal') radListe.push([k.x, k.y, haeuser.boden[h], k.ux, k.uy, Math.round(k.x * 7 + k.y * 3) & 7, 0]);
}
// 22.12.: Autos wie im Raid – hier stehen sie nur (Deckung), gefahren wird im Battle Royale nicht
const autos = new Autos(HANDY, stadt.nacht);
szene.add(autos.gruppe);
autos.stand(fuhrparkAus(autoPlaetze).map(fahrzeugZeile), performance.now());
const raeder = new Raeder(radListe, HANDY ? 60 : 110, !HANDY);
szene.add(raeder.gruppe);
const baumbild = new Baeume(baeume, weltHoehe, true, HANDY ? 55 : 110, stufe.radius, params.has('winter'));
szene.add(baumbild.gruppe);
const ohneGras = treppenNaehe(gel, 1.4);
const rasen = new Rasen((x, y) => stadt.klasseBei(x, y), weltHoehe, HANDY, ohneGras, baeume);
szene.add(rasen.gruppe);
// Gebüsch, Tiere und Spuren der Apokalypse (client/umwelt/)
const umwelt = new Umwelt({
  klasse: (x, y) => stadt.klasseBei(x, y), hoehe: weltHoehe, welt, handy: HANDY, nacht: stadt.nacht, baeume, muelleimer: eimer,
  frei: (x, y) => ohneGras(x, y) || Math.abs(weltHoehe(x, y) - gelaendeHoehe(x, y)) > 0.08 || haeuser.bei(x, y) >= 0,
}, params);
if (umwelt.mitGebuesch) rasen.gehoelzWeg();
szene.add(umwelt.gruppe);
treppenBauen(szene, gel, gelaendeHoehe);
const stimmung = new Stimmung(HANDY);
stimmung.hoehe = (x, z) => weltHoehe(x, -z);
szene.add(stimmung.gruppe);
feuertonnenSetzen(szene, stimmung, tonnen, weltHoehe, HANDY ? 2 : 1);
gaenseliesel(szene, weltHoehe, HANDY);
const namen = new Strassennamen(strassen);
const wege = new Wegenetz(strassen, SPIELGEBIET);
welt.strasseBei = (x, y) => { const k = wege.naechster(x, y); return k >= 0 ? { x: wege.x[k], y: wege.y[k] } : null; };

const skin = params.get('skin') ?? 'kuh';
const IM_BROWEG = location.pathname.startsWith('/raid');
const name = (params.get('name') ?? localStorage.getItem('br-name') ?? 'Bro').slice(0, 20);
const hier = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
const serverAdresse = params.has('offline') ? null : params.get('server') ?? (IM_BROWEG || params.has('online') ? `${hier}/ws/royale` : null);
// Gruppe: wer denselben Link öffnet, landet in derselben Runde (Tom: „mit einem Kumpel 2 gegen 8“)
let gruppe = params.get('gruppe')?.slice(0, 40) || '';
if (serverAdresse && !gruppe) {
  gruppe = 'br-' + Math.random().toString(36).slice(2, 10);
  const u = new URL(location.href); u.searchParams.set('gruppe', gruppe); history.replaceState(null, '', u.toString());
}

// Figuren, Beute, Effekte
const ich = neuerKoerper(MITTE.x, MITTE.y, weltHoehe(MITTE.x, MITTE.y));
const figur = new Figur(skin);
szene.add(figur.wurzel);
let sitzung: BrSitzung | null = null;
const andere = new Andere(() => sitzung?.ichId ?? -1, () => -999);
szene.add(andere.gruppe);
andere.fernAb = HANDY ? 20 : 45;
const moebel = new Moebelbild(haeuser, 38, stadt.nacht);
szene.add(moebel.gruppe);
const effekte = new Effekte();
effekte.hoehe = (x, y) => weltHoehe(x, y);
effekte.aufschlag = (x, y, staerke) => klang.huelse(Math.hypot(x - ich.x, y - ich.y), pan(x, y), staerke);
szene.add(effekte.gruppe);
let dinge = neueDinge();
let kisten = neueKisten();
function neueDinge() {
  const d = new Dinge(HANDY ? 26 : 55, HANDY ? 34 : 70);
  d.uebersetzen = (o) => renderer.compileAsync(o, kamera, szene);
  szene.add(d.gruppe);
  return d;
}
function neueKisten() {
  const k = new Kisten(HANDY, HANDY ? 26 : 55, HANDY ? 34 : 70, (x, y, z) => effekte.treffer(x, y, z + 0.1, 0x9a8a6c, 22),
    (x, y) => klang.kiste(Math.hypot(x - ich.x, y - ich.y)));
  dinge.kistenOffen = k.neuOffen;
  szene.add(k.gruppe);
  return k;
}
dinge.alleAnlegen();
const zonenbild = new Zonenbild(weltHoehe);
szene.add(zonenbild.gruppe);
const flugzeug = new Flugzeug();
szene.add(flugzeug.gruppe);
flugzeug.gruppe.visible = false;
const karte = new Karte(el('karte') as HTMLCanvasElement, strassen);

// Mülleimer: kleine goldene Funken über den noch nicht durchsuchten (die Eimer selbst stecken in den Stadtkacheln)
const eimerDurchsucht = new Set<number>();
const eimerPunkte = (() => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 200), 3));
  geo.setDrawRange(0, 0);
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd36a, size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  p.frustumCulled = false;
  szene.add(p);
  return p;
})();
let eimerZeit = 0;
function eimerAktualisieren(dt: number) {
  eimerZeit -= dt;
  (eimerPunkte.material as THREE.PointsMaterial).opacity = 0.55 + 0.4 * Math.sin(performance.now() / 260);
  if (eimerZeit > 0) return;
  eimerZeit = 0.4;
  const pos = eimerPunkte.geometry.getAttribute('position') as THREE.BufferAttribute;
  let n = 0;
  if (rundeLaeuft) for (let i = 0; i < eimer.length && n < 200; i++) {
    const [x, y, z] = eimer[i];
    if (eimerDurchsucht.has(i) || Math.abs(x - ich.x) > 30 || Math.abs(y - ich.y) > 30) continue;
    pos.setXYZ(n++, x, z + 0.35, -y);
  }
  pos.needsUpdate = true;
  eimerPunkte.geometry.setDrawRange(0, n);
}
function naechsterEimer(x: number, y: number, z: number): { i: number; d: number } | null {
  let best = -1, bd = EIMER_REICHWEITE;
  for (let i = 0; i < eimer.length; i++) {
    const [ex, ey, ez] = eimer[i];
    if (eimerDurchsucht.has(i) || Math.abs(ex - x) > bd || Math.abs(ey - y) > bd) continue;
    const d = Math.hypot(ex - x, ey - y);
    if (d < bd && Math.abs(ez - 1 - z) < 2.5) { bd = d; best = i; }
  }
  return best >= 0 ? { i: best, d: bd } : null;
}

/** Richtung zur Quelle relativ zum Blick: -1 links … 1 rechts */
function pan(x: number, y: number) { const w = Math.atan2(x - ich.x, y - ich.y) - blick.gier; return Math.sin(w); }

// ---------- Rundenzustand ----------
let ablauf: AblaufInfo | null = null;
let zone: ZonenStand | null = null;
let rundeLaeuft = false;
let rzeitServer = 0, rzeitAm = 0;
const rzeit = () => rzeitServer + Math.min(0.5, (performance.now() - rzeitAm) / 1000);
let imFlug = false, flugIds = new Set<number>();
let meinLeben = 100, meinPlatz = 0, erledigt = 0, lebend = PLAETZE;
let zuschauen = -1;
let rundeEnde = false;
const lebende = new Map<number, [number, number, number]>();
let seq = 0;
const offen: Eingabe_[] = [];

const anz = { name: el('waffe-name'), muni: el('waffe-muni'), taschen: el('taschen'), hinweis: el('hinweis'), meldung: el('meldung'), balken: el('balken'), balkenWert: el('balken').firstElementChild as HTMLElement, kreuz: el('trefferkreuz') };
const lebenBalken = el('leben-wert'), rot = el('rot'), sturm = el('sturm'), blitzEl = el('blitz'), uhr = el('uhr'), zahlen = el('zahlen'), feed = el('feed');
let inv: BrInventarSicht | null = null;
let fortschritt: { dauer: number; rest: number } | null = null;
let meldungZeit = 0;
function melden(text: string, dauer = 1.8) { anz.meldung.textContent = text; anz.meldung.style.opacity = '1'; meldungZeit = dauer; }
const nameVon = (id: number) => (sitzung?.steckbriefe.get(id)?.name ?? '?').replace(/[<>&"]/g, '');
function feedZeile(text: string) {
  const d = document.createElement('div'); d.innerHTML = text; feed.prepend(d);
  while (feed.children.length > 5) feed.lastElementChild!.remove();
  setTimeout(() => d.remove(), 7000);
}

// Hotbar: 1–3 Waffenplätze, 4 Verband, 5 Erste Hilfe
const hotbarEl = el('hotbar');
const hotbarPlaetze = [1, 2, 3, 4, 5].map((nr) => {
  const d = document.createElement('div'); d.className = 'platz'; d.dataset.platz = String(nr);
  d.innerHTML = `<span class="nr">${nr}</span><img alt=""><span class="leer">–</span><span class="zahl"></span>`;
  hotbarEl.appendChild(d);
  const tipp = (e: Event) => { e.preventDefault(); e.stopPropagation(); eingabe.platzTipp = nr; };
  d.addEventListener('touchstart', tipp, { passive: false }); d.addEventListener('mousedown', tipp);
  return { d, img: d.querySelector('img')!, leer: d.querySelector<HTMLElement>('.leer')!, zahl: d.querySelector<HTMLElement>('.zahl')!, art: '' as string, stand: -1, wert: 0 };
});
const hotbarName = document.createElement('div'); hotbarName.className = 'name'; hotbarEl.appendChild(hotbarName);
const aktiveArt = (i: BrInventarSicht): Art => i.waffen[i.hand] ?? 'faust';
function hotbarZeigen(i: BrInventarSicht) {
  const inhalt: [Art | null, string, boolean, number][] = [0, 1, 2].map((k) => {
    const w = i.waffen[k];
    const m = w ? DINGE[w].waffe?.muni : undefined;
    const zahl = w && DINGE[w].typ === 'fern' ? `${i.magazin[k]}<small>/${m ? i.muni[m as 'muni_p'] : 0}</small>` : '';
    return [w, zahl, i.hand === k, w ? ARTEN.indexOf(w) * 1000 + i.magazin[k] : -1];
  });
  inhalt.push(['verband', i.verband ? String(i.verband) : '', i.heilen > 0 && i.heilArt === 'verband', i.verband]);
  inhalt.push(['medkit', i.medkit ? String(i.medkit) : '', i.heilen > 0 && i.heilArt === 'medkit', i.medkit]);
  inhalt.forEach(([art, zahl, aktiv, wert], k) => {
    const p = hotbarPlaetze[k];
    const mehr = k < 3 ? wert !== p.wert && wert >= 0 && Math.floor(wert / 1000) !== Math.floor(p.wert / 1000) : wert > p.wert;
    if (mehr && p.stand >= 0) { p.d.classList.remove('neu'); void p.d.offsetWidth; p.d.classList.add('neu'); }
    p.wert = wert;
    if (art && (p.art !== art || p.stand !== dinge.bilderStand)) {
      p.art = art; p.stand = dinge.bilderStand;
      p.img.src = dinge.bildVon(art, renderer); p.leer.textContent = '';
    } else if (!art && p.art) { p.art = ''; p.img.removeAttribute('src'); p.leer.textContent = k < 3 ? '–' : ''; }
    if (p.stand < 0) p.stand = 0;
    p.img.style.display = p.img.getAttribute('src') ? '' : 'none';
    p.zahl.innerHTML = zahl;
    p.d.classList.toggle('aktiv', aktiv);
    p.d.classList.toggle('nichts', k >= 3 ? !wert : false);
  });
  hotbarName.textContent = i.heilen > 0 && i.heilArt ? (i.heilArt === 'verband' ? 'Verband anlegen …' : 'Erste Hilfe …') : DINGE[aktiveArt(i)].name;
}
const feuerKnopf = document.querySelector<HTMLElement>('[data-knopf="schiessen"]');
function invZeigen(i: BrInventarSicht) {
  const alt = inv;
  inv = i;
  const art = aktiveArt(i);
  anz.name.textContent = DINGE[art].name;
  if (feuerKnopf) feuerKnopf.textContent = DINGE[art].typ === 'fern' ? 'Feuer' : 'Schlagen';
  anz.muni.innerHTML = DINGE[art].typ === 'fern' ? `${i.magazin[i.hand]}<small> / ${i.reserve}</small>` : '';
  hotbarZeigen(i);
  anz.taschen.innerHTML = `Rucksack · <b>${i.muni.muni_p}</b> Pistole · <b>${i.muni.muni_s}</b> Schrot · <b>${i.muni.muni_g}</b> Gewehr`;
  figur.waffe(ARTEN.indexOf(art));
  const t = i.laden > 0 ? i.laden : i.heilen > 0 ? i.heilen : 0;
  if (t > 0 && !(alt && (alt.laden > 0 || alt.heilen > 0))) { fortschritt = { dauer: t, rest: t }; if (i.laden > 0) klang.nachladen(); }
  if (t === 0) fortschritt = null;
}
function trefferZeigen(todlich: boolean, kopf = false) {
  anz.kreuz.style.color = todlich ? '#ff4040' : kopf ? '#ffd040' : '#fff';
  anz.kreuz.style.transform = kopf ? 'scale(1.6)' : '';
  anz.kreuz.style.transition = 'none'; anz.kreuz.style.opacity = '1';
  requestAnimationFrame(() => { anz.kreuz.style.transition = 'opacity .25s'; anz.kreuz.style.opacity = '0'; });
}
function rotBlitzen(staerke: number) {
  rot.style.transition = 'none'; rot.style.opacity = String(staerke);
  requestAnimationFrame(() => { rot.style.transition = 'opacity .6s'; rot.style.opacity = '0'; });
}

// ---------- Ereignisse ----------
function ereignis(e: (string | number)[]) {
  const ichId = sitzung?.ichId ?? -1;
  switch (e[0]) {
    case 'ding+': case 'ding-': kisten.ereignis(e); dinge.ereignis(e); break;
    case 'schuss': {
      const [, id, nr, ex, ey, ez] = e as [string, number, number, number, number, number];
      const art = ARTEN[nr];
      let px = ich.x, py = ich.y, pz = ich.z, fs = figur;
      if (id === ichId) { figur.schiessen(); stoss(art === 'schrot' ? 0.55 : art === 'gewehr' ? 0.45 : 0.2, art === 'schrot' ? 0.05 : art === 'gewehr' ? 0.045 : 0.016); }
      else { const f = andere.figur(id); if (!f) break; px = f.wurzel.position.x; py = -f.wurzel.position.z; pz = f.wurzel.position.y; f.schiessen(); fs = f; }
      const w = Math.atan2(ex - px, ey - py);
      const mu = fs.muendung();
      const von: [number, number, number] = mu && Math.hypot(mu[0] - px, mu[1] - py) < 1.6 && Math.abs(mu[2] - pz - 1.1) < 0.9 ? mu
        : [px + Math.sin(w) * 0.7 + Math.cos(w) * 0.25, py + Math.cos(w) * 0.7 - Math.sin(w) * 0.25, pz + 1.0];
      effekte.schuss(von, [ex, ey, ez], art === 'schrot' ? 1.5 : art === 'gewehr' ? 1.3 : 1, pz);
      { const weit = DINGE[art].waffe?.weite ?? 0, d = Math.hypot(ex - px, ey - py);
        let mensch = false;
        for (const [, p] of lebende) if (Math.hypot(p[0] - ex, p[1] - ey) < 0.9) { mensch = true; break; }
        if (d < weit - 0.6 && !mensch) { const amAuto = autos.naheWagen(ex, ey, ez, 2.2); effekte.einschlag(ex, ey, ez, von, art === 'gewehr' ? 1.4 : 1, amAuto ? 'metall' : 'stein'); if (amAuto) autos.einschuss(von, [ex, ey, ez], effekte.lochMaterial(), art === 'gewehr' ? 1.3 : art === 'schrot' ? 0.7 : 1); } }
      if (art === 'schrot') {
        const L = Math.hypot(ex - von[0], ey - von[1]);
        for (let k = 0; k < 7; k++) {
          const ww = w + (Math.random() - 0.5) * 0.16, l = L * (0.55 + Math.random() * 0.45);
          effekte.spur(von, [von[0] + Math.sin(ww) * l, von[1] + Math.cos(ww) * l, ez + (Math.random() - 0.5) * 0.06 * l]);
        }
      }
      klang.schuss(art, Math.hypot(px - ich.x, py - ich.y), pan(px, py)); umwelt.knall(px, py);
      break;
    }
    case 'schlag': {
      const id = e[1] as number;
      const f = id === ichId ? figur : andere.figur(id);
      f?.schlagen();
      if (id === ichId) stoss(0.12, 0);
      if (f) klang.schlag(Math.hypot(f.wurzel.position.x - ich.x, -f.wurzel.position.z - ich.y), pan(f.wurzel.position.x, -f.wurzel.position.z));
      break;
    }
    case 'treffer': {
      const [, , zid, von, x, y, z, tot, kopf] = e as [string, string, number, number, number, number, number, number, number?];
      effekte.treffer(x, y, z, 0x8a1010, 24);
      { const sx = von === ichId ? ich.x : x, sy = von === ichId ? ich.y : y, d = Math.hypot(x - sx, y - sy) || 1, fx = x + (x - sx) / d * 0.6, fy = y + (y - sy) / d * 0.6; effekte.fleck(fx, fy, weltHoehe(fx, fy), tot ? 1.5 : 0.9); }
      klang.treffer(false, Math.hypot(x - ich.x, y - ich.y), pan(x, y));
      if (von === ichId && kopf) klang.kopf(pan(x, y));
      if (von === ichId) { trefferZeigen(tot === 1, kopf === 1); if (Math.hypot(x - ich.x, y - ich.y) < 2.6) stoss(0.28, 0); }
      if (zid === ichId) { rotBlitzen(0.5); stoss(0.35, 0); (figur).zucken(); }
      else andere.figur(zid)?.zucken();
      break;
    }
    case 'sagt': if (e[1] === ichId) { if (e[3] === 1) { melden(`+ ${e[2]}`); klang.aufheben(); } else melden(String(e[2])); } break;
    case 'klick': if (e[1] === ichId) { klang.klick(); melden('Keine Munition'); } break;
    case 'eimer': {
      const [, i, wer, n] = e as [string, number, number, number];
      eimerDurchsucht.add(i); eimerZeit = 0;
      const [x, y, z] = eimer[i] ?? [ich.x, ich.y, ich.z];
      effekte.treffer(x, y, z, 0x6a7a5a, 14);
      klang.blech(Math.hypot(x - ich.x, y - ich.y), pan(x, y));
      if (wer === ichId && n > 0) melden('Mülleimer durchsucht');
      break;
    }
    case 'sprung': if (e[1] === ichId) { melden('Abgesprungen! Leertaste öffnet den Gleiter', 3); klang.tuer(0); } break;
    case 'tot': {
      const [, id, von, platz] = e as [string, number, number, number];
      if (von === -1) feedZeile(`<b>${nameVon(id)}</b> <span>von der Zone erwischt</span>`);
      else feedZeile(`<b>${nameVon(von)}</b> <span>erledigt</span> <b>${nameVon(id)}</b>`);
      if (von === ichId && id !== ichId) { erledigt++; melden(`${nameVon(id)} erledigt!`, 2.2); }
      if (id === ichId) {
        meinPlatz = platz; meinLeben = 0;
        zuschauen = von >= 0 ? von : -1;
        if (!rundeEnde && platz > 1) setTimeout(() => endeZeigen(false), 1600);
      }
      break;
    }
    case 'sieg': if (e[1] === ichId) meinPlatz = 1; break;
    case 'ende': {
      rundeEnde = true;
      try { rangliste = JSON.parse(String(e[1])) as [number, number, number][]; } catch { rangliste = []; }
      setTimeout(() => endeZeigen(true), 1200);
      break;
    }
  }
}

// ---------- Warte- und Endbildschirm ----------
let rangliste: [number, number, number][] = [];
const warte = el('warte'), ende = el('ende');
function wartenZeigen(rest: number, menschen: string[]) {
  rundeLaeuft = false;
  ende.style.display = 'none';
  warte.style.display = 'flex';
  const link = location.href;
  warte.innerHTML = `<h1>GÖTTINGEN <span>BATTLE ROYALE</span></h1>
    <div class="gross">${rest < 0 ? 'Eine Runde läuft gerade – du bist in der nächsten dabei.' : rest > 0 ? `Abflug in <b>${rest}</b> s` : 'Gleich geht’s los …'}</div>
    <div class="wer">${menschen.map((n) => `<span>${n.replace(/[<>&"]/g, '')}</span>`).join('')}<span class="bots">+ ${Math.max(0, PLAETZE - menschen.length)} Bots</span></div>
    <div class="knoepfe">${rest >= 0 ? '<button data-w="los">Sofort starten</button>' : ''}<button data-w="link" class="zweit">Link kopieren</button></div>
    <div class="klein">Wer diesen Link öffnet, landet in derselben Runde – jeder kämpft für sich.<br><code>${link.replace(/[<>&"]/g, '')}</code></div>`;
  warte.querySelector<HTMLButtonElement>('[data-w="los"]')?.addEventListener('click', () => sitzung?.los());
  warte.querySelector<HTMLButtonElement>('[data-w="link"]')?.addEventListener('click', (ev) => {
    void navigator.clipboard?.writeText(link).then(() => { (ev.target as HTMLElement).textContent = 'Kopiert!'; }, () => {});
  });
}
function endeZeigen(rundeVorbei: boolean) {
  if (!rundeLaeuft && !rundeVorbei) return;
  if (ende.style.display === 'flex' && !rundeVorbei) return;
  const sieg = meinPlatz === 1;
  document.exitPointerLock?.();
  const zeilen = rundeVorbei && rangliste.length
    ? `<table>${rangliste.slice(0, 10).map(([id, p, k]) => `<tr class="${id === sitzung?.ichId ? 'ich' : ''}"><td>#${p}</td><td>${nameVon(id)}${sitzung?.steckbriefe.get(id)?.bot ? ' <small>Bot</small>' : ''}</td><td>${k} erledigt</td></tr>`).join('')}</table>` : '';
  ende.innerHTML = `<h1>${sieg ? 'SIEG IN GÖTTINGEN!' : `Platz ${meinPlatz || '?'} von ${PLAETZE}`}</h1>
    <div class="unter">${erledigt} erledigt${!sieg && zuschauen >= 0 ? ` · erwischt von ${nameVon(zuschauen)}` : !sieg ? ' · die Zone war schneller' : ''}</div>
    ${zeilen}
    <div class="knoepfe">${!rundeVorbei ? '<button data-e="zuschauen" class="zweit">Zuschauen</button>' : ''}<button data-e="nochmal">Nochmal</button><button data-e="zurueck" class="zweit">Zurück</button></div>
    ${!rundeVorbei && sitzung?.online ? '<div class="klein">„Nochmal“ startet sofort neu, wenn kein Freund mehr in der Runde lebt.</div>' : ''}`;
  ende.style.display = 'flex';
  ende.querySelector('[data-e="zuschauen"]')?.addEventListener('click', () => { ende.style.display = 'none'; });
  ende.querySelector('[data-e="nochmal"]')?.addEventListener('click', () => { sitzung?.nochmal(); if (sitzung?.online) ende.querySelector<HTMLElement>('.knoepfe')!.innerHTML = '<div class="klein">Neue Runde wird vorbereitet …</div>'; });
  ende.querySelector('[data-e="zurueck"]')?.addEventListener('click', () => { location.href = IM_BROWEG ? '/' : location.pathname; });
}

function rundeAufbauen(r: RundenStart) {
  // Beute und Kisten neu: alte Gruppen weg, neue anlegen (dinge/kisten kennen kein „alles leeren“)
  szene.remove(dinge.gruppe); szene.remove(kisten.gruppe);
  dinge = neueDinge(); kisten = neueKisten();
  dinge.setzen(r.dinge); kisten.setzen(r.dinge);
  eimerDurchsucht.clear(); for (const i of r.eimer) eimerDurchsucht.add(i);
  ablauf = r.ablauf;
  karte.runde(r.ablauf);
  andere.abgleichen(sitzung!.steckbriefe);
  meinLeben = 100; meinPlatz = 0; erledigt = 0; lebend = PLAETZE; zuschauen = -1; rundeEnde = false; rangliste = [];
  offen.length = 0; inv = null; fortschritt = null;
  imFlug = true; flugIds = new Set(r.spieler.map((s) => s.id));
  const f = flugBei(r.ablauf.flug, 0);
  Object.assign(ich, { x: f.x, y: f.y, z: f.z, vx: 0, vy: 0, vz: 0, luft: 1, amBoden: false });
  blick.gier = f.kurs; blick.neig = 0.35;
  rzeitServer = 0; rzeitAm = performance.now();
  lebenBalken.style.width = '100%'; lebenBalken.style.background = '#6fd36f';
  warte.style.display = 'none'; ende.style.display = 'none';
  feed.innerHTML = '';
  rundeLaeuft = true;
  melden('Leertaste: aus dem Flugzeug springen', 4);
  el('karte').style.display = 'block';
  // Der Abflugpunkt liegt bis zu 600 m von der Mitte, um die herum beim Warten geladen wurde. Bis die Kacheln dort da
  // sind, sähe man unter dem Flugzeug nur weißen Himmel (Probe 19.12.) – deshalb ein kurzer Vorhang, solange geladen wird.
  stadt.aktualisieren(f.x + Math.sin(f.kurs) * 150, f.y + Math.cos(f.kurs) * 150);
  vorhangZeit = 0; vorhang.style.transition = 'none'; vorhang.style.opacity = '1'; vorhang.style.display = 'flex';
}

const vorhang = el('vorhang');
let vorhangZeit = -1;
function vorhangPruefen(dt: number) {
  if (vorhangZeit < 0) return;
  vorhangZeit += dt;
  if ((vorhangZeit > 0.8 && stadt.ladend === 0) || vorhangZeit > 6) {
    vorhangZeit = -1;
    vorhang.style.transition = 'opacity .7s'; vorhang.style.opacity = '0';
    setTimeout(() => { if (vorhangZeit < 0) vorhang.style.display = 'none'; }, 750);
  }
}

// ---------- Stand vom Server ----------
function standVerarbeiten(st: BrStand) {
  andere.stand({ tick: st.tick, ack: st.ack, s: st.s, z: [], zeit: st.zeit } as Stand);
  rzeitServer = st.rzeit; rzeitAm = performance.now();
  flugIds = new Set(st.flug);
  lebend = st.lebend;
  for (const e of st.e ?? []) ereignis(e);
  lebende.clear();
  for (const z of st.s) if (!(z[8] & 16) && !flugIds.has(z[0])) lebende.set(z[0], [z[1], z[2], z[3]]);
  if (st.inv) invZeigen(st.inv);
  const ichId = sitzung?.ichId ?? -1;
  const z = st.s.find((r) => r[0] === ichId);
  if (!z) return;
  if (z[9] !== meinLeben) {
    meinLeben = z[9]; lebenBalken.style.width = `${Math.max(0, meinLeben)}%`;
    lebenBalken.style.background = meinLeben > 50 ? '#6fd36f' : meinLeben > 25 ? '#e6c84a' : '#e05050';
  }
  imFlug = flugIds.has(ichId);
  Object.assign(ich, { x: z[1], y: z[2], z: z[3], vx: z[5], vy: z[6], vz: z[7], amBoden: (z[8] & 1) === 1, luft: (z[8] & 192) === 192 ? 3 : z[8] & 64 ? 1 : z[8] & 128 ? 2 : 0, rutsch: z[12] ?? 0 });
  while (offen.length && offen[0].seq <= st.ack) offen.shift();
  if (!imFlug && meinLeben > 0) for (const e of offen) bewegen(ich, e, 1 / TAKT, welt, weltHoehe, ichId);
}

// Sitzung erst nach dem Laden der Stadt öffnen: Wer noch lädt, verpasste sonst den Abflug
function sitzungOeffnen() {
  if (serverAdresse) {
    const s = new OnlineBrSitzung(serverAdresse, name, skin, gruppe);
    s.aufFehler = (t) => { if (rundeLaeuft) melden(t, 6); else { warte.style.display = 'flex'; warte.innerHTML = `<h1>GÖTTINGEN <span>BATTLE ROYALE</span></h1><div class="gross">${t}</div><div class="knoepfe"><button onclick="location.reload()">Neu verbinden</button></div>`; } };
    sitzung = s;
  } else {
    sitzung = new OfflineBrSitzung(() => new BrRaum(welt, weltHoehe, wege, haeuser, eimer), name, skin);
  }
  sitzung.aufStand = standVerarbeiten;
  sitzung.aufStart = rundeAufbauen;
  sitzung.aufWarten = wartenZeigen;
  sitzung.aufAenderung = () => andere.abgleichen(sitzung!.steckbriefe);
  if (sitzung instanceof OfflineBrSitzung) sitzung.starten();
  else wartenZeigen(0, [name]);
}

// ---------- Eingabe, Menü ----------
const eingabe = new EingabeGeraet(renderer.domElement);
menueBauen({
  flaeche: renderer.domElement,
  ruhig: (an) => eingabe.ruhigStellen(an),
  empfindlichkeit: (f) => { eingabe.empfindlichkeit = 0.0024 * f; },
  aoAn: () => !!verdeckung?.ao.enabled,
  ao: (an) => {
    if (verdeckung) verdeckung.ao.enabled = an; // nur den AO-Durchgang schalten, ein anderer Zeichenweg übersetzt alle Programme neu
    else if (an && !HANDY) { verdeckung = new Verdeckung(renderer, szene, kamera); verdeckung.groesse(innerWidth, innerHeight); }
  },
  online: true,
  verlassen: () => { location.href = IM_BROWEG ? '/' : location.pathname; },
  laedt: () => !ladeFertig,
  modus: 'solo',
  modusWechseln: () => {},
});
const blick = { gier: ich.blick, neig: 0.08 };
if (eingabe.geraet === 'touch' || HANDY) document.body.classList.add('touch');
for (const k of document.querySelectorAll<HTMLElement>('[data-knopf]')) {
  const n = k.dataset.knopf!;
  k.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); eingabe.knopf(n, true); }, { passive: false });
  k.addEventListener('touchend', (e) => { e.preventDefault(); eingabe.knopf(n, false); });
}

// ---------- Kamera ----------
const SCHULTER = { hinten: 3.6, rechts: 0.7, hoch: 1.45, ueber: 0.35, zielHinten: 2.7, zielRechts: 1.55, zielHoch: 0.18 };
if (skin !== 'kuh') Object.assign(SCHULTER, { zielHinten: 3.0, zielRechts: 1.85 });
let kamAbstand = SCHULTER.hinten, zielAnteil = 0, luftAnteil = 0;
let wackeln = 0, rueck = 0;
const rutschbild = new Rutschbild(autos.schwaden, HANDY);
andere.rutscht = (id, l, dt) => { if (id !== sitzung?.ichId) rutschbild.zeigen(id, l, dt, Math.hypot(l.x - ich.x, l.y - ich.y), pan(l.x, l.y)); };
function stoss(w: number, r: number) { wackeln = Math.min(1, wackeln + w); rueck = Math.min(0.09, rueck + r); }
const schulterWeit = () => THREE.MathUtils.lerp(SCHULTER.rechts, SCHULTER.zielRechts, zielAnteil);
/** Kamerastrahl aus den aktuellen Werten – Bild und Schuss nehmen denselben, sonst liegt das Kreuz neben der Kugel */
function kameraStrahl(ix: number, iy: number, iz: number): Strahl {
  const g = blick.gier, n = blick.neig, rechts = schulterWeit() * (1 - luftAnteil);
  const fx = Math.sin(g) * Math.cos(n), fy = Math.cos(g) * Math.cos(n), fz = -Math.sin(n);
  const px = ix + Math.cos(g) * rechts, py = iy - Math.sin(g) * rechts, pz = iz + SCHULTER.hoch + SCHULTER.zielHoch * zielAnteil + 1.2 * luftAnteil;
  let cz = Math.max(pz - fz * kamAbstand + SCHULTER.ueber * (1 - zielAnteil * 0.6), weltHoehe(px - fx * kamAbstand, py - fy * kamAbstand) + 0.3);
  const haus = haeuser.bei(ix, iy);
  if (haus >= 0 && iz < haeuser.boden[haus] + haeuser.hoehe[haus]) cz = Math.min(cz, haeuser.boden[haus] + haeuser.hoehe[haus] - 0.22);
  return strahlAus(px, py, pz, fx, fy, fz, kamAbstand, cz);
}
/** Entfernung des Punkts unter dem Kreuz, gemerkt beim Wechsel Zielen an/aus */
let kreuzWeit = 30, zielteVorher = false, kreuzSchub = '';
function kameraSetzen(dt: number, zielen: boolean, ix: number, iy: number, iz: number) {
  const strahlAlt = kameraStrahl(ix, iy, iz), anteilAlt = zielAnteil;
  if (zielen !== zielteVorher) {
    zielteVorher = zielen;
    const z = strahlAnFigur(strahlAlt, ix, iy, iz);
    if (z) kreuzWeit = kamAbstand + kugelZumKreuz(welt, weltHoehe, { x: ix, y: iy, z: iz }, blick.gier, schulterWeit(), z, andere.gegnerOrte(), sitzung?.ichId ?? -1).abstand;
  }
  zielAnteil += ((zielen ? 1 : 0) - zielAnteil) * Math.min(1, dt * 10);
  luftAnteil += (((ich.luft ?? 0) > 0 && (ich.luft ?? 0) < 3 ? 1 : 0) - luftAnteil) * Math.min(1, dt * 2);
  const hinten = THREE.MathUtils.lerp(SCHULTER.hinten, SCHULTER.zielHinten, zielAnteil) + 2.4 * luftAnteil;
  const rechts = schulterWeit() * (1 - luftAnteil), g = blick.gier, n = blick.neig;
  const wx = ix + Math.cos(g) * rechts - Math.sin(g) * Math.cos(n) * hinten, wy = iy - Math.sin(g) * rechts - Math.cos(g) * Math.cos(n) * hinten;
  const frei = welt.strahl(ix, iy, wx + (wx - ix) * 0.12, wy + (wy - iy) * 0.12, iz + SCHULTER.hoch + SCHULTER.zielHoch * zielAnteil + 1.2 * luftAnteil);
  const ziel = Math.max(0.6, hinten * frei - 0.25);
  kamAbstand = ziel < kamAbstand ? ziel : kamAbstand + (ziel - kamAbstand) * Math.min(1, dt * 4);
  // die Kamera rückt beim Zielen zur Seite; der Punkt unter dem Kreuz bleibt dabei stehen
  if (Math.abs(zielAnteil - anteilAlt) > 1e-4 && luftAnteil < 0.02) kreuzHalten(strahlAlt, kreuzWeit, () => kameraStrahl(ix, iy, iz), blick);
  const strahl = kameraStrahl(ix, iy, iz);
  kamera.position.set(strahl.x, strahl.z, -strahl.y);
  kamera.lookAt(strahl.x + strahl.dx * 20, strahl.z + strahl.dz * 20, -(strahl.y + strahl.dy * 20));
  kamera.fov = THREE.MathUtils.lerp(62 + 13 * rutschbild.schwung, 46, zielAnteil);
  kamera.updateProjectionMatrix();
  let v = '';
  if (wackeln > 0 || rueck > 0) {
    const t = performance.now() / 1000, zoom = Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)) / 0.6, q = wackeln * wackeln * zoom;
    kamera.rotateX(rueck * zoom + q * 0.03 * Math.sin(t * 61.3));
    kamera.rotateY(q * 0.03 * Math.sin(t * 47.1 + 1.3));
    kamera.rotateZ(q * 0.02 * Math.sin(t * 53.7 + 2.1));
    wackeln = Math.max(0, wackeln - dt * 2.5); rueck *= Math.exp(-dt * 11);
    if (rueck < 1e-4) rueck = 0;
    // Rückstoß kippt nur das Bild: Kreuz auf den Punkt schieben, den die Kugel wirklich trifft
    if (rueck > 0 || q > 0.01) v = kreuzVersatz(kamera, strahl).map((p) => `${p}px`).join(' ');
  }
  if (v !== kreuzSchub) { kreuzSchub = v; fadenkreuz.style.translate = v; anz.kreuz.style.translate = v; }
}
/** Im Flugzeug: Kamera kreist frei um das Flugzeug (Maus/Wischen), damit man sich den Landeplatz aussuchen kann */
function kameraFlug(x: number, y: number, z: number) {
  const g = blick.gier, n = THREE.MathUtils.clamp(blick.neig, 0.15, 1.0), d = 34;
  kamera.position.set(x - Math.sin(g) * Math.cos(n) * d, z + Math.sin(n) * d + 4, -(y - Math.cos(g) * Math.cos(n) * d));
  kamera.lookAt(x + Math.sin(g) * 30, z - 25, -(y + Math.cos(g) * 30));
  kamera.fov = 62; kamera.updateProjectionMatrix();
}
/** Vor der ersten Runde: langsamer Rundflug über die Altstadt */
function kameraWarten(t: number) {
  const w = t * 0.05, r = 260;
  kamera.position.set(MITTE.x + Math.sin(w) * r, weltHoehe(MITTE.x, MITTE.y) + 150, -(MITTE.y + Math.cos(w) * r));
  kamera.lookAt(MITTE.x, weltHoehe(MITTE.x, MITTE.y), -MITTE.y);
  kamera.fov = 55; kamera.updateProjectionMatrix();
}
function schattenFolgen(x: number, y: number, z: number) {
  schatten.folgen(x, z, -y, sonneRichtung, stadt.geladen);
  sonne.target.position.set(x, z, -y);
  sonne.position.set(x + sonneRichtung.x * 400, z + sonneRichtung.y * 400, -y + sonneRichtung.z * 400);
  const texel = (sc.right - sc.left) / stufe.schatten;
  sonne.position.x = Math.round(sonne.position.x / texel) * texel; sonne.position.z = Math.round(sonne.position.z / texel) * texel;
  sonne.target.position.x = Math.round(sonne.target.position.x / texel) * texel; sonne.target.position.z = Math.round(sonne.target.position.z / texel) * texel;
}

// Blitz nahe dran: Bildschirm hellt auf, Donner (leiser und später, je weiter weg)
zonenbild.aufBlitz = (_d, x, y) => {
  const d = Math.hypot(x - ich.x, y - ich.y);
  if (d > 260) return;
  const s = Math.max(0.12, 0.65 * (1 - d / 260));
  blitzEl.style.transition = 'none'; blitzEl.style.opacity = String(s);
  requestAnimationFrame(() => { blitzEl.style.transition = 'opacity .35s'; blitzEl.style.opacity = '0'; });
  setTimeout(() => klang.bumm(d * 1.8 + 30, pan(x, y)), Math.min(1500, d * 3));
};

// ---------- Takt ----------
const fern: { absicht: Partial<Eingabe_> | null } = { absicht: null };
let zieltGerade = false;
const fadenkreuz = el('fadenkreuz');
let rest = 0;
const vorher = { x: ich.x, y: ich.y, z: ich.z };
/** Kreuz-Strahl und Kugelbahn von der Waffe zum Punkt unter dem Kreuz. Vorher flog die Kugel parallel zum Kamerablick, bis 1,85 m neben
 *  dem Kreuz (die Schulterkamera sitzt seitlich) */
function zielStrahl(): Pick<Eingabe_, 'zielA' | 'zielS' | 'zielG' | 'zielK' | 'zielSeite'> | null {
  const z = strahlAnFigur(kameraStrahl(ich.x, ich.y, ich.z), ich.x, ich.y, ich.z); if (!z) return null;
  const { zielG, zielK, zielSeite } = kugelZumKreuz(welt, weltHoehe, ich, blick.gier, schulterWeit(), z, andere.gegnerOrte(), sitzung?.ichId ?? -1);
  return { ...z, zielG, zielK, zielSeite };
}
// Kiste und Mülleimer öffnen per Halten (wie im Raid): solange der Hinweis steht, geht „nutzen“ erst nach 0,6 s gedrückt raus
const KISTE_HALTEN = 0.6;
let zielKiste = false, kisteHalten = 0;
function kisteNutzen(gedrueckt: boolean): boolean {
  if (!gedrueckt) { kisteHalten = 0; return false; }
  if (!zielKiste && kisteHalten === 0) return true;
  kisteHalten += 1 / TAKT;
  return kisteHalten >= KISTE_HALTEN;
}
let zuschauWechsel = false;
// Die Eingabe liest gedrückte Tasten nur einmal je Bild. Ein kurzer Tipp auf die Leertaste fällt bei wenigen Bildern je
// Sekunde (Ladephase, schwache Geräte) zwischen zwei Bilder und ginge verloren – der Absprung ist aber genau so ein Tipp.
// Deshalb merkt sich ein Tastendruck den Sprung bis zum nächsten Takt (Probe 19.12.: Sprung kam nicht an, Absetzen am Streckenende).
let sprungGemerkt = false;
addEventListener('keydown', (ev) => { if (ev.code === 'Space' && !ev.repeat) sprungGemerkt = true; });
function festerTakt(s: Steuerung) {
  if (sprungGemerkt) { s = { ...s, springen: true }; sprungGemerkt = false; }
  vorher.x = ich.x; vorher.y = ich.y; vorher.z = ich.z;
  if (!sitzung || !rundeLaeuft) { sitzung?.takt(); return; }
  const ichId = sitzung.ichId;
  // tot: Leertaste schaltet weiter, wem man zuschaut
  if (meinLeben <= 0 || ichId < 0) {
    if (s.springen && !zuschauWechsel) { const ids = [...lebende.keys()].filter((i) => i !== ichId); if (ids.length) zuschauen = ids[(ids.indexOf(zuschauen) + 1) % ids.length]; }
    zuschauWechsel = s.springen;
    sitzung.takt(); return;
  }
  const e: Eingabe_ = { seq: ++seq, vor: s.vor, seit: s.seit, rennen: s.rennen && !s.zielen, springen: s.springen, blick: blick.gier,
    zielen: s.zielen, schuss: s.schiessen, nutzen: kisteNutzen(s.nutzen), wechseln: s.wechseln, nachladen: s.nachladen, heilen: s.heilen, rutschen: s.rutschen || undefined,
    platz: s.platz || undefined, ...(fern.absicht ?? {}) };
  if (fern.absicht?.blick !== undefined) blick.gier = fern.absicht.blick;
  if (e.zielen || e.schuss) { const strahl = zielStrahl(); if (strahl) Object.assign(e, strahl); }
  offen.push(e);
  zieltGerade = !!e.zielen && !imFlug;
  if (offen.length > 90) offen.shift();
  sitzung.senden(e);
  if (!imFlug) bewegen(ich, e, 1 / TAKT, welt, weltHoehe, ichId);
  sitzung.takt();
}

// Absprung- und Fallhinweis
const luftEl = el('luft');
let luftText = '';
function luftHinweis() {
  const l = ich.luft ?? 0, m = Math.max(0, Math.round(ich.z - weltHoehe(ich.x, ich.y)));
  const touch = document.body.classList.contains('touch');
  const text = !rundeLaeuft || meinLeben <= 0 ? '' : imFlug ? `${touch ? 'Hops-Knopf' : 'Leertaste'}: abspringen · ${touch ? 'wischen' : 'Maus'}: umsehen`
    : l === 1 ? `${m} m · ${touch ? 'Hops-Knopf' : 'Leertaste'}: Gleiter öffnen${m > 185 ? ' (ab 185 m)' : ''}` : l === 2 ? `${m} m · ${touch ? 'Stick' : 'W/S'} schneller/langsamer · ${touch ? 'wischen' : 'Maus'} lenkt` : l === 3 ? `${m} m · Landung` : '';
  if (text !== luftText) { luftText = text; luftEl.textContent = text; luftEl.style.display = text ? 'block' : 'none'; }
}

let sturmAnteil = 0, sturmSchmerz = 0;
function zoneZeichnen(dt: number) {
  if (!ablauf || !rundeLaeuft) { zonenbild.gruppe.visible = false; sturm.style.opacity = '0'; return; }
  zonenbild.gruppe.visible = true;
  const t = rzeit();
  zone = zoneBei(ablauf, t);
  zonenbild.setzen(zone.x, zone.y, zone.r, zone.schrumpft || zone.rest < 30 ? zone.naechster : null);
  const ziel = (zuschauen >= 0 && meinLeben <= 0 && lebende.get(zuschauen)) || [ich.x, ich.y];
  const aussen = !imFlug && draussen(zone, ziel[0], ziel[1]);
  zonenbild.zeichnen(dt, kamera, { x: ziel[0], y: ziel[1] }, true);
  // draußen: dichter lila Dunst, man sieht kaum noch etwas („wirklich dicht“)
  sturmAnteil += ((aussen ? 1 : 0) - sturmAnteil) * Math.min(1, dt * 3);
  nebel.color.copy(NEBEL_FARBE).lerp(STURM_FARBE, sturmAnteil);
  nebel.density = NEBEL_DICHTE + sturmAnteil * (HANDY ? 0.03 : 0.024);
  sturm.style.opacity = String(sturmAnteil * 0.75);
  if (aussen && meinLeben > 0 && zone.schaden > 0) { sturmSchmerz -= dt; if (sturmSchmerz <= 0) { sturmSchmerz = 1; rotBlitzen(0.35); klang.treffer(false, 0, 0); } }
  // Uhr oben
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const text = imFlug && t < ablauf.flug.dauer ? `Abflug · Landeplatz aussuchen` : zone.stufe >= STUFEN.length ? 'Letzte Zone' : zone.schrumpft ? `Zone zieht zusammen <b>${mm(zone.rest)}</b>` : `Zone ${zone.stufe + 1}/${STUFEN.length} · schrumpft in <b>${mm(zone.rest)}</b>`;
  if (uhr.innerHTML !== text) uhr.innerHTML = text;
  uhr.classList.toggle('eng', zone.schrumpft);
  const z2 = `<span>Noch <b>${lebend}</b></span><span>Erledigt <b>${erledigt}</b></span>`;
  if (zahlen.innerHTML !== z2) zahlen.innerHTML = z2;
}

function hudZeichnen(dt: number) {
  const kannNutzen = rundeLaeuft && meinLeben > 0 && !imFlug && !(ich.luft ?? 0);
  const d = kannNutzen ? dinge.naechstes(ich.x, ich.y, ich.z) : null;
  const kisteD = kannNutzen ? kisten.naechsteZu(ich.x, ich.y, ich.z) : -1;
  const eim = kannNutzen ? naechsterEimer(ich.x, ich.y, ich.z) : null;
  const dd = d ? Math.hypot(d.x - ich.x, d.y - ich.y) : Infinity;
  const tasteE = eingabe.geraet === 'pad' ? 'X' : eingabe.geraet === 'touch' ? 'Nutzen' : 'E';
  const halten = (p: number) => `${eingabe.geraet === 'touch' ? '' : ' (halten)'}<i class="halten"><b style="width:${p.toFixed(0)}%"></b></i>`;
  zielKiste = false;
  if (kisteD >= 0 && kisteD + 0.5 < dd && (!eim || kisteD < eim.d)) {
    zielKiste = true;
    anz.hinweis.innerHTML = `<kbd>${tasteE}</kbd>${kisten.naechsteSorte === 3 ? 'Spind' : 'Kiste'} öffnen${halten(Math.min(100, (kisteHalten / KISTE_HALTEN) * 100))}`;
    anz.hinweis.style.display = 'block';
  } else if (eim && eim.d < dd + 0.3) {
    zielKiste = true;
    anz.hinweis.innerHTML = `<kbd>${tasteE}</kbd>Mülleimer durchsuchen${halten(Math.min(100, (kisteHalten / KISTE_HALTEN) * 100))}`;
    anz.hinweis.style.display = 'block';
  } else if (d) {
    const info = DINGE[d.art];
    anz.hinweis.innerHTML = `<kbd>${tasteE}</kbd>${info.name}${d.n > 1 && info.typ !== 'fern' && info.typ !== 'nah' ? ` (${d.n})` : ''} aufheben`;
    anz.hinweis.style.display = 'block';
  } else anz.hinweis.style.display = 'none';
  if (fortschritt) {
    fortschritt.rest -= dt;
    anz.balken.style.display = 'block';
    anz.balkenWert.style.width = `${Math.min(100, (1 - fortschritt.rest / fortschritt.dauer) * 100)}%`;
    if (fortschritt.rest <= 0) fortschritt = null;
  } else anz.balken.style.display = 'none';
  if (meldungZeit > 0) { meldungZeit -= dt; if (meldungZeit <= 0) anz.meldung.style.opacity = '0'; }
  document.body.classList.toggle('tot', rundeLaeuft && meinLeben <= 0);
}

// Testzugang für Proben im Browser
Object.assign(window, {
  spiel: {
    ich, blick, kamera, szene, THREE, welt, figur, andere, stadt, haeuser, weltHoehe, zonenbild,
    sitzung: () => sitzung,
    fernsteuern: (a: Partial<Eingabe_> | null) => { fern.absicht = a; },
    bereit: () => stadt.ladend === 0 && stadt.geladen > 0 && figur.geladen,
    zustand: () => ({ rundeLaeuft, imFlug, meinLeben, meinPlatz, erledigt, lebend, rzeit: rzeit(), zone, ladeFertig, inv }),
  },
});

let ladeFertig = false, ladeZeit = 0, ladeRuhig = 0;
let shaderFertig = false, shaderGestartet = false;
function ladenPruefen(dt: number) {
  ladeZeit += dt;
  if (!shaderGestartet && ((stadt.ladend === 0 && stadt.geladen > 0 && figur.geladen) || ladeZeit > 20)) { shaderGestartet = true; stadt.vorbereiten(renderer, kamera, szene).then(() => { shaderFertig = true; }); }
  const ruhig = stadt.ladend === 0 && stadt.geladen > 0 && figur.geladen && shaderFertig;
  ladeRuhig = ruhig ? ladeRuhig + dt : 0;
  const n = stadt.geladen, o = stadt.ladend;
  ladeSchritt(0.45 + 0.5 * (n / Math.max(1, n + o)) * Math.min(1, ladeZeit / 1.5), o ? `Häuser werden geladen … ${n}/${n + o}` : shaderFertig ? 'Gleich geht’s los …' : 'Grafik wird vorbereitet …');
  if (ladeZeit > 12 && n === 0 && verdeckung) { verdeckung = null; localStorage.setItem('raid-ohneao', '1'); }
  if (params.has('aufnahme') || (ladeZeit > 1.5 && ladeRuhig > 0.6) || ladeZeit > (shaderFertig ? 45 : 180)) {
    ladeFertig = true; ladeSchritt(1, 'Los!'); stadt.wahrzeichenFreigeben();
    const l = document.getElementById('laden'); if (l) l.remove();
    sitzungOeffnen();
  }
}
ladeSchritt(0.45, 'Häuser werden geladen …');

let figurBlick = 0, kachelZeit = 0, fpsZeit = 0, fpsZahl = 0, uhrZeit = 0;
function bild(dt: number) {
  uhrZeit += dt;
  vorhangPruefen(dt);
  const s = eingabe.abholen(dt);
  blick.gier += s.dreh * (s.zielen ? 0.55 : 1);
  blick.neig = THREE.MathUtils.clamp(blick.neig + s.neig * (s.zielen ? 0.55 : 1), -0.9, 1.1);
  rest += dt;
  let n = 0;
  while (rest >= 1 / TAKT - 1e-6 && n < 4) { festerTakt(s); rest -= 1 / TAKT; n++; s.springen = false; }
  if (n === 4) rest = 0;
  const a = Math.min(1, rest * TAKT);
  let x = vorher.x + (ich.x - vorher.x) * a, y = vorher.y + (ich.y - vorher.y) * a, z = vorher.z + (ich.z - vorher.z) * a;
  // Flugzeug und eigene Position im Flug aus der Rundenzeit (glatt, unabhängig vom Netztakt)
  let flugPos: { x: number; y: number; z: number; kurs: number } | null = null;
  if (ablauf && rundeLaeuft) {
    const t = rzeit(), f = ablauf.flug, an = t / f.dauer;
    if (an < 1.25) {
      flugPos = { x: f.ax + (f.bx - f.ax) * an, y: f.ay + (f.by - f.ay) * an, z: f.z, kurs: Math.atan2(f.bx - f.ax, f.by - f.ay) };
      flugzeug.setzen(flugPos.x, flugPos.y, flugPos.z, flugPos.kurs, dt);
    }
    flugzeug.gruppe.visible = an < 1.25;
    if (imFlug && flugPos) { x = flugPos.x; y = flugPos.y; z = flugPos.z; }
  } else flugzeug.gruppe.visible = false;
  const tempo = Math.hypot(ich.vx, ich.vy);
  figurBlick = zieltGerade || (ich.luft ?? 0) > 0 ? blick.gier : tempo < 0.4 ? figurBlick : Math.atan2(ich.vx, ich.vy);
  figur.luft = ich.luft ?? 0; figur.rutscht = (ich.rutsch ?? 0) > 0; figur.rutschVz = ich.vz;
  rutschbild.zeigen(-1, { x, y, z, vx: ich.vx, vy: ich.vy, rutsch: meinLeben > 0 ? ich.rutsch : 0, amBoden: ich.amBoden }, dt);
  if (rutschbild.aufprall > 0) { wackeln = Math.max(wackeln, 0.35 + 0.4 * rutschbild.aufprall); rutschbild.aufprall = 0; }
  figur.sitzt = false;
  figur.setzen(x, y, z, figurBlick, tempo, dt, ich.amBoden);
  figur.wurzel.visible = rundeLaeuft && !imFlug && meinLeben > 0;
  luftHinweis();
  andere.zeichnen(dt, { x: kamera.position.x, y: -kamera.position.z });
  // wer noch im Flugzeug sitzt, ist unsichtbar (der Server führt ihn an der Flugzeugposition)
  for (const id of sitzung?.steckbriefe.keys() ?? []) { const f = andere.figur(id); if (f) f.wurzel.visible = rundeLaeuft && !flugIds.has(id); }
  kisten.zeichnen(dt, x, y);
  dinge.zeichnen(dt, x, y);
  autos.zeichnen(dt, undefined, { x, y });
  moebel.aktualisieren(x, y);
  effekte.zeichnen(dt);
  eimerAktualisieren(dt);
  rasen.zeit(performance.now() / 1000);
  BODEN_NASS.value = Math.min(1, stadt.nacht.value * 1.2);
  KISTEN_HELL.value = 0.06 + 0.39 * (1 - stadt.nacht.value);
  stimmung.nacht = stadt.nacht.value; stimmung.nebel = 0.65; stimmung.aktualisieren(dt, kamera);
  figur.zielen(zieltGerade);
  { const fa = inv ? inv.waffen[inv.hand] : null, v = zieltGerade && fa && DINGE[fa].typ === 'fern' ? (fa === 'schrot' ? 'visier schrot' : fa === 'gewehr' ? 'visier gewehr' : 'visier') : '';
    if (fadenkreuz.className !== v) fadenkreuz.className = v; }
  hudZeichnen(dt);
  // Kamera: Warten, Flugzeug, tot (zuschauen) oder Schulter
  let kx = x, ky = y, kz = z;
  if (!rundeLaeuft) kameraWarten(uhrZeit);
  else if (imFlug && flugPos) kameraFlug(flugPos.x, flugPos.y, flugPos.z);
  else {
    if (meinLeben <= 0) {
      if (zuschauen < 0 || !lebende.has(zuschauen)) zuschauen = [...lebende.keys()].find((i) => i !== sitzung?.ichId) ?? -1;
      const f = zuschauen >= 0 ? andere.figur(zuschauen) : null;
      if (f) { kx = f.wurzel.position.x; ky = -f.wurzel.position.z; kz = f.wurzel.position.y; }
    }
    kameraSetzen(dt, zieltGerade && meinLeben > 0, kx, ky, kz);
  }
  zoneZeichnen(dt);
  if (ablauf && zone && rundeLaeuft) karte.zeichnen(ablauf, zone, kx, ky, blick.gier, imFlug ? Math.min(1, rzeit() / ablauf.flug.dauer) : null, []);
  schattenFolgen(rundeLaeuft ? kx : kamera.position.x, rundeLaeuft ? ky : -kamera.position.z, rundeLaeuft ? kz : weltHoehe(MITTE.x, MITTE.y));
  { // Haustüren gehen vor jedem auf, der in die Nähe kommt
    const leute: Person[] = [ich];
    for (const id of lebende.keys()) { const f = id === sitzung?.ichId ? null : andere.figur(id); if (f) leute.push({ x: f.wurzel.position.x, y: -f.wurzel.position.z, z: f.wurzel.position.y }); }
    detailNacht.value = stadt.nacht.value;
    hausdetail.aktualisieren(dt, kamera.position.x, -kamera.position.z, leute);
    const stoerer = leute.map((p, i): Stoerer => ({ x: p.x, y: p.y, z: p.z ?? 0, art: i ? 'spieler' : 'ich' }));
    for (const r of autos.zeilen.values()) if (Math.abs(r[1] - x) < 60 && Math.abs(r[2] - y) < 60) stoerer.push({ x: r[1], y: r[2], z: r[3], art: 'auto', tempo: 0 });
    umwelt.aktualisieren({ dt, zeit: performance.now() / 1000, kamera, stoerer });
  }
  kachelZeit -= dt;
  if (kachelZeit <= 0) {
    // im Flugzeug und beim Warten die Kacheln unter der Kamera laden (Ziel des Blicks), sonst um die Figur
    const lx = imFlug || !rundeLaeuft ? kamera.position.x : x, ly = imFlug || !rundeLaeuft ? -kamera.position.z : y;
    stadt.aktualisieren(lx, ly); stadt.schilderLicht(); baumbild.aktualisieren(lx, ly); rasen.aktualisieren(lx, ly); raeder.aktualisieren(lx, ly);
    kachelZeit = 0.25; el('ort').textContent = rundeLaeuft && !imFlug ? namen.bei(x, y) : '';
  }
  kamera.updateMatrixWorld(); andere.schilderOrdnen(kamera, innerHeight, dt);
  if (!shaderFertig && !params.has('aufnahme') && !ladeFertig) { /* Ladebildschirm deckt ab */ }
  else {
    const malen = () => { if (verdeckung) verdeckung.zeichnen(); else renderer.render(szene, kamera); };
    if (wolken) { wolken.schritt(dt, kamera.position, stadt.nacht.value, su.sunPosition.value.y); wolken.zeichnen(malen); } else malen();
  }
  if (!ladeFertig) ladenPruefen(dt);
  fpsZeit += dt; fpsZahl++;
  if (fpsZeit > 0.5) {
    hud.textContent = `${Math.round(fpsZahl / fpsZeit)} fps · ${stadt.geladen} Kacheln${stadt.ladend ? ' (lädt)' : ''} · ${sitzung?.online ? 'online' : 'offline'}`;
    fpsZeit = 0; fpsZahl = 0;
  }
}

let zuletzt = performance.now();
function schleife() {
  const jetzt = performance.now();
  const dt = Math.min(0.1, (jetzt - zuletzt) / 1000);
  zuletzt = jetzt;
  FASSADEN_ZEIT.value += dt;
  bild(dt);
  requestAnimationFrame(schleife);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); verdeckung?.groesse(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); });
kameraWarten(0);
stadt.aktualisieren(MITTE.x, MITTE.y);
baumbild.aktualisieren(MITTE.x, MITTE.y);
raeder.aktualisieren(MITTE.x, MITTE.y);
requestAnimationFrame(schleife);

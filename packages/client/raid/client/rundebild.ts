// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rundebild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Runde im Bild: Uhr und Phase, Tag/Nacht-Licht, Seuchenwand um den sicheren Kreis, Lichtsäule am Ausgang,
// Koffer-Leuchtfeuer, Karte (Zeichnen und Bedienung in karte.ts), Taschenlampe nachts, Wertung am Ende.
import * as THREE from 'three';
import { Ablauf, AUSGANG_AUF, AUSZIEHEN, PHASEN, imKreis, type Kreis } from '../../../raid-kern/src/runde.ts';
import type { RundeInfo } from '../../../raid-kern/src/protokoll.ts';
import type { Wegenetz } from '../../../raid-kern/src/wegnetz.ts';
import { SPIELGEBIET } from '../../../raid-kern/src/welt.ts';
import { Karte } from './karte.ts';
import { handy, RANG } from './tafelreihe.ts';
import { BELICHTUNG_NACHT, BELICHTUNG_TAG } from './farbfilm.ts';

export interface Licht {
  renderer: THREE.WebGLRenderer; szene: THREE.Scene; sonne: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  himmel: Record<string, THREE.IUniform>; himmelMesh: THREE.Object3D; sonneRichtung: THREE.Vector3; nacht: { value: number }; fog: THREE.FogExp2;
}

// Wand der Seuche: Zylinder um den sicheren Kreis, unten dicht, oben ausgefranst; Muster in Metern (Bogenlänge), damit es beim Schrumpfen nicht zieht
const nebelMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  uniforms: { uZeit: { value: 0 }, uNacht: { value: 0 }, uUnten: { value: 0 } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uZeit; uniform float uNacht; uniform float uUnten; varying vec3 vW;
    float h(vec2 p){ p = fract(p * vec2(0.1031, 0.103)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
    float r(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      vec2 q = vec2(vW.x + vW.z, vW.y) * 0.05 + vec2(uZeit * 0.06, -uZeit * 0.1);
      float n = 0.55 * r(q) + 0.3 * r(q * 2.3) + 0.15 * r(q * 5.1);
      float hoch = clamp((vW.y - uUnten) / 95.0, 0.0, 1.0);
      float a = pow(1.0 - hoch, 1.3) * (0.35 + 0.75 * n);
      a *= smoothstep(1.5, 9.0, distance(vW, cameraPosition)) * 0.75 + 0.25;
      vec3 c = mix(vec3(0.50, 0.72, 0.20), vec3(0.16, 0.30, 0.06), n) * mix(1.0, 0.45, uNacht);
      gl_FragColor = vec4(c, min(a, 0.88));
    }`,
});
/** Lichtsäule. 23.12.: Helligkeit nach dem Blickwinkel auf den Mantel (Mitte hell, Rand weich) statt nach der Himmelsrichtung; dazu treibender Dunst,
 *  aus der Nähe durchscheinend und nachts gedämpft (uStaerke) – vorher stand am Koffer ein massiver gelber Balken */
const saeulenMat = (farbe: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false,
  uniforms: { uFarbe: { value: new THREE.Color(farbe) }, uStaerke: { value: 1 }, uZeit: { value: 0 } },
  vertexShader: `varying vec2 vUv; varying vec3 vN, vZu; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = vec3(normal.x, 0.0, normal.z); vZu = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform vec3 uFarbe; uniform float uStaerke, uZeit; varying vec2 vUv; varying vec3 vN, vZu;
    void main(){
      float weit = length(vZu.xz), mitte = clamp(dot(normalize(vN.xz), vZu.xz / max(weit, 0.01)), 0.0, 1.0);
      float kern = pow(mitte, 5.0) * 0.6 + pow(mitte, 2.0) * 0.4;
      float hoch = (1.0 - vUv.y) * (1.0 - vUv.y), y = vUv.y * 160.0;
      float dunst = 0.82 + 0.18 * sin(y * 0.42 - uZeit * 1.1 + sin(y * 0.13 + uZeit * 0.4) * 2.0);
      float nah = mix(0.35, 1.0, smoothstep(6.0, 45.0, weit));
      gl_FragColor = vec4(uFarbe * kern * hoch * dunst * nah * uStaerke, 1.0);
    }`,
});

const farbe = new THREE.Color();
/** Dunst je Meter: tags staubig, abends am dichtesten (warme Tiefe in den Straßen), nachts wie bisher. In 40 m bleibt immer über 90 % eines
 *  Gegners stehen (exp(−(Dichte · Weg)²)) */
export const nebelDichte = (d: number, glut: number) => THREE.MathUtils.lerp(0.0038, 0.0049, d) + 0.0018 * glut * (1 - d);
export class Rundebild {
  readonly runde: Ablauf;
  readonly gruppe = new THREE.Group();
  /** sicherer Kreis jetzt und der angekündigte nächste */
  kreis: Kreis = { x: 0, y: 500, r: 1500 };
  ziel: Kreis = { x: 0, y: 500, r: 1500 };
  private ausgangNr = -1;
  inDerLuft = false;
  private wand: THREE.Mesh;
  private saeule: { m: THREE.Mesh; mat: THREE.ShaderMaterial; ring: THREE.Mesh };
  private koffer = { x: 0, y: 0, traeger: -1, da: false };
  private kofferSaeule: THREE.Mesh;
  private offen = false;
  private sterne: THREE.Points;
  private lampe: THREE.SpotLight;
  get lampeOhneKarte() { return this.lampe.castShadow && !this.lampe.shadow.map; }
  /** im Auto (12.12.): die Taschenlampe wird zum Scheinwerfer des eigenen Wagens (Lage der Wagenmitte, Kurs) */
  scheinwerfer: { x: number; y: number; z: number; kurs: number } | null = null;
  /** 23.12.: Karte (groß/mini) in karte.ts */
  readonly karte: Karte;
  private el = (id: string) => document.getElementById(id)!;
  private bannerZeit = 0;
  /** zusätzliche Häuschen auf der Karte (Verstecke) */
  marken: { x: number; y: number; farbe: string; text: string }[] = [];
  /** 20.12.: Zombie-Ecken der Warte-Lobby (rote Kreise) */
  zonen: { x: number; y: number }[] = [];
  /** fahrbare Autos für die Karte (haupt.ts setzt sie je Stand) */
  autos: { x: number; y: number; kurs: number; besetzt: boolean }[] = [];

  constructor(readonly info: RundeInfo, private licht: Licht, wege: Wegenetz, private hoehe: (x: number, y: number) => number, private handy: boolean) {
    this.runde = new Ablauf(info.tempo);
    this.wand = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), nebelMat);
    this.wand.renderOrder = 5; this.wand.frustumCulled = false; this.gruppe.add(this.wand);
    // Lichtsäule am Ausgang (erscheint, sobald er bekannt ist)
    const saeule = new THREE.CylinderGeometry(2.2, 3.2, 160, 16, 1, true).translate(0, 80, 0);
    const mat = saeulenMat(0x50ff90), ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x60ff90, transparent: true, opacity: 0.8 }));
    this.saeule = { m: new THREE.Mesh(saeule, mat), mat, ring };
    this.saeule.m.visible = ring.visible = false;
    this.gruppe.add(this.saeule.m, ring);
    this.kofferSaeule = new THREE.Mesh(saeule, saeulenMat(0xffd040));
    this.kofferSaeule.visible = false;
    this.gruppe.add(this.kofferSaeule);
    // Sterne für die Nacht
    const sp: number[] = [];
    for (let i = 0; i < 2200; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95);
      sp.push(Math.sin(ph) * Math.cos(th) * 3000, Math.cos(ph) * 3000, Math.sin(ph) * Math.sin(th) * 3000);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.sterne = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.sterne.renderOrder = -6; this.gruppe.add(this.sterne); // vor den Wolken (wolken.ts), damit die sie verdecken
    licht.szene.background = new THREE.Color(0x070a12);
    // Taschenlampe
    this.lampe = new THREE.SpotLight(0xfff2dd, 0, 38, 0.42, 0.45, 1.4);
    this.lampe.castShadow = !handy;
    this.lampe.shadow.mapSize.set(512, 512);
    this.gruppe.add(this.lampe, this.lampe.target);
    // Karte (23.12.): eigene Datei karte.ts – Zoom, Verschieben, Namen, Pings
    this.karte = new Karte(this.el('karte') as HTMLCanvasElement, this.el('legende'), () => document.body.classList.contains('touch'));
    this.karte.wege(wege);
    this.el('uhr').style.display = 'block';
    (this.el('karte') as HTMLCanvasElement).style.display = 'block';
  }

  stand(r: (number | string)[]) {
    this.runde.zeit = r[0] as number;
    const [jetzt, ziel] = (r[1] as string).split(';').map((q) => { const [x, y, rad] = q.split(',').map(Number); return { x, y, r: rad }; });
    this.kreis = jetzt; this.ziel = ziel;
    const vorher = this.koffer.traeger, traeger = r[4] as number;
    this.koffer = { x: r[2] as number, y: r[3] as number, traeger, da: r[6] === 1 };
    if (this.kofferKlang && traeger !== vorher && this.kofferStand) this.kofferKlang(traeger === this.ichId ? 'meins' : traeger >= 0 ? 'fremd' : 'faellt');
    this.kofferStand = true;
    this.offen = r[8] === 1;
    if (r[5] !== this.ausgangNr) {
      this.ausgangNr = r[5] as number;
      const a = this.ausgang, S = this.saeule; S.m.visible = S.ring.visible = !!a;
      if (a) { const z = this.hoehe(a.x, a.y); S.m.position.set(a.x, z, -a.y); S.ring.position.set(a.x, z + 0.08, -a.y); S.ring.scale.setScalar(a.r); }
    }
  }

  get ausgang() { return this.info.ausgaenge[this.ausgangNr]; }

  /** Ereignisse der Runde; gibt Text für die Meldung zurück */
  ereignis(e: (string | number)[], ichId: number, namen: (id: number) => string): string | null {
    switch (e[0]) {
      case 'phase': {
        const p = PHASEN[e[1] as number];
        const zusatz = [this.info.lage.text, 'Die Zone steht: Verschanzt euch. Der nächste Kreis ist auf der Karte.', 'Raus aus der Base! Die Zone zieht in den weißen Kreis.',
          'Letzte Nacht. Der Ausgang ist auf der Karte markiert.', `Los zum Ausgang! Er öffnet in ${Math.round(AUSGANG_AUF * this.info.tempo)} Sekunden.`][e[1] as number];
        if (e[1] === 0) { this.banner(this.info.lage.name, zusatz); return null; }
        this.banner(p.name, zusatz);
        return null;
      }
      case 'faehrte': {
        this.faehrte = String(e[2]).split(';').filter(Boolean).map((p) => { const [x, y] = p.split(',').map(Number); return { x, y }; });
        this.faehrteZeit = 12;
        return e[1] === this.meinTeam ? 'Ihr führt – alle sehen euch kurz auf der Karte!' : `Fährte: das führende Team (${e[3]} Punkte) ist auf der Karte`;
      }
      case 'abwurf': this.banner('Versorgungsabwurf', 'Eine Truhe schwebt herab – auf der Karte markiert. Die Landung lockt Zombies an.'); return null;
      case 'koffer': this.kofferKlang?.('da'); this.banner('Impfstoff-Koffer', 'Irgendwo nahe der Mitte. Wer ihn trägt, ist für alle sichtbar.'); return null;
      case 'raus': return e[1] === ichId ? null : `${namen(e[1] as number)} ist raus (${e[2]} Punkte)`;
      case 'ende': this.ende(JSON.parse(e[1] as string)); return null;
    }
    return null;
  }

  private banner(titel: string, text: string) {
    const b = this.el('banner'), html = `<b>${titel}</b><span>${text}</span>`;
    if (handy.tafeln) { handy.tafeln.melden(b, `${titel} ${text}`, RANG.runde, 3.5, () => { b.innerHTML = html; }); return; } // Handy: eine Tafel nach der anderen
    b.innerHTML = html;
    b.style.opacity = '1';
    this.bannerZeit = 3.5; // vorher 5 s mitten im Bild, stand im Kampf über den Zombies (Kampfschau 11.12.)
  }

  private ende(w: { team: number; punkte: number; gerettet: number; namen: string[]; kills: number[] }[]) {
    // 21.12.: Wertung neu im Stil der Menüs. Vorher eine lange Tabelle – im Solo (24 Teams) lief sie über den Schirm,
    // Überschrift, eigene Zeile und Knopf waren weg (runde29/ende_countdown.jpg). Jetzt: eigener Platz groß, Liste scrollt, Fuß bleibt stehen.
    const m = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const meinIdx = w.findIndex((t) => t.team === this.meinTeam || t.namen.some((n) => n.replace(/ †$/, '') === this.meinName));
    const ich = w[meinIdx];
    // gleiche Punkte und gleich viele gerettet = gleicher Platz (vorher stand man bei allen 0 Punkten zufällig auf Platz 24)
    const platz: number[] = [];
    w.forEach((t, i) => { platz[i] = i > 0 && t.punkte === w[i - 1].punkte && t.gerettet === w[i - 1].gerettet ? platz[i - 1] : i + 1; });
    const gerettet = ich ? ich.gerettet > 0 : false;
    const name = (n: string, k: number) => `<span class="${n.endsWith(' †') ? 'weg' : 'raus'}">${m(n.replace(/ †$/, ''))}${k ? ` (${k})` : ''}</span>`, summe = (t: { kills: number[] }) => t.kills.reduce((a, b) => a + b, 0);
    const zeile = (t: (typeof w)[number], i: number) => `<div class="ew-zeile${i === meinIdx ? ' ich' : ''}${platz[i] <= 3 && t.punkte > 0 ? ` p${platz[i]}` : ''}">
      <b class="platz">${t.punkte > 0 || t.gerettet ? platz[i] : '–'}</b><span class="namen">${t.namen.map((n, k) => name(n, t.kills[k])).join(', ')}</span><span class="kills-n">${summe(t) ? `${summe(t)} ${summe(t) === 1 ? 'Kill' : 'Kills'}` : ''}</span><span class="raus-n">${t.gerettet ? `${t.gerettet} raus` : ''}</span><b class="pkt">${t.punkte}</b></div>`;
    // 21.12. (Robin hing am „Runde vorbei“-Bildschirm): Maus frei geben – vorher blieb sie gefangen, Knopf und Liste waren nicht zu bedienen
    document.body.classList.add('runde-vorbei');
    if (document.pointerLockElement) document.exitPointerLock();
    const e = this.el('ende');
    e.innerHTML = `<div class="ew-tafel">
      <div class="ew-kopf"><h1>RUNDE <span>VORBEI</span></h1><small>Gezählt wird nur, was lebend rausgebracht wurde.</small></div>
      ${ich ? `<div class="ew-ich ${gerettet ? 'gut' : 'schlecht'}">${/* ohne Punkte kein Platz: „Platz 1 von 24“ stand auch da, wenn niemand rauskam */ ich.punkte > 0 || gerettet ? `<div class="gross">Platz ${platz[meinIdx]}<small>von ${w.length}</small></div>` : '<div class="gross">Ohne Platz</div>'}
        <div><b>${gerettet ? 'Rausgekommen' : 'Nicht rausgekommen'}</b><span>${ich.punkte} Punkte gerettet · ${ich.kills[Math.max(0, ich.namen.findIndex((n) => n.replace(/ †$/, '') === this.meinName))] ?? 0} Kills${ich.namen.length > 1 ? ` · Team ${summe(ich)}` : ''}</span></div></div>` : ''}
      <div class="ew-liste">${w.map(zeile).join('')}</div>
      <div class="ew-fuss">${this.online
        // 21.12.: online startet der Server die nächste Runde nach 25 s selbst (raid.ts) – Countdown statt Knopf, der nur in die alte Runde zurückführte
        ? '<div id="ende-zeit">Nächste Runde in <b>25</b> s · gleiches Team, gleiche Größe</div><button id="ende-raus">Zur Lobby</button>'
        : '<button id="nochmal">Neue Runde</button>'}</div></div>`;
    e.style.display = 'flex';
    e.querySelector('.ew-zeile.ich')?.scrollIntoView({ block: 'center' });
    if (!this.online) { this.el('nochmal').onclick = () => this.neuLaden(); return; }
    this.el('ende-raus').onclick = () => this.verlassen(); // 21.12.: vorher gab es online keinen Ausgang aus diesem Bild
    const bis = performance.now() + 25_000;
    const zaehlen = () => {
      const b = document.querySelector('#ende-zeit b'); if (!b) return;
      const rest = Math.ceil((bis - performance.now()) / 1000);
      b.textContent = String(Math.max(0, rest));
      if (rest <= 0) { (b.parentElement as HTMLElement).innerHTML = 'Nächste Runde startet gleich …'; setTimeout(() => this.neuLaden(), 6000); return; } // Meldung des Servers verpasst → selbst neu laden
      setTimeout(zaehlen, 250);
    };
    zaehlen();
  }
  /** 21.12.: online? (Countdown statt Knopf) und wie neu geladen wird (mit Ansage, haupt.ts) */
  online = false;
  neuLaden: () => void = () => location.reload();
  verlassen: () => void = () => location.reload();
  meinName = '';
  meinTeam = -1;
  ichId = -1;
  kofferKlang: ((art: 'da' | 'meins' | 'fremd' | 'faellt') => void) | null = null;
  private kofferStand = false; // erster Stand nach dem Beitreten löst keinen Klang aus
  private faehrte: { x: number; y: number }[] = [];
  private faehrteZeit = 0;

  /** Licht nach Tageszeit; jeden Frame */
  zeichnen(dt: number, ix: number, iy: number, iz: number, gier: number, neig: number, meinTeam: { x: number; y: number; unten?: boolean }[], drinnen: boolean) {
    const r = this.runde, L = this.licht;
    nebelMat.uniforms.uZeit.value += dt;
    if (this.faehrteZeit > 0) this.faehrteZeit -= dt;
    const d = r.dunkel;
    nebelMat.uniforms.uNacht.value = d;
    L.nacht.value = d;
    // Sonne läuft mit der Uhr, nachts Mond
    const u = r.uhr;
    const tag = u > 6 && u < 20;
    // 22.12.: steigt morgens schneller und mittags bis 58° (vorher reiner Sinus bis 52°, um 8 Uhr nur 23°): seit die Hauswände wieder
    // Schatten werfen (grafik/schatten.ts), lagen sonst vormittags ganze Straßen im Dunkeln; Abendlicht bleibt flach
    const sinus = Math.sin(((u - 6) / 14) * Math.PI), hoch = sinus > 0 ? 58 * sinus ** 0.55 : 52 * sinus;
    const hoeheGrad = tag ? Math.max(15, hoch) : 38;
    // three: Winkel um y ab +z (= Süden in Datenkoordinaten) Richtung +x (Osten): 6 Uhr Osten (90), mittags Süden (0), 20 Uhr Westen (-90)
    const richtung = tag ? 90 - ((u - 6) / 14) * 180 : 200;
    L.sonneRichtung.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - hoeheGrad), THREE.MathUtils.degToRad(richtung));
    // Himmel: echte Sonnenhöhe (nachts unter dem Horizont), das Licht kommt dann vom Mond
    // 23.12.: ab 20 Uhr weiter sinken statt 14 Grad auf einmal (der Himmel wurde schlagartig schwarz)
    const sonnenGrad = tag ? hoch : -2.2 * THREE.MathUtils.smoothstep(d, 0.5, 0.85);
    L.himmel.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(-12, sonnenGrad)), THREE.MathUtils.degToRad(tag ? richtung : u > 12 ? 270 : 90));
    // 23.12.: warme Dämmerung (vorher wurde es abends nur grau und der Himmel dunkelblau): 0 mittags, 1 kurz nach Sonnenuntergang, 0 in der Nacht
    const glut = u > 12 ? THREE.MathUtils.smoothstep(u, 17, 19) * (1 - THREE.MathUtils.smoothstep(u, 20.2, 21.6)) : THREE.MathUtils.smoothstep(u, 5, 5.8) * (1 - THREE.MathUtils.smoothstep(u, 7, 9));
    L.szene.environmentIntensity = THREE.MathUtils.lerp(0.06, 0.015, d);
    L.himmelMesh.visible = d < 0.88;
    (this.sterne.material as THREE.PointsMaterial).opacity = Math.max(0, (d - 0.5) * 2);
    this.sterne.position.set(ix, 0, -iy);
    // Sonne und Mond stehen woanders: vor dem Wechsel (d = 0,5) ist das Licht der Sonne aus, danach kommt der Mond
    L.sonne.intensity = tag ? 4 * (1 + 0.35 * glut) * (1 - THREE.MathUtils.smoothstep(d, 0.05, 0.5)) : 0.45 * THREE.MathUtils.smoothstep(d, 0.5, 0.75);
    // 11.12.: Handy nachts – Mondschatten nur im Nahbereich (±45 statt ±90 m): der Schattenpass kostete nachts ~0,7 Mio. Dreiecke,
    // ferne Mondschatten sieht man nicht. Nur Kameragrenzen, kein castShadow-Wechsel (der würde alle Shader neu übersetzen)
    if (this.handy) {
      // 12.12. abends: tagsüber ±65 statt ±90 m (Schattenpass am Markt ~0,8 Mio. Dreiecke; 1024er Karte wird dabei schärfer, 13 statt 18 cm je Texel)
      const sc = L.sonne.shadow.camera, ziel = d > 0.75 ? 45 : 65;
      if (sc.right !== ziel) { sc.left = sc.bottom = -ziel; sc.right = sc.top = ziel; sc.updateProjectionMatrix(); }
    }
    L.sonne.color.setHex(0xffeccc).lerp(farbe.setHex(tag ? 0xff8a42 : 0x9fb4ff), tag ? glut * 0.85 : 1);
    // 25.12. (Endzeit): weniger Himmelslicht, damit Schatten Tiefe haben; abends übernimmt die tiefe Sonne statt grauem Licht von überall.
    // Nachts doppelt so viel kühles Himmels- und Mondlicht wie vorher: es ersetzt das Fensterlicht der jetzt dunklen Häuser, Gegner bleiben erkennbar
    L.hemi.intensity = THREE.MathUtils.lerp(1.2, 0.22, d) * (1 - 0.1 * glut);
    L.hemi.color.setHex(0xeee2cc).lerp(farbe.setHex(0xe3ab86), glut).lerp(farbe.setHex(0x9db0e0), d * (1 - glut));
    L.renderer.toneMappingExposure = THREE.MathUtils.lerp(BELICHTUNG_TAG, BELICHTUNG_NACHT, d);
    L.himmel.uGlut.value = glut;
    L.himmel.rayleigh.value = THREE.MathUtils.lerp(1.4, 0.15, d) + glut * 1.1;
    L.himmel.turbidity.value = THREE.MathUtils.lerp(6, 1, d) + glut * 4;
    // in der Seuche: grüner, dichter Dunst
    const inSeuche = !this.inDerLuft && (!imKreis(this.kreis, ix, iy) || ix < SPIELGEBIET[0] || iy < SPIELGEBIET[1] || ix > SPIELGEBIET[2] || iy > SPIELGEBIET[3]); // 21.12.: im Flieger/Fall kein grüner Schleier
    const ziel = new THREE.Color(inSeuche ? 0x6f8a46 : 0xc6bfae).lerp(farbe.setHex(0xd39a72), inSeuche ? 0 : glut * 0.9).lerp(new THREE.Color(0x0a0d14), d * (inSeuche ? 0.6 : 0.92));
    L.fog.color.lerp(ziel, Math.min(1, dt * 2));
    const dichte = inSeuche ? 0.012 : nebelDichte(d, glut);
    L.fog.density += (dichte - L.fog.density) * Math.min(1, dt * 2);
    this.el('seuche').style.opacity = inSeuche ? '1' : '0';
    // Taschenlampe nachts (und drinnen bei Dämmerung)
    const an = Math.max(d, drinnen ? d * 1.5 : 0);
    this.lampe.intensity = an > 0.2 ? 60 * Math.min(1, an) : 0;
    // 21.12.: aus = kein Schattenpass (lief tagsüber jedes Bild mit). Einmal muss die Karte entstehen: ohne sie bindet three 0.185 (Broweg)
    // eine unpassende Ersatztextur und zeichnet Boden und Häuser gar nicht (#992 war auf staging weiß)
    this.lampe.shadow.autoUpdate = this.lampe.intensity > 0 || this.lampeOhneKarte;
    const sw = this.scheinwerfer;
    if (sw && d > 0.2) {
      // Scheinwerfer: breiter, weiter, flach auf die Fahrbahn; Quelle an der Front (2 m vor der Mitte, 0,75 m hoch)
      const sx = Math.sin(sw.kurs), sy = Math.cos(sw.kurs);
      this.lampe.intensity = 140 * Math.min(1, d); this.lampe.distance = 60; this.lampe.angle = 0.62; this.lampe.penumbra = 0.55;
      this.lampe.position.set(sw.x + sx * 2, sw.z + 0.75, -(sw.y + sy * 2));
      this.lampe.target.position.set(sw.x + sx * 22, sw.z - 0.6, -(sw.y + sy * 22));
    } else if (this.lampe.intensity > 0) {
      this.lampe.distance = 38; this.lampe.angle = 0.42; this.lampe.penumbra = 0.45;
      const fx = Math.sin(gier) * Math.cos(neig), fy = Math.cos(gier) * Math.cos(neig), fz = -Math.sin(neig);
      this.lampe.position.set(ix + Math.cos(gier) * 0.3, iz + 1.35, -(iy - Math.sin(gier) * 0.3));
      this.lampe.target.position.set(ix + fx * 10, iz + 1.35 + fz * 10, -(iy + fy * 10));
    }
    // Seuchenwand
    const unten = this.hoehe(ix, iy) - 25;
    this.wand.position.set(this.kreis.x, unten, -this.kreis.y); this.wand.scale.set(this.kreis.r, 120, this.kreis.r);
    nebelMat.uniforms.uUnten.value = unten + 25;
    // Ausgang
    this.saeule.mat.uniforms.uFarbe.value.setHex(this.offen ? 0x50ff90 : 0xffc850);
    this.saeule.mat.uniforms.uStaerke.value = this.offen ? 1 : 0.5;
    (this.saeule.ring.material as THREE.MeshBasicMaterial).color.setHex(this.offen ? 0x60ff90 : 0xffc850);
    // Koffer: Leuchtfeuer, sobald er da ist
    this.kofferSaeule.visible = this.koffer.da && (this.koffer.x !== 0 || this.koffer.y !== 0);
    if (this.kofferSaeule.visible) this.kofferSaeule.position.set(this.koffer.x, this.hoehe(this.koffer.x, this.koffer.y), -this.koffer.y);
    const km = this.kofferSaeule.material as THREE.ShaderMaterial, dunkel = Math.min(1, d);
    km.uniforms.uStaerke.value = 1 - 0.45 * dunkel; this.saeule.mat.uniforms.uStaerke.value *= 1 - 0.3 * dunkel;
    km.uniforms.uZeit.value = this.saeule.mat.uniforms.uZeit.value = performance.now() / 1000;
    // Uhr
    const p = Math.min(r.phase, PHASEN.length - 1);
    const hh = Math.floor(u), mm = Math.floor((u - hh) * 60);
    const rest = Math.max(0, r.restPhase), rm = Math.floor(rest / 60), rs = Math.floor(rest % 60);
    const uhrText = `<b>${PHASEN[p].name}</b> · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} Uhr<span>${p === PHASEN.length - 1 ? 'Ende in' : 'noch'} ${rm}:${String(rs).padStart(2, '0')}</span>`;
    // Zone: wann sie zieht, wie weit es bis in den nächsten Kreis ist
    const w = this.info.wechsel.find(([, b]) => r.zeit < b), zd = Math.hypot(this.ziel.x - ix, this.ziel.y - iy) - this.ziel.r;
    const uhrwerk = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const zone = !w ? '' : handy.tafeln
      ? `Zone ${r.zeit < w[0] ? uhrwerk(w[0] - r.zeit) : `schließt ${uhrwerk(w[1] - r.zeit)}`} · ${zd > 0 ? `${Math.round(zd / 5) * 5} m` : 'im Kreis'}` // Handy: kurz und einzeilig (Zeit bis zum Wechsel, Weg in den nächsten Kreis)
      : (r.zeit < w[0] ? `Zone zieht in ${uhrwerk(w[0] - r.zeit)}` : `Zone schließt in ${uhrwerk(w[1] - r.zeit)}`) + (zd > 0 ? ` · ${Math.round(zd / 5) * 5} m bis in den Kreis` : ' · du bist im nächsten Kreis');
    if (zone !== this.zoneText) { this.zoneText = zone; const e = this.el('zone'); e.textContent = zone; e.className = zd > 0 && w ? (r.zeit > w[0] ? 'eilig' : 'weit') : ''; }
    if (uhrText !== this.uhrText) { this.uhrText = uhrText; this.el('uhr').innerHTML = uhrText; }
    if (this.bannerZeit > 0) { this.bannerZeit -= dt; if (this.bannerZeit <= 0) this.el('banner').style.opacity = '0'; }
    // Fortschritt im Ausgang
    const a = this.ausgang, imAusgang = this.offen && !!a && Math.hypot(a.x - ix, a.y - iy) < a.r;
    this.ausziehen = imAusgang ? this.ausziehen + dt : 0;
    const ab = this.el('ausziehen');
    if (imAusgang) {
      ab.style.display = 'block';
      ab.innerHTML = `${a.name} – stehen bleiben<div><i style="width:${Math.min(100, (this.ausziehen / AUSZIEHEN) * 100)}%"></i></div>`;
    } else ab.style.display = 'none';
    // 21.12.: Karte 12-mal je Sekunde statt jedes Bild (Leinwand, 40 Truhen, Autos …), im Flieger ebenso
    this.karteUhr -= dt;
    if (this.karteUhr <= 0 || this.karte.bitte) { this.karteUhr = 0.08; this.karteMalen(ix, iy, gier, meinTeam); }
  }
  private ausziehen = 0;

  /** 19.12. Abend: geschlossene bewachte Truhen (haupt setzt sie aus kisten.bewacht()) */
  bewacht: { x: number; y: number }[] = [];
  /** 19.12. Nacht: Versorgungsabwürfe – fallend (Fallschirm) oder gelandet und noch zu */
  abwuerfe: { x: number; y: number; faellt: boolean }[] = [];
  private karteUhr = 0;
  private uhrText = ''; private zoneText = '-';
  /** 21.12.: Fluglinie und Flieger (nur bis zum Ende des Überflugs, auch schon in der Lobby zum Planen) */
  flug: { von: { x: number; y: number }; bis: { x: number; y: number }; jetzt: { x: number; y: number; gier: number } | null } | null = null;
  /** 19.12. Abend: false, sobald der Riese gefallen ist (haupt: Ereignis riesefaellt) */
  rieseLebt = true;
  /** Kartenlage für karte.ts (der Name bleibt für die Zeitmessung der Proben) */
  karteMalen(ix: number, iy: number, gier: number, team: { x: number; y: number; unten?: boolean; farbe?: string }[]) {
    const a = this.ausgang;
    this.karte.malen({
      ix, iy, gier, team, kreis: this.kreis, ziel: this.ziel, ausgang: a ? { x: a.x, y: a.y, name: a.name, kurz: a.kurz } : undefined, offen: this.offen,
      zonen: this.zonen, marken: this.marken, autos: this.autos, bewacht: this.bewacht, abwuerfe: this.abwuerfe, flug: this.flug,
      riese: this.info.riese && this.rieseLebt ? this.info.riese : null, koffer: this.koffer.da ? { x: this.koffer.x, y: this.koffer.y } : null,
      faehrte: this.faehrte, faehrteZeit: this.faehrteZeit,
    });
  }
}

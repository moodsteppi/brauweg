// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rundebild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Runde im Bild: Uhr und Phase, Tag/Nacht-Licht, Seuchenwand um den sicheren Kreis, Lichtsäule am Ausgang,
// Koffer-Leuchtfeuer, Karte (M = groß), Taschenlampe nachts, Wertung am Ende.
import * as THREE from 'three';
import { Ablauf, AUSGANG_AUF, AUSZIEHEN, PHASEN, imKreis, type Kreis } from '../../../raid-kern/src/runde.ts';
import type { RundeInfo } from '../../../raid-kern/src/protokoll.ts';
import type { Wegenetz } from '../../../raid-kern/src/wegnetz.ts';
import { SPIELGEBIET } from '../../../raid-kern/src/welt.ts';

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
const saeulenMat = (farbe: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uFarbe: { value: new THREE.Color(farbe) }, uStaerke: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uFarbe; uniform float uStaerke; varying vec2 vUv;
    void main(){ float rand = max(0.0, 1.0 - abs(vUv.x - 0.5) * 2.0); /* an der Kante sonst knapp negativ: pow = NaN = schwarze Striche am Himmel */ gl_FragColor = vec4(uFarbe * pow(rand, 1.5) * (1.0 - vUv.y) * uStaerke, 1.0); }`,
});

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
  private karte: HTMLCanvasElement; private kc: CanvasRenderingContext2D;
  private strassen: HTMLCanvasElement;
  private gross = false;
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
    // Karte: Straßen einmal vorzeichnen
    this.karte = this.el('karte') as HTMLCanvasElement;
    this.kc = this.karte.getContext('2d')!;
    this.strassen = document.createElement('canvas');
    this.strassen.width = this.strassen.height = 600;
    const s = this.strassen.getContext('2d')!;
    s.fillStyle = '#1c2024'; s.fillRect(0, 0, 600, 600);
    s.strokeStyle = '#6b7178'; s.lineWidth = 1.2; s.beginPath();
    const k = 600 / (SPIELGEBIET[2] - SPIELGEBIET[0]);
    for (let a = 0; a < wege.anzahl; a++) for (const b of wege.nachbarn[a]) {
      if (b < a) continue;
      s.moveTo((wege.x[a] - SPIELGEBIET[0]) * k, (SPIELGEBIET[3] - wege.y[a]) * k);
      s.lineTo((wege.x[b] - SPIELGEBIET[0]) * k, (SPIELGEBIET[3] - wege.y[b]) * k);
    }
    s.stroke();
    const um = () => { this.gross = !this.gross; this.karte.classList.toggle('gross', this.gross); this.el('legende').classList.toggle('an', this.gross); this.karteUhr = 0; };
    addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) um(); });
    this.karte.addEventListener('click', um);
    this.el('uhr').style.display = 'block';
    this.karte.style.display = 'block';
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
    const b = this.el('banner');
    b.innerHTML = `<b>${titel}</b><span>${text}</span>`;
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
    const hoeheGrad = tag ? Math.max(4, hoch) : 38;
    // three: Winkel um y ab +z (= Süden in Datenkoordinaten) Richtung +x (Osten): 6 Uhr Osten (90), mittags Süden (0), 20 Uhr Westen (-90)
    const richtung = tag ? 90 - ((u - 6) / 14) * 180 : 200;
    L.sonneRichtung.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - hoeheGrad), THREE.MathUtils.degToRad(richtung));
    // Himmel: echte Sonnenhöhe (nachts unter dem Horizont), das Licht kommt dann vom Mond
    const sonnenGrad = hoch - (tag ? 0 : 14);
    L.himmel.sunPosition.value.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - Math.max(-12, sonnenGrad)), THREE.MathUtils.degToRad(tag ? richtung : 270));
    L.szene.environmentIntensity = THREE.MathUtils.lerp(0.06, 0.015, d);
    L.himmelMesh.visible = d < 0.8;
    (this.sterne.material as THREE.PointsMaterial).opacity = Math.max(0, (d - 0.5) * 2);
    this.sterne.position.set(ix, 0, -iy);
    L.sonne.intensity = THREE.MathUtils.lerp(4.0, 0.22, d);
    // 11.12.: Handy nachts – Mondschatten nur im Nahbereich (±45 statt ±90 m): der Schattenpass kostete nachts ~0,7 Mio. Dreiecke,
    // ferne Mondschatten sieht man nicht. Nur Kameragrenzen, kein castShadow-Wechsel (der würde alle Shader neu übersetzen)
    if (this.handy) {
      // 12.12. abends: tagsüber ±65 statt ±90 m (Schattenpass am Markt ~0,8 Mio. Dreiecke; 1024er Karte wird dabei schärfer, 13 statt 18 cm je Texel)
      const sc = L.sonne.shadow.camera, ziel = d > 0.75 ? 45 : 65;
      if (sc.right !== ziel) { sc.left = sc.bottom = -ziel; sc.right = sc.top = ziel; sc.updateProjectionMatrix(); }
    }
    L.sonne.color.setHex(d > 0.5 ? 0x9fb4ff : 0xffeccc).lerp(new THREE.Color(0xff9a5a), Math.max(0, 1 - Math.abs(d - 0.45) * 3) * 0.6);
    L.hemi.intensity = THREE.MathUtils.lerp(1.5, 0.08, d);
    L.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.56, 0.62, d);
    L.himmel.rayleigh.value = THREE.MathUtils.lerp(1.4, 0.15, d);
    L.himmel.turbidity.value = THREE.MathUtils.lerp(6, 1, d);
    // in der Seuche: grüner, dichter Dunst
    const inSeuche = !this.inDerLuft && (!imKreis(this.kreis, ix, iy) || ix < SPIELGEBIET[0] || iy < SPIELGEBIET[1] || ix > SPIELGEBIET[2] || iy > SPIELGEBIET[3]); // 21.12.: im Flieger/Fall kein grüner Schleier
    const ziel = new THREE.Color(inSeuche ? 0x6f8a46 : 0xcdd6de).lerp(new THREE.Color(0x0a0d14), d * (inSeuche ? 0.6 : 0.92));
    L.fog.color.lerp(ziel, Math.min(1, dt * 2));
    const dichte = (inSeuche ? 0.012 : 0.0009 + d * 0.004);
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
    // Uhr
    const p = Math.min(r.phase, PHASEN.length - 1);
    const hh = Math.floor(u), mm = Math.floor((u - hh) * 60);
    const rest = Math.max(0, r.restPhase), rm = Math.floor(rest / 60), rs = Math.floor(rest % 60);
    const uhrText = `<b>${PHASEN[p].name}</b> · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} Uhr<span>${p === PHASEN.length - 1 ? 'Ende in' : 'noch'} ${rm}:${String(rs).padStart(2, '0')}</span>`;
    // Zone: wann sie zieht, wie weit es bis in den nächsten Kreis ist
    const w = this.info.wechsel.find(([, b]) => r.zeit < b), zd = Math.hypot(this.ziel.x - ix, this.ziel.y - iy) - this.ziel.r;
    const uhrwerk = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const zone = !w ? '' : (r.zeit < w[0] ? `Zone zieht in ${uhrwerk(w[0] - r.zeit)}` : `Zone schließt in ${uhrwerk(w[1] - r.zeit)}`) + (zd > 0 ? ` · ${Math.round(zd / 5) * 5} m bis in den Kreis` : ' · du bist im nächsten Kreis');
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
    if (this.karteUhr <= 0) { this.karteUhr = 0.08; this.karteMalen(ix, iy, gier, meinTeam); if (this.gross) this.legendeZeigen(meinTeam); }
  }
  private ausziehen = 0;

  /** 19.12. Abend: geschlossene bewachte Truhen (haupt setzt sie aus kisten.bewacht()) */
  bewacht: { x: number; y: number }[] = [];
  /** 19.12. Nacht: Versorgungsabwürfe – fallend (Fallschirm) oder gelandet und noch zu */
  abwuerfe: { x: number; y: number; faellt: boolean }[] = [];
  private karteUhr = 0;
  private uhrText = ''; private zoneText = '-';
  private abwurfPuls = 0;
  /** 21.12.: Fluglinie und Flieger (nur bis zum Ende des Überflugs, auch schon in der Lobby zum Planen) */
  flug: { von: { x: number; y: number }; bis: { x: number; y: number }; jetzt: { x: number; y: number; gier: number } | null } | null = null;
  /** 19.12. Abend: false, sobald der Riese gefallen ist (haupt: Ereignis riesefaellt) */
  rieseLebt = true;
  private legendeText = '';
  /** 22.12. (Robin): Legende neben der großen Karte – dieselben Zeichen und Farben wie in karteMalen, nur was gerade auf der Karte liegt */
  private legendeZeigen(team: { unten?: boolean }[]) {
    const kreis = (f: string, r = 5, rand = '#000') => `<circle cx="10" cy="10" r="${r}" fill="${f}" stroke="${rand}"/>`, ring = (f: string) => `<circle cx="10" cy="10" r="7.500" fill="none" stroke="${f}" stroke-width="2"/>`;
    const haus = (f: string) => `<path d="M10 3l7 6v8H3V9z" fill="${f}" stroke="#000"/>`, eigen = this.marken.filter((m) => m.text), fremd = this.marken.find((m) => !m.text);
    const z: [boolean, string, string][] = [
      [true, '<path d="M10 2l6 15-6-4-6 4z" fill="#fff" stroke="#000"/>', 'Du'],
      [team.some((t) => !t.unten), kreis('#6cb8ff', 4, 'none'), 'Dein Team'],
      [team.some((t) => t.unten), kreis('#ff5040', 5, 'none'), 'Kollege am Boden'],
      [true, '<rect width="20" height="20" fill="#4f7a2c"/>', 'Seuche, kostet Leben'],
      [true, ring('#a6e04a'), 'Sichere Zone jetzt'],
      [Math.abs(this.ziel.r - this.kreis.r) > 1, ring('#fff'), 'Nächste Zone'],
      [!!this.ausgang, kreis(this.offen ? '#50ff90' : '#ffc850'), this.offen ? 'Ausgang, offen' : 'Ausgang, noch zu'],
      [!!this.flug, '<path d="M1 10h18" stroke="#fff" stroke-width="2" stroke-dasharray="5 3"/>', 'Flugroute'],
      ...eigen.map((m): [boolean, string, string] => [true, haus(m.farbe), 'Euer Versteck']),
      [!!fremd, haus(fremd?.farbe ?? ''), 'Fremdes Versteck'],
      [this.bewacht.length > 0, '<path d="M3 16V9q7-7 14 0v7z" fill="#ffcf3a" stroke="#2a1a00"/><path d="M3 10h14" stroke="#2a1a00"/><rect x="8.500" y="9" width="3" height="4" fill="#2a1a00"/>', 'Bewachte Truhe'],
      [this.abwuerfe.length > 0, `${ring('#ff4632')}<rect x="5" y="7" width="10" height="6" fill="#ff4a32" stroke="#000"/><path d="M10 7v6" stroke="#fff" stroke-width="2"/>`, 'Versorgungsabwurf'],
      [this.koffer.da, '<rect x="5" y="5" width="10" height="10" fill="#ffd040"/>', 'Koffer'],
      [this.zonen.length > 0, kreis('#ff3a2459', 7, '#ff3a24'), 'Viele Zombies'],
      [!!this.info.riese && this.rieseLebt, '<circle cx="10" cy="8" r="6" fill="#ff3a2a" stroke="#000"/><rect x="6" y="12" width="8" height="5" fill="#ff3a2a" stroke="#000"/><circle cx="7.600" cy="8" r="1.700"/><circle cx="12.400" cy="8" r="1.700"/>', 'Bahnhofsriese'],
      [this.autos.length > 0, '<rect x="6.500" y="3" width="7" height="14" fill="#ff4a3a" stroke="#000"/>', 'Auto in der Nähe'],
      [this.faehrteZeit > 0, `${ring('#ff463c')}${kreis('#ff463c', 3, 'none')}`, 'Spieler, per Funk geortet'],
    ];
    const neu = z.filter((q) => q[0]).map((q) => `<div><svg viewBox="0 0 20 20">${q[1]}</svg>${q[2]}</div>`).join('');
    if (neu !== this.legendeText) { this.legendeText = neu; this.el('legende').innerHTML = neu; }
  }
  private karteMalen(ix: number, iy: number, gier: number, team: { x: number; y: number; unten?: boolean }[]) {
    const g = this.gross ? 600 : 200;
    if (this.karte.width !== g) { this.karte.width = g; this.karte.height = g; }
    const c = this.kc, k = g / (SPIELGEBIET[2] - SPIELGEBIET[0]);
    const X = (x: number) => (x - SPIELGEBIET[0]) * k, Y = (y: number) => (SPIELGEBIET[3] - y) * k;
    c.drawImage(this.strassen, 0, 0, g, g);
    // Seuche außerhalb des Kreises grün, nächster Kreis weiß, vom Spieler eine gestrichelte Linie dorthin, solange er draußen steht
    const zk = this.ziel, q = this.kreis;
    c.fillStyle = 'rgba(110,190,50,0.42)'; c.beginPath(); c.rect(0, 0, g, g); c.arc(X(q.x), Y(q.y), q.r * k, 0, Math.PI * 2, true); c.fill();
    c.strokeStyle = '#a6e04a'; c.lineWidth = this.gross ? 3 : 2; c.beginPath(); c.arc(X(q.x), Y(q.y), q.r * k, 0, 7); c.stroke();
    if (Math.abs(zk.r - q.r) > 1) {
      c.strokeStyle = '#fff'; c.lineWidth = this.gross ? 2.5 : 1.6; c.beginPath(); c.arc(X(zk.x), Y(zk.y), zk.r * k, 0, 7); c.stroke();
      if (!imKreis(zk, ix, iy)) { const d = Math.hypot(zk.x - ix, zk.y - iy), f = (d - zk.r) / d; c.save(); c.setLineDash([5, 4]); c.beginPath(); c.moveTo(X(ix), Y(iy)); c.lineTo(X(ix + (zk.x - ix) * f), Y(iy + (zk.y - iy) * f)); c.stroke(); c.restore(); }
    }
    c.font = `${this.gross ? 13 : 10}px system-ui`; c.textAlign = 'center';
    const a = this.ausgang;
    if (a) {
      c.fillStyle = this.offen ? '#50ff90' : '#ffc850'; c.strokeStyle = '#000'; c.lineWidth = 1;
      c.beginPath(); c.arc(X(a.x), Y(a.y), this.gross ? 7 : 4, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.fillText(a.kurz, X(a.x), Y(a.y) - (this.gross ? 10 : 6));
    }
    for (const [i, z] of this.zonen.entries()) {
      c.fillStyle = 'rgba(255,58,36,0.35)'; c.strokeStyle = '#ff3a24'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(X(z.x), Y(z.y), this.gross ? 9 : 5.5, 0, 7); c.fill(); c.stroke();
      if (this.gross) { c.fillStyle = '#ff8a70'; c.fillText('Zombies', X(z.x), Y(z.y) + (i % 2 ? 22 : -12)); } // zweite Beschriftung unten – liegen auf der großen Karte dicht
    }
    for (const m of this.marken) {
      const s = this.gross ? 7 : 4.5;
      c.fillStyle = m.farbe; c.strokeStyle = '#000'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(X(m.x), Y(m.y) - s * 1.3); c.lineTo(X(m.x) + s, Y(m.y) - s * 0.3); c.lineTo(X(m.x) + s, Y(m.y) + s); c.lineTo(X(m.x) - s, Y(m.y) + s); c.lineTo(X(m.x) - s, Y(m.y) - s * 0.3); c.closePath(); c.fill(); c.stroke();
      if (this.gross && m.text) { c.fillStyle = '#fff'; c.fillText(m.text, X(m.x), Y(m.y) - s * 1.6); }
    }
    if (this.faehrteZeit > 0) {
      const puls = 0.5 + 0.5 * Math.sin(this.faehrteZeit * 8);
      c.strokeStyle = `rgba(255,70,60,${0.5 + 0.5 * puls})`; c.fillStyle = 'rgba(255,70,60,0.85)'; c.lineWidth = 2;
      for (const p of this.faehrte) {
        c.beginPath(); c.arc(X(p.x), Y(p.y), 3.5, 0, 7); c.fill();
        c.beginPath(); c.arc(X(p.x), Y(p.y), 6 + puls * (this.gross ? 10 : 5), 0, 7); c.stroke();
      }
    }
    // fahrbare Autos (12.12.): rote Kästchen in Fahrtrichtung, besetzte dunkler
    // 19.12. Nacht: nur Autos im Umkreis von 220 m (vorher ~40 rote Kästchen über die ganze Karte, Truhen gingen darin unter), besetzte immer
    for (const a of this.autos) {
      if (!a.besetzt && Math.hypot(a.x - ix, a.y - iy) > 220) continue;
      const s = this.gross ? 1.3 : 0.85;
      c.save(); c.translate(X(a.x), Y(a.y)); c.rotate(a.kurs);
      c.fillStyle = a.besetzt ? '#7a2420' : '#ff4a3a'; c.strokeStyle = '#000'; c.lineWidth = 1;
      c.fillRect(-2.5 * s, -4 * s, 5 * s, 8 * s); c.strokeRect(-2.5 * s, -4 * s, 5 * s, 8 * s);
      c.restore();
    }
    // 19.12. Abend: bewachte Truhen (Koloss davor) – goldene Truhe mit rotem Rand, damit man weiß, wo sich der Kampf lohnt
    // 19.12. Nacht: als Truhe mit gewölbtem Deckel und Schloss (das Rechteck sah aus wie ein Auto), Minikarte nur bis 400 m
    for (const w of this.bewacht) {
      if (!this.gross && Math.hypot(w.x - ix, w.y - iy) > 400) continue;
      const s = this.gross ? 1.4 : 1, x = X(w.x), y = Y(w.y);
      c.fillStyle = 'rgba(255,200,60,0.22)'; c.beginPath(); c.arc(x, y, 8 * s, 0, 7); c.fill();
      c.fillStyle = '#ffcf3a'; c.strokeStyle = '#2a1a00'; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(x - 4.5 * s, y + 3 * s); c.lineTo(x - 4.5 * s, y - 1 * s);
      c.quadraticCurveTo(x, y - 5.5 * s, x + 4.5 * s, y - 1 * s); c.lineTo(x + 4.5 * s, y + 3 * s); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(x - 4.5 * s, y - 0.6 * s); c.lineTo(x + 4.5 * s, y - 0.6 * s); c.stroke();
      c.fillStyle = '#2a1a00'; c.fillRect(x - 0.9 * s, y - 1.2 * s, 1.8 * s, 2.2 * s);
    }
    // 19.12. Nacht: Versorgungsabwurf – roter Ring pulst, darin Fallschirm (fallend) bzw. Truhe (gelandet); immer, auch fern
    this.abwurfPuls += 0.24;
    for (const a of this.abwuerfe) {
      const s = this.gross ? 1.5 : 1, x = X(a.x), y = Y(a.y), p = 0.5 + 0.5 * Math.sin(this.abwurfPuls * 3);
      c.strokeStyle = `rgba(255,70,50,${0.45 + 0.5 * p})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, (7 + p * 3) * s, 0, 7); c.stroke();
      c.fillStyle = '#ff4a32'; c.strokeStyle = '#000'; c.lineWidth = 1;
      if (a.faellt) {
        c.beginPath(); c.arc(x, y - 1 * s, 4.5 * s, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(x - 4 * s, y - 1 * s); c.lineTo(x - 1 * s, y + 3 * s); c.moveTo(x + 4 * s, y - 1 * s); c.lineTo(x + 1 * s, y + 3 * s); c.stroke();
        c.fillStyle = '#c98a3a'; c.fillRect(x - 1.6 * s, y + 2.4 * s, 3.2 * s, 2.4 * s);
      } else {
        c.fillRect(x - 4 * s, y - 2 * s, 8 * s, 5 * s); c.strokeRect(x - 4 * s, y - 2 * s, 8 * s, 5 * s);
        c.fillStyle = '#fff'; c.fillRect(x - 0.8 * s, y - 2 * s, 1.6 * s, 5 * s);
      }
      if (this.gross) { c.fillStyle = '#ffb0a0'; c.fillText('Abwurf', x, y - 11 * s); }
    }
    // 19.12. Abend: Riese (Boss) – roter Totenkopf auf seinem Platz, bis er fällt
    if (this.info.riese && this.rieseLebt) {
      const [rx, ry] = this.info.riese, s = this.gross ? 1.6 : 1, x = X(rx), y = Y(ry);
      c.fillStyle = '#ff3a2a'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(x, y - 1 * s, 5 * s, 0, 7); c.fill(); c.stroke();
      c.fillRect(x - 3 * s, y + 2 * s, 6 * s, 3.5 * s); c.strokeRect(x - 3 * s, y + 2 * s, 6 * s, 3.5 * s);
      c.fillStyle = '#000'; c.beginPath(); c.arc(x - 2 * s, y - 1.5 * s, 1.4 * s, 0, 7); c.arc(x + 2 * s, y - 1.5 * s, 1.4 * s, 0, 7); c.fill();
      if (this.gross) { c.fillStyle = '#ff8a7a'; c.fillText('Bahnhofsriese', x, y - 9 * s); }
    }
    if (this.koffer.da) { c.fillStyle = '#ffd040'; c.fillRect(X(this.koffer.x) - 3, Y(this.koffer.y) - 3, 6, 6); }
    if (this.flug) {
      const f = this.flug, s = this.gross ? 1.7 : 1;
      c.save(); c.setLineDash([6 * s, 5 * s]); c.strokeStyle = '#fff'; c.lineWidth = 2 * s; c.shadowColor = '#000'; c.shadowBlur = 3;
      c.beginPath(); c.moveTo(X(f.von.x), Y(f.von.y)); c.lineTo(X(f.bis.x), Y(f.bis.y)); c.stroke(); c.restore();
      if (f.jetzt) {
        c.save(); c.translate(X(f.jetzt.x), Y(f.jetzt.y)); c.rotate(f.jetzt.gier); c.scale(s, s);
        c.fillStyle = '#ffd040'; c.strokeStyle = '#000'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, -8); c.lineTo(2, -2); c.lineTo(9, 1); c.lineTo(9, 3.5); c.lineTo(2, 2); c.lineTo(1.5, 6); c.lineTo(4, 8); c.lineTo(-4, 8); c.lineTo(-1.5, 6); c.lineTo(-2, 2); c.lineTo(-9, 3.5); c.lineTo(-9, 1); c.lineTo(-2, -2); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
    }
    for (const t of team) { c.fillStyle = t.unten ? '#ff5040' : '#6cb8ff'; c.beginPath(); c.arc(X(t.x), Y(t.y), t.unten ? 4.5 : 3, 0, 7); c.fill(); }
    // ich als Pfeil
    c.save(); c.translate(X(ix), Y(iy)); c.rotate(gier);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5); c.closePath(); c.stroke(); c.fill();
    c.restore();
  }
}

// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/einblenden.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 21.12. (Robin: „freezt ganz schön oft trotz FPS“, `notizen/neueprogramme.cjs`): Jedes Ding, das zum ersten Mal ins Bild kommt
// (Waffe in der Hand, Fund aus der Kiste, Tripo-Figur, Effekt), brauchte ein neues Shader-Programm. three übersetzt es beim ersten
// Zeichnen und WARTET darauf (getProgramInfoLog) – unter Windows (D3D11/FXC) 250–430 ms Standbild je Programm, gemessen auf staging.
// Hier wird jedes neu in die Szene gehängte Objekt vorher übersetzt (KHR_parallel_shader_compile: im Hintergrund) und so lange
// versteckt, bis seine Programme fertig sind – es erscheint ein paar Bilder später, das Spiel steht dafür nicht.
import * as THREE from 'three';

interface Wartend { o: THREE.Object3D; programme: { isReady(): boolean }[]; bis: number }

export class Einblenden {
  /** in diesem Bild neu angehängte Objekte (Object3D.add) */
  private neu = new Set<THREE.Object3D>();
  private wartend: Wartend[] = [];
  /** 21.12.: noch versteckte Objekte (Proben warten darauf, sonst fehlen Häuser im Bild – runde30b/kachelstand_*.jpg) */
  get offen() { return this.wartend.length; }
  /** Material + Objektart, deren Programm schon einmal fertig war – dann ist nichts zu tun (spart die Übersetzungsprüfung) */
  private bekannt = new Set<string>();
  /** Zählung für Proben */
  readonly zahl = { versteckt: 0, geprueft: 0, ms: 0, maxMs: 0, spitzen: [] as number[][] };

  constructor(private renderer: THREE.WebGLRenderer, private szene: THREE.Scene, private kamera: THREE.Camera,
    /** Zwischenbild der Umgebungsverdeckung (anderes Ziel = andere Programme) */ private ziel: () => THREE.WebGLRenderTarget | null) {
    const neu = this.neu, alt = THREE.Object3D.prototype.add;
    THREE.Object3D.prototype.add = function (this: THREE.Object3D, ...o: THREE.Object3D[]) {
      for (const x of o) if (x && x !== this) neu.add(x);
      return alt.apply(this, o);
    };
  }

  private schluessel(m: THREE.Material, o: THREE.Object3D) {
    // ohne material.version: compile() setzt bei durchsichtig + beidseitig selbst needsUpdate (zählt die Version hoch) – mit Version
    // galt dasselbe Material danach als neu, wurde jedes Bild wieder übersetzt (FPS halbiert, `notizen/einblendcheck.cjs`)
    // `id` setzt three im Konstruktor, @types/three (0.185) führt es bei Material aber nicht auf – deshalb die Typangabe
    return `${(m as THREE.Material & { readonly id: number }).id}.${(o as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''}${(o as THREE.SkinnedMesh).isSkinnedMesh ? 's' : ''}${(o as THREE.Mesh).morphTargetInfluences ? 'm' : ''}`;
  }

  private inSzene(o: THREE.Object3D) {
    let x: THREE.Object3D | null = o;
    while (x && x !== this.szene) x = x.parent;
    return x === this.szene;
  }

  /** 21.12.: nur für die Dauer des Zeichnens versteckt – Module setzen `visible` jedes Bild selbst und hoben das Verstecken vorher auf */
  private jetztWeg: THREE.Object3D[] = [];
  nachDemZeichnen() { for (const o of this.jetztWeg) o.visible = true; this.jetztWeg.length = 0; }
  private verstecken(o: THREE.Object3D) { if (o.visible) { o.visible = false; this.jetztWeg.push(o); } }

  /** einmal je Bild vor dem Zeichnen (danach nachDemZeichnen) */
  vorDemZeichnen() {
    const jetzt = performance.now();
    // Wartende: fertig (oder nach 4 s, damit nie etwas verschwunden bleibt) → wieder zeigen
    for (let i = this.wartend.length - 1; i >= 0; i--) {
      const w = this.wartend[i];
      if (jetzt < w.bis && !w.programme.every((p) => p.isReady())) { this.verstecken(w.o); continue; }
      this.wartend.splice(i, 1);
    }
    if (!this.neu.size) return;
    const liste = [...this.neu]; this.neu.clear();
    try { this.pruefen(liste, jetzt); } finally { const d = performance.now() - jetzt; this.zahl.ms += d; if (d > this.zahl.maxMs) this.zahl.maxMs = d; if (d > 12 && this.zahl.spitzen.length < 20) this.zahl.spitzen.push([Math.round(jetzt), Math.round(d), liste.length]); }
  }

  private mats(x: THREE.Object3D): THREE.Material[] {
    const m = (x as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    return !m ? [] : Array.isArray(m) ? m : [m];
  }

  private pruefen(liste: THREE.Object3D[], jetzt: number) {
    // nur, was an der Szene hängt (sonst meldet sich später der Vorfahre) und ein noch unbekanntes Material trägt
    const offen = liste.filter((o) => {
      if (!this.inSzene(o)) return false;
      let unbekannt = false;
      o.traverse((x) => { if (!unbekannt && !Array.isArray((x as THREE.Mesh).material)) for (const m of this.mats(x)) if (!this.bekannt.has(this.schluessel(m, x))) { unbekannt = true; break; } });
      return unbekannt;
    });
    if (!offen.length) return;
    this.zahl.geprueft += offen.length;
    // EIN Übersetzungsaufruf für alles Neue dieses Bildes (compile() geht jedes Mal die ganze Szene nach Lichtern durch – einzeln
    // waren es bis 67 ms in einem Bild). Ziel = Zwischenbild wie compileAsync; Verstecktes kurz mit, sonst übersetzt es erst beim Aufdecken.
    const versteckt: THREE.Object3D[] = [];
    for (const o of offen) o.traverse((x) => { if (!x.visible) { versteckt.push(x); x.visible = true; } });
    // Mehrfach-Materialien (Hauswände der Kacheln: Haus-Stil + Wahrzeichen-Gruppen) nicht: compile() nähme JEDES Material der Liste,
    // also alle großen Wahrzeichen-Programme auf einmal – die übersetzt stadt.ts selbst nacheinander (glzeiten.cjs: 13 s Standbild)
    const ohneListen = (f: (x: THREE.Object3D) => void) => (x: THREE.Object3D) => { if (!Array.isArray((x as THREE.Mesh).material)) f(x); };
    const sammel = {
      traverse: (f: (x: THREE.Object3D) => void) => { for (const o of offen) o.traverse(ohneListen(f)); },
      traverseVisible: (f: (x: THREE.Object3D) => void) => { for (const o of offen) o.traverseVisible(f); },
    } as unknown as THREE.Object3D;
    const altZiel = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.ziel());
    try { this.renderer.compile(sammel, this.kamera, this.szene); }
    catch { /* entsorgtes Material o. Ä. – dann eben beim Zeichnen */ }
    finally { this.renderer.setRenderTarget(altZiel); for (const x of versteckt) x.visible = false; }
    for (const o of offen) {
      const programme: { isReady(): boolean }[] = [];
      o.traverse((x) => {
        if (Array.isArray((x as THREE.Mesh).material)) return;
        for (const m of this.mats(x)) {
          this.bekannt.add(this.schluessel(m, x));
          const p = (this.renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
          if (p && !p.isReady() && !programme.includes(p)) programme.push(p);
        }
      });
      // nur verstecken, was gerade sichtbar wäre (Vorrat, der versteckt angehängt wird, ist bis zum Aufdecken meist fertig)
      if (programme.length && o.visible) { this.verstecken(o); this.zahl.versteckt++; this.wartend.push({ o, programme, bis: jetzt + 4000 }); }
    }
  }
}

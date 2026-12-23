// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/eingabe.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Tastatur + Maus, Controller (Standard-Belegung) und Touch in eine gemeinsame Absicht.
export interface Steuerung {
  vor: number; seit: number; rennen: boolean; springen: boolean;
  /** Blickänderung in Bogenmaß seit dem letzten Abholen */
  dreh: number; neig: number;
  zielen: boolean; schiessen: boolean; nutzen: boolean;
  wechseln: boolean; nachladen: boolean; heilen: boolean; lager: boolean;
  /** 21.12.: Versteck wählen/verbarrikadieren/einlagern (X, Pad Steuerkreuz links) */
  versteck?: boolean;
  /** 19.12.: Granate werfen (F, Pad RB) */
  werfen?: boolean;
  /** 22.12.: auf dem Bauch rutschen (C, Pad rechter Stick gedrückt) */
  rutschen?: boolean;
  /** Hotbar-Platz 1–6 (0 = keiner) */
  platz?: number;
  /** Mausrad: Richtung zum nächsten belegten Platz */
  rad?: number;
  geraet: 'tastatur' | 'pad' | 'touch';
}

export class Eingabe {
  private tasten = new Set<string>();
  /** Hotbar angetippt/angeklickt: einmal mitschicken */
  platzTipp = 0;
  private dreh = 0; private neig = 0;
  private maus = { links: false, rechts: false };
  /** Mausrad: ein Platz weiter (1) oder zurück (-1) */
  private rad = 0;
  private touchLinks: { id: number; x0: number; y0: number; x: number; y: number } | null = null;
  private touchRechts: { id: number; x: number; y: number } | null = null;
  private touchKnoepfe = new Set<string>();
  geraet: Steuerung['geraet'] = matchMedia('(pointer: coarse)').matches ? 'touch' : 'tastatur';
  empfindlichkeit = 0.0024;
  /** Esc-Menü offen: alles ruhig (keine Bewegung, kein Schuss) */
  ruhig = false;
  /** 20.12.: Klick/Tipp festhalten, bis abholen() ihn gelesen hat – sonst geht ein kurzer Klick zwischen zwei Bildern verloren
   *  (bei 10 FPS liegen 100 ms zwischen den Bildern, ein schneller Klick dauert 60–90 ms) */
  private klickL = false; private tippS = false;
  /** 20.12.: seit dem letzten abholen() gedrückte Tasten – ein Antippen (Leertaste, E, R, 1–6) zwischen zwei Bildern zählt so trotzdem */
  private frisch = new Set<string>();
  /** 21.12.: Menü auf oder Fenster verlassen, während etwas gehalten wurde → gehaltene Granate nicht werfen (haupt.ts setzt zurück) */
  abgebrochen = false;
  /** 23.12.: große Karte offen – kein Schuss, kein Umsehen, kein Waffenwechsel per Klick oder Rad; Laufen geht weiter */
  karteOffen = false;
  /** 23.12.: Ping (V, mittlere Maustaste, Pad Steuerkreuz rechts, Handy-Knopf) seit dem letzten pingAbholen() */
  private pingTipp = false; private padPing = false;
  pingAbholen() { const p = this.pingTipp; this.pingTipp = false; return p; }
  ruhigStellen(an: boolean) { this.ruhig = an; this.abgebrochen = true; this.klickL = this.tippS = false; this.tasten.clear(); this.frisch.clear(); this.maus.links = this.maus.rechts = false; this.dreh = this.neig = 0; this.touchKnoepfe.clear(); }

  constructor(flaeche: HTMLElement) {
    addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat && !this.ruhig && !(e.target instanceof HTMLInputElement)) this.pingTipp = true; this.tasten.add(e.code); this.frisch.add(e.code); this.geraet = 'tastatur'; if (e.code === 'Space') e.preventDefault(); });
    addEventListener('keyup', (e) => this.tasten.delete(e.code));
    addEventListener('blur', () => { this.abgebrochen = true; this.tasten.clear(); this.frisch.clear(); this.maus.links = this.maus.rechts = false; this.touchKnoepfe.clear(); }); // 21.12.: auch Maus und Knöpfe, sonst Dauerfeuer nach Alt-Tab
    flaeche.addEventListener('click', () => { if (this.geraet !== 'touch' && document.pointerLockElement !== flaeche) flaeche.requestPointerLock?.(); });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === flaeche) { this.dreh += e.movementX * this.empfindlichkeit; this.neig += e.movementY * this.empfindlichkeit; }
    });
    addEventListener('mousedown', (e) => { if (document.pointerLockElement !== flaeche) return; /* 21.12.: der Klick, der die Maus fängt, schießt nicht */ if (e.button === 0) { this.maus.links = true; this.klickL = true; } if (e.button === 2) this.maus.rechts = true; if (e.button === 1) { e.preventDefault(); this.pingTipp = true; } });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.maus.links = false; if (e.button === 2) this.maus.rechts = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.karteOffen) return; if (Math.abs(e.deltaY) > 4) this.rad = Math.sign(e.deltaY); }, { passive: true });
    flaeche.addEventListener('touchstart', (e) => this.touch(e), { passive: false });
    flaeche.addEventListener('touchmove', (e) => this.touch(e), { passive: false });
    flaeche.addEventListener('touchend', (e) => this.touchEnde(e));
    flaeche.addEventListener('touchcancel', (e) => this.touchEnde(e));
  }

  /** Touch-Knöpfe (Springen, Rennen …) melden sich hier an */
  knopf(name: string, gedrueckt: boolean) { if (gedrueckt && name === 'schiessen') this.tippS = true; if (gedrueckt && name === 'ping') this.pingTipp = true; if (gedrueckt) this.touchKnoepfe.add(name); else this.touchKnoepfe.delete(name); }

  private touch(e: TouchEvent) {
    e.preventDefault();
    this.geraet = 'touch';
    const f = this.empfindlichkeit / 0.0024; // 21.12.: der Regler im Menü wirkte am Handy nicht
    for (const t of Array.from(e.changedTouches)) {
      if (e.type === 'touchstart') {
        if (t.clientX < innerWidth * 0.42 && !this.touchLinks) this.touchLinks = { id: t.identifier, x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY };
        else if (!this.touchRechts) this.touchRechts = { id: t.identifier, x: t.clientX, y: t.clientY };
      } else {
        if (this.touchLinks?.id === t.identifier) { this.touchLinks.x = t.clientX; this.touchLinks.y = t.clientY; }
        if (this.touchRechts?.id === t.identifier) {
          this.dreh += (t.clientX - this.touchRechts.x) * 0.006 * f; this.neig += (t.clientY - this.touchRechts.y) * 0.006 * f;
          this.touchRechts.x = t.clientX; this.touchRechts.y = t.clientY;
        }
      }
    }
  }
  private touchEnde(e: TouchEvent) {
    for (const t of Array.from(e.changedTouches)) {
      if (this.touchLinks?.id === t.identifier) this.touchLinks = null;
      if (this.touchRechts?.id === t.identifier) this.touchRechts = null;
    }
  }

  abholen(dt: number): Steuerung {
    if (this.ruhig) { this.dreh = this.neig = 0; return { vor: 0, seit: 0, rennen: false, springen: false, dreh: 0, neig: 0, zielen: false, schiessen: false, nutzen: false, wechseln: false, nachladen: false, heilen: false, lager: false, geraet: this.geraet }; }
    const t = this.frisch.size ? new Set([...this.tasten, ...this.frisch]) : this.tasten;
    this.frisch.clear();
    let vor = (t.has('KeyW') || t.has('ArrowUp') ? 1 : 0) - (t.has('KeyS') || t.has('ArrowDown') ? 1 : 0);
    let seit = (t.has('KeyD') || t.has('ArrowRight') ? 1 : 0) - (t.has('KeyA') || t.has('ArrowLeft') ? 1 : 0);
    let rennen = t.has('ShiftLeft') || t.has('ShiftRight');
    let springen = t.has('Space');
    let zielen = this.maus.rechts, schiessen = this.maus.links || this.klickL, nutzen = t.has('KeyE');
    this.klickL = false;
    // Ziffern 1–6 = Hotbar-Plätze (1 Nahkampf, 2–6 frei belegt), Q schaltet weiter, das Mausrad in beide Richtungen
    let wechseln = t.has('KeyQ'), nachladen = t.has('KeyR'), heilen = t.has('KeyH');
    let platz = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].findIndex((c) => t.has(c)) + 1;
    if (this.platzTipp) { platz = this.platzTipp; this.platzTipp = 0; }
    let lager = t.has('KeyG'), werfen = t.has('KeyF'), versteck = t.has('KeyX'), rutschen = t.has('KeyC'); // nicht Strg: Strg+W schließt im Browser den Tab
    const rad = this.karteOffen ? 0 : this.rad; this.rad = 0;
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected && p.mapping === 'standard');
    if (pad) {
      const tot = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);
      const lx = tot(pad.axes[0]), ly = tot(pad.axes[1]), rx = tot(pad.axes[2]), ry = tot(pad.axes[3]);
      if (lx || ly || rx || ry || pad.buttons.some((b) => b.pressed)) this.geraet = 'pad';
      if (this.geraet === 'pad') {
        vor = -ly; seit = lx;
        this.dreh += Math.sign(rx) * rx * rx * 3.2 * dt; this.neig += Math.sign(ry) * ry * ry * 2.2 * dt;
        rennen = pad.buttons[10]?.pressed || pad.buttons[4]?.pressed || false;
        springen = pad.buttons[0]?.pressed ?? false;
        zielen = (pad.buttons[6]?.value ?? 0) > 0.3; schiessen = (pad.buttons[7]?.value ?? 0) > 0.3;
        nutzen = pad.buttons[2]?.pressed ?? false;
        wechseln = pad.buttons[3]?.pressed ?? false; nachladen = pad.buttons[1]?.pressed ?? false; heilen = pad.buttons[13]?.pressed ?? false; lager = pad.buttons[12]?.pressed ?? false; versteck = pad.buttons[14]?.pressed ?? false; werfen = werfen || (pad.buttons[5]?.pressed ?? false); rutschen = pad.buttons[11]?.pressed ?? false;
        const pp = pad.buttons[15]?.pressed ?? false; if (pp && !this.padPing && !this.karteOffen) this.pingTipp = true; this.padPing = pp;
      }
    }
    if (this.touchLinks) {
      const dx = (this.touchLinks.x - this.touchLinks.x0) / 60, dy = (this.touchLinks.y - this.touchLinks.y0) / 60;
      const l = Math.hypot(dx, dy);
      vor = -dy / Math.max(1, l); seit = dx / Math.max(1, l);
      rennen = l > 1.4;
    }
    if (this.geraet === 'touch') {
      springen = this.touchKnoepfe.has('springen'); rutschen = this.touchKnoepfe.has('rutschen');
      werfen = werfen || this.touchKnoepfe.has('werfen');
      schiessen = this.touchKnoepfe.has('schiessen') || this.tippS; zielen = schiessen;
      nutzen = this.touchKnoepfe.has('nutzen');
      wechseln = this.touchKnoepfe.has('wechseln'); nachladen = this.touchKnoepfe.has('nachladen'); heilen = this.touchKnoepfe.has('heilen'); lager = this.touchKnoepfe.has('lager'); versteck = this.touchKnoepfe.has('versteck');
    }
    if (this.karteOffen) { this.dreh = this.neig = 0; zielen = schiessen = werfen = wechseln = false; platz = 0; this.tippS = false; }
    const s: Steuerung = { vor, seit, rennen, springen, dreh: this.dreh, neig: this.neig, zielen, schiessen, nutzen, wechseln, nachladen, heilen, lager, versteck, werfen, rutschen, platz, rad, geraet: this.geraet };
    this.dreh = 0; this.neig = 0; this.tippS = false;
    return s;
  }
}

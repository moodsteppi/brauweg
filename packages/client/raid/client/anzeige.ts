// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/anzeige.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12. (Niklas: „fix noch … UI“): Anzeige im Spiel – Zahlen zu Leben, Schild und Munition, Warnstufen, Zeichen auf den Handy-Knöpfen,
// Tafel „am Boden“ mit Restzeit und Richtung zum Team. Alles schreibt nur ins DOM, wenn sich der gezeigte Wert ändert.
import { BIT } from '../../../raid-kern/src/protokoll.ts';
import { UNTEN_SEK, HILFE_SEK } from '../../../raid-kern/src/raum.ts';
import { handy, Handytafeln } from './tafelreihe.ts';

const $ = (id: string) => document.getElementById(id)!;

/** Zeichen (24×24, Strich) für die Handy-Knöpfe – kein Bild, keine Schrift aus dem Netz */
export const ZEICHEN: Record<string, string> = {
  springen: '<path d="M6 14l6-6 6 6"/><path d="M6 20l6-6 6 6" opacity=".55"/><path d="M4 4h16"/>',
  feuer: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  schlagen: '<path d="M5 19L17 7l2-4-4 2L3 17z"/><path d="M8 13l3 3"/><path d="M4 20l2-2"/>',
  werfen: '<path d="M4 18c3-9 9-13 16-12"/><path d="M16 3l4 3-3 4"/><circle cx="5" cy="19" r="1.6" fill="currentColor"/>',
  anlegen: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M12 9v6M9 12h6"/>',
  nutzen: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5"/><path d="M11 11V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V6a1.5 1.5 0 0 1 3 0v6"/><path d="M17 11.5V9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7l-3-4.6a1.5 1.5 0 0 1 2.5-1.7L8 14"/>',
  wechseln: '<path d="M4 8h14"/><path d="M15 4l4 4-4 4"/><path d="M20 16H6"/><path d="M9 12l-4 4 4 4"/>',
  nachladen: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M20 3.5V8h-4.5"/><path d="M10 10h4v5h-4z" fill="currentColor" stroke="none"/>',
  heilen: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 7.5v9M7.5 12h9" stroke-width="3"/>',
  granate: '<circle cx="11" cy="14" r="6"/><path d="M11 8V5.5h4"/><path d="M15 5.5l3-2"/><path d="M8 13h6" opacity=".6"/>',
  molotow: '<path d="M9 9h6v10a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/><path d="M10.5 9V6h3v3"/><path d="M12 6c-2-1.5 0-3.5 0-4 1.5 1.5 2 2.8 0 4z" fill="currentColor"/>',
  versteck: '<path d="M3 11l9-7.5 9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  lager: '<path d="M3.5 8L12 4l8.5 4v9L12 21l-8.5-4z"/><path d="M3.5 8L12 12l8.5-4M12 12v9"/>',
  herz: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" fill="currentColor" stroke="none"/>',
  schild: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" fill="currentColor" stroke="none"/>',
  ping: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/>',
  rutschen: '<circle cx="15.5" cy="5" r="2.2" fill="currentColor"/><path d="M13 9l-4 4 6 2.500 5 1.500"/><path d="M9 13l-4-2"/><path d="M3 20.500h18"/>',
  pfeil: '<path d="M12 3l6 9h-4v9h-4v-9H6z" fill="currentColor" stroke="none"/>',
};
export const svg = (name: string, klasse = '') => `<svg class="zeichen${klasse ? ' ' + klasse : ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ZEICHEN[name] ?? ''}</svg>`;

/** Knopfzeichen im Hinweistext am Handy (auf den Knöpfen stehen keine Wörter mehr), mit Namen für Vorlesehilfen */
export const tasteZeichen = (name: string) => svg(name) + `<span class="vorlesen">${Object.values(KNOPF_NAME).find((k) => k[0] === name)?.[1] ?? name}</span>`;
/** Beschriftung für Vorlesehilfen (bleibt, auch wenn auf dem Knopf nur ein Zeichen steht) */
const KNOPF_NAME: Record<string, [string, string]> = {
  springen: ['springen', 'Springen'], schiessen: ['feuer', 'Feuer'], nutzen: ['nutzen', 'Nutzen'], wechseln: ['wechseln', 'Waffe wechseln'],
  nachladen: ['nachladen', 'Nachladen'], heilen: ['heilen', 'Heilen'], werfen: ['granate', 'Granate'], versteck: ['versteck', 'Versteck'], lager: ['lager', 'Lager'],
  ping: ['ping', 'Ping setzen'], rutschen: ['rutschen', 'Rutschen'],
};

/** Handy-Knöpfe: Zeichen statt Wörter, Name als aria-label und im title */
export function knoepfeBestuecken() {
  for (const k of document.querySelectorAll<HTMLElement>('.knopf[data-knopf]')) {
    const e = KNOPF_NAME[k.dataset.knopf!]; if (!e) continue;
    k.innerHTML = svg(e[0]) + '<b class="zahl"></b>'; k.setAttribute('aria-label', e[1]); k.setAttribute('role', 'button'); k.title = e[1];
  }
}

/** Feuerknopf: Zeichen je nach Waffe in der Hand; Text für den Hinweis im Auto */
export let feuerArt = 'feuer';
export function feuerKnopf(k: HTMLElement | null, typ: string) {
  const [z, n] = typ === 'fern' ? ['feuer', 'Feuer'] : typ === 'nah' ? ['schlagen', 'Schlagen'] : typ === 'wurf' ? ['werfen', 'Werfen'] : ['anlegen', 'Anlegen'];
  if (!k || (feuerArt === z && k.getAttribute('aria-label') === n)) return; feuerArt = z;
  k.firstElementChild!.outerHTML = svg(z); k.setAttribute('aria-label', n); k.title = n;
}
let wurfStand = '';
/** Granaten-/Molotowknopf: Zeichen und Anzahl, ohne Vorrat unsichtbar */
export function wurfKnopf(k: HTMLElement | null, granaten: number, molotows: number, wahl: number) {
  const art = molotows && (wahl === 1 || !granaten) ? 'molotow' : granaten ? 'granate' : '', n = art === 'molotow' ? molotows : granaten, s = `${art}${n}`;
  if (!k || s === wurfStand) return; wurfStand = s;
  k.style.display = art ? '' : 'none'; if (!art) return;
  k.firstElementChild!.outerHTML = svg(art); (k.querySelector('.zahl') as HTMLElement).textContent = String(n);
  k.setAttribute('aria-label', `${art === 'molotow' ? 'Molotow' : 'Granate'} werfen, noch ${n}`);
}

/** Text/HTML nur bei Änderung setzen */
const merk = new WeakMap<HTMLElement, string>();
export function setzeHtml(e: HTMLElement, html: string) { if (merk.get(e) === html) return false; merk.set(e, html); e.innerHTML = html; return true; }
export function setzeText(e: HTMLElement, t: string) { if (merk.get(e) === t) return false; merk.set(e, t); e.textContent = t; return true; }
export function setzeStil(e: HTMLElement, k: 'display' | 'width' | 'opacity' | 'transform' | 'visibility', v: string) { if (e.style[k] !== v) e.style[k] = v; }

/** Stufe für Farben: 2 gut, 1 knapp, 0 kritisch */
const stufe = (v: number, knapp: number, kritisch: number) => (v <= kritisch ? 0 : v <= knapp ? 1 : 2);

export class Anzeige {
  private lebenEl = $('leben'); private lebenWert = $('leben-wert'); private lebenZahl = $('leben-zahl');
  private schildEl = $('schild'); private schildWert = $('schild-wert'); private schildZahl = $('schild-zahl');
  private waffeEl = $('waffe'); private muniEl = $('waffe-muni');
  private bodenEl = $('boden');
  private totEl = $('tot');
  private altLeben = -1; private altUnten = false; private altSchild = -1; private altMuni = '';
  /** nächster stehender Kollege (aus dem letzten Stand) und eigene Hilfe in % */
  private kollege: { x: number; y: number } | null = null;
  private meineHilfe = 0;
  private bodenText = ''; private bodenWinkel = 999;

  constructor() {
    knoepfeBestuecken();
    // Lebens- und Schildzeile bekommen ein Zeichen davor (einmal)
    this.lebenEl.insertAdjacentHTML('beforebegin', svg('herz', 'herz'));
    this.schildEl.insertAdjacentHTML('beforebegin', svg('schild', 'schild-z'));
    // Wächst die obere Mittelspalte (Banner + Meldung + „Am Boden“) bis zur Mitte, rutscht die untere nach unten –
    // nur bei Größenänderung, nicht pro Bild
    const oben = document.getElementById('mitte-oben'), unten = document.getElementById('mitte-unten');
    if (oben && unten && typeof ResizeObserver !== 'undefined') {
      const ruecken = () => {
        unten.style.top = '';
        const soll = Math.ceil(oben.getBoundingClientRect().bottom + 8);
        if (oben.offsetHeight > 0 && soll > unten.getBoundingClientRect().top) unten.style.top = `${soll}px`;
      };
      new ResizeObserver(ruecken).observe(oben);
      addEventListener('resize', ruecken);
    }
  }

  /** Handy (nach body.touch): Waffe und Taschen stehen links oben in der eigenen Tafel, am PC rechts unten über der Leiste */
  geraet(touch: boolean) {
    if (touch && this.waffeEl.parentElement !== $('ich')) $('ich').appendChild(this.waffeEl);
    if (touch) handy.tafeln ??= new Handytafeln();
  }

  /** eigenes Leben (bzw. Restkraft am Boden): Balken, Zahl, Warnstufe */
  leben(wert: number, unten: boolean) {
    const w = Math.max(0, Math.min(100, Math.round(wert)));
    if (w === this.altLeben && unten === this.altUnten) return;
    this.altLeben = w; this.altUnten = unten;
    this.lebenWert.style.width = `${w}%`;
    this.lebenZahl.textContent = String(w);
    const s = unten ? 0 : stufe(w, 50, 25);
    this.lebenEl.parentElement!.dataset.stufe = String(s); // färbt Balken, Zahl und Tafelrand (CSS)
    document.body.classList.toggle('leben-kritisch', !unten && w > 0 && w <= 25);
  }

  /** Schild aus Westen: Zeile nur mit Schild */
  schild(wert: number) {
    const w = Math.max(0, Math.min(100, Math.round(wert)));
    if (w === this.altSchild) return; this.altSchild = w;
    this.schildEl.parentElement!.classList.toggle('mit-schild', w > 0);
    this.schildWert.style.width = `${w}%`; this.schildZahl.textContent = String(w);
  }

  /** Munition: Magazin groß, Vorrat klein; knapp ab 30 % des Magazins, leer = rot */
  muni(fern: boolean, magazin: number, reserve: number, voll: number) {
    const s = fern ? `${magazin}/${reserve}/${voll}` : '';
    if (s === this.altMuni) return; this.altMuni = s;
    this.muniEl.innerHTML = fern ? `<span class="mag">${magazin}</span><small> / <span class="res">${reserve}</span></small>` : '';
    const leer = fern && magazin === 0, knapp = fern && !leer && magazin <= Math.max(1, Math.ceil(voll * 0.3));
    this.waffeEl.classList.toggle('muni-knapp', knapp); this.waffeEl.classList.toggle('muni-leer', leer);
    this.waffeEl.classList.toggle('vorrat-leer', fern && reserve === 0);
    this.waffeEl.classList.toggle('fern', fern);
  }

  /** aus jedem Stand: nächster stehender Kollege, eigene Hilfe (wird hochgeholt) */
  stand(zeilen: readonly (readonly number[])[], ichId: number, team: number, teamVon: (id: number) => number | undefined, x: number, y: number) {
    let best = Infinity; this.kollege = null; this.meineHilfe = 0;
    for (const z of zeilen) {
      if (z[0] === ichId) { if (z[8] & BIT.UNTEN) this.meineHilfe = z[11] ?? 0; continue; }
      if (teamVon(z[0]) !== team || z[8] & (BIT.TOT | BIT.RAUS | BIT.UNTEN)) continue;
      const d = Math.hypot(z[1] - x, z[2] - y); if (d < best) { best = d; this.kollege = { x: z[1], y: z[2] }; }
    }
  }

  /** Tafel am Boden: Restzeit, Richtung und Abstand zum nächsten Kollegen bzw. Fortschritt der Hilfe. Je Bild aufgerufen, schreibt nur bei Änderung. */
  amBoden(ichUnten: boolean, kraft: number, x: number, y: number, gier: number) {
    this.bodenTafel(ichUnten, kraft, x, y, gier);
    handy.tafeln?.takt(); // danach: die Reihe sieht den Stand dieses Bildes
  }
  private bodenTafel(ichUnten: boolean, kraft: number, x: number, y: number, gier: number) {
    if (!ichUnten) { if (this.bodenText) { this.bodenText = ''; this.bodenEl.style.display = 'none'; } return; }
    const hilft = this.meineHilfe > 0;
    const rest = hilft ? Math.max(0, Math.ceil(HILFE_SEK * (1 - this.meineHilfe / 100))) : Math.max(0, Math.ceil((kraft / 100) * UNTEN_SEK));
    const anteil = hilft ? Math.round(this.meineHilfe) : Math.round(kraft);
    const k = this.kollege, d = k ? Math.round(Math.hypot(k.x - x, k.y - y)) : -1;
    const text = `${hilft ? 1 : 0}|${rest}|${anteil}|${d}`;
    if (text !== this.bodenText) {
      const erst = !this.bodenText; this.bodenText = text;
      this.bodenEl.className = hilft ? 'hilft' : rest <= 10 ? 'eilig' : '';
      this.bodenEl.innerHTML = hilft
        ? `<b>Du wirst hochgeholt</b><span class="zeit">${rest}<small> s</small></span><span class="was">Bleib in der Nähe</span><i><s style="width:${anteil}%"></s></i>`
        : `<b>Du liegst am Boden</b><span class="zeit">${rest}<small> s</small></span>${d >= 0 ? `<span class="was">${svg('pfeil', 'richtung')}<span>Kriech zu deinem Team · <em>${d} m</em></span></span>` : '<span class="was">Dein Team kann dich hochholen</span>'}<i><s style="width:${anteil}%"></s></i>`;
      this.bodenWinkel = 999;
      if (erst) this.bodenEl.style.display = 'block';
    }
    // Pfeil zum Kollegen relativ zum Blick (auf 5° gerundet)
    if (k && !hilft) {
      const w = Math.round(((Math.atan2(k.x - x, k.y - y) - gier) * 180) / Math.PI / 5) * 5;
      if (w !== this.bodenWinkel) { this.bodenWinkel = w; const p = this.bodenEl.querySelector<SVGElement>('.richtung'); if (p) p.style.transform = `rotate(${w}deg)`; }
    }
  }

  /** Tafeln und Knöpfe, denen die Zeichen der Umgehauenen ausweichen (Maße höchstens alle 0,4 s neu, nur solange jemand liegt) */
  private hilfen = document.getElementsByClassName('hilfe') as HTMLCollectionOf<HTMLElement>;
  private sperren: { l: number; r: number; o: number; u: number; mitte: 0 | 1 | 2 }[] = [];
  private sperrenZeit = -1e9;

  /** Je Bild nach AmBoden.zeichnen: liegt ein Zeichen auf einer Tafel oder einem Knopf, rückt es zur Bildmitte (Mittelspalten: darunter bzw. darüber). */
  hilfeAusweichen() {
    if (!this.hilfen.length) return;
    const jetzt = performance.now(), W = innerWidth, H = innerHeight;
    if (jetzt - this.sperrenZeit > 400) {
      this.sperrenZeit = jetzt; this.sperren = [];
      for (const e of document.querySelectorAll<HTMLElement>('#ich, #team, #versteck, #karte, #lebend, #feld > div, #waffe, #hotbar, #quelle, #hilfe, .knopf, #mitte-oben > *, #mitte-unten > *')) {
        const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
        const v = e.parentElement!.id;
        this.sperren.push({ l: q.left - 4, r: q.right + 4, o: q.top - 4, u: q.bottom + 4, mitte: v === 'mitte-oben' ? 1 : v === 'mitte-unten' ? 2 : 0 });
      }
    }
    const belegt: { x: number; y: number }[] = [];
    for (const e of this.hilfen) {
      const m = /translate\((-?\d+)px, ?(-?\d+)px\)/.exec(e.style.transform); if (!m) continue;
      const x0 = +m[1], y0 = +m[2]; let x = x0, y = y0; // Kasten: x ± 23, y − 46 … y + 16
      for (let k = 0; k < 12; k++) {
        const s = this.sperren.find((s) => x + 23 > s.l && x - 23 < s.r && y + 16 > s.o && y - 46 < s.u);
        if (s) { if (s.mitte === 1) y = s.u + 47; else if (s.mitte === 2) y = s.o - 17; else x = x > W / 2 ? s.l - 24 : s.r + 24; continue; }
        const b = belegt.find((b) => Math.abs(b.x - x) < 46 && Math.abs(b.y - y) < 62);
        if (!b) break;
        x = b.x + (x > W / 2 ? -48 : 48); // zwei Zeichen nebeneinander statt übereinander
      }
      x = Math.max(24, Math.min(W - 24, x)); y = Math.max(48, Math.min(H - 18, y));
      belegt.push({ x, y });
      const t = x === x0 && y === y0 ? '' : `${Math.round(x - x0)}px ${Math.round(y - y0)}px`;
      if (e.dataset.weg !== t) { e.dataset.weg = t; e.style.translate = t; }
    }
  }

  /** Tod / gerettet: klare Tafel statt Vollbild-Schrift */
  tot(titel: string, unter: string, art: 'tot' | 'gerettet') {
    this.totEl.firstChild!.textContent = titel; (this.totEl.lastChild as HTMLElement).textContent = unter;
    this.totEl.classList.toggle('gerettet', art === 'gerettet');
  }
}

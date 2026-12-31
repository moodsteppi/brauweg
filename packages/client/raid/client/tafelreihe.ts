// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/tafelreihe.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 23.12.: Handy – höchstens eine Tafel unter der Zonenzeile. Vorher standen Banner, Meldung, Riesenbalken und Hinweis zugleich in der Mittelspalte;
// auf 667×375 lagen sie über Fadenkreuz und Figur. Hier entscheidet eine Reihe, wer dran ist. Am PC wird nichts davon angelegt.
//  - Meldungen (Banner, Meldung, Fundkarte, „Erledigt“ …) stehen an: Wichtiges zuerst, bei gleichem Rang in der Reihenfolge des Eintreffens.
//    Wird eine kaum gelesene Meldung von einer wichtigeren verdrängt, kommt sie danach noch einmal. Keine fällt weg.
//  - Dauertafeln (am Boden, Riese, Hinweis …) füllen die Zeit dazwischen.

export const RANG = { info: 0, runde: 1, wichtig: 2 } as const;
export type Rang = (typeof RANG)[keyof typeof RANG];

interface Eintrag<T> { ort: T; text: string; rang: Rang; dauer: number; zeigen: () => void; nr: number }

/** kürzer als so lange zu sehen gewesen = nicht gelesen (kommt nach einer Verdrängung wieder) */
const GELESEN = 1.2;
/** ab so vielen Wartenden kürzere Standzeit, damit die letzte Meldung noch zur Lage passt */
const STAU = 3;

/** Reihenfolge der Meldungen, ohne DOM und mit eigener Uhr (Sekunden) */
export class Tafelreihe<T> {
  private warten: Eintrag<T>[] = [];
  private dran: Eintrag<T> | null = null;
  private seit = 0;
  private nr = 0;

  /** Meldung anstellen. Steht derselbe Text schon da oder an, bleibt es bei einer (z. B. „Keine Munition“ je Klick). */
  melden(ort: T, text: string, rang: Rang, dauer: number, zeigen: () => void, zeit: number) {
    const d = this.dran;
    if (d && d.ort === ort && d.text === text) { this.seit = Math.max(this.seit, zeit - Math.max(0, d.dauer - GELESEN)); return; }
    const gleich = this.warten.find((e) => e.ort === ort && e.text === text);
    if (gleich) { if (rang > gleich.rang) gleich.rang = rang; return; }
    this.warten.push({ ort, text, rang, dauer, zeigen, nr: this.nr++ });
  }

  /** Wer ist jetzt dran? null = keine Meldung, die Spalte gehört den Dauertafeln. */
  takt(zeit: number): T | null {
    const steht = zeit - this.seit;
    if (this.dran) {
      const dauer = this.warten.length >= STAU ? Math.max(GELESEN, this.dran.dauer * 0.6) : this.dran.dauer;
      const wichtiger = this.warten.some((e) => e.rang > this.dran!.rang);
      if (steht >= dauer) this.dran = null;
      else if (wichtiger) { if (steht < GELESEN) this.warten.push(this.dran); this.dran = null; }
    }
    if (!this.dran && this.warten.length) {
      const e = this.warten.reduce((a, b) => (b.rang > a.rang || (b.rang === a.rang && b.nr < a.nr) ? b : a));
      this.warten.splice(this.warten.indexOf(e), 1);
      this.dran = e; this.seit = zeit; e.zeigen();
    }
    return this.dran?.ort ?? null;
  }

  get offen() { return this.warten.length + (this.dran ? 1 : 0); }
}

/** so lange braucht man zum Lesen: mindestens `min`, sonst 45 ms je Zeichen */
export const lesezeit = (text: string, min: number) => Math.min(5, Math.max(min, text.length * 0.045));

/** Dauertafeln, die Wichtigste zuerst. Ihr Besitzer schaltet sie weiter über style.display; hier wird nur gewählt, welche zu sehen ist. */
const DAUER = ['tot', 'boden', 'ausziehen', 'luft', 'riese', 'warte', 'hinweis'];
/** ein neuer Hinweis steht so lange vor dem Riesenbalken, dann gehört der Platz wieder dem Riesen */
const HINWEIS_VOR = 2;
/** Diese Dauertafeln stehen beim Erscheinen so lange, bevor Meldungen sie unterbrechen dürfen */
const ERST = 2, ERST_IDS = ['boden', 'ausziehen', 'riese'];

/** Die Reihe im Bild: genau ein Kind der Mittelspalte trägt die Klasse „dran“, alle anderen blendet index.html am Handy aus. */
export class Handytafeln {
  private reihe = new Tafelreihe<HTMLElement>();
  private oben = document.getElementById('mitte-oben')!;
  private unten = document.getElementById('mitte-unten')!;
  private dran: HTMLElement | null = null;
  private vorne = ''; private vorneSeit = -1e9;
  /** Uhr der Reihe: bleibt stehen, solange eine Dauertafel Vorrang hat – so verstreicht keine Meldung ungesehen */
  private uhr = 0; private zuletzt = performance.now() / 1000;
  /** wie lange der Riesenbalken schon zu sehen war und wann er zuletzt gebraucht wurde */
  private rieseGesehen = 0; private rieseZuletzt = -1e9;
  private hinweisText = ''; private hinweisSeit = -1e9;

  constructor() {
    // Tafel gewachsen (Text, Bild gedreht) → neu einpassen; ohne Messen je Bild
    const o = new ResizeObserver(() => this.einpassen()); o.observe(this.oben);
    addEventListener('resize', () => this.einpassen());
  }

  melden(ort: HTMLElement, text: string, rang: Rang, min: number, zeigen: () => void) {
    this.reihe.melden(ort, text, rang, lesezeit(text, min), zeigen, this.uhr);
  }

  /** je Bild; schreibt nur, wenn die Tafel wechselt */
  takt() {
    const zeit = performance.now() / 1000;
    // Tafeln der unteren Spalte gehören am Handy nach oben: unter dem Fadenkreuz steht die eigene Figur. Der dünne Balken kommt direkt unter die Zonenzeile.
    while (this.unten.firstElementChild) { const e = this.unten.firstElementChild; if (e.id === 'balken') document.getElementById('zone')!.after(e); else this.oben.append(e); }
    const dauer = this.dauertafel(zeit), id = dauer?.id ?? '';
    if (id !== this.vorne) { this.vorne = id; this.vorneSeit = zeit; }
    // Tod/gerettet (steht 4 s) und die letzten 10 s am Boden unterbricht nichts
    const vorrang = id === 'tot' || (id === 'boden' && dauer!.className.includes('eilig')) || (ERST_IDS.includes(id) && zeit - this.vorneSeit < ERST);
    if (!vorrang) this.uhr += zeit - this.zuletzt;
    if (this.dran?.id === 'riese') this.rieseGesehen += zeit - this.zuletzt;
    this.zuletzt = zeit;
    const meldung = vorrang ? null : this.reihe.takt(this.uhr);
    this.setzen(meldung ?? dauer, !!meldung);
  }

  private dauertafel(zeit: number): HTMLElement | null {
    const an = DAUER.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e && (e.id === 'warte' ? e.classList.contains('an') : e.style.display !== 'none' && e.style.display !== ''));
    // Umgehauen, und ein Riese kommt dazu: sein Balken steht einmal kurz, dann gehört der Platz wieder der eigenen Restzeit
    const riese = an.find((e) => e.id === 'riese');
    if (riese) {
      if (zeit - this.rieseZuletzt > 10) this.rieseGesehen = 0;
      this.rieseZuletzt = zeit;
      const lange = this.vorne === 'riese' || zeit - this.vorneSeit >= ERST;
      if (an[0].id === 'boden' && !an[0].className.includes('eilig') && this.vorne !== '' && lange && this.rieseGesehen < ERST) return riese;
    }
    const h = an.find((e) => e.id === 'hinweis');
    if (!h) this.hinweisText = '';
    else {
      const t = h.textContent ?? ''; if (t !== this.hinweisText) { this.hinweisText = t; this.hinweisSeit = zeit; }
      const haelt = parseFloat(h.querySelector<HTMLElement>('.halten b')?.style.width ?? '0') > 0; // Kollegen hochholen, Kiste öffnen: Fortschritt zeigen
      if ((an[0].id === 'riese' || an[0].id === 'warte') && (haelt || zeit - this.hinweisSeit < HINWEIS_VOR)) return h;
    }
    return an[0] ?? null;
  }

  private setzen(e: HTMLElement | null, meldet: boolean) {
    if (e !== this.dran) { this.dran?.classList.remove('dran', 'meldet'); if (this.dran) this.dran.style.scale = ''; this.dran = e; e?.classList.add('dran'); this.einpassen(); }
    if (e && e.classList.contains('meldet') !== meldet) { e.classList.toggle('meldet', meldet); this.einpassen(); }
  }

  /** Sehr kleine Bilder oder lange Texte: Tafel verkleinern, bis sie über 40 % der Bildhöhe endet (am Boden oder tot: über dem Fadenkreuz) */
  private einpassen() {
    const e = this.dran; if (!e || !e.offsetHeight) return;
    const liegt = e.id === 'boden' || e.id === 'tot';
    const grenze = liegt ? innerHeight / 2 - 30 : innerHeight * 0.4;
    const f = Math.min(1, (grenze - this.oben.offsetTop - e.offsetTop) / e.offsetHeight), s = f < 1 ? String(Math.floor(Math.max(0.3, f) * 100) / 100) : '';
    if (e.style.scale !== s) e.style.scale = s;
  }
}

/** am Handy gesetzt (anzeige.ts, geraet), am PC null: dort schreiben alle wie bisher direkt in ihre Tafel */
export const handy: { tafeln: Handytafeln | null } = { tafeln: null };

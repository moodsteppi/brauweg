// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/kachelladen.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
/** Dateien der Stadtkacheln holen, ohne eine langsame Leitung mit einer hängenden zu verwechseln.
 *
 *  Vorher galt eine feste Uhr: Nach 6 s (später 8 s) wurde die ganze Kachel verworfen und von vorn geholt – mit dem Zusatz `?neu=`,
 *  also auch am Zwischenspeicher des Browsers vorbei. Auf langsamer Leitung oder schwachem Rechner kam eine Kachel damit nie an:
 *  Gebäude 2,5 MB und Luftbild 0,3 MB, drei Kacheln zugleich, das sind bei 4 Mbit/s über 15 s.
 *  Jetzt zählt nur der STILLSTAND: Solange Bytes kommen, darf es dauern. Robins Hänger vom 12.12. (ein Abruf antwortet nie) heilt
 *  weiter von selbst, und zwar je Datei: Was von einer Kachel schon da ist, bleibt da. */

export interface Antwort { status: number; typ: string; daten: ArrayBuffer }
/** Ein Abruf: meldet die bisher angekommenen Bytes und hört auf `signal` */
export type Abruf = (url: string, angekommen: (bytes: number) => void, signal: AbortSignal) => Promise<Antwort>;

/** XMLHttpRequest statt fetch mit Lesestrom: Den Strom muss der Hauptfaden Stück für Stück abholen; ist der beim Laden mit Bauen und
 *  Übersetzen beschäftigt, staut sich die Leitung (gemessen am PC: 38 statt 29 s). Hier puffert der Browser selbst und meldet nur den Stand. */
const perXhr: Abruf = (url, angekommen, signal) => new Promise((ok, fehl) => {
  const x = new XMLHttpRequest();
  x.open('GET', url); x.responseType = 'arraybuffer';
  x.onprogress = (e) => angekommen(e.loaded);
  x.onload = () => ok({ status: x.status, typ: x.getResponseHeader('content-type') ?? '', daten: x.response as ArrayBuffer });
  x.onerror = () => fehl(new Error('Netzfehler'));
  signal.addEventListener('abort', () => x.abort());
  x.send();
});

export interface HolenOptionen {
  /** nur für Tests */
  abruf?: Abruf;
  /** so viele Versuche je Datei, danach gilt sie als gescheitert (stadt.ts probiert die Kachel später erneut) */
  versuche?: number;
  /** gleich beim ersten Mal am Zwischenspeicher vorbei: Beim letzten Laden kam die Datei, ließ sich aber nicht lesen */
  frisch?: boolean;
}

/** Takt der Stillstandsuhr. Je Takt zählt höchstens ein Takt: Rechnet der Hauptfaden drei Sekunden an Schattierern, holt der Browser
 *  weiter, meldet es aber erst danach – die Uhr darf das nicht als Stillstand der Leitung verbuchen. */
const TAKT = 250;
/** So lange darf kein Byte kommen. Spätere Versuche warten länger, falls die Leitung wirklich so schlecht ist. */
export const stillGrenze = (versuch: number) => Math.min(20000, 8000 + versuch * 4000);
const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Alle Abrufe der Stadt laufen hier durch, höchstens `zugleich` auf einmal: Der Browser öffnet je Server nur sechs Verbindungen,
 *  alles Weitere wartet unsichtbar – und sähe für die Stillstandsuhr wie ein Hänger aus. So warten sie hier, ohne dass die Uhr läuft. */
export class Leitung {
  /** gelesene Bytes, für Anzeige und Messung */
  bytes = 0;
  /** abgebrochene Versuche, für die Messung */
  abbrueche = 0;
  private laeuft = 0;
  private wartend: (() => void)[] = [];
  constructor(private zugleich = 6) {}

  /** Datei holen; null = gibt es nicht (404 oder die index.html des Entwicklungsservers bei fehlenden Randkacheln) */
  async holen(url: string, o: HolenOptionen = {}): Promise<ArrayBuffer | null> {
    const versuche = o.versuche ?? 5;
    for (let versuch = 0; ; versuch++) {
      if (this.laeuft >= this.zugleich) await new Promise<void>((ok) => this.wartend.push(ok)); else this.laeuft++;
      try {
        // ab dem zweiten Versuch am Zwischenspeicher vorbei (bei Robin hing vermutlich ein Eintrag dort) – die neue Adresse genügt dafür
        const vorbei = versuch > 0 || !!o.frisch, b = await this.einmal(vorbei ? `${url}?neu=${Date.now()}` : url, versuch, o.abruf ?? perXhr);
        if (b || vorbei) return b; // „gibt es nicht" glauben wir erst beim zweiten Mal, dann am Zwischenspeicher vorbei gefragt
      } catch (e) {
        this.abbrueche++;
        console.warn('Kacheldatei', url, 'Versuch', versuch + 1, String(e));
        if (versuch + 1 >= versuche) throw e;
      } finally {
        // Platz weiterreichen statt freigeben: sonst drängelt sich ein neuer Abruf vor die Wartenden
        const naechster = this.wartend.shift(); if (naechster) naechster(); else this.laeuft--;
      }
      await pause(Math.min(4000, 400 * 2 ** versuch)); // Netz weg: nicht mehrmals je Sekunde anklopfen
    }
  }

  private async einmal(url: string, versuch: number, abruf: Abruf): Promise<ArrayBuffer | null> {
    const grenze = stillGrenze(versuch), abbruch = new AbortController();
    let still = 0, vorher = this.bytes, brich: (e: Error) => void = () => {};
    const hing = new Promise<never>((_, nein) => { brich = nein; });
    const uhr = setInterval(() => {
      // Fließt es bei den anderen, steht diese Datei vielleicht nur an: Server schicken gleich wichtige Dateien gern nacheinander
      still += this.bytes > vorher ? TAKT / 3 : TAKT; vorher = this.bytes;
      if (still >= grenze) { clearInterval(uhr); brich(new Error(`Stillstand, ${Math.round(grenze / 1000)} s kein Byte`)); abbruch.abort(); }
    }, TAKT);
    let bisher = 0;
    const l = abruf(url, (n) => { still = 0; this.bytes += Math.max(0, n - bisher); bisher = Math.max(bisher, n); }, abbruch.signal).then((a) => {
      if (a.status >= 500) throw new Error(`Status ${a.status}`);
      return a.status >= 200 && a.status < 300 && !a.typ.includes('html') ? a.daten : null;
    });
    l.catch(() => {});
    // Rennen statt nur Abbruch: Ein Abruf, der auch auf den Abbruch nicht antwortet, hielte die Kachel sonst doch fest
    try { return await Promise.race([l, hing]); } finally { clearInterval(uhr); }
  }
}

/** Modelle stehen hinter den Kacheln an. Vor der ersten Kachel fordert das Spiel 26 Modelle an (14 MB: Autos, Waffen, Wahrzeichen); auf
 *  einer Handyleitung kam die eigene Straße damit erst nach einer halben Minute dran. `frei` sagt, wie viele Modelle gerade zugleich laden
 *  dürfen; wichtige (eigene Figur, Zombies – ohne sie geht das Spiel nicht auf) kommen zuerst, sonst in der Reihenfolge der Anfragen. */
export class Vorfahrt {
  private wartend: { wichtig: boolean; los: () => void }[] = [];
  private laeuft = 0;
  constructor(private frei: () => number) {}

  /** `laden` bekommt eine Funktion, die sie am Ende aufruft. Tut sie das nie, gilt der Platz nach 20 s als frei – kein Hänger hält den Rest auf */
  anstellen(wichtig: boolean, laden: (fertig: () => void) => void) {
    const los = () => {
      this.laeuft++; let weg = false;
      const fertig = () => { if (weg) return; weg = true; clearTimeout(uhr); this.laeuft--; this.weiter(); }, uhr = setTimeout(fertig, 20000);
      laden(fertig);
    };
    const n = wichtig ? this.wartend.findIndex((w) => !w.wichtig) : -1;
    this.wartend.splice(n < 0 ? this.wartend.length : n, 0, { wichtig, los });
    this.weiter();
  }

  /** nachsehen, ob inzwischen mehr zugleich erlaubt ist (je Rundgang der Stadt aufrufen) */
  weiter() { while (this.wartend.length && this.laeuft < this.frei()) this.wartend.shift()!.los(); }
}

/** Reihenfolge der Kacheln: erst die eigene, dann nach Abstand; was hinter einem liegt, zählt als bis zu 150 m weiter weg.
 *  `gier` wie im Spiel: 0 = Norden, im Uhrzeigersinn. dx/dy vom Spieler zur Kachelmitte. */
export function rang(dx: number, dy: number, abstand: number, gier?: number): number {
  if (gier === undefined || abstand <= 0) return abstand;
  const l = Math.hypot(dx, dy) || 1, vorn = (dx * Math.sin(gier) + dy * Math.cos(gier)) / l; // 1 = genau vorn, -1 = genau hinten
  return abstand + 75 * (1 - vorn);
}

/** Ladebalken: fester Nenner je Ladevorgang, läuft nie zurück.
 *  Vorher war es „geladen / (geladen + gerade in Arbeit)": Nach zwei von zwölf Kacheln stand er bei 40 %, danach sprang er hin und her. */
export class Fortschritt {
  private hoch = 0; private von = 0;
  stand(geladen: number, gesamt: number): { anteil: number; geladen: number; gesamt: number } {
    this.von = Math.max(this.von, gesamt);
    this.hoch = Math.max(this.hoch, Math.min(this.von, geladen));
    return { anteil: this.von ? this.hoch / this.von : 0, geladen: this.hoch, gesamt: this.von };
  }
}

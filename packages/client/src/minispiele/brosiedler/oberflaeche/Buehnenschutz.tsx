/**
 * Brosiedler-Oberfläche: ein Fangnetz um die Bühne.
 *
 * Wirft die 3D-Bühne (Shader, der auf einem Gerät nicht kompiliert, ein
 * Fehler in einem Bühnenteil) oder verliert sie ihren WebGL-Kontext, soll
 * nicht das ganze Spiel schwarz werden: Kopfleiste, Tafeln, Speichern und die
 * Spielschleife laufen weiter, an Stelle der Karte steht ein ruhiges Meer. So
 * geht auch kein Spielstand verloren — gespeichert wird weiter alle 30 s.
 *
 * Nach ein paar Sekunden wird die Bühne einmal neu aufgebaut; ein einmaliger
 * Ausrutscher (Kontext kurz weg) heilt sich so von selbst.
 *
 * Ein verlorener Kontext wirft nichts — React bekommt ihn nie zu sehen, und
 * bis zum 29.11.2026 blieb die Karte dann schwarz stehen. Deshalb horcht die
 * Hülle selbst auf `webglcontextlost`: in der Einfangphase, denn das Ereignis
 * steigt nicht auf, und die Leinwand legt die Bühne erst nach dem Aufbau an.
 */

import { Component } from 'react';

import stil from './oberflaeche.module.css';

interface Zustand {
  fehler: boolean;
  versuch: number;
}

/** Höchstens so viele neue Versuche — sonst baute ein dauerhaft kaputtes Gerät die Bühne im Kreis auf. */
const VERSUCHE = 3;
const NEUAUFBAU_MS = 4000;

export class Buehnenschutz extends Component<{ children: React.ReactNode }, Zustand> {
  state: Zustand = { fehler: false, versuch: 0 };
  private uhr = 0;
  private huelle: HTMLDivElement | null = null;

  static getDerivedStateFromError(): Partial<Zustand> {
    return { fehler: true };
  }

  componentDidCatch(fehler: unknown): void {
    console.error('brosiedler: Bühne abgestürzt', fehler);
    this.neuAufbauen();
  }

  componentWillUnmount(): void {
    window.clearTimeout(this.uhr);
    this.setzeHuelle(null);
  }

  private neuAufbauen(): void {
    if (this.state.versuch >= VERSUCHE) return;
    window.clearTimeout(this.uhr);
    this.uhr = window.setTimeout(() => this.setState((z) => ({ fehler: false, versuch: z.versuch + 1 })), NEUAUFBAU_MS);
  }

  private kontextWeg = (e: Event): void => {
    // Beim Abbau gibt three den Kontext selbst frei und löst dasselbe Ereignis aus — dann ist die
    // Leinwand schon aus dem Dokument, und das ist kein Absturz.
    const ziel = e.target as Node | null;
    if (this.state.fehler || !ziel?.isConnected) return;
    console.error('brosiedler: WebGL-Kontext verloren');
    this.setState({ fehler: true });
    this.neuAufbauen();
  };

  /** Die Hülle wechselt mit jedem Versuch (`key`); die Horcher ziehen mit. */
  private setzeHuelle = (el: HTMLDivElement | null): void => {
    if (this.huelle) this.huelle.removeEventListener('webglcontextlost', this.kontextWeg, true);
    this.huelle = el;
    if (el) el.addEventListener('webglcontextlost', this.kontextWeg, true);
  };

  render(): React.ReactNode {
    if (this.state.fehler) return <div className={stil.buehnenErsatz} />;
    return (
      <div key={this.state.versuch} ref={this.setzeHuelle} style={{ position: 'absolute', inset: 0 }}>
        {this.props.children}
      </div>
    );
  }
}

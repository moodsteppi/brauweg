/**
 * Brosiedler-Oberfläche: ein Fangnetz um die Bühne.
 *
 * Wirft die 3D-Bühne (Shader, der auf einem Gerät nicht kompiliert, verlorener
 * WebGL-Kontext, ein Fehler in einem Bühnenteil), soll nicht das ganze Spiel
 * schwarz werden: Kopfleiste, Tafeln, Speichern und die Spielschleife laufen
 * weiter, an Stelle der Karte steht ein ruhiges Meer. So geht auch kein
 * Spielstand verloren — gespeichert wird weiter alle 30 s.
 *
 * Nach ein paar Sekunden wird die Bühne einmal neu aufgebaut; ein einmaliger
 * Ausrutscher (Kontext kurz weg) heilt sich so von selbst.
 */

import { Component } from 'react';

import stil from './oberflaeche.module.css';

interface Zustand {
  fehler: boolean;
  versuch: number;
}

export class Buehnenschutz extends Component<{ children: React.ReactNode }, Zustand> {
  state: Zustand = { fehler: false, versuch: 0 };
  private uhr = 0;

  static getDerivedStateFromError(): Partial<Zustand> {
    return { fehler: true };
  }

  componentDidCatch(fehler: unknown): void {
    console.error('brosiedler: Bühne abgestürzt', fehler);
    // Höchstens drei neue Versuche — sonst baute ein dauerhaft kaputtes Gerät die Bühne im Kreis auf.
    if (this.state.versuch < 3) {
      window.clearTimeout(this.uhr);
      this.uhr = window.setTimeout(() => this.setState((z) => ({ fehler: false, versuch: z.versuch + 1 })), 4000);
    }
  }

  componentWillUnmount(): void {
    window.clearTimeout(this.uhr);
  }

  render(): React.ReactNode {
    if (this.state.fehler) return <div className={stil.buehnenErsatz} />;
    return <div key={this.state.versuch} style={{ position: 'absolute', inset: 0 }}>{this.props.children}</div>;
  }
}

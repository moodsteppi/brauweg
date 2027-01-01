/**
 * Echtzeitspiele, die am Umfang hängen (Raid, Royale, Schuhkarton): Gateways anmelden und
 * jeden Upgrade abweisen, den hier niemand annimmt.
 *
 * Beides steht in EINER Funktion, weil es zusammengehört: Ein Pfad ist genau dann bekannt,
 * wenn sein Gateway läuft. Bis zum 24.12.2026 standen `/ws/raid` und `/ws/royale` fest in der
 * Liste; ohne die Spiele (Produktion) nahm niemand die Verbindung an, und sie blieb offen,
 * statt mit 404 zu enden. Außerhalb von index.ts, weil dessen Import den ganzen Server startet
 * und sich die Verdrahtung dort nicht prüfen lässt.
 */
import type { Server } from 'node:http';

import { imUmfang, type Umfang } from '../umfang.js';
import { abweisen } from './abweisen.js';
import { RaidGateway } from './raid.js';
import { RoyaleGateway } from './royale.js';
import { SchuhkartonGateway } from './schuhkarton.js';

/** Gateways, die index.ts immer anmeldet, unabhängig vom Umfang. */
const IMMER = ['/ws', '/ws/broremote', '/ws/ice', '/ws/tanks-online'];

export function umfangGatewaysAnmelden(
  server: Server,
  umfang: Umfang,
  origins: readonly string[],
  /** Ordner mit den Weltdaten von Göttingen, der erste vorhandene zählt. */
  weltOrdner: readonly string[],
): { readonly schuhkarton: SchuhkartonGateway | null } {
  const pfade = new Set(IMMER);
  // Göttingen Raid (Prototyp): nur, wo der Umfang es zulässt — ohne UMFANG (staging) an, mit der
  // Release-Liste der Produktion aus, bis `raid` dort steht. Alle Kennungen hier stehen in ECHTZEITSPIELE
  // (umfang.ts), sonst meldet der Start sie als unbekannt, obwohl sie wirken; `raid` prüft auch der Client (SpieleNeu.tsx).
  if (imUmfang(umfang, 'raid')) {
    new RaidGateway(server, origins, weltOrdner);
    pfade.add('/ws/raid');
  }
  // Göttingen Battle Royale (19.12.2026, erst nur staging): dieselbe Stadt und dieselben Weltdaten wie der Raid,
  // eigene Kennung, damit die Produktion es mit der Release-Liste getrennt freischalten kann.
  if (imUmfang(umfang, 'royale')) {
    new RoyaleGateway(server, origins, weltOrdner);
    pfade.add('/ws/royale');
  }
  // Schuhkarton (23.12.2026, erst nur staging): ein Alien jagt Menschen in der Schachtel, docs/SCHUHKARTON.md.
  let schuhkarton: SchuhkartonGateway | null = null;
  if (imUmfang(umfang, 'schuhkarton')) {
    schuhkarton = new SchuhkartonGateway(server, origins);
    pfade.add('/ws/schuhkarton');
  }
  server.on('upgrade', (anfrage, socket) => {
    if (!pfade.has(anfrage.url?.split('?')[0] ?? '')) {
      abweisen(socket, '404 Not Found', 'Connection: close');
    }
  });
  return { schuhkarton };
}

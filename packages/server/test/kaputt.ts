/**
 * Kaputte Nachrichten fuer die Gateway-Proben: was ein fremder oder fehlerhafter
 * Client an der ws-Bibliothek vorbei auf die Leitung legen kann.
 */
import assert from 'node:assert/strict';
import type { Socket } from 'node:net';

import type { WebSocket } from 'ws';

/** Bytes am Client-`ws` vorbei senden: Es wuerde solche Rahmen selbst nie bauen. */
export function rohSenden(ws: WebSocket, bytes: readonly number[]): void {
  (ws as unknown as { _socket: Socket })._socket.write(Buffer.from(bytes));
}

/** Die drei Protokollfehler, die ws als 'error' an der Verbindung meldet. `grenze` = maxPayload des Gateways. */
export const kaputteRahmen = (grenze: number): readonly (readonly [string, (ws: WebSocket) => void])[] => [
  ['ungueltiger Rahmen (Opcode 3)', (ws) => rohSenden(ws, [0x83, 0x80, 0, 0, 0, 0])],
  // Textrahmen, Maske 0, Inhalt c3 28: angefangenes Zweibyte-Zeichen ohne Fortsetzung.
  ['ungueltiges UTF-8', (ws) => rohSenden(ws, [0x81, 0x82, 0, 0, 0, 0, 0xc3, 0x28])],
  ['zu grosse Nachricht', (ws) => ws.send('x'.repeat(grenze + 1))],
];

export function geoeffnet(ws: WebSocket): Promise<void> {
  return new Promise((fertig, fehler) => {
    ws.once('open', () => fertig());
    ws.once('error', fehler);
  });
}

/** Wartet, bis der Server die Verbindung geschlossen hat. */
export async function geschlossen(ws: WebSocket, fristMs = 5000): Promise<void> {
  if (ws.readyState === ws.CLOSED) return;
  await new Promise<void>((fertig, fehler) => {
    const frist = setTimeout(() => fehler(new Error('Server hat die Verbindung nicht geschlossen')), fristMs);
    ws.once('close', () => { clearTimeout(frist); fertig(); });
  });
}

/**
 * Was im Betrieb den Prozess beendet haette. Noetig, weil `node:test` unbehandelte Fehler selbst
 * abfaengt: Gehoeren sie zum Aufbau statt zur laufenden Probe, gibt es nur einen Hinweis, und die
 * Probe bleibt gruen (so gesehen auf dem Stand ohne 'error'-Zuhoerer).
 */
const abstuerze: string[] = [];
process.on('uncaughtException', (fehler) => abstuerze.push(String(fehler)));
process.on('unhandledRejection', (grund) => abstuerze.push(String(grund)));

export function keinAbsturz(): void {
  assert.deepEqual(abstuerze.splice(0), [], 'dieser Fehler haette den ganzen Server beendet');
}

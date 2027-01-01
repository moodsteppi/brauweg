import type { Duplex } from 'node:stream';

/**
 * Einen Upgrade ablehnen, bevor es ein ws gibt. Node nimmt dem Socket beim Upgrade seinen eigenen
 * 'error'-Zuhörer ab: Ohne den hier träfe ein Verbindungsfehler nach der Absage den ganzen Prozess
 * statt nur diese Leitung. Angenommene Sockets versorgt ws selbst.
 */
export function abweisen(socket: Duplex, status: string, ...kopfzeilen: readonly string[]): void {
  socket.on('error', () => socket.destroy());
  socket.end([`HTTP/1.1 ${status}`, ...kopfzeilen, '', ''].join('\r\n'));
}

import type { Duplex } from 'node:stream';

/**
 * Einen Upgrade ablehnen, bevor es ein ws gibt. Der Socket bekommt dabei seinen eigenen
 * Fehler-Zuhörer; angenommene Sockets versorgt ws selbst.
 */
export function abweisen(socket: Duplex, status: string, ...kopfzeilen: readonly string[]): void {
  socket.on('error', () => socket.destroy());
  socket.end([`HTTP/1.1 ${status}`, ...kopfzeilen, '', ''].join('\r\n'));
}

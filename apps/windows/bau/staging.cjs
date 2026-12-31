'use strict';

/**
 * Bauplan der Staging-Fassung: `npx electron-builder --win nsis --config bau/staging.cjs`.
 *
 * Dieselbe Hülle, nur ein anderer Kanal (src/regeln.cjs). Eigener Name,
 * eigene App-Kennung, eigenes Link-Schema und eigener Update-Ordner — so
 * steht sie neben der echten Fassung, holt nie deren Updates und lädt ohne
 * Startparameter staging. Der Download auf staging zeigt hierher
 * (client/src/pc-client.ts).
 */
const basis = require('../package.json').build;

module.exports = {
  ...basis,
  appId: 'de.broweggames.pc.staging',
  productName: 'BroweGGames Staging',
  artifactName: 'BroweGGames-Staging-Setup.${ext}',
  // Eigener Paketname: Daraus macht electron-builder den Installationsordner
  // (%LOCALAPPDATA%/Programs/<name>). Mit dem gemeinsamen Namen landeten
  // beide Fassungen im selben Ordner und überschrieben sich (gesehen beim
  // ersten Test am 09.12.2026).
  extraMetadata: { name: 'broweggames-pc-staging', brauwegKanal: 'staging' },
  nsis: { ...basis.nsis, shortcutName: 'BroweGGames Staging' },
  protocols: [{ name: 'BroweGGames Staging', schemes: ['broweggames-staging'] }],
  publish: [{ provider: 'generic', url: 'https://github.com/moodsteppi/brauweg/releases/download/pc-staging/' }],
};

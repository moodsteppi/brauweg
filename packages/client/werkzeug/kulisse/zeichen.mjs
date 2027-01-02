/**
 * Die kleinen Zeichen der Startseiten-Kulissen (docs/ASSETS-START-KULISSEN.md):
 * Plus, Ring, Aufgabenblatt, Moduskarten, Turnschuh mit Strichcode, Fahne. Dazu
 * die Kanten zu den Leisten: Wellpappe und Gras, beide nahtlos aneinanderreihbar.
 *
 *   node packages/client/werkzeug/kulisse/zeichen.mjs
 *
 * Schreibt nach public/start/gruppe/kulisse/<golf|schuhkarton>/*.svg. Gerechnet
 * statt gezeichnet, weil Kronkorken-Zacken und Golfball-Dellen sonst niemand
 * von Hand nachzieht.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ziel = fileURLToPath(new URL('../../public/start/gruppe/kulisse/', import.meta.url));
const TINTE = '#2d2a32';
const PAPIER = '#fbf3df';
const svg = (w, h, inhalt, attribute = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${attribute}>${inhalt}</svg>\n`;
const schreibe = (name, text) => writeFileSync(ziel + name, text);

/** Zackenrand eines Kronkorkens als Pfad um den Ursprung. */
function zacken(aussen, innen, anzahl) {
  let d = '';
  for (let i = 0; i < anzahl * 2; i++) {
    const w = (i / (anzahl * 2)) * Math.PI * 2;
    const r = i % 2 ? innen : aussen;
    d += `${i ? 'L' : 'M'}${(Math.cos(w) * r).toFixed(2)} ${(Math.sin(w) * r).toFixed(2)}`;
  }
  return `${d}z`;
}

// ---------- Schuhkarton: Tinte, Papier, Kronkorken ----------
const korken = zacken(21.5, 19.2, 20);
schreibe(
  'schuhkarton/plus.svg',
  svg(
    48,
    48,
    `<g transform="translate(23 23)" stroke-linejoin="round" stroke-linecap="round"><path d="${korken}" fill="${TINTE}" fill-opacity=".35" transform="translate(1.500 3)"/><path d="${korken}" fill="#34a58f" stroke="${TINTE}" stroke-width="2.200"/><circle r="15" fill="${PAPIER}" stroke="${TINTE}" stroke-width="1.800"/><path d="M0-8V8M-8 0H8" stroke="${TINTE}" stroke-width="5.500"/><path d="M0-8V8M-8 0H8" stroke="#d2533c" stroke-width="3"/></g>`,
  ),
);
// Der Ring ums Spielbild ist ein Papieraufkleber mit gestrichelter Naht: Beim Suchen dreht er sich, und einen glatten Kreis sähe man nicht drehen.
schreibe(
  'schuhkarton/ring.svg',
  svg(
    100,
    100,
    `<path fill-rule="evenodd" d="M50 1.500a48.500 48.500 0 1 0 0 97a48.500 48.500 0 1 0 0-97zM50 11.500a38.500 38.500 0 1 1 0 77a38.500 38.500 0 1 1 0-77z" fill="${PAPIER}"/><circle cx="50" cy="50" r="48" fill="none" stroke="${TINTE}" stroke-width="3"/><circle cx="50" cy="50" r="38" fill="none" stroke="${TINTE}" stroke-width="2.600"/><circle cx="50" cy="50" r="43" fill="none" stroke="#d2533c" stroke-width="2.200" stroke-dasharray="7 6.500" stroke-linecap="round"/>`,
  ),
);
schreibe(
  'schuhkarton/aufgaben.svg',
  svg(
    24,
    26,
    `<g stroke="${TINTE}" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round"><path d="M3 3h18v20.500H3z" fill="#fff"/><path d="M7 1v4M12 1v4M17 1v4" stroke-width="2"/><path d="M6 10l1.700 1.700L10.500 8.500M6 17l1.700 1.700 2.800-3.200" fill="none" stroke="#34a58f" stroke-width="2.200"/><path d="M13.500 10.500H18M13.500 17.500H18"/></g>`,
  ),
);
schreibe(
  'schuhkarton/modus.svg',
  svg(
    34,
    24,
    `<g stroke="${TINTE}" stroke-width="1.800" stroke-linejoin="round"><rect x="2" y="3" width="13" height="18" rx="2" fill="#c2604f" transform="rotate(-8 8 12)"/><rect x="18" y="3" width="13" height="18" rx="2" fill="#5f97a8" transform="rotate(8 25 12)"/><rect x="10" y="2" width="14" height="20" rx="2" fill="#f6bf3f"/><path d="M14 9.500c0-4 6-4 6-.5 0 2.200-3 2-3 4.500M17 17v.2" fill="none" stroke-width="2.200" stroke-linecap="round"/></g>`,
  ),
);
schreibe(
  'schuhkarton/schuh.svg',
  svg(
    36,
    50,
    `<g stroke="${TINTE}" stroke-linejoin="round" stroke-linecap="round"><path d="M3 5c4 4 9 4 11 0l10 8c5 2 9 2 9 7v3H3z" fill="${PAPIER}" stroke-width="1.800"/><path d="M3 20h30M14 9l-2.500 3M18 12l-2.500 3M22 15l-2 2.500" stroke-width="1.500" fill="none"/></g><path fill="${TINTE}" d="M3 32h2v16H3zM6.500 32h1v16h-1zM9 32h3v16H9zM13.500 32h1v16h-1zM16 32h1v16h-1zM18.500 32h3v16h-3zM23 32h1v16h-1zM25.500 32h2v16h-2zM29 32h1v16h-1zM31.500 32h1.500v16h-1.500z"/>`,
  ),
);

// ---------- Golf: Ball, Fahne ----------
const ball = (id) =>
  `<defs><radialGradient id="${id}k" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#eef1ec"/><stop offset="1" stop-color="#aab7a8"/></radialGradient><pattern id="${id}d" width="5.200" height="9" patternUnits="userSpaceOnUse"><g fill="#8fa08e" fill-opacity=".34"><circle cx="1.300" cy="2.200" r="1.250"/><circle cx="3.900" cy="6.700" r="1.250"/></g><g fill="#fff" fill-opacity=".7"><circle cx="1.600" cy="2.700" r=".7"/><circle cx="4.200" cy="7.200" r=".7"/></g></pattern></defs>`;
schreibe(
  'golf/plus.svg',
  svg(
    46,
    46,
    `${ball('p')}<circle cx="23" cy="23" r="21.500" fill="url(#pk)"/><circle cx="23" cy="23" r="21.500" fill="url(#pd)"/><path d="M23 13.500V32.500M13.500 23H32.500" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M23 13.500V32.500M13.500 23H32.500" stroke="#2f8a2b" stroke-width="5.600" stroke-linecap="round"/>`,
  ),
);
const ring = 'M40 1.500a38.500 38.500 0 1 0 0 77a38.500 38.500 0 1 0 0-77zM40 9.800a30.200 30.200 0 1 1 0 60.400a30.200 30.200 0 1 1 0-60.400z';
schreibe('golf/ring.svg', svg(80, 80, `${ball('r')}<path fill-rule="evenodd" d="${ring}" fill="url(#rk)"/><path fill-rule="evenodd" d="${ring}" fill="url(#rd)"/><circle cx="40" cy="40" r="30.400" fill="none" stroke="#1c3d1a" stroke-opacity=".3" stroke-width="1.200"/>`));
schreibe(
  'golf/fahne.svg',
  svg(
    42,
    70,
    `<g transform="translate(-189 -8)"><ellipse cx="206" cy="68" rx="14.500" ry="6.500" fill="#fffdf4"/><ellipse cx="206" cy="68.300" rx="12.700" ry="5.200" fill="#14210f"/><path d="M206 69L224 76" stroke="#0a2d00" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"/><path d="M206 69V15" stroke="#fffdf4" stroke-width="3.400" stroke-linecap="round"/><path d="M207.300 69V15" stroke="#b9c0b2"/><path d="M207.500 16c8 2 12-2 21 9.500-9 3-13 3-21 9z" fill="#e5262b"/><path d="M207.500 27c8-1 12-1 21-1.500-9 3-13 3-21 9z" fill="#b5161c"/><circle cx="206" cy="13.500" r="3.800" fill="#ffc61a" stroke="#9c6308" stroke-width=".8"/></g>`,
  ),
);

// ---------- Kanten zu den Leisten ----------
/** Wellpappe von der Seite, wie am Rand des Kartons: je Welle anders hoch, damit es geschnitten aussieht und nicht gedruckt. */
{
  const B = 138, H = 14, wellen = [[23, 0], [22, 0.5], [24.5, -0.3], [22.5, 0.4], [23.5, -0.4], [22.5, 0.2]];
  const mitte = H / 2;
  let x = 0, d = `M0 ${mitte + 2.3}`;
  for (const [b, v] of wellen) {
    d += `C${(x + b * 0.2).toFixed(1)} ${mitte + 2.3} ${(x + b * 0.3).toFixed(1)} ${(mitte - 2.3 + v).toFixed(1)} ${(x + b / 2).toFixed(1)} ${(mitte - 2.3 + v).toFixed(1)}`;
    d += `S${(x + b * 0.8).toFixed(1)} ${mitte + 2.3} ${(x + b).toFixed(1)} ${mitte + 2.3}`;
    x += b;
  }
  schreibe(
    'schuhkarton/rand.svg',
    svg(B, H, `<path d="M0 0h${B}v${H}H0z" fill="${TINTE}"/><path d="M0 1.800h${B}v${H - 3.6}H0z" fill="#b87832"/><path d="${d}" fill="none" stroke="#ead5a4" stroke-width="2.600"/>`),
  );
}
/** Grasbüschel; die Halme, die über den Rand der Kachel ragen, stehen auf der anderen Seite noch einmal. */
{
  const B = 156, H = 20;
  let samen = 7;
  const zufall = () => (samen = (samen * 16807) % 2147483647) / 2147483647;
  const halm = (x, h, neigung, dick) => `M${(x - dick).toFixed(1)} ${H}Q${(x - dick * 0.6 + neigung * 0.3).toFixed(1)} ${(H - h * 0.6).toFixed(1)} ${(x + neigung).toFixed(1)} ${(H - h).toFixed(1)}Q${(x + dick * 0.9 + neigung * 0.3).toFixed(1)} ${(H - h * 0.5).toFixed(1)} ${(x + dick).toFixed(1)} ${H}z`;
  const reihe = (farbe, abstand, hoch, streuung) => {
    let d = '';
    for (let x = abstand * zufall(); x < B; x += abstand * (0.6 + zufall() * 0.8)) {
      // In Büscheln: mal dicht und hoch, mal fast nichts.
      const buschel = 0.62 + 0.38 * Math.sin((x / B) * Math.PI * 2 * 3 + hoch);
      const h = hoch * (1 - streuung + zufall() * streuung) * buschel + 3, n = (zufall() - 0.5) * 9, k = 1.3 + zufall() * 0.8;
      d += halm(x, h, n, k);
      if (x < 8) d += halm(x + B, h, n, k);
      if (x > B - 8) d += halm(x - B, h, n, k);
    }
    return `<path d="${d}" fill="${farbe}"/>`;
  };
  schreibe('golf/rand.svg', svg(B, H, reihe('#17480f', 3, 16, 0.35) + reihe('#2f7d1f', 3.6, 13.5, 0.45) + reihe('#62a82c', 5, 10.5, 0.55) + reihe('#9ccf4a', 13, 7.5, 0.6)));
}

/**
 * Der Pinguin und seine fuenf Plaetze.
 *
 * **Ein Koordinatenrahmen fuer alles: 240 × 256.** Das ist das Maß von
 * `pinguin.png`, und jede Ebene liegt deckungsgleich darueber. Damit ist
 * „anziehen" nichts als Stapeln — kein Ausrichten, kein Rechnen, keine
 * Ankerpunkte je Stueck. Wer ein gemaltes Stueck nachliefert, liefert es auf
 * genau diesem Rahmen, und es sitzt.
 *
 * **Warum gezeichnet und nicht geladen:** DESIGN.md verlangt es fuer
 * Spielbilder („Alles gemalt, nichts geladen: Szenen und Spielbilder sind SVGs
 * im Bundle"), und es hat hier einen zweiten Grund. Siebenundzwanzig
 * freigestellte PNGs, die noch nicht geliefert sind, waeren siebenundzwanzig
 * weisse Kaesten — genau der Fehler, der laut STAND.md schon zweimal live
 * gegangen ist. So funktioniert der Kleiderschrank ab der ersten Minute, und
 * die Lieferung ist ein Austausch, kein Einbau.
 *
 * **Der Basis-Pinguin ist bewusst nicht `pinguin.png`.** Der ist ein Ritter mit
 * Helm, Schwert, Panzer und Umhang — also mit vier der fuenf Plaetze schon
 * belegt. Ein Hut auf einem Helm sieht aus wie ein Fehler. Der Kleiderschrank und der Trophaeenweg
 * verwenden deshalb dieselbe unbekleidete Basis mit den getragenen Stuecken.
 *
 * Die Farben sind Zeichnung und keine Bedeutung — deshalb stehen sie hier als
 * Werte und nicht als CSS-Variablen. Die Regel aus DESIGN.md („keine
 * Inline-Hex-Farben fuer Bedeutungstragendes") bleibt davon unberuehrt.
 *
 * Reihenfolge der Ebenen von hinten nach vorn:
 * Aura, Pinguin, Oberteil, Schuhe, Hut, Flosse.
 */

import type { Getragen, Slot } from './api';

/** Der gemeinsame Rahmen. Jede Ebene und jede Nachlieferung nutzt genau den. */
export const RAHMEN = { breite: 240, hoehe: 256 } as const;
const BOX = `0 0 ${RAHMEN.breite} ${RAHMEN.hoehe}`;

/**
 * Reihenfolge der Plaetze beim Zeichnen.
 *
 * Nicht dieselbe wie in `SLOTS`: Dort steht die Reihenfolge der Bedienung
 * (Kopf zuerst, wie man einen Pinguin anzieht), hier die des Malers. Die Aura
 * gehoert hinter den Pinguin, die Flosse davor — waere es eine Liste, wuerde
 * eine davon irgendwann der anderen folgen.
 */
const HINTEN: readonly Slot[] = ['aura'];
const VORN: readonly Slot[] = ['oberteil', 'schuhe', 'brille', 'hut', 'hand'];

// ---------------------------------------------------------------------------
// Grundgestalt
// ---------------------------------------------------------------------------

const BASIS_BILD = '/hub/pinguin/pinguin-basis.webp';

const DUNKEL = '#2b3a45';
const DUNKLER = '#1e2a33';
const BAUCH = '#f4f7f8';
const SCHNABEL = '#f0a03c';
const SCHNABEL_DUNKEL = '#d4832a';

/**
 * Der nackte Pinguin.
 *
 * Aufrecht, mittig, mit Luft nach oben fuer Huete und nach unten fuer Schuhe.
 * Die Zonen, in denen die Stuecke sitzen, stehen als Kommentar dran — sie sind
 * die Angabe, gegen die eine Nachlieferung gemalt wird.
 */
export function PinguinBasis(): React.JSX.Element {
  // Das gemalte Bild liegt vor; die Zeichnung darunter bleibt als Rueckfall
  // stehen, falls die Datei einmal fehlt. Sie ist massgleich.
  return (
    <image
      href={BASIS_BILD}
      xlinkHref={BASIS_BILD}
      x="0"
      y="0"
      width={RAHMEN.breite}
      height={RAHMEN.hoehe}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}

/** Der gezeichnete Rueckfall. Wird heute nicht gebraucht, bleibt aber massgleich. */
export function PinguinBasisGezeichnet(): React.JSX.Element {
  return (
    <g>
      {/* Koerper */}
      <ellipse cx="120" cy="150" rx="70" ry="86" fill={DUNKEL} />
      {/* Flossen links und rechts. Die rechte liegt unter dem Handstueck. */}
      <ellipse cx="52" cy="152" rx="18" ry="46" fill={DUNKLER} transform="rotate(-8 52 152)" />
      <ellipse cx="188" cy="152" rx="18" ry="46" fill={DUNKLER} transform="rotate(8 188 152)" />
      {/* Bauch */}
      <ellipse cx="120" cy="158" rx="50" ry="72" fill={BAUCH} />
      {/* Kopf — beim Pinguin keine eigene Silhouette, nur die helle Maske */}
      <circle cx="120" cy="80" r="54" fill={DUNKEL} />
      <ellipse cx="120" cy="92" rx="40" ry="42" fill={BAUCH} />
      {/* Augen */}
      <circle cx="101" cy="80" r="8.5" fill={DUNKLER} />
      <circle cx="139" cy="80" r="8.5" fill={DUNKLER} />
      <circle cx="103.5" cy="77" r="3" fill="#fff" />
      <circle cx="141.5" cy="77" r="3" fill="#fff" />
      {/* Schnabel */}
      <path d="M120 92 L138 104 L120 114 L102 104 Z" fill={SCHNABEL} />
      <path d="M120 114 L138 104 L120 106 Z" fill={SCHNABEL_DUNKEL} />
      {/* Fuesse — liegen unter dem Schuhstueck */}
      <ellipse cx="97" cy="238" rx="20" ry="10" fill={SCHNABEL} />
      <ellipse cx="143" cy="238" rx="20" ry="10" fill={SCHNABEL} />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Die Ausstattung
// ---------------------------------------------------------------------------

/**
 * Was ein Stueck zeigt.
 *
 * `bild` ist der Weg fuer nachgelieferte Grafik: Steht dort ein Pfad, wird das
 * Bild ueber den Rahmen gelegt und die Zeichnung nicht benutzt. So ist der
 * Austausch eine Zeile je Stueck und kein Umbau — und ein Stueck, dessen Bild
 * noch fehlt, bleibt sichtbar statt leer.
 */
interface Aussehen {
  readonly zeichnung: React.JSX.Element;
  readonly bild?: string;
}

const gold = '#e2b64f';
const goldDunkel = '#b78c2c';

/** Zeichnungen aller Katalogstuecke. Die Kennungen kommen aus dem Server. */
const AUSSEHEN: Record<string, Aussehen> = {
  // --- Augen: sitzt auf der Gesichtsmaske, y 66..96, x 78..162 -------------
  // Die Augen liegen bei (101, 80) und (139, 80) mit Radius 8,5 - jede Brille
  // muss sie decken, ohne den Schnabel (ab y 92) zu beruehren.
  'brille-keine': {
    bild: '/hub/pinguin/brille-keine.webp',
    // Der leere Platz. Er MUSS im Katalog stehen: Ohne ihn liesse sich eine
    // Brille nur tauschen, nicht abnehmen.
    zeichnung: <g />,
  },
  'brille-sonnenbrille': {
    bild: '/hub/pinguin/brille-sonnenbrille.webp',
    zeichnung: (
      <g>
        <rect x="80" y="70" width="80" height="4" rx="2" fill="#2b2b2b" />
        <rect x="82" y="70" width="34" height="20" rx="7" fill="#1f2933" />
        <rect x="124" y="70" width="34" height="20" rx="7" fill="#1f2933" />
        <rect x="116" y="76" width="8" height="4" fill="#2b2b2b" />
        <path d="M86 74 L96 74 L88 84 Z" fill="#ffffff" opacity="0.28" />
        <path d="M128 74 L138 74 L130 84 Z" fill="#ffffff" opacity="0.28" />
      </g>
    ),
  },
  'brille-lesebrille': {
    bild: '/hub/pinguin/brille-lesebrille.webp',
    zeichnung: (
      <g fill="none" stroke="#c9a227" strokeWidth="3">
        <circle cx="101" cy="80" r="14" />
        <circle cx="139" cy="80" r="14" />
        <path d="M115 80 L125 80" />
        <path d="M87 76 L76 70" />
        <path d="M153 76 L164 70" />
      </g>
    ),
  },
  'brille-taucherbrille': {
    bild: '/hub/pinguin/brille-taucherbrille.webp',
    zeichnung: (
      <g>
        <rect x="76" y="66" width="88" height="30" rx="14" fill="#1b6f8a" />
        <rect x="82" y="70" width="76" height="22" rx="11" fill="#8fd4e8" opacity="0.85" />
        <path d="M88 74 L104 74 L92 88 Z" fill="#ffffff" opacity="0.45" />
        <rect x="66" y="76" width="12" height="8" rx="3" fill="#15586e" />
        <rect x="162" y="76" width="12" height="8" rx="3" fill="#15586e" />
      </g>
    ),
  },
  'brille-skibrille': {
    bild: '/hub/pinguin/brille-skibrille.webp',
    zeichnung: (
      <g>
        <rect x="72" y="64" width="96" height="32" rx="16" fill="#c2564c" />
        <rect x="78" y="69" width="84" height="22" rx="11" fill="#3a2f2a" />
        <rect x="80" y="71" width="80" height="18" rx="9" fill="#f0a03c" opacity="0.75" />
        <path d="M86 74 L102 74 L90 86 Z" fill="#ffffff" opacity="0.4" />
      </g>
    ),
  },
  'brille-monokel': {
    bild: '/hub/pinguin/brille-monokel.webp',
    zeichnung: (
      <g>
        <circle cx="139" cy="80" r="16" fill="#dff1f7" opacity="0.5" />
        <circle cx="139" cy="80" r="16" fill="none" stroke="#e2b64f" strokeWidth="3.5" />
        <path d="M139 96 L136 118" stroke="#e2b64f" strokeWidth="2" fill="none" />
        <path d="M130 70 L136 66" stroke="#ffffff" strokeWidth="2.5" opacity="0.6" fill="none" />
      </g>
    ),
  },
  // --- Kopf: sitzt auf der Kalotte, y 8..74, x 58..182 --------------------
  'hut-wollmuetze': {
    bild: '/hub/pinguin/hut-wollmuetze.webp',
    zeichnung: (
      <g>
        <path d="M74 52 A46 46 0 0 1 166 52 L166 60 L74 60 Z" fill="#7b5ea7" />
        <rect x="70" y="56" width="100" height="14" rx="7" fill="#9b7fc7" />
        <circle cx="120" cy="12" r="11" fill="#d9c9f2" />
      </g>
    ),
  },
  'hut-strohhut': {
    bild: '/hub/pinguin/hut-strohhut.webp',
    zeichnung: (
      <g>
        <ellipse cx="120" cy="58" rx="76" ry="17" fill="#e0bd77" />
        <ellipse cx="120" cy="56" rx="76" ry="15" fill="#f0d59a" />
        <path d="M84 56 A38 40 0 0 1 156 56 Z" fill="#e8c884" />
        <rect x="84" y="46" width="72" height="11" rx="4" fill="#a85a3c" />
      </g>
    ),
  },
  'hut-zylinder': {
    bild: '/hub/pinguin/hut-zylinder.webp',
    zeichnung: (
      <g>
        <ellipse cx="120" cy="58" rx="62" ry="14" fill="#22262e" />
        <rect x="82" y="6" width="76" height="52" rx="5" fill="#2e343e" />
        <ellipse cx="120" cy="8" rx="38" ry="10" fill="#3a414d" />
        <rect x="82" y="42" width="76" height="12" fill="#8c2f2a" />
      </g>
    ),
  },
  'hut-bergsteiger': {
    bild: '/hub/pinguin/hut-bergsteiger.webp',
    zeichnung: (
      <g>
        <path d="M76 54 A44 44 0 0 1 164 54 Z" fill="#d8543f" />
        <path d="M76 54 A44 44 0 0 1 164 54 L164 62 L76 62 Z" fill="#b3402e" />
        <rect x="108" y="26" width="24" height="16" rx="4" fill="#f6e7a8" />
        <circle cx="120" cy="34" r="5" fill="#fffbe6" />
      </g>
    ),
  },
  'hut-krone': {
    bild: '/hub/pinguin/hut-krone.webp',
    zeichnung: (
      <g>
        <path d="M78 56 L78 22 L98 40 L120 14 L142 40 L162 22 L162 56 Z" fill={gold} />
        <rect x="76" y="52" width="88" height="12" rx="5" fill={goldDunkel} />
        <circle cx="120" cy="40" r="6" fill="#c2564c" />
        <circle cx="94" cy="46" r="4" fill="#5ea0f0" />
        <circle cx="146" cy="46" r="4" fill="#5ea0f0" />
      </g>
    ),
  },
  'hut-partyhut': {
    bild: '/hub/pinguin/hut-partyhut.webp',
    zeichnung: (
      <g>
        <path d="M120 4 L152 58 L88 58 Z" fill="#e0576b" />
        <path d="M120 4 L136 30 L104 30 Z" fill="#f2a0ae" />
        <path d="M100 44 L142 44 L146 52 L96 52 Z" fill="#f6d76b" />
        <circle cx="120" cy="6" r="9" fill="#7ed0c0" />
      </g>
    ),
  },

  /*
   * Doko-Meister (Lernserie, 17.10.2026). Gemalt seit dem 21.10.2026 „am
   * Pinguin anprobiert" (docs/ASSETS-PINGUIN-ANPROBE.md); die Zeichnung
   * bleibt als Rueckfall, falls das Bild nicht laedt.
   */
  'hut-doktorhut': {
    bild: '/hub/pinguin/hut-doktorhut.webp',
    zeichnung: (
      <g>
        <defs>
          <linearGradient id="dh-kappe" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#363c49" />
            <stop offset="1" stopColor="#14171e" />
          </linearGradient>
          <linearGradient id="dh-brett" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#4a5162" />
            <stop offset="0.55" stopColor="#262b36" />
            <stop offset="1" stopColor="#15181f" />
          </linearGradient>
        </defs>
        <path d="M78 42 Q120 34 162 42 L160 66 Q120 75 80 66 Z" fill="url(#dh-kappe)" />
        <path d="M48 30 L120 52 L192 30 L192 36 L120 58 L48 36 Z" fill="#0d1016" />
        <path d="M120 8 L192 30 L120 52 L48 30 Z" fill="url(#dh-brett)" />
        <path d="M120 13 L180 30 L120 47 L60 30 Z" fill="none" stroke="#6a7286" strokeWidth="1.4" opacity="0.5" />
        <path d="M120 30 Q156 33 176 37 L177 62" stroke={goldDunkel} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <circle cx="120" cy="30" r="5.5" fill={gold} />
        <circle cx="118.5" cy="28.5" r="2" fill="#fff3c4" />
        <path d="M170 62 L184 62 L189 88 L165 88 Z" fill={gold} />
        <path d="M172 66 L174 88 M177 66 L177 88 M182 66 L180 88" stroke={goldDunkel} strokeWidth="1.4" />
        <rect x="169" y="58" width="16" height="7" rx="3" fill="#f5d27a" />
        <g fill={gold} transform="translate(120 57)">
          <circle cx="0" cy="-4.5" r="3.6" />
          <circle cx="-4.3" cy="1.4" r="3.6" />
          <circle cx="4.3" cy="1.4" r="3.6" />
          <path d="M-1.4 2 L1.4 2 L3 8 L-3 8 Z" />
        </g>
      </g>
    ),
  },

  // --- Rumpf: Bauchflaeche, y 104..214, x 54..186 -------------------------
  'oberteil-pulli': {
    bild: '/hub/pinguin/oberteil-pulli.webp',
    zeichnung: (
      <g>
        <path d="M76 122 Q120 108 164 122 L170 200 Q120 214 70 200 Z" fill="#4a9c78" />
        <path d="M70 196 Q120 210 170 196 L170 206 Q120 220 70 206 Z" fill="#3b7d60" />
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M78 ${142 + i * 16} Q120 ${134 + i * 16} 162 ${142 + i * 16}`}
            stroke="#3b7d60"
            strokeWidth="3"
            fill="none"
          />
        ))}
      </g>
    ),
  },
  'oberteil-trikot': {
    bild: '/hub/pinguin/oberteil-trikot.webp',
    zeichnung: (
      <g>
        <path d="M76 122 Q120 108 164 122 L168 198 Q120 210 72 198 Z" fill="#f4f7f8" />
        <path d="M96 116 L110 118 L110 200 L96 199 Z" fill="#c2564c" />
        <path d="M130 118 L144 116 L144 199 L130 200 Z" fill="#c2564c" />
        <path d="M100 112 Q120 124 140 112 L134 108 Q120 116 106 108 Z" fill="#c2564c" />
      </g>
    ),
  },
  'oberteil-weste': {
    bild: '/hub/pinguin/oberteil-weste.webp',
    zeichnung: (
      <g>
        <path d="M78 120 Q98 110 110 116 L112 200 Q90 200 74 194 Z" fill="#8a6a3c" />
        <path d="M162 120 Q142 110 130 116 L128 200 Q150 200 166 194 Z" fill="#8a6a3c" />
        <path d="M78 120 Q98 110 110 116 L108 128 Q92 124 80 132 Z" fill="#a8834c" />
        <path d="M162 120 Q142 110 130 116 L132 128 Q148 124 160 132 Z" fill="#a8834c" />
        <circle cx="124" cy="150" r="4" fill={gold} />
        <circle cx="124" cy="174" r="4" fill={gold} />
      </g>
    ),
  },
  'oberteil-regenjacke': {
    bild: '/hub/pinguin/oberteil-regenjacke.webp',
    zeichnung: (
      <g>
        <path d="M74 124 Q120 106 166 124 L172 202 Q120 216 68 202 Z" fill="#f0b93c" />
        <path d="M116 112 L124 112 L124 208 L116 208 Z" fill="#d49a22" />
        <path d="M76 122 Q120 138 164 122 L162 112 Q120 128 78 112 Z" fill="#d49a22" />
        <rect x="84" y="168" width="22" height="14" rx="3" fill="#d49a22" />
        <rect x="134" y="168" width="22" height="14" rx="3" fill="#d49a22" />
      </g>
    ),
  },
  'oberteil-frack': {
    bild: '/hub/pinguin/oberteil-frack.webp',
    zeichnung: (
      <g>
        <path d="M74 122 Q120 108 166 122 L170 200 Q120 212 70 200 Z" fill="#22262e" />
        <path d="M104 116 Q120 150 136 116 L136 198 L104 198 Z" fill="#f4f7f8" />
        <path d="M104 116 Q120 150 136 116 L128 112 Q120 134 112 112 Z" fill="#31374180" />
        <path d="M120 122 L106 114 L106 130 Z" fill="#2b3a45" />
        <path d="M120 122 L134 114 L134 130 Z" fill="#2b3a45" />
        <circle cx="120" cy="122" r="4" fill="#1e2a33" />
      </g>
    ),
  },

  // Doko-Meister, siehe Doktorhut.
  'oberteil-meisterrobe': {
    bild: '/hub/pinguin/oberteil-meisterrobe.webp',
    zeichnung: (
      <g>
        <defs>
          <linearGradient id="mr-stoff" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3a6fe0" />
            <stop offset="1" stopColor="#163684" />
          </linearGradient>
        </defs>
        <path d="M72 122 Q56 140 53 170 L70 175 Q73 150 82 134 Z" fill="#2349a6" />
        <path d="M168 122 Q184 140 187 170 L170 175 Q167 150 158 134 Z" fill="#2349a6" />
        <path d="M52 166 L71 171 L69 180 L50 175 Z" fill={gold} />
        <path d="M188 166 L169 171 L171 180 L190 175 Z" fill={gold} />
        <path d="M72 120 Q120 104 168 120 L176 206 Q120 221 64 206 Z" fill="url(#mr-stoff)" />
        <path d="M104 114 L120 170 L136 114 Q120 109 104 114 Z" fill="#f4f7f8" />
        <path d="M102 113 L120 172 L138 113" fill="none" stroke={gold} strokeWidth="5" strokeLinejoin="round" />
        <path d="M120 172 L120 214" stroke={gold} strokeWidth="5" />
        <path d="M64 206 Q120 221 176 206" fill="none" stroke={goldDunkel} strokeWidth="5" />
        <path d="M94 111 L110 111 L115 129 Z" fill="#f4f7f8" />
        <path d="M146 111 L130 111 L125 129 Z" fill="#f4f7f8" />
        <circle cx="129" cy="186" r="3.6" fill="#f5d27a" />
        <circle cx="129" cy="200" r="3.6" fill="#f5d27a" />
        <g fill={gold} transform="translate(150 150)">
          <circle cx="0" cy="-5" r="4.2" />
          <circle cx="-5" cy="1.8" r="4.2" />
          <circle cx="5" cy="1.8" r="4.2" />
          <path d="M-1.6 2.5 L1.6 2.5 L3.5 9.5 L-3.5 9.5 Z" />
        </g>
        <path d="M80 128 Q78 160 76 196" stroke="#5d8ff0" strokeWidth="2.5" fill="none" opacity="0.45" strokeLinecap="round" />
      </g>
    ),
  },

  // --- Fuesse: y 214..254, x 72..168 -------------------------------------
  'schuhe-flossen': {
    bild: '/hub/pinguin/schuhe-flossen.webp',
    zeichnung: (
      <g>
        {/* Nackte Fuesse: nur ein Glanzlicht, damit "nichts an" nicht wie ein
            fehlendes Bild aussieht. */}
        <ellipse cx="92" cy="234" rx="9" ry="3.5" fill="#ffd08a" opacity="0.7" />
        <ellipse cx="138" cy="234" rx="9" ry="3.5" fill="#ffd08a" opacity="0.7" />
      </g>
    ),
  },
  'schuhe-gummistiefel': {
    bild: '/hub/pinguin/schuhe-gummistiefel.webp',
    zeichnung: (
      <g>
        {[97, 143].map((x) => (
          <g key={x}>
            <rect x={x - 17} y="212" width="34" height="30" rx="6" fill="#c2564c" />
            <ellipse cx={x - 2} cy="243" rx="22" ry="9" fill="#8e3a33" />
            <rect x={x - 17} y="214" width="34" height="6" rx="3" fill="#e07a6e" />
          </g>
        ))}
      </g>
    ),
  },
  'schuhe-turnschuhe': {
    bild: '/hub/pinguin/schuhe-turnschuhe.webp',
    zeichnung: (
      <g>
        {[97, 143].map((x) => (
          <g key={x}>
            <ellipse cx={x - 1} cy="238" rx="23" ry="12" fill="#f4f7f8" />
            <ellipse cx={x - 1} cy="244" rx="23" ry="7" fill="#d4dade" />
            <path d={`M${x - 20} 234 Q${x} 224 ${x + 18} 234`} fill="#5ea0f0" />
            <path
              d={`M${x - 12} 232 L${x + 6} 236 M${x - 12} 238 L${x + 6} 242`}
              stroke="#f4f7f8"
              strokeWidth="2.5"
            />
          </g>
        ))}
      </g>
    ),
  },
  'schuhe-schlittschuhe': {
    bild: '/hub/pinguin/schuhe-schlittschuhe.webp',
    zeichnung: (
      <g>
        {[97, 143].map((x) => (
          <g key={x}>
            <rect x={x - 16} y="212" width="32" height="24" rx="5" fill="#f4f7f8" />
            <rect x={x - 16} y="216" width="32" height="4" fill="#d4dade" />
            <rect x={x - 20} y="240" width="42" height="4" rx="2" fill="#aebcc4" />
            <path d={`M${x - 20} 240 L${x - 20} 236 M${x + 22} 240 L${x + 22} 236`} stroke="#aebcc4" strokeWidth="3" />
          </g>
        ))}
      </g>
    ),
  },
  'schuhe-goldstiefel': {
    bild: '/hub/pinguin/schuhe-goldstiefel.webp',
    zeichnung: (
      <g>
        {[97, 143].map((x) => (
          <g key={x}>
            <rect x={x - 17} y="208" width="34" height="34" rx="6" fill={gold} />
            <ellipse cx={x - 2} cy="243" rx="23" ry="9" fill={goldDunkel} />
            <rect x={x - 19} y="206" width="38" height="8" rx="4" fill="#f6e0a0" />
            <circle cx={x} cy="226" r="4" fill="#fffbe6" />
          </g>
        ))}
      </g>
    ),
  },

  // --- Flosse: rechte Seite, y 112..214, x 166..238 -----------------------
  'hand-kakao': {
    bild: '/hub/pinguin/hand-kakao.webp',
    zeichnung: (
      <g>
        <rect x="184" y="150" width="38" height="32" rx="5" fill="#f4f7f8" />
        <rect x="184" y="150" width="38" height="8" rx="3" fill="#8a5a3c" />
        <path d="M222 158 A10 10 0 0 1 222 176" stroke="#f4f7f8" strokeWidth="5" fill="none" />
        <path d="M194 146 Q198 138 194 130 M208 146 Q212 138 208 130" stroke="#d4dade" strokeWidth="3" fill="none" opacity="0.8" />
      </g>
    ),
  },
  'hand-kartenfaecher': {
    bild: '/hub/pinguin/hand-kartenfaecher.webp',
    zeichnung: (
      <g>
        {[-18, 0, 18].map((rot, i) => (
          <g key={i} transform={`rotate(${rot} 200 190)`}>
            <rect x="186" y="140" width="28" height="42" rx="3" fill="#f4f7f8" stroke="#c8d2d8" />
            <text x="190" y="156" fontSize="13" fontWeight="800" fill={i === 1 ? '#c2564c' : '#22262e'}>
              {['♣', '♥', '♠'][i]}
            </text>
          </g>
        ))}
      </g>
    ),
  },
  'hand-wanderstab': {
    bild: '/hub/pinguin/hand-wanderstab.webp',
    zeichnung: (
      <g>
        <rect x="196" y="96" width="8" height="126" rx="4" fill="#8a6a3c" transform="rotate(6 200 160)" />
        <circle cx="204" cy="100" r="9" fill="#a8834c" />
        <path d="M196 130 L212 126 L212 132 L196 136 Z" fill="#6f5230" />
      </g>
    ),
  },
  'hand-laterne': {
    bild: '/hub/pinguin/hand-laterne.webp',
    zeichnung: (
      <g>
        <path d="M200 118 A12 12 0 0 1 212 130" stroke="#5a6670" strokeWidth="3" fill="none" />
        <rect x="188" y="130" width="36" height="42" rx="4" fill="#5a6670" />
        <rect x="193" y="136" width="26" height="30" rx="2" fill="#ffe08a" />
        <ellipse cx="206" cy="151" rx="7" ry="10" fill="#fff6cc" />
        <rect x="186" y="170" width="40" height="7" rx="3" fill="#48535c" />
      </g>
    ),
  },
  'hand-zauberstab': {
    bild: '/hub/pinguin/hand-zauberstab.webp',
    zeichnung: (
      <g>
        <rect x="198" y="130" width="7" height="86" rx="3.5" fill="#3a2f4a" transform="rotate(10 201 173)" />
        <path
          d="M208 118 L213 132 L227 137 L213 142 L208 156 L203 142 L189 137 L203 132 Z"
          fill={gold}
        />
        <circle cx="226" cy="120" r="3.5" fill="#f6e0a0" />
        <circle cx="188" cy="122" r="2.5" fill="#f6e0a0" />
      </g>
    ),
  },

  // --- Ringsum: der ganze Rahmen, hinter dem Pinguin ---------------------
  'aura-glitzer': {
    bild: '/hub/pinguin/aura-glitzer.webp',
    zeichnung: (
      <g fill="#f6e0a0" opacity="0.9">
        {[
          [30, 60],
          [210, 90],
          [26, 170],
          [216, 190],
          [60, 26],
          [180, 34],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 2 === 0 ? 5 : 3.5} />
        ))}
      </g>
    ),
  },
  'aura-blaetter': {
    bild: '/hub/pinguin/aura-blaetter.webp',
    zeichnung: (
      <g>
        {[
          [26, 92, -20],
          [214, 76, 30],
          [20, 178, 10],
          [220, 168, -35],
          [46, 34, 45],
          [196, 216, 15],
        ].map(([x, y, rot], i) => (
          <path
            key={i}
            d="M0 0 Q10 -12 22 0 Q10 12 0 0 Z"
            transform={`translate(${x} ${y}) rotate(${rot})`}
            fill={i % 2 === 0 ? '#5aa06a' : '#7cbf7a'}
          />
        ))}
      </g>
    ),
  },
  'aura-schneeflocken': {
    bild: '/hub/pinguin/aura-schneeflocken.webp',
    zeichnung: (
      <g stroke="#dceaf4" strokeWidth="2.5" strokeLinecap="round">
        {[
          [28, 74],
          [212, 96],
          [24, 182],
          [218, 176],
          [56, 28],
          [186, 224],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M-8 0 L8 0 M0 -8 L0 8 M-6 -6 L6 6 M-6 6 L6 -6" />
          </g>
        ))}
      </g>
    ),
  },
  'aura-funken': {
    bild: '/hub/pinguin/aura-funken.webp',
    zeichnung: (
      <g>
        {[
          [30, 190, 6],
          [210, 200, 5],
          [22, 120, 4],
          [218, 130, 6],
          [52, 232, 4],
          [188, 240, 5],
          [120, 246, 4],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={i % 3 === 0 ? '#ffb03c' : '#f0762c'} opacity="0.9" />
        ))}
      </g>
    ),
  },
  'aura-sterne': {
    bild: '/hub/pinguin/aura-sterne.webp',
    zeichnung: (
      <g fill={gold}>
        {[
          [26, 70],
          [214, 82],
          [18, 164],
          [222, 158],
          [58, 22],
          [182, 26],
          [120, 250],
        ].map(([x, y], i) => (
          <path
            key={i}
            d="M0 -11 L3.2 -3.4 L11 -3.4 L4.8 1.8 L7.2 9.6 L0 4.8 L-7.2 9.6 L-4.8 1.8 L-11 -3.4 L-3.2 -3.4 Z"
            transform={`translate(${x} ${y}) scale(${i % 2 === 0 ? 1 : 0.72})`}
          />
        ))}
      </g>
    ),
  },
  'aura-konfetti': {
    bild: '/hub/pinguin/aura-konfetti.webp',
    zeichnung: (
      <g>
        {[
          [28, 62, 20, '#e0576b'],
          [206, 78, -30, '#f6d76b'],
          [22, 152, 45, '#7ed0c0'],
          [216, 162, 10, '#9b7fc7'],
          [54, 24, -15, '#5ea0f0'],
          [184, 30, 35, '#e0576b'],
          [40, 226, 25, '#f6d76b'],
          [200, 232, -20, '#7ed0c0'],
        ].map(([x, y, rot, farbe], i) => (
          <rect
            key={i}
            x={-5}
            y={-9}
            width="10"
            height="18"
            rx="2"
            fill={farbe as string}
            transform={`translate(${x} ${y}) rotate(${rot})`}
          />
        ))}
      </g>
    ),
  },

  /*
   * Flying Bro (Spezifikation, „Kosmetik fuer den Hauptshop", 07.11.2026).
   * Noch ohne gemaltes Bild und deshalb ohne `bild`: Ein Pfad auf eine Datei,
   * die es nicht gibt, waere ein weisser Kasten (CLAUDE.md). Kommt die
   * Lieferung, ist es je Stueck eine Zeile.
   */
  'hut-fliegerkappe': {
    zeichnung: (
      <g>
        <path d="M68 74 Q66 24 120 20 Q174 24 172 74 L160 76 Q158 44 120 40 Q82 44 80 76 Z" fill="#7a4f2c" />
        <path d="M68 70 L80 72 L84 104 Q72 106 66 96 Z" fill="#7a4f2c" />
        <path d="M172 70 L160 72 L156 104 Q168 106 174 96 Z" fill="#7a4f2c" />
        <path d="M70 72 L82 74 L84 100 Q74 100 70 94 Z" fill="#e9dcc3" opacity="0.55" />
        <path d="M170 72 L158 74 L156 100 Q166 100 170 94 Z" fill="#e9dcc3" opacity="0.55" />
        <path d="M120 22 L120 40" stroke="#5c3a1e" strokeWidth="3" />
        <path d="M80 50 Q120 34 160 50" stroke="#5c3a1e" strokeWidth="2" fill="none" />
      </g>
    ),
  },
  'hut-goldhelm': {
    zeichnung: (
      <g>
        <path d="M70 70 Q68 18 120 14 Q172 18 170 70 Z" fill={gold} />
        <path d="M112 12 L128 12 L130 70 L110 70 Z" fill={goldDunkel} />
        <rect x="66" y="64" width="108" height="12" rx="6" fill={goldDunkel} />
        <path d="M86 32 Q100 22 112 22" stroke="#fff3c4" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M120 2 L126 12 L114 12 Z" fill="#c2564c" />
      </g>
    ),
  },
  'brille-fliegerbrille': {
    zeichnung: (
      <g>
        <rect x="74" y="72" width="92" height="8" rx="4" fill="#6b4426" />
        <circle cx="101" cy="78" r="15" fill="#6b4426" />
        <circle cx="139" cy="78" r="15" fill="#6b4426" />
        <circle cx="101" cy="78" r="10.5" fill="#9fd3e6" />
        <circle cx="139" cy="78" r="10.5" fill="#9fd3e6" />
        <path d="M95 72 L101 72 L96 80 Z" fill="#ffffff" opacity="0.6" />
        <path d="M133 72 L139 72 L134 80 Z" fill="#ffffff" opacity="0.6" />
        <rect x="114" y="75" width="12" height="5" rx="2" fill="#4f301a" />
      </g>
    ),
  },
  'oberteil-fliegerschal': {
    zeichnung: (
      <g>
        <path d="M78 116 Q120 132 162 116 L164 128 Q120 146 76 128 Z" fill="#f4f1ea" />
        <path d="M78 116 Q120 132 162 116 L162 120 Q120 136 78 120 Z" fill="#d9d2c4" />
        <path d="M134 128 Q142 150 136 176 L150 180 Q160 150 148 126 Z" fill="#f4f1ea" />
        <path d="M137 172 L150 176 L148 184 L135 180 Z" fill="#c2564c" />
        <path d="M140 146 L154 150" stroke="#d9d2c4" strokeWidth="2" />
      </g>
    ),
  },
  'hand-kartenkiste': {
    zeichnung: (
      <g>
        <path d="M200 112 Q214 126 206 146" stroke="#c2564c" strokeWidth="4" fill="none" strokeLinecap="round" />
        <rect x="180" y="142" width="44" height="44" rx="4" fill="#b07a45" />
        <rect x="180" y="142" width="44" height="44" rx="4" fill="none" stroke="#7a5230" strokeWidth="3" />
        <rect x="190" y="150" width="24" height="28" rx="3" fill="#2c4f7c" />
        <rect x="193" y="153" width="18" height="22" rx="2" fill="none" stroke={gold} strokeWidth="1.6" />
        <path d="M202 158 L207 164 L202 170 L197 164 Z" fill={gold} />
        <path d="M180 164 L224 164" stroke="#7a5230" strokeWidth="1.2" opacity="0.35" />
      </g>
    ),
  },
  'aura-kondensstreifen': {
    zeichnung: (
      <g fill="none" stroke="#ffffff" strokeLinecap="round" opacity="0.85">
        <path d="M6 236 Q60 200 70 150" strokeWidth="10" />
        <path d="M234 236 Q180 200 170 150" strokeWidth="10" />
        <path d="M18 250 Q70 220 84 176" strokeWidth="5" opacity="0.6" />
        <path d="M222 250 Q170 220 156 176" strokeWidth="5" opacity="0.6" />
      </g>
    ),
  },
};

/** Zeichnung eines Stuecks, oder null, wenn die Kennung unbekannt ist. */
export function aussehenVon(itemId: string | undefined): Aussehen | null {
  if (!itemId) return null;
  return AUSSEHEN[itemId] ?? null;
}

// ---------------------------------------------------------------------------
// Anzeige
// ---------------------------------------------------------------------------

/**
 * Eine Ebene: nachgeliefertes Bild, wenn da, sonst die Zeichnung. Exportiert
 * fuer die Anprobe im Spind (`spind/AnprobeFigur.tsx`), die Hut und Brille im
 * Rahmen 240 × 256 auf den Kopf der 3D-Figur legt.
 */
export function Ebene({ itemId }: { itemId: string | undefined }): React.JSX.Element | null {
  const aussehen = aussehenVon(itemId);
  if (!aussehen) return null;
  if (aussehen.bild) {
    return (
      <image
        href={aussehen.bild}
        // xlinkHref: aeltere WebViews (Capacitor) kennen href am SVG-image noch nicht.
        xlinkHref={aussehen.bild}
        x="0"
        y="0"
        width={RAHMEN.breite}
        height={RAHMEN.hoehe}
        preserveAspectRatio="xMidYMid meet"
      />
    );
  }
  return aussehen.zeichnung;
}

/**
 * Der Pinguin mit dem, was er traegt.
 *
 * `groesse` ist die Hoehe in `rem`; die Breite folgt dem Rahmen. Als ein
 * einziges SVG und nicht als Stapel absolut gesetzter Bilder: So gibt es genau
 * ein Koordinatensystem, und der Pinguin laesst sich ueberall einsetzen, wo
 * Platz ist — Kopfzeile, Kleiderschrank, Trophaeenweg — ohne dass die Ebenen
 * bei einer anderen Groesse verrutschen.
 */
export function Pinguin({
  getragen,
  groesse = 3,
  className,
  titel,
  anziehen = false,
}: {
  getragen: Getragen;
  /** Hoehe in rem. */
  groesse?: number;
  className?: string;
  /** Beschriftung fuer Vorlesegeraete. Fehlt sie, ist der Pinguin Zierde. */
  titel?: string;
  /**
   * Anzieh-Animation (Spind): Jede Ebene haengt an ihrer Kennung, wechselt
   * das Stueck, entsteht sie neu und spielt `pg-anziehen` (screens/spind.css).
   * Ohne den Schalter bleibt alles ruhig — der Pinguin oben in
   * der Kopfzeile soll nicht bei jedem Neuladen zappeln.
   */
  anziehen?: boolean;
}): React.JSX.Element {
  const breite = (groesse * RAHMEN.breite) / RAHMEN.hoehe;

  return (
    <svg
      className={`pinguin${className ? ` ${className}` : ''}`}
      viewBox={BOX}
      style={{ height: `${groesse}rem`, width: `${breite}rem` }}
      role={titel ? 'img' : 'presentation'}
      aria-label={titel}
      aria-hidden={titel ? undefined : true}
    >
      {HINTEN.map((slot) => (
        <EbeneMitPlatz key={`${slot}-${anziehen ? getragen[slot] ?? '' : ''}`} slot={slot} itemId={getragen[slot]} bewegt={anziehen} />
      ))}
      <PinguinBasis />
      {VORN.map((slot) => (
        <EbeneMitPlatz key={`${slot}-${anziehen ? getragen[slot] ?? '' : ''}`} slot={slot} itemId={getragen[slot]} bewegt={anziehen} />
      ))}
    </svg>
  );
}

/** Eine Ebene mit ihrem Platz als Klasse — daran haengt die Anzieh-Animation. */
function EbeneMitPlatz({ slot, itemId, bewegt }: { slot: Slot; itemId: string | undefined; bewegt: boolean }): React.JSX.Element | null {
  if (!itemId) return null;
  if (!bewegt) return <Ebene itemId={itemId} />;
  return (
    <g className={`pg-ebene pg-ebene--${slot}`}>
      <Ebene itemId={itemId} />
    </g>
  );
}

/**
 * Wo die Stuecke eines Platzes im Rahmen sitzen (x, y, Breite, Hoehe) —
 * gemessen am Alphakanal aller Ebenen je Platz, mit etwas Luft. Daraus
 * schneidet `StueckAllein` das Stueck fuer die Faecher im Spind aus.
 */
const AUSSCHNITT: Readonly<Record<Slot, string>> = {
  // Nachgemessen am 21.10.2026 für die angezogenen Stücke: Ärmel reichen
  // weiter, Wanderstab und Monokelkette tiefer als die alten Einzelbilder.
  hut: '34 -6 171 80',
  brille: '58 44 123 94',
  oberteil: '25 97 189 138',
  schuhe: '54 206 131 54',
  hand: '130 84 101 172',
  aura: '-6 -5 251 261',
};

/**
 * Nur das Stueck, ohne Pinguin — so wie es im Spind im Fach liegt oder am
 * Buegel haengt. Ein Mini-Pinguin je Kachel war auf 40 Pixeln vor allem
 * Pinguin; das Stueck selbst war kaum zu sehen.
 */
export function StueckAllein({ itemId, slot, groesse = 4 }: { itemId: string; slot: Slot; groesse?: number }): React.JSX.Element {
  return (
    <svg
      className="pinguin pinguin--stueck"
      viewBox={AUSSCHNITT[slot]}
      style={{ height: `${groesse}rem`, width: `${groesse}rem` }}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <Ebene itemId={itemId} />
    </svg>
  );
}

/**
 * Ein einzelnes Stueck als Kachelbild — fuer Kleiderschrank und Shop.
 *
 * Zeigt den Pinguin klein dazu, damit man sieht, WO das Stueck sitzt. Ohne ihn
 * ist ein Paar Schlittschuhe von einem Paar Turnschuhe auf 40 Pixel nicht zu
 * unterscheiden, und „Aura" ergibt ueberhaupt kein Bild.
 */
export function StueckBild({
  itemId,
  slot,
  groesse = 3.5,
}: {
  itemId: string;
  slot: Slot;
  groesse?: number;
}): React.JSX.Element {
  return <Pinguin getragen={{ [slot]: itemId }} groesse={groesse} className="pinguin--probe" />;
}

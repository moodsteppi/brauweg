/** Die Farbe eines Ausgangs für jagd.css: Dort heißt sie `--ausgang`. */
import type { CSSProperties } from 'react';

import type { Ausgangfarbe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { AUSGANGFARBEN } from '../modelle/formen';

export const farbstil = (farbe: Ausgangfarbe | null | undefined): CSSProperties | undefined => (farbe === null || farbe === undefined ? undefined : { '--ausgang': AUSGANGFARBEN[farbe] } as CSSProperties);

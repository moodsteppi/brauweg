// Zusatzcode für das Fassaden-Programm der aufgewerteten Häuser (eigene Materialgruppe, siehe stadt.ts). Wand und Fenster liefern je
// einen Kopf (Funktionen, Uniforms) und ein Stück (läuft mitten im Fassaden-Shader und sieht dessen Variablen).
import { teilAn } from './gebiet.ts';
import { WAND_KOPF, WAND_STUECK, WAND_UNIFORMS } from './wand.ts';
import { FENSTER_KOPF, FENSTER_STUECK, FENSTER_UNIFORMS } from './fenster.ts';

const w = teilAn('wand'), f = teilAn('fenster');
export const DETAIL_KOPF = `varying vec4 vLoch;\n${w ? WAND_KOPF : ''}\n${f ? FENSTER_KOPF : ''}`;
export const DETAIL_WAND = w ? `{\n${WAND_STUECK}\n}` : '', DETAIL_FENSTER = f ? `{\n${FENSTER_STUECK}\n}` : '';
export const detailUniforms = (u: Record<string, { value: unknown }>) => { Object.assign(u, WAND_UNIFORMS, FENSTER_UNIFORMS); };

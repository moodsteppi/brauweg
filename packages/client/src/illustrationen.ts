/** Die klassische Bildfamilie bleibt vollständig im Paket. ?grafik=klassisch schaltet sie zur Ansicht ein. */
export const gezeichnet = import.meta.env.VITE_GRAFIKSTIL !== 'klassisch'
  && !(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('grafik') === 'klassisch');

const motive = import.meta.glob('../entwuerfe/spielbilder/motive/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function zeichnung(id: string): string | undefined {
  return gezeichnet ? motive['../entwuerfe/spielbilder/motive/' + id + '.webp'] : undefined;
}

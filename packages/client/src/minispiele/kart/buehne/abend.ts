/**
 * Abendstimmung im Burghof — erst ein Versuch zum Vergleichen (Robin, 07.12.2026, nach einem Clip, in dem
 * eine Gasse in acht Schichten von „Modell“ bis „Nachbearbeitung“ entsteht: Erst Licht, Nebel und Glühen
 * machen das Bild). Eingeschaltet mit `?abend` in der Adresse, auch auf staging, damit man ihn am Handy
 * neben dem Tag ansehen kann. Wird einmal beim Laden gelesen, wie die Qualitätsstufe.
 */
export const ABEND: boolean = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('abend');

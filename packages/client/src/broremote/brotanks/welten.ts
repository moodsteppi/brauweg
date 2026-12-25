/** Gestaltung der Schlachtfelder in der Reihenfolge von `KARTEN` im Spielkern. Name und Beschreibung stehen im Wörterbuch (texte.ts). */
export const WELTEN = [
 { id: 'polar', bild: '/broremote/ausbau/himmel.webp', farben: ['#2d7f92','#1d4f66','#3a4256','#232838'], kruste: '#eaf7ff' },
 { id: 'wueste', bild: '/broremote/welten/wueste.webp', farben: ['#c68a45','#986338','#654132','#352939'], kruste: '#ffdb97' },
 { id: 'kristall', bild: '/broremote/welten/kristall.webp', farben: ['#9770cf','#584783','#34375f','#20233f'], kruste: '#c9b5ff' },
 {id:'inseln',bild:'/broremote/welten/inseln.webp',farben:['#4f987b','#3e7860','#4c5146','#25383d'],kruste:'#b6dfbd'},
 {id:'gipfel',bild:'/broremote/welten/gipfel.webp',farben:['#8e94af','#5c6486','#3d4666','#262f49'],kruste:'#e0e9ff'},
] as const;

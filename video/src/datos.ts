// Todo lo que se cambia a último momento vive aquí.

// Score público de Kaggle del modelo final. Se confirma a las 12:00 (hoy: E32).
export const SCORE_PUBLICO = '0.51058';
export const RECETA_MODELO = 'mezcla de redes convolucionales y regresiones con kernel';
// Link del repositorio público (sin https://)
export const REPO_URL = 'github.com/stella5555/ESTADIPROS';
// Cierre (escena 9)
export const CIERRE_1 = 'Un mismo modelo, cinco decisiones del agricultor.';
export const CIERRE_2 = 'Otra región u otro cultivo = solo una nueva tabla de umbrales.';
// Tarjetas de "Esta semana en tu chacra": se ajustan a lo que muestre la app congelada.
export const DECISIONES = ['Helada', 'Chuño', 'Fumigar', 'Quemar', 'Hielo en la carretera', 'Pastear'];
// >>> LLENAR: nombres de los integrantes, uno por elemento <<<
export const INTEGRANTES: string[] = ['Hilary Penelope Cruz Cruz', 'Yuriko Odalis Paucar Diaz'];

export const FPS = 30;
export const ANCHO = 1920;
export const ALTO = 1080;

// Línea de tiempo en segundos (montaje final del 8 dic, 5:00 exactos, sin voz: la voz se agrega en CapCut).
// `entra` = transición con la que entra la escena (la anterior sale con la misma): whip, zoom, nieve, match o corte.
export type Trans = 'whip' | 'zoom' | 'nieve' | 'match' | 'corte';
export const ESCENAS: { id: string; desde: number; hasta: number; entra: Trans }[] = [
  { id: 'gancho', desde: 0, hasta: 10, entra: 'corte' },
  { id: 'problema', desde: 10, hasta: 30, entra: 'nieve' },
  { id: 'costo', desde: 30, hasta: 50, entra: 'whip' },
  { id: 'solucion', desde: 50, hasta: 70, entra: 'zoom' },
  { id: 'prueba', desde: 70, hasta: 85, entra: 'whip' },
  { id: 'familia', desde: 85, hasta: 90, entra: 'nieve' },
  { id: 'demoAgricultor', desde: 90, hasta: 135, entra: 'match' },
  { id: 'dispositivos', desde: 135, hasta: 145, entra: 'whip' },
  { id: 'vidaCambia', desde: 145, hasta: 160, entra: 'zoom' },
  { id: 'reporte', desde: 160, hasta: 170, entra: 'whip' },
  { id: 'alMunicipio', desde: 170, hasta: 180, entra: 'nieve' },
  { id: 'demoMunicipio', desde: 180, hasta: 225, entra: 'match' },
  { id: 'ayudaLlega', desde: 225, hasta: 240, entra: 'whip' },
  { id: 'enVivo', desde: 240, hasta: 255, entra: 'zoom' },
  { id: 'fases', desde: 255, hasta: 275, entra: 'whip' },
  { id: 'quienPaga', desde: 275, hasta: 285, entra: 'zoom' },
  { id: 'loQueSabemos', desde: 285, hasta: 292, entra: 'whip' },
  { id: 'cierre', desde: 292, hasta: 300, entra: 'nieve' },
];
export const inicioDe = (id: string) => ESCENAS.find((e) => e.id === id)!.desde;

export const DURACION_S = ESCENAS[ESCENAS.length - 1].hasta;
export const s = (seg: number) => Math.round(seg * FPS);

// ===================== VOCES =====================
// Cada línea es un archivo en public/audio/ (sirve .m4a, .mp3, .wav u .ogg). Si el archivo existe, entra solo
// en su segundo (`en`, tiempo ABSOLUTO del video) y la música baja mientras suena. Si no existe, no pasa nada.
// `dur` = segundos que debe durar al grabarla (ver video/GUION_VOCES.md).
// Para mover una voz, cambia `en`. Para cambiar un subtítulo, cambia `qu`/`es`.
export type Voz = { id: string; en: number; dur: number; quien: string; es: string; qu?: string; sub?: boolean };

// El video final va SIN voz (se graba encima en CapCut). Solo quedan las frases en quechua de los personajes, como subtítulo.
// [POR REVISAR por un hablante de quechua ancashino]
export const VOCES: Voz[] = [
  { id: 'quechua_01', en: 5.6, dur: 3.8, quien: 'Mamá', qu: '¡Ananaw! Yapay qasa chayamun… llapanmi ismunqa.', es: '¡Ay! Otra vez la helada… se malogra todo.', sub: true },
  { id: 'quechua_04', en: 152.0, dur: 3.4, quien: 'Niña', qu: '¡Papanchik allillam kaykan!', es: '¡Nuestra papa está bien!', sub: true },
];

// Subtítulos en pantalla (tiempo absoluto): los diálogos actuados y la radio.
export type Linea = { desde: number; hasta: number; qu?: string; es: string };
export const SUBTITULOS: Linea[] = VOCES.filter((v) => v.sub).map((v) => ({
  desde: v.en - 0.2, hasta: v.en + v.dur + 0.4, qu: v.qu, es: v.quien === 'Locutor de radio' ? `Radio: «${v.es}»` : v.es,
}));

// ===================== MÚSICA Y EFECTOS (Pixabay, ver CREDITOS.md) =====================
// en/hasta en segundos absolutos; vol = volumen base (0 a 1); desde = segundo del archivo donde empieza.
// La música baja sola (x DUCK) mientras suena cualquier voz que exista.
export type Pista = { archivo: string; en: number; hasta: number; vol: number; desde?: number; fade?: number; loop?: boolean; musica?: boolean };
export const DUCK = 1;
// Música baja y constante (encima va la voz). Los efectos de cada toque y de cada transición los pone comp/banda.tsx.
const M = 0.21;
export const PISTAS: Pista[] = [
  { archivo: 'audio/musica_tensa.mp3', en: 0, hasta: 52, vol: M, fade: 2, musica: true },
  { archivo: 'audio/musica_andina.mp3', en: 50, hasta: 225, vol: M, fade: 2, musica: true },
  { archivo: 'audio/musica_cierre.mp3', en: 223, hasta: 300, vol: M, fade: 2.5, musica: true },
  // Gancho: nevada, puerta, ráfaga
  { archivo: 'audio/sfx_viento.mp3', en: 0, hasta: 11, vol: 0.4, fade: 0.8 },
  { archivo: 'audio/sfx_puerta.mp3', en: 2.5, hasta: 4.9, vol: 0.9, fade: 0.05 },
  { archivo: 'audio/sfx_viento.mp3', en: 10, hasta: 17, vol: 0.14, fade: 1.2, desde: 30 },
  { archivo: 'audio/sfx_viento.mp3', en: 30, hasta: 44, vol: 0.12, fade: 1.2, desde: 50 },
  // La familia: fogón y radio
  { archivo: 'audio/sfx_fogon.mp3', en: 85, hasta: 96.5, vol: 0.3, fade: 0.6 },
  { archivo: 'audio/sfx_radio.mp3', en: 85.1, hasta: 87.2, vol: 0.3, fade: 0.3, desde: 2 },
  // Amanecer y comunidad
  { archivo: 'audio/sfx_pajaros.mp3', en: 115, hasta: 135, vol: 0.2, fade: 1.2 },
  { archivo: 'audio/sfx_viento.mp3', en: 145, hasta: 151.5, vol: 0.16, fade: 1, desde: 40 },
  { archivo: 'audio/sfx_pajaros.mp3', en: 151, hasta: 170, vol: 0.28, fade: 1.2, desde: 10 },
  { archivo: 'audio/sfx_pajaros.mp3', en: 170, hasta: 176, vol: 0.2, fade: 1, desde: 30 },
  // Camión (motor generado en código: scripts/sfx.py)
  { archivo: 'audio/sfx_camion.wav', en: 194.5, hasta: 204, vol: 0.1, fade: 0.8 },
  { archivo: 'audio/sfx_camion.wav', en: 204, hasta: 212, vol: 0.06, fade: 0.8, desde: 2 },
  { archivo: 'audio/sfx_camion.wav', en: 225, hasta: 234.5, vol: 0.13, fade: 0.8 },
  { archivo: 'audio/sfx_pajaros.mp3', en: 212, hasta: 225, vol: 0.18, fade: 1.2, desde: 20 },
  { archivo: 'audio/sfx_pajaros.mp3', en: 233, hasta: 240.5, vol: 0.26, fade: 1.2, desde: 40 },
];
